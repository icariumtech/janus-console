/** useWebGLLease and useCanvasOccupancy (Phase 41, SURF-04, D-02): acquire in a layout effect, release in cleanup. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, StrictMode, type ReactNode } from 'react';
import { liveCanvasCount, MAX_LIVE_CANVASES, takeLease, type LeaseHandle } from '../webglLease';
import { useCanvasOccupancy, useWebGLLease } from '../useWebGLLease';

let mounted: { root: Root; container: HTMLDivElement }[] = [];
const filler: LeaseHandle[] = [];
let warn: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  while (filler.length) filler.pop()?.release();
  vi.restoreAllMocks();
});

function fillCap() {
  for (let i = 0; i < MAX_LIVE_CANVASES; i += 1) {
    const handle = takeLease();
    if (handle) filler.push(handle);
  }
}

async function render(element: ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(element));
  return { container, root };
}

function Lease({ enabled }: { enabled: boolean }) {
  return <span data-testid="state">{useWebGLLease(enabled)}</span>;
}

function Occupant({ enabled }: { enabled: boolean }) {
  useCanvasOccupancy(enabled);
  return null;
}

describe('useWebGLLease', () => {
  it('reports granted and holds one lease while enabled', async () => {
    const { container } = await render(<Lease enabled />);
    expect(container.textContent).toBe('granted');
    expect(liveCanvasCount()).toBe(1);
  });

  it('reports refused with exactly one console.warn when the cap is full', async () => {
    fillCap();
    const { container } = await render(<Lease enabled />);
    expect(container.textContent).toBe('refused');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES);
  });

  it('stays pending and holds nothing while disabled, and releases when toggled off', async () => {
    const { container, root } = await render(<Lease enabled={false} />);
    expect(container.textContent).toBe('pending');
    expect(liveCanvasCount()).toBe(0);
    await act(async () => root.render(<Lease enabled />));
    expect(liveCanvasCount()).toBe(1);
    await act(async () => root.render(<Lease enabled={false} />));
    expect(liveCanvasCount()).toBe(0);
    expect(container.textContent).toBe('pending');
  });

  it('releases on unmount', async () => {
    const { root } = await render(<Lease enabled />);
    expect(liveCanvasCount()).toBe(1);
    await act(async () => root.unmount());
    mounted = [];
    expect(liveCanvasCount()).toBe(0);
  });

  it('holds exactly one lease under StrictMode, not two', async () => {
    const { container } = await render(
      <StrictMode>
        <Lease enabled />
      </StrictMode>,
    );
    expect(container.textContent).toBe('granted');
    expect(liveCanvasCount()).toBe(1);
  });
});

describe('useCanvasOccupancy', () => {
  it('counts while mounted and releases on unmount', async () => {
    const { root } = await render(<Occupant enabled />);
    expect(liveCanvasCount()).toBe(1);
    await act(async () => root.unmount());
    mounted = [];
    expect(liveCanvasCount()).toBe(0);
  });

  it('counts even when the cap is already full, and never warns', async () => {
    fillCap();
    await render(<Occupant enabled />);
    expect(liveCanvasCount()).toBe(MAX_LIVE_CANVASES + 1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('counts nothing while disabled', async () => {
    await render(<Occupant enabled={false} />);
    expect(liveCanvasCount()).toBe(0);
  });
});
