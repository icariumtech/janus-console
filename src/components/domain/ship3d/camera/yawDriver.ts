/**
 * yawDriver — turns the ship root through the shortest eased path (Phase 39 plan 09, D-03, VIEW-02).
 *
 * The GM's rotation offset (0, 90, 180, 270) arrives over SSE and the whole ship turns to it in 0.5 s. This driver
 * keeps the tween (`rotationTween`) and writes `group.rotation.y = shipRootRotationY(authoredDeg + sampled degrees)`.
 * The authored deck rotation and the wire offset only ever meet here, as an addition: neither enters the scene model
 * or its geometry key (D-R2, Pitfall 1).
 *
 * The offset is a closed enum. A value outside it (a corrupt wire value) is ignored, so it can never reach the trig.
 * No React and no clock reads: the time is a parameter, so the driver runs headless in Vitest.
 */
import type * as THREE from 'three';
import { shipRootRotationY } from '../scene/contract';
import { createYawTween, retargetYawTween, sampleYawTween, type YawTween } from './rotationTween';

const VALID_OFFSETS: readonly number[] = [0, 90, 180, 270];

function isValidOffset(value: number): boolean {
  return VALID_OFFSETS.includes(value);
}

export interface YawDriver {
  /** Turn to a new wire offset; an invalid offset is ignored. Reduced motion jumps straight to the target. */
  setOffset(offsetDeg: number, nowMs: number, reducedMotion: boolean): void;
  /** Change the authored deck rotation with no tween; the wire offset is kept. */
  setAuthored(deg: number): void;
  /** Write the sampled rotation onto `target`; `animating` is true until the turn has finished. */
  apply(target: THREE.Object3D, nowMs: number): { animating: boolean; offsetDeg: number };
  /** The wire offset in degrees (unwrapped) at the last `apply`, before any apply the initial offset. */
  current(): number;
}

export function createYawDriver(initial: { authoredDeg: number; offsetDeg: number }): YawDriver {
  let authoredDeg = Number.isFinite(initial.authoredDeg) ? initial.authoredDeg : 0;
  let tween: YawTween = createYawTween(isValidOffset(initial.offsetDeg) ? initial.offsetDeg : 0);
  let sampled = tween.toDeg;

  return {
    setOffset(offsetDeg, nowMs, reducedMotion) {
      if (!isValidOffset(offsetDeg)) return;
      tween = retargetYawTween(tween, nowMs, offsetDeg, reducedMotion);
    },

    setAuthored(deg) {
      if (Number.isFinite(deg)) authoredDeg = deg;
    },

    apply(target, nowMs) {
      const { deg, done } = sampleYawTween(tween, nowMs);
      sampled = deg;
      target.rotation.y = shipRootRotationY(authoredDeg + deg);
      return { animating: !done, offsetDeg: deg };
    },

    current: () => sampled,
  };
}
