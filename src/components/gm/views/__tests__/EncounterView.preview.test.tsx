import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterView } from '../EncounterView';
import { liveCanvasCount } from '@/components/domain/ship3d/surface/webglLease';
import type { ActiveView } from '@/types/gmConsole';

// Phase 41 plan 07 (SURF-03, D-07 amended, D-09b): the GM Map Preview tool-rail panel. With the developer switch on
// it is one live 3D canvas that follows the broadcast pose and uses the view's own data and gated callbacks; closing
// the panel unmounts it and releases its WebGL lease. WebGL does not exist in jsdom, so Ship3DView and the 2D body
// are stubs that echo what the tests assert. MapPreview, MapPreviewCard, ShipMapSurface and the lease are real.

/* eslint-disable @typescript-eslint/no-explicit-any */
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
    loads: { count: 0 },
    builds: { count: 0 },
    // Every prop set the Ship3DView stub received, newest last.
    views: [] as any[],
    // Every prop set the MapPreview wrapper received, newest last.
    previews: [] as any[],
    // The tool list the ToolRail stub received, newest last.
    tools: [] as { key: string; tooltip: string }[][],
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
    getMapData: (slug: string) => {
      h.loads.count += 1;
      return h.map.current(slug);
    },
    getAllDecks: (slug: string) => {
      h.loads.count += 1;
      return h.decks.current(slug);
    },
  },
}));

// The wrapper is real; the mock only records the props it was given, so the tests can see whether `scene3d` came.
vi.mock('@/components/gm/MapPreview', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/gm/MapPreview')>();
  return {
    ...real,
    MapPreview: (props: any) => {
      h.previews.push(props);
      return <real.MapPreview {...props} />;
    },
  };
});

vi.mock('@/components/gm/MapPreview2D', () => ({
  MapPreview2D: () => <div data-testid="map-2d" />,
}));

vi.mock('@/components/domain/ship3d/Ship3DView', () => ({
  Ship3DView: (props: any) => {
    h.views.push(props);
    return (
      <div
        data-testid="ship3d"
        data-identity={props.encounter?.mapIdentity}
        data-label={props.label}
        data-is-gm={String(props.isGM)}
      />
    );
  },
}));

vi.mock('@/components/gm/layout/ToolRail', () => ({
  ToolRail: (props: { tools: { key: string; tooltip: string }[]; onToggle: (key: string) => void }) => {
    h.tools.push(props.tools);
    return (
      <nav>
        {props.tools.map((tool) => (
          <button key={tool.key} aria-label={tool.tooltip} onClick={() => props.onToggle(tool.key)} />
        ))}
      </nav>
    );
  },
}));

vi.mock('@/components/gm/panels/TokenPalettePanel', () => ({
  TokenPalettePanel: () => <div data-testid="palette" />,
}));

const NAME = 'Cronus';
const LABEL = `${NAME} · 3D PREVIEW (DEV)`;

