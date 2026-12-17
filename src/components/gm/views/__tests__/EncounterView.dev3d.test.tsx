import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterView } from '../EncounterView';
import type { ActiveView } from '@/types/gmConsole';

// Phase 38 plan 12 (D-07, D-08, D-14, D-15): the GM tactical map follows the developer switch alone. The 3D HOLO
// and 2D MAP toggle is gone; with the switch on the map is drawn by Ship3DView from the all-decks listing, and only
// while the shown bundle belongs to the active location. WebGL does not exist in jsdom, so Ship3DView and MapPreview
// are stubs that echo what the tests assert.

const h = vi.hoisted(() => {
  const stub = () => vi.fn(async () => ({}));
  return {
    decks: { current: null as unknown as (slug: string) => Promise<unknown> },
    map: { current: null as unknown as (slug: string) => Promise<unknown> },
    fns: {
      togglePortrait: stub(),
      showAllRooms: stub(),
      hideAllRooms: stub(),
      setDoorStatus: vi.fn(async () => ({ all_door_status: {} })),
      setVentsVisible: stub(),
      rotateView: stub(),
      toggleRoom: vi.fn(async () => ({ room_visibility: {} as Record<string, boolean> })),
      setProjection: stub(),
      switchLevel: stub(),
      placeToken: vi.fn(async () => ({ tokens: {} })),
    } as Record<string, ReturnType<typeof vi.fn>>,
    builds: { count: 0 },
    // Every `encounter` prop the Ship3DView stub received, newest last; null for a render without one.
    encounters: [] as unknown[],
    // The props the TokenPalettePanel stub received, newest last; the stub renders a marker while mounted.
    palettes: [] as { armedTemplate?: unknown; onArmTemplate?: (t: unknown) => void }[],
  };
});

vi.mock('@/components/domain/ship3d/scene/buildSceneModel', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/domain/ship3d/scene/buildSceneModel')>();
  return {
    ...real,
    buildSceneModel: (...args: Parameters<typeof real.buildSceneModel>) => {
      h.builds.count += 1;
      return real.buildSceneModel(...args);
    },
  };
});

vi.mock('@/services/encounterApi', () => ({
  encounterApi: {
    ...h.fns,
    getMapData: (slug: string) => h.map.current(slug),
    getAllDecks: (slug: string) => h.decks.current(slug),
  },
}));

vi.mock('@/components/gm/MapPreview', () => ({
  MapPreview: () => <div data-testid="map-2d" />,
}));

interface StubOverlay {
  deckId: string;
  rooms: unknown[];
  details: unknown[];
  vents: unknown[];
  poi: unknown[];
}
interface StubEncounter {
  viewOrientation: { projection: string; rotationOffset: number };
  activeDeckId?: string;
  overlay?: StubOverlay | null;
  ventsVisible?: boolean;
  mapIdentity?: string;
  onDoorStatusChange?: (doorId: string, status: string) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: string) => void;
  onRotate?: (delta: number) => void;
  onRoomToggle?: (roomId: string, visible: boolean) => void;
  tokens?: StubTokenSurface;
  shafts?: { input: { activeDeckId: string; decks: { id: string; level?: number }[]; shaftSizes?: unknown }; onDeckJump?: (deckId: string) => void };
}
interface StubTokenSurface {
  tokens: unknown;
  onMove?: unknown;
  onPlace?: (type: string, name: string, x: number, y: number, imageUrl: string, roomId: string) => void;
  onRemove?: unknown;
  onStatusToggle?: unknown;
  armed?: unknown;
  onDisarm?: () => void;
}

