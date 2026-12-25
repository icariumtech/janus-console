/**
 * The player and GM adapters into the one scene model (Phase 38 plan 10, D-10, D-11, D-14, D-17).
 * Hand-built payloads shaped like the server's output; no network, no WebGL.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AllDecksResponse } from '@/services/encounterApi';
import type { HullDef } from '@/types/encounterMap';
import { buildSceneModel } from '../buildSceneModel';
import { gmSceneInput, playerSceneInput } from '../sceneInput';

const PLAYER = { kind: 'player' } as const;
const GM = { kind: 'gm' } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

const SHARED_HULL: HullDef = { polygon: [[-1, -1], [9, -1], [9, 5], [-1, 5]] };
const POD_HULL: HullDef = { polygon: [[10, 0], [12, 0], [12, 2], [10, 2]] };

/** A three-deck location seen from the middle deck: one current deck, two ghosts and a full hull list. */
function multiDeckPayload() {
  return {
    model_settings: { grid_center: [5, 3], deck_spacing: 3.5, accents: { galley: 'amber' } },
    map: {
      is_multi_deck: true,
      current_deck_id: 'mid',
      manifest: {
        name: 'Test',
        total_decks: 3,
        decks: [
          { id: 'low', name: 'Low', level: 1 },
          { id: 'mid', name: 'Mid', level: 2 },
          { id: 'high', name: 'High', level: 3 },
        ],
        hull: SHARED_HULL,
      },
      current_deck: {
        id: 'mid',
        level: 2,
        rotation: 90,
        rooms: [
          { id: 'galley', name: 'GALLEY', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
          { id: 'brig', name: 'BRIG', rects: [{ x: 4, y: 0, w: 3, h: 4 }] },
        ],
        doors: [{ id: 'door_m', rooms: ['galley', 'brig'], position: { x: 4, y: 1.5, angle: 90 }, type: 'standard', status: 'CLOSED' }],
      },
      adjacent_decks: [
        { id: 'low', name: 'GHOST LOW', level: 1, rotation: 90, rooms: [{ id: 'hold', name: 'GHOST HOLD', rects: [{ x: 0, y: 0, w: 6, h: 4 }] }] },
        { id: 'high', level: 3, rotation: 90, rooms: [{ id: 'bridge', rects: [{ x: 0, y: 0, w: 5, h: 3 }] }], hull: POD_HULL },
      ],
      deck_hulls: [
        { id: 'low', level: 1, rotation: 90 },
        { id: 'mid', level: 2, rotation: 90 },
        { id: 'high', level: 3, rotation: 90, hull: POD_HULL },
      ],
      room_visibility: { brig: false },
    },
  };
}

function singleDeckPayload() {
  return {
    model_settings: { grid_center: [2, 2], accents: {} },
    map: {
      is_multi_deck: true,
      current_deck_id: 'main',
      manifest: { name: 'One', total_decks: 1, decks: [{ id: 'main', level: 1 }], hull: SHARED_HULL },
      current_deck: {
        id: 'main',
        level: 1,
        rooms: [{ id: 'cabin', name: 'CABIN', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
        doors: [],
        hull: POD_HULL,
      },
    },
  };
}

describe('playerSceneInput: a multi-deck payload', () => {
  it('holds the current deck with its rooms and doors, then each adjacent ghost with rooms and no doors', () => {
    const input = playerSceneInput(multiDeckPayload());
    expect(input.decks.map((d) => d.id)).toEqual(['mid', 'low', 'high']);
    expect(input.decks[0].rooms.map((r) => r.id)).toEqual(['galley', 'brig']);
    expect(input.decks[0].doors.map((d) => d.id)).toEqual(['door_m']);
    expect(input.decks[1].rooms.map((r) => r.id)).toEqual(['hold']);
    expect(input.decks[1].doors).toEqual([]);
    expect(input.decks[2].doors).toEqual([]);
  });

  it('never carries a ghost room name', () => {
    const text = JSON.stringify(playerSceneInput(multiDeckPayload()).decks.slice(1));
    expect(text).not.toContain('GHOST HOLD');
    expect(text).not.toContain('GHOST LOW');
  });

  it('reads the location-wide levels from the manifest and every deck from deck_hulls', () => {
    const input = playerSceneInput(multiDeckPayload());
    expect(input.levels).toEqual([1, 2, 3]);
    expect(input.hullDecks.map((d) => d.id)).toEqual(['low', 'mid', 'high']);
    expect(input.hullDecks[2].hull).toEqual(POD_HULL);
    expect(input.hullDecks[0].rotation).toBe(90);
    expect(input.sharedHull).toEqual(SHARED_HULL);
  });

  it('reads settings from model_settings and the visibility map from the payload', () => {
    const input = playerSceneInput(multiDeckPayload());
    expect(input.settings.gridCenter).toEqual([5, 3]);
    expect(input.settings.deckSpacing).toBe(3.5);
    expect(input.settings.accents).toEqual({ galley: 'amber' });
    expect(input.roomVisibility).toEqual({ brig: false });
    expect(input.faultFlags).toEqual({ rotation: false, door: false });
  });

  it('builds a model with a shell and a plate for every deck, and no hidden room', () => {
    const model = buildSceneModel(playerSceneInput(multiDeckPayload()), PLAYER);
    expect(model.fault).toBeNull();
    expect(model.deckSpacing).toBe(3.5);
    expect(model.rotationDeg).toBe(90);
    expect(model.nodes.filter((n) => n.kind === 'hull')).toHaveLength(3);
    expect(model.nodes.filter((n) => n.kind === 'deck_floor')).toHaveLength(3);
    expect(model.nodes.filter((n) => n.kind === 'room').map((n) => n.id).sort()).toEqual(['bridge', 'galley', 'hold']);
    expect(JSON.stringify(model)).not.toContain('brig');
  });

  it('does not duplicate the current deck when an adjacent entry repeats its id', () => {
    const payload = multiDeckPayload();
    payload.map.adjacent_decks.push({ id: 'mid', level: 2, rotation: 90, rooms: [] } as never);
    expect(playerSceneInput(payload).decks.map((d) => d.id)).toEqual(['mid', 'low', 'high']);
  });
});

describe('playerSceneInput: a single-deck payload (D-14 (e))', () => {
  it('takes the hull from current_deck.hull plus manifest.hull', () => {
    const input = playerSceneInput(singleDeckPayload());
    expect(input.decks).toHaveLength(1);
    expect(input.hullDecks).toEqual([{ id: 'main', level: 1, rotation: undefined, hull: POD_HULL }]);
    expect(input.sharedHull).toEqual(SHARED_HULL);
    const model = buildSceneModel(input, PLAYER);
    const shell = model.nodes.find((n) => n.kind === 'hull');
    expect(shell && shell.kind === 'hull' ? shell.outlines : []).toHaveLength(2);
  });

  it.each([
    ['rotation_structure_fault', { rotation: true, door: false }],
    ['door_structure_fault', { rotation: false, door: true }],
  ])('reads %s from current_deck into faultFlags and builds zero nodes', (flag, expected) => {
    const payload = singleDeckPayload();
    (payload.map.current_deck as Record<string, unknown>)[flag] = true;
    const input = playerSceneInput(payload);
    expect(input.faultFlags).toEqual(expected);
    const model = buildSceneModel(input, PLAYER);
    expect(model.nodes).toHaveLength(0);
    expect(model.fault).toEqual(expected);
  });
});

describe('playerSceneInput: absent keys never throw', () => {
  it.each([
    ['undefined', undefined],
    ['an empty object', {}],
    ['no map', { model_settings: { grid_center: [0, 0] } }],
    ['an empty manifest', { model_settings: { grid_center: [0, 0] }, map: { manifest: {}, current_deck: { id: 'a', level: 1, rooms: [] } } }],
    ['no model_settings', { map: singleDeckPayload().map }],
    ['a null grid_center', { model_settings: { grid_center: null }, map: singleDeckPayload().map }],
  ])('builds zero nodes without throwing for %s', (_name, payload) => {
    const model = buildSceneModel(playerSceneInput(payload), PLAYER);
    expect(model.nodes).toHaveLength(0);
    expect(model.fault).toBeNull();
  });
});

function gmListing(): Pick<AllDecksResponse, 'manifest' | 'decks' | 'model_settings' | 'room_visibility'> {
  return {
    manifest: { name: 'Test', total_decks: 2, decks: [], hull: SHARED_HULL } as never,
    decks: [
      {
        id: 'low',
        name: 'Low',
        level: 1,
        rotation: 0,
        rooms: [{ id: 'hold', name: 'HOLD', rects: [{ x: 0, y: 0, w: 6, h: 4 }] }] as never,
        doors: [{ id: 'door_l', rooms: ['hold'], position: { x: 3.5, y: 4, angle: 0 }, type: 'standard', status: 'CLOSED' }],
      },
      {
        id: 'high',
        name: 'High',
        level: 3,
        rotation: 0,
        hull: POD_HULL,
        rooms: [{ id: 'bridge', name: 'BRIDGE', rects: [{ x: 0, y: 0, w: 5, h: 3 }] }] as never,
      },
    ],
    model_settings: { grid_center: [5, 3], deck_spacing: 'wide', accents: { hold: 'hazard', bridge: 'amber' } },
    room_visibility: { bridge: false },
  };
}

describe('gmSceneInput', () => {
  it('returns every deck with its rooms and doors, all decks as hull decks, and the levels from the decks', () => {
    const input = gmSceneInput(gmListing());
    expect(input.decks.map((d) => d.id)).toEqual(['low', 'high']);
    expect(input.decks[0].doors.map((d) => d.id)).toEqual(['door_l']);
    expect(input.decks[1].doors).toEqual([]);
    expect(input.hullDecks.map((d) => d.id)).toEqual(['low', 'high']);
    expect(input.hullDecks[1].hull).toEqual(POD_HULL);
    expect(input.levels).toEqual([1, 3]);
    expect(input.sharedHull).toEqual(SHARED_HULL);
  });

  it('reads the settings raw (the model validates deck_spacing) and never sets a fault flag', () => {
    const input = gmSceneInput(gmListing());
    expect(input.settings.gridCenter).toEqual([5, 3]);
    expect(input.settings.deckSpacing).toBe('wide');
    expect(input.settings.accents).toEqual({ hold: 'hazard', bridge: 'amber' });
    expect(input.faultFlags).toEqual({ rotation: false, door: false });
    expect(input.roomVisibility).toEqual({ bridge: false });
  });

  it('builds every node for the GM, flags the hidden room and falls back to 3.2 for a bad spacing', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildSceneModel(gmSceneInput(gmListing()), GM);
    expect(model.deckSpacing).toBe(3.2);
    expect(model.nodes.filter((n) => n.kind === 'room')).toHaveLength(2);
    expect(model.nodes.filter((n) => !n.revealed).map((n) => n.id)).toEqual(['bridge']);
    expect(model.nodes.filter((n) => n.kind === 'hull')).toHaveLength(2);
    expect(model.stackHeight).toBeCloseTo(3 * 3.2);
  });

  it('refuses a listing whose decks carry a mixed rotation, even with no flag', () => {
    const listing = gmListing();
    listing.decks[1] = { ...listing.decks[1], rotation: 90 };
    const model = buildSceneModel(gmSceneInput(listing), GM);
    expect(model.nodes).toHaveLength(0);
    expect(model.fault).toEqual({ rotation: true, door: false });
  });

  it('tolerates a listing with no doors, no model_settings and no manifest', () => {
    const listing = { decks: gmListing().decks.map((d) => ({ ...d, doors: undefined })) } as never;
    const model = buildSceneModel(gmSceneInput(listing), GM);
    expect(model.nodes).toHaveLength(0);
    expect(model.fault).toBeNull();
  });
});
