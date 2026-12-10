/**
 * shaftStubs — the fog-aware shaft stub set of the active deck (Phase 40 plan 04; VIEW-06, D-11, D-12, D-17).
 */
import { describe, expect, it } from 'vitest';
import type { ShaftRulesDeck } from '@/components/domain/encounter/geometry/shaftRules';
import { HIDDEN_ROOM_DIM } from '@/components/domain/hologram/hologramStyle';
import { deriveShaftStubs, stubLabel, STUB_NAME_MAX_CHARS } from '../shaftStubs';

interface StopSpec {
  shaft?: string;
  icon?: string;
  x?: number;
  y?: number;
  room?: string;
}

function stop({ shaft = 'S1', icon = 'ladder', x = 5, y = 5, room = 'r' }: StopSpec = {}): Record<string, unknown> {
  const entry: Record<string, unknown> = { id: `${shaft}-${room}`, shaft, icon, position: { x, y }, name: 'n', type: 'objective' };
  if (room !== '') entry.room = room;
  return entry;
}

function deck(id: string, level: number, poi: unknown[]): ShaftRulesDeck {
  return { id, level, poi };
}

const LOWER = deck('deck_a', 1, [stop({ room: 'a1' })]);
const UPPER = deck('deck_b', 2, [stop({ room: 'b1' })]);
const NAMES = { deck_a: 'Deck A - Lower Deck', deck_b: 'Deck B - Main Deck', deck_c: 'Deck C - Upper Deck' };

type Args = Parameters<typeof deriveShaftStubs>[0];

function derive(overrides: Partial<Args> = {}) {
  return deriveShaftStubs({
    activeDeckId: 'deck_a',
    decks: [LOWER, UPPER],
    viewer: 'gm',
    roomVisibility: {},
    deckNames: NAMES,
    ...overrides,
  });
}

describe('direction from a neighbouring stop (Test 1)', () => {
  it('gives the lower deck one up stub and the upper deck one down stub', () => {
    const up = derive({ activeDeckId: 'deck_a' });
    expect(up).toHaveLength(1);
    expect(up[0]).toMatchObject({
      shaft: 'S1',
      kind: 'ladder',
      direction: 'up',
      x: 5,
      y: 5,
      roomId: 'a1',
      size: { w: 1, h: 1 },
      targetDeckId: 'deck_b',
    });
    const down = derive({ activeDeckId: 'deck_b' });
    expect(down).toHaveLength(1);
    expect(down[0]).toMatchObject({ direction: 'down', roomId: 'b1', targetDeckId: 'deck_a' });
  });

  it('carries the size from the shafts block and the kind from the icon', () => {
    const decks = [deck('deck_a', 1, [stop({ icon: 'elevator', room: 'a1' })]), deck('deck_b', 2, [stop({ icon: 'elevator to top', room: 'b1' })])];
    const [stub] = derive({ decks, shaftSizes: { S1: { w: 2, h: 3 } } });
    expect(stub.kind).toBe('elevator');
    expect(stub.size).toEqual({ w: 2, h: 3 });
  });

  it('draws nothing when the active deck has no stop of the shaft', () => {
    expect(derive({ activeDeckId: 'deck_zz' })).toEqual([]);
  });
});

describe('continuation (Test 2)', () => {
  it('adds an up stub with no target and the label UP', () => {
    const decks = [deck('deck_a', 1, [stop({ room: 'a1' })]), deck('deck_b', 2, [stop({ room: 'b1' })])];
    const stubs = derive({ activeDeckId: 'deck_b', decks, continuations: [{ shaft: 'S1', direction: 'up' }] });
    expect(stubs.map((s) => s.direction)).toEqual(['down', 'up']);
    const up = stubs.find((s) => s.direction === 'up')!;
    expect(up).toMatchObject({ targetDeckId: null, label: 'UP', title: 'Jump to deck above', x: 5, y: 5, roomId: 'b1' });
  });

  it('stays UP even when the GM knows every deck name', () => {
    const stubs = derive({ activeDeckId: 'deck_b', continuations: [{ shaft: 'S1', direction: 'up' }], deckNames: { ...NAMES, deck_z: 'Deck Z' } });
    expect(stubs.find((s) => s.direction === 'up')!.label).toBe('UP');
  });

  it('does not double a direction a neighbouring stop already gives', () => {
    const stubs = derive({ continuations: [{ shaft: 'S1', direction: 'up' }] });
    expect(stubs).toHaveLength(1);
    expect(stubs[0].targetDeckId).toBe('deck_b');
  });

  it('ignores a continuation of a shaft that is not drawable', () => {
    const decks = [deck('deck_a', 1, [stop({ room: 'a1' })])];
    expect(derive({ decks, continuations: [{ shaft: 'S1', direction: 'up' }] })).toEqual([]);
  });
});

