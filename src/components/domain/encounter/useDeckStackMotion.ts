/**
 * useDeckStackMotion — applies the GSAP-owned rest state of the stacked-deck
 * layers (Phase 35: D-02, D-09, D-13, D-16).
 *
 * GSAP is the sole owner of each layer wrapper's y translation and opacity;
 * React never sets either as a prop or attribute on a wrapper (research P6), so
 * the two can never fight over the same property. This hook writes the rest
 * values (`restValues(slot, stepY)`) to the registered DOM elements with
 * `gsap.set` in a layout effect, i.e. before the first paint of a commit that
 * mounted or re-slotted a layer. No React state is involved.
 *
 * When the stack stops being drawn (top-down projection or no ghosts) the
 * values are cleared from the elements that remain, so a single-deck render
 * carries no inline transform or opacity (D-13). The slide animation between
 * rest states is added by plan 35-09.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { restValues, type StackLayer } from './geometry/deckStack';

interface UseDeckStackMotionArgs {
  /** True while ghosts are mounted (iso with at least one neighbouring deck). */
  enabled: boolean;
  /** Every drawn layer, the active deck included (slot 0). */
  layers: StackLayer[];
  /** Vertical distance between adjacent layers in SVG pixels. */
  stepY: number;
  /** Registry of layer wrapper elements by deck id (maintained by the renderer). */
  layerEls: RefObject<Map<string, SVGGElement>>;
}

export function useDeckStackMotion({ enabled, layers, stepY, layerEls }: UseDeckStackMotionArgs): void {
  const wasEnabledRef = useRef(false);
  const layersKey = layers.map((l) => `${l.deckId}:${l.slot}`).join('|');

  useLayoutEffect(() => {
    const els = layerEls.current;
    if (enabled) {
      for (const { deckId, slot } of layers) {
        const el = els.get(deckId);
        if (el) gsap.set(el, restValues(slot, stepY));
      }
    } else if (wasEnabledRef.current) {
      // Clear only when the stack unmounts, never while ghosts are mounted.
      for (const el of els.values()) gsap.set(el, { clearProps: 'transform,opacity' });
    }
    wasEnabledRef.current = enabled;
    // `layers` is represented by `layersKey`; the array identity changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, layersKey, stepY, layerEls]);
}
