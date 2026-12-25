/**
 * sceneFault: the 3D fault gate (Phase 38 plan 10, D-02, D-12, D-13, D-17). It reads the loader-stamped flags
 * on the decks the viewer holds AND runs the same rotation and door checks as the 2D map over every deck it
 * has, so a one-deck player payload can never fail open and a GM listing is checked as a whole.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ANOTHER_DECK_FAULT_LINE } from '@/components/domain/encounter/deckplanFault';
import { ANOTHER_DECK_ROTATION_LINE } from '../deckRotation';
import { sceneFault, sceneFaultDetails } from '../sceneFault';
import type { SceneDeckInput, SceneHullDeckInput, SceneInput } from '../sceneInput';

function deck(id: string, level: number, extra: Partial<SceneDeckInput> = {}): SceneDeckInput {
  return { id, level, rotation: undefined, rooms: [], doors: [], ...extra };
}

function door(id: unknown, extra: Record<string, unknown> = {}): never {
  return { id, rooms: ['a'], position: { x: 1, y: 1, angle: 0 }, type: 'standard', status: 'CLOSED', ...extra } as never;
}

function input(overrides: Partial<SceneInput> = {}): SceneInput {
  return {
    decks: [deck('main', 1)],
    levels: [1],
    sharedHull: null,
    hullDecks: [],
    settings: { gridCenter: [0, 0], deckSpacing: undefined, accents: {} },
    faultFlags: { rotation: false, door: false },
    roomVisibility: {},
    ...overrides,
  };
}

function hullDeck(id: string, level: number, rotation: unknown): SceneHullDeckInput {
  return { id, level, rotation, hull: undefined };
}

describe('sceneFault: stamped flags (a one-deck player payload has no deck_hulls)', () => {
  it('reports a rotation fault from faultFlags.rotation alone', () => {
    const fault = sceneFault(input({ faultFlags: { rotation: true, door: false } }));
    expect(fault?.rotation).toBe(true);
    expect(fault?.door).toBe(false);
  });

  it('reports a door fault from faultFlags.door alone', () => {
    expect(sceneFault(input({ faultFlags: { rotation: false, door: true } }))).toEqual({ rotation: false, door: true });
  });

  it('reports both when both flags are set', () => {
    expect(sceneFault(input({ faultFlags: { rotation: true, door: true } }))).toEqual({ rotation: true, door: true });
  });

  it('returns null for a clean one-deck input with no flags', () => {
    expect(sceneFault(input())).toBeNull();
  });
});

describe('sceneFault: the 2D rotation check over every deck the viewer holds', () => {
  it('reports mixed rotations 0 and 90 with no flag set', () => {
    const fault = sceneFault(input({ decks: [deck('a', 1, { rotation: 0 }), deck('b', 2, { rotation: 90 })], levels: [1, 2] }));
    expect(fault).toEqual({ rotation: true, door: false });
  });

  it('reports a single deck of rotation 45 as an invalid rotation', () => {
    expect(sceneFault(input({ decks: [deck('main', 1, { rotation: 45 })] }))).toEqual({ rotation: true, door: false });
  });

  it('gives no fault when decks all omit the rotation or all read 90', () => {
    expect(sceneFault(input({ decks: [deck('a', 1), deck('b', 2)], levels: [1, 2] }))).toBeNull();
    expect(
      sceneFault(input({ decks: [deck('a', 1, { rotation: 90 }), deck('b', 2, { rotation: 90 })], levels: [1, 2] })),
    ).toBeNull();
  });

  it('counts a hull-only deck (in hullDecks, not in decks) with a different rotation', () => {
    const fault = sceneFault(
      input({
        decks: [deck('a', 1, { rotation: 90 })],
        hullDecks: [hullDeck('a', 1, 90), hullDeck('b', 2, 0)],
        levels: [1, 2],
      }),
    );
    expect(fault).toEqual({ rotation: true, door: false });
  });

  it('does not count a deck twice when it is in both lists', () => {
    expect(
      sceneFault(input({ decks: [deck('a', 1, { rotation: 90 })], hullDecks: [hullDeck('a', 1, 90)] })),
    ).toBeNull();
  });
});

describe('sceneFault: the Phase 37 door check over every deck held', () => {
  it('reports a door fault for an along door with no flag set', () => {
    const along = { id: 'd1', rooms: ['a'], along: { room: 'a', side: 'north' }, type: 'standard', status: 'CLOSED' } as never;
    expect(sceneFault(input({ decks: [deck('main', 1, { doors: [along] })] }))).toEqual({ rotation: false, door: true });
  });

  it('reports a door fault for a missing id', () => {
    expect(sceneFault(input({ decks: [deck('main', 1, { doors: [door(undefined)] })] }))).toEqual({ rotation: false, door: true });
  });

  it('reports a door id reused on another deck', () => {
    const fault = sceneFault(
      input({ decks: [deck('a', 1, { doors: [door('same')] }), deck('b', 2, { doors: [door('same')] })], levels: [1, 2] }),
    );
    expect(fault).toEqual({ rotation: false, door: true });
  });

  it('never raises for ghost decks that carry no doors key', () => {
    const ghost = { id: 'g', level: 2, rotation: undefined, rooms: [] } as unknown as SceneDeckInput;
    expect(sceneFault(input({ decks: [deck('main', 1, { doors: [door('d1')] }), ghost], levels: [1, 2] }))).toBeNull();
  });
});

describe('sceneFaultDetails: the GM lines are the shared 2D copy', () => {
  it('lists the door messages first, then the rotation lines, for a GM-style input with no flags', () => {
    const decks = [deck('low', 1, { rotation: 0, doors: [door(undefined)] }), deck('high', 2, { rotation: 90 })];
    const lines = sceneFaultDetails(input({ decks, levels: [1, 2] }));
    expect(lines[0]).toMatch(/^door .* \(deck low\): has no usable 'id'/);
    expect(lines.slice(1)).toEqual([
      'Mixed deck rotation: every deck must share one rotation.',
      'low: rotation 0',
      'high: rotation 90',
      'Set the same rotation on every deck in deckplan.yaml.',
    ]);
  });

  it('writes the exact golden vector lines for every faulty case of the shared vector file', () => {
    const vectors = JSON.parse(
      readFileSync(resolve(process.cwd(), 'core/tests/fixtures/deck_rotation_vectors.json'), 'utf8'),
    ) as { cases: { name: string; decks: unknown[]; lines?: string[] }[] };
    const faulty = vectors.cases.filter((c) => c.lines && c.decks.every((d) => typeof d === 'object' && d !== null));
    expect(faulty.length).toBeGreaterThanOrEqual(4);
    for (const c of faulty) {
      const decks = c.decks.map((d, i) => ({ ...(d as object), level: i, rooms: [], doors: [] }) as unknown as SceneDeckInput);
      expect(sceneFaultDetails(input({ decks, levels: decks.map((d) => d.level) })), c.name).toEqual(c.lines);
    }
  });

  it('is exactly the neighbour-deck rotation line when only the rotation flag is set', () => {
    expect(sceneFaultDetails(input({ faultFlags: { rotation: true, door: false } }))).toEqual([ANOTHER_DECK_ROTATION_LINE]);
  });

  it('is exactly the neighbour-deck door line when only the door flag is set', () => {
    expect(sceneFaultDetails(input({ faultFlags: { rotation: false, door: true } }))).toEqual([ANOTHER_DECK_FAULT_LINE]);
  });

  it('is the door line then the rotation line when both flags are set', () => {
    expect(sceneFaultDetails(input({ faultFlags: { rotation: true, door: true } }))).toEqual([
      ANOTHER_DECK_FAULT_LINE,
      ANOTHER_DECK_ROTATION_LINE,
    ]);
  });

  it('is empty for a clean input', () => {
    expect(sceneFaultDetails(input())).toEqual([]);
  });
});

describe('sceneFault: malformed input never throws', () => {
  it('tolerates non-array decks, null entries and non-numeric rotations', () => {
    const bad = input({
      decks: [null, deck('a', 1, { rotation: 'ninety' })] as unknown as SceneDeckInput[],
      hullDecks: [undefined, hullDeck('z', 9, {})] as unknown as SceneHullDeckInput[],
    });
    expect(() => sceneFault(bad)).not.toThrow();
    expect(() => sceneFaultDetails(bad)).not.toThrow();
    const notArrays = input({ decks: 'nope' as unknown as SceneDeckInput[], hullDecks: 5 as unknown as SceneHullDeckInput[] });
    expect(() => sceneFault(notArrays)).not.toThrow();
    expect(() => sceneFaultDetails(notArrays)).not.toThrow();
    expect(sceneFault(bad)).toEqual({ rotation: true, door: false });
  });
});
