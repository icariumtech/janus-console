/**
 * buildParts: the headless half of the generated-ship renderer (Phase 38 plan 11, D-06, GEN-05).
 *
 * three.js only, no React and no WebGL context, so the whole look is testable in node. `buildParts` turns every
 * scene node into one part with its own geometry and materials; `applyNodeStyles` is the in-place half: fog,
 * GM dimming and door status change material uniforms and visibility and never touch a geometry. The look is
 * the one the glb hologram uses, through the same `styleFor`, `isRevealed` and `nodeDim`.
 *
 * Geometry is built in unrotated world space (centre subtracted, deck floor added); the ship root rotation is
 * applied once by the renderer (D-01). Nothing here is interactive: no part has an event handler.
 */
import * as THREE from 'three';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import { createEdgeMaterial, createHoloMaterial, type HoloMaterial } from '@/components/domain/hologram/holoMaterial';
import { isRevealed, nodeDim, styleFor, type HoloExtras } from '@/components/domain/hologram/hologramStyle';
import type { SceneDoorNode, SceneModel, SceneNode } from '../buildSceneModel';
import type { Centre } from '../contract';
import { doorBarGeometry, doorBarPlacement } from './doors';
import { deckPlateGeometry } from './floors';
import { hullOutlineSegments, hullShellGeometry } from './hull';
import { roomOutlineSegments, roomSlabGeometry } from './rooms';

/** One surface material of a part and the extras `styleFor` reads for it (a hull has a cap and a wall). */
export interface PartSurface {
  material: HoloMaterial;
  extras: HoloExtras;
}

export interface GeneratedPart {
  id: string;
  kind: SceneNode['kind'];
  /** The node's own extras: drives visibility, dim and the outline colour. */
  extras: HoloExtras;
  mesh: THREE.Mesh;
  /** Rooms, corridors and hulls only. */
  outline: THREE.LineSegments | null;
  surfaces: PartSurface[];
  edgeMaterial: THREE.LineBasicMaterial | null;
}

export interface StyleContext {
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** Deck to emphasise; every other deck is dimmed. Empty means no emphasis. */
  currentDeckId?: string;
  /** The GM sees hidden nodes, dimmed; a player does not see them at all. */
  isGM?: boolean;
}

function hasPositions(geometry: THREE.BufferGeometry): boolean {
  const position = geometry.getAttribute('position');
  return !!position && position.count > 0;
}

function lines(geometry: THREE.BufferGeometry, material: THREE.LineBasicMaterial, userData: HoloExtras): THREE.LineSegments {
  const outline = new THREE.LineSegments(geometry, material);
  outline.userData = { ...userData };
  outline.renderOrder = 1;
  return outline;
}

function surfaceOf(extras: HoloExtras): PartSurface | null {
  const style = styleFor(extras);
  return style ? { material: createHoloMaterial(style.color, style.fill), extras } : null;
}

function slabPart(node: SceneNode, geometry: THREE.BufferGeometry, outlineGeometry: THREE.BufferGeometry | null): GeneratedPart | null {
  const extras: HoloExtras = node.userData;
  const style = styleFor(extras);
  const surface = surfaceOf(extras);
  if (!style || !surface || !hasPositions(geometry)) {
    geometry.dispose();
    outlineGeometry?.dispose();
    surface?.material.dispose();
    return null;
  }
  const mesh = new THREE.Mesh(geometry, surface.material);
  mesh.userData = { ...extras };
  const edgeMaterial = outlineGeometry ? createEdgeMaterial(style.color, style.edge) : null;
  const outline = outlineGeometry && edgeMaterial ? lines(outlineGeometry, edgeMaterial, extras) : null;
  return { id: node.id, kind: node.kind, extras, mesh, outline, surfaces: [surface], edgeMaterial };
}

function doorPart(node: SceneDoorNode, centre: Centre): GeneratedPart | null {
  const placement = doorBarPlacement(node, centre);
  const geometry = doorBarGeometry(node);
  if (!placement || !geometry) {
    geometry?.dispose();
    return null;
  }
  const part = slabPart(node, geometry, null);
  if (!part) return null;
  part.mesh.position.set(...placement.position);
  part.mesh.rotation.y = placement.rotationY;
  return part;
}

