/**
 * ShipMapSurface: the one 2D/3D switch for the BRIDGE, STATUS and GM preview ship maps (Phase 41 plan 04,
 * SURF-01..03, D-01, D-02, T-41-13, T-41-14). WebGL does not exist in jsdom, so Ship3DView is a stub that records
 * its props; the lease module is the real one.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import type { ShipDeckData } from '@/types/gmConsole';
import type { ViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';
import { liveCanvasCount, MAX_LIVE_CANVASES, occupyLease, type LeaseHandle } from '../surface/webglLease';
import { shipSceneInput } from '../scene/shipSceneInput';
import { ShipMapSurface, shipPoseSlug, type ShipMapSurfaceProps } from '../ShipMapSurface';

const h = vi.hoisted(() => ({
  builds: { count: 0 },
  // Every prop set the Ship3DView stub received, newest last.
  views: [] as {
    input: unknown;
    isGM: boolean;
    roomVisibility?: unknown;
    encounter?: {
      viewOrientation: ViewOrientation;
      activeDeckId?: string;
      mapIdentity?: string;
      overlay?: unknown;
      ventsVisible?: boolean;
    };
  }[],
}));

vi.mock('../scene/buildSceneModel', async (importOriginal) => {
  const real = await importOriginal<typeof import('../scene/buildSceneModel')>();
  return {
    ...real,
    buildSceneModel: (...args: Parameters<typeof real.buildSceneModel>) => {
      h.builds.count += 1;
      return real.buildSceneModel(...args);
    },
  };
});

vi.mock('../Ship3DView', () => ({
  Ship3DView: (props: (typeof h.views)[number]) => {
    h.views.push(props);
    return <div data-testid="ship3d" />;
  },
}));

function payloadDeck(rooms = true, centre = true): ShipDeckData {
  return {
    is_multi_deck: false,
    manifest: { name: 'Ship', facility_type: 'ship', total_decks: 1, decks: [{ id: 'lower', name: 'Lower', file: '', level: 1 }] },
    current_deck: {
      id: 'lower',
      deck_id: 'lower',
      name: 'Lower',
      unit_size: 1,
      level: 1,
      rotation: 0,
      rooms: rooms ? [{ id: 'bridge', name: 'BRIDGE', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }] : [],
      doors: [],
    },
    current_deck_id: 'lower',
    slug: 'deckplan',
    ...(centre ? { model_settings: { grid_center: [2, 2] as [number, number], accents: {} } } : {}),
  };
}

const ORIENTATION: ViewOrientation = { projection: 'iso', rotationOffset: 90 };
let root: Root;
let container: HTMLDivElement;
const held: LeaseHandle[] = [];
let warn: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  h.builds.count = 0;
  h.views.length = 0;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  while (held.length) held.pop()?.release();
  vi.restoreAllMocks();
});

function props(overrides: Partial<ShipMapSurfaceProps> = {}): ShipMapSurfaceProps {
  const deck = payloadDeck();
  return {
    dev3d: true,
    input: shipSceneInput(deck),
    isGM: false,
    fallback: <div data-testid="map-2d" />,
    kind: 'bridge',
    mapId: 'campaign_ship',
    activeDeckId: 'lower',
    orientation: ORIENTATION,
    ...overrides,
  };
}

async function render(p: ShipMapSurfaceProps) {
  await act(async () => root.render(<ShipMapSurface {...p} />));
}

const fallback = () => container.querySelector('[data-testid="map-2d"]');
const view = () => container.querySelector('[data-testid="ship3d"]');
const latest = () => h.views[h.views.length - 1];

describe('ShipMapSurface dev switch (T-41-14)', () => {
  it.each([false, undefined, 'true' as unknown as boolean, 1 as unknown as boolean])(
    'shows the fallback and never builds a scene model for dev3d %s',
    async (dev3d) => {
      await render(props({ dev3d }));
      expect(fallback()).not.toBeNull();
      expect(view()).toBeNull();
      expect(h.builds.count).toBe(0);
      expect(liveCanvasCount()).toBe(0);
    },
  );
});

describe('ShipMapSurface 3D branch', () => {
  it('renders Ship3DView with the wire orientation, deck, slug and viewer, holding one lease', async () => {
    await render(props({ kind: 'status', mapId: 'campaign_ship', isGM: false }));
    expect(view()).not.toBeNull();
    expect(fallback()).toBeNull();
    expect(latest().encounter?.viewOrientation).toEqual(ORIENTATION);
    expect(latest().encounter?.activeDeckId).toBe('lower');
    expect(latest().encounter?.mapIdentity).toBe(shipPoseSlug('status', 'campaign_ship'));
    expect(latest().isGM).toBe(false);
    expect(liveCanvasCount()).toBe(1);
  });

  it('passes the caller roomVisibility through as given and invents none (D-08)', async () => {
    await render(props());
    expect(latest().roomVisibility).toBeUndefined();
  });

  it('returns the lease count to its prior value on unmount', async () => {
    await render(props());
    expect(liveCanvasCount()).toBe(1);
    await act(async () => root.render(<div />));
    expect(liveCanvasCount()).toBe(0);
  });

  it('shows the fallback with exactly one console.warn when the canvas budget is full', async () => {
    for (let i = 0; i < MAX_LIVE_CANVASES; i += 1) held.push(occupyLease());
    await render(props());
    expect(fallback()).not.toBeNull();
    expect(view()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES);
  });

  it('shows the fallback and takes no lease for a deck with zero rooms', async () => {
    await render(props({ input: shipSceneInput(payloadDeck(false)) }));
    expect(fallback()).not.toBeNull();
    expect(view()).toBeNull();
    expect(liveCanvasCount()).toBe(0);
  });

  it('shows the fallback and takes no lease for a deck with no usable centre', async () => {
    await render(props({ input: shipSceneInput(payloadDeck(true, false)) }));
    expect(fallback()).not.toBeNull();
    expect(view()).toBeNull();
    expect(liveCanvasCount()).toBe(0);
  });

  it('shows the fallback for a null input', async () => {
    await render(props({ input: null }));
    expect(fallback()).not.toBeNull();
    expect(liveCanvasCount()).toBe(0);
  });
});

describe('shipPoseSlug', () => {
  it('is the kind, a dot and the id, distinct per kind (T-41-16)', () => {
    expect(shipPoseSlug('bridge', 'campaign_ship')).toBe('bridge.campaign_ship');
    const slugs = new Set([
      shipPoseSlug('bridge', 'x'),
      shipPoseSlug('status', 'x'),
      shipPoseSlug('preview', 'x'),
    ]);
    expect(slugs.size).toBe(3);
  });
});
