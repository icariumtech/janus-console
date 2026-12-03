/**
 * windingNormalise — pure ring winding (Phase 38). RED stub: replaced by the implementation commit.
 */
export interface Pt {
  x: number;
  y: number;
}

export function signedArea(_points: Pt[]): number {
  return 0;
}

export function normaliseWinding(points: Pt[], _direction: 'ccw' | 'cw'): Pt[] {
  return [...points];
}
