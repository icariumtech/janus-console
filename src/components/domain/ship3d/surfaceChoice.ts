/**
 * surfaceChoice: the one rule for when a display shows 3D (Phase 38 plans 12 and 14, D-07, D-08, D-15).
 *
 * Both the GM tactical map and the player encounter display ask `show3D`. With the developer switch
 * (JANUS_DEV_3D, delivered as `dev_3d`) off, every map is the 2D map, a map with a model.glb included, so live
 * play never changes. With it on, a map that has a glb is drawn in 3D (the glb path needs no centre), and a deck
 * map is drawn in 3D only when it has at least one deck with a room, a usable ship centre and something to draw.
 * Otherwise the 2D map stays, so the pane is never blank (Gap 1 of 38-VERIFICATION, WR-01). The probe that decides
 * this fails closed too: malformed geometry that makes the model builder throw means "2D map stays" (WR-05).
 */
import type { RoomVisibilityState } from '@/types/encounterMap';
import { buildSceneModel } from './scene/buildSceneModel';
import type { SceneInput } from './scene/sceneInput';

export interface Show3DArgs {
  /** The developer switch; only the boolean `true` turns 3D on. */
  dev3d: boolean;
  /** The map's model.glb url, when it has one. */
  modelUrl?: string | null;
  /** Decks with at least one room (`deckCountOf`). */
  deckCount: number;
  /** The scene input holds a usable ship centre (`hasCentreOf`). Required so a caller cannot fail open. */
  hasCentre: boolean;
  /** The model the surface would build holds a node or a fault (`drawableOf`). Required so a caller cannot fail open. */
  drawable: boolean;
}

export function show3D({ dev3d, modelUrl, deckCount, hasCentre, drawable }: Show3DArgs): boolean {
  if (dev3d !== true) return false;
  if (typeof modelUrl === 'string' && modelUrl.length > 0) return true;
  return deckCount >= 1 && hasCentre === true && drawable === true;
}

/** Decks of a scene input that hold at least one room; a null input has none. */
export function deckCountOf(input: SceneInput | null | undefined): number {
  if (!input) return 0;
  return input.decks.filter((deck) => deck.rooms.length > 0).length;
}

/** True when the scene input holds a usable ship centre; the model builder draws nothing without one. */
export function hasCentreOf(input: SceneInput | null | undefined): boolean {
  return Array.isArray(input?.settings?.gridCenter);
}

/**
 * True when the model `Ship3DView` would build for this viewer holds a node or a fault. It makes the same
 * `buildSceneModel` call `Ship3DView` makes, so the fog rules are not copied (a player model leaves out hidden
 * rooms, D-09). A fault counts: `Ship3DView` shows the fault screen for it, so the pane is not empty.
 *
 * The probe builds quietly (review IN-01): a door drop or a fail-closed error is logged once, by `Ship3DView`,
 * not a second time here. Only the probe's own "the builder threw" error below is kept, because a throw means
 * `Ship3DView` never mounts and nothing else would report it.
 *
 * A throw from the builder (authored geometry such as `polygon: [1, 2]`) is caught, logged once and answered
 * `false`, so the 2D map stays instead of the whole encounter display unmounting (WR-05, T-38-40).
 */
export function drawableOf(
  input: SceneInput | null | undefined,
  isGM: boolean,
  roomVisibility?: RoomVisibilityState,
): boolean {
  if (!input) return false;
  try {
    const model = buildSceneModel(roomVisibility ? { ...input, roomVisibility } : input, { kind: isGM ? 'gm' : 'player' }, { quiet: true });
    return model.fault !== null || model.nodes.length > 0;
  } catch (error) {
    console.error('ship3d: the scene model threw, so the 2D map stays', error);
    return false;
  }
}

export interface Show3DEncounterArgs {
  /** The developer switch; only the boolean `true` turns 3D on. */
  dev3d: boolean;
  /** The map's model.glb url, when it has one. */
  modelUrl?: string | null;
  /** Decks with at least one room (`deckCountOf`). */
  deckCount: number;
  /** The scene input holds a usable ship centre (`hasCentreOf`). */
  hasCentre: boolean;
  /** The model builder does not throw for this input (`buildableOf`). */
  buildable: boolean;
}

/**
 * The encounter view's surface rule (Phase 39 plan 15, VIEW-03), additive to `show3D`.
 *
 * Same as `show3D` except that it does not need the model to hold a node: a deck with rooms and a usable
 * centre keeps the 3D surface even when nothing is revealed to the player, so the NO SCHEMATIC REVEALED empty
 * state is reachable and the last room's fall can animate. The dev switch off, the glb path and the other
 * Phase 38 fallbacks (zero decks, no usable centre, a malformed polygon) are unchanged.
 */
export function show3DEncounter({ dev3d, modelUrl, deckCount, hasCentre, buildable }: Show3DEncounterArgs): boolean {
  if (dev3d !== true) return false;
  if (typeof modelUrl === 'string' && modelUrl.length > 0) return true;
  return deckCount >= 1 && hasCentre === true && buildable === true;
}

/**
 * True when the scene model builder does not throw for this viewer: the quiet probe of `drawableOf` without
 * its node count. A faulty deckplan builds (the fault screen owns it) and so does a model with nothing
 * revealed. A throw (authored geometry such as `polygon: [1, 2]`) is logged once and answered `false`, so the
 * 2D map stays (WR-05, T-38-40).
 */
export function buildableOf(
  input: SceneInput | null | undefined,
  isGM: boolean,
  roomVisibility?: RoomVisibilityState,
): boolean {
  if (!input) return false;
  try {
    buildSceneModel(roomVisibility ? { ...input, roomVisibility } : input, { kind: isGM ? 'gm' : 'player' }, { quiet: true });
    return true;
  } catch (error) {
    console.error('ship3d: the scene model threw, so the 2D map stays', error);
    return false;
  }
}
