/**
 * shaftInput: the player and GM adapters that turn payload data into the stub derivation input
 * (Phase 40 plan 11; VIEW-06, D-11, D-12, D-17, T-40-35, T-40-38). Hand-built payloads shaped like the server's.
 */
import { describe, expect, it } from 'vitest';
import { deriveShaftStubs } from '../shaftStubs';
import { gmShaftInput, playerShaftInput } from '../shaftInput';

function shaftStop(shaft: string, room?: string, x = 5, y = 5, icon = 'ladder'): Record<string, unknown> {
  const entry: Record<string, unknown> = { id: `${shaft}-${room ?? 'ghost'}`, shaft, icon, position: { x, y }, name: 'Ladder', type: 'objective' };
  if (room !== undefined) entry.room = room;
  return entry;
}

/** What the server ships for one adjacent deck: geometry only, no room key (GHOST_POI_KEYS). */
function ghost(id: string, level: number, name: string, shafts: string[] = ['S1']) {
  return {
    id,
    name,
    level,
    rooms: [],
    poi: shafts.map((shaft) => ({ shaft, icon: 'ladder', position: { x: 5, y: 5 } })),
  };
}

function playerPayload(extra: Record<string, unknown> = {}) {
  return {
    map: {
      is_multi_deck: true,
      manifest: {
        decks: [
          { id: 'deck_a', name: 'Deck A - Lower Deck', level: 1 },
          { id: 'deck_b', name: 'Deck B - Main Deck', level: 2 },
          { id: 'deck_c', name: 'Deck C - Upper Deck', level: 3 },
        ],
      },
      current_deck_id: 'deck_b',
      current_deck: { id: 'deck_b', name: 'Deck B - Main Deck', level: 2, rooms: [], poi: [shaftStop('S1', 'b1')] },
      adjacent_decks: [ghost('deck_a', 1, 'Deck A - Lower Deck'), ghost('deck_c', 3, 'Deck C - Upper Deck')],
      shaft_continuations: [{ shaft: 'S1', direction: 'up' }],
      shaft_sizes: { S1: { w: 2, h: 3 } },
      ...extra,
    },
  };
}

describe('playerShaftInput (Test 1)', () => {
  it('reads the current and adjacent decks, continuations, sizes and adjacent names', () => {
    const input = playerShaftInput(playerPayload(), 'deck_b');
    expect(input).not.toBeNull();
    expect(input!.activeDeckId).toBe('deck_b');
    expect(input!.decks.map((d) => `${d.id}:${d.level}`)).toEqual(['deck_b:2', 'deck_a:1', 'deck_c:3']);
    expect(input!.decks[0].poi).toHaveLength(1);
    expect(input!.continuations).toEqual([{ shaft: 'S1', direction: 'up' }]);
    expect(input!.shaftSizes).toEqual({ S1: { w: 2, h: 3 } });
    expect(input!.deckNames).toEqual({
      deck_b: 'Deck B - Main Deck',
      deck_a: 'Deck A - Lower Deck',
      deck_c: 'Deck C - Upper Deck',
    });
  });

  it('names no deck that is not the current deck or an adjacent one', () => {
    const payload = playerPayload({ adjacent_decks: [ghost('deck_a', 1, 'Deck A - Lower Deck')] });
    const input = playerShaftInput(payload, 'deck_b');
    expect(Object.keys(input!.deckNames).sort()).toEqual(['deck_a', 'deck_b']);
    expect(input!.deckNames).not.toHaveProperty('deck_c');
  });

  it('feeds the stub derivation: a real wire payload gives a stub per direction (ghost stops have no room key)', () => {
    const input = playerShaftInput(playerPayload(), 'deck_b')!;
    const stubs = deriveShaftStubs({ ...input, viewer: 'player', roomVisibility: {} });
    expect(stubs.map((s) => `${s.direction}:${s.targetDeckId}:${s.label}`)).toEqual(['down:deck_a:DECK A', 'up:deck_c:DECK C']);
    expect(stubs[0].size).toEqual({ w: 2, h: 3 });
  });
});

