/**
 * React bindings for the WebGL lease counter (Phase 41, D-01, D-02). The lease is taken in a layout effect and
 * released in its cleanup, never during render or in a state initialiser: StrictMode runs those twice and would
 * leak a lease.
 */
import { useLayoutEffect, useState } from 'react';
import { occupyLease, takeLease } from './webglLease';

export type LeaseState = 'pending' | 'granted' | 'refused';

/**
 * Takes a canvas lease while `enabled`. 'granted' means the surface may mount its Canvas; 'refused' means the cap
 * is full and the surface shows its 2D map (one console.warn). Going disabled or unmounting releases the lease.
 */
export function useWebGLLease(enabled: boolean): LeaseState {
  const [state, setState] = useState<LeaseState>('pending');
  useLayoutEffect(() => {
    if (!enabled) {
      setState('pending');
      return undefined;
    }
    const handle = takeLease();
    if (!handle) {
      console.warn('WebGL canvas budget full: showing the 2D map for this surface.');
      setState('refused');
      return undefined;
    }
    setState('granted');
    return () => handle.release();
  }, [enabled]);
  return state;
}

/** Counts a canvas this component mounts itself (the star maps) toward the cap; never refuses. */
export function useCanvasOccupancy(enabled: boolean): void {
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const handle = occupyLease();
    return () => handle.release();
  }, [enabled]);
}
