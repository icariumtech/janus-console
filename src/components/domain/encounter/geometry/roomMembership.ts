/**
 * roomMembership - which room's floor holds a grid point (Phase 42 plan 02, D-02, D-03, A2, T-42-08).
 *
 * The one membership rule shared by the 3D drop verdict (ScenePicker, tokenDrop) and the surgical YAML
 * builders (buildAddPoiEdit, buildPoiRoomMoveEdit), so the verdict a drag shows is the room the edit writes.
 *
 * Three-free and React-free on purpose: the builders run in the editor bundle and in node tests without
 * WebGL. A room holds a point inside any of its rects, its circle (radius inclusive) or its polygon, and
 * outside every hole. Where several rooms hold the point the smallest floor area wins and an equal area goes
 * to the earlier room. Nothing here throws; a malformed room is skipped.
 */
import type { GridRoom } from '@/types/encounterMap';
import { pointInPolygon, type Point } from '@/utils/polygon2d';

/**
 * Assumption A2: the membership point of a cell is its centre. A cell corner can sit on an integer-vertex
 * room edge, where ray casting is undefined; the centre never does for integer-vertex rooms.
 */
export const MEMBERSHIP_OFFSET = 0.5;

/** The grid point a cell is tested at: its centre. The only place the +0.5 lives. */
export function membershipPoint(cell: { x: number; y: number }): { x: number; y: number } {
  return { x: cell.x + MEMBERSHIP_OFFSET, y: cell.y + MEMBERSHIP_OFFSET };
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

export interface Footprint {
  rects: { x: number; y: number; w: number; h: number }[];
  circle: { cx: number; cy: number; r: number } | null;
  polygon: Point[] | null;
  holes: Point[][];
  /** The largest of the rect, circle and polygon floor areas, used to rank overlapping rooms. */
  area: number;
}

/** The usable floor shapes of a room, or null for a malformed entry (never throws). */
export function footprintOf(room: GridRoom | undefined | null): Footprint | null {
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

export function holdsPoint(f: Footprint, gx: number, gy: number): boolean {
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
