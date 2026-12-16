/** Skeleton for the RED commit: right exports, no behaviour yet. */
import type { ShipDeckData } from '@/types/gmConsole';
import type { EncounterOverlayInput } from './overlayInput';
import type { SceneInput } from './sceneInput';

export function shipSceneInput(_deck: ShipDeckData | null | undefined): SceneInput | null {
  return null;
}

export function shipOverlayInput(_deck: ShipDeckData | null | undefined): EncounterOverlayInput | null {
  return null;
}
