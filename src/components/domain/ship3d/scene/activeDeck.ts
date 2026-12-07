// RED scaffold: signatures only, wrong on purpose. Replaced in the GREEN commit.
import type { SceneModel } from './buildSceneModel';
import type { SceneInput } from './sceneInput';

export function narrowToActiveDeck(input: SceneInput, _deckId: string | undefined): SceneInput {
  return { ...input, decks: [...input.decks, ...input.decks] };
}
export function sceneFloorY(_model: SceneModel): number {
  return Number.NaN;
}
export function sceneExtent(_model: SceneModel): { width: number; depth: number } {
  return { width: 0, depth: 0 };
}
