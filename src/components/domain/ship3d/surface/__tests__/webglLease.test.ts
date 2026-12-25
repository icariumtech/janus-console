/** webglLease (Phase 41, SURF-04): the cap, the idempotent release, and the always-counting occupyLease. */
import { afterEach, describe, expect, it } from 'vitest';
import { liveCanvasCount, MAX_LIVE_CANVASES, occupyLease, takeLease, type LeaseHandle } from '../webglLease';

const held: LeaseHandle[] = [];

function take(): LeaseHandle | null {
  const handle = takeLease();
  if (handle) held.push(handle);
  return handle;
}

afterEach(() => {
  // A failing test must not leak a lease into the next one.
  while (held.length) held.pop()?.release();
});

describe('webglLease', () => {
  it('caps live canvases at 3: the fourth takeLease returns null', () => {
    expect(MAX_LIVE_CANVASES).toBe(3);
    expect(take()).not.toBeNull();
    expect(take()).not.toBeNull();
    expect(take()).not.toBeNull();
    expect(take()).toBeNull();
    expect(liveCanvasCount()).toBe(3);
  });

  it('lets the next takeLease succeed once a handle is released', () => {
    const handles = [take(), take(), take()];
    expect(take()).toBeNull();
    handles[1]?.release();
    expect(take()).not.toBeNull();
    expect(liveCanvasCount()).toBe(3);
  });

  it('lowers the count once when release is called twice on one handle', () => {
    const a = take();
    take();
    a?.release();
    a?.release();
    expect(liveCanvasCount()).toBe(1);
  });

  it('occupyLease succeeds past the cap and still counts, after which takeLease returns null', () => {
    take();
    take();
    take();
    const star = occupyLease();
    held.push(star);
    expect(liveCanvasCount()).toBe(4);
    expect(takeLease()).toBeNull();
    star.release();
    expect(liveCanvasCount()).toBe(3);
  });

  it('starts every test at zero', () => {
    expect(liveCanvasCount()).toBe(0);
  });
});