function hullPart(node: Extract<SceneNode, { kind: 'hull' }>, centre: Centre): GeneratedPart | null {
  const geometry = hullShellGeometry(node.outlines, node.y0, node.y1, centre);
  const wallStyle = styleFor(node.userData);
  const cap = surfaceOf({ ...node.userData, janus_type: 'hull_cap' });
  const wall = surfaceOf(node.userData);
  if (!wallStyle || !cap || !wall || !hasPositions(geometry)) {
    geometry.dispose();
    cap?.material.dispose();
    wall?.material.dispose();
    return null;
  }
  // ExtrudeGeometry groups: material index 0 is the caps, 1 the walls (D-06).
  const mesh = new THREE.Mesh(geometry, [cap.material, wall.material]);
  mesh.userData = { ...node.userData };
  const edgeMaterial = createEdgeMaterial(wallStyle.color, wallStyle.edge);
  const outline = lines(hullOutlineSegments(node.outlines, node.y0, node.y1, centre), edgeMaterial, node.userData);
  return { id: node.id, kind: node.kind, extras: node.userData, mesh, outline, surfaces: [cap, wall], edgeMaterial };
}

/** One part per drawable node. A node whose authored numbers give no geometry is skipped (the generators warn). */
export function buildParts(model: SceneModel): GeneratedPart[] {
  const { centre } = model;
  if (!centre) return [];
  const parts: GeneratedPart[] = [];
  for (const node of model.nodes) {
    let part: GeneratedPart | null = null;
    switch (node.kind) {
      case 'room':
        part = slabPart(node, roomSlabGeometry(node, centre), roomOutlineSegments(node, centre));
        break;
      case 'door':
        part = doorPart(node, centre);
        break;
      case 'deck_floor': {
        const geometry = deckPlateGeometry(node.outlines, node.floorY, centre);
        part = geometry ? slabPart(node, geometry, null) : null;
        break;
      }
      case 'hull':
        part = hullPart(node, centre);
        break;
    }
    if (part) parts.push(part);
  }
  return parts;
}

/** Every mesh and outline under one root (unrotated), with its world box for the grid and the camera fit. */
export function assembleRoot(parts: GeneratedPart[]): { root: THREE.Group; box: THREE.Box3 } {
  const root = new THREE.Group();
  for (const p of parts) {
    root.add(p.mesh);
    if (p.outline) root.add(p.outline);
  }
  root.updateMatrixWorld(true);
  return { root, box: new THREE.Box3().setFromObject(root) };
}

/**
 * Visibility, emphasis and door status, applied in place. Same rule as the glb hologram: a node shows when its
 * rooms are revealed or the viewer is the GM; a hidden room dims to 0.22 and another deck to 0.3, multiplied.
 */
export function applyNodeStyles(parts: GeneratedPart[], ctx: StyleContext): void {
  const { roomVisibility, doorStatus, currentDeckId = '', isGM = false } = ctx;
  for (const p of parts) {
    const revealed = isRevealed(p.extras, roomVisibility);
    const visible = revealed || isGM;
    p.mesh.visible = visible;
    if (p.outline) p.outline.visible = visible;
    const otherDeck = !!currentDeckId && !!p.extras.deck_id && p.extras.deck_id !== currentDeckId;
    const dim = nodeDim({ revealed, otherDeck });
    for (const s of p.surfaces) {
      const style = styleFor(s.extras, doorStatus);
      if (!style) continue;
      s.material.uniforms.uColor.value.set(style.color);
      s.material.uniforms.uOpacity.value = style.fill * dim;
    }
    if (p.edgeMaterial) {
      const style = styleFor(p.extras, doorStatus);
      if (style) p.edgeMaterial.color.set(style.color).multiplyScalar(style.edge * dim);
    }
  }
}

/** Release every geometry and material of the parts, once each. */
export function disposeParts(parts: GeneratedPart[]): void {
  for (const p of parts) {
    p.mesh.geometry.dispose();
    p.outline?.geometry.dispose();
    for (const s of p.surfaces) s.material.dispose();
    p.edgeMaterial?.dispose();
  }
}
