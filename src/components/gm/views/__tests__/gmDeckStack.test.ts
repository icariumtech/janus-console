import { describe, expect, it } from 'vitest';
import { activeDeckIdOf, buildGmDeckStack, collidingRoomIds } from '../gmDeckStack';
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
