/**
 * sceneFault fails closed (Phase 38 plan 16, WR-03, threat T-38-38; D-02, D-12, D-13, D-17).
 *
 * A validator that throws is a fault for that check, never "no fault": the 3D surface refuses the deckplan as
 * the 2D wrapper does (where a throw reaches the error boundary). Its own file because the module mocks apply
 * to the whole file and would disturb the existing sceneFault tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spies = vi.hoisted(() => ({
  rotationFaultKind: vi.fn(),
  validateDoorStructure: vi.fn(),
}));

vi.mock('../deckRotation', async (importActual) => {
  const actual = await importActual<typeof import('../deckRotation')>();
  return { ...actual, rotationFaultKind: spies.rotationFaultKind };
});

vi.mock('@/components/domain/encounter/doors/doorValidator', async (importActual) => {
  const actual = await importActual<typeof import('@/components/domain/encounter/doors/doorValidator')>();
  return { ...actual, validateDoorStructure: spies.validateDoorStructure };
});

import { buildSceneModel } from '../buildSceneModel';
import { drawableOf } from '../../surfaceChoice';
import { sceneFault, sceneFaultDetails } from '../sceneFault';
import type { SceneDeckInput, SceneInput } from '../sceneInput';

function deck(id: string, level: number): SceneDeckInput {
  return { id, level, rotation: undefined, rooms: [], doors: [] };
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

const boom = () => {
  throw new Error('validator blew up');
};

let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  // The unmocked modules: a plain import would resolve to the mock itself and recurse.
  const realRotation = await vi.importActual<typeof import('../deckRotation')>('../deckRotation');
  const realDoors = await vi.importActual<typeof import('@/components/domain/encounter/doors/doorValidator')>(
    '@/components/domain/encounter/doors/doorValidator',
  );
  spies.rotationFaultKind.mockImplementation(realRotation.rotationFaultKind);
  spies.validateDoorStructure.mockImplementation(realDoors.validateDoorStructure);
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  spies.rotationFaultKind.mockReset();
  spies.validateDoorStructure.mockReset();
});

describe('sceneFault fails closed (WR-03)', () => {
  it('reads a clean input as no fault with the real validators, and logs nothing', () => {
    expect(sceneFault(input())).toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('reports a rotation fault, logged once, when the rotation validator throws', () => {
    spies.rotationFaultKind.mockImplementation(boom);
    expect(sceneFault(input())).toEqual({ rotation: true, door: false });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).toMatch(/^ship3d:.*rotation/);
  });

  it('reports a door fault, logged once, when the door validator throws', () => {
    spies.validateDoorStructure.mockImplementation(boom);
    expect(sceneFault(input())).toEqual({ rotation: false, door: true });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).toMatch(/^ship3d:.*door/);
  });

  it('reports both when both validators throw', () => {
    spies.rotationFaultKind.mockImplementation(boom);
    spies.validateDoorStructure.mockImplementation(boom);
    expect(sceneFault(input())).toEqual({ rotation: true, door: true });
  });

  it('still reports a stamped flag without calling the validator for that check', () => {
    expect(sceneFault(input({ faultFlags: { rotation: true, door: false } }))).toEqual({ rotation: true, door: false });
    expect(spies.rotationFaultKind).not.toHaveBeenCalled();
    spies.validateDoorStructure.mockClear();
    expect(sceneFault(input({ faultFlags: { rotation: false, door: true } }))).toEqual({ rotation: false, door: true });
    expect(spies.validateDoorStructure).not.toHaveBeenCalled();
  });
});

describe('sceneFaultDetails stays fail-soft', () => {
  it('never throws when a validator throws, and is [] for an input with no flags', () => {
    spies.rotationFaultKind.mockImplementation(boom);
    spies.validateDoorStructure.mockImplementation(boom);
    expect(() => sceneFaultDetails(input())).not.toThrow();
    expect(sceneFaultDetails(input())).toEqual([]);
  });
});

describe('buildSceneModel with a throwing validator', () => {
  it('returns the fault marker and no nodes, so Ship3DView shows the fault screen', () => {
    spies.rotationFaultKind.mockImplementation(boom);
    for (const viewer of [{ kind: 'player' }, { kind: 'gm' }] as const) {
      const model = buildSceneModel(input(), viewer);
      expect(model.fault).toEqual({ rotation: true, door: false });
      expect(model.nodes).toHaveLength(0);
    }
  });
});

describe('the quiet build (review IN-01)', () => {
  it.each([{ kind: 'player' }, { kind: 'gm' }] as const)(
    'a throwing rotation validator still gives the fault marker and no nodes, and logs nothing (%o)',
    (viewer) => {
      spies.rotationFaultKind.mockImplementation(boom);
      const model = buildSceneModel(input(), viewer, { quiet: true });
      expect(model.fault).toEqual({ rotation: true, door: false });
      expect(model.nodes).toHaveLength(0);
      expect(errorSpy).not.toHaveBeenCalled();
    },
  );

  it('the default path still logs exactly one error', () => {
    spies.rotationFaultKind.mockImplementation(boom);
    buildSceneModel(input(), { kind: 'player' });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).toMatch(/^ship3d:.*rotation/);
  });

  it.each([
    ['rotation throws', true, false, false],
    ['rotation throws', true, false, true],
    ['door throws', false, true, false],
    ['door throws', false, true, true],
    ['both throw', true, true, false],
    ['both throw', true, true, true],
  ])('drawableOf is true and logs no error when %s (isGM %s)', (_name, rotation, door, isGM) => {
    if (rotation) spies.rotationFaultKind.mockImplementation(boom);
    if (door) spies.validateDoorStructure.mockImplementation(boom);
    expect(drawableOf(input(), isGM)).toBe(true);
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
