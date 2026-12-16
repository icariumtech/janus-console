/**
 * MapPreview2D skeleton (Phase 41 plan 07, RED only): the API shape of the former MapPreview body, with no
 * behaviour. The next commit replaces it with the real body.
 */
import type { EncounterMapData, GridEncounterMapData, RoomVisibilityState } from '@/types/encounterMap';

export interface MapPreview2DProps {
  mapData: EncounterMapData | GridEncounterMapData;
  roomVisibility: RoomVisibilityState;
  [key: string]: unknown;
}

export function MapPreview2D(_props: MapPreview2DProps) {
  return null;
}
