/**
 * Ship3DView: the 3D surface (Phase 38 plan 11).
 */
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { SceneInput } from './scene/sceneInput';

export interface Ship3DViewProps {
  input: SceneInput | null;
  modelUrl?: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM: boolean;
  label?: string;
}

export function Ship3DView(_props: Ship3DViewProps) {
  return null;
}
