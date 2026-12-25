/**
 * hull — the default hull shells (Phase 38 plan 07, GEN-04, D-04..D-06).
 *
 * The browser draws one shell per deck from the authored hull polygons: the shared (manifest) hull merged with
 * that deck's own additions, standing on the deck floor and rising to the floor of the next higher distinct
 * level, so the side view shows the steps between decks. Nothing else is lofted here: the default hull is only
 * these stacked shells.
 *
 * Rings stay in unrotated grid coordinates (D-01); the ship root group rotates them. Authored hull data is
 * untrusted (T-38-18): `mergeHullsWith` drops malformed polygons with a warning, a hole inside no polygon is
 * dropped with a warning, and nothing here throws.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { HullDef } from '@/types/encounterMap';
import { mergeHullsWith } from '@/components/domain/encounter/hull/hullNormalizer';
import { pointInPolygon } from '@/utils/polygon2d';
import { deckFloorY, type Centre } from '../contract';
import { normaliseWinding } from '../windingNormalise';
import { consoleLog, type SceneLog } from '../sceneLog';
import { extrudeOutlines, ringFromPairs, ringSegmentPositions, type Outline, type Pt } from './shapes';

/** Outlines of one deck's shell: the merged hull polygons, each with the holes that lie inside it. */
export function hullShellOutlines(
  sharedHull: HullDef | null | undefined,
  deckHull: HullDef | null | undefined,
  log: SceneLog = consoleLog,
): Outline[] {
  let merged: ReturnType<typeof mergeHullsWith>;
  try {
    merged = mergeHullsWith((message) => log.warn(message), sharedHull, deckHull);
  } catch {
    log.warn('ship3d: skipped a hull that could not be read');
    return [];
  }
  if (!merged) return [];

  const outlines: Outline[] = [];
  for (const raw of merged.polygons) {
    const ring = ringFromPairs(raw);
    if (!ring) {
      log.warn('ship3d: dropped a hull polygon with no area or an oversized coordinate');
      continue;
    }
    outlines.push({ outer: normaliseWinding(ring, 'ccw'), holes: [] });
  }

  for (const rawHole of merged.holes) {
    const hole = ringFromPairs(rawHole);
    const owner = hole ? outlines.find((o) => pointInPolygon(hole[0], o.outer)) : undefined;
    if (!hole || !owner) {
      log.warn('ship3d: dropped a hull hole that lies inside no hull polygon');
      continue;
    }
    owner.holes.push(normaliseWinding(hole, 'cw'));
  }
  return outlines;
}

/**
 * Floor and ceiling of a deck's shell: it stands on the deck floor and rises to the floor of the next higher
 * DISTINCT level; the top deck, and a lone deck, rise by `spacing` (D-05).
 */
export function hullShellRange(
  level: number,
  distinctLevels: number[],
  lowestLevel: number,
  spacing: number,
): { y0: number; y1: number } {
  const y0 = deckFloorY(level, lowestLevel, spacing);
  const higher = distinctLevels.filter((l) => Number.isFinite(l) && l > level);
  const y1 = higher.length > 0 ? deckFloorY(Math.min(...higher), lowestLevel, spacing) : y0 + spacing;
  return { y0, y1 };
}

/** The shell solid, in world space: caps are group 0 and walls group 1. Empty when there is no outline. */
export function hullShellGeometry(outlines: Outline[], y0: number, y1: number, centre: Centre): BufferGeometry {
  if (outlines.length === 0) return new BufferGeometry();
  return extrudeOutlines(outlines, centre, y1 - y0, y0);
}

/** Explicit segments: the top loop, the bottom loop and one vertical per vertex (never a crease extraction). */
export function hullOutlineSegments(outlines: Outline[], y0: number, y1: number, centre: Centre): BufferGeometry {
  const rings: Pt[][] = outlines.flatMap((o) => [o.outer, ...o.holes]);
  const positions = [...ringSegmentPositions(rings, y1, centre), ...ringSegmentPositions(rings, y0, centre)];
  for (const ring of rings) {
    for (const p of ring) positions.push(p.x - centre.cx, y0, p.y - centre.cy, p.x - centre.cx, y1, p.y - centre.cy);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}