vi.mock('@/components/domain/ship3d/Ship3DView', () => ({
  Ship3DView: (props: {
    input: { decks: { id: string; doors: unknown[] }[]; hullDecks: unknown[]; settings: { gridCenter: unknown } } | null;
    modelUrl?: string;
    label?: string;
    isGM: boolean;
    currentDeckId?: string;
    roomVisibility?: unknown;
    doorStatus?: unknown;
    encounter?: StubEncounter;
  }) => {
    h.encounters.push(props.encounter ?? null);
    const enc = props.encounter;
    return (
      <div
        data-testid="ship3d"
        data-url={props.modelUrl}
        data-label={props.label}
        data-is-gm={String(props.isGM)}
        data-deck={props.currentDeckId}
        data-input-decks={props.input?.decks.map((d) => d.id).join(',')}
        data-door-counts={props.input?.decks.map((d) => d.doors.length).join(',')}
        data-centre={JSON.stringify(props.input?.settings.gridCenter)}
        data-vis={JSON.stringify(props.roomVisibility ?? null)}
        data-enc-deck={enc?.activeDeckId}
        data-enc-projection={enc?.viewOrientation.projection}
        data-enc-rotation={enc ? String(enc.viewOrientation.rotationOffset) : undefined}
        data-enc-vents-visible={enc ? String(enc.ventsVisible) : undefined}
        data-enc-map-identity={enc?.mapIdentity}
        data-enc-overlay-deck={enc?.overlay?.deckId}
        data-enc-overlay-vents={enc?.overlay ? String(enc.overlay.vents.length) : undefined}
        data-enc-overlay-details={enc?.overlay ? String(enc.overlay.details.length) : undefined}
        data-enc-overlay-poi={enc?.overlay ? String(enc.overlay.poi.length) : undefined}
        data-enc-callbacks={enc ? ['onDoorStatusChange', 'onVentsToggle', 'onProjectionChange', 'onRotate', 'onRoomToggle'].filter((k) => typeof enc[k as keyof StubEncounter] === 'function').join(',') : undefined}
      />
    );
  },
}));

// The floating Player View card mounts the player display, which draws its own 3D view; these tests are about the
// tactical map, and the card has its own test file.
vi.mock('@/components/gm/PlayerViewCard', () => ({ PlayerViewCard: () => null }));

vi.mock('@/components/gm/panels/TokenPalettePanel', () => ({
  TokenPalettePanel: (props: { armedTemplate?: unknown; onArmTemplate?: (t: unknown) => void }) => {
    h.palettes.push(props);
    return <div data-testid="palette" />;
  },
}));

const NAME = 'Cronus';

