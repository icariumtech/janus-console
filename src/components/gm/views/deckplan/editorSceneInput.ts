/**
 * editorSceneInput: the parsed deckplan buffer as the scene input of the editor's 3D preview
 * (Phase 42 plan 01, EDIT-07, D-08, A5, UI-2).
 *
 * The editor previews text that is not saved yet, so there is no server listing and no server `grid_center`.
 * The decks and hull come straight from the parse and the ship centre is computed on the client
 * (`computeGridCentre`, pinned to the server formula by shared golden vectors).
 */
import { gmSceneInput, type GmListing, type SceneInput } from '@/components/domain/ship3d/scene/sceneInput';
import { computeGridCentre } from '@/components/domain/ship3d/scene/gridCentre';
import type { DeckplanDoc } from './useDeckplanModel';

/** The editor's developer switch: 3D always, with the 2D map only as the fallback (D-08, assumption A5). */
export const EDITOR_SCENE_DEV3D = true;

/**
 * The scene input of one parsed deckplan. `gmSceneInput` gives every deck its rooms and doors and every deck a
 * shell, with both fault flags false: the scene fault gate then checks the decks itself, like the GM surface.
 */
export function editorSceneInput(doc: DeckplanDoc): SceneInput {
  // The editor has no server listing; `GmListing` is the Pick of `AllDecksResponse` that gmSceneInput reads,
  // and the parsed document carries the same keys it reads (hull, decks, grid_center). One narrow cast here
  // rather than widening `GmListing` for every other caller.
  const listing = {
    manifest: { hull: doc.hull },
    decks: doc.decks,
    model_settings: { grid_center: computeGridCentre(doc.decks, doc.hull) },
  } as unknown as GmListing;
  return gmSceneInput(listing);
}
