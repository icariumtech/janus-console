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

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  builds: { count: 0 },
  // Makes the Ship3DView stub throw while it renders (the error boundary test).
  throwOnRender: { on: false },
  // Every prop set the Ship3DView stub received, newest last.
  views: [] as {
    input: unknown;
    isGM: boolean;
    roomVisibility?: unknown;
    encounter?: any;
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
    if (h.throwOnRender.on) throw new Error('3D tree failed');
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
  h.throwOnRender.on = false;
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

describe('local camera mode and the shared-view snap (D-05, D-06)', () => {
  const WIRE: ViewOrientation = { projection: 'iso', rotationOffset: 90 };
  const local = (extra: Partial<ShipMapSurfaceProps> = {}) =>
    props({ orientation: WIRE, behaviour: { localMode: true }, ...extra });

  it('without localMode there is no onProjectionChange and camera.localMode is false', async () => {
    await render(props());
    expect(latest().encounter?.onProjectionChange).toBeUndefined();
    expect(latest().encounter?.camera?.localMode).toBe(false);
    expect(latest().encounter?.camera?.localDiverged).toBe(false);
  });

  it('a local projection is laid over the wire orientation and flags a divergence, never calling the wire', async () => {
    await render(local());
    expect(typeof latest().encounter?.onProjectionChange).toBe('function');
    expect(latest().encounter?.camera?.localMode).toBe(true);
    await act(async () => latest().encounter.onProjectionChange('top-down'));
    expect(latest().encounter.viewOrientation).toEqual({ projection: 'top-down', rotationOffset: 90 });
    expect(latest().encounter.camera.localDiverged).toBe(true);
  });

  it('choosing the wire projection again clears the divergence', async () => {
    await render(local());
    await act(async () => latest().encounter.onProjectionChange('top-down'));
    await act(async () => latest().encounter.onProjectionChange('iso'));
    expect(latest().encounter.viewOrientation).toEqual(WIRE);
    expect(latest().encounter.camera.localDiverged).toBe(false);
  });

  it('camera.onReset (RESET VIEW) clears the local projection', async () => {
    await render(local());
    await act(async () => latest().encounter.onProjectionChange('top-down'));
    await act(async () => latest().encounter.camera.onReset());
    expect(latest().encounter.viewOrientation).toEqual(WIRE);
    expect(latest().encounter.camera.localDiverged).toBe(false);
  });

  it('a change of the wire rotation clears it', async () => {
    await render(local());
    await act(async () => latest().encounter.onProjectionChange('top-down'));
    await render(local({ orientation: { projection: 'iso', rotationOffset: 180 } }));
    expect(latest().encounter.viewOrientation).toEqual({ projection: 'iso', rotationOffset: 180 });
    expect(latest().encounter.camera.localDiverged).toBe(false);
  });

  it('a change of the wire projection clears it, and it does not come back when the wire returns', async () => {
    await render(local({ orientation: { projection: 'top-down', rotationOffset: 0 } }));
    await act(async () => latest().encounter.onProjectionChange('iso'));
    expect(latest().encounter.camera.localDiverged).toBe(true);
    await render(local({ orientation: { projection: 'iso', rotationOffset: 0 } }));
    expect(latest().encounter.camera.localDiverged).toBe(false);
    await render(local({ orientation: { projection: 'top-down', rotationOffset: 0 } }));
    expect(latest().encounter.viewOrientation.projection).toBe('top-down');
    expect(latest().encounter.camera.localDiverged).toBe(false);
  });

  it('a resetToken change clears it and appears as camera.resetToken', async () => {
    await render(local({ resetToken: 'a' }));
    expect(latest().encounter.camera.resetToken).toBe('a');
    await act(async () => latest().encounter.onProjectionChange('top-down'));
    expect(latest().encounter.camera.localDiverged).toBe(true);
    await render(local({ resetToken: 'b' }));
    expect(latest().encounter.camera.resetToken).toBe('b');
    expect(latest().encounter.viewOrientation).toEqual(WIRE);
    expect(latest().encounter.camera.localDiverged).toBe(false);
  });
});

describe('behaviour options reach the encounter surface unchanged', () => {
  it('passive, roomLabels, transparent and twist', async () => {
    await render(props({ behaviour: { passive: true, roomLabels: false, transparent: true, twist: false } }));
    const enc = latest().encounter;
    expect(enc.passive).toBe(true);
    expect(enc.roomLabels).toBe(false);
    expect(enc.canvas.transparent).toBe(true);
    expect(enc.camera.twist).toBe(false);
  });

  it('absent options stay absent (the Phase 39 defaults)', async () => {
    await render(props());
    const enc = latest().encounter;
    expect(enc.passive).toBeUndefined();
    expect(enc.roomLabels).toBeUndefined();
    expect(enc.canvas.transparent).toBeUndefined();
    expect(enc.camera.twist).toBeUndefined();
  });

  it('behaviour.panOnly reaches camera.panOnly and adds no local mode (Phase 42 D-09)', async () => {
    await render(props({ behaviour: { panOnly: true } }));
    const enc = latest().encounter;
    expect(enc.camera.panOnly).toBe(true);
    expect(enc.camera.localMode).toBe(false);
    expect(enc.onProjectionChange).toBeUndefined();
  });

  it('without behaviour.panOnly the camera flag is falsy', async () => {
    await render(props());
    expect(latest().encounter.camera.panOnly).toBeFalsy();
  });

  it('a GM surface forwards the editor option with its identity (Phase 42 T-42-02)', async () => {
    const editor = { caption: 'test' };
    await render(props({ isGM: true, editor }));
    expect(latest().encounter.editor).toBe(editor);
  });

  it('a player surface never receives the editor option (T-42-02)', async () => {
    await render(props({ isGM: false, editor: { caption: 'test' } }));
    expect('editor' in latest().encounter).toBe(false);
  });

  it('absent editor stays absent on a GM surface', async () => {
    await render(props({ isGM: true }));
    expect('editor' in latest().encounter).toBe(false);
  });

  it('the three kinds give three different slugs for one id', async () => {
    const seen: string[] = [];
    for (const kind of ['bridge', 'status', 'preview'] as const) {
      await render(props({ kind }));
      seen.push(latest().encounter.mapIdentity);
    }
    expect(new Set(seen).size).toBe(3);
    expect(seen).toEqual(['bridge.campaign_ship', 'status.campaign_ship', 'preview.campaign_ship']);
  });
});

describe('failure falls back to the 2D map (D-02, T-41-13)', () => {
  it('a lost context shows the fallback with one warn and releases the lease', async () => {
    await render(props());
    expect(liveCanvasCount()).toBe(1);
    await act(async () => latest().encounter.canvas.onContextLost());
    expect(fallback()).not.toBeNull();
    expect(view()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(0);
  });

  it('is not retried in a loop: a re-render keeps the fallback, a new mount tries again', async () => {
    await render(props());
    await act(async () => latest().encounter.canvas.onContextLost());
    await render(props({ label: 'again' }));
    expect(view()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    await act(async () => root.render(<div />));
    await act(async () => root.render(<ShipMapSurface {...props()} />));
    expect(view()).not.toBeNull();
  });

  it('onRenderError exists only with failure fallback-2d, and then shows the fallback', async () => {
    await render(props());
    expect(latest().encounter.canvas.onRenderError).toBeUndefined();
    await render(props({ behaviour: { failure: 'fallback-2d' } }));
    expect(typeof latest().encounter.canvas.onRenderError).toBe('function');
    await act(async () => latest().encounter.canvas.onRenderError());
    expect(fallback()).not.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(0);
  });

  it('a throw from the 3D tree shows the fallback with one warn and releases the lease', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.throwOnRender.on = true;
    await render(props());
    expect(fallback()).not.toBeNull();
    expect(view()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(0);
    error.mockRestore();
  });
});
