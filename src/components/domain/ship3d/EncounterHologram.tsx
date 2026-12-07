/**
 * EncounterHologram: scaffold (signature only). The composition lands in the GREEN commit of Phase 39 plan 12.
 */
import type { GridRoom, DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { DoorStatus } from './scene/contract';
import type { RotateDelta, ViewOrientation, ViewProjection } from '../encounter/geometry/viewOrientation';
import type { SceneModel } from './scene/buildSceneModel';
import type { EncounterOverlayInput } from './scene/overlayInput';

export interface EncounterHologramProps {
  /** The narrowed model: the active deck only. */
  model: SceneModel;
  /** The active deck's rooms (label anchors and the reveal hook). */
  rooms: GridRoom[];
  deckId: string;
  /** Changes when the map changes, so the reveal hook does not animate a map switch. */
  mapIdentity?: string;
  orientation: ViewOrientation;
  overlay: EncounterOverlayInput | null;
  ventsVisible: boolean;
  label?: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM: boolean;
  onDoorStatusChange?: (doorId: string, status: DoorStatus) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
}

export function EncounterHologram(_props: EncounterHologramProps) {
  return null;
}
