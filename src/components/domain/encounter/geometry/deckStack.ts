/**
 * deckStack — pure model for the stacked-deck (ghost layer) view.
 *
 * No React, no GSAP, no DOM. Decides which neighbouring decks are drawn, how
 * far each is offset along the vertical screen axis and how faded it is.
 *
 * Decisions: D-01 (neighbours are +/-2 decks by level order), D-02 (opacity
 * ramp, tuned in UAT), D-14 (slide timing constants), D-20 (one place to flip
 * the stack direction).
 */
import type { DeckStackInput, GhostDeck, MultiDeckMapData } from '../../../../types/encounterMap';

/** Decks either side of the active deck that join the stack. */
export const STACK_RADIUS = 2;
/** Vertical distance between adjacent layers, in grid cells. */
export const STACK_STEP_UNITS = 3;
/** The single flip point for stack direction: -1 draws higher levels higher on screen. */
export const STACK_Y_DIRECTION = -1;
/** Duration of the deck-switch slide, in seconds (consumed by the GSAP plan). */
export const STACK_SLIDE_SECONDS = 0.7;
/** Easing of the deck-switch slide. */
export const STACK_SLIDE_EASE = 'power2.inOut';

export interface StackLayer {
  deckId: string;
  /** Signed distance from the active deck in level order: 0 = active, +1 = next level up. */
  slot: number;
}

/**
 * Lay decks out around the active one. Dedupes by id (first occurrence wins),
 * sorts by level ascending and keeps entries within STACK_RADIUS slots.
 * Returns [] when the active id is not among the decks.
 */
export function stackLayers(decks: { id: string; level: number }[], activeId: string): StackLayer[] {
  const seen = new Set<string>();
  const unique = decks.filter((d) => {
    if (seen.has(d.id)) return false;
    seen.add(d.id);
    return true;
  });
  const ordered = [...unique].sort((a, b) => a.level - b.level);
  const activeIndex = ordered.findIndex((d) => d.id === activeId);
  if (activeIndex < 0) return [];
  return ordered
    .map((d, i) => ({ deckId: d.id, slot: i - activeIndex }))
    .filter((l) => Math.abs(l.slot) <= STACK_RADIUS);
}

/** Ghost opacity by slot distance: 1, 0.5, 0.25 for 0, 1, 2; 0 beyond (UI-SPEC Ghost treatment, D-02). */
export function ghostOpacity(distance: number): number {
  if (distance === 0) return 1;
  if (distance === 1) return 0.5;
  if (distance === 2) return 0.25;
  return 0;
}

/** Vertical gap between adjacent layers in SVG pixels. */
export function stackStepY(unitSize: number): number {
  return STACK_STEP_UNITS * unitSize;
}

/** Y offset of a slot. The trailing `+ 0` turns slot 0 into a positive zero, never negative zero. */
export function slotOffsetY(slot: number, stepY: number): number {
  return STACK_Y_DIRECTION * slot * stepY + 0;
}

/**
 * Turn a multi-deck payload map into the renderer's `deckStack` prop. Returns
 * undefined unless the map names its active deck and carries a non-empty
 * `adjacent_decks` list (single-deck locations and ship_deck_* maps, D-21).
 */
export function deckStackFromPayload(
  map: MultiDeckMapData | null | undefined,
  fallbackLevel: number,
): DeckStackInput | undefined {
  if (!map?.current_deck_id) return undefined;
  const decks: GhostDeck[] | undefined = map.adjacent_decks;
  if (!Array.isArray(decks) || decks.length === 0) return undefined;
  const activeInfo = map.manifest?.decks?.find((d) => d.id === map.current_deck_id);
  const input: DeckStackInput = {
    activeDeckId: map.current_deck_id,
    activeLevel: activeInfo?.level ?? fallbackLevel,
    decks,
  };
  const colliding = map.colliding_room_ids;
  if (Array.isArray(colliding) && colliding.length > 0) {
    input.collidingRoomIds = new Set(colliding.filter((id): id is string => typeof id === 'string'));
  }
  return input;
}
