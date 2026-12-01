/**
 * ShipHologram — R3F scene content that loads a ship's model.glb (built by
 * tools/blender/ship.sh from deckplan.yaml + model.yaml) and renders it as a see-through hologram:
 * additive fresnel surfaces plus EdgesGeometry outlines, colored from each
 * node's glTF extras with the encounter-map palette.
 *
 * Fog of war matches the 2D map: players never see rooms the GM has hidden
 * (or doors whose rooms are all hidden); the GM sees them dimmed. Decks other
 * than `currentDeckId` are dimmed so the active deck stands out.
 *
 * Must be rendered inside a <Canvas> and a <Suspense> (useGLTF suspends).
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Bounds, useGLTF } from '@react-three/drei';
import { COLORS } from '../encounter/renderer/mapColors';
import type { DoorStatusState, RoomVisibilityState } from '../../../types/encounterMap';
import { createEdgeMaterial, createHoloMaterial, type HoloMaterial } from './holoMaterial';
import { edgeAngle, isRevealed, styleFor, type HoloExtras } from './hologramStyle';

const HIDDEN_ROOM_DIM = 0.22;
const OTHER_DECK_DIM = 0.3;

export interface ShipHologramProps {
  /** URL of the .glb (location_data.model_url). */
  url: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** Deck to emphasise; others are dimmed. Empty = no emphasis. */
  currentDeckId?: string;
  /** GM sees hidden rooms (dimmed); players do not see them at all. */
  isGM?: boolean;
  /** Fit the camera to the model (drei <Bounds>). Default true. */
  fit?: boolean;
  /** Draw a faint floor grid under the model. Default true. */
  grid?: boolean;
}

interface Part {
  /** A surface mesh, or a line set for janus_type 'outline' nodes. */
  mesh: THREE.Mesh | THREE.LineSegments;
  extras: HoloExtras;
  /** null for outline line sets (they only have the edge material). */
  surface: HoloMaterial | null;
  edgeMaterial: THREE.LineBasicMaterial;
  /** null when the node opts out of outlines (extras.edge_style = 'none'). */
  edges: THREE.LineSegments | null;
}

/** glTF extras land in userData; a multi-primitive node puts them on the parent group. */
function extrasOf(obj: THREE.Object3D): HoloExtras {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.userData?.janus_type) return o.userData as HoloExtras;
  }
  return {};
}

export function ShipHologram({
  url,
  roomVisibility,
  doorStatus,
  currentDeckId = '',
  isGM = false,
  fit = true,
  grid = true,
}: ShipHologramProps) {
  const { scene } = useGLTF(url);

  // Clone so material swaps never leak into useGLTF's shared cache (geometry is shared, not copied).
  const { root, parts, box } = useMemo(() => {
    const clone = scene.clone(true);
    const found: Part[] = [];
    clone.traverse((obj) => {
      // Explicit outlines exported from Blender as loose edges (glTF LINES): draw as-is.
      if ((obj as THREE.LineSegments).isLineSegments) {
        const lines = obj as THREE.LineSegments;
        const extras = extrasOf(lines);
        const style = styleFor(extras);
        if (!style) {
          lines.visible = false;
          return;
        }
        const edgeMaterial = createEdgeMaterial(style.color, style.edge);
        lines.material = edgeMaterial;
        lines.renderOrder = 1;
        found.push({ mesh: lines, extras, surface: null, edgeMaterial, edges: null });
        return;
      }
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const extras = extrasOf(mesh);
      const style = styleFor(extras);
      if (!style) {
        mesh.visible = false;
        return;
      }
      const surface = createHoloMaterial(style.color, style.fill);
      const edgeMaterial = createEdgeMaterial(style.color, style.edge);
      let edges: THREE.LineSegments | null = null;
      const angle = edgeAngle(extras);
      if (angle !== null) {
        edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle), edgeMaterial);
        edges.renderOrder = 1;
        mesh.add(edges);
      }
      mesh.material = surface;
      found.push({ mesh, extras, surface, edgeMaterial, edges });
    });
    clone.updateMatrixWorld(true);
    return { root: clone, parts: found, box: new THREE.Box3().setFromObject(clone) };
  }, [scene]);

  useEffect(
    () => () => {
      for (const p of parts) {
        p.surface?.dispose();
        p.edgeMaterial.dispose();
        p.edges?.geometry.dispose();
      }
    },
    [parts],
  );

  // Visibility, emphasis and door status: update uniforms in place, no rebuild.
  useEffect(() => {
    for (const p of parts) {
      const style = styleFor(p.extras, doorStatus);
      if (!style) continue;
      const revealed = isRevealed(p.extras, roomVisibility);
      p.mesh.visible = revealed || isGM;
      const otherDeck = !!currentDeckId && !!p.extras.deck_id && p.extras.deck_id !== currentDeckId;
      const dim = (revealed ? 1 : HIDDEN_ROOM_DIM) * (otherDeck ? OTHER_DECK_DIM : 1);
      if (p.surface) {
        p.surface.uniforms.uColor.value.set(style.color);
        p.surface.uniforms.uOpacity.value = style.fill * dim;
      }
      p.edgeMaterial.color.set(style.color).multiplyScalar(style.edge * dim);
    }
  }, [parts, roomVisibility, doorStatus, currentDeckId, isGM]);

  const gridProps = useMemo(() => {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const extent = Math.ceil(Math.max(size.x, size.z) * 1.6);
    return { extent, position: [center.x, box.min.y - 2, center.z] as const };
  }, [box]);

  const model = <primitive object={root} />;
  return (
    <>
      {fit ? (
        <Bounds fit clip observe margin={0.9}>
          {model}
        </Bounds>
      ) : (
        model
      )}
      {grid && (
        <gridHelper
          args={[gridProps.extent, Math.max(10, Math.round(gridProps.extent / 4)), COLORS.borderMain, COLORS.borderSubtle]}
          position={[...gridProps.position]}
          material-transparent
          material-opacity={0.22}
          material-depthWrite={false}
        />
      )}
    </>
  );
}
