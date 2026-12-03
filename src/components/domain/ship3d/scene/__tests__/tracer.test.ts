/**
 * Phase 38 client tracer: the committed server projection of base_alpha
 * (core/tests/fixtures/ship_scene_base_alpha.json, written by plan 01) goes
 * through the scene contract and the viewer-aware model, headless, no WebGL.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DOOR_STATUSES as ENCOUNTER_DOOR_STATUSES } from '@/types/encounterMap';
import {
  DEFAULT_DECK_SPACING,
  DOOR_STATUSES,
  deckFloorY,
  gridToWorld,
  resolveDeckSpacing,
  shipRootRotationY,
} from '../contract';
import { buildSceneModel, type SceneDoorNode, type SceneModel, type SceneRoomNode } from '../buildSceneModel';
import { playerSceneInput } from '../sceneInput';

const FIXTURE_PATH = 'core/tests/fixtures/ship_scene_base_alpha.json';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** A fresh parse each call, so no test can leak mutations into another. */
function loadFixture(): Json {
  return JSON.parse(readFileSync(resolve(process.cwd(), FIXTURE_PATH), 'utf8'));
}

function rooms(model: SceneModel): SceneRoomNode[] {
  return model.nodes.filter((n): n is SceneRoomNode => n.kind === 'room');
}

function doors(model: SceneModel): SceneDoorNode[] {
  return model.nodes.filter((n): n is SceneDoorNode => n.kind === 'door');
}

const PLAYER = { kind: 'player' } as const;
const GM = { kind: 'gm' } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('contract transforms', () => {
  it('maps grid to world by subtracting the ship centre, floors by level, rotation by -degrees', () => {
    expect(gridToWorld(6, 4, { cx: 9.5, cy: 6 })).toEqual([-3.5, -2]);
    expect(deckFloorY(3, 1, 3.5)).toBeCloseTo(7);
    expect(deckFloorY(1, 1, 3.2)).toBe(0);
    expect(shipRootRotationY(90)).toBeCloseTo(-Math.PI / 2);
    expect(shipRootRotationY(270)).toBeCloseTo((-3 * Math.PI) / 2);
  });

  it('re-exports the one TypeScript door-status list instead of copying it', () => {
    expect(DOOR_STATUSES).toBe(ENCOUNTER_DOOR_STATUSES);
    const source = readFileSync(resolve(process.cwd(), 'src/components/domain/ship3d/scene/contract.ts'), 'utf8');
    expect(source).not.toContain("'OPEN'");
  });
});

describe('resolveDeckSpacing', () => {
  it('returns a finite positive number as given', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveDeckSpacing(3.5)).toBe(3.5);
    expect(warn).not.toHaveBeenCalled();
  });

  it('returns the default silently when the value is absent', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveDeckSpacing(undefined)).toBe(DEFAULT_DECK_SPACING);
    expect(DEFAULT_DECK_SPACING).toBe(3.2);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([0, -1, NaN, Infinity, true, '3.5'])('falls back to 3.2 with exactly one warning for %s', (bad) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveDeckSpacing(bad)).toBe(3.2);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('player scene model from the base_alpha payload', () => {
  it('has one room node per room and one door node per drawn door', () => {
    const model = buildSceneModel(playerSceneInput(loadFixture()), PLAYER);
    expect(rooms(model)).toHaveLength(5);
    expect(doors(model)).toHaveLength(5);
    expect(model.fault).toBeNull();
    expect(model.centre).toEqual({ cx: 9.5, cy: 6 });
    expect(model.deckSpacing).toBe(3.2);
    expect(model.lowestLevel).toBe(1);
    expect(model.rotationDeg).toBe(0);
  });

  it('omits a hidden room and the door whose only room it is, keeps the shared door', () => {
    const payload = loadFixture();
    payload.map.room_visibility = { command_center: false };
    const model = buildSceneModel(playerSceneInput(payload), PLAYER);
    const roomIds = rooms(model).map((n) => n.id);
    const doorIds = doors(model).map((n) => n.id);
    expect(roomIds).not.toContain('command_center');
    expect(roomIds).toHaveLength(4);
    expect(doorIds).not.toContain('command_center_door_1');
    expect(doorIds).toContain('command_center_door_0');
    expect(doorIds).toHaveLength(4);
  });

  it('keeps every node for a GM viewer and flags the hidden ones as not revealed', () => {
    const payload = loadFixture();
    payload.map.room_visibility = { command_center: false };
    const model = buildSceneModel(playerSceneInput(payload), GM);
    expect(model.nodes).toHaveLength(10);
    const hidden = model.nodes.filter((n) => !n.revealed).map((n) => n.id).sort();
    expect(hidden).toEqual(['command_center', 'command_center_door_1']);
  });

  it('uses the vocabulary keys styleFor reads, with the accent only on its own room', () => {
    const payload = loadFixture();
    payload.model_settings.accents = { command_center: 'amber' };
    const model = buildSceneModel(playerSceneInput(payload), PLAYER);
    const byId = new Map(model.nodes.map((n) => [n.id, n]));
    expect(byId.get('command_center')?.userData).toMatchObject({
      janus_type: 'room',
      room_id: 'command_center',
      deck_id: 'main',
      accent: 'amber',
    });
    expect(byId.get('main_corridor')?.userData.janus_type).toBe('corridor');
    expect(byId.get('main_corridor')?.userData.accent).toBeUndefined();
    expect(byId.get('command_center_door_0')?.userData).toMatchObject({
      janus_type: 'door',
      door_id: 'command_center_door_0',
      rooms: 'command_center,main_corridor',
      door_type: 'blast_door',
    });
    expect('accents' in model).toBe(false);
    expect(JSON.stringify(model)).not.toContain('"accents"');
  });

  it('carries geometry fields only on a room node, never its name or description', () => {
    const model = buildSceneModel(playerSceneInput(loadFixture()), PLAYER);
    const text = JSON.stringify(rooms(model));
    expect(text).not.toContain('COMMAND CENTER');
    expect(text).not.toContain('Primary operations');
    const cc = rooms(model).find((n) => n.id === 'command_center');
    expect(cc?.geometry.rects).toEqual([{ x: 0, y: 0, w: 6, h: 4 }]);
  });

  it('reads the deck rotation when it is a finite number', () => {
    const payload = loadFixture();
    payload.map.current_deck.rotation = 90;
    expect(buildSceneModel(playerSceneInput(payload), PLAYER).rotationDeg).toBe(90);
  });
});