describe('mid-shaft deck (Test 3)', () => {
  it('gets two stubs, one per direction, ordered by shaft then direction', () => {
    const decks = [
      deck('deck_a', 1, [stop({ room: 'a1' })]),
      deck('deck_b', 2, [stop({ room: 'b1' }), stop({ shaft: 'A0', room: 'b2', x: 9, y: 9 })]),
      deck('deck_c', 3, [stop({ room: 'c1' })]),
    ];
    const stubs = derive({ activeDeckId: 'deck_b', decks });
    expect(stubs.map((s) => `${s.shaft}:${s.direction}`)).toEqual(['S1:down', 'S1:up']);
    const withB = derive({
      activeDeckId: 'deck_b',
      decks: [
        decks[0],
        deck('deck_b', 2, [stop({ room: 'b1' }), stop({ shaft: 'A0', room: 'b2', x: 9, y: 9 })]),
        decks[2],
        deck('deck_d', 4, [stop({ shaft: 'A0', room: 'd1', x: 9, y: 9 })]),
      ],
    });
    expect(withB.map((s) => `${s.shaft}:${s.direction}`)).toEqual(['A0:up', 'S1:down', 'S1:up']);
    expect(stubs.find((s) => s.direction === 'down')!.targetDeckId).toBe('deck_a');
    expect(stubs.find((s) => s.direction === 'up')!.targetDeckId).toBe('deck_c');
  });
});

describe('player fog (Test 4)', () => {
  it('gives no stub for a stop whose room is false in roomVisibility', () => {
    expect(derive({ viewer: 'player', roomVisibility: { a1: false } })).toEqual([]);
  });

  it('keeps a stop whose room is true or missing from roomVisibility', () => {
    expect(derive({ viewer: 'player', roomVisibility: { a1: true } })).toHaveLength(1);
    expect(derive({ viewer: 'player', roomVisibility: {} })).toHaveLength(1);
  });

  it('gives no stub for a stop with no room id (the 2D gap is not copied)', () => {
    const decks = [deck('deck_a', 1, [stop({ room: '' })]), UPPER];
    expect(derive({ viewer: 'player', decks })).toEqual([]);
    expect(derive({ viewer: 'gm', decks })).toHaveLength(1);
  });

  it('lets a hidden neighbouring stop decide nothing for a player', () => {
    const decks = [LOWER, deck('deck_b', 2, [stop({ room: 'b1' })])];
    expect(derive({ viewer: 'player', decks, roomVisibility: { b1: false } })).toEqual([]);
  });

  it('does not accept hidden_shaft_stops at all', () => {
    const base = { activeDeckId: 'deck_a', decks: [LOWER, UPPER], viewer: 'player' as const, roomVisibility: { a1: false } };
    const withExtra = deriveShaftStubs({
      ...base,
      // @ts-expect-error hidden_shaft_stops is not an input of the stub derivation (D-17)
      hidden_shaft_stops: [{ shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 } }],
    });
    expect(withExtra).toEqual(deriveShaftStubs(base));
    expect(withExtra).toEqual([]);
  });
});

describe('player ghost stops from the wire (plan 11)', () => {
  // The server sends a neighbouring deck's stops as geometry only (shaft, icon, position): no room key. They are
  // already fog-judged server-side, so a room-less stop on a NON-active deck still decides direction for a player.
  const ghostStop = { shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 } };

  it('gives a player the stub when the neighbouring stop carries no room key', () => {
    const decks = [LOWER, deck('deck_b', 2, [ghostStop])];
    const stubs = derive({ viewer: 'player', decks });
    expect(stubs).toHaveLength(1);
    expect(stubs[0]).toMatchObject({ direction: 'up', targetDeckId: 'deck_b', roomId: 'a1' });
  });

  it('still removes a room-less stop of the ACTIVE deck for a player', () => {
    const decks = [deck('deck_a', 1, [ghostStop]), UPPER];
    expect(derive({ viewer: 'player', decks })).toEqual([]);
  });
});

describe('GM fog (Test 5)', () => {
  it('draws every stop and dims one in a hidden room to 0.22', () => {
    const decks = [
      deck('deck_a', 1, [stop({ room: 'a1' }), stop({ shaft: 'S2', room: 'a2', x: 9, y: 9 })]),
      deck('deck_b', 2, [stop({ room: 'b1' }), stop({ shaft: 'S2', room: 'b2', x: 9, y: 9 })]),
    ];
    const stubs = derive({ decks, roomVisibility: { a2: false } });
    expect(stubs).toHaveLength(2);
    expect(stubs.find((s) => s.shaft === 'S1')!.dim).toBe(1);
    expect(stubs.find((s) => s.shaft === 'S2')!.dim).toBe(0.22);
    expect(HIDDEN_ROOM_DIM).toBe(0.22);
  });

  it('draws a stop with no room at full strength', () => {
    const decks = [deck('deck_a', 1, [stop({ room: '' })]), UPPER];
    expect(derive({ decks })[0].dim).toBe(1);
  });
});

