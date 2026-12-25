/**
 * editorOverlayInput: the active deck's overlay (POI decals, detail linework, vents) for the editor's 3D preview
 * (Phase 42 plan 12, EDIT-07, T-42-26).
 *
 * The editor passed only a scene input, so the shared surface drew rooms, walls and doors but no POIs. This is the
 * one named seam that feeds it the overlay: a thin wrapper over the GM adapter, no new parsing. `deckToMapData`
 * already flattens room-authored POIs into the deck-level `poi` list with the owning `room`, a position (the room
 * centre when none is authored) and the icon. `gmOverlayInput` drops an entry without an id, room, icon or finite
 * position and never throws, so a half-typed POI in the live buffer cannot blank the preview.
 */
import { gmOverlayInput, type EncounterOverlayInput } from '@/components/domain/ship3d/scene/overlayInput';

/** The overlay of one deck's map data, or null when there is no deck data. */
export function editorOverlayInput(mapData: unknown): EncounterOverlayInput | null {
  return gmOverlayInput(mapData);
}
