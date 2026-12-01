import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { activeDeckIdOf, buildGmDeckStack, collidingRoomIds, gmShaftContinuations } from '../gmDeckStack';
import { STACK_RADIUS } from '@/components/domain/encounter/geometry/deckStack';
import type { DeckWithRooms } from '@/services/encounterApi';

// The all-decks listing carries grid rooms at runtime although DeckWithRooms
// types `rooms` as the legacy RoomData[]; fixtures are cast through this helper.
type FixtureRoom = { id?: unknown; name?: string; hidden?: boolean; rects?: unknown[] };

const room = (id: string, extra: Partial<FixtureRoom> = {}): FixtureRoom => ({
  id,
  name: id.toUpperCase(),
  rects: [{ x: 0, y: 0, w: 2, h: 2 }],
  ...extra,
});

const deck = (
  id: string,
  level: number,
  rooms: FixtureRoom[],
  extra: Record<string, unknown> = {},
): DeckWithRooms =>
  ({ id, name: `Deck ${id}`, level, rooms, rotation: 0, unit_size: 40, hull: undefined, ...extra }) as unknown as DeckWithRooms;

const HULL = { polygon: [[0, 0], [10, 0], [10, 10]] as [number, number][] };

describe('activeDeckIdOf', () => {
  it('returns deck_id only when it is a non-empty string', () => {
    expect(activeDeckIdOf({ deck_id: 'main' })).toBe('main');
    expect(activeDeckIdOf({})).toBeUndefined();
    expect(activeDeckIdOf(null)).toBeUndefined();
    expect(activeDeckIdOf(undefined)).toBeUndefined();
    expect(activeDeckIdOf({ deck_id: 5 })).toBeUndefined();
    expect(activeDeckIdOf({ deck_id: '' })).toBeUndefined();
  });
});

