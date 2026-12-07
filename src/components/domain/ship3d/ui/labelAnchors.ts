/**
 * labelAnchors - where each room label sits in the 3D scene (Phase 39 plan 14, VIEW-05, D-R5).
 *
 * Pure: a room's label point is the same grid point the 2D map uses (roomLabelGrid) nudged by label_offset
 * (grid cells), converted to ship-root space and lifted just above the room slab. A player labels only the
 * rooms that are present in the model (a hidden room is never built into the player model, D-06); the GM
 * labels every room and a room the players cannot see is flagged `ghost` so it renders dim.
 */
import type { GridRoom, RoomVisibilityState } from '@/types/encounterMap';
import { roomLabelGrid } from '@/components/domain/encounter/geometry/roomGeometry';
import { ROOM_T, gridToWorld, type Centre } from '../scene/contract';

/** Lift above the room slab so the label never z-fights the floor. */
const LABEL_LIFT = 0.02;

export interface LabelAnchor {
  id: string;
  /** Authored room name; may contain newlines. Render as text only (T-39-30). */
  text: string;
  /** Ship-root space. */
  position: [number, number, number];
  /** True for a GM-only view of a room the players cannot see. */
  ghost: boolean;
}

export interface LabelAnchorOptions {
  /** Rooms present in the model for a player; null for the GM (every room). */
  presentRoomIds: ReadonlySet<string> | null;
  roomVisibility: RoomVisibilityState;
}

export function roomLabelAnchors(
  rooms: readonly GridRoom[],
  centre: Centre,
  floorYOf: (roomId: string) => number,
  options: LabelAnchorOptions,
): LabelAnchor[] {
  const { presentRoomIds, roomVisibility } = options;
  const out: LabelAnchor[] = [];
  for (const room of rooms) {
    if (!room.name) continue;
    if (presentRoomIds && !presentRoomIds.has(room.id)) continue;
    const grid = roomLabelGrid(room);
    const [dx, dy] = room.label_offset ?? [0, 0];
    const [x, z] = gridToWorld(grid.gx + dx, grid.gy + dy, centre);
    out.push({
      id: room.id,
      text: room.name,
      position: [x, floorYOf(room.id) + ROOM_T + LABEL_LIFT, z],
      ghost: presentRoomIds === null && roomVisibility[room.id] === false,
    });
  }
  return out;
}
