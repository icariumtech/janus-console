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
    }: {
      children?: ReactNode;
      resetKey: string;
      label?: string;
      isGM?: boolean;
      gmHint?: string;
    }) => (
      <div data-testid="holo-canvas" data-reset={resetKey} data-label={label} data-is-gm={String(!!isGM)} data-gm-hint={gmHint}>
        {children}
      </div>
    ),
  };
});
// Phase 39 plan 12: the encounter branch renders one EncounterHologram (its own suite covers the composition).
vi.mock('../EncounterHologram', () => ({
  EncounterHologram: (props: {
    model: { key: string; nodes: unknown[] };
    rooms: { id: string }[];
    deckId: string;
    orientation: { projection: string; rotationOffset: number };
    overlay: { deckId: string } | null;
    ventsVisible: boolean;
    label?: string;
    isGM: boolean;
    currentDeckId?: string;
    mapIdentity?: string;
    tokens?: { tokens: Record<string, unknown> };
    shafts?: { input: { activeDeckId: string }; onDeckJump?: (deckId: string) => void };
    editor?: object;
  }) => (
    <div
      data-testid="encounter-hologram"
      data-tokens={props.tokens ? Object.keys(props.tokens.tokens).join(',') : ''}
      data-shafts={props.shafts ? props.shafts.input.activeDeckId : ''}
      data-jump={String(props.shafts?.onDeckJump !== undefined)}
      data-editor={props.editor ? 'yes' : ''}
      data-key={props.model.key}
      data-nodes={String(props.model.nodes.length)}
      data-rooms={props.rooms.map((r) => r.id).join(',')}
      data-deck={props.deckId}
      data-projection={props.orientation.projection}
      data-offset={String(props.orientation.rotationOffset)}
      data-overlay={props.overlay ? props.overlay.deckId : ''}
      data-vents={String(props.ventsVisible)}
      data-label={props.label}
      data-is-gm={String(props.isGM)}
      data-current-deck={props.currentDeckId}
      data-map={props.mapIdentity}
      data-callbacks={['onDoorStatusChange', 'onVentsToggle', 'onProjectionChange', 'onRotate', 'onRoomToggle']
        .filter((name) => (props as unknown as Record<string, unknown>)[name] !== undefined)
        .join(',')}
    />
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

describe('Ship3DView: the encounter surface (Phase 39 plans 01 and 12)', () => {
  const surface = (extra: Partial<NonNullable<Ship3DViewProps['encounter']>> = {}): NonNullable<Ship3DViewProps['encounter']> => ({
    viewOrientation: { projection: 'top-down', rotationOffset: 0 },
    activeDeckId: 'main',
    ...extra,
  });
  const hologram = (c: HTMLElement) => byId(c, 'encounter-hologram');

  it('draws the generated ship, not the encounter hologram, when `encounter` is absent', async () => {
    const view = await mount({ input: playerInput() });
    expect(hologram(view)).toBeNull();
    expect(byId(view, 'generated-ship')?.getAttribute('data-fit')).toBe('true');
    expect(byId(view, 'generated-ship')?.getAttribute('data-yaw')).toBe('0');
  });

  it('renders the encounter hologram instead of the generated ship when `encounter` is set (Test 1)', async () => {
    const view = await mount({ input: playerInput(), encounter: surface() });
    expect(hologram(view)).not.toBeNull();
    expect(byId(view, 'generated-ship')).toBeNull();
    expect(byId(view, 'holo-canvas')).toBeNull();
  });

  it('takes the wire projection and rotation offset from the orientation, with the active deck id (D-01, D-R2)', async () => {
    const view = await mount({
      input: playerInput(),
      encounter: surface({ viewOrientation: { projection: 'iso', rotationOffset: 90 } }),
    });
    expect(hologram(view)?.getAttribute('data-projection')).toBe('iso');
    expect(hologram(view)?.getAttribute('data-offset')).toBe('90');
    expect(hologram(view)?.getAttribute('data-deck')).toBe('main');
  });

  it('draws the active deck only, building the model and the rooms from the narrowed input (D-R3)', async () => {
    const input = twoDeckInput();
    const view = await mount({ input, encounter: surface({ activeDeckId: 'upper' }) });
    const narrowed = narrowToActiveDeck(input, 'upper');
    expect(narrowed.decks.map((d) => d.id)).toEqual(['upper']);
    expect(hologram(view)?.getAttribute('data-key')).toBe(buildSceneModel(narrowed, { kind: 'player' }).key);
    expect(hologram(view)?.getAttribute('data-key')).not.toBe(buildSceneModel(input, { kind: 'player' }).key);
    expect(hologram(view)?.getAttribute('data-deck')).toBe('upper');
    expect(hologram(view)?.getAttribute('data-rooms')).toBe(narrowed.decks[0].rooms.map((r) => r.id).join(','));
  });

  it('forwards the overlay input, the vents flag, the map identity and the caption', async () => {
    const view = await mount({
      input: playerInput(),
      label: 'Base Alpha',
      currentDeckId: 'main',
      encounter: surface({
        overlay: { deckId: 'main', rooms: [], details: [], vents: [], poi: [] },
        ventsVisible: true,
        mapIdentity: 'base_alpha',
      }),
    });
    const el = hologram(view);
    expect(el?.getAttribute('data-overlay')).toBe('main');
    expect(el?.getAttribute('data-vents')).toBe('true');
    expect(el?.getAttribute('data-map')).toBe('base_alpha');
    expect(el?.getAttribute('data-label')).toBe('Base Alpha');
    expect(el?.getAttribute('data-current-deck')).toBe('main');
    expect(el?.getAttribute('data-is-gm')).toBe('false');
  });

  it('passes no GM callback unless the surface carries one', async () => {
    const player = await mount({ input: playerInput(), encounter: surface() });
    expect(hologram(player)?.getAttribute('data-callbacks')).toBe('');
    const noop = () => {};
    const gm = await mount({
      input: playerInput(),
      isGM: true,
      encounter: surface({ onDoorStatusChange: noop, onVentsToggle: noop, onProjectionChange: noop, onRotate: noop, onRoomToggle: noop }),
    });
    expect(hologram(gm)?.getAttribute('data-callbacks')).toBe('onDoorStatusChange,onVentsToggle,onProjectionChange,onRotate,onRoomToggle');
  });

  it('forwards onRoomToggle to the hologram only when the surface carries it (plan 17, U-02)', async () => {
    const noop = () => {};
    const withIt = await mount({ input: playerInput(), isGM: true, encounter: surface({ onRoomToggle: noop }) });
    expect(hologram(withIt)?.getAttribute('data-callbacks')).toBe('onRoomToggle');
    const without = await mount({ input: playerInput(), isGM: true, encounter: surface({ onDoorStatusChange: noop }) });
    expect(hologram(without)?.getAttribute('data-callbacks')).toBe('onDoorStatusChange');
    const player = await mount({ input: playerInput(), encounter: surface() });
    expect(hologram(player)?.getAttribute('data-callbacks')).toBe('');
  });

  it('forwards the surface tokens to the hologram (Phase 40 plan 06)', async () => {
    const token = { type: 'npc', x: 1, y: 1, name: 'Ash', status: [], image_url: '', room_id: '' } as const;
    const withTokens = await mount({ input: playerInput(), encounter: surface({ tokens: { tokens: { a: { ...token, status: [] } } } }) });
    expect(hologram(withTokens)?.getAttribute('data-tokens')).toBe('a');
    const without = await mount({ input: playerInput(), encounter: surface() });
    expect(hologram(without)?.getAttribute('data-tokens')).toBe('');
  });

  it('forwards the surface shafts, and the jump callback only when the surface carries it (Phase 40 plan 11)', async () => {
    const source = { activeDeckId: DECK_ID, decks: [], continuations: [] };
    const withJump = await mount({ input: playerInput(), isGM: true, encounter: surface({ shafts: { input: source, onDeckJump: () => {} } }) });
    expect(hologram(withJump)?.getAttribute('data-shafts')).toBe(DECK_ID);
    expect(hologram(withJump)?.getAttribute('data-jump')).toBe('true');
    const noJump = await mount({ input: playerInput(), encounter: surface({ shafts: { input: source } }) });
    expect(hologram(noJump)?.getAttribute('data-shafts')).toBe(DECK_ID);
    expect(hologram(noJump)?.getAttribute('data-jump')).toBe('false');
    const without = await mount({ input: playerInput(), encounter: surface() });
    expect(hologram(without)?.getAttribute('data-shafts')).toBe('');
  });

  it('keeps the fault gate first: a faulty deckplan shows the fault screen and no hologram (T-38-21)', async () => {
    const view = await mount({
      input: playerInput((d) => {
        d.map.current_deck.rotation_structure_fault = true;
      }),
      encounter: surface({ viewOrientation: { projection: 'iso', rotationOffset: 0 } }),
    });
    expect(byId(view, 'deckplan-fault')).not.toBeNull();
    expect(hologram(view)).toBeNull();
    expectNothingMounted(view);
  });

  it('forwards the editor option to the hologram, and only when the surface carries it (Phase 42 plan 03)', async () => {
    const editor = { caption: 'test' };
    const withIt = await mount({ input: playerInput(), isGM: true, encounter: surface({ editor }) });
    expect(hologram(withIt)?.getAttribute('data-editor')).toBe('yes');
    const without = await mount({ input: playerInput(), isGM: true, encounter: surface() });
    expect(hologram(without)?.getAttribute('data-editor')).toBe('');
  });

  it.each(['rotation_structure_fault', 'door_structure_fault'])(
    'a faulty deckplan (%s) with an editor option shows DECKPLAN DATA CORRUPT and never mounts the hologram (D-10, T-42-11)',
    async (flag) => {
      const view = await mount({
        input: playerInput((d) => {
          d.map.current_deck[flag] = true;
        }),
        isGM: true,
        encounter: surface({ editor: { caption: 'test' } }),
      });
      expect(byId(view, 'deckplan-fault')).not.toBeNull();
      expect(view.textContent).toContain('DECKPLAN DATA CORRUPT');
      expect(hologram(view)).toBeNull();
      expectNothingMounted(view);
    },
  );

  it('judges the fault gate on every deck before narrowing: a flag stamped on the neighbour deck still wins', async () => {
    const input = twoDeckInput();
    input.faultFlags = { rotation: true, door: false };
    const view = await mount({ input, encounter: surface({ activeDeckId: 'upper' }) });
    expect(byId(view, 'deckplan-fault')).not.toBeNull();
    expect(hologram(view)).toBeNull();
  });

  it('keeps the glb hologram for a glb map even with `encounter` (the glb path is unchanged)', async () => {
    const view = await mount({
      modelUrl: '/models/base_alpha.glb',
      input: playerInput(),
      encounter: surface({ viewOrientation: { projection: 'iso', rotationOffset: 0 } }),
    });
    expect(byId(view, 'glb-hologram')).not.toBeNull();
    expect(hologram(view)).toBeNull();
  });

  describe('a player with nothing revealed on the active deck (Test 2, VIEW-03 empty state)', () => {
    const hiddenOf = (input: SceneInput, deckId: string) =>
      Object.fromEntries((input.decks.find((d) => d.id === deckId)?.rooms ?? []).map((r) => [r.id, false]));

    it('renders the encounter hologram with no nodes, while the Phase 38 branch still renders nothing', async () => {
      const input = playerInput();
      const roomVisibility = hiddenOf(input, 'main');
      const encounter = await mount({ input, roomVisibility, encounter: surface() });
      expect(hologram(encounter)).not.toBeNull();
      expect(hologram(encounter)?.getAttribute('data-nodes')).toBe('0');
      const phase38 = await mount({ input, roomVisibility });
      expectNothingMounted(phase38);
      expect(byId(phase38, 'encounter-hologram')).toBeNull();
    });

    it('does not go blank when the active deck has nothing revealed but another deck does (39-01 known issue)', async () => {
      const input = twoDeckInput();
      const roomVisibility = hiddenOf(input, 'main');
      const view = await mount({ input, roomVisibility, encounter: surface({ activeDeckId: 'main' }) });
      expect(hologram(view)).not.toBeNull();
      expect(hologram(view)?.getAttribute('data-nodes')).toBe('0');
      expect(hologram(view)?.getAttribute('data-deck')).toBe('main');
    });

    it('renders nothing for a map with no deck at all, even on the encounter surface', async () => {
      const view = await mount({
        input: playerInput((d) => {
          d.map.current_deck.rooms = [];
          d.map.current_deck.doors = [];
        }),
        encounter: surface(),
      });
      expect(hologram(view)).toBeNull();
      expectNothingMounted(view);
    });

    it('renders nothing with no usable centre, even on the encounter surface (the safety net stays)', async () => {
      const view = await mount({
        input: playerInput((d) => {
          d.model_settings.grid_center = null;
        }),
        encounter: surface(),
      });
      expect(hologram(view)).toBeNull();
      expectNothingMounted(view);
    });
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

describe('Ship3DView: the player follows the wire deck (plan 12, D-09, D-10, VIEW-07)', () => {
  const surface = (activeDeckId: string): NonNullable<Ship3DViewProps['encounter']> => ({
    viewOrientation: { projection: 'top-down', rotationOffset: 0 },
    activeDeckId,
  });
  const hologram = (c: HTMLElement) => byId(c, 'encounter-hologram');

  async function mountLive(input: SceneInput, deckId: string) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    const render = (id: string) => act(async () => root.render(<Ship3DView isGM={false} input={input} encounter={surface(id)} />));
    await render(deckId);
    return { container, render };
  }

  it('hands the hologram deck B and the model of deck B when the wire moves from A to B, and back', async () => {
    const input = twoDeckInput();
    const { container, render } = await mountLive(input, 'main');
    const keyOf = (id: string) => buildSceneModel(narrowToActiveDeck(input, id), { kind: 'player' }, { quiet: true }).key;
    expect(hologram(container)?.getAttribute('data-deck')).toBe('main');
    expect(hologram(container)?.getAttribute('data-key')).toBe(keyOf('main'));
    expect(hologram(container)?.getAttribute('data-rooms')).toBe(input.decks[0].rooms.map((r) => r.id).join(','));

    await render('upper');
    expect(hologram(container)?.getAttribute('data-deck')).toBe('upper');
    expect(hologram(container)?.getAttribute('data-key')).toBe(keyOf('upper'));
    expect(hologram(container)?.getAttribute('data-key')).not.toBe(keyOf('main'));
    // Only the new deck's rooms reach the hologram: none of the old deck's.
    const rooms = hologram(container)?.getAttribute('data-rooms')?.split(',') ?? [];
    expect(rooms).toEqual(input.decks[1].rooms.map((r) => r.id));
    for (const old of input.decks[0].rooms) expect(rooms).not.toContain(old.id);

    await render('main');
    expect(hologram(container)?.getAttribute('data-deck')).toBe('main');
    expect(hologram(container)?.getAttribute('data-key')).toBe(keyOf('main'));
  });

  it('falls back to the first deck for an unknown wire deck id, never to a blank or a stacked scene', async () => {
    const input = twoDeckInput();
    const { container, render } = await mountLive(input, 'upper');
    expect(hologram(container)?.getAttribute('data-deck')).toBe('upper');
    await render('no_such_deck');
    expect(hologram(container)?.getAttribute('data-deck')).toBe('main');
    expect(container.querySelectorAll('[data-testid="encounter-hologram"]')).toHaveLength(1);
    expect(hologram(container)?.getAttribute('data-rooms')).toBe(input.decks[0].rooms.map((r) => r.id).join(','));
  });
});
