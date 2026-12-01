import { describe, expect, it } from 'vitest';
import {
  STACK_MARGIN_MULTIPLIER_MAX,
  STACK_SLIDE_EASE,
  STACK_SLIDE_SECONDS,
  computeStackSpacing,
  deckStackFromPayload,
  ghostOpacity,
  planStackTween,
  restValues,
  sanitizeShaftSizes,
  slotOffsetY,
  stackLayers,
  stackMarginMultiplier,
  stackStepY,
  valuesAt,
  verticalClearance,
  type LayerValues,
  type StackLayer,
  type StackTween,
} from '../deckStack';
import type { DeckHullEntry, GhostDeck, MultiDeckMapData } from '../../../../../types/encounterMap';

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

describe('stackStepY (the fixed last-resort fallback, G-35-1)', () => {
  it('is three grid cells', () => {
    expect(stackStepY(30)).toBe(90);
  });
});

// ---------------------------------------------------------------------------
// G-35-1: the step is the tallest vertical slice of the union hull plus a cell.
// Oracles are closed forms, never the code's own output.
// ---------------------------------------------------------------------------

const P = (...pts: [number, number][]) => pts.map(([x, y]) => ({ x, y }));
const near6 = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

describe('verticalClearance (G-35-1)', () => {
  it('measures convex shapes, vertical edges included', () => {
    expect(verticalClearance([P([0, 0], [100, 0], [100, 40], [0, 40])])).toBe(40);
    expect(verticalClearance([P([0, 10], [20, 0], [40, 10], [20, 20])])).toBe(20);
    expect(verticalClearance([P([0, 0], [0, 10], [20, 0])])).toBe(10);
  });

  it('measures concave L, U and C shapes through their extreme crossings', () => {
    expect(verticalClearance([P([0, 0], [40, 0], [40, 10], [10, 10], [10, 40], [0, 40])])).toBe(40);
    // U opening upward: arms are 40 tall, the cavity column alone would be 10.
    expect(
      verticalClearance([P([0, 0], [10, 0], [10, 30], [20, 30], [20, 0], [30, 0], [30, 40], [0, 40])]),
    ).toBe(40);
    // C opening right: a slice through the open side counts the span of its outer crossings.
    expect(
      verticalClearance([P([0, 0], [40, 0], [40, 10], [10, 10], [10, 30], [40, 30], [40, 40], [0, 40])]),
    ).toBe(40);
  });

  it('counts the gap between parts that overlap in x and each part alone otherwise', () => {
    expect(
      verticalClearance([P([0, 0], [10, 0], [10, 10], [0, 10]), P([0, 50], [10, 50], [10, 60], [0, 60])]),
    ).toBe(60);
    expect(
      verticalClearance([P([0, 0], [10, 0], [10, 10], [0, 10]), P([20, 100], [30, 100], [30, 120], [20, 120])]),
    ).toBe(20);
  });

  it('gives 0 for empty and degenerate input', () => {
    expect(verticalClearance([])).toBe(0);
    expect(verticalClearance([[]])).toBe(0);
    expect(verticalClearance([P([3, 4])])).toBe(0);
    expect(verticalClearance([P([0, 5], [10, 5])])).toBe(0);
  });

  it('counts a vertical edge exactly', () => {
    expect(verticalClearance([P([0, 0], [0, 50], [10, 25])])).toBe(50);
  });

  it('counts a narrow spike a sampler would miss', () => {
    const body = P([0, 40], [51.3, 40], [51.5, 0], [51.7, 40], [100, 40], [100, 50], [0, 50]);
    expect(near6(verticalClearance([body]))).toBe(50);
  });

  it('ignores non-finite points and is invariant under reversal, translation and mirroring', () => {
    const shape = P([0, 0], [40, 0], [40, 10], [10, 10], [10, 40], [0, 40]);
    const dirty = [...shape, { x: NaN, y: 5 }, { x: 3, y: Infinity }];
    expect(verticalClearance([dirty])).toBe(40);
    expect(verticalClearance([[{ x: NaN, y: NaN }, { x: Infinity, y: 1 }]])).toBe(0);
    expect(verticalClearance([[...shape].reverse()])).toBe(40);
    expect(verticalClearance([shape.map((p) => ({ x: p.x + 7, y: p.y - 13 }))])).toBe(40);
    expect(verticalClearance([shape.map((p) => ({ x: -p.x, y: p.y }))])).toBe(40);
  });
});

const sq = (n: number): [number, number][] => [
  [0, 0],
  [n, 0],
  [n, n],
  [0, n],
];
const L_HULL = {
  polygon: [
    [0, 0],
    [20, 0],
    [20, 5],
    [5, 5],
    [5, 20],
    [0, 20],
  ] as [number, number][],
};
const bareDeck = (id: string, extra: Partial<GhostDeck> = {}): GhostDeck => ({
  id,
  level: 1,
  unit_size: 30,
  rotation: 0,
  rooms: [],
  ...extra,
});
const SQ10_STEP = 10 * 30 * Math.SQRT1_2 + 30;
const base = { projection: 'iso' as const, rotationOffset: 0 as const };

