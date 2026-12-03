/**
 * surfaceChoice: the one rule for when a display shows 3D (Phase 38 plan 12, D-07, D-08, D-15).
 * RED stub: replaced by the real rule in the GREEN commit.
 */
import type { SceneInput } from './scene/sceneInput';

export interface Show3DArgs {
  dev3d: boolean;
  modelUrl?: string | null;
  deckCount: number;
}

export function show3D(_args: Show3DArgs): boolean {
  return false;
}

export function deckCountOf(_input: SceneInput | null | undefined): number {
  return 0;
}