describe('buildGmDeckStack', () => {
  const unique = () => [
    deck('a', 1, [room('a1'), room('a2', { hidden: true })], { rotation: 90, unit_size: 30, hull: HULL }),
    deck('b', 2, [room('b1')]),
    deck('c', 3, [room('c1'), room('c2')]),
  ];

  it('builds the stack from the other decks in input order, keeping hidden rooms and room references (D-07)', () => {
    const decks = unique();
    const result = buildGmDeckStack(decks, 'b');
    expect(result).toBeDefined();
    expect(result!.activeDeckId).toBe('b');
    expect(result!.activeLevel).toBe(2);
    expect(result!.decks.map((d) => d.id)).toEqual(['a', 'c']);
    const ghostA = result!.decks[0];
    expect(ghostA).toMatchObject({ id: 'a', name: 'Deck a', level: 1, rotation: 90, unit_size: 30, hull: HULL });
    expect(ghostA.rooms).toBe(decks[0].rooms);
    expect(ghostA.rooms).toHaveLength(2);
    expect(result!.decks[1].rooms).toBe(decks[2].rooms);
    expect('collidingRoomIds' in result!).toBe(false);
  });

  it('returns undefined when no stack applies', () => {
    expect(buildGmDeckStack(unique(), undefined)).toBeUndefined();
    expect(buildGmDeckStack(unique(), '')).toBeUndefined();
    expect(buildGmDeckStack(unique(), 'zzz')).toBeUndefined();
    expect(buildGmDeckStack([deck('a', 1, [room('a1')])], 'a')).toBeUndefined();
    expect(buildGmDeckStack([], 'a')).toBeUndefined();
  });

  it('ignores entries without an id and keeps a duplicate id once', () => {
    const decks = [
      deck('a', 1, [room('a1')]),
      { name: 'ghost', level: 2, rooms: [] } as unknown as DeckWithRooms,
      deck('b', 2, [room('b1')]),
      deck('b', 3, [room('b-dup')]),
    ];
    const result = buildGmDeckStack(decks, 'a');
    expect(result!.decks.map((d) => d.id)).toEqual(['b']);
    expect(result!.decks[0].rooms.map((r) => r.id)).toEqual(['b1']);
  });

  it('is memo-safe: deterministic and non-mutating', () => {
    const decks = unique();
    const snapshot = JSON.parse(JSON.stringify(decks));
    const first = buildGmDeckStack(decks, 'b');
    const second = buildGmDeckStack(decks, 'b');
    expect(second).toEqual(first);
    expect(JSON.parse(JSON.stringify(decks))).toEqual(snapshot);
  });

  describe('deckHulls (G-35-1)', () => {
    it('has one hull-only entry per unique deck, the active deck included, in listing order', () => {
      const result = buildGmDeckStack(unique(), 'b')!;
      expect(result.deckHulls).toEqual([
        { id: 'a', level: 1, unit_size: 30, rotation: 90, hull: HULL },
        { id: 'b', level: 2, unit_size: 40, rotation: 0 },
        { id: 'c', level: 3, unit_size: 40, rotation: 0 },
      ]);
      for (const entry of result.deckHulls!) {
        expect('rooms' in entry).toBe(false);
        expect(Object.keys(entry).every((k) => ['id', 'level', 'unit_size', 'rotation', 'hull'].includes(k))).toBe(true);
      }
    });

    it('is the same list whichever deck is active', () => {
      const expected = buildGmDeckStack(unique(), 'a')!.deckHulls;
      expect(expected).toHaveLength(3);
      for (const id of ['b', 'c']) expect(buildGmDeckStack(unique(), id)!.deckHulls).toEqual(expected);
    });

    it('is unchanged by colliding ids, keeps the first of a repeated id and ignores id-less entries', () => {
      const plain = [deck('A', 1, [room('a-only')]), deck('B', 2, [room('b-only')])];
      const colliding = [deck('A', 1, [room('shared')]), deck('B', 2, [room('shared')])];
      expect(buildGmDeckStack(colliding, 'A')!.deckHulls).toEqual(buildGmDeckStack(plain, 'A')!.deckHulls);
      const messy = [
        deck('a', 1, [room('a1')]),
        { name: 'ghost', level: 2, rooms: [] } as unknown as DeckWithRooms,
        deck('b', 2, [room('b1')]),
        deck('b', 3, [room('b-dup')], { unit_size: 99 }),
      ];
      const hulls = buildGmDeckStack(messy, 'a')!.deckHulls!;
      expect(hulls.map((h) => h.id)).toEqual(['a', 'b']);
      expect(hulls[1]).toEqual({ id: 'b', level: 2, unit_size: 40, rotation: 0 });
    });

    it('still returns undefined when no stack applies and does not mutate the listing', () => {
      const decks = unique();
      const snapshot = JSON.parse(JSON.stringify(decks));
      expect(buildGmDeckStack(decks, 'zzz')).toBeUndefined();
      expect(buildGmDeckStack([decks[0]], 'a')).toBeUndefined();
      buildGmDeckStack(decks, 'b');
      expect(JSON.parse(JSON.stringify(decks))).toEqual(snapshot);
    });
  });

  describe('D-22 colliding room ids', () => {
    const collide = () => [
      deck('A', 1, [room('shared'), room('a-only')]),
      deck('B', 2, [room('shared'), room('b-only'), room('b-hidden', { hidden: true })]),
      deck('C', 3, [room('c-only')]),
    ];

    it('drops the shared id from every ghost, keeps other rooms, leaves the active deck and the input untouched', () => {
      const decks = collide();
      const snapshot = JSON.parse(JSON.stringify(decks));
      const result = buildGmDeckStack(decks, 'A')!;
      expect(result.decks.map((d) => d.id)).toEqual(['B', 'C']);
      const ghostB = result.decks[0];
      expect(ghostB.rooms.map((r) => r.id)).toEqual(['b-only', 'b-hidden']);
      expect(ghostB.rooms.map((r) => r.id)).not.toContain('shared');
      expect(result.decks[1].rooms).toBe(decks[2].rooms);
      expect(result.decks.find((d) => d.id === 'A')).toBeUndefined();
      expect(decks[0].rooms.map((r) => (r as FixtureRoom).id)).toContain('shared');
      expect(JSON.parse(JSON.stringify(decks))).toEqual(snapshot);
      expect(result.collidingRoomIds).toEqual(new Set(['shared']));
    });

    it('is symmetric: the ghost A loses shared when B is active', () => {
      const result = buildGmDeckStack(collide(), 'B')!;
      expect(result.decks.map((d) => d.id)).toEqual(['A', 'C']);
      expect(result.decks[0].rooms.map((r) => r.id)).toEqual(['a-only']);
      expect(result.collidingRoomIds).toEqual(new Set(['shared']));
    });

    it('carries every colliding id on the stack', () => {
      const decks = collide();
      (decks[0].rooms as unknown as FixtureRoom[]).push(room('alpha'));
      (decks[2].rooms as unknown as FixtureRoom[]).push(room('alpha'));
      const result = buildGmDeckStack(decks, 'A')!;
      expect(result.collidingRoomIds).toEqual(new Set(['alpha', 'shared']));
      expect(result.decks[1].rooms.map((r) => r.id)).toEqual(['c-only']);
    });

    it('keeps the set location-wide: ids shared by two decks outside the window still count', () => {
      const decks = [
        ...collide(),
        deck('D', 6, [room('far'), room('d-only')]),
        deck('E', 7, [room('far'), room('e-only')]),
      ];
      const result = buildGmDeckStack(decks, 'A')!;
      expect(result.collidingRoomIds).toEqual(new Set(['shared', 'far']));
      expect(result.decks.find((d) => d.id === 'D')!.rooms.map((r) => r.id)).toEqual(['d-only']);
      expect(result.decks.find((d) => d.id === 'E')!.rooms.map((r) => r.id)).toEqual(['e-only']);
    });
  });
});

