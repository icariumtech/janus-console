/** RED stub: types and signature only, no behaviour yet. */
import type { DetailEntry, PoiData, RoomVisibilityState, VentPath } from '@/types/encounterMap';
import type { EncounterOverlayInput } from './overlayInput';

export interface OverlayViewer {
  kind: 'player' | 'gm';
}

export interface OverlayState {
  roomVisibility: RoomVisibilityState;
  presentRoomIds?: ReadonlySet<string>;
  ventsVisible: boolean;
}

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
  vents: VentGroup | null;
  pois: PoiItem[];
}

export function buildOverlayModel(_input: EncounterOverlayInput, _viewer: OverlayViewer, _state: OverlayState): OverlayModel {
  return { detailGroups: [], vents: null, pois: [] };
}