describe('fail-closed fault flags and missing centre', () => {
  it.each([
    ['rotation_structure_fault', { rotation: true, door: false }],
    ['door_structure_fault', { rotation: false, door: true }],
  ])('builds zero nodes with a fault marker when current_deck carries %s', (flag, expected) => {
    const payload = loadFixture();
    payload.map.current_deck = { ...payload.map.current_deck, [flag]: true };
    // A one-deck payload has no deck_hulls; the flag on current_deck alone must close the gate.
    expect(payload.map.deck_hulls).toBeUndefined();
    const model = buildSceneModel(playerSceneInput(payload), PLAYER);
    expect(model.nodes).toHaveLength(0);
    expect(model.fault).toEqual(expected);
  });

  it('builds nodes with a null fault when both flags are false', () => {
    const payload = loadFixture();
    payload.map.current_deck = { ...payload.map.current_deck, rotation_structure_fault: false, door_structure_fault: false };
    const model = buildSceneModel(playerSceneInput(payload), PLAYER);
    expect(model.nodes).toHaveLength(10);
    expect(model.fault).toBeNull();
  });

  it('builds zero nodes and no fault for a null grid_center or a missing model_settings block', () => {
    const nullCentre = loadFixture();
    nullCentre.model_settings.grid_center = null;
    const noSettings = loadFixture();
    delete noSettings.model_settings;
    for (const payload of [nullCentre, noSettings]) {
      const model = buildSceneModel(playerSceneInput(payload), PLAYER);
      expect(model.nodes).toHaveLength(0);
      expect(model.fault).toBeNull();
    }
  });
});

describe('model key', () => {
  it('is the same for two separately parsed payloads and changes when a room edge moves', () => {
    const a = buildSceneModel(playerSceneInput(loadFixture()), PLAYER);
    const b = buildSceneModel(playerSceneInput(loadFixture()), PLAYER);
    expect(a.key).not.toBe('');
    expect(a.key).toBe(b.key);
    const moved = loadFixture();
    moved.map.current_deck.rooms[0].rects[0].w = 7;
    expect(buildSceneModel(playerSceneInput(moved), PLAYER).key).not.toBe(a.key);
  });

  it('does not depend on which rooms are revealed', () => {
    const hidden = loadFixture();
    hidden.map.room_visibility = { command_center: false };
    const open = buildSceneModel(playerSceneInput(loadFixture()), GM);
    const fogged = buildSceneModel(playerSceneInput(hidden), GM);
    expect(fogged.key).toBe(open.key);
  });
});
