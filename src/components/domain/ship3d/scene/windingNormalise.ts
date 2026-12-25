/**
 * windingNormalise — pure ring winding for the shape generators (Phase 38).
 *
 * Authored vertex order is not trusted: a clockwise outer ring and a counter-clockwise one must give the same
 * slab, with outward face normals. Nothing here touches three.js.
 */
export interface Pt {
  x: number;
  y: number;
}

/** Shoelace area: positive when the points run counter-clockwise in the plane they are given in. */
export function signedArea(points: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * A new array wound the asked way: `'ccw'` for outer rings, `'cw'` for holes. A ring with zero area has no
 * winding and is returned as a copy. The input is never mutated.
 */
export function normaliseWinding(points: Pt[], direction: 'ccw' | 'cw'): Pt[] {
  const copy = points.map((p) => ({ x: p.x, y: p.y }));
  const area = signedArea(copy);
  if (area === 0) return copy;
  const isCounterClockwise = area > 0;
  return isCounterClockwise === (direction === 'ccw') ? copy : copy.reverse();
}
