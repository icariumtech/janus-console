/**
 * The STATUS map tap guard (Phase 41 plan 06, UI-SPEC gesture contract).
 *
 * The 3D map sits behind the status panels and has local orbit, zoom and pan, while the layout still treats a click
 * on the map as "dismiss the open detail panel". The guard tells a tap from a gesture: a pointer that moves under
 * `TAP_MAX_MOVE_PX` CSS px and lasts under `TAP_MAX_MS` is a tap; anything else, or a second simultaneous pointer, is
 * a gesture and the click that follows it is suppressed once.
 *
 * The suppress flag is one-shot (T-41-21): the next pointer down clears it, `consumeClick` clears it, and so does
 * age. It is free of React and the DOM: callers pass plain samples and the clock.
 */

export const TAP_MAX_MOVE_PX = 10;
export const TAP_MAX_MS = 300;
/** A click arriving later than this after a gesture ended is a new, legitimate click. */
export const SUPPRESS_MAX_AGE_MS = 500;

export interface PointerSample {
  id: number;
  /** clientX */
  x: number;
  /** clientY */
  y: number;
  /** A time stamp in ms from any monotonic clock, the same one as `consumeClick(now)`. */
  t: number;
}

export type TapOutcome = 'tap' | 'gesture';

export interface TapGuard {
  down(sample: PointerSample): void;
  move(sample: PointerSample): void;
  /** Ends the active pointer; null when the sample is not the active pointer. */
  up(sample: PointerSample): TapOutcome | null;
  /** Drops the active pointer without setting the suppress flag (pointercancel, unmount). */
  cancel(): void;
  /** True exactly once after a gesture, within `SUPPRESS_MAX_AGE_MS` of its end; clears the flag either way. */
  consumeClick(now: number): boolean;
}

interface Active {
  id: number;
  x: number;
  y: number;
  t: number;
  gesture: boolean;
}

function movedTooFar(from: Active, sample: PointerSample): boolean {
  return Math.hypot(sample.x - from.x, sample.y - from.y) >= TAP_MAX_MOVE_PX;
}

export function createTapGuard(): TapGuard {
  let active: Active | null = null;
  // The time the last gesture ended, or null when no suppression is pending.
  let suppressSince: number | null = null;

  return {
    down(sample) {
      if (active) {
        // A second pointer (pinch or twist) turns the whole sequence into a gesture.
        if (sample.id !== active.id) active.gesture = true;
        return;
      }
      suppressSince = null;
      active = { id: sample.id, x: sample.x, y: sample.y, t: sample.t, gesture: false };
    },

    move(sample) {
      if (!active || sample.id !== active.id) return;
      if (movedTooFar(active, sample)) active.gesture = true;
    },

    up(sample) {
      if (!active || sample.id !== active.id) return null;
      const ended = active;
      active = null;
      const isGesture = ended.gesture || movedTooFar(ended, sample) || sample.t - ended.t >= TAP_MAX_MS;
      if (!isGesture) return 'tap';
      suppressSince = sample.t;
      return 'gesture';
    },

    cancel() {
      active = null;
    },

    consumeClick(now) {
      if (suppressSince === null) return false;
      const fresh = now - suppressSince <= SUPPRESS_MAX_AGE_MS;
      suppressSince = null;
      return fresh;
    },
  };
}
