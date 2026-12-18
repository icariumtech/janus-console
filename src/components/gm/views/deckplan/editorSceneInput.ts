// RED-phase stub (Phase 42 plan 01): replaced by the real adapter in the GREEN commit.
import type { SceneInput } from '@/components/domain/ship3d/scene/sceneInput';
import type { DeckplanDoc } from './useDeckplanModel';

export const EDITOR_SCENE_DEV3D = false;

export function editorSceneInput(_doc: DeckplanDoc): SceneInput {
  return {
    decks: [],
    levels: [],
    sharedHull: null,
    hullDecks: [],
    settings: { gridCenter: null, deckSpacing: undefined, accents: {} },
    faultFlags: { rotation: true, door: true },
    roomVisibility: { stub: true } as never,
  };
}
