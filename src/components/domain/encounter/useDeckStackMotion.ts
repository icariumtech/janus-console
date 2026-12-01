/**
 * useDeckStackMotion — owns the position and opacity of the stacked-deck layers
 * (Phase 35: D-02, D-09, D-10, D-11, D-13, D-16, D-22).
 *
 * GSAP is the sole writer of each layer wrapper's y translation and opacity; React
 * never sets either as a prop or attribute on a wrapper (research P6), so the two
 * can never fight over the same property. No React state is set inside a tween. The one
 * per-frame hook is the shaft overlay's `onFrame` (Phase 36, D-14): the slide timeline's own
 * proxy tween calls it with the layers' values at the same eased progress as the wrapper
 * tweens, so the shaft columns ride the stack. It runs only while a slide runs, sets no
 * React state, and every settle calls it once with the rest values.
 *
 * Two outcomes for every change of the layer set or the displayed orientation:
 *  - slide: an iso deck switch inside one location at normal motion (decided by
 *    `planDeckSwitch`, which has no viewer input, D-11). The whole slide is planned
 *    by `planStackTween` from the wrappers' LIVE y and opacity (gsap.getProperty),
 *    not from the last requested deck, and runs as one GSAP timeline.
 *    Layers that leave the +/-2 window stay mounted as exiting layers until the
 *    timeline completes.
 *  - settle: anything else (cut, reduced motion, rotation, projection, location,
 *    data refresh). The timeline is killed, rest values are written at once and the
 *    exiting layers are dropped.
 *
 * The exit set is derived state: it is computed during render, so the exiting
 * wrappers are mounted in the same commit that starts the slide. That costs one
 * React state change when the set is created and one when it is cleared (D-16).
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import {
  planStackTween,
  restValues,
  valuesAt,
  type FrameLayerValues,
  type LayerValues,
  type StackLayer,
} from './geometry/deckStack';
import { planDeckSwitch, type ViewSnapshot } from './viewTransition';
import { prefersReducedMotion } from './useOrientationTransition';
import type { GhostDeck } from '../../../types/encounterMap';

/** The orientation, location and deck the stack is currently drawn for. */
export interface StackOrientation {
  projection: ViewSnapshot['projection'];
  rotationOffset: ViewSnapshot['rotationOffset'];
  locationKey?: string;
  deckId?: string;
}

/** A layer that left the window and stays mounted until the slide ends. */
export interface ExitingLayer {
  deckId: string;
  /** Slot the layer held before it left (it keeps sorting there). */
  slot: number;
  deck: GhostDeck;
}

interface UseDeckStackMotionArgs {
  /** True while ghosts are mounted (iso with at least one neighbouring deck). */
  enabled: boolean;
  /** Every drawn layer of the new stack, the active deck included (slot 0). */
  layers: StackLayer[];
  /** Drawable data for every layer id (ghost decks, plus the displayed active deck). */
  decks: Map<string, GhostDeck>;
  /** Vertical distance between adjacent layers in SVG pixels. */
  stepY: number;
  /** Registry of layer wrapper elements by deck id (maintained by the renderer). */
  layerEls: RefObject<Map<string, SVGGElement>>;
  orientation: StackOrientation;
  /**
   * Optional per-frame sink for the shaft overlay (Phase 36, D-14): every drawn layer's y,
   * opacity and enter/leave fade, called at the start of a slide, on every tween update and at
   * every settle (rest values, fade 1). Read through a ref, so its identity never matters.
   */
  onFrame?: (values: Record<string, FrameLayerValues>) => void;
}

interface RenderedLayer extends StackLayer {
  deck?: GhostDeck;
}

interface ExitState {
  key: string;
  items: ExitingLayer[];
}

const NO_EXITING: ExitingLayer[] = [];

/**
 * Pure decision: does a change of the layer set run the slide? True only for an
 * enabled stack whose layer set changed and for which `planDeckSwitch` says `stack`.
 */
export function decideStack(
  prev: ViewSnapshot | null,
  next: ViewSnapshot,
  reducedMotion: boolean,
  enabled: boolean,
  layersChanged: boolean,
): boolean {
  if (!prev || !enabled || !layersChanged) return false;
  return planDeckSwitch(prev, next, next, reducedMotion).change === 'stack';
}

