/**
 * Phase 41 plan 02 tracer (SURF-04, D-01, D-02): a leased HologramCanvas holds one lease while mounted, releases
 * the lease and calls gl.forceContextLoss synchronously on unmount (R3F's own release is 500 ms late), and reports
 * a lost context once. The Canvas, drei and post-processing are mocked: there is no WebGL in jsdom.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { HologramCanvas } from '../../../hologram/HologramCanvas';
import { liveCanvasCount } from '../webglLease';
import { useWebGLLease } from '../useWebGLLease';

const fake = vi.hoisted(() => ({
  gl: null as null | { domElement: EventTarget; forceContextLoss: ReturnType<typeof vi.fn> },
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: (props: { children?: ReactNode }) => <div data-testid="canvas">{props.children}</div>,
  useThree: (selector: (state: unknown) => unknown) => selector({ gl: fake.gl }),
}));
vi.mock('@react-three/drei', () => ({
  OrbitControls: () => null,
  useProgress: () => ({ active: false, progress: 0 }),
}));
vi.mock('../../../maps/r3f/shared/PostProcessing', () => ({ PostProcessing: () => null }));

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  fake.gl = { domElement: new EventTarget(), forceContextLoss: vi.fn() };
  // The mocked Canvas puts R3F elements such as <color> in the DOM tree; react-dom complains about them.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.useFakeTimers();
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Probe({ onLost }: { onLost: () => void }) {
  const lease = useWebGLLease(true);
  if (lease !== 'granted') return null;
  return (
    <HologramCanvas resetKey="k" contextGuard={{ onLost }}>
      <group />
    </HologramCanvas>
  );
}

async function mountProbe(onLost: () => void) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<Probe onLost={onLost} />));
  return root;
}

describe('a leased HologramCanvas', () => {
  it('holds exactly one lease while mounted', async () => {
    await mountProbe(() => {});
    expect(liveCanvasCount()).toBe(1);
  });

  it('releases its lease and its WebGL context synchronously on unmount, before any timer fires', async () => {
    const root = await mountProbe(() => {});
    expect(fake.gl?.forceContextLoss).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    // No timer has been advanced: R3F's own 500 ms release has not run.
    expect(fake.gl?.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(0);
  });

  it('calls onLost once when the canvas reports a lost WebGL context', async () => {
    const onLost = vi.fn();
    await mountProbe(onLost);
    fake.gl?.domElement.dispatchEvent(new Event('webglcontextlost'));
    expect(onLost).toHaveBeenCalledTimes(1);
  });
});
