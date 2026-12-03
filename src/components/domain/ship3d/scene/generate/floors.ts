/**
 * floors — deck plate geometry (Phase 38 plan 07).
 *
 * The plate is the flat slab under a deck's rooms: it stands on `floorY - FLOOR_T` and is `FLOOR_T` thick, the
 * same as the Blender DeckFloor. It is built from grid-space outlines (what `roomOutlines` returns), so it
 * stays independent of the scene-node type. Which rooms feed it (revealed rooms only for a player, D-16) is
 * decided by the model, never here.
 */
import type { BufferGeometry } from 'three';
import { FLOOR_T, type Centre } from '../contract';
import { extrudeOutlines, type Outline, type Pt } from './shapes';

function finiteRing(ring: Pt[]): boolean {
  return ring.length >= 3 && ring.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

/**
 * One extruded plate over every usable outline, or `null` when there is nothing to extrude. An outline with a
 * non-finite point (or fewer than 3 points) is skipped, a bad hole ring is dropped, and the whole call logs at
 * most one warning.
 */
export function deckPlateGeometry(outlines: Outline[], floorY: number, centre: Centre): BufferGeometry | null {
  if (outlines.length === 0) return null;
  if (!Number.isFinite(floorY)) {
    console.warn('ship3d: no deck plate for a non-finite floor height');
    return null;
  }
  let skipped = 0;
  const usable: Outline[] = [];
  for (const outline of outlines) {
    if (!finiteRing(outline.outer)) {
      skipped++;
      continue;
    }
    const holes = outline.holes.filter(finiteRing);
    skipped += outline.holes.length - holes.length;
    usable.push({ outer: outline.outer, holes });
  }
  if (skipped > 0) console.warn(`ship3d: skipped ${skipped} unusable deck plate ring(s)`);
  if (usable.length === 0) return null;
  return extrudeOutlines(usable, centre, FLOOR_T, floorY - FLOOR_T);
}
