/**
 * doorWall - the wall run a door stands on, and the clamp that keeps a dragged door on it
 * (Phase 42 plan 02, D-05, D-06, UI-3, T-42-16).
 *
 * `resolveDoorWall` is called once, at press time, and the drag layer keeps the returned wall for the whole
 * drag. That is how D-06 (a door never changes wall, ends clamp) is enforced structurally: the helper only
 * ever knows the wall the door started on, so no pointer position can select another one. `clampAlongWall`
 * then turns any pointer ground position into a snapped, clamped, on-wall destination point.
 *
 * It only decides the destination point; the YAML write is buildDoorPositionEdit. The door `angle` is never
 * touched. Pure: no React, no three, never throws.
 */
import type { AuthoredDoor, GridRoom } from '@/types/encounterMap';
import {
  EPS,
  exteriorPolyline,
  findAllSharedEdges,
  mergeCollinearAdjacent,
  projectOntoSeg,
  segmentLength,
  type Pt,
  type Seg,
} from './doorNormalizer';

/**
 * Assumption UI-3: a door steps half a cell along its wall. Shipped ladders already use 25.5 and doors use
 * whole numbers, so half steps keep every shipped position reachable. The single change point for D-05's step.
 */
export const DOOR_STEP_CELLS = 0.5;

/** One straight wall run, oriented so `start` has the smaller x, then the smaller y. */
export interface DoorWall {
  start: Pt;
  end: Pt;
  /** Unit vector from start to end. */
  dir: Pt;
  length: number;
}

/** A destination on the wall: grid position and the distance `t` from the wall's start. */
export interface AlongResult {
  x: number;
  y: number;
  t: number;
}

const round4 = (n: number): number => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? 0 : r;
};

/** Strip merge round-off (a diagonal run comes back as 8.9e-16) without costing any real precision. */
const clean = (n: number): number => {
  const r = Math.round(n * 1e9) / 1e9;
  return Object.is(r, -0) ? 0 : r;
};

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The run oriented from its smaller-x (then smaller-y) end, with its unit direction and length. */
function toWall(run: Seg): DoorWall | null {
  const cleaned: Seg = {
    a: { x: clean(run.a.x), y: clean(run.a.y) },
    b: { x: clean(run.b.x), y: clean(run.b.y) },
  };
  const length = segmentLength(cleaned);
  if (!isFiniteNum(length) || length <= EPS) return null;
  const aFirst =
    cleaned.a.x < cleaned.b.x - EPS || (Math.abs(cleaned.a.x - cleaned.b.x) <= EPS && cleaned.a.y <= cleaned.b.y);
  const start = aFirst ? cleaned.a : cleaned.b;
  const end = aFirst ? cleaned.b : cleaned.a;
  return {
    start,
    end,
    dir: { x: (end.x - start.x) / length, y: (end.y - start.y) / length },
    length,
  };
}

/** The runs a door may stand on: shared runs for an interior door, merged exterior runs for an exterior door. */
function candidateRuns(roomA: GridRoom, roomB: GridRoom | null): Seg[] {
  if (roomB) return findAllSharedEdges(roomA, roomB);
  const pts = exteriorPolyline(roomA);
  const segs: Seg[] = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1] });
  return mergeCollinearAdjacent(segs);
}

/**
 * The wall run the door's centre stands on, or null. An interior door (two rooms) uses their shared runs; an
 * exterior door (one room) uses the merged collinear exterior run, so a rect room's whole side and never a
 * unit edge, and never around a corner. The nearest run wins and must be within `EPS * 100` of the centre
 * (the tolerance resolvePosition uses). Null for an unknown room id, a centre on no run or a door wider than
 * its run.
 */
export function resolveDoorWall(
  door: Pick<AuthoredDoor, 'rooms' | 'position' | 'width'>,
  rooms: readonly GridRoom[],
): DoorWall | null {
  try {
    if (!door || !Array.isArray(door.rooms) || door.rooms.length < 1 || !Array.isArray(rooms)) return null;
    const { x, y } = door.position ?? ({} as { x?: number; y?: number });
    if (!isFiniteNum(x) || !isFiniteNum(y)) return null;
    const width = door.width ?? 1;
    if (!isFiniteNum(width) || width <= 0) return null;

    const roomA = rooms.find((r) => r?.id === door.rooms[0]);
    if (!roomA) return null;
    let roomB: GridRoom | null = null;
    if (door.rooms.length > 1) {
      roomB = rooms.find((r) => r?.id === door.rooms[1]) ?? null;
      if (!roomB) return null;
    }

    const centre: Pt = { x, y };
    let best: { run: Seg; perp: number } | null = null;
    for (const run of candidateRuns(roomA, roomB)) {
      const { perpDist } = projectOntoSeg(centre, run);
      if (best === null || perpDist < best.perp) best = { run, perp: perpDist };
    }
    if (!best || best.perp > EPS * 100) return null;

    const wall = toWall(best.run);
    if (!wall || width > wall.length + EPS) return null;
    return wall;
  } catch {
    return null;
  }
}

/**
 * Where a door of `width` ends up when dragged toward `grid` along `wall`. The point is projected onto the
 * wall line, its distance `t` from the wall start is snapped to the nearest multiple of `step` and clamped
 * into [width / 2, length - width / 2] (the end clamp wins over the snap, so an odd width can end on a
 * quarter value). The coordinate across the wall never changes. Null when the width exceeds the wall, or for
 * a bad wall, width, step or non-finite input.
 */
export function clampAlongWall(
  wall: DoorWall,
  grid: { x: number; y: number },
  width: number,
  step: number = DOOR_STEP_CELLS,
): AlongResult | null {
  try {
    if (!wall || !grid) return null;
    const { start, dir, length } = wall;
    if (!start || !dir || ![start.x, start.y, dir.x, dir.y, length].every(isFiniteNum)) return null;
    if (!isFiniteNum(grid.x) || !isFiniteNum(grid.y)) return null;
    if (!isFiniteNum(width) || width <= 0 || !isFiniteNum(step) || step <= 0) return null;
    if (width > length + EPS) return null;

    const lo = width / 2;
    const hi = length - width / 2;
    const raw = (grid.x - start.x) * dir.x + (grid.y - start.y) * dir.y;
    const snapped = Math.round(raw / step) * step;
    const t = Math.min(Math.max(snapped, lo), Math.max(lo, hi));
    return {
      x: round4(start.x + dir.x * t),
      y: round4(start.y + dir.y * t),
      t: round4(t),
    };
  } catch {
    return null;
  }
}
