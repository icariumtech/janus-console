/** ContextGuard (Phase 41, SURF-04, D-02): synchronous context release and the context-lost signal. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { ContextGuard } from '../ContextGuard';

const fake = vi.hoisted(() => ({
  gl: null as null | { domElement: EventTarget; forceContextLoss: ReturnType<typeof vi.fn> },
}));

vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: unknown) => unknown) => selector({ gl: fake.gl }),
}));

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  fake.gl = { domElement: new EventTarget(), forceContextLoss: vi.fn() };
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

async function mountGuard(onLost: () => void) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<ContextGuard onLost={onLost} />));
  return root;
}

describe('ContextGuard', () => {
  it('calls forceContextLoss once on unmount, before the 500 ms R3F release could run', async () => {
    const root = await mountGuard(() => {});
    await act(async () => root.unmount());
    expect(fake.gl?.forceContextLoss).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(fake.gl?.forceContextLoss).toHaveBeenCalledTimes(1);
  });

  it('swallows a throw from forceContextLoss', async () => {
    const root = await mountGuard(() => {});
    fake.gl?.forceContextLoss.mockImplementation(() => {
      throw new Error('context already lost');
    });
    await expect(act(async () => root.unmount())).resolves.not.toThrow();
    expect(fake.gl?.forceContextLoss).toHaveBeenCalledTimes(1);
  });

  it('does not call onLost for a context-lost event after unmount', async () => {
    const onLost = vi.fn();
    const root = await mountGuard(onLost);
    const element = fake.gl?.domElement as EventTarget;
    await act(async () => root.unmount());
    element.dispatchEvent(new Event('webglcontextlost'));
    expect(onLost).not.toHaveBeenCalled();
  });

  it('calls onLost for each context-lost event while mounted (no dedupe)', async () => {
    const onLost = vi.fn();
    await mountGuard(onLost);
    fake.gl?.domElement.dispatchEvent(new Event('webglcontextlost'));
    fake.gl?.domElement.dispatchEvent(new Event('webglcontextlost'));
    expect(onLost).toHaveBeenCalledTimes(2);
  });

  it('calls the latest onLost after a re-render without re-subscribing', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const root = await mountGuard(first);
    await act(async () => root.render(<ContextGuard onLost={second} />));
    fake.gl?.domElement.dispatchEvent(new Event('webglcontextlost'));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(fake.gl?.forceContextLoss).not.toHaveBeenCalled();
  });
});
