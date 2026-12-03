/**
 * surfaceChoice: the one rule both displays use for showing 3D (Phase 38 plan 12, D-07, D-08, D-15).
 * With the dev switch off nothing is 3D, a map with a model.glb included.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { deckCountOf, show3D } from '../surfaceChoice';
import { playerSceneInput, type SceneInput } from '../scene/sceneInput';

const GLB = '/models/base_alpha.glb';

function fixtureInput(edit: (data: any) => void = () => {}): SceneInput { // eslint-disable-line @typescript-eslint/no-explicit-any
  const data = JSON.parse(readFileSync(resolve(process.cwd(), 'core/tests/fixtures/ship_scene_base_alpha.json'), 'utf8'));
  edit(data);
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...data });
}

describe('show3D', () => {
  it.each([undefined, null, false, 'True', 1, 'true'])('is false when dev3d is %s, whatever else is given', (dev) => {
    expect(show3D({ dev3d: dev as unknown as boolean, modelUrl: GLB, deckCount: 4 })).toBe(false);
  });

  it('is false with the switch off for a map with a glb url (D-15)', () => {
    expect(show3D({ dev3d: false, modelUrl: GLB, deckCount: 0 })).toBe(false);
  });

  it('is true with the switch on and a non-empty glb url, with or without decks', () => {
    expect(show3D({ dev3d: true, modelUrl: GLB, deckCount: 0 })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: GLB, deckCount: 2 })).toBe(true);
  });

  it('is true with the switch on and at least one deck, no glb', () => {
    expect(show3D({ dev3d: true, deckCount: 1 })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: '', deckCount: 3 })).toBe(true);
    expect(show3D({ dev3d: true, modelUrl: null, deckCount: 1 })).toBe(true);
  });

  it('is false with the switch on and neither a glb url nor a deck', () => {
    expect(show3D({ dev3d: true, deckCount: 0 })).toBe(false);
    expect(show3D({ dev3d: true, modelUrl: '', deckCount: 0 })).toBe(false);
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
