// RED stub: real implementation lands in the GREEN commit.
export { DOOR_STATUSES } from '@/types/encounterMap';
export type { DoorStatus } from '@/types/encounterMap';

export const DEFAULT_DECK_SPACING = 3.2;
export const FLOOR_T = 0.08;
export const ROOM_T = 0.12;
export const DOOR_H = 0.3;
export const DOOR_T = 0.35;
export const CIRCLE_SEGMENTS = 48;

export interface Centre {
  cx: number;
  cy: number;
}

export function gridToWorld(_x: number, _y: number, _c: Centre): [number, number] {
  return [0, 0];
}

export function deckFloorY(_level: number, _lowest: number, _spacing = DEFAULT_DECK_SPACING): number {
  return 0;
}

export function shipRootRotationY(_degrees: number): number {
  return 0;
}

export function resolveDeckSpacing(_raw: unknown): number {
  return 0;
}
