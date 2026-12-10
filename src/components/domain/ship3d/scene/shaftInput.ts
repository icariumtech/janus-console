/**
 * shaftInput: the player and GM adapters from payload data to the shaft stub input (Phase 40 plan 11; VIEW-06,
 * D-11, D-12, D-17, T-40-35, T-40-38).
 *
 * `deriveShaftStubs` (plan 04) takes the decks with their flattened `poi`, the continuations, the shaft sizes
 * and the names a viewer may use. This module builds that from what each console already holds, with the viewer
 * and the room visibility added where the layer mounts:
 * - the PLAYER adapter reads `location_data.map` only: `current_deck`, `adjacent_decks`, `shaft_continuations`
 *   and `shaft_sizes`, through the same sanitising the 2D stack uses (`deckStackFromPayload`,
 *   `sanitizeShaftSizes`). The server's list of hidden shaft ends is never read, so a hidden end cannot become a
 *   stub (D-17); the 2D map draws it, and that divergence is recorded in PARITY. Names come from the current and
 *   the adjacent decks only, so a player gets a target name only inside `adjacent_decks`.
 * - the GM adapter reads the all-decks listing the GM console already loaded: every unique deck, every name, the
 *   listing's sizes, and no continuations (the GM holds every deck).
 *
 * Pure: no React, no three.js. Never throws and never mutates its input; every list in a result is a new array.
 */
import { deckStackFromPayload, sanitizeShaftSizes } from '@/components/domain/encounter/geometry/deckStack';
import type { ShaftRulesDeck } from '@/components/domain/encounter/geometry/shaftRules';
import type { DeckWithRooms } from '@/services/encounterApi';
import type { MultiDeckMapData, ShaftSize } from '@/types/encounterMap';
import { geometryKey } from './geometryKey';
import type { ShaftStubInput } from './shaftStubs';

/**
 * What both adapters produce: the stub derivation input without the viewer and the room visibility, which the
 * layer adds. (Named apart from `ShaftStubInput` of shaftStubs.ts, which it narrows.)
 */
export type ShaftSourceInput = Omit<ShaftStubInput, 'viewer' | 'roomVisibility' | 'decks' | 'continuations' | 'deckNames'> & {
  decks: ShaftRulesDeck[];
  continuations: { shaft: string; direction: 'up' | 'down' }[];
  shaftSizes?: Record<string, ShaftSize>;
  /** Deck id to full deck name, on a prototype-free object, for the decks this viewer may name. */
  deckNames: Record<string, string>;
};

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function newNames(): Record<string, string> {
  return Object.create(null) as Record<string, string>;
}

/** A deck for the rules: id, the level when it is a number, and a NEW poi list (entries are only read). */
function rulesDeck(id: string, level: unknown, poi: unknown): ShaftRulesDeck {
  const deck: ShaftRulesDeck = { id, poi: Array.isArray(poi) ? poi.slice() : [] };
  if (finite(level)) deck.level = level;
  return deck;
}

/**
 * Player adapter: `location_data` (the encounter payload) and the deck the surface shows to the stub input, or
 * null when the payload holds no current deck, the surface has no deck id, or the payload's current deck is not
 * that deck (a stale mismatch gives nothing rather than another deck's stops).
 */
export function playerShaftInput(locationData: unknown, activeDeckId: string | null | undefined): ShaftSourceInput | null {
  try {
    if (!nonEmpty(activeDeckId) || !isObj(locationData) || !isObj(locationData.map)) return null;
    const map = locationData.map;
    const current = map.current_deck;
    if (!isObj(current)) return null;
    const currentId = nonEmpty(current.id) ? current.id : map.current_deck_id;
    if (currentId !== activeDeckId) return null;

    const manifestDecks = isObj(map.manifest) && Array.isArray(map.manifest.decks) ? map.manifest.decks.filter(isObj) : [];
    const manifestEntry = manifestDecks.find((d) => d.id === activeDeckId);
    const currentLevel = finite(manifestEntry?.level) ? manifestEntry?.level : current.level;

    const decks: ShaftRulesDeck[] = [rulesDeck(activeDeckId, currentLevel, current.poi)];
    const deckNames = newNames();
    const currentName = nonEmpty(current.name) ? current.name : manifestEntry?.name;
    if (typeof currentName === 'string') deckNames[activeDeckId] = currentName;

    // The sanitising of the 2D stack is reused, not repeated: continuations and sizes come out of it.
    const stack = deckStackFromPayload(map as unknown as MultiDeckMapData, 0);
    const seen = new Set<string>([activeDeckId]);
    for (const ghost of stack?.decks ?? []) {
      if (!isObj(ghost) || !nonEmpty(ghost.id) || seen.has(ghost.id)) continue;
      seen.add(ghost.id);
      decks.push(rulesDeck(ghost.id, ghost.level, ghost.poi));
      if (typeof ghost.name === 'string') deckNames[ghost.id] = ghost.name;
    }

    const input: ShaftSourceInput = {
      activeDeckId,
      decks,
      continuations: (stack?.shaftContinuations ?? []).map((c) => ({ shaft: c.shaft, direction: c.direction })),
      deckNames,
    };
    const shaftSizes = stack ? stack.shaftSizes : sanitizeShaftSizes(map.shaft_sizes);
    if (shaftSizes) input.shaftSizes = { ...shaftSizes };
    return input;
  } catch {
    return null;
  }
}

/**
 * GM adapter: the all-decks listing the GM console already holds, the displayed deck's id and the listing's shaft
 * sizes to the stub input. A repeated deck id counts once; no continuations (the GM holds every deck). Null when
 * there is no usable deck, no active id or the active deck is not in the listing.
 */
export function gmShaftInput(
  allDecks: readonly DeckWithRooms[] | null | undefined,
  activeDeckId: string | null | undefined,
  shaftSizes?: unknown,
): ShaftSourceInput | null {
  try {
    if (!nonEmpty(activeDeckId) || !Array.isArray(allDecks)) return null;
    const decks: ShaftRulesDeck[] = [];
    const deckNames = newNames();
    const seen = new Set<string>();
    for (const deck of allDecks as readonly unknown[]) {
      if (!isObj(deck) || !nonEmpty(deck.id) || seen.has(deck.id)) continue;
      seen.add(deck.id);
      decks.push(rulesDeck(deck.id, deck.level, deck.poi));
      if (typeof deck.name === 'string') deckNames[deck.id] = deck.name;
    }
    if (!seen.has(activeDeckId)) return null;
    const input: ShaftSourceInput = { activeDeckId, decks, continuations: [], deckNames };
    const sizes = sanitizeShaftSizes(shaftSizes);
    if (sizes) input.shaftSizes = { ...sizes };
    return input;
  } catch {
    return null;
  }
}

/**
 * A content fingerprint of the stub input, so a memoised view re-renders only when a shaft changes (the payload
 * is a fresh object every poll). Only what the stubs are derived from counts: deck ids, levels and names, the
 * shaft-bearing POIs, the continuations and the sizes.
 */
export function shaftInputKey(input: ShaftSourceInput | null | undefined): string {
  if (!input) return 'none';
  return geometryKey({
    active: input.activeDeckId,
    decks: input.decks.map((deck) => ({
      id: deck.id,
      level: deck.level,
      shafts: (Array.isArray(deck.poi) ? deck.poi : []).filter((e) => isObj(e) && e.shaft !== undefined && e.shaft !== null),
    })),
    continuations: input.continuations,
    sizes: input.shaftSizes ?? null,
    names: Object.keys(input.deckNames).map((id) => [id, input.deckNames[id]]),
  });
}
