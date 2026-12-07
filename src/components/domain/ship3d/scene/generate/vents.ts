/**
 * vents — flat vent polylines just above the floor (Phase 39 plan 03, VIEW-05, D-10, D-R1).
 *
 * Space: world X = grid x - cx, world Z = grid y - cy, Y is the supplied floor height plus `VENT_LIFT`.
 * No gating by room or by the vent toggle lives here: vents are a GM-toggled layer decided by the overlay
 * model, and the server withholds them from players (D-R1). Colour is a material concern.
 *
 * Authored numbers are untrusted (T-39-08): a vent with fewer than 2 points, a non-array `points`, or any
 * non-finite or oversized coordinate is skipped with one `console.warn` naming it, and its siblings still
 * build. Nothing here throws.
 */
import type { VentPath } from '@/types/encounterMap';
import { gridToWorld, type Centre } from '../contract';
import { consoleLog } from '../sceneLog';
import { usableCoordinate } from './details';

/** Slightly above `DETAIL_LIFT`, so a vent drawn over a detail line does not z-fight. */
export const VENT_LIFT = 0.015;

/** The vent's points when it is usable, or the reason it is not. */
function pointsOf(vent: VentPath): [number, number][] | string {
  const points: unknown = vent?.points;
  if (!Array.isArray(points) || points.length < 2) return 'fewer than 2 points';
  for (const vertex of points) {
    if (!Array.isArray(vertex) || vertex.length !== 2 || !usableCoordinate(vertex[0]) || !usableCoordinate(vertex[1])) {
      return 'a non-finite or oversized coordinate';
    }
  }
  return points as [number, number][];
}

/** Explicit `LineSegments` position pairs for every consecutive point pair of every valid vent. */
export function ventLinePositions(vents: VentPath[] | undefined, centre: Centre, y: number): number[] {
  const positions: number[] = [];
  const lifted = y + VENT_LIFT;
  for (const vent of vents ?? []) {
    const points = pointsOf(vent);
    if (typeof points === 'string') {
      consoleLog.warn(`ship3d: skipped vent ${String(vent?.id)}: ${points}`);
      continue;
    }
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = gridToWorld(points[i][0], points[i][1], centre);
      const [bx, bz] = gridToWorld(points[i + 1][0], points[i + 1][1], centre);
      positions.push(ax, lifted, az, bx, lifted, bz);
    }
  }
  return positions;
}
