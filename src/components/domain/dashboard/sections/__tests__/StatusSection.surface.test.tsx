import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { StatusSection } from '../StatusSection';
import type { ShipDeckData } from '@/types/gmConsole';
import type { ShipStatusData } from '@/types/shipStatus';
import { shipPoseSlug } from '@/components/domain/ship3d/ShipMapSurface';

// Phase 41 plan 06 (SURF-02, D-04, D-05, T-41-20): the player STATUS tab map draws the campaign ship through
// ShipMapSurface as a backdrop behind the panels. WebGL does not exist in jsdom, so Ship3DView and
// EncounterMapDisplay are stubs that record the props they receive (Ship3DView renders a canvas so wheel and pointer
// targets exist); ShipMapSurface, the scene adapters and the WebGL lease are the real modules.

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  builds: { count: 0 },
  views: [] as { input: unknown; isGM: boolean; label?: string; encounter?: any }[],
  flats: [] as Record<string, unknown>[],
}));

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
    return (
      <div data-testid="ship3d">
        <canvas data-testid="ship3d-canvas" />
      </div>
    );
  },
}));

vi.mock('@/components/domain/encounter/EncounterMapDisplay', () => ({
  EncounterMapDisplay: (props: Record<string, unknown>) => {
    h.flats.push(props);
    return <div data-testid="map-2d" />;
  },
}));

vi.mock('@/services/gmConsoleApi', () => ({ gmConsoleApi: new Proxy({}, { get: () => vi.fn(async () => ({})) }) }));

function deck(id: string, name: string, level: number) {
  return {
    id,
    deck_id: id,
    name,
    unit_size: 1,
    level,
    rotation: 0,
    rooms: [{ id: `${id}-room`, name: name.toUpperCase(), rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
    doors: [],
  };
}

function payloadDeck(withModel = true): ShipDeckData {
  return {
    is_multi_deck: true,
    manifest: {
      name: 'Ship',
      facility_type: 'ship',
      total_decks: 2,
      decks: [
        { id: 'lower', name: 'Lower', file: '', level: 1 },
        { id: 'upper', name: 'Upper', file: '', level: 2 },
      ],
    },
    current_deck: deck('lower', 'Lower', 1),
    current_deck_id: 'lower',
    slug: 'deckplan',
    ...(withModel ? { model_settings: { grid_center: [2, 2] as [number, number], accents: {} } } : {}),
  } as unknown as ShipDeckData;
}

const ALL_DECKS = { lower: deck('lower', 'Lower', 1), upper: deck('upper', 'Upper', 2) } as unknown as Record<
  string,
  ShipDeckData['current_deck']
>;

function ship(overrides: Record<string, unknown> = {}): ShipStatusData {
  return {
    name: 'Morrigan',
    class: 'Freighter',
    crew_count: 3,
    crew_capacity: 6,
    location_slug: 'sol',
    systems: {
      reactor: { status: 'ONLINE', condition: 10, power_capacity: 10 },
      engines: { status: 'ONLINE', condition: 6, power: { allocated: 3, max: 6 } },
    },
    resources: { fuel: { current: 50, max: 100, display_name: 'FUEL' } },
    ...overrides,
  } as unknown as ShipStatusData;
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
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

interface Props {
  dev3d?: boolean;
  shipData?: ShipStatusData | null;
  shipDeckData?: ShipDeckData;
  viewOrientation?: { projection: 'top-down' | 'iso'; rotationOffset: number };
}

async function render(props: Props = {}) {
  const p: Props = { dev3d: true, shipData: ship(), shipDeckData: payloadDeck(), ...props };
  await act(async () => {
    root.render(
      <StatusSection
        shipData={p.shipData ?? null}
        shipDeckData={p.shipDeckData}
        shipDeckTotalDecks={2}
        shipDeckAllDecks={ALL_DECKS}
        viewOrientation={p.viewOrientation as never}
        dev3d={p.dev3d}
      />,
    );
  });
}

const surface = () => container.querySelector('[data-testid="ship3d"]');
const latest = () => h.views[h.views.length - 1];
const latestFlat = () => h.flats[h.flats.length - 1];

describe('STATUS map with the developer switch on (SURF-02)', () => {
  it('draws the campaign ship as a passive, transparent, label-less local-camera backdrop', async () => {
    await render();
    expect(surface()).not.toBeNull();
    expect(container.querySelector('[data-testid="map-2d"]')).toBeNull();
    const found = latest();
    expect(found.isGM).toBe(false);
    expect(found.label).toBeUndefined();
    const enc = found.encounter;
    expect(enc.mapIdentity).toBe(shipPoseSlug('status', 'campaign_ship'));
    expect(enc.activeDeckId).toBe('lower');
    expect(enc.passive).toBe(true);
    expect(enc.roomLabels).toBe(false);
    expect(enc.canvas.transparent).toBe(true);
    expect(typeof enc.canvas.onRenderError).toBe('function');
    expect(enc.camera.localMode).toBe(true);
    expect(enc.viewOrientation).toEqual({ projection: 'top-down', rotationOffset: 0 });
  });

  it('follows the deck nav to the selected deck and keeps the nav in the DOM', async () => {
    await render();
    const next = container.querySelector<HTMLButtonElement>('.status-deck-nav__btn--next');
    expect(next).not.toBeNull();
    await act(async () => {
      next!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(latest().encounter.activeDeckId).toBe('upper');
    expect(container.querySelector('.status-deck-nav')).not.toBeNull();
  });
});

describe('STATUS map with the developer switch off', () => {
  it('renders the 2D map with the props it had before, and runs no scene code, for dev3d false and undefined', async () => {
    for (const dev3d of [false, undefined]) {
      h.views.length = 0;
      h.flats.length = 0;
      await render({ dev3d });
      expect(surface()).toBeNull();
      expect(h.views.length).toBe(0);
      expect(h.builds.count).toBe(0);
      const props = latestFlat() as any;
      expect(props.locationData.slug).toBe('campaign_ship');
      expect(props.isGM).toBe(false);
      expect(props.currentLevel).toBe(1);
      expect(props.totalLevels).toBe(2);
      expect(props.deckName).toBe('Lower');
      expect(props.viewPadding).toBe(8);
      expect(props.showLegend).toBe(false);
      expect('viewOrientation' in props).toBe(true);
    }
  });
});

describe('STATUS layout around the map', () => {
  it('keeps the crisis tint class on the fill and both panel wrappers', async () => {
    await render({ shipData: ship({ resources: { o2: { current: 1, max: 100, display_name: 'O2' } } }) });
    const fill = container.querySelector('.status-map-fill');
    expect(fill?.classList.contains('crisis-tint')).toBe(true);
    expect(container.querySelector('.status-panel-left-wrap')).not.toBeNull();
    expect(container.querySelector('.status-panel-right-wrap')).not.toBeNull();
  });

  it('still shows the unavailable text with no deck data', async () => {
    await render({ shipDeckData: undefined });
    expect(container.querySelector('.status-map-unavailable')?.textContent).toBe('DECK MAP UNAVAILABLE');
  });
});
