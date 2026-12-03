/**
 * sceneFault: the 3D fault gate (Phase 38 plan 10, D-17). Stub, replaced by the GREEN commit.
 */
import type { SceneInput } from './sceneInput';

/** Which structural fault stopped the model (flags only, never a room or door name). */
export interface SceneFault {
  rotation: boolean;
  door: boolean;
}

export function sceneFault(_input: SceneInput): SceneFault | null {
  return null;
}

export function sceneFaultDetails(_input: SceneInput): string[] {
  return [];
}
