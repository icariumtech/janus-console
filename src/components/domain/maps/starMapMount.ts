/**
 * Mount rules and bounded camera retry for the three star maps (Phase 41, D-01, D-02).
 * Skeleton: the real rules land with the GREEN commit.
 */
import type { MapViewMode, TransitionState } from '@/stores/sceneStore';

export interface ApplyWhenMountedOptions {
  timeoutMs?: number;
  now?: () => number;
  requestFrame?: (cb: () => void) => number;
  cancelFrame?: (handle: number) => void;
}

export function shouldMountGalaxyMap(_mode: MapViewMode, _transition: TransitionState): boolean {
  return false;
}

export function shouldMountSystemMap(_mode: MapViewMode, _transition: TransitionState): boolean {
  return false;
}

export function shouldMountOrbitMap(_mode: MapViewMode, _transition: TransitionState): boolean {
  return false;
}

export function applyWhenMounted(_fn: () => boolean, _options: ApplyWhenMountedOptions = {}): () => void {
  return () => {};
}
