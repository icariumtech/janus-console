/**
 * tokenDrop - cell snap and drop verdict for 3D token drag and placement (Phase 40 plan 03, D-01, D-03,
 * D-16, D-20; T-40-09, T-40-10).
 *
 * A ground point (ship-root space, from `groundPointAt`) converts to a grid cell as
 * x = floor(point.x + cx), y = floor(point.z + cy), the inverse of `gridToWorld`. The room is tested at the
 * cell centre (+0.5), as the 2D `findRoomAtCell` does. The verdict order follows `TokenLayer.tsx`: no ground
 * point, then occupied, then no room, then hidden room for a player.
 *
 * Assumption (TOKN-08): a point on the exact edge between two cells floors to the higher cell index; a
 * non-finite point is `no-ground`. This is a client-side convenience; plan 01 re-checks on the server.
 *
 * Pure: no React, no 3D library, no clock. Never throws.
 */
import type { GridRoom, RoomVisibilityState, TokenState } from '@/types/encounterMap';
import { roomAtGrid } from '../ui/roomPick';
import type { Centre } from '../scene/contract';
import type { Viewer } from './tokenVisibility';

/** An integer grid cell. */
export interface Cell {
  x: number;
  y: number;
}

/** Why a drop or placement was refused. */
export type RefuseReason = 'no-ground' | 'occupied' | 'no-room' | 'hidden-room';

export type DropVerdict =
  | { verdict: 'commit'; cell: Cell; roomId: string }
  | { verdict: 'refuse'; reason: RefuseReason; cell?: Cell };

export interface DropInput {
  /** The ground point under the pointer in ship-root space, or null when the ray missed the plane. */
  ground: { x: number; z: number } | null;
  centre: Centre;
  rooms: readonly GridRoom[];
  tokens: TokenState;
  /** The token being moved; its own cell is not occupied. Absent for a placement. */
  movingId?: string;
  roomVisibility: RoomVisibilityState | null | undefined;
  viewer: Viewer;
}

/** The grid cell under a ground point, or null for non-finite input. */
export function cellFromGround(point: { x: number; z: number }, centre: Centre): Cell | null {
  const gx = point?.x + centre?.cx;
  const gy = point?.z + centre?.cy;
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return null;
  return { x: Math.floor(gx), y: Math.floor(gy) };
}

/** The world (ship-root) position of a cell's centre; the inverse of `cellFromGround`. */
export function cellCentreWorld(cell: Cell, centre: Centre): { x: number; z: number } {
  return { x: cell.x + 0.5 - centre.cx, z: cell.y + 0.5 - centre.cy };
}

function isOccupied(cell: Cell, tokens: TokenState | null | undefined, movingId: string | undefined): boolean {
  for (const [id, t] of Object.entries(tokens ?? {})) {
    if (id === movingId) continue;
    if (t && t.x === cell.x && t.y === cell.y) return true;
  }
  return false;
}

/** Decide a drop or placement. See the module header for the verdict order. */
export function resolveDrop(input: DropInput): DropVerdict {
  const cell = input.ground ? cellFromGround(input.ground, input.centre) : null;
  if (!cell) return { verdict: 'refuse', reason: 'no-ground' };

  if (isOccupied(cell, input.tokens, input.movingId)) {
    return { verdict: 'refuse', reason: 'occupied', cell };
  }

  const roomId = roomAtGrid(input.rooms, cell.x + 0.5, cell.y + 0.5);
  if (roomId === null) return { verdict: 'refuse', reason: 'no-room', cell };

  if (input.viewer === 'player' && input.roomVisibility?.[roomId] === false) {
    return { verdict: 'refuse', reason: 'hidden-room', cell };
  }

  return { verdict: 'commit', cell, roomId };
}
