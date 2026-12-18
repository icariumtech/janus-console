/**
 * roomMembership - which room holds a grid point (signature-only stub, replaced in the GREEN commit).
 */
import type { GridRoom } from '@/types/encounterMap';

export interface Footprint {
  area: number;
}

export const MEMBERSHIP_OFFSET = 0;

export function membershipPoint(cell: { x: number; y: number }): { x: number; y: number } {
  return { x: cell.x, y: cell.y };
}

export function footprintOf(_room: GridRoom | undefined | null): Footprint | null {
  return null;
}

export function holdsPoint(_f: Footprint, _gx: number, _gy: number): boolean {
  return false;
}

export function roomAtGrid(_rooms: readonly GridRoom[], _gx: number, _gy: number): string | null {
  return null;
}