function deck(id: string, level: number, withRooms = true) {
  return {
    id,
    name: id,
    level,
    rooms: withRooms ? [{ id: `${id}-r1`, name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] : [],
    doors: [{ id: `${id}-d1`, room: `${id}-r1`, x: 0, y: 1, angle: 0 }],
  };
}

function listing(
  slug: string,
  decks = [deck(`${slug}-d1`, 1), deck(`${slug}-d2`, 2)],
  modelSettings: Record<string, unknown> | null = { grid_center: [1, 1], accents: { [`${slug}-d1-r1`]: 'MEDICAL' } },
) {
  return {
    is_multi_deck: decks.length > 1,
    manifest: {
      name: slug,
      total_decks: decks.length,
      decks: decks.map((d) => ({ id: d.id, name: d.name, level: d.level })),
    },
    decks,
    room_visibility: { [`${slug}-d1-r1`]: true },
    ...(modelSettings ? { model_settings: modelSettings } : {}),
  };
}

function mapFor(slug: string) {
  return { deck_id: `${slug}-d1`, name: `${slug} d1`, rooms: [{ id: `${slug}-d1-r1`, name: 'Room', rects: [] }] };
}

// The active deck's own map carries what the all-decks listing never does: vents, details and general POIs.
function richMapFor(slug: string, deckId = `${slug}-d1`) {
  return {
    deck_id: deckId,
    name: `${slug} ${deckId}`,
    rooms: [{ id: `${deckId}-r1`, name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
    vents: [
      { id: 'v1', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
      { id: 'v2', points: [{ x: 1, y: 0 }, { x: 2, y: 1 }] },
    ],
    details: [{ type: 'line', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }],
    poi: [{ id: 'p1', type: 'objective', room: `${deckId}-r1`, position: { x: 1, y: 1 }, name: 'Console', icon: 'console' }],
  };
}

function activeView(slug: string, overrides: Partial<ActiveView> = {}): ActiveView {
  return {
    location_slug: slug,
    view_type: 'ENCOUNTER',
    view_slug: '',
    overlay_location_slug: '',
    overlay_terminal_slug: '',
    overlay_doc_slug: '',
    janus_mode: 'DISPLAY',
    janus_dialog_open: false,
    location_type: 'ship',
    location_name: NAME,
    location_data: { name: NAME },
    encounter_level: 1,
    encounter_deck_id: `${slug}-d1`,
    encounter_room_visibility: {},
    encounter_door_status: {},
    encounter_tokens: {},
    encounter_vents_visible: false,
    encounter_active_portraits: [],
    encounter_npc_data: {},
    updated_at: '',
    ...overrides,
  } as ActiveView;
}

const noop = () => {};
const EXPANDED = new Set<string>();
let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
});

beforeEach(() => {
  h.builds.count = 0;
  h.encounters.length = 0;
  h.palettes.length = 0;
  for (const fn of Object.values(h.fns)) fn.mockClear();
  h.decks.current = async (slug) => listing(slug);
  h.map.current = async (slug) => mapFor(slug);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(view: ActiveView | null) {
  await act(async () => {
    root.render(
      <EncounterView
        activeView={view}
        locations={[]}
        expandedNodes={EXPANDED}
        onToggleNode={noop}
        onSelectLocation={noop}
        onShowTerminal={noop}
        janusChannel=""
        janusDialogOpen={false}
        onDialogToggle={noop}
      />,
    );
  });
}

const surface = () => container.querySelectorAll('[data-testid="ship3d"]');
const flat = () => container.querySelector('[data-testid="map-2d"]');
const buttonTexts = () => Array.from(container.querySelectorAll('button')).map((b) => b.textContent?.trim());
const LABEL = `${NAME} · 3D PREVIEW (DEV)`;

describe('GM EncounterView with the developer switch', () => {
  it('shows the 2D map with the switch off, glb maps included, and no 3D control', async () => {
    await render(
      activeView('cronus', {
        dev_3d: false,
        encounter_hologram: true,
        location_data: { name: NAME, model_url: '/models/cronus.glb' },
      }),
    );
    expect(flat()).not.toBeNull();
    expect(surface()).toHaveLength(0);
    expect(buttonTexts()).not.toContain('3D HOLO');
    expect(buttonTexts()).not.toContain('2D MAP');
  });

  it('never offers a 3D or 2D toggle even with the switch on', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(buttonTexts()).not.toContain('3D HOLO');
    expect(buttonTexts()).not.toContain('2D MAP');
  });

  it('draws the generated ship for a map with no glb: every deck with its doors, GM viewer, dev caption', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(surface()).toHaveLength(1);
    expect(flat()).toBeNull();
    const found = surface()[0];
    expect(found.getAttribute('data-is-gm')).toBe('true');
    expect(found.getAttribute('data-label')).toBe(LABEL);
    expect(found.hasAttribute('data-url')).toBe(false);
    expect(found.getAttribute('data-input-decks')).toBe('cronus-d1,cronus-d2');
    expect(found.getAttribute('data-door-counts')).toBe('1,1');
    expect(found.getAttribute('data-centre')).toBe('[1,1]');
    expect(found.getAttribute('data-deck')).toBe('cronus-d1');
  });

  it('passes the glb url for a map with a model.glb', async () => {
    await render(activeView('cronus', { dev_3d: true, location_data: { name: NAME, model_url: '/models/cronus.glb' } }));
    expect(surface()).toHaveLength(1);
    expect(surface()[0].getAttribute('data-url')).toBe('/models/cronus.glb');
    expect(surface()[0].getAttribute('data-label')).toBe(LABEL);
  });

  it('keeps the 2D map for a map with zero decks and no glb', async () => {
    h.decks.current = async (slug) => listing(slug, [deck(`${slug}-d1`, 1, false)]);
    await render(activeView('cronus', { dev_3d: true }));
    expect(surface()).toHaveLength(0);
    expect(flat()).not.toBeNull();
  });

  it('keeps the 2D map for a deck with rooms but no usable centre (grid_center null, no glb)', async () => {
    h.decks.current = async (slug) => listing(slug, undefined, { grid_center: null, accents: {} });
    await render(activeView('cronus', { dev_3d: true }));
    expect(surface()).toHaveLength(0);
    expect(flat()).not.toBeNull();
  });

  it('keeps the 2D map for a deck with rooms and no usable centre when model_settings is absent', async () => {
    h.decks.current = async (slug) => listing(slug, undefined, null);
    await render(activeView('cronus', { dev_3d: true }));
    expect(surface()).toHaveLength(0);
    expect(flat()).not.toBeNull();
  });

  it('keeps the glb surface when there is no usable centre (a glb map needs no centre)', async () => {
    h.decks.current = async (slug) => listing(slug, undefined, { grid_center: null, accents: {} });
    await render(activeView('cronus', { dev_3d: true, location_data: { name: NAME, model_url: '/models/cronus.glb' } }));
    expect(surface()).toHaveLength(1);
    expect(surface()[0].getAttribute('data-url')).toBe('/models/cronus.glb');
  });

  it('keeps the 3D surface with every room hidden (the GM keeps hidden rooms, D-09)', async () => {
    await render(
      activeView('cronus', {
        dev_3d: true,
        encounter_room_visibility: { 'cronus-d1-r1': false, 'cronus-d2-r1': false },
      }),
    );
    expect(surface()).toHaveLength(1);
    expect(flat()).toBeNull();
  });

  it('never draws one location ship for another while the new bundle loads', async () => {
    await render(activeView('cronus', { dev_3d: true, location_data: { name: NAME, model_url: '/models/cronus.glb' } }));
    expect(surface()).toHaveLength(1);
    h.decks.current = () => new Promise(() => {});
    h.map.current = () => new Promise(() => {});
    await render(activeView('demeter', { dev_3d: true, location_data: { name: 'Demeter', model_url: '/models/demeter.glb' } }));
    expect(surface()).toHaveLength(0);
    expect(flat()).not.toBeNull();
  });
});

describe('GM EncounterView scene model guard (WR-05)', () => {
  // `polygon: [1, 2]` makes the room geometry throw. The sample doors trip the door fault gate first, which would
  // hide the throw, so the malformed listing carries none. The switch-on case puts the room on the first deck; the
  // switch-off case puts it on the second, non-active deck.
  const malformed = (slug: string, which: 1 | 2 = 1) => {
    const decks = [deck(`${slug}-d1`, 1), deck(`${slug}-d2`, 2)].map((d) => ({ ...d, doors: [] }));
    (decks[which - 1].rooms[0] as Record<string, unknown>).polygon = [1, 2];
    return listing(slug, decks);
  };

  it('never builds the scene model with the switch off, so a malformed non-active deck cannot reach it', async () => {
    h.decks.current = async (slug) => malformed(slug, 2);
    await render(activeView('cronus', { dev_3d: false }));
    expect(flat()).not.toBeNull();
    expect(surface()).toHaveLength(0);
    expect(h.builds.count).toBe(0);
  });

  it('keeps the 2D map with the switch on and a malformed deck', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      h.decks.current = async (slug) => malformed(slug);
      await render(activeView('cronus', { dev_3d: true }));
      expect(flat()).not.toBeNull();
      expect(surface()).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('does build the scene model with the switch on and a sane listing', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(h.builds.count).toBeGreaterThan(0);
    expect(surface()).toHaveLength(1);
  });
});

describe('GM EncounterView empty captions', () => {
  const caption = async (type: string, name = 'Somewhere') => {
    await render(
      activeView('place', { location_type: type, location_name: name, location_data: { name }, dev_3d: true }),
    );
    return container.querySelector('.gm-encounter-view__empty')?.textContent ?? '';
  };

  it('reads System view for a system', async () => {
    expect(await caption('system', 'Sol')).toBe('System view for Sol');
  });

  it.each(['planet', 'moon'])('reads Orbit view for a %s', async (type) => {
    expect(await caption(type, 'Europa')).toBe('Orbit view for Europa');
  });

  it('reads Map view for any other location type', async () => {
    expect(await caption('galaxy', 'Milky Way')).toBe('Map view for Milky Way');
  });
});


describe('GM EncounterView encounter surface (Phase 39 plan 13)', () => {
  const enc = (key: string) => surface()[0]?.getAttribute(key);
  const latest = () => h.encounters[h.encounters.length - 1] as StubEncounter;

  it('passes the active deck, the broadcast view, the vents flag, the overlay and all five GM callbacks', async () => {
    h.map.current = async (slug) => richMapFor(slug);
    await render(
      activeView('cronus', {
        dev_3d: true,
        encounter_projection: 'iso',
        encounter_rotation_offset: 90,
        encounter_vents_visible: true,
      } as Partial<ActiveView>),
    );
    expect(surface()).toHaveLength(1);
    expect(enc('data-enc-deck')).toBe('cronus-d1');
    expect(enc('data-enc-projection')).toBe('iso');
    expect(enc('data-enc-rotation')).toBe('90');
    expect(enc('data-enc-vents-visible')).toBe('true');
    expect(enc('data-enc-overlay-deck')).toBe('cronus-d1');
    expect(enc('data-enc-map-identity')).toBe('cronus');
    expect(enc('data-enc-callbacks')).toBe('onDoorStatusChange,onVentsToggle,onProjectionChange,onRotate,onRoomToggle');
  });

  it('builds the overlay from the active deck map: vents, details and POIs the listing does not carry', async () => {
    h.map.current = async (slug) => richMapFor(slug);
    await render(activeView('cronus', { dev_3d: true }));
    expect(enc('data-enc-overlay-vents')).toBe('2');
    expect(enc('data-enc-overlay-details')).toBe('1');
    expect(enc('data-enc-overlay-poi')).toBe('1');
  });

  it('mounts no surface while the shown bundle is the previous location, and forwards the callbacks once it is current', async () => {
    h.map.current = async (slug) => richMapFor(slug);
    await render(activeView('cronus', { dev_3d: true }));
    expect(enc('data-enc-callbacks')).toBe('onDoorStatusChange,onVentsToggle,onProjectionChange,onRotate,onRoomToggle');
    h.decks.current = () => new Promise(() => {});
    h.map.current = () => new Promise(() => {});
    h.encounters.length = 0;
    await render(activeView('demeter', { dev_3d: true }));
    // Stale: nothing is drawn, so no render of the surface can carry a callback aimed at the new location.
    expect(surface()).toHaveLength(0);
    expect(h.encounters.some((e) => e !== null && (e as StubEncounter).onDoorStatusChange)).toBe(false);
    // The room toggle is withheld by the same gate: no render of the stale surface carries it (T-34-28, T-39-42).
    expect(h.encounters.some((e) => e !== null && (e as StubEncounter).onRoomToggle)).toBe(false);
    h.decks.current = async (slug) => listing(slug);
    h.map.current = async (slug) => richMapFor(slug);
    await render(activeView('hermes', { dev_3d: true }));
    expect(enc('data-enc-callbacks')).toBe('onDoorStatusChange,onVentsToggle,onProjectionChange,onRotate,onRoomToggle');
  });

  it('forwards the GM callbacks to the existing encounter endpoints with the same arguments', async () => {
    h.map.current = async (slug) => richMapFor(slug);
    await render(activeView('cronus', { dev_3d: true }));
    const encounter = latest();
    await act(async () => {
      encounter.onDoorStatusChange?.('door-1', 'LOCKED');
      encounter.onVentsToggle?.(true);
      encounter.onRotate?.(90);
      encounter.onProjectionChange?.('iso');
    });
    expect(h.fns.setDoorStatus).toHaveBeenCalledWith('door-1', 'LOCKED');
    expect(h.fns.setVentsVisible).toHaveBeenCalledWith(true);
    expect(h.fns.rotateView).toHaveBeenCalledWith(90);
    expect(h.fns.setProjection).toHaveBeenCalledWith('iso');
  });

  it('sends a room toggle to the existing endpoint and hands the surface the returned visibility (plan 17, U-02)', async () => {
    h.fns.toggleRoom.mockResolvedValueOnce({ room_visibility: { 'cronus-d1-r1': false } });
    await render(activeView('cronus', { dev_3d: true }));
    expect(JSON.parse(surface()[0].getAttribute('data-vis') ?? 'null')).not.toEqual({ 'cronus-d1-r1': false });
    await act(async () => {
      latest().onRoomToggle?.('cronus-d1-r1', false);
    });
    expect(h.fns.toggleRoom).toHaveBeenCalledTimes(1);
    expect(h.fns.toggleRoom).toHaveBeenCalledWith('cronus-d1-r1', false);
    expect(JSON.parse(surface()[0].getAttribute('data-vis') ?? 'null')).toEqual({ 'cronus-d1-r1': false });
  });

  it('leaves the visibility unchanged and does not throw when the room toggle fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      h.fns.toggleRoom.mockRejectedValueOnce(new Error('boom'));
      await render(activeView('cronus', { dev_3d: true }));
      const before = surface()[0].getAttribute('data-vis');
      await act(async () => {
        latest().onRoomToggle?.('cronus-d1-r1', false);
      });
      expect(h.fns.toggleRoom).toHaveBeenCalledTimes(1);
      expect(surface()[0].getAttribute('data-vis')).toBe(before);
    } finally {
      spy.mockRestore();
    }
  });

  it('keeps the 2D map when the active deck has no rooms even though another deck does', async () => {
    h.decks.current = async (slug) => listing(slug, [deck(`${slug}-d1`, 1), deck(`${slug}-d2`, 2, false)]);
    h.map.current = async (slug) => richMapFor(slug, `${slug}-d2`);
    await render(activeView('cronus', { dev_3d: true, encounter_deck_id: 'cronus-d2' }));
    expect(surface()).toHaveLength(0);
    expect(flat()).not.toBeNull();
  });

  it('keeps the 3D surface for an active deck with rooms when every room is hidden', async () => {
    await render(
      activeView('cronus', { dev_3d: true, encounter_room_visibility: { 'cronus-d1-r1': false, 'cronus-d2-r1': false } }),
    );
    expect(surface()).toHaveLength(1);
    expect(enc('data-enc-callbacks')).toContain('onVentsToggle');
  });

  it('passes no overlay-bearing surface with the switch off, and still builds no scene model', async () => {
    await render(activeView('cronus', { dev_3d: false }));
    expect(surface()).toHaveLength(0);
    expect(h.encounters).toHaveLength(0);
    expect(h.builds.count).toBe(0);
  });
});


