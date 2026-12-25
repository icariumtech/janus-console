import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterView } from '../EncounterView';
import { liveCanvasCount } from '@/components/domain/ship3d/surface/webglLease';
import type { ActiveView } from '@/types/gmConsole';

// Phase 41 (SURF-03, amended): the Player View card. A floating, view-only card on the GM ENCOUNTER view that mounts the
// player display's own EncounterView with the live broadcast values, so it shows exactly what the players see. WebGL
// does not exist in jsdom, so Ship3DView and the player EncounterView are stubs that echo what the tests assert.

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
    // Every prop set the player display's EncounterView stub received, newest last.
    players: [] as any[],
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

vi.mock('@/components/domain/encounter/EncounterView', () => ({
  EncounterView: (props: any) => {
    h.players.push(props);
    return <div data-testid="player-encounter" data-is-gm={String(props.isGM)} />;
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

const card = () => container.querySelector('[data-testid="player-view-card"]');
const ships = () => Array.from(container.querySelectorAll('[data-testid="ship3d"]'));
const lastPlayer = () => h.players[h.players.length - 1];

describe('GM Player View card (Phase 41, SURF-03 amended)', () => {
  it('Test 1: the tool rail no longer holds a Map Preview entry and keeps the other entries in order', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    const tools = h.tools[h.tools.length - 1];
    expect(tools.map((t) => t.key)).toEqual(['locations', 'tokens', 'portraits', 'terminals', 'documents', 'janus']);
  });

  it('Test 2: with the switch on the card is on the map from the start, without any panel being opened', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(card()).not.toBeNull();
    expect(card()?.textContent).toContain('PLAYER VIEW');
    expect(container.querySelector('[data-testid="player-encounter"]')).not.toBeNull();
  });

  it('Test 3: it mounts the player display as a player, with the live broadcast values and no write path', async () => {
    const placed = { tk: { type: 'player', x: 1, y: 1, name: 'Tk', status: [], image_url: '', room_id: 'cronus-d1-r1' } };
    const visibility = { 'cronus-d1-r1': true };
    await render(
      activeView('cronus', {
        dev_3d: true,
        encounter_projection: 'iso',
        encounter_rotation_offset: 90,
        encounter_vents_visible: true,
        encounter_door_status: { 'cronus-d1-d1': 'LOCKED' },
        encounter_room_visibility: visibility,
        encounter_tokens: placed as never,
      } as Partial<ActiveView>),
    );
    const props = lastPlayer();
    expect(props.isGM).toBe(false);
    expect(props.dev3d).toBe(true);
    expect(props.locationSlug).toBe('cronus');
    expect(props.currentDeckId).toBe('cronus-d1');
    expect(props.viewOrientation).toEqual({ projection: 'iso', rotationOffset: 90 });
    expect(props.ventsVisible).toBe(true);
    expect(props.doorStatus).toEqual({ 'cronus-d1-d1': 'LOCKED' });
    expect(props.roomVisibility).toEqual(visibility);
    expect(props.tokens).toEqual(placed);
    expect(props.onTokenMove).toBeUndefined();
    expect(props.onTokenRemove).toBeUndefined();
    expect(props.onTokenStatusToggle).toBeUndefined();
  });

  it('Test 3b: the card has its own pose key, so it never reads the GM main map\'s saved local pose', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(lastPlayer().poseKey).toBe('playerview.cronus');
    expect(lastPlayer().poseKey).not.toBe('cronus');
  });

  it('Test 3c: the card follows the terminal\'s reported pose, and follows nothing when there is none', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(lastPlayer().followPose).toBeNull();
    const reported = { position: [1, 80, 2], target: [1, 0, 2], zoom: 30, view_height: 1080 };
    await render(activeView('cronus', { dev_3d: true, encounter_player_pose: reported } as Partial<ActiveView>));
    expect(lastPlayer().followPose).toEqual({ position: [1, 80, 2], target: [1, 0, 2], zoom: 30, viewHeight: 1080 });
    expect(lastPlayer().onPoseReport).toBeUndefined();
  });

  it('Test 4: the card makes no fetch and no write', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const fn of Object.values(h.fns)) expect(fn).not.toHaveBeenCalled();
  });

  it('Test 5: with the switch off there is no card and no 3D view is drawn', async () => {
    await render(activeView('cronus', { dev_3d: false }));
    expect(card()).toBeNull();
    expect(ships()).toHaveLength(0);
    expect(h.builds.count).toBe(0);
    expect(liveCanvasCount()).toBe(0);
  });

  it('Test 6: the tactical canvas and the card count toward the budget and both release on unmount', async () => {
    await render(activeView('cronus', { dev_3d: true }));
    expect(liveCanvasCount()).toBe(2);
    await act(async () => root.unmount());
    expect(liveCanvasCount()).toBe(0);
  });
});
