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
import type { DeckHullEntry, DeckStackInput, GhostDeck, MultiDeckMapData } from '../../../../types/encounterMap';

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
 * Copy the five hull-entry keys of a deck into a NEW object (G-35-1): id, level
 * and, when defined, unit_size, rotation and hull. Any other key (rooms, names)
 * is left behind, so both mounts hand the renderer hull data only.
 */
export function toDeckHullEntry(source: {
  id: string;
  level: number;
  unit_size?: number;
  rotation?: number;
  hull?: DeckHullEntry['hull'];
}): DeckHullEntry {
  const entry: DeckHullEntry = { id: source.id, level: source.level };
  if (source.unit_size !== undefined) entry.unit_size = source.unit_size;
  if (source.rotation !== undefined) entry.rotation = source.rotation;
  if (source.hull !== undefined) entry.hull = source.hull;
  return entry;
}

/**
 * Turn a multi-deck payload map into the renderer's `deckStack` prop. Returns
 * undefined unless the map names its active deck and carries a non-empty
 * `adjacent_decks` list (single-deck locations and ship_deck_* maps, D-21).
 * `deck_hulls` (every deck of the location, G-35-1) is copied into `deckHulls`
 * with unusable entries dropped; the payload itself is never mutated.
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
  if (Array.isArray(map.deck_hulls)) {
    const deckHulls = map.deck_hulls
      .filter((e): e is DeckHullEntry => !!e && typeof e === 'object' && typeof e.id === 'string')
      .map(toDeckHullEntry);
    if (deckHulls.length > 0) input.deckHulls = deckHulls;
  }
  return input;
}

/** Where a layer is drawn: vertical offset in SVG pixels and opacity. */
export interface LayerValues {
  y: number;
  opacity: number;
}

/** One layer's slide: animate `from` to `to`; `leaving` layers are unmounted by the caller at completion. */
export interface StackTween {
  deckId: string;
  from: LayerValues;
  to: LayerValues;
  leaving: boolean;
}

export interface StackTweenPlan {
  seconds: number;
  ease: string;
  tweens: StackTween[];
}

export interface PlanStackTweenInput {
  prev: StackLayer[];
  next: StackLayer[];
  /** Live values of layers currently mounted (a slide that was interrupted, D-13). */
  current?: Record<string, LayerValues>;
  stepY: number;
}

/** Resting values of a slot: its offset and ghost opacity. */
export function restValues(slot: number, stepY: number): LayerValues {
  return { y: slotOffsetY(slot, stepY), opacity: ghostOpacity(Math.abs(slot)) };
}

/**
 * Plan the whole deck-switch slide as plain data (D-09, D-10, D-11, D-13).
 *
 * Every layer moves on one plan. Layers entering the window start transparent one
 * stack shift behind their slot; layers leaving slide one shift beyond their old
 * slot and fade out. Starting values come from `current` (live values of a slide
 * in progress) when supplied, otherwise from the previous rest values. Pure: no
 * viewer-specific input and no mutation of the arguments.
 */
export function planStackTween({ prev, next, current, stepY }: PlanStackTweenInput): StackTweenPlan {
  const prevById = new Map(prev.map((l) => [l.deckId, l]));
  const nextIds = new Set(next.map((l) => l.deckId));

  const shared = next.find((l) => prevById.has(l.deckId));
  const shiftY = shared
    ? restValues(shared.slot, stepY).y - restValues(prevById.get(shared.deckId)!.slot, stepY).y
    : 0;

  const tweens: StackTween[] = next.map((layer) => {
    const to = restValues(layer.slot, stepY);
    const before = prevById.get(layer.deckId);
    const live = current?.[layer.deckId];
    const from = live
      ? { ...live }
      : before
        ? restValues(before.slot, stepY)
        : { y: to.y - shiftY, opacity: 0 };
    return { deckId: layer.deckId, from, to, leaving: false };
  });

  for (const layer of prev) {
    if (nextIds.has(layer.deckId)) continue;
    const rest = restValues(layer.slot, stepY);
    const live = current?.[layer.deckId];
    tweens.push({
      deckId: layer.deckId,
      from: live ? { ...live } : rest,
      to: { y: rest.y + shiftY, opacity: 0 },
      leaving: true,
    });
  }

  return { seconds: STACK_SLIDE_SECONDS, ease: STACK_SLIDE_EASE, tweens };
}