describe('collidingRoomIds', () => {
  it('returns exactly the ids occurring on more than one deck', () => {
    const decks = [
      deck('A', 1, [room('x'), room('y')]),
      deck('B', 2, [room('x'), room('z')]),
      deck('C', 3, [room('w')]),
    ];
    expect(collidingRoomIds(decks)).toEqual(new Set(['x']));
  });

  it('does not count a repeat inside one deck as a collision', () => {
    const decks = [deck('A', 1, [room('x'), room('x')]), deck('B', 2, [room('y')])];
    expect(collidingRoomIds(decks).size).toBe(0);
  });

  it('tolerates entries without an id, rooms that are not an array, and rooms without a string id', () => {
    const decks = [
      deck('A', 1, [room('x'), { name: 'no id' }, { id: 7 }, null as unknown as FixtureRoom]),
      { name: 'no id deck', level: 2, rooms: [room('x')] } as unknown as DeckWithRooms,
      { id: 'B', name: 'B', level: 3, rooms: 'nope' } as unknown as DeckWithRooms,
      deck('C', 4, [room('y')]),
    ];
    expect(collidingRoomIds(decks).size).toBe(0);
  });

  it('is inert once ids are unique: empty set, same room references, no collidingRoomIds key on the stack', () => {
    const decks = [deck('A', 1, [room('a1')]), deck('B', 2, [room('b1')]), deck('C', 3, [room('c1')])];
    expect(collidingRoomIds(decks).size).toBe(0);
    const result = buildGmDeckStack(decks, 'A')!;
    expect(result.decks[0].rooms).toBe(decks[1].rooms);
    expect(result.decks[1].rooms).toBe(decks[2].rooms);
    expect('collidingRoomIds' in result).toBe(false);
  });
});

// Phase 36 plan 09: the listing's per-deck `poi` and the GM continuation list (D-07, D-13, D-16).
const stop = (shaft: string, room?: string) => ({
  shaft,
  icon: 'ladder',
  position: { x: 2, y: 2 },
  ...(room ? { room } : {}),
});

/** A deck of the listing whose `poi` holds one stop per given shaft id, in a room named after the deck. */
const stopDeck = (id: string, level: number, shafts: string[]): DeckWithRooms =>
  deck(id, level, [room(`${id}_r`)], { poi: shafts.map((s) => stop(s, `${id}_r`)) });

const sixDecks = (stops: Record<string, string[]>): DeckWithRooms[] =>
  [1, 2, 3, 4, 5, 6].map((n) => stopDeck(`d${n}`, n, stops[`d${n}`] ?? []));

describe('buildGmDeckStack shaft stops (D-13, D-16)', () => {
  it('Test D1: copies each ghost deck\'s poi, room included, and none onto the active deck\'s ghost', () => {
    const decks = [
      deck('a', 1, [room('a_r')], { poi: [stop('S', 'a_r')] }),
      deck('b', 2, [room('b_r')], { poi: [stop('S', 'b_r')] }),
      deck('c', 3, [room('c_r')]),
    ];
    const result = buildGmDeckStack(decks, 'b')!;
    expect(result.decks.map((d) => d.id)).toEqual(['a', 'c']);
    expect(result.decks[0].poi).toEqual([stop('S', 'a_r')]);
    expect(result.decks[0].poi![0].room).toBe('a_r');
    expect(result.decks[1].poi).toBeUndefined();
    expect(result.decks.some((d) => d.id === 'b')).toBe(false);
    expect(JSON.stringify(result.decks)).not.toContain('b_r');
  });
});

