/**
 * contract — grid to world, deck height and the deck spacing fallback (Phase 38, plan 08).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { DOOR_STATUSES as TYPES_DOOR_STATUSES } from '@/types/encounterMap';
import {
  DEFAULT_DECK_SPACING,
  DOOR_STATUSES,
  deckFloorY,
  gridToWorld,
  resolveDeckSpacing,
} from '../contract';

afterEach(() => vi.restoreAllMocks());

describe('gridToWorld', () => {
  it('subtracts the ship centre: X = x - cx, Z = y - cy', () => {
    expect(gridToWorld(14, 1.5, { cx: 9.5, cy: 6 })).toEqual([4.5, -4.5]);
    expect(gridToWorld(9.5, 6, { cx: 9.5, cy: 6 })).toEqual([0, 0]);
  });
});

describe('deckFloorY', () => {
  it('is (level - lowestLevel) * spacing', () => {
    expect(deckFloorY(3, 1, 3.5)).toBe(7);
    expect(deckFloorY(1, 1, 3.5)).toBe(0);
  });

  it('gives two decks of the same level the same floor', () => {
    expect(deckFloorY(2, 1, 3.2)).toBe(deckFloorY(2, 1, 3.2));
  });

  it('defaults the spacing to 3.2', () => {
    expect(deckFloorY(2, 1)).toBeCloseTo(3.2, 12);
  });
});

describe('resolveDeckSpacing', () => {
  it('uses a valid number as given', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveDeckSpacing(3.5)).toBe(3.5);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, true, '3.5'])(
    'falls back to 3.2 with exactly one warning for %s',
    (bad) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(resolveDeckSpacing(bad)).toBe(3.2);
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it('falls back to 3.2 silently when the value is absent', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveDeckSpacing(undefined)).toBe(3.2);
    expect(DEFAULT_DECK_SPACING).toBe(3.2);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('door status list', () => {
  it('is the very same array object as the one in the types file', () => {
    expect(DOOR_STATUSES).toBe(TYPES_DOOR_STATUSES);
  });
});
