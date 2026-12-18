/**
 * doorWall - wall run of a door and the along-wall clamp (signature-only stub, replaced in the GREEN commit).
 */
import type { AuthoredDoor, GridRoom } from '@/types/encounterMap';

export const DOOR_STEP_CELLS = 0.5;

export interface DoorWall {
  start: { x: number; y: number };
  end: { x: number; y: number };
  dir: { x: number; y: number };
  length: number;
}

export interface AlongResult {
  x: number;
  y: number;
  t: number;
}

export function resolveDoorWall(
  _door: Pick<AuthoredDoor, 'rooms' | 'position' | 'width'>,
  _rooms: readonly GridRoom[],
): DoorWall | null {
  return null;
}

export function clampAlongWall(
  _wall: DoorWall,
  _grid: { x: number; y: number },
  _width: number,
  _step: number = DOOR_STEP_CELLS,
): AlongResult | null {
  return null;
}
