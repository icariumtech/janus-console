/**
 * overlayModel — what each viewer may see of the overlays on top of the room, door, plate and hull nodes:
 * POIs, vents and blueprint detail lines (Phase 39 plan 04; VIEW-03, VIEW-05, DET-04).
 *
 * This is the one place the fog rules of the overlays are decided; the scene components draw whatever this
 * returns and never decide visibility themselves (T-39-09). A player never receives an item for a hidden
 * room; the GM receives it flagged `ghost`. Pure and deterministic: no React, no three.js, the input is
 * never mutated. Doors stay in `buildSceneModel`; POIs are floor decals, so nothing here knows about icons.
 */
import type { DetailEntry, PoiData, RoomVisibilityState, VentPath } from '@/types/encounterMap';
import { partitionDetails } from '../../encounter/details/detailNormalizer';
import type { EncounterOverlayInput } from './overlayInput';

export interface OverlayViewer {
  kind: 'player' | 'gm';
}

export interface OverlayState {
  roomVisibility: RoomVisibilityState;
  /**
   * Player only: the rooms currently drawn (including a room that is mid-hide). When given it replaces the
   * roomVisibility rule, so an item leaves with its room's fade and not before.
   */
  presentRoomIds?: ReadonlySet<string>;
  ventsVisible: boolean;
}

/** Detail lines of one room, or the exterior (`roomId` null). */
export interface DetailGroup {
  roomId: string | null;
  entries: DetailEntry[];
  ghost: boolean;
}

export interface PoiItem {
  poi: PoiData;
  ghost: boolean;
}

export interface VentGroup {
  entries: VentPath[];
  ghost: boolean;
}

export interface OverlayModel {
  detailGroups: DetailGroup[];
  /** Null when this viewer gets no vents right now (or the deck has none). */
  vents: VentGroup | null;
  pois: PoiItem[];
}

/** The 2D map and `isRevealed` rule: a room is visible unless its visibility is explicitly false. */
function isVisibleRoom(roomId: string, roomVisibility: RoomVisibilityState): boolean {
  return roomVisibility[roomId] !== false;
}

export function buildOverlayModel(input: EncounterOverlayInput, viewer: OverlayViewer, state: OverlayState): OverlayModel {
  const isGM = viewer.kind === 'gm';

  /** A player sees an item of this room; the GM sees every room. */
  const present = (roomId: string): boolean => {
    if (isGM) return true;
    return state.presentRoomIds ? state.presentRoomIds.has(roomId) : isVisibleRoom(roomId, state.roomVisibility);
  };
  /** The GM sees a hidden room's items dimmed; a player never gets one, so never a ghost. */
  const ghostRoom = (roomId: string): boolean => isGM && !isVisibleRoom(roomId, state.roomVisibility);

  // Details: the exterior is always present; interior groups follow the room. partitionDetails owns the
  // dangling-room fail-safe (dropped for a player, shown as exterior to the GM).
  const { exterior, byRoom } = partitionDetails(input.details, input.rooms, isGM);
  const detailGroups: DetailGroup[] = [];
  if (exterior.length > 0) detailGroups.push({ roomId: null, entries: exterior, ghost: false });
  for (const room of input.rooms) {
    const entries = byRoom.get(room.id);
    if (!entries || !present(room.id)) continue;
    detailGroups.push({ roomId: room.id, entries, ghost: ghostRoom(room.id) });
  }

  const pois: PoiItem[] = [];
  for (const poi of input.poi) {
    if (typeof poi.room !== 'string' || !present(poi.room)) continue;
    pois.push({ poi, ghost: ghostRoom(poi.room) });
  }

  // Vents are a layer of their own (D-R1): not room-gated, one GM-toggled switch.
  let vents: VentGroup | null = null;
  if (input.vents.length > 0 && (isGM || state.ventsVisible)) {
    vents = { entries: input.vents, ghost: !state.ventsVisible };
  }

  return { detailGroups, vents, pois };
}
