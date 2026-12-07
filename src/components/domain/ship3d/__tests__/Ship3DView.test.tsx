/**
 * Ship3DView: the 3D surface refuses a faulty deckplan on every path, routes glb versus generated, and mounts no
 * canvas for an empty map (Phase 38 plan 11, D-02, D-08, D-12, D-13, D-17, T-38-21). WebGL does not exist in
 * jsdom, so the canvas shell, the generated ship and the glb view are mocked; each mock echoes the props the
 * tests assert.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ANOTHER_DECK_FAULT_LINE } from '@/components/domain/encounter/deckplanFault';
import { ANOTHER_DECK_ROTATION_LINE } from '../scene/deckRotation';
import { narrowToActiveDeck } from '../scene/activeDeck';
import { buildSceneModel } from '../scene/buildSceneModel';
import { playerSceneInput, type SceneDeckInput, type SceneInput } from '../scene/sceneInput';
import { Ship3DView, type Ship3DViewProps } from '../Ship3DView';

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }: { children?: ReactNode }) => <div>{children}</div> }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Bounds: () => null, useProgress: () => ({ active: false, progress: 0 }) }));
vi.mock('../../hologram/HologramCanvas', async (importActual) => {
  const actual = await importActual<typeof import('../../hologram/HologramCanvas')>();
  return {
    ...actual,
    HologramCanvas: ({
      children,
      resetKey,
      label,
      isGM,
      gmHint,
      cameraRig,
    }: {
      children?: ReactNode;
      resetKey: string;
      label?: string;
      isGM?: boolean;
      gmHint?: string;
      cameraRig?: ReactNode;
    }) => (
      <div data-testid="holo-canvas" data-reset={resetKey} data-label={label} data-is-gm={String(!!isGM)} data-gm-hint={gmHint}>
        {children}
        {cameraRig}
      </div>
    ),
  };
});
vi.mock('../camera/CameraRig', () => ({
  CameraRig: ({ mode, sharedKey }: { mode: string; sharedKey: string }) => (
    <div data-testid="camera-rig" data-mode={mode} data-shared-key={sharedKey} />
  ),
}));
vi.mock('../GeneratedShip', () => ({
  GeneratedShip: ({
    model,
    isGM,
    currentDeckId,
    fit,
    yawDeg,
  }: {
    model: { key: string };
    isGM?: boolean;
    currentDeckId?: string;
    fit?: boolean;
    yawDeg?: number;
  }) => (
    <div
      data-testid="generated-ship"
      data-key={model.key}
      data-is-gm={String(!!isGM)}
      data-deck={currentDeckId}
      data-fit={String(fit ?? true)}
      data-yaw={String(yawDeg ?? 0)}
    />
  ),
}));
vi.mock('../../hologram/ShipHologramView', () => ({
  ShipHologramView: ({ url, isGM, label, currentDeckId }: { url: string; isGM?: boolean; label?: string; currentDeckId?: string }) => (
    <div data-testid="glb-hologram" data-url={url} data-is-gm={String(!!isGM)} data-label={label} data-deck={currentDeckId} />
  ),
}));

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const DECK_ID = 'main';

function fixture(edit: (data: Json) => void = () => {}): Json {
  const data = JSON.parse(readFileSync(resolve(process.cwd(), 'core/tests/fixtures/ship_scene_base_alpha.json'), 'utf8'));
  edit(data);
  return data;
}

/** A one-deck player input from the base_alpha fixture, with a stamped flag on `current_deck` (B2, D-17). */
function playerInput(edit: (data: Json) => void = () => {}): SceneInput {
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...fixture(edit) });
}

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  vi.restoreAllMocks();
});

async function mount(props: Partial<Ship3DViewProps> & { input: SceneInput | null }): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<Ship3DView isGM={false} {...props} />));
  return container;
}

const byId = (c: HTMLElement, id: string) => c.querySelector(`[data-testid="${id}"]`);
const listLines = (c: HTMLElement) => Array.from(c.querySelectorAll('[aria-label="Deckplan errors"] li')).map((li) => li.textContent);

