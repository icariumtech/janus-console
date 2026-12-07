/**
 * gestures - pure pointer-gesture maths for the 3D encounter view
 * (Phase 39 plan 06, D-04, D-09, D-12; UI-SPEC "Tap versus drag").
 *
 * Everything here is a function of CSS px numbers in the canvas element's own
 * coordinate space (origin top-left, y down). No DOM, no React, no three.js:
 * projecting world anchors to pixels and wiring pointer events belong to the
 * callers (plans 08, 10, 11 and 14).
 *
 * Non-finite input never throws; it is ignored or reported as "not a match".
 */

/** A pointer-up counts as a tap only within this many CSS px of its pointer-down. */
export const TAP_MAX_MOVE_PX = 10;
/** ...and strictly under this many milliseconds. */
export const TAP_MAX_MS = 300;
/** Pick radius: half of the 44 CSS px touch target (D-09). */
export const PICK_RADIUS_PX = 22;
/** Two-finger rotation below this accumulated angle is not a twist (6 degrees). */
export const TWIST_DEADBAND_RAD = (6 * Math.PI) / 180;

export interface PointerSample {
  x: number;
  y: number;
  /** Timestamp in milliseconds (performance.now or event.timeStamp). */
  t: number;
}

/**
 * True when a pointer-up is a tap: moved at most TAP_MAX_MOVE_PX and lasted
 * strictly less than TAP_MAX_MS. A drag therefore never opens a card or menu,
 * so orbiting over a POI does not open its card.
 */
export function isTap(down: PointerSample, up: PointerSample): boolean {
  const dx = up.x - down.x;
  const dy = up.y - down.y;
  const dt = up.t - down.t;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dt)) return false;
  if (dt < 0 || dt >= TAP_MAX_MS) return false;
  return dx * dx + dy * dy <= TAP_MAX_MOVE_PX * TAP_MAX_MOVE_PX;
}

export interface PickTarget {
  id: string;
  x: number;
  y: number;
}

/**
 * The target whose projected anchor is nearest the pointer within `radiusPx`
 * (default PICK_RADIUS_PX), else null. Squared-distance comparison; an exact
 * tie goes to the earlier array entry; targets with a non-finite coordinate
 * are skipped. No proxy geometry is involved (D-12).
 */
export function pickNearest<T extends PickTarget>(
  targets: readonly T[],
  pointer: { x: number; y: number },
  radiusPx: number = PICK_RADIUS_PX,
): T | null {
  if (!Number.isFinite(pointer.x) || !Number.isFinite(pointer.y) || !Number.isFinite(radiusPx)) {
    return null;
  }
  const limit = radiusPx * radiusPx;
  let best: T | null = null;
  let bestD = Infinity;
  for (const target of targets) {
    if (!Number.isFinite(target.x) || !Number.isFinite(target.y)) continue;
    const dx = target.x - pointer.x;
    const dy = target.y - pointer.y;
    const d = dx * dx + dy * dy;
    if (d <= limit && d < bestD) {
      best = target;
      bestD = d;
    }
  }
  return best;
}

export interface TwistTracker {
  /** Angle of the two-pointer vector on the previous frame, or null before the first pair. */
  readonly prevAngleRad: number | null;
  /** Signed sum of wrapped frame-to-frame angle changes since the pair appeared. */
  readonly accumulatedRad: number;
  /** True once the accumulated twist has crossed the dead band. */
  readonly active: boolean;
}

export interface TwistResult {
  tracker: TwistTracker;
  active: boolean;
  /** Yaw delta to apply this frame; positive is clockwise on screen. 0 while inactive. */
  deltaRad: number;
}

export function createTwistTracker(): TwistTracker {
  return { prevAngleRad: null, accumulatedRad: 0, active: false };
}

/** Wrap an angle difference into (-PI, PI]. */
function wrapAngle(rad: number): number {
  const twoPi = 2 * Math.PI;
  let r = rad % twoPi;
  if (r > Math.PI) r -= twoPi;
  else if (r <= -Math.PI) r += twoPi;
  return r;
}

/**
 * Pure reducer for the custom two-finger twist (camera-controls 3.1.2 has no
 * twist action; pinch and slide stay with its own touch actions).
 *
 * With exactly two finite pointers it measures the angle of the vector between
 * them (atan2, y down, so a clockwise turn on screen is positive), wraps the
 * frame-to-frame change and accumulates it. While the accumulated twist is
 * inside TWIST_DEADBAND_RAD it reports inactive with delta 0; on the crossing
 * frame only the part beyond the dead band is applied, then the full per-frame
 * delta. Any other pointer count (or a non-finite pointer) resets the tracker.
 */
export function updateTwist(
  tracker: TwistTracker,
  pointers: readonly { x: number; y: number }[],
): TwistResult {
  if (
    pointers.length !== 2 ||
    !pointers.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  ) {
    return { tracker: createTwistTracker(), active: false, deltaRad: 0 };
  }
  const angle = Math.atan2(pointers[1].y - pointers[0].y, pointers[1].x - pointers[0].x);
  if (tracker.prevAngleRad === null) {
    return {
      tracker: { prevAngleRad: angle, accumulatedRad: 0, active: false },
      active: false,
      deltaRad: 0,
    };
  }
  const delta = wrapAngle(angle - tracker.prevAngleRad);
  const accumulated = tracker.accumulatedRad + delta;

  if (tracker.active) {
    return {
      tracker: { prevAngleRad: angle, accumulatedRad: accumulated, active: true },
      active: true,
      deltaRad: delta,
    };
  }
  if (Math.abs(accumulated) < TWIST_DEADBAND_RAD) {
    return {
      tracker: { prevAngleRad: angle, accumulatedRad: accumulated, active: false },
      active: false,
      deltaRad: 0,
    };
  }
  // Crossing frame: apply only what lies beyond the dead band.
  const beyond = accumulated - Math.sign(accumulated) * TWIST_DEADBAND_RAD;
  return {
    tracker: { prevAngleRad: angle, accumulatedRad: accumulated, active: true },
    active: true,
    deltaRad: beyond,
  };
}
