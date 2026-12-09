/**
 * activeDeck — the encounter view draws the active deck only (Phase 39 D-R3; ghost decks are Phase 40).
 *
 * `narrowToActiveDeck` runs on the `SceneInput` AFTER the fault gate, which judges every deck the viewer holds
 * (Phase 38 D-12, D-17), and BEFORE `buildSceneModel`, whose viewer-aware filter still decides what a player may
 * see. Narrowing only drops decks and hull entries, so it can never reintroduce a hidden room (T-39-01) and never
 * replaces that filter.
 *
 * The two helpers read the framing numbers the camera rig needs off the narrowed model.
 */
import type { SceneModel } from './buildSceneModel';
import type { SceneInput } from './sceneInput';
import { roomOutlines, type Outline } from './generate/shapes';
import { quietLog } from './sceneLog';

/**
 * Keep only the deck whose id is `deckId`, else the first deck. Keep the hull entry of that deck (by id, else by
 * level, else none). `levels` (floor Y and hull shell heights depend on the whole-location list), `sharedHull`,
 * `settings`, `faultFlags` and `roomVisibility` are never touched.
 */
export function narrowToActiveDeck(input: SceneInput, deckId: string | undefined): SceneInput {
  const decks = Array.isArray(input.decks) ? input.decks : [];
  const kept = decks.find((deck) => deck.id === deckId) ?? decks[0];
  if (!kept) return { ...input, decks: [], hullDecks: [] };
  const hullDecks = Array.isArray(input.hullDecks) ? input.hullDecks : [];
  const byId = hullDecks.find((hull) => hull.id === kept.id);
  const hull = byId ?? hullDecks.find((entry) => entry.level === kept.level);
  return { ...input, decks: [kept], hullDecks: hull ? [hull] : [] };
}

/** World Y of the drawn deck's floor: the first room or deck plate node, 0 when the model draws neither. */
export function sceneFloorY(model: SceneModel): number {
  if (model.frame && model.frame.outlines.length > 0) return model.frame.floorY;
  const node = model.nodes.find((n) => n.kind === 'room' || n.kind === 'deck_floor');
  return node ? node.floorY : 0;
}

function outlinesOf(model: SceneModel): Outline[] {
  // The reveal-independent frame first (every room, hull): fog must not move the camera. Fall back to the drawn nodes.
  if (model.frame && model.frame.outlines.length > 0) return model.frame.outlines;
  const outlines: Outline[] = [];
  for (const node of model.nodes) {
    if (node.kind === 'room') outlines.push(...roomOutlines({ id: node.id, geometry: node.geometry }, quietLog));
    else if (node.kind === 'deck_floor' || node.kind === 'hull') outlines.push(...node.outlines);
  }
  return outlines;
}

/**
 * World-unit footprint of the drawn model, measured about the ship centre (the world origin and the camera
 * anchor, assumption 16): the full width and depth of the symmetric box around the origin that holds every room,
 * deck plate and hull outline. One cell is one world unit. At least 1 by 1, so a degenerate model never divides
 * by zero.
 */
export function sceneExtent(model: SceneModel): { width: number; depth: number } {
  const { centre } = model;
  if (!centre) return { width: 1, depth: 1 };
  let halfW = 0;
  let halfD = 0;
  for (const outline of outlinesOf(model)) {
    for (const ring of [outline.outer, ...outline.holes]) {
      for (const point of ring) {
        halfW = Math.max(halfW, Math.abs(point.x - centre.cx));
        halfD = Math.max(halfD, Math.abs(point.y - centre.cy));
      }
    }
  }
  return { width: Math.max(1, halfW * 2), depth: Math.max(1, halfD * 2) };
}