function expectNothingMounted(c: HTMLElement) {
  expect(byId(c, 'holo-canvas')).toBeNull();
  expect(byId(c, 'generated-ship')).toBeNull();
  expect(byId(c, 'glb-hologram')).toBeNull();
}

describe('Ship3DView: a one-deck player payload with a stamped flag never reaches a canvas', () => {
  it.each(['rotation_structure_fault', 'door_structure_fault'])('shows DECKPLAN DATA CORRUPT and nothing else for %s', async (flag) => {
    const view = await mount({
      input: playerInput((d) => {
        d.map.current_deck[flag] = true;
      }),
    });
    expect(byId(view, 'deckplan-fault')).not.toBeNull();
    expect(view.textContent).toContain('DECKPLAN DATA CORRUPT');
    expectNothingMounted(view);
    expect(view.querySelector('[aria-label="Deckplan errors"]')).toBeNull();
    expect(view.textContent?.toLowerCase()).not.toContain(DECK_ID);
    expect(view.textContent).not.toContain(ANOTHER_DECK_ROTATION_LINE);
    expect(view.textContent).not.toContain(ANOTHER_DECK_FAULT_LINE);
  });
});

describe('Ship3DView: the GM sees the same lines as the 2D map', () => {
  it('shows exactly the neighbour-deck rotation line for the rotation flag alone', async () => {
    const view = await mount({
      isGM: true,
      input: playerInput((d) => {
        d.map.current_deck.rotation_structure_fault = true;
      }),
    });
    expect(listLines(view)).toEqual([ANOTHER_DECK_ROTATION_LINE]);
    expectNothingMounted(view);
  });

  it('shows exactly the neighbour-deck door line, the 2D constant, for the door flag alone', async () => {
    const view = await mount({
      isGM: true,
      input: playerInput((d) => {
        d.map.current_deck.door_structure_fault = true;
      }),
    });
    expect(listLines(view)).toEqual([ANOTHER_DECK_FAULT_LINE]);
  });

  it('shows the vector-file lines for a mixed rotation', async () => {
    const vectors = JSON.parse(
      readFileSync(resolve(process.cwd(), 'core/tests/fixtures/deck_rotation_vectors.json'), 'utf8'),
    ) as { cases: { name: string; decks: unknown[]; lines?: string[] }[] };
    const mixed = vectors.cases.find((c) => c.lines && c.decks.length >= 2 && c.decks.every((d) => typeof d === 'object' && d !== null));
    expect(mixed).toBeDefined();
    const decks = mixed!.decks.map((d, i) => ({ ...(d as object), level: i + 1, rooms: [], doors: [] }) as unknown as SceneDeckInput);
    const base = playerInput();
    const view = await mount({ isGM: true, input: { ...base, decks, levels: decks.map((d) => d.level), hullDecks: [] } });
    expect(listLines(view)).toEqual(mixed!.lines);
    expectNothingMounted(view);
  });

  it('shows the door validator messages first for a door with no id', async () => {
    const view = await mount({
      isGM: true,
      input: playerInput((d) => {
        delete d.map.current_deck.doors[0].id;
      }),
    });
    const lines = listLines(view);
    expect(lines[0]).toMatch(/has no usable 'id'/);
    expectNothingMounted(view);
  });
});

