/**
 * useCoarsePointer: true while the primary pointer is coarse (a finger, not a mouse). Drives the phone DPR cap
 * of HologramCanvas (Phase 39, D-12). False when `matchMedia` does not exist (SSR, jsdom, embedded webviews).
 * Follows the query live, so a tablet docked to a mouse drops back to the fine-pointer budget.
 */
import { useEffect, useState } from 'react';

const QUERY = '(pointer: coarse)';

function readCoarse(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

/** `enabled` false skips the listener entirely (callers that do not use the phone profile). */
export function useCoarsePointer(enabled = true): boolean {
  const [coarse, setCoarse] = useState(() => enabled && readCoarse());

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setCoarse(false);
      return undefined;
    }
    const list = window.matchMedia(QUERY);
    setCoarse(list.matches);
    const onChange = (event: { matches: boolean }) => setCoarse(event.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [enabled]);

  return coarse;
}
