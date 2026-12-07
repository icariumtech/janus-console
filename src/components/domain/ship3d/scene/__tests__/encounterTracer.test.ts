/**
 * Phase 39 tracer (plan 01): the player path from the wire payload to the drawn model and the camera config,
 * headless, no WebGL. One path only: payload -> playerSceneInput -> narrowToActiveDeck -> buildSceneModel ->
 * buildParts, with the wire orientation -> camera mode, rest pose and ship yaw beside it (D-01, D-R2, D-R3, T-39-01).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { toViewOrientation } from '../../../encounter/geometry/viewOrientation';
import { cameraModeFor, restPoseFor } from '../../camera/cameraModes';
import { narrowToActiveDeck, sceneExtent, sceneFloorY } from '../activeDeck';
import { buildSceneModel, type SceneDoorNode, type SceneRoomNode } from '../buildSceneModel';
import { shipRootRotationY } from '../contract';
import { buildParts, disposeParts } from '../generate/buildParts';
import { playerSceneInput, type SceneInput } from '../sceneInput';

const FIXTURE_PATH = 'core/tests/fixtures/ship_scene_base_alpha.json';
const PLAYER = { kind: 'player' } as const;
const HIDDEN = 'command_center';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** A fresh parse each call, so no test can leak mutations into another. */
function loadFixture(): Json {
  return JSON.parse(readFileSync(resolve(process.cwd(), FIXTURE_PATH), 'utf8'));
}

function baseInput(): SceneInput {
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...loadFixture() });
}

/** The one-deck input with a second deck cloned above it, so narrowing has something to drop. */
function twoDeckInput(): SceneInput {
  const base = baseInput();
  const upper = {
    ...base.decks[0],
    id: 'upper',
    level: base.decks[0].level + 1,
    rooms: base.decks[0].rooms.map((r) => ({ ...r, id: `upper_${r.id}` })),
    doors: [],
  };
  return {
    ...base,
    decks: [...base.decks, upper],
    levels: [...base.levels, upper.level],
    hullDecks: [
      { id: 'main', level: base.decks[0].level, rotation: base.decks[0].rotation, hull: null },
      { id: 'upper', level: upper.level, rotation: base.decks[0].rotation, hull: null },
    ],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('encounter tracer: the player model never holds a hidden room (T-39-01)', () => {
  it('draws 4 rooms and no door of the hidden room for the narrowed player input', () => {
    const input = { ...baseInput(), roomVisibility: { [HIDDEN]: false } };
    const model = buildSceneModel(narrowToActiveDeck(input, 'main'), PLAYER);

    const rooms = model.nodes.filter((n): n is SceneRoomNode => n.kind === 'room');
    const doors = model.nodes.filter((n): n is SceneDoorNode => n.kind === 'door');
    expect(model.fault).toBeNull();
    expect(rooms).toHaveLength(4);
    expect(rooms.map((r) => r.id)).not.toContain(HIDDEN);
    // The one door whose only room is hidden is gone; no door names the hidden room any more.
    expect(doors.map((d) => d.id)).not.toContain('command_center_door_1');
    for (const door of doors) expect(door.userData.rooms?.split(',')).not.toContain(HIDDEN);
  });
});

describe('encounter tracer: narrowToActiveDeck', () => {
  it('keeps one deck and one hull entry and leaves levels, hull, settings and flags untouched', () => {
    const input = twoDeckInput();
    const narrowed = narrowToActiveDeck(input, 'upper');
    expect(narrowed.decks.map((d) => d.id)).toEqual(['upper']);
    expect(narrowed.hullDecks.map((d) => d.id)).toEqual(['upper']);
    expect(narrowed.levels).toBe(input.levels);
    expect(narrowed.sharedHull).toBe(input.sharedHull);
    expect(narrowed.settings).toBe(input.settings);
    expect(narrowed.faultFlags).toBe(input.faultFlags);
    expect(narrowed.roomVisibility).toBe(input.roomVisibility);
  });

  it('falls back to the first deck for an unknown or empty deck id', () => {
    const input = twoDeckInput();
    for (const id of ['nope', '', undefined]) {
      const narrowed = narrowToActiveDeck(input, id);
      expect(narrowed.decks.map((d) => d.id)).toEqual(['main']);
      expect(narrowed.hullDecks.map((d) => d.id)).toEqual(['main']);
    }
  });
});

describe('encounter tracer: the wire orientation reaches the camera mode and the ship yaw', () => {
  it('maps iso to the orbit camera with a 90 degree yaw, top-down to top-down, garbage to top-down and 0', () => {
    const model = buildSceneModel(baseInput(), PLAYER);
    const iso = toViewOrientation('iso', 90);
    expect(cameraModeFor(iso.projection)).toBe('orbit');
    expect(shipRootRotationY(model.rotationDeg + iso.rotationOffset)).toBeCloseTo(-Math.PI / 2, 9);

    const top = toViewOrientation('top-down', 0);
    expect(cameraModeFor(top.projection)).toBe('top-down');

    const garbage = toViewOrientation('garbage', 45);
    expect(cameraModeFor(garbage.projection)).toBe('top-down');
    expect(garbage.rotationOffset).toBe(0);
  });
});

describe('encounter tracer: the rest pose', () => {
  const VIEWPORT = { width: 1280, height: 720 };

  it('is finite in both modes and looks straight down in top-down', () => {
    const model = buildSceneModel(narrowToActiveDeck(baseInput(), 'main'), PLAYER);
    const extent = sceneExtent(model);
    const floorY = sceneFloorY(model);
    expect(extent.width).toBeGreaterThan(1);
    expect(extent.depth).toBeGreaterThan(1);

    for (const mode of ['top-down', 'orbit'] as const) {
      const pose = restPoseFor(mode, extent, VIEWPORT, floorY);
      for (const v of [...pose.position, ...pose.target, pose.zoom]) expect(Number.isFinite(v)).toBe(true);
      expect(pose.target[1]).toBe(floorY);
    }
    const down = restPoseFor('top-down', extent, VIEWPORT, floorY);
    expect(down.position[0]).toBeCloseTo(down.target[0], 9);
    expect(down.position[2]).toBeCloseTo(down.target[2], 9);
    expect(down.position[1]).toBeGreaterThan(down.target[1]);
  });
});

describe('encounter tracer: the drawn parts (headless stand-in for the render)', () => {
  it('builds one part per drawn room with geometry', () => {
    const input = { ...baseInput(), roomVisibility: { [HIDDEN]: false } };
    const model = buildSceneModel(narrowToActiveDeck(input, 'main'), PLAYER);
    const parts = buildParts(model);
    try {
      const roomParts = parts.filter((p) => p.kind === 'room');
      expect(roomParts).toHaveLength(4);
      for (const part of roomParts) expect(part.mesh.geometry.getAttribute('position').count).toBeGreaterThan(0);
      expect(roomParts.map((p) => p.id)).not.toContain(HIDDEN);
    } finally {
      disposeParts(parts);
    }
  });
});
