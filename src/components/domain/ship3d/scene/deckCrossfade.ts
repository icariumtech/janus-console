/**
 * deckCrossfade — the 400 ms deck crossfade and its two-deck state machine (Phase 40, D-09).
 *
 * A deck switch fades the outgoing deck 1 to 0 and the incoming deck 0 to 1 on one eased curve (the same
 * cubic ease-in-out as the 90 degree yaw, imported from rotationTween, never copied). At most two decks
 * exist at once: a switch during a fade ends the old fade at once, drops the deck still fading out, makes
 * the deck that was fading in the outgoing deck and starts a new fade. Reduced motion is an instant cut,
 * and the first paint or a reconnect (`initialDeckFade`) never fades (D-13).
 *
 * Pure: no React, no three.js, no clock reads. Every time is a parameter. States are never mutated.
 */
import { easeInOutCubic } from '../camera/rotationTween';

export const CROSSFADE_MS = 400;

export interface DeckFade {
  /** The deck the wire selects: fading in, or fully shown. */
  current: string;
  /** The deck still fading out, or null when one deck is on screen. */
  outgoing: string | null;
  /** Null when no fade is running. */
  fade: { startMs: number } | null;
}

/** One deck, no fade: first paint and reconnect. */
export function initialDeckFade(deckId: string): DeckFade {
  return { current: deckId, outgoing: null, fade: null };
}

/**
 * Switch to `nextDeckId`. The deck already current is a no-op (the same state object comes back).
 * Reduced motion cuts straight to one deck. During a running fade the deck that was fading in becomes the
 * outgoing deck and the one still fading out is dropped, so the count never exceeds two.
 */
export function switchDeck(
  state: DeckFade,
  nextDeckId: string,
  nowMs: number,
  reducedMotion: boolean,
): DeckFade {
  if (nextDeckId === state.current) return state;
  if (reducedMotion) return initialDeckFade(nextDeckId);
  return { current: nextDeckId, outgoing: state.current, fade: { startMs: nowMs } };
}

/**
 * Opacity of each deck at `nowMs`. `out` is the outgoing deck (1 minus the incoming) and `in` the current
 * deck. When the fade has run its 400 ms the returned state is the settled one deck state and `done` is
 * true; with no fade running the current deck is fully shown and the state comes back unchanged.
 */
export function tickDeckFade(
  state: DeckFade,
  nowMs: number,
): { state: DeckFade; out: number; in: number; done: boolean } {
  if (!state.fade) return { state, out: 0, in: 1, done: true };
  const t = Math.min(1, Math.max(0, (nowMs - state.fade.startMs) / CROSSFADE_MS));
  if (t >= 1) return { state: initialDeckFade(state.current), out: 0, in: 1, done: true };
  const e = easeInOutCubic(t);
  return { state, out: 1 - e, in: e, done: false };
}

/** Decks in the scene right now: 1, or 2 during a fade. */
export function deckCount(state: DeckFade): number {
  return state.outgoing === null ? 1 : 2;
}
