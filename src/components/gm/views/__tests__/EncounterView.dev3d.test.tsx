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
    fns: { togglePortrait: stub(), showAllRooms: stub(), hideAllRooms: stub() } as Record<
      string,
      ReturnType<typeof vi.fn>
    >,
    builds: { count: 0 },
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

vi.mock('@/components/domain/ship3d/Ship3DView', () => ({
  Ship3DView: (props: {
    input: { decks: { id: string; doors: unknown[] }[]; hullDecks: unknown[]; settings: { gridCenter: unknown } } | null;
    modelUrl?: string;
    label?: string;
    isGM: boolean;
    currentDeckId?: string;
    roomVisibility?: unknown;
    doorStatus?: unknown;
  }) => (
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
    />
  ),
}));

vi.mock('@/components/gm/panels/TokenPalettePanel', () => ({ TokenPalettePanel: () => null }));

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
