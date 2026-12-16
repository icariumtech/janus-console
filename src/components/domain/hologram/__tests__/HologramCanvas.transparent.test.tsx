/**
 * HologramCanvas Phase 41 options (plan 02): `transparent` (S2: alpha canvas, no background, bloom off, a
 * transparent wrapper), `contextGuard` (mounts the guard only when given) and `onRenderError` (a surface falls back
 * to its 2D map). The default must stay the Phase 38 canvas. Canvas, drei, post-processing and the guard are mocked.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { HologramCanvas } from '../HologramCanvas';

const captured = vi.hoisted(() => ({
  canvas: null as null | Record<string, unknown>,
  post: null as null | Record<string, unknown>,
  guard: null as null | Record<string, unknown>,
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
    return null;
  },
}));
vi.mock('../../ship3d/surface/ContextGuard', () => ({
  ContextGuard: (props: Record<string, unknown>) => {
    captured.guard = props;
    return <div data-testid="guard" />;
  },
}));

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  captured.canvas = null;
  captured.post = null;
  captured.guard = null;
  // The mocked Canvas puts R3F elements such as <color> in the DOM tree, and the boundary logs a caught error.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  vi.restoreAllMocks();
});

async function render(element: ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(element));
  return { container, root };
}

const content = <group />;

describe('HologramCanvas default (no Phase 41 options)', () => {
  it('keeps the opaque canvas: alpha false, a black background element, bloom per the existing rule, no guard', async () => {
    const { container } = await render(<HologramCanvas resetKey="k">{content}</HologramCanvas>);
    const gl = captured.canvas?.gl as { antialias?: boolean; alpha?: boolean };
    expect(gl.antialias).toBe(true);
    expect(gl.alpha).toBe(false);
    expect(container.querySelector('color')).not.toBeNull();
    expect(captured.post?.enabled).toBe(true);
    expect(container.querySelector('.ship-hologram-view--transparent')).toBeNull();
    expect(container.querySelector('[data-testid="guard"]')).toBeNull();
    expect(captured.guard).toBeNull();
  });
});

describe('HologramCanvas transparent', () => {
  it('uses an alpha canvas with no background element and a transparent wrapper class', async () => {
    const { container } = await render(
      <HologramCanvas resetKey="k" transparent>
        {content}
      </HologramCanvas>,
    );
    const gl = captured.canvas?.gl as { antialias?: boolean; alpha?: boolean };
    expect(gl.antialias).toBe(true);
    expect(gl.alpha).toBe(true);
    expect(container.querySelector('color')).toBeNull();
    expect(container.querySelector('.ship-hologram-view')?.classList.contains('ship-hologram-view--transparent')).toBe(true);
  });

  it('forces bloom off even when bloom is true', async () => {
    await render(
      <HologramCanvas resetKey="k" transparent bloom>
        {content}
      </HologramCanvas>,
    );
    expect(captured.post?.enabled).toBe(false);
  });
});

describe('HologramCanvas contextGuard', () => {
  it('mounts the guard with the given onLost', async () => {
    const onLost = vi.fn();
    const { container } = await render(
      <HologramCanvas resetKey="k" contextGuard={{ onLost }}>
        {content}
      </HologramCanvas>,
    );
    expect(container.querySelector('[data-testid="guard"]')).not.toBeNull();
    expect(captured.guard?.onLost).toBe(onLost);
  });
});

describe('HologramCanvas onRenderError', () => {
  function Bomb({ armed }: { armed: boolean }) {
    if (armed) throw new Error('boom');
    return <span data-testid="ok" />;
  }

  it('runs once when a child throws, and shows the signal-lost heading', async () => {
    const onRenderError = vi.fn();
    const { container } = await render(
      <HologramCanvas resetKey="k" onRenderError={onRenderError}>
        <Bomb armed />
      </HologramCanvas>,
    );
    expect(onRenderError).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');
  });

  it('still clears the boundary when resetKey changes after a failure', async () => {
    const onRenderError = vi.fn();
    const { container, root } = await render(
      <HologramCanvas resetKey="a" onRenderError={onRenderError}>
        <Bomb armed />
      </HologramCanvas>,
    );
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');
    await act(async () =>
      root.render(
        <HologramCanvas resetKey="b" onRenderError={onRenderError}>
          <Bomb armed={false} />
        </HologramCanvas>,
      ),
    );
    expect(container.querySelector('[data-testid="ok"]')).not.toBeNull();
    expect(container.textContent).not.toContain('HOLOGRAM SIGNAL LOST');
    expect(onRenderError).toHaveBeenCalledTimes(1);
  });
});
