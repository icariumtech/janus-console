/**
 * HologramCanvas phoneBudget profile (Phase 39 plan 08, D-12, D-13, Pitfall 8 and 11): coarse-pointer DPR cap,
 * demand frame loop, canvas-only touch-action, and the degrade ladder wiring. The default (no opt-in) props must
 * be exactly the Phase 38 canvas. The Canvas, drei, post-processing and the monitor are mocked: no WebGL in jsdom.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { HologramCanvas } from '../HologramCanvas';
import { useCoarsePointer } from '../useCoarsePointer';

const captured = vi.hoisted(() => ({
  canvas: null as null | Record<string, unknown>,
  post: null as null | Record<string, unknown>,
  postBlooms: [] as unknown[],
  onStage: null as null | ((stage: string) => void),
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: (props: Record<string, unknown> & { children?: ReactNode }) => {
    captured.canvas = props;
    return <div data-testid="canvas">{props.children}</div>;
  },
}));
vi.mock('@react-three/drei', () => ({
  OrbitControls: () => <div data-testid="orbit" />,
  useProgress: () => ({ active: false, progress: 0 }),
}));
vi.mock('../../maps/r3f/shared/PostProcessing', () => ({
  PostProcessing: (props: Record<string, unknown>) => {
    captured.post = props;
    captured.postBlooms.push(props.bloom);
    return null;
  },
}));
vi.mock('../../ship3d/camera/DegradeMonitor', () => ({
  DegradeMonitor: ({ onStage }: { onStage: (stage: string) => void }) => {
    captured.onStage = onStage;
    return <div data-testid="monitor" />;
  },
}));

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  captured.canvas = null;
  captured.post = null;
  captured.postBlooms = [];
  captured.onStage = null;
  // The mocked Canvas puts R3F elements such as <color> in the DOM tree; react-dom complains about them.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubPointer(coarse: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' ? coarse : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

async function render(element: ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(element));
  return { container, root };
}

const content = <group />;

describe('HologramCanvas default (no phoneBudget)', () => {
  it('keeps the Phase 38 canvas: dpr [1, 2], always-on loop, no onCreated, the same camera and the default orbit controls', async () => {
    stubPointer(true);
    const { container } = await render(
      <HologramCanvas resetKey="k">{content}</HologramCanvas>,
    );
    expect(captured.canvas?.dpr).toEqual([1, 2]);
    expect('frameloop' in (captured.canvas ?? {})).toBe(false);
    expect(captured.canvas?.onCreated).toBeUndefined();
    expect(captured.canvas?.camera).toEqual({ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 });
    expect(container.querySelector('[data-testid="orbit"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="monitor"]')).toBeNull();
    expect(captured.post?.enabled).toBe(true);
  });
});

describe('HologramCanvas phoneBudget', () => {
  it('coarse pointer: dpr [1, 1.5] and a demand frame loop', async () => {
    stubPointer(true);
    await render(<HologramCanvas resetKey="k" phoneBudget>{content}</HologramCanvas>);
    expect(captured.canvas?.dpr).toEqual([1, 1.5]);
    expect(captured.canvas?.frameloop).toBe('demand');
  });

  it('fine pointer: dpr [1, 2] and a demand frame loop', async () => {
    stubPointer(false);
    await render(<HologramCanvas resetKey="k" phoneBudget>{content}</HologramCanvas>);
    expect(captured.canvas?.dpr).toEqual([1, 2]);
    expect(captured.canvas?.frameloop).toBe('demand');
  });

  it('sets touch-action none on the canvas element only, from onCreated', async () => {
    stubPointer(true);
    await render(<HologramCanvas resetKey="k" phoneBudget>{content}</HologramCanvas>);
    const domElement = document.createElement('canvas');
    expect(typeof captured.canvas?.onCreated).toBe('function');
    (captured.canvas?.onCreated as (state: unknown) => void)({ gl: { domElement } });
    expect(domElement.style.touchAction).toBe('none');
    expect((captured.canvas?.style as { touchAction?: string } | undefined)?.touchAction).toBeUndefined();
    // Vitest does not load CSS through an import, so read the stylesheet from disk.
    const cssText = readFileSync(resolve(process.cwd(), 'src/components/domain/hologram/ShipHologramView.css'), 'utf8');
    expect(cssText.length).toBeGreaterThan(100);
    expect(cssText.includes('touch-action')).toBe(false);
  });

  it('degrades dpr to 1 at the dpr1 stage and turns bloom off at the bloomOff stage, with the bloom config identity kept', async () => {
    stubPointer(false);
    await render(<HologramCanvas resetKey="k" phoneBudget>{content}</HologramCanvas>);
    expect(captured.post?.enabled).toBe(true);
    const bloom = captured.post?.bloom;

    await act(async () => captured.onStage?.('dpr1'));
    expect(captured.canvas?.dpr).toBe(1);
    expect(captured.post?.enabled).toBe(true);

    await act(async () => captured.onStage?.('bloomOff'));
    expect(captured.canvas?.dpr).toBe(1);
    expect(captured.post?.enabled).toBe(false);
    expect(captured.post?.bloom).toBe(bloom);
    expect(captured.postBlooms.every((b) => b === bloom)).toBe(true);
  });

  it('keeps a caller bloom=false off whatever the stage', async () => {
    stubPointer(false);
    await render(<HologramCanvas resetKey="k" phoneBudget bloom={false}>{content}</HologramCanvas>);
    expect(captured.post?.enabled).toBe(false);
  });
});

describe('useCoarsePointer', () => {
  function Probe() {
    return <span data-testid="p">{String(useCoarsePointer())}</span>;
  }

  it('is false when matchMedia is missing', async () => {
    vi.stubGlobal('matchMedia', undefined);
    const { container } = await render(<Probe />);
    expect(container.textContent).toBe('false');
  });

  it('tracks a media query change event', async () => {
    let listener: ((event: { matches: boolean }) => void) | null = null;
    const list = {
      matches: false,
      media: '(pointer: coarse)',
      addEventListener: (_type: string, fn: (event: { matches: boolean }) => void) => {
        listener = fn;
      },
      removeEventListener: () => {},
    };
    vi.stubGlobal('matchMedia', () => list);
    const { container } = await render(<Probe />);
    expect(container.textContent).toBe('false');
    await act(async () => {
      list.matches = true;
      listener?.({ matches: true });
    });
    expect(container.textContent).toBe('true');
  });
});