describe('computeStackSpacing, hull stage (G-35-1)', () => {
  it('measures a manifest-only hull', () => {
    const r = computeStackSpacing({ ...base, decks: [bareDeck('a')], manifestHull: { polygon: sq(10) } });
    expect(r.source).toBe('hull');
    expect(r.stepY).toBeCloseTo(SQ10_STEP, 3);
    expect(r.bounds!.maxY - r.bounds!.minY).toBeCloseTo(10 * 30 * Math.SQRT1_2, 3);
  });

  it('takes the union of every deck, whatever the order', () => {
    const a = bareDeck('a', { hull: { polygon: sq(14) } });
    const b = bareDeck('b');
    const expected = 14 * 30 * Math.SQRT1_2 + 30;
    for (const decks of [[a, b], [b, a]]) {
      expect(computeStackSpacing({ ...base, decks, manifestHull: { polygon: sq(10) } }).stepY).toBeCloseTo(expected, 3);
    }
  });

  it('reads the full-location hullDecks list when given', () => {
    const a = bareDeck('a');
    const b = bareDeck('b');
    const far = { id: 'c', unit_size: 30, rotation: 0, hull: { polygon: sq(16) } };
    const expected = 16 * 30 * Math.SQRT1_2 + 30;
    const manifestHull = { polygon: sq(10) };
    const entries = [
      { id: 'a', unit_size: 30 },
      { id: 'b', unit_size: 30 },
      far,
    ];
    expect(computeStackSpacing({ ...base, decks: [a, b], hullDecks: entries, manifestHull }).stepY).toBeCloseTo(expected, 3);
    expect(computeStackSpacing({ ...base, decks: [], hullDecks: entries, manifestHull }).stepY).toBeCloseTo(expected, 3);
    expect(
      computeStackSpacing({ ...base, decks: [a, b], hullDecks: [...entries].reverse(), manifestHull }).stepY,
    ).toBeCloseTo(expected, 3);
    // Omitted or empty: the window decks are measured instead.
    expect(computeStackSpacing({ ...base, decks: [a, b], manifestHull }).stepY).toBeCloseTo(SQ10_STEP, 3);
    expect(computeStackSpacing({ ...base, decks: [a, b], hullDecks: [], manifestHull }).stepY).toBeCloseTo(SQ10_STEP, 3);
  });

  it('projects an entry without a hull with its own unit_size and takes the margin from hullDecks', () => {
    const r = computeStackSpacing({
      ...base,
      decks: [],
      hullDecks: [{ id: 'a', unit_size: 60 }],
      manifestHull: { polygon: sq(10) },
    });
    expect(r.source).toBe('hull');
    expect(r.stepY).toBeCloseTo(10 * 60 * Math.SQRT1_2 + 60, 3);
  });

  it('applies a deck rotation like a view offset', () => {
    const r = computeStackSpacing({
      ...base,
      decks: [bareDeck('a', { rotation: 90 })],
      manifestHull: L_HULL,
    });
    expect(r.stepY).toBeCloseTo(20 * 30 * Math.SQRT1_2 + 30, 3);
  });

  it('is view-dependent: the four offsets of an L hull', () => {
    const steps = ([0, 90, 180, 270] as const).map((rotationOffset) =>
      computeStackSpacing({ ...base, rotationOffset, decks: [bareDeck('a')], manifestHull: L_HULL }).stepY,
    );
    const thin = 5 * 30 * Math.SQRT1_2 + 30;
    const long = 20 * 30 * Math.SQRT1_2 + 30;
    expect(steps[0]).toBeCloseTo(thin, 3);
    expect(steps[1]).toBeCloseTo(long, 3);
    expect(steps[2]).toBeCloseTo(thin, 3);
    expect(steps[3]).toBeCloseTo(long, 3);
  });

  it('sanitises unit_size and rotation without throwing', () => {
    const manifestHull = { polygon: sq(10) };
    for (const unit of [0, -5, NaN]) {
      const r = computeStackSpacing({ ...base, decks: [bareDeck('a', { unit_size: unit })], manifestHull });
      expect(r.stepY).toBeCloseTo(10 * 40 * Math.SQRT1_2 + 40, 3);
    }
    const r = computeStackSpacing({ ...base, decks: [bareDeck('a', { rotation: NaN })], manifestHull });
    expect(r.stepY).toBeCloseTo(SQ10_STEP, 3);
  });

  it('falls back to the fixed step when there is no outline at all', () => {
    const r = computeStackSpacing({ ...base, decks: [bareDeck('a')], manifestHull: undefined });
    expect(r.source).toBe('fixed');
    expect(r.stepY).toBe(stackStepY(30));
    expect(r.bounds).toBeNull();
    const none = computeStackSpacing({ ...base, decks: [], manifestHull: undefined });
    expect(none.source).toBe('fixed');
    expect(none.stepY).toBe(stackStepY(40));
  });
});

