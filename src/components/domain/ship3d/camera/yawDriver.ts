/**
 * yawDriver — SCAFFOLD (Phase 39 plan 09, task 2 RED). Signatures only; the GREEN commit replaces the body.
 */
import type * as THREE from 'three';

export interface YawDriver {
  setOffset(offsetDeg: number, nowMs: number, reducedMotion: boolean): void;
  setAuthored(deg: number): void;
  apply(target: THREE.Object3D, nowMs: number): { animating: boolean; offsetDeg: number };
  current(): number;
}

export function createYawDriver(_initial: { authoredDeg: number; offsetDeg: number }): YawDriver {
  throw new Error('yawDriver: not implemented');
}
