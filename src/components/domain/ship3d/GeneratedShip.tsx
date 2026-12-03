/**
 * GeneratedShip — R3F scene content that draws a `SceneModel` as a see-through hologram, the generated
 * counterpart of hologram/ShipHologram (which loads a glb). Same look (additive fresnel surface plus an outline,
 * coloured by `styleFor` from the encounter-map palette) and the same fog and dim rules (`isRevealed`,
 * `nodeDim`), so the two renderers read as one system.
 *
 * This first cut draws room slabs and outlines. Doors, deck plates and hull shells arrive in later plans
 * through the same per-node loop.
 *
 * Geometry is built synchronously, once per `model.key` (never per object identity), so there is no loading
 * state. Nothing here is interactive: no node has an event handler. Must be rendered inside a <Canvas>.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Bounds } from '@react-three/drei';
import { COLORS } from '../encounter/renderer/mapColors';
import type { DoorStatusState, RoomVisibilityState } from '../../../types/encounterMap';
import { createEdgeMaterial, createHoloMaterial, type HoloMaterial } from '../hologram/holoMaterial';
import { isRevealed, nodeDim, styleFor, type HoloExtras } from '../hologram/hologramStyle';
import { shipRootRotationY } from './scene/contract';
import type { SceneModel } from './scene/buildSceneModel';
import { roomOutlineSegments, roomSlabGeometry } from './scene/generate/rooms';

export interface GeneratedShipProps {
  model: SceneModel;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** Deck to emphasise; others are dimmed. Empty = no emphasis. */
  currentDeckId?: string;
  /** GM sees hidden rooms (dimmed); players do not see them at all. */
  isGM?: boolean;
}

interface Part {
  slab: THREE.Mesh;
  outline: THREE.LineSegments;
  extras: HoloExtras;
  surface: HoloMaterial;
  edgeMaterial: THREE.LineBasicMaterial;
}

const NO_PARTS = { root: new THREE.Group(), parts: [] as Part[], box: new THREE.Box3() };

function buildParts(model: SceneModel) {
  const { centre } = model;
  if (!centre) return NO_PARTS;
  const root = new THREE.Group();
  const parts: Part[] = [];
  for (const node of model.nodes) {
    if (node.kind !== 'room') continue;
    const extras: HoloExtras = node.userData;
    const style = styleFor(extras);
    if (!style) continue;
    const slabGeometry = roomSlabGeometry(node, centre);
    if (!slabGeometry.getAttribute('position')) {
      slabGeometry.dispose();
      continue;
    }
    const surface = createHoloMaterial(style.color, style.fill);
    const edgeMaterial = createEdgeMaterial(style.color, style.edge);
    const slab = new THREE.Mesh(slabGeometry, surface);
    slab.userData = { ...node.userData };
    const outline = new THREE.LineSegments(roomOutlineSegments(node, centre), edgeMaterial);
    outline.userData = { ...node.userData };
    outline.renderOrder = 1;
    root.add(slab, outline);
    parts.push({ slab, outline, extras, surface, edgeMaterial });
  }
  root.updateMatrixWorld(true);
  return { root, parts, box: new THREE.Box3().setFromObject(root) };
}

export function GeneratedShip({ model, roomVisibility, doorStatus, currentDeckId = '', isGM = false }: GeneratedShipProps) {
  // Keyed on the content key string: the model object is rebuilt on every poll, its geometry only when it changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { root, parts, box } = useMemo(() => buildParts(model), [model.key]);

  useEffect(
    () => () => {
      for (const p of parts) {
        p.slab.geometry.dispose();
        p.outline.geometry.dispose();
        p.surface.dispose();
        p.edgeMaterial.dispose();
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
      p.slab.visible = p.outline.visible = revealed || isGM;
      const otherDeck = !!currentDeckId && !!p.extras.deck_id && p.extras.deck_id !== currentDeckId;
      const dim = nodeDim({ revealed, otherDeck });
      p.surface.uniforms.uColor.value.set(style.color);
      p.surface.uniforms.uOpacity.value = style.fill * dim;
      p.edgeMaterial.color.set(style.color).multiplyScalar(style.edge * dim);
    }
  }, [parts, roomVisibility, doorStatus, currentDeckId, isGM]);

  const rotationY = shipRootRotationY(model.rotationDeg);
  const gridProps = useMemo(() => {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    center.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
    // The root turns, so size the grid by the footprint diagonal rather than the unrotated width.
    const extent = Math.ceil(Math.hypot(size.x, size.z) * 1.2);
    return { extent, position: [center.x, box.min.y - 2, center.z] as const };
  }, [box, rotationY]);

  if (parts.length === 0) return null;
  return (
    <>
      <Bounds fit clip observe margin={0.9}>
        <group rotation-y={rotationY}>
          <primitive object={root} />
        </group>
      </Bounds>
      <gridHelper
        args={[gridProps.extent, Math.max(10, Math.round(gridProps.extent / 4)), COLORS.borderMain, COLORS.borderSubtle]}
        position={[...gridProps.position]}
        material-transparent
        material-opacity={0.22}
        material-depthWrite={false}
      />
    </>
  );
}
