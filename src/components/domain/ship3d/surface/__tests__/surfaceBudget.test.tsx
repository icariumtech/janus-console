/**
 * Phase 41 plan 08 (SURF-04, D-01, D-02, UI-SPEC Open Item 12): the page-level WebGL context budget across surfaces,
 * with the real lease module, the real `ShipMapSurface` and the real occupancy hook. WebGL does not exist in jsdom,
 * so `Ship3DView` is a stub that records its props and the star maps are small stand-ins that count one canvas each
 * through `useCanvasOccupancy`. Fake timers are installed and never advanced: a release that waited for a timer (the
 * 500 ms R3F teardown) would leave the count high and fail here.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import type { ShipDeckData } from '@/types/gmConsole';
import type { ViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';
import { liveCanvasCount, MAX_LIVE_CANVASES, occupyLease, type LeaseHandle } from '../webglLease';
import { useCanvasOccupancy } from '../useWebGLLease';
import { shipSceneInput } from '../../scene/shipSceneInput';
import { ShipMapSurface, type ShipMapSurfaceProps, type ShipSurfaceKind } from '../../ShipMapSurface';

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  // Every prop set the Ship3DView stub received, newest last.
  views: [] as { encounter?: any }[],
}));

vi.mock('../../Ship3DView', () => ({
  Ship3DView: (props: (typeof h.views)[number]) => {
    h.views.push(props);
    return <div data-testid="ship3d" />;
  },
}));

function payloadDeck(): ShipDeckData {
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
      rooms: [{ id: 'bridge', name: 'BRIDGE', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
      doors: [],
    },
    current_deck_id: 'lower',
    slug: 'deckplan',
    model_settings: { grid_center: [2, 2] as [number, number], accents: {} },
  };
}

const ORIENTATION: ViewOrientation = { projection: 'iso', rotationOffset: 90 };

function surfaceProps(kind: ShipSurfaceKind = 'bridge'): ShipMapSurfaceProps {
  return {
    dev3d: true,
    input: shipSceneInput(payloadDeck()),
    isGM: kind !== 'status',
    fallback: <div data-testid="map-2d" />,
    kind,
    mapId: 'campaign_ship',
    activeDeckId: 'lower',
    orientation: ORIENTATION,
  };
}

/** A star map or tactical map stand-in: one canvas counted toward the cap, never refused. */
function CanvasStub({ name }: { name: string }) {
  useCanvasOccupancy(true);
  return <div data-testid={name} />;
}

interface Mounted {
  root: Root;
  container: HTMLDivElement;
  unmount: () => Promise<void>;
}

let mounted: Mounted[] = [];
const held: LeaseHandle[] = [];
let warn: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  h.views.length = 0;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.useFakeTimers();
});

afterEach(async () => {
  for (const m of mounted) await m.unmount();
  mounted = [];
  while (held.length) held.pop()?.release();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function mount(element: ReactNode): Promise<Mounted> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  let gone = false;
  const entry: Mounted = {
    root,
    container,
    async unmount() {
      if (gone) return;
      gone = true;
      await act(async () => root.unmount());
      container.remove();
    },
  };
  mounted.push(entry);
  await act(async () => root.render(element));
  return entry;
}

const surface = (kind: ShipSurfaceKind = 'bridge') => <ShipMapSurface {...surfaceProps(kind)} />;
const has = (m: Mounted, id: string) => m.container.querySelector(`[data-testid="${id}"]`) !== null;
const latest = () => h.views[h.views.length - 1];

describe('the live canvas count across mounts and unmounts (D-01, D-02)', () => {
  it('returns to zero after every unmount of a surface, with the timers frozen, and never exceeds one in a cycle', async () => {
    let peak = 0;
    for (let cycle = 0; cycle < 20; cycle += 1) {
      const m = await mount(surface('bridge'));
      expect(has(m, 'ship3d'), `cycle ${cycle} renders the 3D branch`).toBe(true);
      peak = Math.max(peak, liveCanvasCount());
      await m.unmount();
      expect(liveCanvasCount(), `cycle ${cycle} released synchronously`).toBe(0);
    }
    expect(peak).toBe(1);
  });

  it('counts the GM ENCOUNTER combination: the tactical canvas plus the preview reads 2, closing each steps down', async () => {
    const tactical = await mount(<CanvasStub name="tactical" />);
    expect(liveCanvasCount()).toBe(1);
    const preview = await mount(surface('preview'));
    expect(has(preview, 'ship3d')).toBe(true);
    expect(liveCanvasCount()).toBe(2);
    await preview.unmount();
    expect(liveCanvasCount()).toBe(1);
    await tactical.unmount();
    expect(liveCanvasCount()).toBe(0);
  });

  it('never reads above 2 across a 20 cycle tab switch between a status surface and a star map', async () => {
    // One page-level canvas stays up; the STATUS surface and the star map take turns beside it.
    const resident = await mount(<CanvasStub name="resident" />);
    const tabs = await mount(surface('status'));
    let peak = liveCanvasCount();
    for (let cycle = 0; cycle < 20; cycle += 1) {
      await act(async () => tabs.root.render(cycle % 2 === 0 ? <CanvasStub name="star" /> : surface('status')));
      peak = Math.max(peak, liveCanvasCount());
      expect(liveCanvasCount(), `cycle ${cycle}`).toBe(2);
    }
    expect(peak).toBe(2);
    await tabs.unmount();
    await resident.unmount();
    expect(liveCanvasCount()).toBe(0);
  });

  it('counts a star-map transition holding two canvases plus one surface as 3 and refuses a fourth surface', async () => {
    const outgoing = await mount(<CanvasStub name="star-out" />);
    const incoming = await mount(<CanvasStub name="star-in" />);
    const first = await mount(surface('status'));
    expect(has(first, 'ship3d')).toBe(true);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES);

    const fourth = await mount(surface('bridge'));
    expect(has(fourth, 'map-2d')).toBe(true);
    expect(has(fourth, 'ship3d')).toBe(false);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES);

    await outgoing.unmount();
    await incoming.unmount();
    await first.unmount();
    await fourth.unmount();
    expect(liveCanvasCount()).toBe(0);
  });
});

describe('a surface with no free lease (UI-SPEC Open Item 12)', () => {
  it('shows the 2D map with exactly one console.warn and takes no lease, then is granted on the next mount after a lease frees', async () => {
    for (let i = 0; i < MAX_LIVE_CANVASES; i += 1) held.push(occupyLease());
    const refused = await mount(surface('bridge'));
    expect(has(refused, 'map-2d')).toBe(true);
    expect(has(refused, 'ship3d')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES);

    // No retry loop: a lease freed while this mount stays up does not flip it to 3D by itself.
    held.pop()?.release();
    await act(async () => refused.root.render(surface('bridge')));
    expect(has(refused, 'ship3d'), 'the retry waits for the next mount').toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    await refused.unmount();

    const retried = await mount(surface('bridge'));
    expect(has(retried, 'ship3d')).toBe(true);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES);
  });
});

describe('a lost WebGL context on one surface', () => {
  it('shows its 2D map, frees its lease, and the next mount of that surface is granted', async () => {
    const first = await mount(surface('status'));
    expect(liveCanvasCount()).toBe(1);
    await act(async () => latest().encounter.canvas.onContextLost());
    expect(has(first, 'map-2d')).toBe(true);
    expect(has(first, 'ship3d')).toBe(false);
    expect(liveCanvasCount()).toBe(0);
    await first.unmount();

    const next = await mount(surface('status'));
    expect(has(next, 'ship3d')).toBe(true);
    expect(liveCanvasCount()).toBe(1);
  });
});
