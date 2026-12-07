/**
 * surfaceChoice: the one rule both displays use for showing 3D (Phase 38 plan 12, D-07, D-08, D-15).
 * With the dev switch off nothing is 3D, a map with a model.glb included.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { buildableOf, deckCountOf, drawableOf, hasCentreOf, show3D, show3DEncounter } from '../surfaceChoice';
import { gmSceneInput, playerSceneInput, type SceneInput } from '../scene/sceneInput';
import { buildSceneModel } from '../scene/buildSceneModel';

const GLB = '/models/base_alpha.glb';
const OK = { hasCentre: true, drawable: true };
const HULL = { polygon: [[-1, -1], [20, -1], [20, 12], [-1, 12]] };

function fixtureInput(edit: (data: any) => void = () => {}): SceneInput { // eslint-disable-line @typescript-eslint/no-explicit-any
  const data = JSON.parse(readFileSync(resolve(process.cwd(), 'core/tests/fixtures/ship_scene_base_alpha.json'), 'utf8'));
  edit(data);
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...data });
}

describe('show3D', () => {
  it.each([undefined, null, false, 'True', 1, 'true'])('is false when dev3d is %s, whatever else is given', (dev) => {
    expect(show3D({ dev3d: dev as unknown as boolean, modelUrl: GLB, deckCount: 4, ...OK })).toBe(false);
  });

  it('is false with the switch off for a map with a glb url (D-15)', () => {
    expect(show3D({ dev3d: false, modelUrl: GLB, deckCount: 0, ...OK })).toBe(false);
  });

  it('is true with the switch on and a non-empty glb url, with or without decks', () => {
    expect(show3D({ dev3d: true, modelUrl: GLB, deckCount: 0, ...OK })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: GLB, deckCount: 2, ...OK })).toBe(true);
  });

  it('is true with the switch on and at least one deck, no glb', () => {
    expect(show3D({ dev3d: true, deckCount: 1, ...OK })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: '', deckCount: 3, ...OK })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: null, deckCount: 1, ...OK })).toBe(true);
  });

  it('is false with the switch on and neither a glb url nor a deck', () => {
    expect(show3D({ dev3d: true, deckCount: 0, ...OK })).toBe(false);
    expect(show3D({ dev3d: true, modelUrl: '', deckCount: 0, ...OK })).toBe(false);
  });

  it('is true for a glb url whether or not there is a centre or anything to draw (D-08, D-15)', () => {
    expect(show3D({ dev3d: true, modelUrl: GLB, deckCount: 0, hasCentre: false, drawable: false })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: GLB, deckCount: 2, hasCentre: false, drawable: false })).toBe(true);
  });

  it('is false for a deck map with no usable centre (Gap 1)', () => {
    expect(show3D({ dev3d: true, deckCount: 1, hasCentre: false, drawable: true })).toBe(false);
    expect(show3D({ dev3d: true, modelUrl: '', deckCount: 2, hasCentre: false, drawable: true })).toBe(false);
  });

  it('is false for a deck map with a centre but no decks', () => {
    expect(show3D({ dev3d: true, deckCount: 0, hasCentre: true, drawable: true })).toBe(false);
  });

  it('is false for a deck map with a centre and nothing to draw (nothing revealed)', () => {
    expect(show3D({ dev3d: true, deckCount: 1, hasCentre: true, drawable: false })).toBe(false);
  });
});

describe('hasCentreOf', () => {
  it('is false for a null or undefined input', () => {
    expect(hasCentreOf(null)).toBe(false);
    expect(hasCentreOf(undefined)).toBe(false);
  });

  it.each([
    ['the base_alpha centre', undefined, true],
    ['a null grid_center', (d: any) => { d.model_settings.grid_center = null; }, false], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['an absent model_settings', (d: any) => { delete d.model_settings; }, false], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['a malformed grid_center', (d: any) => { d.model_settings.grid_center = [1]; }, false], // eslint-disable-line @typescript-eslint/no-explicit-any
  ])('with %s', (_name, edit, expected) => {
    expect(hasCentreOf(fixtureInput(edit))).toBe(expected);
  });
});

describe('drawableOf', () => {
  const ROOM_IDS = ['command_center', 'main_corridor', 'mining_control', 'equipment_bay', 'med_station'];
  const hidden = Object.fromEntries(ROOM_IDS.map((id) => [id, false]));

  it('is false for a null input', () => {
    expect(drawableOf(null, false)).toBe(false);
  });

  it('is true for the base_alpha input as a player', () => {
    expect(drawableOf(fixtureInput(), false)).toBe(true);
  });

  it('is false for a player map with nothing revealed and no hull', () => {
    expect(drawableOf(fixtureInput(), false, hidden)).toBe(false);
  });

  it('is true for a player map with nothing revealed but a hull shell (GEN-04)', () => {
    expect(drawableOf(fixtureInput((d) => { d.map.manifest.hull = HULL; }), false, hidden)).toBe(true);
  });

  it('is true for the GM with every room hidden (D-09)', () => {
    expect(drawableOf(fixtureInput(), true, hidden)).toBe(true);
  });

  it('is true when a structural fault is stamped, even with nothing revealed (the fault screen shows)', () => {
    const faulty = fixtureInput((d) => { d.map.current_deck.rotation_structure_fault = true; });
    expect(drawableOf(faulty, false, hidden)).toBe(true);
  });

  it('is false with a null centre and no fault', () => {
    expect(drawableOf(fixtureInput((d) => { d.model_settings.grid_center = null; }), false)).toBe(false);
  });

  it('lets a roomVisibility argument override the input own, as Ship3DView does', () => {
    const input = { ...fixtureInput(), roomVisibility: hidden };
    expect(drawableOf(input, false)).toBe(false);
    expect(drawableOf(input, false, { ...hidden, med_station: true })).toBe(true);
  });

  describe('the probe builds quietly (review IN-01)', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const doorDropInput = () =>
      fixtureInput((d) => {
        d.map.current_deck.doors.push({
          id: 'door_far',
          rooms: ['command_center'],
          position: { x: 400, y: 400, angle: 0 },
          type: 'standard',
          status: 'CLOSED',
        });
      });

    it('the normal build of the door-drop input still warns once', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      buildSceneModel(doorDropInput(), { kind: 'player' });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toMatch(/dropped 1 door/);
    });

    it.each([false, true])('answers true and logs nothing for a door drop (isGM %s)', (isGM) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(drawableOf(doorDropInput(), isGM)).toBe(true);
      expect(warn).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    });
  });

  describe('a throw from the scene model builder (WR-05, T-38-40)', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const gmMalformed = () =>
      gmSceneInput({
        manifest: { name: 'x', total_decks: 1, decks: [{ id: 'd1', name: 'd1', level: 1 }] },
        decks: [
          {
            id: 'd1',
            name: 'd1',
            level: 1,
            rooms: [{ id: 'r1', name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }], polygon: [1, 2] }],
            doors: [],
          },
        ],
        model_settings: { grid_center: [1, 1] },
      } as unknown as Parameters<typeof gmSceneInput>[0]);

    it('returns false, does not throw and logs once with a ship3d: prefix for a player input', () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const input = fixtureInput((d) => { d.map.current_deck.rooms[0].polygon = [1, 2]; });
      expect(drawableOf(input, false)).toBe(false);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(String(spy.mock.calls[0][0])).toMatch(/^ship3d:/);
    });

    it('returns false, does not throw and logs once with a ship3d: prefix for a GM input', () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(drawableOf(gmMalformed(), true)).toBe(false);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(String(spy.mock.calls[0][0])).toMatch(/^ship3d:/);
    });
  });
});

describe('deckCountOf', () => {
  it('is 0 for a null input', () => {
    expect(deckCountOf(null)).toBe(0);
  });

  it('counts the decks that have at least one room', () => {
    expect(deckCountOf(fixtureInput())).toBe(1);
    expect(deckCountOf(fixtureInput((d) => { d.map.current_deck.rooms = []; }))).toBe(0);
  });

  it('does not count a deck with no rooms among decks that have some', () => {
    const input = fixtureInput();
    const empty = { ...input.decks[0], id: 'empty', level: 2, rooms: [] };
    expect(deckCountOf({ ...input, decks: [...input.decks, empty] })).toBe(1);
    expect(deckCountOf({ ...input, decks: [...input.decks, { ...input.decks[0], id: 'two', level: 2 }] })).toBe(2);
  });
});

describe('show3DEncounter (Phase 39 plan 15)', () => {
  const ROOMS = ['command_center', 'main_corridor', 'mining_control', 'equipment_bay', 'med_station'];
  const allHidden = Object.fromEntries(ROOMS.map((id) => [id, false]));
  const BUILD = { hasCentre: true, buildable: true };

  it.each([undefined, null, false, 'True', 1, 'true'])('is false when dev3d is %s, whatever else is given', (dev) => {
    expect(show3DEncounter({ dev3d: dev as unknown as boolean, modelUrl: GLB, deckCount: 4, ...BUILD })).toBe(false);
  });

  it('is true for a non-empty glb url whatever the rest says', () => {
    expect(show3DEncounter({ dev3d: true, modelUrl: GLB, deckCount: 0, hasCentre: false, buildable: false })).toBe(true);
  });

  it('is true for a deck with rooms, a centre and a buildable model', () => {
    expect(show3DEncounter({ dev3d: true, deckCount: 1, ...BUILD })).toBe(true);
    expect(show3DEncounter({ dev3d: true, modelUrl: '', deckCount: 2, ...BUILD })).toBe(true);
  });

  it('is false for zero decks, no usable centre or an unbuildable model', () => {
    expect(show3DEncounter({ dev3d: true, deckCount: 0, ...BUILD })).toBe(false);
    expect(show3DEncounter({ dev3d: true, deckCount: 1, hasCentre: false, buildable: true })).toBe(false);
    expect(show3DEncounter({ dev3d: true, deckCount: 1, hasCentre: true, buildable: false })).toBe(false);
  });

  it('keeps the 3D surface for a deck with rooms and a centre when every room is hidden from a player', () => {
    const input = fixtureInput();
    const args = { dev3d: true, deckCount: deckCountOf(input), hasCentre: hasCentreOf(input) };
    expect(drawableOf(input, false, allHidden)).toBe(false);
    expect(show3DEncounter({ ...args, buildable: buildableOf(input, false, allHidden) })).toBe(true);
  });

  it('still falls back for zero decks, no centre and a malformed polygon', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const empty = fixtureInput((d) => { d.map.current_deck.rooms = []; });
    expect(show3DEncounter({ dev3d: true, deckCount: deckCountOf(empty), hasCentre: hasCentreOf(empty), buildable: buildableOf(empty, false) })).toBe(false);
    const noCentre = fixtureInput((d) => { d.model_settings.grid_center = null; });
    expect(show3DEncounter({ dev3d: true, deckCount: deckCountOf(noCentre), hasCentre: hasCentreOf(noCentre), buildable: buildableOf(noCentre, false) })).toBe(false);
    const bad = fixtureInput((d) => { d.map.current_deck.rooms[0].polygon = [1, 2]; });
    expect(show3DEncounter({ dev3d: true, deckCount: deckCountOf(bad), hasCentre: hasCentreOf(bad), buildable: buildableOf(bad, false) })).toBe(false);
    vi.restoreAllMocks();
  });
});

describe('buildableOf (Phase 39 plan 15)', () => {
  const ROOMS = ['command_center', 'main_corridor', 'mining_control', 'equipment_bay', 'med_station'];
  const allHidden = Object.fromEntries(ROOMS.map((id) => [id, false]));

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is true for a player model that builds with nothing revealed', () => {
    expect(buildableOf(fixtureInput(), false, allHidden)).toBe(true);
  });

  it('is false for a null input', () => {
    expect(buildableOf(null, false)).toBe(false);
  });

  it('is true for a faulty deckplan (the fault screen owns it)', () => {
    const faulty = fixtureInput((d) => { d.map.current_deck.rotation_structure_fault = true; });
    expect(buildableOf(faulty, false, allHidden)).toBe(true);
  });

  it('is false and logs one ship3d: error when the builder throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = fixtureInput((d) => { d.map.current_deck.rooms[0].polygon = [1, 2]; });
    expect(buildableOf(bad, false)).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0][0])).toMatch(/^ship3d:/);
  });
});
