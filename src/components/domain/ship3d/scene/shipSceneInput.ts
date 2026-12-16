/**
 * shipSceneInput: the campaign ship's player payload deck becomes a scene input (Phase 41 plan 04, SURF-01,
 * SURF-02, D-08).
 *
 * The data source is the player-shaped `ship_deck_data` only, read through `playerSceneInput` and
 * `playerOverlayInput`. The GM adapters are never imported here (T-41-12). Players see every ship room (D-08), so
 * the input carries an empty room visibility map: no per-room filtering is applied on a ship map.
 */
import type { ShipDeckData } from '@/types/gmConsole';
import { playerOverlayInput, type EncounterOverlayInput } from './overlayInput';
import { playerSceneInput, type SceneInput } from './sceneInput';

/** The scene input for a `ship_deck_data` block, or null when there is none yet. */
export function shipSceneInput(deck: ShipDeckData | null | undefined): SceneInput | null {
  if (!deck) return null;
  const input = playerSceneInput({ model_settings: deck.model_settings, map: deck });
  // D-08: every ship room is shown, whatever a payload might carry.
  return { ...input, roomVisibility: {} };
}

/** The active deck's overlay input (rooms, details, vents, POIs) for a `ship_deck_data` block. */
export function shipOverlayInput(deck: ShipDeckData | null | undefined): EncounterOverlayInput | null {
  if (!deck) return null;
  return playerOverlayInput({ map: deck });
}
