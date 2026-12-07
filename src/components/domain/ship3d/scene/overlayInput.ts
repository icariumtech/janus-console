/** RED stub: signatures only, no behaviour yet. */
import type { DetailEntry, GridRoom, PoiData, VentPath } from '@/types/encounterMap';

export interface EncounterOverlayInput {
  deckId: string;
  rooms: GridRoom[];
  details: DetailEntry[];
  vents: VentPath[];
  poi: PoiData[];
}

export function playerOverlayInput(_locationData: unknown): EncounterOverlayInput | null {
  return null;
}

export function gmOverlayInput(_deckMap: unknown): EncounterOverlayInput | null {
  return null;
}

export function overlayContentKey(_overlay: EncounterOverlayInput | null): string {
  return '';
}
