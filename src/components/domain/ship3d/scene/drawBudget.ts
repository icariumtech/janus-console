/**
 * drawBudget — scaffold (RED). Replaced by the real counter in the GREEN commit.
 */
import type * as THREE from 'three';
import type { EncounterContent } from './buildEncounterContent';

export const DRAW_CALL_BUDGET = 150;

export function countDrawCalls(_root: THREE.Object3D | readonly THREE.Object3D[]): number {
  return 0;
}

export function countContentDrawCalls(_content: EncounterContent): number {
  return 0;
}
