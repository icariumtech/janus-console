import { describe, expect, it } from 'vitest';
import {
  STACK_SLIDE_EASE,
  STACK_SLIDE_SECONDS,
  deckStackFromPayload,
  ghostOpacity,
  slotOffsetY,
  stackLayers,
  stackStepY,
} from '../deckStack';
import type { GhostDeck, MultiDeckMapData } from '../../../../../types/encounterMap';

const decksAt = (levels: number[]) => levels.map((level, i) => ({ id: `d${i + 1}`, level }));

const slotsOf = (decks: { id: string; level: number }[], activeId: string) =>
  stackLayers(decks, activeId).map((l) => [l.deckId, l.slot]);

describe('stackLayers', () => {
  it('gives a single deck no ghosts', () => {
    expect(slotsOf(decksAt([1]), 'd1')).toEqual([['d1', 0]]);
  });

  it('gives two decks one slot either side', () => {
    expect(slotsOf(decksAt([1, 2]), 'd1')).toEqual([
      ['d1', 0],
      ['d2', 1],
    ]);
    expect(slotsOf(decksAt([1, 2]), 'd2')).toEqual([
      ['d1', -1],
      ['d2', 0],
    ]);
  });

  it('gives the top of three decks slots -2, -1 and 0 with no upward ghosts', () => {
    expect(slotsOf(decksAt([1, 2, 3]), 'd3')).toEqual([
      ['d1', -2],
      ['d2', -1],
      ['d3', 0],
    ]);
  });

  it('keeps at most two layers on each side of a middle deck of six', () => {
    expect(slotsOf(decksAt([1, 2, 3, 4, 5, 6]), 'd3')).toEqual([
      ['d1', -2],
      ['d2', -1],
      ['d3', 0],
      ['d4', 1],
      ['d5', 2],
    ]);
  });

  it('keeps the window at the first deck of six', () => {
    expect(slotsOf(decksAt([1, 2, 3, 4, 5, 6]), 'd1')).toEqual([
      ['d1', 0],
      ['d2', 1],
      ['d3', 2],
    ]);
  });

  it('keeps the window at the last deck of six', () => {
    expect(slotsOf(decksAt([1, 2, 3, 4, 5, 6]), 'd6')).toEqual([
      ['d4', -2],
      ['d5', -1],
      ['d6', 0],
    ]);
  });

  it('is index-based, so gaps in level numbers still give neighbours', () => {
    expect(slotsOf(decksAt([1, 5, 9]), 'd2')).toEqual([
      ['d1', -1],
      ['d2', 0],
      ['d3', 1],
    ]);
  });

  it('ignores input order', () => {
    const sorted = decksAt([1, 2, 3, 4]);
    const shuffled = [sorted[2], sorted[0], sorted[3], sorted[1]];
    expect(stackLayers(shuffled, 'd2')).toEqual(stackLayers(sorted, 'd2'));
  });

  it('keeps a duplicate id once', () => {
    const decks = [...decksAt([1, 2, 3]), { id: 'd2', level: 2 }];
    expect(slotsOf(decks, 'd2')).toEqual([
      ['d1', -1],
      ['d2', 0],
      ['d3', 1],
    ]);
  });

  it('returns an empty list for an unknown active id', () => {
    expect(stackLayers(decksAt([1, 2, 3]), 'nope')).toEqual([]);
  });
});

describe('ghostOpacity', () => {
  it('is 1, 0.5, 0.25 and 0 at distance 0, 1, 2 and 3', () => {
    expect([0, 1, 2, 3].map(ghostOpacity)).toEqual([1, 0.5, 0.25, 0]);
  });

  it('never increases with distance', () => {
    const values = [0, 1, 2, 3, 4, 10].map(ghostOpacity);
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeLessThanOrEqual(values[i - 1]);
    }
  });

  it('keeps the active deck fully opaque', () => {
    expect(ghostOpacity(0)).toBe(1);
  });
});

describe('stackStepY', () => {
  it('is three grid cells', () => {
    expect(stackStepY(30)).toBe(90);
  });
});

describe('slotOffsetY', () => {
  it('draws higher slots higher on screen and lower slots lower', () => {
    expect(slotOffsetY(1, 90)).toBe(-90);
    expect(slotOffsetY(-1, 90)).toBe(90);
    expect(slotOffsetY(2, 90)).toBe(-180);
  });

  it('returns a positive zero for slot 0', () => {
    expect(Object.is(slotOffsetY(0, 90), 0)).toBe(true);
  });
});

describe('slide timing constants', () => {
  it('are 0.7 seconds with power2.inOut', () => {
    expect(STACK_SLIDE_SECONDS).toBe(0.7);
    expect(STACK_SLIDE_EASE).toBe('power2.inOut');
  });
});

describe('deckStackFromPayload', () => {
  const ghost = (id: string, level: number): GhostDeck => ({ id, level, rooms: [] });

  const payload = (overrides: Partial<MultiDeckMapData> = {}): MultiDeckMapData =>
    ({
      is_multi_deck: true,
      manifest: {
        decks: [
          { id: 'a', level: 3 },
          { id: 'b', level: 4 },
        ],
      },
      current_deck: {},
      current_deck_id: 'a',
      adjacent_decks: [ghost('b', 4)],
      ...overrides,
    }) as unknown as MultiDeckMapData;

  it('returns undefined for null and undefined maps', () => {
    expect(deckStackFromPayload(null, 1)).toBeUndefined();
    expect(deckStackFromPayload(undefined, 1)).toBeUndefined();
  });

  it('returns undefined when current_deck_id is missing', () => {
    expect(deckStackFromPayload(payload({ current_deck_id: '' }), 1)).toBeUndefined();
  });

  it('returns undefined for an empty or absent adjacent_decks', () => {
    expect(deckStackFromPayload(payload({ adjacent_decks: [] }), 1)).toBeUndefined();
    expect(deckStackFromPayload(payload({ adjacent_decks: undefined }), 1)).toBeUndefined();
  });

  it('takes activeLevel from the manifest entry of the active id', () => {
    const stack = deckStackFromPayload(payload(), 99);
    expect(stack).toBeDefined();
    expect(stack?.activeDeckId).toBe('a');
    expect(stack?.activeLevel).toBe(3);
    expect(stack?.decks).toHaveLength(1);
  });

  it('falls back to the supplied level when the manifest lacks the active deck', () => {
    const stack = deckStackFromPayload(
      payload({ manifest: { decks: [{ id: 'other', level: 7 }] } as unknown as MultiDeckMapData['manifest'] }),
      42,
    );
    expect(stack?.activeLevel).toBe(42);
  });

  it('maps a non-empty colliding_room_ids list to a Set of exactly those ids (D-22)', () => {
    const stack = deckStackFromPayload(payload({ colliding_room_ids: ['r1', 'r2'] }), 1);
    expect(stack?.collidingRoomIds).toBeInstanceOf(Set);
    expect([...(stack?.collidingRoomIds ?? [])].sort()).toEqual(['r1', 'r2']);
  });

  it('leaves collidingRoomIds off when the list is absent or empty', () => {
    const absent = deckStackFromPayload(payload(), 1);
    const empty = deckStackFromPayload(payload({ colliding_room_ids: [] }), 1);
    expect(absent && 'collidingRoomIds' in absent).toBe(false);
    expect(empty && 'collidingRoomIds' in empty).toBe(false);
  });
});