describe('GM EncounterView token surface (Phase 40 plan 09, D-04, T-34-28)', () => {
  const latest = () => h.encounters[h.encounters.length - 1] as StubEncounter;
  const surfaceTokens = () => latest().tokens;
  const palette = () => container.querySelector('[data-testid="palette"]');
  const openPalette = async () => {
    const button = container.querySelector<HTMLButtonElement>('button[aria-label="Token Palette"]');
    if (!button) throw new Error('no palette button');
    await act(async () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  };
  const lastPalette = () => h.palettes[h.palettes.length - 1];
  const TEMPLATE = { type: 'npc', name: 'Guard', imageUrl: '/g.png' };
  const placed = {
    tk: { type: 'player', x: 1, y: 1, name: 'Tk', status: [], image_url: '', room_id: 'cronus-d1-r1' },
  };

  it('Test 1: passes the shown bundle tokens and the gated token callbacks', async () => {
    await render(activeView('cronus', { dev_3d: true, encounter_tokens: placed as never }));
    const found = surfaceTokens();
    expect(found?.tokens).toEqual(placed);
    for (const key of ['onMove', 'onPlace', 'onRemove', 'onStatusToggle', 'onDisarm'] as const) {
      expect(typeof found?.[key], key).toBe('function');
    }
    expect(found?.armed).toBeNull();
  });

  it('Test 1: a frozen bundle of the previous location never carries a token callback', async () => {
    await render(activeView('cronus', { dev_3d: true, encounter_tokens: placed as never }));
    h.decks.current = () => new Promise(() => {});
    h.map.current = () => new Promise(() => {});
    h.encounters.length = 0;
    await render(activeView('demeter', { dev_3d: true }));
    expect(surface()).toHaveLength(0);
    expect(
      h.encounters.some((e) => {
        const t = (e as StubEncounter | null)?.tokens;
        return !!t && (t.onMove || t.onPlace || t.onRemove || t.onStatusToggle);
      }),
    ).toBe(false);
  });

  it('Test 2: arming a palette token arms placement and closes the slide-out; onDisarm clears it', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    await openPalette();
    expect(palette()).not.toBeNull();
    expect(lastPalette().armedTemplate).toBeNull();
    await act(async () => {
      lastPalette().onArmTemplate?.(TEMPLATE);
    });
    expect(surfaceTokens()?.armed).toEqual(TEMPLATE);
    expect(palette()).toBeNull();
    await openPalette();
    expect(lastPalette().armedTemplate).toEqual(TEMPLATE);
    await act(async () => {
      surfaceTokens()?.onDisarm?.();
    });
    expect(surfaceTokens()?.armed).toBeNull();
  });

  it('Test 2: disarming from the palette keeps the slide-out open', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    await openPalette();
    await act(async () => {
      lastPalette().onArmTemplate?.(TEMPLATE);
    });
    await openPalette();
    await act(async () => {
      lastPalette().onArmTemplate?.(null);
    });
    expect(surfaceTokens()?.armed).toBeNull();
    expect(palette()).not.toBeNull();
  });

  it('Test 2: a successful placement disarms and a failed one keeps the token armed', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await render(activeView('cronus', { dev_3d: true }));
      await openPalette();
      await act(async () => {
        lastPalette().onArmTemplate?.(TEMPLATE);
      });
      h.fns.placeToken.mockRejectedValueOnce(new Error('no'));
      await act(async () => {
        surfaceTokens()?.onPlace?.('npc', 'Guard', 1, 1, '/g.png', 'cronus-d1-r1');
      });
      expect(surfaceTokens()?.armed).toEqual(TEMPLATE);
      await act(async () => {
        surfaceTokens()?.onPlace?.('npc', 'Guard', 1, 1, '/g.png', 'cronus-d1-r1');
      });
      expect(h.fns.placeToken).toHaveBeenCalledWith('npc', 'Guard', 1, 1, '/g.png', 'cronus-d1-r1');
      expect(surfaceTokens()?.armed).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('Test 2: a location change clears the armed token', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    await openPalette();
    await act(async () => {
      lastPalette().onArmTemplate?.(TEMPLATE);
    });
    expect(surfaceTokens()?.armed).toEqual(TEMPLATE);
    await render(activeView('hermes', { dev_3d: true }));
    expect(surfaceTokens()?.armed ?? null).toBeNull();
  });

  it('Test 3: the deck dropdown still switches level once through handleDeckSelect', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    const selector = container.querySelector('.ant-select');
    expect(selector).not.toBeNull();
    await act(async () => {
      selector!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    const option = Array.from(
      container.ownerDocument.querySelectorAll<HTMLElement>('.ant-select-item-option'),
    ).find((o) => o.textContent === 'cronus-d2');
    expect(option).toBeDefined();
    await act(async () => {
      option!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(h.fns.switchLevel).toHaveBeenCalledTimes(1);
    expect(h.fns.switchLevel).toHaveBeenCalledWith(2, 'cronus-d2');
  });
});

describe('GM EncounterView deck switch keeps the 3D view mounted', () => {
  it('does not unmount Ship3DView while the next deck map loads, so the camera is not reset', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    const before = container.querySelector('[data-testid="ship3d"]');
    expect(before).not.toBeNull();
    // The next deck's map never settles during this test: the displayed bundle stays the previous deck's.
    h.map.current = () => new Promise(() => {});
    await render(activeView('cronus', { dev_3d: true, encounter_level: 2, encounter_deck_id: 'cronus-d2' }));
    const during = container.querySelector('[data-testid="ship3d"]');
    expect(during).not.toBeNull();
    expect(during).toBe(before);
  });
});

describe('GM EncounterView shaft stubs (Phase 40 plan 11, D-11, D-18, T-40-37)', () => {
  const latest = () => h.encounters[h.encounters.length - 1] as StubEncounter;
  const stop = (deckId: string) => ({ id: `${deckId}-ladder`, shaft: 'S1', icon: 'ladder', position: { x: 1, y: 1 }, room: `${deckId}-r1`, name: 'Ladder', type: 'objective' });

  /** A two-deck listing whose decks both carry the ladder, plus the shaft sizes the bundle keeps. */
  function shaftListing(slug: string) {
    const decks = [
      { ...deck(`${slug}-d1`, 1), poi: [stop(`${slug}-d1`)] },
      { ...deck(`${slug}-d2`, 2), poi: [stop(`${slug}-d2`)] },
    ];
    return { ...listing(slug, decks), shaft_sizes: { S1: { w: 2, h: 2 } } };
  }

  it('Test 1: passes the GM adapter input and the deck-select call as the jump while the bundle is current', async () => {
    h.decks.current = async (slug) => shaftListing(slug);
    await render(activeView('cronus', { dev_3d: true }));
    const shafts = latest().shafts;
    expect(shafts).toBeDefined();
    expect(shafts?.input.activeDeckId).toBe('cronus-d1');
    expect(shafts?.input.decks.map((d) => d.id)).toEqual(['cronus-d1', 'cronus-d2']);
    expect(shafts?.input.shaftSizes).toEqual({ S1: { w: 2, h: 2 } });
    expect(typeof shafts?.onDeckJump).toBe('function');
  });

  it('Test 1: a frozen bundle of the previous location never carries a jump callback', async () => {
    h.decks.current = async (slug) => shaftListing(slug);
    await render(activeView('cronus', { dev_3d: true }));
    h.decks.current = () => new Promise(() => {});
    h.map.current = () => new Promise(() => {});
    h.encounters.length = 0;
    await render(activeView('demeter', { dev_3d: true }));
    expect(h.encounters.some((e) => typeof (e as StubEncounter | null)?.shafts?.onDeckJump === 'function')).toBe(false);
  });

  it('Test 2: the jump switches level once with the deck level and id, the same call as the dropdown', async () => {
    h.decks.current = async (slug) => shaftListing(slug);
    await render(activeView('cronus', { dev_3d: true }));
    await act(async () => {
      latest().shafts?.onDeckJump?.('cronus-d2');
    });
    expect(h.fns.switchLevel).toHaveBeenCalledTimes(1);
    expect(h.fns.switchLevel).toHaveBeenCalledWith(2, 'cronus-d2');
  });

  it('Test 2: a jump to the deck already shown, or to an unknown deck, switches nothing', async () => {
    h.decks.current = async (slug) => shaftListing(slug);
    await render(activeView('cronus', { dev_3d: true }));
    await act(async () => {
      latest().shafts?.onDeckJump?.('cronus-d1');
      latest().shafts?.onDeckJump?.('nope');
    });
    expect(h.fns.switchLevel).not.toHaveBeenCalled();
  });

  it('gives no shafts at all with the dev switch off', async () => {
    h.decks.current = async (slug) => shaftListing(slug);
    await render(activeView('cronus', { dev_3d: false }));
    expect(h.encounters.some((e) => (e as StubEncounter | null)?.shafts !== undefined)).toBe(false);
  });
});