describe('playerShaftInput: fog (Test 2)', () => {
  it('never carries hidden_shaft_stops (D-17)', () => {
    const hidden = [{ shaft: 'S1', icon: 'ladder', position: { x: 9, y: 9 } }];
    const input = playerShaftInput(playerPayload({ hidden_shaft_stops: hidden }), 'deck_b')!;
    expect(JSON.stringify(input)).not.toContain('"x":9');
    expect(JSON.stringify(input)).not.toContain('hidden_shaft_stops');
    expect(input).toEqual(playerShaftInput(playerPayload(), 'deck_b'));
  });

  it('gives the stop in an unrevealed room no stub even though the payload carries a hidden end', () => {
    const hidden = [{ shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 } }];
    const payload = playerPayload({ hidden_shaft_stops: hidden, current_deck: { id: 'deck_b', level: 2, rooms: [], poi: [] } });
    const input = playerShaftInput(payload, 'deck_b')!;
    expect(deriveShaftStubs({ ...input, viewer: 'player', roomVisibility: { b1: false } })).toEqual([]);
  });

  it('gives the current deck alone and no continuations for a payload without shaft fields', () => {
    const payload = {
      map: { current_deck_id: 'deck_b', current_deck: { id: 'deck_b', name: 'Deck B', level: 2, rooms: [], poi: [] } },
    };
    const input = playerShaftInput(payload, 'deck_b')!;
    expect(input.decks.map((d) => d.id)).toEqual(['deck_b']);
    expect(input.continuations).toEqual([]);
    expect(input.shaftSizes).toBeUndefined();
    expect(input.deckNames).toEqual({ deck_b: 'Deck B' });
  });
});

