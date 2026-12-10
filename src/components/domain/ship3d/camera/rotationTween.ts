/**
 * rotationTween — the eased shortest-path ship yaw (Phase 39, D-03).
 *
 * A GM rotation offset (0, 90, 180, 270) arrives over SSE. The ship turns to it in 0.5 s, eased, by the
 * shortest signed path: 270 to 0 turns +90, never -270. That only works on an UNWRAPPED accumulator: the
 * tween's `toDeg` is not the wire offset but the wire offset plus whole turns (270 to 0 ends at 360), and
 * every retarget adds `shortestDeltaDeg(currentTarget, offset)` to the previous TARGET, so repeated presses
 * accumulate by 90 each. A plain modulo target would spin the long way round.
 *
 * The value handed to `shipRootRotationY` is `authoredDeg + sampled degrees`. The authored deck rotation
 * and the wire offset only ever meet there, as an addition; the offset is never baked into the scene model
 * or its key (D-R2, Pitfall 1). `normalizeDeg` maps an unwrapped value back to a wire offset.
 *
 * Pure: no React, no three.js, no clock reads. Every time is a parameter.
 */

export const ROTATE_DURATION_MS = 500;

export interface YawTween {
  fromDeg: number;
  /** Unwrapped target: the wire offset plus whole turns. */
  toDeg: number;
  startMs: number;
  durationMs: number;
}

/** Symmetric ease in/out: exactly 0.5 at the midpoint. Shared with the deck crossfade (Phase 40, D-09). */
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Wrap an angle into degrees 0 to 359.99. */
export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Signed shortest turn from `fromDeg` to `toDeg`, in the half-open range -180 (exclusive) to 180
 * (inclusive): an exact half turn goes positive. Works on unwrapped inputs.
 */
export function shortestDeltaDeg(fromDeg: number, toDeg: number): number {
  const d = normalizeDeg(toDeg - fromDeg);
  return d > 180 ? d - 360 : d;
}

/** A tween at rest on `deg`. */
export function createYawTween(deg: number): YawTween {
  return { fromDeg: deg, toDeg: deg, startMs: 0, durationMs: 0 };
}

/** Yaw in degrees (unwrapped) at `nowMs`, and whether the turn has finished. */
export function sampleYawTween(tween: YawTween, nowMs: number): { deg: number; done: boolean } {
  if (tween.durationMs <= 0) return { deg: tween.toDeg, done: true };
  const t = Math.min(1, Math.max(0, (nowMs - tween.startMs) / tween.durationMs));
  if (t >= 1) return { deg: tween.toDeg, done: true };
  return { deg: tween.fromDeg + (tween.toDeg - tween.fromDeg) * easeInOutCubic(t), done: false };
}

/**
 * Turn toward a new wire offset. The new unwrapped target is the current TARGET plus the shortest delta
 * to the offset (not the in-flight sample, so presses accumulate), and the turn starts from the current
 * sample, so a retarget mid-flight never jumps. The same offset again (an SSE echo) keeps the running
 * tween. Reduced motion returns a tween at rest on the target.
 */
export function retargetYawTween(
  tween: YawTween,
  nowMs: number,
  offsetDeg: number,
  reducedMotion = false,
): YawTween {
  const delta = shortestDeltaDeg(tween.toDeg, offsetDeg);
  const toDeg = tween.toDeg + delta;
  if (reducedMotion) return createYawTween(toDeg);
  if (delta === 0) return tween;
  const { deg } = sampleYawTween(tween, nowMs);
  return { fromDeg: deg, toDeg, startMs: nowMs, durationMs: ROTATE_DURATION_MS };
}
