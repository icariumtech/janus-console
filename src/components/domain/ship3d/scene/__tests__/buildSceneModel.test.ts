/**
 * buildSceneModel: the complete viewer-aware model (Phase 38 plan 10, D-02, D-05, D-09, D-12, D-16, D-17).
 * Headless: plain data in, plain data out. Synthetic two-deck ship with a shared hull and a hull pod on the
 * upper deck; the base_alpha tracer lives in tracer.test.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthoredDoor, GridRoom } from '@/types/encounterMap';
import {
  buildSceneModel,
  type SceneDeckPlateNode,
  type SceneDoorNode,
  type SceneHullNode,
  type SceneModel,
  type SceneRoomNode,
} from '../buildSceneModel';
import type { SceneDeckInput, SceneInput } from '../sceneInput';

const PLAYER = { kind: 'player' } as const;
const GM = { kind: 'gm' } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

function room(id: string, name: string, x: number, y: number, w: number, h: number): GridRoom {
  return { id, name, rects: [{ x, y, w, h }] };
}

function door(id: string, rooms: [string, string] | [string], x: number, y: number, angle: number): AuthoredDoor {
  return { id, rooms, position: { x, y, angle }, type: 'standard', status: 'CLOSED' };
}

const LOW_ROOMS = [room('bridge', 'BRIDGE', 0, 0, 4, 4), room('secret_vault', 'VAULT OF SECRETS', 4, 1, 4, 2)];
const LOW_DOORS = [
  door('door_a', ['bridge', 'secret_vault'], 4, 1.5, 90),
  door('door_b', ['secret_vault'], 8, 1.5, 90),
];
const HIGH_ROOMS = [room('galley', 'GALLEY', 0, 0, 4, 4)];
const HIGH_DOORS = [door('door_c', ['galley'], 1.5, 4, 0)];

const SHARED_HULL = { polygon: [[-1, -1], [9, -1], [9, 5], [-1, 5]] as [number, number][] };
const POD_HULL = { polygon: [[10, 0], [12, 0], [12, 2], [10, 2]] as [number, number][] };

function ship(overrides: Partial<SceneInput> = {}): SceneInput {
  const low: SceneDeckInput = { id: 'low', level: 1, rotation: undefined, rooms: LOW_ROOMS, doors: LOW_DOORS };
  const high: SceneDeckInput = { id: 'high', level: 2, rotation: undefined, rooms: HIGH_ROOMS, doors: HIGH_DOORS };
  return {
    decks: [low, high],
    levels: [1, 2],
    sharedHull: SHARED_HULL,
    hullDecks: [
      { id: 'low', level: 1, rotation: undefined, hull: undefined },
      { id: 'high', level: 2, rotation: undefined, hull: POD_HULL },
    ],
    settings: { gridCenter: [6, 2], deckSpacing: undefined, accents: {} },
    faultFlags: { rotation: false, door: false },
    roomVisibility: {},
    ...overrides,
  };
}

function roomsOf(model: SceneModel): SceneRoomNode[] {
  return model.nodes.filter((n): n is SceneRoomNode => n.kind === 'room');
}
function doorsOf(model: SceneModel): SceneDoorNode[] {
  return model.nodes.filter((n): n is SceneDoorNode => n.kind === 'door');
}
function platesOf(model: SceneModel): SceneDeckPlateNode[] {
  return model.nodes.filter((n): n is SceneDeckPlateNode => n.kind === 'deck_floor');
}
function shellsOf(model: SceneModel): SceneHullNode[] {
  return model.nodes.filter((n): n is SceneHullNode => n.kind === 'hull');
}

describe('deck stack: levels come from the location-wide list', () => {
  it('stacks decks at (level - lowestLevel) * spacing with spacing 3.2 for levels 2 and 5', () => {
    const input = ship({
      decks: [
        { id: 'a', level: 2, rotation: undefined, rooms: LOW_ROOMS, doors: [] },
        { id: 'b', level: 5, rotation: undefined, rooms: HIGH_ROOMS, doors: [] },
      ],
      levels: [2, 5],
      hullDecks: [],
      sharedHull: null,
    });
    const model = buildSceneModel(input, GM);
    const floorOf = (deckId: string) => platesOf(model).find((p) => p.userData.deck_id === deckId)?.floorY;
    expect(floorOf('a')).toBe(0);
    expect(floorOf('b')).toBeCloseTo(9.6);
    expect(model.lowestLevel).toBe(2);
    expect(model.stackHeight).toBeCloseTo(12.8);
  });

  it('takes the lowest level from the list even when only the upper deck is in the input', () => {
    const input = ship({
      decks: [{ id: 'b', level: 5, rotation: undefined, rooms: HIGH_ROOMS, doors: [] }],
      levels: [2, 5],
      hullDecks: [],
      sharedHull: null,
    });
    const model = buildSceneModel(input, PLAYER);
    expect(model.lowestLevel).toBe(2);
    expect(roomsOf(model)[0].floorY).toBeCloseTo(9.6);
    expect(model.stackHeight).toBeCloseTo(12.8);
  });

  it('has a stack height of one spacing for a single-deck map', () => {
    const input = ship({ decks: [ship().decks[0]], levels: [1], hullDecks: [] });
    expect(buildSceneModel(input, GM).stackHeight).toBeCloseTo(3.2);
  });
});

describe('GM viewer: every room and door, hidden ones flagged', () => {
  it('has one node per room, drawn door, deck plate and hull shell', () => {
    const model = buildSceneModel(ship(), GM);
    expect(roomsOf(model)).toHaveLength(3);
    expect(doorsOf(model)).toHaveLength(3);
    expect(platesOf(model)).toHaveLength(2);
    expect(shellsOf(model)).toHaveLength(2);
    expect(model.nodes).toHaveLength(10);
    expect(model.fault).toBeNull();
  });

  it('keeps hidden rooms and their one-room doors with revealed false, and the plate uses every room', () => {
    const model = buildSceneModel(ship({ roomVisibility: { secret_vault: false } }), GM);
    expect(model.nodes).toHaveLength(10);
    const hidden = model.nodes.filter((n) => !n.revealed).map((n) => n.id).sort();
    expect(hidden).toEqual(['door_b', 'secret_vault']);
    const lowPlate = platesOf(model).find((p) => p.userData.deck_id === 'low');
    // bridge (one rect) plus secret_vault (one rect)
    expect(lowPlate?.outlines).toHaveLength(2);
  });
});

describe('player viewer: nothing hidden is named or drawn (D-16)', () => {
  const hiddenInput = () => ship({ roomVisibility: { secret_vault: false } });

  it('has no node for the hidden room and no door whose rooms are all hidden', () => {
    const model = buildSceneModel(hiddenInput(), PLAYER);
    expect(roomsOf(model).map((n) => n.id).sort()).toEqual(['bridge', 'galley']);
    expect(doorsOf(model).map((n) => n.id).sort()).toEqual(['door_a', 'door_c']);
  });

  it('draws a plate from the revealed rooms only', () => {
    const model = buildSceneModel(hiddenInput(), PLAYER);
    const lowPlate = platesOf(model).find((p) => p.userData.deck_id === 'low');
    expect(lowPlate?.outlines).toHaveLength(1);
    const xs = lowPlate!.outlines[0].outer.map((p) => p.x);
    expect(Math.max(...xs)).toBe(4);
  });

  it('puts neither the hidden room id nor its name anywhere in the serialized model', () => {
    const model = buildSceneModel(hiddenInput(), PLAYER);
    const text = JSON.stringify(model);
    expect(text).not.toContain('secret_vault');
    expect(text).not.toContain('VAULT OF SECRETS');
    expect(text).not.toContain('SECRETS');
  });

  it('lists only revealed rooms in the rooms value of a door that touches a hidden room', () => {
    const model = buildSceneModel(hiddenInput(), PLAYER);
    const shared = doorsOf(model).find((d) => d.id === 'door_a');
    expect(shared?.userData.rooms).toBe('bridge');
    const gmShared = doorsOf(buildSceneModel(hiddenInput(), GM)).find((d) => d.id === 'door_a');
    expect(gmShared?.userData.rooms).toBe('bridge,secret_vault');
  });

  it('draws no plate for a deck whose rooms are all hidden, and keeps its shell', () => {
    const model = buildSceneModel(ship({ roomVisibility: { bridge: false, secret_vault: false } }), PLAYER);
    expect(platesOf(model).map((p) => p.userData.deck_id)).toEqual(['high']);
    expect(shellsOf(model)).toHaveLength(2);
    expect(roomsOf(model).map((n) => n.id)).toEqual(['galley']);
  });
});

describe('doors', () => {
  it('draws no door node on a ghost deck that carries no doors', () => {
    const input = ship();
    input.decks[1] = { ...input.decks[1], doors: [] };
    expect(doorsOf(buildSceneModel(input, GM)).map((d) => d.id).sort()).toEqual(['door_a', 'door_b']);
  });

  it('drops an off-wall door with one warning and keeps the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input = ship();
    input.decks[0] = { ...input.decks[0], doors: [...LOW_DOORS, door('door_far', ['bridge'], 40, 40, 0)] };
    const model = buildSceneModel(input, GM);
    expect(doorsOf(model).map((d) => d.id).sort()).toEqual(['door_a', 'door_b', 'door_c']);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('accents', () => {
  it('stamps the accent on its own room node only and never stores the mapping', () => {
    const input = ship({ settings: { gridCenter: [6, 2], deckSpacing: undefined, accents: { galley: 'amber' } } });
    const model = buildSceneModel(input, GM);
    const byId = new Map(model.nodes.map((n) => [n.id, n]));
    expect(byId.get('galley')?.userData.accent).toBe('amber');
    expect(byId.get('bridge')?.userData.accent).toBeUndefined();
    expect('accents' in model).toBe(false);
    expect(JSON.stringify(model)).not.toContain('"accents"');
  });
});

describe('the model key and accents', () => {
  const withAccents = (accents: Record<string, string>, extra: Partial<SceneInput> = {}) =>
    ship({ settings: { gridCenter: [6, 2], deckSpacing: undefined, accents }, ...extra });

  it('changes when only the accent of a room changes (the accent is baked into the part colour)', () => {
    const none = buildSceneModel(withAccents({}), GM).key;
    const amber = buildSceneModel(withAccents({ galley: 'amber' }), GM).key;
    const hazard = buildSceneModel(withAccents({ galley: 'hazard' }), GM).key;
    expect(new Set([none, amber, hazard]).size).toBe(3);
  });

  it('never moves a player key for the accent of a room the player cannot see (T-38-39)', () => {
    const hidden = { galley: false };
    const plain = buildSceneModel(withAccents({}, { roomVisibility: hidden }), PLAYER).key;
    const accented = buildSceneModel(withAccents({ galley: 'hazard' }, { roomVisibility: hidden }), PLAYER).key;
    expect(accented).toBe(plain);
  });

  it('is unchanged by an accent for an id that is no room of the ship', () => {
    const none = buildSceneModel(withAccents({}), GM).key;
    expect(buildSceneModel(withAccents({ nowhere: 'amber' }), GM).key).toBe(none);
  });
});

describe('fault gate', () => {
  it.each([
    ['a stamped rotation flag', { faultFlags: { rotation: true, door: false } }, { rotation: true, door: false }],
    ['a stamped door flag', { faultFlags: { rotation: false, door: true } }, { rotation: false, door: true }],
  ])('builds zero nodes with the fault marker for %s, for both viewers', (_name, patch, expected) => {
    for (const viewer of [PLAYER, GM]) {
      const model = buildSceneModel(ship(patch), viewer);
      expect(model.nodes).toHaveLength(0);
      expect(model.fault).toEqual(expected);
    }
  });

  it('builds zero nodes for a mixed rotation with no flag set', () => {
    const input = ship();
    input.decks[1] = { ...input.decks[1], rotation: 90 };
    for (const viewer of [PLAYER, GM]) {
      const model = buildSceneModel(input, viewer);
      expect(model.nodes).toHaveLength(0);
      expect(model.fault).toEqual({ rotation: true, door: false });
    }
  });

  it('builds zero nodes for a structural door error (an id reused on another deck)', () => {
    const input = ship();
    input.decks[1] = { ...input.decks[1], doors: [door('door_a', ['galley'], 1.5, 4, 0)] };
    for (const viewer of [PLAYER, GM]) {
      const model = buildSceneModel(input, viewer);
      expect(model.nodes).toHaveLength(0);
      expect(model.fault).toEqual({ rotation: false, door: true });
    }
  });

  it('builds zero nodes and no fault for zero decks or a null centre', () => {
    const noDecks = buildSceneModel(ship({ decks: [], hullDecks: [] }), PLAYER);
    expect(noDecks.nodes).toHaveLength(0);
    expect(noDecks.fault).toBeNull();
    const noCentre = buildSceneModel(ship({ settings: { gridCenter: null, deckSpacing: undefined, accents: {} } }), GM);
    expect(noCentre.nodes).toHaveLength(0);
    expect(noCentre.fault).toBeNull();
    expect(noCentre.centre).toBeNull();
  });
});

describe('rotation', () => {
  it('is the shared normalised rotation of the decks, 0 when none is set', () => {
    expect(buildSceneModel(ship(), GM).rotationDeg).toBe(0);
    const input = ship();
    input.decks = input.decks.map((d) => ({ ...d, rotation: 270 }));
    input.hullDecks = input.hullDecks.map((d) => ({ ...d, rotation: 270 }));
    expect(buildSceneModel(input, GM).rotationDeg).toBe(270);
  });
});

describe('hull shells (D-05)', () => {
  it('merges the shared hull with the deck hull and rises to the next distinct level', () => {
    const model = buildSceneModel(ship(), GM);
    const low = shellsOf(model).find((s) => s.userData.deck_id === 'low')!;
    const high = shellsOf(model).find((s) => s.userData.deck_id === 'high')!;
    expect(low.outlines).toHaveLength(1);
    expect(high.outlines).toHaveLength(2);
    expect(low.y0).toBe(0);
    expect(low.y1).toBeCloseTo(3.2);
    expect(high.y0).toBeCloseTo(3.2);
    expect(high.y1).toBeCloseTo(6.4);
  });

  it('rises to the floor of the next distinct level when a level is skipped', () => {
    const input = ship({ levels: [1, 4] });
    input.decks[1] = { ...input.decks[1], level: 4 };
    input.hullDecks[1] = { ...input.hullDecks[1], level: 4 };
    const model = buildSceneModel(input, GM);
    const low = shellsOf(model).find((s) => s.userData.deck_id === 'low')!;
    expect(low.y1).toBeCloseTo(9.6);
  });

  it('gives a map with no hull polygons no hull node', () => {
    const model = buildSceneModel(ship({ sharedHull: null, hullDecks: ship().hullDecks.map((d) => ({ ...d, hull: undefined })) }), GM);
    expect(shellsOf(model)).toHaveLength(0);
  });

  it('draws a shell for a hull-only deck the player holds no rooms for', () => {
    const input = ship();
    input.decks = [input.decks[0]];
    const model = buildSceneModel(input, PLAYER);
    expect(shellsOf(model).map((s) => s.userData.deck_id).sort()).toEqual(['high', 'low']);
  });
});

describe('deck spacing and the model key', () => {
  it('falls back to 3.2 with one warning for a deck_spacing of 0', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildSceneModel(ship({ settings: { gridCenter: [6, 2], deckSpacing: 0, accents: {} } }), GM);
    expect(model.deckSpacing).toBe(3.2);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is identical for two builds from deep-equal inputs', () => {
    expect(buildSceneModel(ship(), PLAYER).key).toBe(buildSceneModel(ship(), PLAYER).key);
    expect(buildSceneModel(ship(), PLAYER).key).not.toBe('');
  });

  it('changes when a hull vertex, a level, the spacing or the rotation changes', () => {
    const base = buildSceneModel(ship(), GM).key;
    const hull = ship({ sharedHull: { polygon: [[-1, -1], [9, -1], [9, 6], [-1, 5]] } });
    const level = ship({ levels: [1, 3] });
    level.decks[1] = { ...level.decks[1], level: 3 };
    level.hullDecks[1] = { ...level.hullDecks[1], level: 3 };
    const spacing = ship({ settings: { gridCenter: [6, 2], deckSpacing: 4, accents: {} } });
    const rotated = ship();
    rotated.decks = rotated.decks.map((d) => ({ ...d, rotation: 90 }));
    rotated.hullDecks = rotated.hullDecks.map((d) => ({ ...d, rotation: 90 }));
    const keys = [hull, level, spacing, rotated].map((input) => buildSceneModel(input, GM).key);
    for (const key of keys) expect(key).not.toBe(base);
    expect(new Set([base, ...keys]).size).toBe(5);
  });

  it('is identical for a GM viewer across two different roomVisibility maps', () => {
    const a = buildSceneModel(ship({ roomVisibility: {} }), GM);
    const b = buildSceneModel(ship({ roomVisibility: { secret_vault: false, galley: false } }), GM);
    expect(a.key).toBe(b.key);
  });

  it('differs for a player when a room becomes hidden (the plate and nodes change)', () => {
    const open = buildSceneModel(ship(), PLAYER);
    const fogged = buildSceneModel(ship({ roomVisibility: { secret_vault: false } }), PLAYER);
    expect(open.key).not.toBe(fogged.key);
  });
});

describe('the quiet option (review IN-01)', () => {
  // Trips every model-path warning: deck_spacing, a room shape, an off-wall door, and the shared hull sites.
  function noisyShip(): SceneInput {
    const input = ship({
      settings: { gridCenter: [6, 2], deckSpacing: 0, accents: {} },
      sharedHull: {
        ...SHARED_HULL,
        polygons: [
          [[0, 0], [1, 1]],
          [[0, 0], [20000, 0], [20000, 5]],
        ],
        holes: [[[100, 100], [101, 100], [101, 101]]],
      } as unknown as SceneInput['sharedHull'],
    });
    const bad: GridRoom = { id: 'bad_shape', name: 'BAD', polygon: [[0, 0], [1, 1]] };
    input.decks[0] = {
      ...input.decks[0],
      rooms: [...LOW_ROOMS, bad],
      doors: [...LOW_DOORS, door('door_far', ['bridge'], 40, 40, 0)],
    };
    return input;
  }

  const silence = () => ({
    warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    error: vi.spyOn(console, 'error').mockImplementation(() => {}),
  });

  it('the default build logs every site, so the quiet tests cannot pass vacuously', () => {
    const { warn } = silence();
    buildSceneModel(noisyShip(), PLAYER);
    const messages = warn.mock.calls.map((c) => String(c[0]));
    for (const pattern of [
      /ignoring invalid deck_spacing/,
      /skipped a shape of room bad_shape/,
      /dropped 1 door\(s\) on deck low/,
      /\[hullNormalizer\]/,
      /dropped a hull polygon/,
      /dropped a hull hole/,
    ]) {
      expect(messages.some((m) => pattern.test(m)), String(pattern)).toBe(true);
    }
  });

  it.each([
    ['player', PLAYER],
    ['gm', GM],
  ])('makes no console warn or error for the %s viewer', (_name, viewer) => {
    const { warn, error } = silence();
    buildSceneModel(noisyShip(), viewer, { quiet: true });
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ['player', PLAYER],
    ['gm', GM],
  ])('builds the same model, key included, as the default build for the %s viewer', (_name, viewer) => {
    silence();
    const loud = buildSceneModel(noisyShip(), viewer);
    const quiet = buildSceneModel(noisyShip(), viewer, { quiet: true });
    expect(quiet).toEqual(loud);
    expect(quiet.key).toBe(loud.key);
  });
});

describe('camera frame is fog independent (G-39-7)', () => {
  const noHull = (visibility: Record<string, boolean>) =>
    ship({ sharedHull: undefined, hullDecks: [], roomVisibility: visibility });

  it('keeps the same extent and floor height whatever a player has revealed', async () => {
    const { sceneExtent, sceneFloorY } = await import('../activeDeck');
    const none = buildSceneModel(noHull({ bridge: false, secret_vault: false, galley: false }), PLAYER);
    const one = buildSceneModel(noHull({ bridge: true, secret_vault: false, galley: false }), PLAYER);
    const all = buildSceneModel(noHull({}), PLAYER);
    expect(none.nodes).toHaveLength(0);
    expect(sceneExtent(none)).toEqual(sceneExtent(all));
    expect(sceneExtent(one)).toEqual(sceneExtent(all));
    expect(sceneFloorY(none)).toBe(sceneFloorY(all));
    expect(sceneFloorY(one)).toBe(sceneFloorY(all));
  });
});
