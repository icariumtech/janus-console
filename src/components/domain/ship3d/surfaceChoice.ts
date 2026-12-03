/**
 * surfaceChoice: the one rule for when a display shows 3D (Phase 38 plan 12, D-07, D-08, D-15).
 *
 * Both the GM tactical map and the player encounter display ask `show3D`. With the developer switch
 * (JANUS_DEV_3D, delivered as `dev_3d`) off, every map is the 2D map, a map with a model.glb included, so live
 * play never changes. With it on, a map that has a glb or at least one deck with a room is drawn in 3D.
 */
import type { SceneInput } from './scene/sceneInput';

export interface Show3DArgs {
  /** The developer switch; only the boolean `true` turns 3D on. */
  dev3d: boolean;
  /** The map's model.glb url, when it has one. */
  modelUrl?: string | null;
  /** Decks with at least one room (`deckCountOf`). */
  deckCount: number;
}

export function show3D({ dev3d, modelUrl, deckCount }: Show3DArgs): boolean {
  if (dev3d !== true) return false;
  return (typeof modelUrl === 'string' && modelUrl.length > 0) || deckCount >= 1;
}

/** Decks of a scene input that hold at least one room; a null input has none. */
export function deckCountOf(input: SceneInput | null | undefined): number {
  if (!input) return 0;
  return input.decks.filter((deck) => deck.rooms.length > 0).length;
}