describe('computeStackSpacing, room stage (G-35-1)', () => {
  const withRooms = (id: string, rooms: unknown, extra: Partial<GhostDeck> = {}) =>
    bareDeck(id, { rooms: rooms as GhostDeck['rooms'], ...extra });
  const rect = (w: number, h: number, extra: Record<string, unknown> = {}) => ({ x: 0, y: 0, w, h, ...extra });
  const noHull = { ...base, manifestHull: undefined };

  it('measures rects; an inner room and a chamfer change nothing', () => {
    const big = { id: 'big', rects: [rect(4, 4)] };
    const inner = { id: 'inner', rects: [rect(2, 2)] };
    const r = computeStackSpacing({ ...noHull, decks: [withRooms('a', [big]), withRooms('b', [big, inner])] });
    expect(r.source).toBe('rooms');
    expect(r.stepY).toBeCloseTo(4 * 30 * Math.SQRT1_2 + 30, 3);
    const chamfered = { id: 'c', rects: [rect(4, 4, { chamfer: 1 })] };
    expect(computeStackSpacing({ ...noHull, decks: [withRooms('a', [chamfered])] }).stepY).toBeCloseTo(
      4 * 30 * Math.SQRT1_2 + 30,
      3,
    );
  });

  it('measures a polygon room and ignores its holes', () => {
    const poly = {
      id: 'p',
      polygon: [[0, 0], [4, 0], [4, 3], [0, 3]],
      holes: [[[1, 1], [9, 1], [9, 2]]],
    };
    const r = computeStackSpacing({ ...noHull, decks: [withRooms('a', [poly])] });
    expect(r.source).toBe('rooms');
    expect(r.stepY).toBeCloseTo(3 * 30 * Math.SQRT1_2 + 30, 3);
  });

  it('measures a circle room', () => {
    const r = computeStackSpacing({ ...noHull, decks: [withRooms('a', [{ id: 'o', circle: { cx: 5, cy: 5, r: 3 } }])] });
    expect(r.source).toBe('rooms');
    expect(r.stepY).toBeCloseTo(3 * 30 + 30, 3);
  });

  it('counts only rooms the predicate allows', () => {
    const wide = { id: 'wide', rects: [rect(20, 20)] };
    const small = { id: 'small', rects: [rect(2, 2)] };
    const calls: string[] = [];
    const r = computeStackSpacing({
      ...noHull,
      decks: [withRooms('a', [wide, small])],
      isRoomIncluded: (id) => {
        calls.push(id);
        return id !== 'wide';
      },
    });
    expect(r.stepY).toBeCloseTo(2 * 30 * Math.SQRT1_2 + 30, 3);
    expect(calls).toContain('wide');
  });

  it('never calls the predicate on the hull path, and a huge room does not widen the hull step', () => {
    let called = 0;
    const r = computeStackSpacing({
      ...base,
      manifestHull: { polygon: sq(10) },
      decks: [withRooms('a', [{ id: 'huge', rects: [rect(80, 80)] }])],
      isRoomIncluded: () => {
        called += 1;
        return true;
      },
    });
    expect(r.source).toBe('hull');
    expect(r.stepY).toBeCloseTo(SQ10_STEP, 3);
    expect(called).toBe(0);
  });

  it('tolerates malformed rooms and falls back to the fixed step when nothing is usable', () => {
    const decks = [
      withRooms('a', null),
      withRooms('b', 'nope'),
      withRooms('c', [null, 7, { id: 5, rects: [rect(4, 4)] }, { id: 'x' }, { id: 'y', rects: [] }, { id: 'z', polygon: [[0, 0], [1, 1]] }]),
    ];
    const r = computeStackSpacing({ ...noHull, decks });
    expect(r.source).toBe('fixed');
    expect(r.stepY).toBe(stackStepY(30));
    expect(r.bounds).toBeNull();
  });

  it('with hullDecks but no polygon anywhere, measures the rooms of decks and takes the margin from hullDecks', () => {
    const r = computeStackSpacing({
      ...noHull,
      decks: [withRooms('a', [{ id: 'r', rects: [rect(4, 4)] }])],
      hullDecks: [{ id: 'a', unit_size: 60 }],
    });
    expect(r.source).toBe('rooms');
    expect(r.stepY).toBeCloseTo(4 * 30 * Math.SQRT1_2 + 60, 3);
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

  describe('deck_hulls (G-35-1)', () => {
    const HULL = { polygon: [[0, 0], [4, 0], [4, 4]] as [number, number][] };
    const entries = (): DeckHullEntry[] => [
      { id: 'a', level: 3, unit_size: 40, rotation: 0 },
      { id: 'b', level: 4, unit_size: 30, rotation: 90 },
      { id: 'far', level: 9, unit_size: 25, rotation: 180, hull: HULL },
    ];

    it('copies every entry into deckHulls and never mutates the payload', () => {
      const map = payload({ deck_hulls: entries() });
      const before = JSON.parse(JSON.stringify(map));
      const stack = deckStackFromPayload(map, 1);
      expect(stack?.deckHulls).toEqual(entries());
      expect(JSON.parse(JSON.stringify(map))).toEqual(before);
      // New objects, not the payload's own.
      expect(stack?.deckHulls?.[0]).not.toBe(map.deck_hulls?.[0]);
    });

    it('drops entries that are not objects or lack a string id, and keeps an entry with no hull', () => {
      const junk = [null, 'a', 7, { level: 1 }, { id: 5, level: 2 }, ...entries()] as unknown as DeckHullEntry[];
      const stack = deckStackFromPayload(payload({ deck_hulls: junk }), 1);
      expect(stack?.deckHulls?.map((e) => e.id)).toEqual(['a', 'b', 'far']);
      expect(stack?.deckHulls?.[0]).toEqual({ id: 'a', level: 3, unit_size: 40, rotation: 0 });
      expect(stack?.deckHulls?.[0] && 'hull' in stack.deckHulls[0]).toBe(false);
    });

    it('strips keys outside the five an entry may carry', () => {
      const planted = [{ id: 'a', level: 1, rooms: [{ id: 'x' }], secret: 's' }] as unknown as DeckHullEntry[];
      const stack = deckStackFromPayload(payload({ deck_hulls: planted }), 1);
      expect(Object.keys(stack?.deckHulls?.[0] ?? {}).sort()).toEqual(['id', 'level']);
    });

    it('leaves deckHulls off when the list is absent, not an array, empty or all invalid', () => {
      const bad = (deck_hulls: unknown) =>
        deckStackFromPayload(payload({ deck_hulls: deck_hulls as DeckHullEntry[] }), 1);
      for (const stack of [bad(undefined), bad('nope'), bad({}), bad([]), bad([null, { id: 1 }])]) {
        expect(stack).toBeDefined();
        expect(stack && 'deckHulls' in stack).toBe(false);
      }
    });

    it('keeps the gate: no adjacent_decks gives undefined even when deck_hulls exists', () => {
      expect(deckStackFromPayload(payload({ adjacent_decks: undefined, deck_hulls: entries() }), 1)).toBeUndefined();
      expect(deckStackFromPayload(payload({ adjacent_decks: [], deck_hulls: entries() }), 1)).toBeUndefined();
    });
  });

  describe('shaft_continuations (Phase 36, D-07)', () => {
    const withContinuations = (shaft_continuations: unknown) =>
      deckStackFromPayload(payload({ shaft_continuations: shaft_continuations as MultiDeckMapData['shaft_continuations'] }), 1);

    it('Test K1: maps the list into shaftContinuations, as new objects', () => {
      const list = [
        { shaft: 'S', direction: 'up' },
        { shaft: 'T', direction: 'down' },
      ] as const;
      const map = payload({ shaft_continuations: list.map((e) => ({ ...e })) });
      const stack = deckStackFromPayload(map, 1);
      expect(stack?.shaftContinuations).toEqual(list);
      expect(stack?.shaftContinuations?.[0]).not.toBe(map.shaft_continuations?.[0]);
    });

    it('Test K2: leaves shaftContinuations off when the list is absent, empty or not an array', () => {
      for (const stack of [withContinuations(undefined), withContinuations([]), withContinuations('up'), withContinuations({})]) {
        expect(stack).toBeDefined();
        expect(stack && 'shaftContinuations' in stack).toBe(false);
      }
    });

    it('Test K3: drops malformed entries, keeps the rest and never mutates the payload', () => {
      const junk = [
        null,
        'S',
        7,
        { shaft: '', direction: 'up' },
        { shaft: 5, direction: 'up' },
        { shaft: 'S', direction: 'left' },
        { shaft: 'S' },
        { shaft: 'S', direction: 'up', extra: 'planted' },
        { shaft: 'T', direction: 'down' },
      ];
      const map = payload({ shaft_continuations: junk as unknown as MultiDeckMapData['shaft_continuations'] });
      const before = JSON.parse(JSON.stringify(map));
      const stack = deckStackFromPayload(map, 1);
      expect(stack?.shaftContinuations).toEqual([
        { shaft: 'S', direction: 'up' },
        { shaft: 'T', direction: 'down' },
      ]);
      expect(Object.keys(stack?.shaftContinuations?.[0] ?? {}).sort()).toEqual(['direction', 'shaft']);
      expect(JSON.parse(JSON.stringify(map))).toEqual(before);
      expect('shaftContinuations' in withContinuations([null, { shaft: '', direction: 'up' }])!).toBe(false);
    });
  });

  describe('hidden_shaft_stops (Phase 36, D-13 amendment)', () => {
    const withHidden = (hidden_shaft_stops: unknown) =>
      deckStackFromPayload(payload({ hidden_shaft_stops: hidden_shaft_stops as MultiDeckMapData['hidden_shaft_stops'] }), 1);
    const good = () => ({ shaft: 'S', icon: 'ladder', position: { x: 2, y: 3 } });

    it('Test H2: rebuilds each entry to exactly shaft, icon and position, as new objects', () => {
      const planted = {
        ...good(),
        label: 'L',
        name: 'N',
        description: 'D',
        status: 'open',
        id: 'i',
        type: 'item',
        zzz_probe: 1,
        position: { x: 2, y: 3, extra: 'p' },
      };
      const map = payload({ hidden_shaft_stops: [planted] as unknown as MultiDeckMapData['hidden_shaft_stops'] });
      const before = JSON.parse(JSON.stringify(map));
      const stack = deckStackFromPayload(map, 1);
      expect(stack?.hiddenActiveStops).toEqual([good()]);
      expect(Object.keys(stack?.hiddenActiveStops?.[0] ?? {}).sort()).toEqual(['icon', 'position', 'shaft']);
      expect(Object.keys(stack?.hiddenActiveStops?.[0]?.position ?? {}).sort()).toEqual(['x', 'y']);
      expect(JSON.parse(JSON.stringify(map))).toEqual(before);
      // Shares no object with the payload.
      const entry = stack?.hiddenActiveStops?.[0];
      expect(entry).not.toBe(planted);
      expect(entry?.position).not.toBe(planted.position);
      (entry as { shaft: string }).shaft = 'changed';
      (entry?.position as { x: number }).x = 99;
      expect(JSON.parse(JSON.stringify(map))).toEqual(before);
    });

    it('Test H2: drops an entry with a room key, however harmless it looks', () => {
      const stack = withHidden([{ ...good(), room: 'r1' }, { ...good(), shaft: 'T' }, { ...good(), shaft: 'U', room: undefined }]);
      expect(stack?.hiddenActiveStops?.map((e) => e.shaft)).toEqual(['T']);
    });

    it('Test H2: drops unusable entries and keeps the usable ones', () => {
      const junk = [
        null,
        7,
        'S',
        [],
        { ...good(), shaft: '' },
        { ...good(), shaft: 5 },
        { ...good(), icon: 5 },
        { shaft: 'S', position: { x: 1, y: 1 } },
        { shaft: 'S', icon: 'ladder' },
        { ...good(), position: null },
        { ...good(), position: [1, 2] },
        { ...good(), position: { x: NaN, y: 1 } },
        { ...good(), position: { x: 1, y: Infinity } },
        { ...good(), position: { x: true, y: 1 } },
        { ...good(), position: { x: '1', y: 1 } },
        { ...good(), position: { x: 1 } },
        { ...good(), shaft: 'KEEP' },
      ];
      expect(withHidden(junk)?.hiddenActiveStops).toEqual([{ ...good(), shaft: 'KEEP' }]);
    });

    it('Test H2: gives no hiddenActiveStops for a non-array, an empty list or an all-bad list', () => {
      const bad = [undefined, 'S', {}, null, 4, [], [null, { ...good(), room: 'r' }]];
      for (const value of bad) {
        const stack = withHidden(value);
        expect(stack).toBeDefined();
        expect(stack && 'hiddenActiveStops' in stack).toBe(false);
      }
    });
  });

  describe('shaft_sizes (Phase 36, D-23)', () => {
    const withSizes = (shaft_sizes: unknown) =>
      deckStackFromPayload(payload({ shaft_sizes: shaft_sizes as MultiDeckMapData['shaft_sizes'] }), 1);

    it('Test H5: reads sizes through deckStackFromPayload and sanitizeShaftSizes as new objects', () => {
      const raw = { S: { w: 3, h: 2 } };
      const map = payload({ shaft_sizes: raw });
      const stack = deckStackFromPayload(map, 1);
      expect(stack?.shaftSizes).toEqual({ S: { w: 3, h: 2 } });
      expect(stack?.shaftSizes?.S).not.toBe(raw.S);
      expect(sanitizeShaftSizes(raw)).toEqual({ S: { w: 3, h: 2 } });
      expect(sanitizeShaftSizes(raw)?.S).not.toBe(raw.S);
    });

    it('Test H5: drops unusable entries, keeps usable siblings', () => {
      const raw = {
        zero: { w: 0, h: 1 },
        neg: { w: -1, h: 1 },
        nan: { w: NaN, h: 1 },
        big: { w: 20.5, h: 1 },
        bool: { w: true, h: 1 },
        str: { w: '3', h: 1 },
        nil: null,
        half: { w: 3 },
        arr: [3, 2],
        ok: { w: 2, h: 5, extra: 'x' },
      };
      expect(sanitizeShaftSizes(raw)).toEqual({ ok: { w: 2, h: 5 } });
      expect(withSizes(raw)?.shaftSizes).toEqual({ ok: { w: 2, h: 5 } });
    });

    it('Test H5: gives no shaftSizes for a non-object, an empty map or only unusable entries', () => {
      for (const value of [[{ w: 3, h: 2 }], 'S', null, 4, undefined, {}, { a: { w: 0, h: 0 }, b: null }]) {
        expect(sanitizeShaftSizes(value)).toBeUndefined();
        const stack = withSizes(value);
        expect(stack).toBeDefined();
        expect(stack && 'shaftSizes' in stack).toBe(false);
      }
    });

    it('Test H5: ids such as __proto__ and constructor stay ordinary and nothing is polluted', () => {
      const raw = JSON.parse('{"__proto__": {"w": 2, "h": 2}, "constructor": {"w": 3, "h": 1}, "S": {"w": 1.5, "h": 1}}');
      const out = sanitizeShaftSizes(raw);
      expect(Object.getPrototypeOf(out)).toBeNull();
      expect(Object.keys(out ?? {}).sort()).toEqual(['S', '__proto__', 'constructor']);
      expect(out?.['__proto__']).toEqual({ w: 2, h: 2 });
      expect(out?.['constructor']).toEqual({ w: 3, h: 1 });
      expect(({} as Record<string, unknown>).w).toBeUndefined();
      expect(({} as Record<string, unknown>).h).toBeUndefined();
      expect(Object.prototype).not.toHaveProperty('w');
    });
  });
});

const STEP = 90;

const layers = (pairs: [string, number][]): StackLayer[] => pairs.map(([deckId, slot]) => ({ deckId, slot }));

const tweenFor = (tweens: StackTween[], deckId: string): StackTween => {
  const found = tweens.filter((t) => t.deckId === deckId);
  expect(found).toHaveLength(1);
  return found[0];
};

describe('restValues', () => {
  it('is y 0 and opacity 1 for the active slot, with a positive zero', () => {
    const v = restValues(0, STEP);
    expect(v).toEqual({ y: 0, opacity: 1 });
    expect(Object.is(v.y, 0)).toBe(true);
  });

  it('offsets higher slots up and fades them by distance', () => {
    expect(restValues(2, STEP)).toEqual({ y: -180, opacity: 0.25 });
    expect(restValues(-1, STEP)).toEqual({ y: 90, opacity: 0.5 });
  });

  it('is fully transparent beyond the window', () => {
    expect(restValues(3, STEP).opacity).toBe(0);
  });
});

describe('planStackTween', () => {
  it('moves both layers of a two-deck switch up (Test A) and carries the D-10 timing', () => {
    const plan = planStackTween({
      prev: layers([['A', 0], ['B', 1]]),
      next: layers([['B', 0], ['A', -1]]),
      stepY: STEP,
    });
    expect(plan.seconds).toBe(0.7);
    expect(plan.ease).toBe('power2.inOut');
    expect(plan.tweens.some((t) => t.leaving)).toBe(false);
    const a = tweenFor(plan.tweens, 'A');
    expect(a.from).toEqual({ y: 0, opacity: 1 });
    expect(a.to).toEqual({ y: 90, opacity: 0.5 });
    const b = tweenFor(plan.tweens, 'B');
    expect(b.from).toEqual({ y: -90, opacity: 0.5 });
    expect(b.to).toEqual({ y: 0, opacity: 1 });
  });

  it('moves every layer of a three-deck stack (Test B)', () => {
    const plan = planStackTween({
      prev: layers([['A', -1], ['B', 0], ['C', 1]]),
      next: layers([['A', -2], ['B', -1], ['C', 0]]),
      stepY: STEP,
    });
    expect(tweenFor(plan.tweens, 'A')).toMatchObject({ from: { y: 90, opacity: 0.5 }, to: { y: 180, opacity: 0.25 } });
    expect(tweenFor(plan.tweens, 'B')).toMatchObject({ from: { y: 0, opacity: 1 }, to: { y: 90, opacity: 0.5 } });
    expect(tweenFor(plan.tweens, 'C')).toMatchObject({ from: { y: -90, opacity: 0.5 }, to: { y: 0, opacity: 1 } });
  });

  it('slides entering and leaving layers one stack shift behind and beyond their slots (Test C)', () => {
    const plan = planStackTween({
      prev: layers([['d1', -2], ['d2', -1], ['d3', 0], ['d4', 1], ['d5', 2]]),
      next: layers([['d2', -2], ['d3', -1], ['d4', 0], ['d5', 1], ['d6', 2]]),
      stepY: STEP,
    });
    const d1 = tweenFor(plan.tweens, 'd1');
    expect(d1.leaving).toBe(true);
    expect(d1.from).toEqual({ y: 180, opacity: 0.25 });
    expect(d1.to).toEqual({ y: 270, opacity: 0 });
    const d6 = tweenFor(plan.tweens, 'd6');
    expect(d6.leaving).toBe(false);
    expect(d6.from).toEqual({ y: -270, opacity: 0 });
    expect(d6.to).toEqual({ y: -180, opacity: 0.25 });
    const d2 = tweenFor(plan.tweens, 'd2');
    expect(d2.from.y).toBe(90);
    expect(d2.to.y).toBe(180);
  });

  it('starts every tween from live values when a slide was interrupted (Test D)', () => {
    const current: Record<string, LayerValues> = {
      A: { y: 40, opacity: 0.8 },
      B: { y: -60, opacity: 0.6 },
    };
    const plan = planStackTween({
      prev: layers([['A', 0], ['B', 1]]),
      next: layers([['B', 0], ['A', -1]]),
      current,
      stepY: STEP,
    });
    const a = tweenFor(plan.tweens, 'A');
    const b = tweenFor(plan.tweens, 'B');
    expect(a.from).toEqual({ y: 40, opacity: 0.8 });
    expect(b.from).toEqual({ y: -60, opacity: 0.6 });
    expect(a.to).toEqual({ y: 90, opacity: 0.5 });
    expect(b.to).toEqual({ y: 0, opacity: 1 });
  });

  it('keeps a layer still exiting from an interrupted slide fading out from its live values (Test E)', () => {
    const plan = planStackTween({
      prev: layers([['A', 0], ['B', 1], ['X', -2]]),
      next: layers([['B', 0], ['A', -1]]),
      current: { X: { y: 200, opacity: 0.1 } },
      stepY: STEP,
    });
    const x = tweenFor(plan.tweens, 'X');
    expect(x.leaving).toBe(true);
    expect(x.from).toEqual({ y: 200, opacity: 0.1 });
    expect(x.to.opacity).toBe(0);
  });

  it('starts a re-entering layer from its live values, not from opacity 0 (Test F)', () => {
    const plan = planStackTween({
      prev: layers([['A', 0], ['B', 1]]),
      next: layers([['B', 0], ['A', -1], ['R', -2]]),
      current: { R: { y: 150, opacity: 0.2 } },
      stepY: STEP,
    });
    const r = tweenFor(plan.tweens, 'R');
    expect(r.leaving).toBe(false);
    expect(r.from).toEqual({ y: 150, opacity: 0.2 });
    expect(r.to).toEqual({ y: 180, opacity: 0.25 });
  });

  it('falls back to a zero shift when no layer is shared (Test G)', () => {
    const plan = planStackTween({ prev: layers([['x', 0]]), next: layers([['y', 0]]), stepY: STEP });
    const x = tweenFor(plan.tweens, 'x');
    expect(x.leaving).toBe(true);
    expect(x.from).toEqual({ y: 0, opacity: 1 });
    expect(x.to).toEqual({ y: 0, opacity: 0 });
    const y = tweenFor(plan.tweens, 'y');
    expect(y.leaving).toBe(false);
    expect(y.from).toEqual({ y: 0, opacity: 0 });
    expect(y.to).toEqual({ y: 0, opacity: 1 });
  });

  it('lists next layers in next order then leaving layers in prev order, deterministically and without mutation (Test H)', () => {
    const prev = layers([['d1', -2], ['d2', -1], ['d3', 0], ['d4', 1], ['d5', 2]]);
    const next = layers([['d3', -2], ['d4', -1], ['d5', 0], ['d6', 1], ['d7', 2]]);
    const prevCopy = JSON.parse(JSON.stringify(prev));
    const nextCopy = JSON.parse(JSON.stringify(next));
    const input = { prev, next, stepY: STEP };
    const first = planStackTween(input);
    const second = planStackTween(input);
    expect(first).toEqual(second);
    expect(first.tweens.map((t) => t.deckId)).toEqual(['d3', 'd4', 'd5', 'd6', 'd7', 'd1', 'd2']);
    expect(prev).toEqual(prevCopy);
    expect(next).toEqual(nextCopy);
  });

  it('does not depend on any viewer input, so GM and player compute identical tweens (D-11)', () => {
    const input = { prev: layers([['A', 0], ['B', 1]]), next: layers([['B', 0], ['A', -1]]), stepY: STEP };
    expect(planStackTween({ ...input })).toEqual(planStackTween({ ...input }));
    expect(Object.keys(planStackTween(input)).sort()).toEqual(['ease', 'seconds', 'tweens']);
  });
});

describe('valuesAt (Phase 36, D-14)', () => {
  const planA = () =>
    planStackTween({ prev: layers([['A', 0], ['B', 1]]), next: layers([['B', 0], ['A', -1]]), stepY: STEP });
  const planC = () =>
    planStackTween({
      prev: layers([['d1', -2], ['d2', -1], ['d3', 0], ['d4', 1], ['d5', 2]]),
      next: layers([['d2', -2], ['d3', -1], ['d4', 0], ['d5', 1], ['d6', 2]]),
      stepY: STEP,
    });

  it('equals each tween from at progress 0 and to at progress 1, with fade 1 for a layer that stays (Test F1)', () => {
    const plan = planA();
    const start = valuesAt(plan, 0);
    const end = valuesAt(plan, 1);
    for (const tween of plan.tweens) {
      expect(start[tween.deckId]).toEqual({ ...tween.from, fade: 1 });
      expect(end[tween.deckId]).toEqual({ ...tween.to, fade: 1 });
    }
  });

  it('is the midpoint of from and to at progress 0.5 (Test F2)', () => {
    const v = valuesAt(planA(), 0.5);
    expect(v.A.y).toBeCloseTo(45, 9);
    expect(v.A.opacity).toBeCloseTo(0.75, 9);
    expect(v.B.y).toBeCloseTo(-45, 9);
    expect(v.B.opacity).toBeCloseTo(0.75, 9);
  });

  it('fades an entering layer in by its opacity ratio against its target (Test F3)', () => {
    const plan = planC();
    expect(valuesAt(plan, 0).d6.fade).toBe(0);
    expect(valuesAt(plan, 0.5).d6.fade).toBeCloseTo(0.5, 9);
    expect(valuesAt(plan, 1).d6.fade).toBe(1);
  });

  it('fades a leaving layer out by its opacity ratio against where it started (Test F4)', () => {
    const plan = planC();
    expect(valuesAt(plan, 0).d1.fade).toBe(1);
    expect(valuesAt(plan, 0.5).d1.fade).toBeCloseTo(0.5, 9);
    expect(valuesAt(plan, 1).d1.fade).toBe(0);
  });

  it('starts from live values and keeps fade 1 for an entering layer interrupted above opacity 0 (Test F5)', () => {
    const plan = planStackTween({
      prev: layers([['A', 0], ['B', 1]]),
      next: layers([['B', 0], ['A', -1], ['R', -2]]),
      current: { A: { y: 40, opacity: 0.8 }, B: { y: -60, opacity: 0.6 }, R: { y: 150, opacity: 0.2 } },
      stepY: STEP,
    });
    const start = valuesAt(plan, 0);
    expect(start.A).toEqual({ y: 40, opacity: 0.8, fade: 1 });
    expect(start.B).toEqual({ y: -60, opacity: 0.6, fade: 1 });
    expect(start.R).toEqual({ y: 150, opacity: 0.2, fade: 1 });
  });

  it('clamps t, treats non-finite as 0, never mutates the plan, is deterministic and lists a layer once (Test F6)', () => {
    const plan = planC();
    const copy = JSON.parse(JSON.stringify(plan));
    expect(valuesAt(plan, -3)).toEqual(valuesAt(plan, 0));
    expect(valuesAt(plan, 7)).toEqual(valuesAt(plan, 1));
    expect(valuesAt(plan, Number.NaN)).toEqual(valuesAt(plan, 0));
    expect(valuesAt(plan, Number.POSITIVE_INFINITY)).toEqual(valuesAt(plan, 0));
    expect(valuesAt(plan, 0.3)).toEqual(valuesAt(plan, 0.3));
    expect(plan).toEqual(copy);
    expect(Object.keys(valuesAt(plan, 0.3)).sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6']);
    for (const f of Object.values(valuesAt(plan, 0.5))) {
      expect(Number.isNaN(f.y) || Number.isNaN(f.opacity) || Number.isNaN(f.fade)).toBe(false);
    }
  });
});

describe('stackMarginMultiplier (G-35-1: the svg box grows only as far as the stack needs)', () => {
  // The active band runs -20 to 120 (height 140); the union bounds 0 to 100; step 130; padding 10; base 4.
  const input = {
    bounds: { minY: 0, maxY: 100 },
    stepY: 130,
    deckCount: 3,
    band: { top: -20, bottom: 120 },
    pad: 10,
    base: 4,
  };

  it('is exported with a cap of 12', () => {
    expect(STACK_MARGIN_MULTIPLIER_MAX).toBe(12);
  });

  it('grows to cover a plus or minus 2 reach: (140 + 2 * (240 + 10)) / 140', () => {
    expect(stackMarginMultiplier(input)).toBeCloseTo((140 + 2 * (240 + 10)) / 140, 10);
    expect(stackMarginMultiplier(input)).toBeCloseTo(4.5714, 4);
  });

  it('uses the radius min(2, deckCount - 1): two decks need 2.714, below the base, so the base stays', () => {
    expect(stackMarginMultiplier({ ...input, deckCount: 2 })).toBe(4);
    expect(stackMarginMultiplier({ ...input, deckCount: 1 })).toBe(4);
    expect(stackMarginMultiplier({ ...input, deckCount: 0 })).toBe(4);
  });

  it('gives the base when there are no bounds', () => {
    expect(stackMarginMultiplier({ ...input, bounds: null })).toBe(4);
  });

  it('lets the larger side decide and stays symmetric: bounds -500 to 100', () => {
    expect(stackMarginMultiplier({ ...input, bounds: { minY: -500, maxY: 100 } })).toBeCloseTo(
      (140 + 2 * (740 + 10)) / 140,
      10,
    );
    // 1640 / 140; the plan's literal 11.4286 was an arithmetic slip, its formula is the one tested above.
    expect(stackMarginMultiplier({ ...input, bounds: { minY: -500, maxY: 100 } })).toBeCloseTo(11.7143, 4);
  });

  it('is capped at STACK_MARGIN_MULTIPLIER_MAX for huge bounds or a huge step', () => {
    expect(stackMarginMultiplier({ ...input, bounds: { minY: 0, maxY: 1e6 } })).toBe(STACK_MARGIN_MULTIPLIER_MAX);
    expect(stackMarginMultiplier({ ...input, stepY: 1e9 })).toBe(STACK_MARGIN_MULTIPLIER_MAX);
  });

  it('returns the base and never throws for non-finite input or an empty band', () => {
    const bad = [
      { ...input, stepY: NaN },
      { ...input, stepY: Infinity },
      { ...input, pad: NaN },
      { ...input, pad: Infinity },
      { ...input, bounds: { minY: NaN, maxY: 100 } },
      { ...input, bounds: { minY: 0, maxY: Infinity } },
      { ...input, band: { top: NaN, bottom: 120 } },
      { ...input, band: { top: -20, bottom: Infinity } },
      { ...input, band: { top: 10, bottom: 10 } },
      { ...input, band: { top: 10, bottom: -10 } },
    ];
    for (const b of bad) expect(stackMarginMultiplier(b)).toBe(4);
  });

  it('never drops below the base and never exceeds the larger of the base and the cap', () => {
    for (const stepY of [0, 1, 50, 130, 1e3, 1e6]) {
      for (const deckCount of [0, 1, 2, 3, 9]) {
        const m = stackMarginMultiplier({ ...input, stepY, deckCount });
        expect(m).toBeGreaterThanOrEqual(4);
        expect(m).toBeLessThanOrEqual(STACK_MARGIN_MULTIPLIER_MAX);
      }
    }
    // A base above the cap is returned as is, never reduced.
    expect(stackMarginMultiplier({ ...input, base: 20 })).toBe(20);
  });
});
