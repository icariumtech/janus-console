/**
 * Phase 38 plan 07, task 2 (GEN-04): the default hull is a stack of deck shells built from the merged hull
 * polygons. Headless, no WebGL; synthetic hulls against analytic areas and heights.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { BufferGeometry } from 'three';
import type { HullDef } from '@/types/encounterMap';
import { hullOutlineSegments, hullShellGeometry, hullShellOutlines, hullShellRange } from '../generate/hull';
import { signedArea } from '../windingNormalise';

const CENTRE = { cx: 0, cy: 0 };

afterEach(() => {
  vi.restoreAllMocks();
});

/** Sum of triangle areas over every group of one material index, in 3D. */
function groupArea(geometry: BufferGeometry, materialIndex: number): number {
  const pos = geometry.getAttribute('position');
  let total = 0;
  for (const group of geometry.groups) {
    if (group.materialIndex !== materialIndex) continue;
    for (let i = group.start; i + 2 < group.start + group.count; i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
      const ux = pos.getX(i + 1) - ax, uy = pos.getY(i + 1) - ay, uz = pos.getZ(i + 1) - az;
      const vx = pos.getX(i + 2) - ax, vy = pos.getY(i + 2) - ay, vz = pos.getZ(i + 2) - az;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      total += Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
    }
  }
  return total;
}

const RECT_10X6: [number, number][] = [[0, 0], [10, 0], [10, 6], [0, 6]];
const RECT_20X20: [number, number][] = [[20, 0], [40, 0], [40, 20], [20, 20]];
const SQUARE_A: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const SQUARE_B: [number, number][] = [[20, 0], [30, 0], [30, 10], [20, 10]];

describe('hullShellRange', () => {
  it('rises each shell to the floor of the next higher distinct level (levels 1, 2, 4 at spacing 3.2)', () => {
    const levels = [1, 2, 4];
    const one = hullShellRange(1, levels, 1, 3.2);
    const two = hullShellRange(2, levels, 1, 3.2);
    const four = hullShellRange(4, levels, 1, 3.2);
    expect(one.y0).toBeCloseTo(0);
    expect(one.y1).toBeCloseTo(3.2);
    expect(two.y0).toBeCloseTo(3.2);
    expect(two.y1).toBeCloseTo(9.6);
    expect(four.y0).toBeCloseTo(9.6);
    expect(four.y1).toBeCloseTo(12.8);
  });

  it('gives two decks at one level the same floor and the same rise to the next distinct level', () => {
    const levels = [1, 1, 2];
    const a = hullShellRange(1, levels, 1, 3.2);
    const b = hullShellRange(1, [...levels].reverse(), 1, 3.2);
    expect(a).toEqual(b);
    expect(a.y0).toBeCloseTo(0);
    expect(a.y1).toBeCloseTo(3.2);
  });

  it('measures a single deck from the lowest level, which is its own', () => {
    const { y0, y1 } = hullShellRange(3, [3], 3, 3.5);
    expect(y0).toBeCloseTo(0);
    expect(y1).toBeCloseTo(3.5);
  });
});

