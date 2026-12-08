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
import { roomLabelGrid } from '@/components/domain/encounter/geometry/roomGeometry';
import { pointInPolygon, type Point } from '@/utils/polygon2d';
import { ROOM_T, gridToWorld, type Centre } from '../scene/contract';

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

/** A usable polygon: an array of at least 3 finite [x, y] pairs, as { x, y } points; otherwise null. */
function toPolygon(raw: unknown): Point[] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const out: Point[] = [];
  for (const p of raw) {
    if (!Array.isArray(p) || !finite(p[0]) || !finite(p[1])) return null;
    out.push({ x: p[0], y: p[1] });
  }
  return out;
}

function shoelaceArea(poly: Point[]): number {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  }
  return Math.abs(sum) / 2;
}

interface Footprint {
  rects: { x: number; y: number; w: number; h: number }[];
  circle: { cx: number; cy: number; r: number } | null;
  polygon: Point[] | null;
  holes: Point[][];
  /** The largest of the rect, circle and polygon floor areas, used to rank overlapping rooms. */
  area: number;
}

/** The usable floor shapes of a room, or null for a malformed entry (never throws). */
function footprintOf(room: GridRoom | undefined | null): Footprint | null {
  if (!room || typeof room !== 'object' || typeof room.id !== 'string') return null;
  const rects: Footprint['rects'] = [];
  if (Array.isArray(room.rects)) {
    for (const r of room.rects as unknown[]) {
      if (!r || typeof r !== 'object') continue;
      const { x, y, w, h } = r as Record<string, unknown>;
      if (finite(x) && finite(y) && finite(w) && finite(h)) rects.push({ x, y, w, h });
    }
  }
  const c = room.circle as Record<string, unknown> | undefined;
  const circle = c && finite(c.cx) && finite(c.cy) && finite(c.r) && c.r >= 0 ? { cx: c.cx, cy: c.cy, r: c.r } : null;
  const polygon = toPolygon(room.polygon);
  const holes: Point[][] = [];
  if (Array.isArray(room.holes)) {
    for (const h of room.holes as unknown[]) {
      const hole = toPolygon(h);
      if (hole) holes.push(hole);
    }
  }
  if (rects.length === 0 && !circle && !polygon) return null;
  const rectArea = rects.reduce((sum, r) => sum + Math.abs(r.w * r.h), 0);
  const circleArea = circle ? Math.PI * circle.r * circle.r : 0;
  const polyArea = polygon ? shoelaceArea(polygon) : 0;
  return { rects, circle, polygon, holes, area: Math.max(rectArea, circleArea, polyArea) };
}

function holdsPoint(f: Footprint, gx: number, gy: number): boolean {
  const inRect = f.rects.some((r) => gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h);
  const inCircle = f.circle !== null && (gx - f.circle.cx) ** 2 + (gy - f.circle.cy) ** 2 <= f.circle.r ** 2;
  const inPolygon = f.polygon !== null && pointInPolygon({ x: gx, y: gy }, f.polygon);
  if (!inRect && !inCircle && !inPolygon) return false;
  return !f.holes.some((hole) => pointInPolygon({ x: gx, y: gy }, hole));
}

/**
 * The id of the room whose floor holds the grid point (gx, gy), or null. A room holds a point inside any of
 * its rects, its circle (radius inclusive) or its polygon, and outside every hole. Where several rooms hold
 * the point the one with the smallest floor area wins and an equal area goes to the earlier room, so a small
 * room inside a large one stays selectable. A nameless corridor is a normal candidate. Never throws; a
 * malformed room is skipped.
 */
export function roomAtGrid(rooms: readonly GridRoom[], gx: number, gy: number): string | null {
  if (!finite(gx) || !finite(gy) || !Array.isArray(rooms)) return null;
  let bestId: string | null = null;
  let bestArea = Infinity;
  for (const room of rooms) {
    const f = footprintOf(room);
    if (!f || !holdsPoint(f, gx, gy)) continue;
    if (f.area < bestArea) {
      bestId = room.id;
      bestArea = f.area;
    }
  }
  return bestId;
}

/** Lift above the room slab so the card anchor never sits inside the floor (the label lift of labelAnchors). */
const ANCHOR_LIFT = 0.02;

export interface RoomAnchor {
  id: string;
  /** Ship-root space. Structurally a PickableAnchor. */
  position: [number, number, number];
}

/**
 * One card anchor per room, nameless rooms included: the room's label point (roomLabelGrid, without
 * label_offset) in ship-root space, lifted just above the room slab of that room's floor. For a concave room
 * the point can lie outside the floor.
 */
export function roomAnchors(
  rooms: readonly GridRoom[],
  centre: Centre,
  floorYOf: (roomId: string) => number,
): RoomAnchor[] {
  const out: RoomAnchor[] = [];
  for (const room of rooms) {
    if (!room || typeof room.id !== 'string') continue;
    const grid = roomLabelGrid(room);
    const [x, z] = gridToWorld(grid.gx, grid.gy, centre);
    out.push({ id: room.id, position: [x, floorYOf(room.id) + ROOM_T + ANCHOR_LIFT, z] });
  }
  return out;
}
