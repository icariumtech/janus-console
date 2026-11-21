/**
 * useOrientationTransition — executes the vitest-covered transition plans
 * (./viewTransition) with GSAP and React state, and returns the view currently
 * DISPLAYED on the encounter map: projection, rotation offset and (Phase 35) deck.
 *
 * This hook holds no decision logic: ordering, durations, eases, the snap
 * target and the none/cut/fade/restore/stack classification all come from
 * `planTransition`, `planDeckSwitch` and `orientationOf`. It only translates a
 * plan into GSAP calls. An orientation change is planned first; a deck-only
 * change is planned by `planDeckSwitch`.
 *
 * The hook is the single owner of the displayed deck. In top-down the displayed
 * deck lags the request until the `swapDeck` step runs at wrapper opacity 0
 * (D-12); in iso it changes in the same commit as the request so the stack
 * layers can slide from that commit (D-09; the slide itself is not run here).
 *
 * GSAP exclusively owns the fade target's inline opacity. React never sets
 * opacity on that element, so the two can never fight over it. Every request
 * kills the running `view-transition` timeline and replans from the current
 * opacity, so rapid switching never leaves a stuck opacity (D-13).
 *
 * Unrelated to src/hooks/useViewTransition.ts (app-level view-type transitions).
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import {
  planTransition,
  planDeckSwitch,
  orientationOf,
  type DeckSwitchStep,
  type DisplayedDeckView,
  type ViewSnapshot,
} from './viewTransition';

/** jsdom and some embedded webviews have no matchMedia. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * @param requested - the orientation, location and deck the map was asked to show
 * @param fadeTargetRef - element whose opacity is faded (wrapper around the svg)
 * @param onSnap - called exactly when the displayed orientation changes (pan/zoom reset, D-13)
 */
export function useOrientationTransition(
  requested: ViewSnapshot,
  fadeTargetRef: RefObject<HTMLElement | null>,
  onSnap: () => void,
): DisplayedDeckView {
  const [displayed, setDisplayed] = useState<DisplayedDeckView>(() => ({
    ...orientationOf(requested),
    deckId: requested.deckId,
  }));

  const prevRef = useRef<ViewSnapshot>(requested);
  const latestRef = useRef<ViewSnapshot>(requested);
  const displayedRef = useRef<DisplayedDeckView>(displayed);
  const onSnapRef = useRef(onSnap);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  const applyDisplayed = (next: DisplayedDeckView) => {
    displayedRef.current = next;
    setDisplayed(next);
  };

  // Apply the LATEST request (orientation and deck) as the displayed view. Read at
  // call time, never the value captured when the plan was made (UI-SPEC race row —
  // no step queue). Pan/zoom resets always for a Phase 34 snap, but for a deck swap
  // only when the orientation actually changes (a deck-only change keeps pan/zoom).
  const snapToLatest = (resetMode: 'always' | 'ifOrientationChanged') => {
    const latest = latestRef.current;
    const next: DisplayedDeckView = { ...orientationOf(latest), deckId: latest.deckId };
    const current = displayedRef.current;
    const orientationChanged =
      current.projection !== next.projection || current.rotationOffset !== next.rotationOffset;
    if (resetMode === 'always' || orientationChanged) onSnapRef.current();
    applyDisplayed(next);
  };

  const killRunning = () => {
    timelineRef.current?.kill();
    timelineRef.current = null;
  };

  // Keyed ONLY on primitives so updates that change nothing (SSE ticks, token
  // moves, room toggles) never run the transition path (no fade, no reset).
  useLayoutEffect(() => {
    latestRef.current = requested;
    onSnapRef.current = onSnap;

    const prev = prevRef.current;
    prevRef.current = requested;

    const reduced = prefersReducedMotion();
    const target = fadeTargetRef.current;

    const runSteps = (steps: DeckSwitchStep[]) => {
      if (!target) return;
      const tl = gsap.timeline({ id: 'view-transition' });
      for (const step of steps) {
        if (step.op === 'fadeOut') {
          tl.to(target, { opacity: 0, duration: step.seconds, ease: step.ease });
        } else if (step.op === 'snap') {
          tl.add(() => snapToLatest('always'));
        } else if (step.op === 'swapDeck') {
          tl.add(() => snapToLatest('ifOrientationChanged'));
        } else if (step.op === 'fadeIn') {
          tl.to(target, {
            opacity: 1,
            duration: step.seconds,
            ease: step.ease,
            onComplete: () => {
              gsap.set(target, { clearProps: 'opacity' });
            },
          });
        }
        // 'stack' is executed by the stacked view (35-09), never on the wrapper.
      }
      timelineRef.current = tl;
    };

    const plan = planTransition(prev, requested, displayedRef.current, reduced);

    if (plan.change !== 'none') {
      killRunning();

      if (plan.change === 'cut' || !target) {
        if (target) gsap.set(target, { clearProps: 'opacity' });
        snapToLatest('always');
        return;
      }

      if (plan.change === 'restore' && requested.deckId !== displayedRef.current.deckId) {
        applyDisplayed({ ...displayedRef.current, deckId: requested.deckId });
      }
      runSteps(plan.steps);
      return;
    }

    // Orientation unchanged: a deck-only change.
    const deckPlan = planDeckSwitch(prev, requested, displayedRef.current, reduced);
    if (deckPlan.change === 'none') return;

    if (deckPlan.change === 'stack') {
      // Iso: expose the new deck at once; leave any running rotation fade alone.
      applyDisplayed({ ...displayedRef.current, deckId: requested.deckId });
      return;
    }

    killRunning();

    if (deckPlan.change === 'cut' || !target) {
      if (target) gsap.set(target, { clearProps: 'opacity' });
      snapToLatest('ifOrientationChanged');
      return;
    }

    runSteps(deckPlan.steps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested.projection, requested.rotationOffset, requested.locationKey, requested.deckId]);

  // A leaked timeline can never leave the map at opacity 0.
  useEffect(
    () => () => {
      timelineRef.current?.kill();
      timelineRef.current = null;
      const target = fadeTargetRef.current;
      if (target) gsap.set(target, { clearProps: 'opacity' });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return displayed;
}
