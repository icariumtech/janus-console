/**
 * MapPreview wrapper (Phase 41 plan 07, SURF-03, D-08): without `scene3d` it is the unchanged 2D body, with it the
 * shared ShipMapSurface draws the 3D preview and the 2D body is the fallback. WebGL does not exist in jsdom, so
 * Ship3DView and the 2D body are stubs that record their props; ShipMapSurface and the lease module are real.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { MapPreview, type MapPreviewScene3D } from '../MapPreview';
import { MapPreview2D } from '../MapPreview2D';
import { gmSceneInput } from '@/components/domain/ship3d/scene/sceneInput';
import { liveCanvasCount } from '@/components/domain/ship3d/surface/webglLease';
import type { GridEncounterMapData } from '@/types/encounterMap';
import type { ViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  builds: { count: 0 },
  // Every prop set the MapPreview2D stub received, newest last.
  flat: [] as Record<string, unknown>[],
  // Every prop set the Ship3DView stub received, newest last.
  views: [] as { isGM: boolean; encounter?: any; label?: string }[],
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
    return <div data-testid="ship3d" />;
  },
}));

vi.mock('../MapPreview2D', () => ({
  MapPreview2D: (props: Record<string, unknown>) => {
    h.flat.push(props);
    return <div data-testid="map-2d" />;
  },
}));

const MAP: GridEncounterMapData = {
  deck_id: 'd1',
  name: 'Deck 1',
  unit_size: 40,
  rooms: [{ id: 'r1', name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
};
const ORIENTATION: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };

function listing() {
  return {
    manifest: { name: 'Cronus', total_decks: 1, decks: [{ id: 'd1', name: 'D1', level: 1 }] },
    decks: [
      {
        id: 'd1',
        name: 'D1',
        level: 1,
        rooms: [{ id: 'r1', name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
        doors: [],
      },
    ],
    room_visibility: {},
    model_settings: { grid_center: [1, 1] as [number, number], accents: {} },
  } as unknown as Parameters<typeof gmSceneInput>[0];
}

const INPUT = gmSceneInput(listing());

function scene3d(overrides: Partial<MapPreviewScene3D> = {}): MapPreviewScene3D {
  return {
    dev3d: true,
    input: INPUT,
    isGM: true,
    kind: 'preview',
    mapId: 'cronus',
    activeDeckId: 'd1',
    orientation: ORIENTATION,
    ...overrides,
  };
}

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
});

beforeEach(() => {
  h.builds.count = 0;
  h.flat.length = 0;
  h.views.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const flat = () => container.querySelector('[data-testid="map-2d"]');
const view = () => container.querySelector('[data-testid="ship3d"]');
const latest = () => h.views[h.views.length - 1];

describe('MapPreview wrapper (D-08)', () => {
  it('Test 1: without scene3d renders the 2D body with every prop it received and never the surface', async () => {
    const onDoorStatusChange = vi.fn();
    await act(async () =>
      root.render(
        <MapPreview
          mapData={MAP}
          roomVisibility={{ r1: true }}
          isGM
          fill
          locationKey="cronus"
          onDoorStatusChange={onDoorStatusChange}
        />,
      ),
    );
    expect(flat()).not.toBeNull();
    expect(view()).toBeNull();
    const props = h.flat[h.flat.length - 1];
    expect(props.mapData).toBe(MAP);
    expect(props.roomVisibility).toEqual({ r1: true });
    expect(props.isGM).toBe(true);
    expect(props.fill).toBe(true);
    expect(props.locationKey).toBe('cronus');
    expect(props.onDoorStatusChange).toBe(onDoorStatusChange);
    expect('scene3d' in props).toBe(false);
    expect(h.builds.count).toBe(0);
    expect(liveCanvasCount()).toBe(0);
  });

  it('Test 2: with scene3d draws the shared surface as a GM preview, holding one lease', async () => {
    await act(async () =>
      root.render(<MapPreview mapData={MAP} roomVisibility={{}} isGM scene3d={scene3d({ label: 'Cronus · 3D PREVIEW (DEV)' })} />),
    );
    expect(view()).not.toBeNull();
    expect(flat()).toBeNull();
    expect(latest().isGM).toBe(true);
    expect(latest().label).toBe('Cronus · 3D PREVIEW (DEV)');
    expect(latest().encounter?.mapIdentity).toBe('preview.cronus');
    expect(liveCanvasCount()).toBe(1);
  });

  it('Test 2: the fallback is the 2D body carrying the 2D props, shown when 3D is not buildable', async () => {
    await act(async () =>
      root.render(<MapPreview mapData={MAP} roomVisibility={{ r1: true }} isGM scene3d={scene3d({ input: null })} />),
    );
    expect(view()).toBeNull();
    expect(flat()).not.toBeNull();
    const props = h.flat[h.flat.length - 1];
    expect(props.mapData).toBe(MAP);
    expect(props.roomVisibility).toEqual({ r1: true });
    expect('scene3d' in props).toBe(false);
    expect(liveCanvasCount()).toBe(0);
  });

  it('Test 3: with dev3d false the 2D body renders and no scene model is built or leased', async () => {
    await act(async () =>
      root.render(<MapPreview mapData={MAP} roomVisibility={{}} isGM scene3d={scene3d({ dev3d: false })} />),
    );
    expect(flat()).not.toBeNull();
    expect(view()).toBeNull();
    expect(h.builds.count).toBe(0);
    expect(liveCanvasCount()).toBe(0);
  });

  it('Test 4: MapPreview and MapPreview2D are exported under those names', () => {
    expect(typeof MapPreview).toBe('function');
    expect(typeof MapPreview2D).toBe('function');
  });
});
