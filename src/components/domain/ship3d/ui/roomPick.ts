/**
 * roomPick - pure room picking for the 3D encounter view (Phase 39 plan 17, U-01, U-03, D-06, D-12, T-39-46).
 *
 * A tap's screen point is turned into a ray through the camera (the near-plane and far-plane points of its NDC
 * column, so the orthographic top-down camera and the perspective orbit camera share one code path), moved
 * into ship-root space so the yaw group's rotation is honoured, and intersected with the horizontal plane at
 * the room slab top. The ground point is converted to grid coordinates (the inverse of gridToWorld) and tested
 * against the room footprints.
 *
 * Picking is analytic: no mesh, no geometry and no ray-caster, so the draw-call budget is untouched (D-12).
 * Nothing here throws: non-finite input, a zero-sized canvas, a ray parallel to the plane, a plane behind the
 * camera and malformed rooms give null or are skipped.
 *
 * No React in here. The picker, the overlay and the composition import this module; it imports no scene
 * content builder.
 */
import * as THREE from 'three';
import type { GridRoom } from '@/types/encounterMap';
import type { Centre } from '../scene/contract';

/** Everything the picker needs to resolve a room from a tap. */
export interface RoomPickInput {
  rooms: readonly GridRoom[];
  centre: Centre;
  /** Ship-root Y of the room slab top (deck floor Y plus ROOM_T). */
  groundY: number;
}

const near = new THREE.Vector3();
const far = new THREE.Vector3();

/**
 * Where the camera ray through `screen` (CSS px in the canvas, origin top-left, y down) meets the horizontal
 * plane y = groundY, as { x, z } in ship-root space (world space when `root` is null). Null when the input is
 * non-finite, the canvas has no size, the ray is parallel to the plane or the plane lies behind the near
 * point or beyond the far plane. The camera's matrices must be current.
 */
export function groundPointAt(
  screen: { x: number; y: number },
  camera: THREE.Camera,
  size: { width: number; height: number },
  root: THREE.Object3D | null,
  groundY: number,
): { x: number; z: number } | null {
  if (![screen.x, screen.y, size.width, size.height, groundY].every(Number.isFinite)) return null;
  if (size.width <= 0 || size.height <= 0) return null;
  const ndcX = (screen.x / size.width) * 2 - 1;
  const ndcY = -(screen.y / size.height) * 2 + 1;
  near.set(ndcX, ndcY, -1).unproject(camera);
  far.set(ndcX, ndcY, 1).unproject(camera);
  if (root) {
    root.updateWorldMatrix(true, false);
    root.worldToLocal(near);
    root.worldToLocal(far);
  }
  const dy = far.y - near.y;
  if (!Number.isFinite(dy) || Math.abs(dy) < 1e-9) return null;
  const t = (groundY - near.y) / dy;
  if (!Number.isFinite(t) || t < 0 || t > 1) return null;
  const x = near.x + t * (far.x - near.x);
  const z = near.z + t * (far.z - near.z);
  return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function inRect(r: unknown, gx: number, gy: number): boolean {
  if (!r || typeof r !== 'object') return false;
  const { x, y, w, h } = r as Record<string, unknown>;
  if (!finite(x) || !finite(y) || !finite(w) || !finite(h)) return false;
  return gx >= x && gx <= x + w && gy >= y && gy <= y + h;
}

function holds(room: GridRoom | undefined, gx: number, gy: number): boolean {
  if (!room || typeof room !== 'object') return false;
  const rects = Array.isArray(room.rects) ? room.rects : [];
  return rects.some((r) => inRect(r, gx, gy));
}

/**
 * The id of the room whose floor holds the grid point (gx, gy), or null. Never throws; a malformed room is
 * skipped.
 */
export function roomAtGrid(rooms: readonly GridRoom[], gx: number, gy: number): string | null {
  if (!finite(gx) || !finite(gy) || !Array.isArray(rooms)) return null;
  for (const room of rooms) {
    if (holds(room, gx, gy)) return room.id;
  }
  return null;
}
