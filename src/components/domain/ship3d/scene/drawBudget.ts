/**
 * drawBudget — count the draw calls of a three.js object tree, and hold it to the phone budget
 * (Phase 39 plan 07, D-12, VIEW-08).
 *
 * The count mirrors what three.js submits: one call per visible Mesh, Line, LineSegments, Points or InstancedMesh
 * with at least one vertex, and one per geometry group that has a material when the material is an array. It is a
 * unit-test and tooling helper, not a renderer: it never touches a WebGL context.
 */
import * as THREE from 'three';
import type { EncounterContent } from './buildEncounterContent';

/** Draw calls allowed for the active deck on a phone (VIEW-08). Never raised to make a test pass: merge further. */
export const DRAW_CALL_BUDGET = 150;

type Drawable = THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };

function isDrawable(object: THREE.Object3D): object is Drawable {
  return (
    (object as THREE.Mesh).isMesh === true ||
    (object as THREE.Line).isLine === true || // Line, LineSegments and LineLoop
    (object as THREE.Points).isPoints === true
  );
}

function visibleInChain(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    if (!o.visible) return false;
  }
  return true;
}

function callsOf(object: Drawable): number {
  const position = object.geometry?.getAttribute('position');
  if (!position || position.count === 0) return 0;
  const { material, geometry } = object;
  if (!Array.isArray(material)) return 1;
  const groups = geometry?.groups ?? [];
  if (groups.length === 0) return material.length;
  return groups.filter((g) => g.count > 0 && g.materialIndex !== undefined && g.materialIndex < material.length).length;
}

/**
 * Draw calls of one root or several. Every object is checked up its own parent chain, so a root that is
 * itself unattached still counts its visible children and skips a hidden ancestor of a counted object.
 */
export function countDrawCalls(root: THREE.Object3D | readonly THREE.Object3D[]): number {
  const roots = Array.isArray(root) ? (root as readonly THREE.Object3D[]) : [root as THREE.Object3D];
  let total = 0;
  for (const top of roots) {
    top.traverse((object) => {
      if (isDrawable(object) && visibleInChain(object)) total += callsOf(object);
    });
  }
  return total;
}

/** Draw calls of an encounter content: the merged root, every transient room group and the plate and hull parts. */
export function countContentDrawCalls(content: EncounterContent): number {
  const parts: THREE.Object3D[] = [content.root];
  for (const room of content.transient.values()) parts.push(room.group);
  for (const part of content.plateParts) {
    parts.push(part.mesh);
    if (part.outline) parts.push(part.outline);
  }
  return countDrawCalls(parts);
}