export function useDeckStackMotion({
  enabled,
  layers,
  decks,
  stepY,
  layerEls,
  orientation,
  onFrame,
}: UseDeckStackMotionArgs): { exiting: ExitingLayer[] } {
  const layersKey = layers.map((l) => `${l.deckId}:${l.slot}`).join('|');
  const snapshot: ViewSnapshot = {
    projection: orientation.projection,
    rotationOffset: orientation.rotationOffset,
    locationKey: orientation.locationKey,
    deckId: orientation.deckId,
  };
  const snapshotKey = snapshotKeyOf(snapshot);

  // Last committed state: the layers (with the data to redraw them when they exit) and the view.
  const renderedRef = useRef<RenderedLayer[]>([]);
  const prevSnapshotRef = useRef<ViewSnapshot | null>(null);
  const prevLayersKeyRef = useRef<string | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const [exit, setExit] = useState<ExitState>({ key: layersKey, items: NO_EXITING });

  // Exit set, derived while rendering: the previously rendered layers (exiting ones
  // included) that are absent from the new layer set, but only when this change slides.
  if (exit.key !== layersKey) {
    const present = new Set(layers.map((l) => l.deckId));
    const slides = decideStack(prevSnapshotRef.current, snapshot, prefersReducedMotion(), enabled, true);
    const items: ExitingLayer[] = slides
      ? renderedRef.current
          .filter((l): l is RenderedLayer & { deck: GhostDeck } => !present.has(l.deckId) && !!l.deck)
          .map((l) => ({ deckId: l.deckId, slot: l.slot, deck: l.deck }))
      : NO_EXITING;
    setExit({ key: layersKey, items: items.length > 0 ? items : NO_EXITING });
  }
  const exiting = exit.key === layersKey ? exit.items : NO_EXITING;

  const latest = useRef({ layers, enabled, stepY, onFrame });
  latest.current = { layers, enabled, stepY, onFrame };

  useLayoutEffect(() => {
    const els = layerEls.current;
    const { layers: nextLayers, enabled: nowEnabled, stepY: step } = latest.current;

    const killTimeline = () => {
      timelineRef.current?.kill();
      timelineRef.current = null;
    };

    // Rest values at once (or nothing at all when the stack is not drawn), no exiting layers.
    const settle = () => {
      killTimeline();
      const { layers: current, enabled: on, stepY: s, onFrame: frame } = latest.current;
      const rest: Record<string, FrameLayerValues> = {};
      for (const { deckId, slot } of current) {
        rest[deckId] = { ...restValues(slot, s), fade: 1 };
        const el = els.get(deckId);
        if (!el) continue;
        if (on) gsap.set(el, restValues(slot, s));
        else gsap.set(el, { clearProps: 'transform,opacity' });
      }
      // The shafts take the same rest values in the same pass (nothing to draw when the stack is off).
      if (on) frame?.(rest);
      setExit((state) => (state.items.length > 0 ? { key: state.key, items: NO_EXITING } : state));
    };

    const prevSnapshot = prevSnapshotRef.current;
    const layersChanged = prevLayersKeyRef.current !== layersKey;
    const viewChanged = !prevSnapshot || snapshotKeyOf(prevSnapshot) !== snapshotKey;
    const previous = renderedRef.current;
    prevSnapshotRef.current = snapshot;
    prevLayersKeyRef.current = layersKey;

    if (!layersChanged && !viewChanged && timelineRef.current) {
      // Only stepY or `enabled` identity changed while a slide runs: leave the slide alone.
      return;
    }

    if (!decideStack(prevSnapshot, snapshot, prefersReducedMotion(), nowEnabled, layersChanged)) {
      settle();
      return;
    }

    killTimeline();
    // Live values of every layer that was drawn before; a layer that enters has none.
    const current: Record<string, LayerValues> = {};
    for (const { deckId } of previous) {
      const el = els.get(deckId);
      if (el) current[deckId] = { y: Number(gsap.getProperty(el, 'y')), opacity: Number(gsap.getProperty(el, 'opacity')) };
    }
    const plan = planStackTween({
      prev: previous.map(({ deckId, slot }) => ({ deckId, slot })),
      next: nextLayers,
      current,
      stepY: step,
    });

    const finish = () => settle();
    const tl = gsap.timeline({ id: 'deck-stack-slide', onComplete: finish });
    for (const { deckId, from, to } of plan.tweens) {
      const el = els.get(deckId);
      if (!el) continue;
      tl.fromTo(
        el,
        { y: from.y, opacity: from.opacity },
        // lazy: false renders the `from` values now (before paint), not on the next tick.
        { y: to.y, opacity: to.opacity, duration: plan.seconds, ease: plan.ease, lazy: false },
        0,
      );
    }
    // Shafts (Phase 36, D-14): the first frame in this same layout pass (no flash of the final
    // geometry), then one proxy tween on the SAME timeline, with the plan's duration and ease, so
    // `proxy.t` is the eased progress the layer tweens above are at. No second timeline.
    latest.current.onFrame?.(valuesAt(plan, 0));
    const proxy = { t: 0 };
    tl.to(
      proxy,
      {
        t: 1,
        duration: plan.seconds,
        ease: plan.ease,
        lazy: false,
        onUpdate: () => latest.current.onFrame?.(valuesAt(plan, proxy.t)),
      },
      0,
    );
    timelineRef.current = tl;
    // Everything else is read through refs; the arrays and objects change identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, layersKey, snapshotKey, stepY, layerEls]);

  // Record what was drawn this commit (layers plus exiting ones) for the next change.
  // Declared after the effect above, so that effect still sees the previous commit.
  useLayoutEffect(() => {
    renderedRef.current = [
      ...layers.map((l) => ({ ...l, deck: decks.get(l.deckId) })),
      ...exiting.map((e) => ({ deckId: e.deckId, slot: e.slot, deck: e.deck })),
    ];
  });

  // A leaked timeline can never leave the stack mid-slide after unmount.
  useLayoutEffect(
    () => () => {
      timelineRef.current?.kill();
      timelineRef.current = null;
    },
    [],
  );

  return { exiting };
}

function snapshotKeyOf(s: ViewSnapshot): string {
  return `${s.projection}|${s.rotationOffset}|${s.locationKey ?? ''}|${s.deckId ?? ''}`;
}
