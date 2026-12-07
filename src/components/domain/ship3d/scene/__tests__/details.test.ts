/**
 * Phase 39 plan 03, task 2: blueprint detail entries become flat world-space line segments and fill
 * triangles; bad authored numbers skip one entry with one warning, never throw (T-39-08). Headless.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DetailEntry } from '@/types/encounterMap';
import { CIRCLE_SEGMENTS } from '../contract';
import { DETAIL_LIFT, detailFillPositions, detailLinePositions } from '../generate/details';

const CENTRE = { cx: 0, cy: 0 };
const FLOOR_Y = 3.2;

afterEach(() => {
  vi.restoreAllMocks();
});

const SQUARE: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Total area of the triangles in a flat position list, projected on the XZ plane. */
function xzArea(positions: number[]): number {
  let total = 0;
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const [ax, az, bx, bz, cx, cz] = [positions[i], positions[i + 2], positions[i + 3], positions[i + 5], positions[i + 6], positions[i + 8]];
    total += Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
  }
  return total;
}

describe('detailLinePositions', () => {
  it('gives 2 segments (12 numbers) for an open 3-point polyline and 3 when closed', () => {
    const points: [number, number][] = [[0, 0], [2, 0], [2, 2]];
    expect(detailLinePositions([{ points }], CENTRE, FLOOR_Y)).toHaveLength(12);
    expect(detailLinePositions([{ points, closed: true }], CENTRE, FLOOR_Y)).toHaveLength(18);
  });

  it('gives CIRCLE_SEGMENTS segments forming a closed ring of radius r around the centre point', () => {
    const out = detailLinePositions([{ circle: { cx: 5, cy: 7, r: 3 } }], { cx: 1, cy: 2 }, FLOOR_Y);
    expect(out).toHaveLength(CIRCLE_SEGMENTS * 6);
    for (let i = 0; i < out.length; i += 3) {
      expect(Math.hypot(out[i] - (5 - 1), out[i + 2] - (7 - 2))).toBeCloseTo(3, 4);
    }
    // closed: the end of every segment is the start of the next, and the last returns to the first
    for (let s = 0; s < CIRCLE_SEGMENTS; s++) {
      const end = s * 6 + 3;
      const nextStart = ((s + 1) % CIRCLE_SEGMENTS) * 6;
      expect(out[end]).toBeCloseTo(out[nextStart], 6);
      expect(out[end + 2]).toBeCloseTo(out[nextStart + 2], 6);
    }
  });

  it('lifts every Y to the floor plus DETAIL_LIFT and subtracts the centre from X and Z', () => {
    const out = detailLinePositions([{ points: [[4, 6], [8, 6]] }], { cx: 1, cy: 2 }, FLOOR_Y);
    expect(out).toEqual([3, FLOOR_Y + DETAIL_LIFT, 4, 7, FLOOR_Y + DETAIL_LIFT, 4]);
    expect(DETAIL_LIFT).toBeGreaterThan(0);
  });

  it('skips an entry with a NaN coordinate, an oversized one, too few points or both shapes, one warning each', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const good: DetailEntry = { points: [[0, 0], [1, 0]] };
    const bad: DetailEntry[] = [
      { points: [[0, 0], [Number.NaN, 1]] },
      { points: [[0, 0], [20_000, 1]] },
      { points: [[0, 0]] },
      { points: [[0, 0], [1, 1]], circle: { cx: 0, cy: 0, r: 1 } },
      { circle: { cx: 0, cy: 0, r: 0 } },
      {},
    ];
    for (const entry of bad) {
      warn.mockClear();
      expect(detailLinePositions([entry], CENTRE, FLOOR_Y)).toEqual([]);
      expect(warn).toHaveBeenCalledTimes(1);
    }
    warn.mockClear();
    const out = detailLinePositions([...bad, good], CENTRE, FLOOR_Y);
    expect(out).toHaveLength(6);
    expect(warn).toHaveBeenCalledTimes(bad.length);
    expect(String(warn.mock.calls[0][0])).toContain('0');
  });

  it('gives an empty array and no warning for an empty or undefined list', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(detailLinePositions([], CENTRE, FLOOR_Y)).toEqual([]);
    expect(detailLinePositions(undefined, CENTRE, FLOOR_Y)).toEqual([]);
    expect(detailFillPositions([], CENTRE, FLOOR_Y)).toEqual([]);
    expect(detailFillPositions(undefined, CENTRE, FLOOR_Y)).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('never mutates the input', () => {
    const entries: DetailEntry[] = [{ points: SQUARE.map((p) => [...p] as [number, number]), closed: true, filled: true }];
    const before = JSON.stringify(entries);
    detailLinePositions(entries, CENTRE, FLOOR_Y);
    detailFillPositions(entries, CENTRE, FLOOR_Y);
    expect(JSON.stringify(entries)).toBe(before);
  });
});

describe('detailFillPositions', () => {
  it('fills a closed filled unit square with total area 1, lifted and facing up', () => {
    const out = detailFillPositions([{ points: SQUARE, closed: true, filled: true }], CENTRE, FLOOR_Y);
    expect(out).toHaveLength(2 * 9);
    expect(xzArea(out)).toBeCloseTo(1, 6);
    for (let i = 1; i < out.length; i += 3) expect(out[i]).toBeCloseTo(FLOOR_Y + DETAIL_LIFT, 6);
    for (let i = 0; i < out.length; i += 9) {
      const [ax, az, bx, bz, cx, cz] = [out[i], out[i + 2], out[i + 3], out[i + 5], out[i + 6], out[i + 8]];
      // face normal Y of (b - a) x (c - a) is positive: (b - a).z * (c - a).x - (b - a).x * (c - a).z
      expect((bz - az) * (cx - ax) - (bx - ax) * (cz - az)).toBeGreaterThan(0);
    }
  });

  it('triangulates a concave outline to its true area', () => {
    const l: [number, number][] = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]];
    expect(xzArea(detailFillPositions([{ points: l, closed: true, filled: true }], CENTRE, FLOOR_Y))).toBeCloseTo(12, 5);
  });

  it('fills a filled circle to within 0.3% of the 48-gon area', () => {
    const area = xzArea(detailFillPositions([{ circle: { cx: 0, cy: 0, r: 2 }, filled: true }], CENTRE, FLOOR_Y));
    const expected = 0.5 * CIRCLE_SEGMENTS * 4 * Math.sin((2 * Math.PI) / CIRCLE_SEGMENTS);
    expect(Math.abs(area - expected) / expected).toBeLessThanOrEqual(0.003);
  });

  it('gives nothing for an open, unfilled or filled-but-open entry', () => {
    expect(detailFillPositions([{ points: SQUARE, closed: true }], CENTRE, FLOOR_Y)).toEqual([]);
    expect(detailFillPositions([{ points: SQUARE, filled: true }], CENTRE, FLOOR_Y)).toEqual([]);
    expect(detailFillPositions([{ circle: { cx: 0, cy: 0, r: 1 } }], CENTRE, FLOOR_Y)).toEqual([]);
  });

  it('skips a bad entry without throwing and still builds its sibling; the line builder owns the warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const out = detailFillPositions(
      [{ points: [[0, 0], [Number.NaN, 1], [1, 1]], closed: true, filled: true }, { points: SQUARE, closed: true, filled: true }],
      CENTRE,
      FLOOR_Y,
    );
    expect(xzArea(out)).toBeCloseTo(1, 6);
    expect(warn).not.toHaveBeenCalled();
  });
});
