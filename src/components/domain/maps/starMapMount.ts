/**
 * Mount rules and bounded camera retry for the three star maps (Phase 41, D-01, D-02).
 *
 * Only the active mode keeps a star-map canvas (each is a WebGL context). A map whose transition is not idle stays
 * mounted so its fade can finish, then unmounts, so at most two maps exist at once and only during a transition.
 * Plain module: no React or R3F imports, so it is unit-testable without a renderer.
 */
import type { MapViewMode, TransitionState } from '@/stores/sceneStore';

export const APPLY_WHEN_MOUNTED_TIMEOUT_MS = 1500;

export interface ApplyWhenMountedOptions {
  /** Give up after this long without a true result. */
  timeoutMs?: number;
  now?: () => number;
  requestFrame?: (cb: () => void) => number;
  cancelFrame?: (handle: number) => void;
}

/** The galaxy map mounts in galaxy mode, or while its own transition runs in another mode. */
export function shouldMountGalaxyMap(mode: MapViewMode, transition: TransitionState): boolean {
  return mode === 'galaxy' || transition !== 'idle';
}

/** The system map mounts in system mode, or while its own transition runs in another mode. */
export function shouldMountSystemMap(mode: MapViewMode, transition: TransitionState): boolean {
  return mode === 'system' || transition !== 'idle';
}

/** The orbit map mounts in orbit mode, or while its own transition runs in another mode. */
export function shouldMountOrbitMap(mode: MapViewMode, transition: TransitionState): boolean {
  return mode === 'orbit' || transition !== 'idle';
}

/**
 * Calls `fn` on each animation frame until it returns true, the timeout passes, or the returned cancel function
 * runs. `fn` returns false while the map scene it targets does not exist yet (a freshly mounted map). The first call
 * is on the next frame, never synchronous. A throwing `fn` is logged once and ends the loop; nothing here throws.
 */
export function applyWhenMounted(fn: () => boolean, options: ApplyWhenMountedOptions = {}): () => void {
  const {
    timeoutMs = APPLY_WHEN_MOUNTED_TIMEOUT_MS,
    now = () => performance.now(),
    requestFrame = (cb) => requestAnimationFrame(cb),
    cancelFrame = (handle) => cancelAnimationFrame(handle),
  } = options;
  const start = now();
  let cancelled = false;
  let handle: number | null = null;

  const tick = () => {
    handle = null;
    if (cancelled) return;
    try {
      if (fn()) return;
    } catch (err) {
      console.error('applyWhenMounted: camera focus failed', err);
      return;
    }
    if (now() - start >= timeoutMs) return;
    handle = requestFrame(tick);
  };

  handle = requestFrame(tick);
  return () => {
    cancelled = true;
    if (handle !== null) cancelFrame(handle);
    handle = null;
  };
}
