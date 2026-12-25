/**
 * DegradeMonitor (Phase 39 plan 08, D-13): feeds R3F frame deltas to the one-way degrade ladder and reports a
 * stage only when it changes. R3F useFrame is mocked to capture the callback; no WebGL in jsdom.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { DegradeMonitor } from '../DegradeMonitor';

const frame = vi.hoisted(() => ({ cb: null as null | ((state: unknown, delta: number) => void) }));
vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: unknown, delta: number) => void) => {
    frame.cb = cb;
  },
}));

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
  frame.cb = null;
});

async function mount(onStage: (stage: string) => void) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<DegradeMonitor onStage={onStage} />));
}

/** Feed `ms` of rendered time in 40 ms frames (25 fps: slow). R3F deltas are in seconds. */
function feed(ms: number) {
  for (let t = 0; t < ms; t += 40) frame.cb?.({}, 0.04);
}

describe('DegradeMonitor', () => {
  it('reports dpr1 after a slow window, then bloomOff after another, and never an earlier stage', async () => {
    const onStage = vi.fn();
    await mount(onStage);
    expect(onStage).not.toHaveBeenCalled();

    feed(3000);
    expect(onStage.mock.calls).toEqual([['dpr1']]);

    feed(3000);
    expect(onStage.mock.calls).toEqual([['dpr1'], ['bloomOff']]);

    feed(9000);
    expect(onStage.mock.calls).toEqual([['dpr1'], ['bloomOff']]);
  });

  it('reports nothing for fast frames', async () => {
    const onStage = vi.fn();
    await mount(onStage);
    for (let t = 0; t < 9000; t += 16) frame.cb?.({}, 0.016);
    expect(onStage).not.toHaveBeenCalled();
  });

  it('ignores the idle gap between demanded frames', async () => {
    const onStage = vi.fn();
    await mount(onStage);
    for (let i = 0; i < 40; i += 1) frame.cb?.({}, 5);
    expect(onStage).not.toHaveBeenCalled();
  });

  it('renders nothing', async () => {
    const onStage = vi.fn();
    await mount(onStage);
    expect(mounted[0].container.innerHTML).toBe('');
  });
});