describe('label and title (Test 6)', () => {
  it('cuts at the first " - " and uppercases', () => {
    expect(stubLabel('Deck B - Main Deck', 'up')).toBe('DECK B');
  });

  it('keeps 11 characters plus an ellipsis over the cap', () => {
    expect(STUB_NAME_MAX_CHARS).toBe(12);
    const label = stubLabel('abcdefghijklmnopqrst', 'up');
    expect(label).toBe('ABCDEFGHIJK…');
    expect(Array.from(label)).toHaveLength(12);
    expect(stubLabel('abcdefghijkl', 'up')).toBe('ABCDEFGHIJKL');
  });

  it('gives UP or DOWN for an unknown or empty name', () => {
    expect(stubLabel(undefined, 'up')).toBe('UP');
    expect(stubLabel('', 'down')).toBe('DOWN');
    expect(stubLabel('   ', 'up')).toBe('UP');
    expect(stubLabel(' - x', 'down')).toBe('DOWN');
  });

  it('puts the full name in the title, or a direction phrase when unknown', () => {
    const [stub] = derive();
    expect(stub.label).toBe('DECK B');
    expect(stub.title).toBe('Jump to Deck B - Main Deck');
    const [unnamed] = derive({ deckNames: {} });
    expect(unnamed.label).toBe('UP');
    expect(unnamed.title).toBe('Jump to deck above');
    const [below] = derive({ activeDeckId: 'deck_b', deckNames: {} });
    expect(below.label).toBe('DOWN');
    expect(below.title).toBe('Jump to deck below');
  });
});

describe('name visibility (Test 7)', () => {
  it('shows a player the name only for a deck present in deckNames', () => {
    const decks = [LOWER, UPPER, deck('deck_c', 3, [stop({ room: 'c1' })])];
    const adjacentOnly = { deck_b: 'Deck B - Main Deck' };
    const stubs = derive({ viewer: 'player', activeDeckId: 'deck_a', decks, deckNames: adjacentOnly });
    expect(stubs).toHaveLength(1);
    expect(stubs[0].label).toBe('DECK B');
    const hidden = derive({ viewer: 'player', activeDeckId: 'deck_b', decks, deckNames: { deck_c: 'Deck C - Upper Deck' } });
    const down = hidden.find((s) => s.direction === 'down')!;
    expect(down.label).toBe('DOWN');
    expect(down.title).toBe('Jump to deck below');
    expect(hidden.find((s) => s.direction === 'up')!.label).toBe('DECK C');
  });

  it('does not read inherited keys of deckNames', () => {
    const [stub] = derive({ deckNames: Object.create({ deck_b: 'Inherited' }) as Record<string, string> });
    expect(stub.label).toBe('UP');
  });
});

describe('invalid input (Test 8)', () => {
  it('gives no stub for two stops on one deck, mixed kinds or a single stop', () => {
    const twice = [deck('deck_a', 1, [stop({ room: 'a1' }), stop({ room: 'a2' })]), UPPER];
    expect(derive({ decks: twice })).toEqual([]);
    const mixed = [deck('deck_a', 1, [stop({ icon: 'elevator', room: 'a1' })]), UPPER];
    expect(derive({ decks: mixed })).toEqual([]);
    expect(derive({ decks: [LOWER] })).toEqual([]);
  });

  it('gives [] for zero shafts or no decks', () => {
    expect(derive({ decks: [deck('deck_a', 1, [])] })).toEqual([]);
    expect(derive({ decks: [] })).toEqual([]);
  });

  it('never throws on malformed poi, decks, continuations or sizes', () => {
    const hostile = {
      activeDeckId: 'deck_a',
      decks: [null, 5, { id: 'deck_a', level: 1, poi: 'x' }, { id: 'deck_b', poi: [null, 3, { shaft: 'S1' }] }, LOWER, UPPER] as unknown as ShaftRulesDeck[],
      continuations: [null, { shaft: 3, direction: 'sideways' }, { shaft: 'S1', direction: 'up' }] as unknown as Args['continuations'],
      shaftSizes: { S1: { w: 'big', h: Infinity }, __proto__: 4 } as unknown,
      deckNames: null as unknown as Args['deckNames'],
      viewer: 'player' as const,
      roomVisibility: null as unknown as Args['roomVisibility'],
    };
    expect(() => deriveShaftStubs(hostile)).not.toThrow();
    const stubs = deriveShaftStubs(hostile);
    expect(Array.isArray(stubs)).toBe(true);
    expect(stubs.every((s) => s.size.w === 1 && s.size.h === 1)).toBe(true);
  });

  it('never mutates its input', () => {
    const decks = [LOWER, UPPER];
    const before = JSON.stringify(decks);
    derive({ decks });
    expect(JSON.stringify(decks)).toBe(before);
  });
});
