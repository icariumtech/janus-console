import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { GmBridgeDashboard } from '../BridgeView';
import type { ActiveView, ShipDeckData } from '@/types/gmConsole';
import type { ShipStatusData } from '@/types/shipStatus';
import { shipPoseSlug } from '@/components/domain/ship3d/ShipMapSurface';

// Phase 41 plan 05 (SURF-01, D-05, D-06, T-41-17, T-41-18, T-41-19): the GM BRIDGE SHIP VIEW tab draws the campaign ship
// through ShipMapSurface. WebGL does not exist in jsdom, so Ship3DView and EncounterMapDisplay are stubs that record
// the props they receive; ShipMapSurface, the scene adapters and the WebGL lease are the real modules.

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => {
  // Any property read off an api is a spy, so a call the local mode should never make is caught by name.
  const api = new Map<string, ReturnType<typeof vi.fn>>();
  const makeApi = () =>
    new Proxy(
      {},
      {
        get: (_target, name: string) => {
          if (!api.has(name)) api.set(name, vi.fn(async () => ({})));
          return api.get(name);
        },
      },
    );
  return {
    api,
    makeApi,
    builds: { count: 0 },
    // Every prop set the Ship3DView stub received, newest last.
    views: [] as { input: unknown; isGM: boolean; label?: string; encounter?: any }[],
    // Every prop set the 2D EncounterMapDisplay stub received, newest last.
    flats: [] as Record<string, unknown>[],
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

vi.mock('@/components/domain/ship3d/Ship3DView', () => ({
  Ship3DView: (props: (typeof h.views)[number]) => {
    h.views.push(props);
    return <div data-testid="ship3d" />;
  },
}));

vi.mock('@/components/domain/encounter/EncounterMapDisplay', () => ({
  EncounterMapDisplay: (props: Record<string, unknown>) => {
    h.flats.push(props);
    return <div data-testid="map-2d" />;
  },
}));

vi.mock('@/services/gmConsoleApi', () => ({ gmConsoleApi: h.makeApi() }));
vi.mock('@/services/encounterApi', () => ({ encounterApi: h.makeApi() }));

vi.mock('@/components/domain/maps/GalaxyMap', () => ({ GalaxyMap: () => null }));
vi.mock('@/components/domain/maps/SystemMap', () => ({ SystemMap: () => null }));
vi.mock('@/components/domain/maps/OrbitMap', () => ({ OrbitMap: () => null }));
vi.mock('@/components/gm/JanusPanel', () => ({ JanusPanel: () => null }));
vi.mock('@/components/gm/panels/LocationTreePanel', () => ({ LocationTreePanel: () => null }));
vi.mock('@/components/gm/layout/ToolRail', () => ({ ToolRail: () => null, ToolRailButton: () => null }));
vi.mock('@/components/gm/layout/SlideOutPanel', () => ({ SlideOutPanel: () => null }));
vi.mock('react-markdown', () => ({ default: () => null }));
vi.mock('remark-gfm', () => ({ default: () => null }));

function payloadDeck(deckId = 'lower', centre = true, rooms = true): ShipDeckData {
  return {
    is_multi_deck: false,
    manifest: { name: 'Ship', facility_type: 'ship', total_decks: 1, decks: [{ id: deckId, name: 'Lower', file: '', level: 1 }] },
    current_deck: {
      id: deckId,
      deck_id: deckId,
      name: 'Lower',
      unit_size: 1,
      level: 1,
      rotation: 0,
      rooms: rooms ? [{ id: 'bridge', name: 'BRIDGE', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }] : [],
      doors: [],
    },
    current_deck_id: deckId,
    slug: 'deckplan',
    ...(centre ? { model_settings: { grid_center: [2, 2] as [number, number], accents: {} } } : {}),
  };
}

function ship(overrides: Record<string, unknown> = {}): ShipStatusData {
  return {
    name: 'Morrigan',
    class: 'Freighter',
    crew_count: 3,
    crew_capacity: 6,
    location_slug: 'sol',
    systems: {},
    resources: {},
    ...overrides,
  } as unknown as ShipStatusData;
}

function view(overrides: Partial<ActiveView> = {}): ActiveView {
  return { location_slug: 'sol', view_type: 'BRIDGE', view_slug: '', bridge_tab: 'map', ...overrides } as ActiveView;
}

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  h.builds.count = 0;
  h.views.length = 0;
  h.flats.length = 0;
  for (const fn of h.api.values()) fn.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

interface Scene {
  activeView?: ActiveView | null;
  shipData?: ShipStatusData | null;
  shipDeckData?: ShipDeckData;
}

const SCENE_DEFAULTS: Scene = { activeView: view({ dev_3d: true }), shipData: ship(), shipDeckData: payloadDeck() };

async function render(scene: Scene = {}) {
  const s = { ...SCENE_DEFAULTS, ...scene };
  await act(async () => {
    root.render(
      <GmBridgeDashboard
        activeView={s.activeView ?? null}
        locations={[]}
        starMapData={null}
        shipData={s.shipData ?? null}
        shipDeckData={s.shipDeckData}
        shipDeckTotalDecks={3}
      />,
    );
  });
}

async function openShipTab() {
  const tab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'SHIP VIEW');
  if (!tab) throw new Error('no SHIP VIEW tab');
  await act(async () => {
    tab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

const surface = () => container.querySelector('[data-testid="ship3d"]');
const flat = () => container.querySelector('[data-testid="map-2d"]');
const latest = () => h.views[h.views.length - 1];
const latestFlat = () => h.flats[h.flats.length - 1];

describe('GM BRIDGE SHIP VIEW tab with the developer switch on (SURF-01)', () => {
  it('draws the campaign ship read-only with the local camera: top-down, no GM callbacks, dev caption alone', async () => {
    await render();
    await openShipTab();
    expect(surface()).not.toBeNull();
    expect(flat()).toBeNull();
    const found = latest();
    expect(found.isGM).toBe(false);
    expect(found.label).toBe('3D PREVIEW (DEV)');
    const enc = found.encounter;
    expect(enc.mapIdentity).toBe(shipPoseSlug('bridge', 'campaign_ship'));
    expect(enc.activeDeckId).toBe('lower');
    expect(enc.viewOrientation).toEqual({ projection: 'top-down', rotationOffset: 0 });
    expect(enc.passive).toBe(true);
    expect(enc.camera.localMode).toBe(true);
    for (const key of ['onDoorStatusChange', 'onVentsToggle', 'onRoomToggle', 'onRotate', 'tokens', 'shafts']) {
      expect(enc[key], key).toBeUndefined();
    }
  });

  it('mirrors the broadcast orientation off the wire', async () => {
    await render({ activeView: view({ dev_3d: true, encounter_projection: 'iso', encounter_rotation_offset: 90 }) });
    await openShipTab();
    expect(latest().encounter.viewOrientation).toEqual({ projection: 'iso', rotationOffset: 90 });
  });
});

describe('GM BRIDGE SHIP VIEW tab with the developer switch off (T-41-19)', () => {
  it.each([false, undefined])('renders the 2D map with the props it had before, no scene code for dev_3d %s', async (dev3d) => {
    await render({ activeView: view({ dev_3d: dev3d }) });
    await openShipTab();
    expect(flat()).not.toBeNull();
    expect(surface()).toBeNull();
    expect(h.views).toHaveLength(0);
    expect(h.builds.count).toBe(0);
    const props = latestFlat() as Record<string, any>;
    expect(props.locationData.slug).toBe('campaign_ship');
    expect(props.locationData.type).toBe('ship');
    expect(props.locationData.name).toBe('Morrigan');
    expect(props.isGM).toBe(false);
    expect(props.currentLevel).toBe(1);
    expect(props.totalLevels).toBe(3);
    expect(props.viewPadding).toBe(5);
    expect(props.viewOrientation).toEqual({ projection: 'top-down', rotationOffset: 0 });
  });
});

describe('GM BRIDGE SHIP VIEW tab fallbacks', () => {
  it('shows DECK MAP UNAVAILABLE with no deck data and No ship data available with no ship', async () => {
    await render({ shipDeckData: undefined });
    await openShipTab();
    expect(container.textContent).toContain('DECK MAP UNAVAILABLE');
    expect(surface()).toBeNull();
    await render({ shipData: null });
    expect(container.textContent).toContain('No ship data available');
  });

  it('shows the 2D map for a deck with rooms but no usable centre', async () => {
    await render({ shipDeckData: payloadDeck('lower', false) });
    await openShipTab();
    expect(surface()).toBeNull();
    expect(flat()).not.toBeNull();
  });

  it('shows the 2D map for a deck with zero rooms', async () => {
    await render({ shipDeckData: payloadDeck('lower', true, false) });
    await openShipTab();
    expect(surface()).toBeNull();
    expect(flat()).not.toBeNull();
  });
});

describe('GM BRIDGE SHIP VIEW tab set-ship-location snap and local mode (D-05, D-06, T-41-17, T-41-18)', () => {
  const token = () => latest().encounter.camera.resetToken as string;
  const projection = () => latest().encounter.viewOrientation.projection as string;
  const diverged = () => latest().encounter.camera.localDiverged as boolean;

  it('Test 1: a different ship location_slug changes the reset token the surface receives', async () => {
    await render({ shipData: ship({ location_slug: 'sol' }) });
    await openShipTab();
    const before = token();
    expect(before).toBeTruthy();
    await render({ shipData: ship({ location_slug: 'mars' }) });
    expect(token()).not.toBe(before);
  });

  it('Test 2: a different current deck id changes the token', async () => {
    await render({ shipDeckData: payloadDeck('lower') });
    await openShipTab();
    const before = token();
    await render({ shipDeckData: payloadDeck('upper') });
    expect(token()).not.toBe(before);
  });

  it('Test 3: any other ship status change, or a fresh payload object with the same ids, leaves the token alone', async () => {
    await render({ shipData: ship({ resources: { fuel: { current: 10, max: 20 } } }) });
    await openShipTab();
    const before = token();
    await render({ shipData: ship({ resources: { fuel: { current: 9, max: 20 } }, crew_count: 4 }), shipDeckData: payloadDeck('lower') });
    expect(token()).toBe(before);
  });

  it('Test 4: the local mode shows its projection and a location change snaps it back to the wire', async () => {
    await render({ shipData: ship({ location_slug: 'sol' }) });
    await openShipTab();
    expect(projection()).toBe('top-down');
    expect(diverged()).toBe(false);
    await act(async () => {
      latest().encounter.onProjectionChange('iso');
    });
    expect(projection()).toBe('iso');
    expect(diverged()).toBe(true);
    await render({ shipData: ship({ location_slug: 'mars' }) });
    expect(projection()).toBe('top-down');
    expect(diverged()).toBe(false);
  });

  it('Test 5: the local mode and RESET VIEW never call an api or fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    try {
      await render();
      await openShipTab();
      await act(async () => {
        latest().encounter.onProjectionChange('iso');
      });
      await act(async () => {
        latest().encounter.camera.onReset();
      });
      expect(diverged()).toBe(false);
      const called = Array.from(h.api.entries()).filter(([, fn]) => fn.mock.calls.length > 0).map(([name]) => name);
      expect(called.join(',')).toBe('');
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('Test 6: a wire orientation change shows the new orientation and clears the local override', async () => {
    await render();
    await openShipTab();
    await act(async () => {
      latest().encounter.onProjectionChange('iso');
    });
    expect(diverged()).toBe(true);
    await render({ activeView: view({ dev_3d: true, encounter_projection: 'iso' }) });
    expect(projection()).toBe('iso');
    expect(diverged()).toBe(false);
    expect(latest().encounter.viewOrientation).toEqual({ projection: 'iso', rotationOffset: 0 });
  });
});
