/**
 * Phase 39 plan 03, task 3: vent polylines become flat world-space line segments (VIEW-05, D-R1); bad authored
 * numbers skip one vent with one warning, never throw (T-39-08). The real-data test reads demeter through the
 * shared deckplan helper.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VentPath } from '@/types/encounterMap';
import { VENT_LIFT, ventLinePositions } from '../generate/vents';
import { DETAIL_LIFT } from '../generate/details';
import { deckById, readDeckplan } from './helpers/deckplanFixture';

const CENTRE = { cx: 0, cy: 0 };
const FLOOR_Y = 3.2;

afterEach(() => {
  vi.restoreAllMocks();
});

function vent(id: string, points: unknown): VentPath {
  return { id, points: points as VentPath['points'] };
}

describe('ventLinePositions', () => {
  it('gives N-1 segments (6 numbers each) at the floor plus VENT_LIFT, in world space', () => {
    const out = ventLinePositions([vent('v', [[2, 3], [4, 3], [4, 6], [7, 6]])], { cx: 1, cy: 1 }, FLOOR_Y);
    expect(out).toHaveLength(3 * 6);
    expect(out.slice(0, 6)).toEqual([1, FLOOR_Y + VENT_LIFT, 2, 3, FLOOR_Y + VENT_LIFT, 2]);
    for (let i = 1; i < out.length; i += 3) expect(out[i]).toBe(FLOOR_Y + VENT_LIFT);
  });

  it('lifts a vent slightly higher than a detail line so the two never z-fight', () => {
    expect(VENT_LIFT).toBeGreaterThan(DETAIL_LIFT);
  });

  it('skips a vent with fewer than 2 points, non-array points, or a bad coordinate, one warning each', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = [
      vent('one-point', [[0, 0]]),
      vent('not-array', 'nope'),
      vent('nan', [[0, 0], [Number.NaN, 1]]),
      vent('huge', [[0, 0], [20_000, 1]]),
      vent('ragged', [[0, 0], [1]]),
    ];
    for (const entry of bad) {
      warn.mockClear();
      expect(ventLinePositions([entry], CENTRE, FLOOR_Y)).toEqual([]);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain(entry.id);
    }
    warn.mockClear();
    const out = ventLinePositions([...bad, vent('ok', [[0, 0], [1, 0]])], CENTRE, FLOOR_Y);
    expect(out).toHaveLength(6);
    expect(warn).toHaveBeenCalledTimes(bad.length);
  });

  it('gives an empty array and no warning for 0 vents, and never mutates its input', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(ventLinePositions([], CENTRE, FLOOR_Y)).toEqual([]);
    expect(ventLinePositions(undefined, CENTRE, FLOOR_Y)).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    const vents = [vent('v', [[0, 0], [1, 0], [1, 1]])];
    const before = JSON.stringify(vents);
    ventLinePositions(vents, CENTRE, FLOOR_Y);
    expect(JSON.stringify(vents)).toBe(before);
  });

  it('builds every vent of the real demeter deck_a with none skipped', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const vents = deckById(readDeckplan('demeter').decks, 'deck_a').vents ?? [];
    expect(vents).toHaveLength(48);
    const expected = vents.reduce((sum, v) => sum + v.points.length - 1, 0);
    const out = ventLinePositions(vents, { cx: 40, cy: 30 }, 0);
    expect(out.length / 6).toBe(expected);
    expect(warn).not.toHaveBeenCalled();
  });
});