function deck(id: string, level: number) {
  return {
    id,
    name: id,
    level,
    rooms: [{ id: `${id}-r1`, name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
    doors: [{ id: `${id}-d1`, room: `${id}-r1`, x: 0, y: 1, angle: 0 }],
  };
}

function listing(slug: string) {
  const decks = [deck(`${slug}-d1`, 1), deck(`${slug}-d2`, 2)];
  return {
    is_multi_deck: true,
    manifest: { name: slug, total_decks: 2, decks: decks.map((d) => ({ id: d.id, name: d.name, level: d.level })) },
    decks,
    room_visibility: { [`${slug}-d1-r1`]: true },
    model_settings: { grid_center: [1, 1], accents: {} },
  };
}

function richMapFor(slug: string) {
  const deckId = `${slug}-d1`;
  return {
    deck_id: deckId,
    name: `${slug} ${deckId}`,
    rooms: [{ id: `${deckId}-r1`, name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
    vents: [{ id: 'v1', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }],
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
let fetchSpy: ReturnType<typeof vi.fn>;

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
  h.loads.count = 0;
  h.views.length = 0;
  h.previews.length = 0;
  h.tools.length = 0;
  for (const fn of Object.values(h.fns)) fn.mockClear();
  h.decks.current = async (slug) => listing(slug);
  h.map.current = async (slug) => richMapFor(slug);
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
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

async function press(tooltip: string) {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${tooltip}"]`);
  expect(button, `the ${tooltip} tool`).not.toBeNull();
  await act(async () => {
    button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

const card = () => container.querySelector('.map-preview-card__surface');
const ships = () => Array.from(container.querySelectorAll('[data-testid="ship3d"]'));
const previewShips = () => ships().filter((el) => el.getAttribute('data-identity') === 'preview.cronus');
const mainView = () => [...h.views].reverse().find((v) => v.encounter?.mapIdentity === 'cronus');
const previewView = () => [...h.views].reverse().find((v) => v.encounter?.mapIdentity === 'preview.cronus');
const apiCalls = () =>
  h.loads.count + Object.values(h.fns).reduce((sum, fn) => sum + fn.mock.calls.length, 0) + fetchSpy.mock.calls.length;

describe('GM Map Preview tool-rail panel (Phase 41 plan 07)', () => {
  it('Test 1: the tool rail holds a Map Preview entry and the existing entries keep their order', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    const tools = h.tools[h.tools.length - 1];
    expect(tools.find((t) => t.key === 'preview')?.tooltip).toBe('Map Preview');
    expect(tools.filter((t) => t.key !== 'preview').map((t) => t.key)).toEqual([
      'locations',
      'tokens',
      'portraits',
      'terminals',
      'documents',
      'janus',
    ]);
  });

  it('Test 2: the card and its canvas exist only while the panel is open', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(card()).toBeNull();
    expect(previewShips()).toHaveLength(0);
    await press('Map Preview');
    expect(card()).not.toBeNull();
    expect(previewShips()).toHaveLength(1);
    await press('NPC Portraits');
    expect(card()).toBeNull();
    expect(previewShips()).toHaveLength(0);
    await press('Map Preview');
    expect(card()).not.toBeNull();
    await press('Map Preview');
    expect(card()).toBeNull();
    expect(previewShips()).toHaveLength(0);
  });

  it('Test 3: dev on opens a GM 3D preview with the location caption, its own pose key and local pan and zoom only', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    await press('Map Preview');
    const view = previewView();
    expect(view).toBeDefined();
    expect(view.isGM).toBe(true);
    expect(view.label).toBe(LABEL);
    expect(view.encounter.mapIdentity).toBe('preview.cronus');
    expect(view.encounter.camera.twist).toBe(false);
    expect(view.encounter.camera.localMode).toBe(false);
    expect(view.encounter.onProjectionChange).toBeUndefined();
    expect(view.encounter.onRotate).toBeUndefined();
    // The caption's box exists so it can truncate at the panel width.
    expect(card()?.querySelector('[data-testid="ship3d"]')).not.toBeNull();
  });

  it('Test 4: the preview token surface holds move, remove and status but no armed, place or disarm', async () => {
    const placed = { tk: { type: 'player', x: 1, y: 1, name: 'Tk', status: [], image_url: '', room_id: 'cronus-d1-r1' } };
    await render(activeView('cronus', { dev_3d: true, encounter_tokens: placed as never }));
    await press('Map Preview');
    const tokens = previewView().encounter.tokens;
    expect(tokens.tokens).toEqual(placed);
    for (const key of ['onMove', 'onRemove', 'onStatusToggle'] as const) {
      expect(typeof tokens[key], key).toBe('function');
    }
    for (const key of ['armed', 'onPlace', 'onDisarm']) {
      expect(key in tokens, key).toBe(false);
    }
    // The tactical map keeps all of its own, including placement.
    expect(typeof mainView().encounter.tokens.onPlace).toBe('function');
  });

  it('Test 5: the preview takes the same callbacks, orientation, door status, visibility and overlay as the main map', async () => {
    await render(
      activeView('cronus', {
        dev_3d: true,
        encounter_projection: 'iso',
        encounter_rotation_offset: 90,
        encounter_vents_visible: true,
        encounter_door_status: { 'cronus-d1-d1': 'LOCKED' },
      } as Partial<ActiveView>),
    );
    await press('Map Preview');
    const main = mainView();
    const preview = previewView();
    for (const key of ['onDoorStatusChange', 'onRoomToggle', 'onVentsToggle'] as const) {
      expect(typeof preview.encounter[key], key).toBe('function');
      expect(preview.encounter[key], key).toBe(main.encounter[key]);
    }
    expect(preview.encounter.tokens.onMove).toBe(main.encounter.tokens.onMove);
    expect(preview.encounter.viewOrientation).toEqual(main.encounter.viewOrientation);
    expect(preview.encounter.viewOrientation).toEqual({ projection: 'iso', rotationOffset: 90 });
    expect(preview.encounter.ventsVisible).toBe(true);
    expect(preview.encounter.activeDeckId).toBe(main.encounter.activeDeckId);
    expect(preview.encounter.overlay).toBe(main.encounter.overlay);
    expect(preview.doorStatus).toEqual(main.doorStatus);
    expect(preview.roomVisibility).toEqual(main.roomVisibility);
    expect(preview.input).toBe(main.input);
    expect(preview.encounter.shafts).toBe(main.encounter.shafts);
  });

  it('Test 6: opening and closing the panel makes no fetch and no write', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    const before = apiCalls();
    expect(before).toBeGreaterThan(0);
    await press('Map Preview');
    expect(card()).not.toBeNull();
    await press('Map Preview');
    expect(card()).toBeNull();
    expect(apiCalls()).toBe(before);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Test 7: with the switch off the panel shows the 2D preview with no scene3d and no 3D view is drawn', async () => {
    await render(activeView('cronus', { dev_3d: false }));
    await press('Map Preview');
    expect(card()).not.toBeNull();
    expect(card()?.querySelector('[data-testid="map-2d"]')).not.toBeNull();
    expect(ships()).toHaveLength(0);
    const inPanel = h.previews.filter((p) => p.locationKey === 'cronus' && p.fill === true);
    expect(inPanel.length).toBeGreaterThan(0);
    expect(inPanel.every((p) => p.scene3d === undefined)).toBe(true);
    expect(h.builds.count).toBe(0);
    expect(liveCanvasCount()).toBe(0);
  });

  it('Test 8: the tactical canvas counts toward the budget, and closing the panel releases the preview lease', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(liveCanvasCount()).toBe(1);
    await press('Map Preview');
    expect(ships()).toHaveLength(2);
    expect(liveCanvasCount()).toBe(2);
    await press('Map Preview');
    expect(liveCanvasCount()).toBe(1);
    await act(async () => root.unmount());
    expect(liveCanvasCount()).toBe(0);
  });

  it('shows the location caption the main map shows, so the two canvases are told apart only by their pose key', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    await press('Map Preview');
    expect(mainView().label).toBe(LABEL);
    expect(previewView().label).toBe(mainView().label);
  });
});