describe('hullShellOutlines', () => {
  it.each([
    ['the shared hull only', { polygon: RECT_10X6 }, undefined, 1],
    ['the deck hull only', undefined, { polygon: RECT_10X6 }, 1],
    ['both (merged)', { polygon: RECT_10X6 }, { polygon: RECT_20X20 }, 2],
    ['neither', undefined, null, 0],
  ] as [string, HullDef | undefined, HullDef | null | undefined, number][])('draws %s', (_label, shared, deck, count) => {
    expect(hullShellOutlines(shared ?? null, deck)).toHaveLength(count);
  });

  it('yields every polygon of a hull with both polygon and polygons', () => {
    const outlines = hullShellOutlines({ polygon: SQUARE_A, polygons: [SQUARE_B] }, null);
    expect(outlines).toHaveLength(2);
  });

  it('drops a polygon with fewer than 3 vertices or a non-finite coordinate with a warning and keeps its siblings', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = { polygons: [SQUARE_A, [[0, 0], [1, 1]], [[0, 0], [1, Number.NaN], [2, 2]], SQUARE_B] } as unknown as HullDef;
    const outlines = hullShellOutlines(bad, null);
    expect(outlines).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('pairs a hole with the first outer polygon that contains it', () => {
    const hole: [number, number][] = [[24, 4], [26, 4], [26, 6], [24, 6]];
    const outlines = hullShellOutlines({ polygons: [SQUARE_A, [[20, 0], [40, 0], [40, 20], [20, 20]]], holes: [hole] }, null);
    expect(outlines).toHaveLength(2);
    expect(outlines[0].holes).toHaveLength(0);
    expect(outlines[1].holes).toHaveLength(1);
  });

  it('drops a hole that lies inside no polygon, warning once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const outlines = hullShellOutlines({ polygon: SQUARE_A, holes: [[[50, 50], [52, 50], [52, 52], [50, 52]]] }, null);
    expect(outlines).toHaveLength(1);
    expect(outlines[0].holes).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('winds outer rings counter-clockwise and holes clockwise whichever way they were authored', () => {
    const hole: [number, number][] = [[4, 4], [4, 6], [6, 6], [6, 4]];
    const [outline] = hullShellOutlines({ polygon: [...SQUARE_A].reverse(), holes: [hole] }, null);
    expect(signedArea(outline.outer)).toBeGreaterThan(0);
    expect(signedArea(outline.holes[0])).toBeLessThan(0);
  });

  it('never throws on hostile input and returns no outline', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hostile = [{ polygon: 'nope' }, { polygons: 7 }, { holes: [[[0, 0], [1, 1], [2, 0]]] }, { polygon: [[0, 0], [1e12, 0], [1e12, 1]] }];
    for (const hull of hostile) {
      expect(() => hullShellOutlines(hull as unknown as HullDef, null)).not.toThrow();
      expect(hullShellOutlines(hull as unknown as HullDef, null)).toEqual([]);
    }
  });
});

describe('hullShellGeometry', () => {
  it('has cap area outer minus hole, group 0 for caps and group 1 for walls', () => {
    const outlines = hullShellOutlines({ polygon: SQUARE_A, holes: [[[4, 4], [6, 4], [6, 6], [4, 6]]] }, null);
    const geometry = hullShellGeometry(outlines, 0, 3.2, CENTRE);
    expect(new Set(geometry.groups.map((g) => g.materialIndex))).toEqual(new Set([0, 1]));
    expect(groupArea(geometry, 0) / 2).toBeCloseTo(96, 6);
  });

  it('has wall area equal to perimeter times height within 0.1%', () => {
    const outlines = hullShellOutlines({ polygon: RECT_10X6 }, null);
    const geometry = hullShellGeometry(outlines, 3.2, 9.6, CENTRE);
    const expected = 32 * (9.6 - 3.2);
    expect(Math.abs(groupArea(geometry, 1) - expected) / expected).toBeLessThanOrEqual(0.001);
  });

  it('spans y0 to y1 and keeps grid coordinates minus the centre, unrotated', () => {
    const outlines = hullShellOutlines({ polygon: RECT_10X6 }, null);
    const geometry = hullShellGeometry(outlines, 3.2, 9.6, { cx: 5, cy: 3 });
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(3.2);
    expect(box.max.y).toBeCloseTo(9.6);
    expect(box.min.x).toBeCloseTo(-5);
    expect(box.max.x).toBeCloseTo(5);
    expect(box.min.z).toBeCloseTo(-3);
    expect(box.max.z).toBeCloseTo(3);
  });

  it('returns an empty geometry for no outlines', () => {
    expect(hullShellGeometry([], 0, 3.2, CENTRE).getAttribute('position')).toBeUndefined();
  });
});

describe('hullOutlineSegments', () => {
  it('covers the top loop, the bottom loop and one vertical per vertex', () => {
    const outlines = hullShellOutlines({ polygon: RECT_10X6 }, null);
    const pos = hullOutlineSegments(outlines, 1, 4, CENTRE).getAttribute('position');
    expect(pos.count / 2).toBe(12);
    let top = 0, bottom = 0, vertical = 0;
    for (let i = 0; i < pos.count; i += 2) {
      const ya = pos.getY(i), yb = pos.getY(i + 1);
      if (ya === 4 && yb === 4) top++;
      else if (ya === 1 && yb === 1) bottom++;
      else if (Math.min(ya, yb) === 1 && Math.max(ya, yb) === 4) vertical++;
    }
    expect([top, bottom, vertical]).toEqual([4, 4, 4]);
  });

  it('draws a hole ring as well', () => {
    const outlines = hullShellOutlines({ polygon: SQUARE_A, holes: [[[4, 4], [6, 4], [6, 6], [4, 6]]] }, null);
    expect(hullOutlineSegments(outlines, 0, 3.2, CENTRE).getAttribute('position').count / 2).toBe(24);
  });

  it('is empty for no outlines', () => {
    expect(hullOutlineSegments([], 0, 3.2, CENTRE).getAttribute('position').count).toBe(0);
  });
});

describe('hull source', () => {
  it('builds no hull lofting of any kind (D-04)', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/domain/ship3d/scene/generate/hull.ts'), 'utf8');
    expect(source).not.toMatch(/profile|nacelle/i);
  });
});