describe('buildGmDeckStack shaft sizes (D-23)', () => {
  const two = () => [deck('a', 1, [room('a_r')]), deck('b', 2, [room('b_r')])];

  it('Test J3: sizes are sanitised like the player path and never change the two-argument result', () => {
    const decks = two();
    expect(buildGmDeckStack(decks, 'b', { S: { w: 3, h: 2 } })!.shaftSizes).toEqual({ S: { w: 3, h: 2 } });

    // Unusable entries are dropped, the usable sibling stays.
    const hostile = {
      zero: { w: 0, h: 1 },
      negative: { w: -1, h: 1 },
      nan: { w: NaN, h: 1 },
      fraction: { w: 20.5, h: 1 },
      bool: true,
      text: '3',
      nothing: null,
      partial: { w: 3 },
      list: [3, 2],
      S: { w: 3, h: 2 },
    };
    expect(buildGmDeckStack(decks, 'b', hostile)!.shaftSizes).toEqual({ S: { w: 3, h: 2 } });

    // No usable value, no key.
    for (const raw of [undefined, null, [], 'x', 5, {}, { zero: { w: 0, h: 1 } }, [{ w: 3, h: 2 }]]) {
      expect('shaftSizes' in buildGmDeckStack(decks, 'b', raw)!, String(JSON.stringify(raw))).toBe(false);
    }

    // Ids that name Object.prototype members stay ordinary ids.
    const proto = JSON.parse('{"__proto__": {"w": 3, "h": 2}, "constructor": {"w": 2, "h": 2}}');
    const result = buildGmDeckStack(decks, 'b', proto)!;
    expect(Object.keys(result.shaftSizes!).sort()).toEqual(['__proto__', 'constructor']);
    expect(result.shaftSizes!['__proto__']).toEqual({ w: 3, h: 2 });
    expect(result.shaftSizes!['constructor']).toEqual({ w: 2, h: 2 });
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).w).toBeUndefined();

    // No stack at all stays no stack.
    expect(buildGmDeckStack([deck('a', 1, [room('a_r')])], 'a', { S: { w: 3, h: 2 } })).toBeUndefined();
    expect(buildGmDeckStack(decks, 'zzz', { S: { w: 3, h: 2 } })).toBeUndefined();
    expect(buildGmDeckStack(decks, undefined, { S: { w: 3, h: 2 } })).toBeUndefined();

    // The two-argument call is the same as before.
    expect(buildGmDeckStack(decks, 'b')).toEqual(buildGmDeckStack(decks, 'b', undefined));
    expect('shaftSizes' in buildGmDeckStack(decks, 'b')!).toBe(false);
  });

  it('Test J4: the result is a copy, never the object passed in', () => {
    const sizes = { S: { w: 3, h: 2 } };
    const result = buildGmDeckStack(two(), 'b', sizes)!;
    expect(result.shaftSizes).not.toBe(sizes);
    expect(result.shaftSizes!.S).not.toBe(sizes.S);
    result.shaftSizes!.S.w = 9;
    delete result.shaftSizes!.S;
    expect(sizes).toEqual({ S: { w: 3, h: 2 } });
  });
});