describe('playerShaftInput: malformed data (Test 3)', () => {
  it('drops a non-array continuations, a size with a non-number and a deck with no id without throwing', () => {
    const payload = playerPayload({
      shaft_continuations: 'up',
      shaft_sizes: { S1: { w: 'big', h: 2 } },
      adjacent_decks: [ghost('deck_a', 1, 'Deck A'), { level: 3, name: 'No id', poi: [] }, null, 7],
    });
    let input: ReturnType<typeof playerShaftInput> = null;
    expect(() => {
      input = playerShaftInput(payload, 'deck_b');
    }).not.toThrow();
    expect(input!.continuations).toEqual([]);
    expect(input!.shaftSizes).toBeUndefined();
    expect(input!.decks.map((d) => d.id)).toEqual(['deck_b', 'deck_a']);
  });

  it('gives null for no map, no current deck or a non-object payload', () => {
    expect(playerShaftInput(null, 'deck_b')).toBeNull();
    expect(playerShaftInput('x', 'deck_b')).toBeNull();
    expect(playerShaftInput({}, 'deck_b')).toBeNull();
    expect(playerShaftInput({ map: {} }, 'deck_b')).toBeNull();
    expect(playerShaftInput({ map: { current_deck: 5 } }, 'deck_b')).toBeNull();
    expect(playerShaftInput(playerPayload(), '')).toBeNull();
    expect(playerShaftInput(playerPayload(), undefined)).toBeNull();
  });

  it('never mutates the payload and shares no list with it', () => {
    const payload = playerPayload();
    const before = JSON.stringify(payload);
    const input = playerShaftInput(payload, 'deck_b')!;
    expect(JSON.stringify(payload)).toBe(before);
    input.continuations.push({ shaft: 'X', direction: 'down' });
    input.decks.push({ id: 'zzz' });
    expect(JSON.stringify(payload)).toBe(before);
  });

  it('treats a prototype-polluting deck name key as an ordinary id', () => {
    const payload = playerPayload({ adjacent_decks: [ghost('__proto__', 1, 'Evil')] });
    const input = playerShaftInput(payload, 'deck_b')!;
    expect(Object.prototype.hasOwnProperty.call(input.deckNames, '__proto__')).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

function gmDeck(id: string, level: number, name: string, poi: unknown[]) {
  return { id, name, level, rooms: [], poi };
}

describe('gmShaftInput (Test 4)', () => {
  const decks = [
    gmDeck('deck_a', 1, 'Deck A - Lower Deck', [shaftStop('S1', 'a1')]),
    gmDeck('deck_b', 2, 'Deck B - Main Deck', [shaftStop('S1', 'b1')]),
    gmDeck('deck_c', 3, 'Deck C - Upper Deck', [shaftStop('S1', 'c1')]),
  ];

  it('gives every unique deck with poi and level, every name, the bundle sizes and no continuations', () => {
    const input = gmShaftInput(decks as never, 'deck_b', { S1: { w: 2, h: 2 } });
    expect(input).not.toBeNull();
    expect(input!.activeDeckId).toBe('deck_b');
    expect(input!.decks.map((d) => `${d.id}:${d.level}:${(d.poi as unknown[]).length}`)).toEqual(['deck_a:1:1', 'deck_b:2:1', 'deck_c:3:1']);
    expect(input!.deckNames).toEqual({ deck_a: 'Deck A - Lower Deck', deck_b: 'Deck B - Main Deck', deck_c: 'Deck C - Upper Deck' });
    expect(input!.shaftSizes).toEqual({ S1: { w: 2, h: 2 } });
    expect(input!.continuations).toEqual([]);
  });

  it('counts a repeated deck id once and ignores malformed entries and sizes', () => {
    const input = gmShaftInput([...decks, decks[0], null, { name: 'no id' }] as never, 'deck_a', { S1: { w: 'x', h: 1 } });
    expect(input!.decks.map((d) => d.id)).toEqual(['deck_a', 'deck_b', 'deck_c']);
    expect(input!.shaftSizes).toBeUndefined();
  });

  it('feeds the stub derivation with every stop, a hidden room dimmed', () => {
    const input = gmShaftInput(decks as never, 'deck_b')!;
    const stubs = deriveShaftStubs({ ...input, viewer: 'gm', roomVisibility: { b1: false } });
    expect(stubs.map((s) => `${s.direction}:${s.targetDeckId}:${s.dim}`)).toEqual(['down:deck_a:0.22', 'up:deck_c:0.22']);
  });

  it('gives null for no usable decks or no active deck id', () => {
    expect(gmShaftInput([], 'deck_a')).toBeNull();
    expect(gmShaftInput(decks as never, undefined)).toBeNull();
    expect(gmShaftInput(decks as never, '')).toBeNull();
    expect(gmShaftInput('nope' as never, 'deck_a')).toBeNull();
  });

  it('never mutates the listing', () => {
    const before = JSON.stringify(decks);
    gmShaftInput(decks as never, 'deck_b');
    expect(JSON.stringify(decks)).toBe(before);
  });
});

describe('separation of the two viewers (Test 5)', () => {
  it('the player adapter needs no deck listing and the GM adapter reads no wire shaft field', () => {
    // Player: a payload that has only the wire fields works with nothing else.
    expect(playerShaftInput(playerPayload(), 'deck_b')).not.toBeNull();
    // GM: the deck listing alone is enough, and a listing entry carrying wire-shaped fields changes nothing.
    const listing = [
      { ...gmDeck('deck_a', 1, 'A', [shaftStop('S1', 'a1')]), shaft_continuations: [{ shaft: 'S1', direction: 'up' }], hidden_shaft_stops: [{}] },
      gmDeck('deck_b', 2, 'B', [shaftStop('S1', 'b1')]),
    ];
    const input = gmShaftInput(listing as never, 'deck_a')!;
    expect(input.continuations).toEqual([]);
    expect(JSON.stringify(input.shaftSizes ?? null)).toBe('null');
  });
});