describe('Ship3DView: routing', () => {
  it('refuses a glb-backed map with a fault, mounting neither the glb view nor the generated ship (D-12)', async () => {
    const view = await mount({
      modelUrl: '/models/base_alpha.glb',
      input: playerInput((d) => {
        d.map.current_deck.rotation_structure_fault = true;
      }),
    });
    expect(byId(view, 'deckplan-fault')).not.toBeNull();
    expectNothingMounted(view);
  });

  it('renders nothing for a map with zero decks and no glb', async () => {
    const view = await mount({ input: { ...playerInput(), decks: [], hullDecks: [] } });
    expect(view.innerHTML).toBe('');
  });

  it('renders nothing for a null input with no glb', async () => {
    const view = await mount({ input: null });
    expect(view.innerHTML).toBe('');
  });

  it('keeps the glb view for a map with a model.glb and a clean input, forwarding its props (D-08)', async () => {
    const view = await mount({ modelUrl: '/models/base_alpha.glb', input: playerInput(), isGM: true, currentDeckId: 'main', label: 'Base Alpha' });
    const glb = byId(view, 'glb-hologram');
    expect(glb?.getAttribute('data-url')).toBe('/models/base_alpha.glb');
    expect(glb?.getAttribute('data-is-gm')).toBe('true');
    expect(glb?.getAttribute('data-deck')).toBe('main');
    expect(glb?.getAttribute('data-label')).toBe('Base Alpha');
    expect(byId(view, 'generated-ship')).toBeNull();
    expect(byId(view, 'holo-canvas')).toBeNull();
  });

  it('keeps the glb view for a glb map with no scene input at all', async () => {
    const view = await mount({ modelUrl: '/models/base_alpha.glb', input: null });
    expect(byId(view, 'glb-hologram')).not.toBeNull();
  });

  it('draws the generated ship in the shared canvas without a glb, keyed on the model key', async () => {
    const input = playerInput();
    const view = await mount({ input, label: 'Base Alpha', currentDeckId: 'main' });
    const canvas = byId(view, 'holo-canvas');
    expect(canvas?.getAttribute('data-reset')).toBe(buildSceneModel(input, { kind: 'player' }).key);
    expect(canvas?.getAttribute('data-label')).toBe('Base Alpha');
    expect(canvas?.getAttribute('data-is-gm')).toBe('false');
    expect(canvas?.getAttribute('data-gm-hint')).toBe('Reload this display. If it happens again, the browser console has the error.');
    expect(canvas?.querySelector('[data-testid="generated-ship"]')).not.toBeNull();
    expect(byId(view, 'glb-hologram')).toBeNull();
    expect(byId(view, 'deckplan-fault')).toBeNull();
  });

  it('builds the GM model for the GM and the player model for a player', async () => {
    const input = playerInput();
    const gm = await mount({ input, isGM: true });
    const player = await mount({ input, isGM: false });
    expect(byId(gm, 'generated-ship')?.getAttribute('data-key')).toBe(buildSceneModel(input, { kind: 'gm' }).key);
    expect(byId(player, 'generated-ship')?.getAttribute('data-key')).toBe(buildSceneModel(input, { kind: 'player' }).key);
    expect(byId(gm, 'generated-ship')?.getAttribute('data-is-gm')).toBe('true');
  });

  it('applies a live room visibility to the model: a player loses a hidden room', async () => {
    const input = playerInput();
    const hiddenId = input.decks[0].rooms[0].id;
    const view = await mount({ input, roomVisibility: { [hiddenId]: false } });
    const expected = buildSceneModel({ ...input, roomVisibility: { [hiddenId]: false } }, { kind: 'player' }).key;
    expect(byId(view, 'generated-ship')?.getAttribute('data-key')).toBe(expected);
  });
});