describe('gmShaftContinuations (D-07, same rule as the server)', () => {
  it('Test D2: a shaft with two stops in the window and one above gives up', () => {
    const decks = sixDecks({ d3: ['S'], d4: ['S'], d6: ['S'] });
    expect(gmShaftContinuations(decks, 'd3')).toEqual([{ shaft: 'S', direction: 'up' }]);
    expect(buildGmDeckStack(decks, 'd3')!.shaftContinuations).toEqual([{ shaft: 'S', direction: 'up' }]);
  });

  it('Test D3: no entry when the far stop is inside the window, when nothing has poi, or with one in-window stop', () => {
    const inside = sixDecks({ d3: ['S'], d4: ['S'], d6: ['S'] });
    expect(gmShaftContinuations(inside, 'd4')).toEqual([]);
    expect('shaftContinuations' in buildGmDeckStack(inside, 'd4')!).toBe(false);
    const bare = sixDecks({});
    expect(gmShaftContinuations(bare, 'd3')).toEqual([]);
    expect('shaftContinuations' in buildGmDeckStack(bare, 'd3')!).toBe(false);
    const single = sixDecks({ d1: ['V'], d5: ['V'] });
    expect(gmShaftContinuations(single, 'd5')).toEqual([]);
    expect('shaftContinuations' in buildGmDeckStack(single, 'd5')!).toBe(false);
  });

  it('Test D4: down, both directions in order, and two shafts sorted by shaft then direction', () => {
    expect(gmShaftContinuations(sixDecks({ d1: ['T'], d4: ['T'], d5: ['T'] }), 'd5')).toEqual([
      { shaft: 'T', direction: 'down' },
    ]);
    const eight = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => stopDeck(`d${n}`, n, [1, 4, 5, 8].includes(n) ? ['B'] : []));
    expect(gmShaftContinuations(eight, 'd4')).toEqual([
      { shaft: 'B', direction: 'down' },
      { shaft: 'B', direction: 'up' },
    ]);
    const two = [1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
      stopDeck(`d${n}`, n, [1, 4, 5, 8].includes(n) ? ['Z', 'A'] : []),
    );
    expect(gmShaftContinuations(two, 'd4')).toEqual([
      { shaft: 'A', direction: 'down' },
      { shaft: 'A', direction: 'up' },
      { shaft: 'Z', direction: 'down' },
      { shaft: 'Z', direction: 'up' },
    ]);
  });

  it('Test D5: list order is irrelevant and a repeated deck id counts once', () => {
    const sorted = sixDecks({ d3: ['S'], d4: ['S'], d6: ['S'] });
    const shuffled = [sorted[5], sorted[2], sorted[0], sorted[4], sorted[3], sorted[1]];
    expect(gmShaftContinuations(shuffled, 'd3')).toEqual(gmShaftContinuations(sorted, 'd3'));
    const withRepeat = [...sorted, stopDeck('d4', 4, ['S', 'Q']), stopDeck('d1', 1, ['S'])];
    expect(gmShaftContinuations(withRepeat, 'd3')).toEqual([{ shaft: 'S', direction: 'up' }]);
  });

  it('Test D6: malformed poi never throws and adds no continuation; an unknown active deck gives none', () => {
    const decks = sixDecks({ d3: ['S'], d4: ['S'] });
    const bad = [
      deck('d5', 5, [], { poi: 'nope' }),
      deck('d6', 6, [], { poi: [null, 7, {}, { shaft: 3 }, { shaft: '' }, { icon: 'ladder' }] }),
    ];
    const listing = [...decks.slice(0, 4), ...bad];
    expect(() => gmShaftContinuations(listing, 'd3')).not.toThrow();
    expect(gmShaftContinuations(listing, 'd3')).toEqual([]);
    expect(gmShaftContinuations(sixDecks({ d3: ['S'], d4: ['S'], d6: ['S'] }), 'zzz')).toEqual([]);
    expect(gmShaftContinuations([], 'd3')).toEqual([]);
    expect(buildGmDeckStack(listing, 'd3')).toBeDefined();
  });

  it('Test D7: matches the shared golden continuation vectors of the server rule (36-03)', () => {
    interface Stop {
      shaft: string;
      room?: string | null;
      x?: number;
      y?: number;
    }
    interface VectorDeck {
      id: string;
      level: number;
      rooms: string[];
      stops: Stop[];
    }
    interface VectorCase {
      name: string;
      audience: 'both' | 'server';
      active: string;
      decks: VectorDeck[];
      expect: Array<{ shaft: string; direction: string }>;
    }
    const path = resolve(process.cwd(), 'core/tests/fixtures/shaft_continuation_vectors.json');
    const vectors = JSON.parse(readFileSync(path, 'utf8')) as { radius: number; cases: VectorCase[] };
    expect(STACK_RADIUS).toBe(vectors.radius);
    const both = vectors.cases.filter((c) => c.audience === 'both');
    // Cases with audience `server` (hidden, colliding or misaligned stops) are counted but not run: the GM
    // listing is already filtered by the server (invalid shafts and colliding rooms dropped) and ignores
    // visibility by design.
    const serverOnly = vectors.cases.filter((c) => c.audience === 'server');
    expect(vectors.cases.every((c) => c.audience === 'both' || c.audience === 'server')).toBe(true);
    expect(both.length).toBeGreaterThanOrEqual(14);
    expect(both.length + serverOnly.length).toBe(vectors.cases.length);
    for (const c of both) {
      const listing = c.decks.map((d) =>
        deck(d.id, d.level, [], {
          name: d.id,
          rooms: [],
          poi: d.stops.map((s) => ({
            shaft: s.shaft,
            icon: 'ladder',
            position: { x: s.x ?? 2, y: s.y ?? 2 },
            ...(typeof s.room === 'string' ? { room: s.room } : {}),
          })),
        }),
      );
      expect({ name: c.name, got: gmShaftContinuations(listing, c.active) }).toEqual({ name: c.name, got: c.expect });
    }
  });
});
