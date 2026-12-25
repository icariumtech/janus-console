/**
 * HologramErrorBoundary: HOLOGRAM SIGNAL LOST for everyone, the reload hint for the GM only, and a reset when
 * the key changes (Phase 38 plan 11, UI-SPEC Copywriting: Error state, E1). The boundary is rendered directly
 * with a throwing child: WebGL does not exist in jsdom.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { GM_HOLOGRAM_HINT, HologramErrorBoundary } from '../HologramCanvas';
import { ShipHologramView } from '../ShipHologramView';

const canvasProps = vi.hoisted(() => ({ last: null as null | Record<string, unknown> }));

vi.mock('../HologramCanvas', async (importActual) => {
  const actual = await importActual<typeof import('../HologramCanvas')>();
  return {
    ...actual,
    HologramCanvas: (props: Record<string, unknown>) => {
      canvasProps.last = props;
      return null;
    },
  };
});
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }: { children?: ReactNode }) => <div>{children}</div> }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, useProgress: () => ({ active: false, progress: 0 }) }));
vi.mock('../../maps/r3f/shared/PostProcessing', () => ({ PostProcessing: () => null }));
vi.mock('../ShipHologram', () => ({ ShipHologram: () => null }));

const HINT = 'Reload this display. If it happens again, the browser console has the error.';

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  vi.restoreAllMocks();
});

function Boom({ fail }: { fail: boolean }) {
  if (fail) throw new Error('generator exploded');
  return <div data-testid="child">fine</div>;
}

async function render(element: ReactNode): Promise<{ container: HTMLDivElement; root: Root }> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(element));
  return { container, root };
}

describe('HologramErrorBoundary', () => {
  it('shows HOLOGRAM SIGNAL LOST and no hint to a player, and logs the error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = await render(
      <HologramErrorBoundary resetKey="k1" isGM={false} gmHint={GM_HOLOGRAM_HINT}>
        <Boom fail />
      </HologramErrorBoundary>,
    );
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');
    expect(container.textContent).not.toContain('Reload this display');
    expect(container.querySelector('.ship-hologram-view__hint')).toBeNull();
    expect(spy.mock.calls.some((call) => call[0] === 'Ship hologram failed to load:')).toBe(true);
  });

  it('shows the hint under the heading to the GM and logs the error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = await render(
      <HologramErrorBoundary resetKey="k1" isGM gmHint={GM_HOLOGRAM_HINT}>
        <Boom fail />
      </HologramErrorBoundary>,
    );
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');
    const hint = container.querySelector('.ship-hologram-view__hint');
    expect(hint?.textContent).toBe(HINT);
    const heading = container.querySelector('.ship-hologram-view__status--error');
    expect(heading?.compareDocumentPosition(hint as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(spy.mock.calls.some((call) => call[0] === 'Ship hologram failed to load:')).toBe(true);
  });

  it('shows no hint line for the GM when no hint is given', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = await render(
      <HologramErrorBoundary resetKey="k1" isGM>
        <Boom fail />
      </HologramErrorBoundary>,
    );
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');
    expect(container.querySelector('.ship-hologram-view__hint')).toBeNull();
  });

  it('keeps showing the failure while the key is unchanged and renders the child again when it changes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, root } = await render(
      <HologramErrorBoundary resetKey="k1" isGM gmHint={GM_HOLOGRAM_HINT}>
        <Boom fail />
      </HologramErrorBoundary>,
    );
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');

    await act(async () =>
      root.render(
        <HologramErrorBoundary resetKey="k1" isGM gmHint={GM_HOLOGRAM_HINT}>
          <Boom fail={false} />
        </HologramErrorBoundary>,
      ),
    );
    expect(container.textContent).toContain('HOLOGRAM SIGNAL LOST');

    await act(async () =>
      root.render(
        <HologramErrorBoundary resetKey="k2" isGM gmHint={GM_HOLOGRAM_HINT}>
          <Boom fail={false} />
        </HologramErrorBoundary>,
      ),
    );
    expect(container.textContent).not.toContain('HOLOGRAM SIGNAL LOST');
    expect(container.querySelector('[data-testid="child"]')).not.toBeNull();
  });

  it('forwards isGM and the one hint constant from the glb view, so the glb path gets the hint too', async () => {
    await render(<ShipHologramView url="/x.glb" isGM label="X" />);
    expect(canvasProps.last).toMatchObject({ isGM: true, gmHint: HINT, resetKey: '/x.glb' });
    await render(<ShipHologramView url="/y.glb" label="Y" />);
    expect(canvasProps.last?.isGM ?? false).toBe(false);
    expect(canvasProps.last?.gmHint).toBe(HINT);
  });
});
