/**
 * WebGL context lease counter (Phase 41, SURF-04, D-01, D-02). iPad and phone browsers hold a handful of live
 * WebGL contexts per page and drop the oldest past that, so every 3D map surface takes a lease before it mounts a
 * Canvas. The cap is module scoped: one count per page, shared by the ship surfaces and the star maps.
 */

/** The most canvases the page keeps live at once. */
export const MAX_LIVE_CANVASES = 3;

export interface LeaseHandle {
  /** Idempotent: a second call does nothing. */
  release(): void;
}

let live = 0;

function lease(): LeaseHandle {
  live += 1;
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      live -= 1;
    },
  };
}

/** A lease for one canvas, or null at the cap (the caller shows its 2D map instead). */
export function takeLease(): LeaseHandle | null {
  return live >= MAX_LIVE_CANVASES ? null : lease();
}

/** A lease that always succeeds and still counts toward the cap: star maps are counted, never refused. */
export function occupyLease(): LeaseHandle {
  return lease();
}

export function liveCanvasCount(): number {
  return live;
}