/** The one-deck input with a second deck cloned above it (rooms renamed), so narrowing has a deck to drop. */
function twoDeckInput(): SceneInput {
  const base = playerInput();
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

describe('Ship3DView: the encounter surface (Phase 39 plan 01)', () => {
  it('draws the generated ship without a camera rig and with the auto-fit when `encounter` is absent', async () => {
    const view = await mount({ input: playerInput() });
    expect(byId(view, 'camera-rig')).toBeNull();
    expect(byId(view, 'generated-ship')?.getAttribute('data-fit')).toBe('true');
    expect(byId(view, 'generated-ship')?.getAttribute('data-yaw')).toBe('0');
  });

  it('takes the orbit camera and the yaw from the wire orientation, with no auto-fit (D-01, D-R2)', async () => {
    const view = await mount({
      input: playerInput(),
      encounter: { viewOrientation: { projection: 'iso', rotationOffset: 90 }, activeDeckId: 'main' },
    });
    const rig = byId(view, 'camera-rig');
    expect(rig?.getAttribute('data-mode')).toBe('orbit');
    expect(rig?.getAttribute('data-shared-key')).toBe('orbit|90|main');
    expect(byId(view, 'generated-ship')?.getAttribute('data-fit')).toBe('false');
    expect(byId(view, 'generated-ship')?.getAttribute('data-yaw')).toBe('90');
  });

  it('takes the top-down camera for the top-down projection', async () => {
    const view = await mount({
      input: playerInput(),
      encounter: { viewOrientation: { projection: 'top-down', rotationOffset: 0 }, activeDeckId: 'main' },
    });
    expect(byId(view, 'camera-rig')?.getAttribute('data-mode')).toBe('top-down');
  });

  it('draws the active deck only, building the model from the narrowed input (D-R3)', async () => {
    const input = twoDeckInput();
    const view = await mount({
      input,
      encounter: { viewOrientation: { projection: 'top-down', rotationOffset: 0 }, activeDeckId: 'upper' },
    });
    const narrowed = narrowToActiveDeck(input, 'upper');
    expect(narrowed.decks.map((d) => d.id)).toEqual(['upper']);
    expect(byId(view, 'generated-ship')?.getAttribute('data-key')).toBe(buildSceneModel(narrowed, { kind: 'player' }).key);
    expect(byId(view, 'generated-ship')?.getAttribute('data-key')).not.toBe(buildSceneModel(input, { kind: 'player' }).key);
    expect(byId(view, 'camera-rig')?.getAttribute('data-shared-key')).toBe('top-down|0|upper');
  });

  it('keeps the fault gate first: a faulty deckplan shows the fault screen and no rig (T-38-21)', async () => {
    const view = await mount({
      input: playerInput((d) => {
        d.map.current_deck.rotation_structure_fault = true;
      }),
      encounter: { viewOrientation: { projection: 'iso', rotationOffset: 0 }, activeDeckId: 'main' },
    });
    expect(byId(view, 'deckplan-fault')).not.toBeNull();
    expect(byId(view, 'camera-rig')).toBeNull();
    expectNothingMounted(view);
  });

  it('keeps the glb hologram for a glb map even with `encounter` (the glb path is unchanged)', async () => {
    const view = await mount({
      modelUrl: '/models/base_alpha.glb',
      input: playerInput(),
      encounter: { viewOrientation: { projection: 'iso', rotationOffset: 0 }, activeDeckId: 'main' },
    });
    expect(byId(view, 'glb-hologram')).not.toBeNull();
    expect(byId(view, 'camera-rig')).toBeNull();
  });
});

describe('Ship3DView: no usable centre', () => {
  const noCentre = (d: Json) => {
    d.model_settings.grid_center = null;
  };

  it('shows DECKPLAN DATA CORRUPT for a stamped rotation fault with no usable centre and a glb url (the fault gate runs first)', async () => {
    const view = await mount({
      modelUrl: '/models/base_alpha.glb',
      input: playerInput((d) => {
        noCentre(d);
        d.map.current_deck.rotation_structure_fault = true;
      }),
    });
    expect(byId(view, 'deckplan-fault')).not.toBeNull();
    expect(view.textContent).toContain('DECKPLAN DATA CORRUPT');
    expectNothingMounted(view);
  });

  it('keeps the glb hologram with no usable centre and no fault (a glb map needs no centre)', async () => {
    const view = await mount({ modelUrl: '/models/base_alpha.glb', input: playerInput(noCentre) });
    expect(byId(view, 'glb-hologram')?.getAttribute('data-url')).toBe('/models/base_alpha.glb');
    expect(byId(view, 'deckplan-fault')).toBeNull();
  });

  it('mounts nothing with no usable centre, no fault and no glb (the documented safety net)', async () => {
    const view = await mount({ input: playerInput(noCentre) });
    expectNothingMounted(view);
    expect(byId(view, 'deckplan-fault')).toBeNull();
  });
});

describe('Ship3DView: its own build still logs (review IN-01)', () => {
  it('logs the door drop exactly once while showing the generated ship', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = await mount({
      input: playerInput((d) => {
        d.map.current_deck.doors.push({
          id: 'door_far',
          rooms: ['command_center'],
          position: { x: 400, y: 400, angle: 0 },
          type: 'standard',
          status: 'CLOSED',
        });
      }),
    });
    expect(byId(view, 'generated-ship')).not.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/dropped 1 door/);
  });
});
