/**
 * details — flat blueprint linework and faint fills lying just above a room floor (Phase 39 plan 03, D-07,
 * DET-04).
 *
 * Space: world X = grid x - cx, world Z = grid y - cy, Y is the supplied floor height plus `DETAIL_LIFT`.
 * These builders take entries that room gating and viewer rules (plan 04) have already let through. Stroke
 * width and fill opacity are material concerns, so no styling lives here.
 *
 * Authored numbers are untrusted (T-39-08): an entry with a missing, non-finite or oversized number, fewer
 * than 2 points, or both `points` and `circle` is skipped, and its siblings still build. The rules restate
 * the 2D detail normaliser's on purpose (no import of it: that seam belongs to the overlay model).
 * Nothing here throws.
 */
import { ShapeUtils, Vector2 } from 'three';
import type { DetailEntry } from '@/types/encounterMap';
import { CIRCLE_SEGMENTS, gridToWorld, type Centre } from '../contract';
import { consoleLog, quietLog, type SceneLog } from '../sceneLog';
import { circlePolygon, type Pt } from './shapes';

/** Epsilon above the floor, so a detail line never z-fights the slab. */
export const DETAIL_LIFT = 0.01;

/** No ship is anywhere near this many grid cells across; the same guard as shapes.ts. */
const MAX_EXTENT = 10_000;

/** A finite number inside the extent guard. Shared by the vent builder (same authored-number rules). */
export function usableCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_EXTENT;
}

/** A validated entry: its outline ring in grid space, and whether the ring closes. */
interface Primitive {
  ring: Pt[];
  closed: boolean;
  filled: boolean;
}

/** The reason an entry is unusable, or the primitive when it is fine. */
function primitiveOf(entry: DetailEntry): Primitive | string {
  if (!entry || typeof entry !== 'object') return 'not an object';
  const hasPoints = entry.points !== undefined && entry.points !== null;
  const hasCircle = entry.circle !== undefined && entry.circle !== null;
  if (!hasPoints && !hasCircle) return 'neither points nor circle present';
  if (hasPoints && hasCircle) return 'both points and circle present, exactly one expected';
  if (hasPoints) {
    const points = entry.points as unknown;
    if (!Array.isArray(points) || points.length < 2) return 'points has fewer than 2 vertices';
    const ring: Pt[] = [];
    for (const vertex of points) {
      if (!Array.isArray(vertex) || vertex.length !== 2 || !usableCoordinate(vertex[0]) || !usableCoordinate(vertex[1])) {
        return 'points has a non-finite or oversized coordinate';
      }
      ring.push({ x: vertex[0], y: vertex[1] });
    }
    return { ring, closed: entry.closed === true, filled: entry.filled === true };
  }
  const c = entry.circle as unknown as { cx: unknown; cy: unknown; r: unknown };
  if (!usableCoordinate(c.cx) || !usableCoordinate(c.cy) || !usableCoordinate(c.r) || c.r <= 0) {
    return 'circle has a non-finite or oversized number or a non-positive radius';
  }
  return { ring: circlePolygon(c.cx, c.cy, c.r, CIRCLE_SEGMENTS), closed: true, filled: entry.filled === true };
}

function primitives(entries: DetailEntry[] | undefined, log: SceneLog): Primitive[] {
  const out: Primitive[] = [];
  (entries ?? []).forEach((entry, index) => {
    const result = primitiveOf(entry);
    if (typeof result === 'string') log.warn(`ship3d: skipped detail entry ${index}: ${result}`);
    else out.push(result);
  });
  return out;
}

/**
 * Explicit `LineSegments` position pairs: consecutive points of each polyline, the closing pair when it is
 * closed, and every circle as a closed `CIRCLE_SEGMENTS` ring. This builder owns the warning for a skipped
 * entry (one per entry, naming its index).
 */
export function detailLinePositions(entries: DetailEntry[] | undefined, centre: Centre, y: number): number[] {
  const positions: number[] = [];
  const lifted = y + DETAIL_LIFT;
  for (const { ring, closed } of primitives(entries, consoleLog)) {
    // a 2-point "closed" polyline would draw its one edge twice
    const last = closed && ring.length > 2 ? ring.length : ring.length - 1;
    for (let i = 0; i < last; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const [ax, az] = gridToWorld(a.x, a.y, centre);
      const [bx, bz] = gridToWorld(b.x, b.y, centre);
      positions.push(ax, lifted, az, bx, lifted, bz);
    }
  }
  return positions;
}

/**
 * Triangle vertices for the faint fill of every filled closed polyline and filled circle, wound to face up.
 * Triangulated with three's `ShapeUtils`, so concave outlines work. Bad entries are skipped silently here:
 * the line builder runs over the same list and has already warned about each of them.
 */
export function detailFillPositions(entries: DetailEntry[] | undefined, centre: Centre, y: number): number[] {
  const positions: number[] = [];
  const lifted = y + DETAIL_LIFT;
  for (const { ring, closed, filled } of primitives(entries, quietLog)) {
    if (!filled || !closed) continue;
    const world = ring.map((p) => new Vector2(...gridToWorld(p.x, p.y, centre)));
    // a closing point equal to the first one would make a zero-length edge for the triangulator
    if (world.length > 1 && world[0].equals(world[world.length - 1])) world.pop();
    if (world.length < 3) continue;
    for (const [i, j, k] of ShapeUtils.triangulateShape(world, [])) {
      const [a, b, c] = [world[i], world[j], world[k]];
      // face normal Y of (b - a) x (c - a) is (b - a).z * (c - a).x - (b - a).x * (c - a).z; flip when it points down
      const up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) > 0;
      const [p, q] = up ? [b, c] : [c, b];
      positions.push(a.x, lifted, a.y, p.x, lifted, p.y, q.x, lifted, q.y);
    }
  }
  return positions;
}
