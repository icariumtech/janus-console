/**
 * shaftStubs — the shaft stubs of the active deck (Phase 40 plan 04; VIEW-06, D-11, D-12, D-17).
 *
 * On the 3D path only the selected deck is drawn (D-10), so a shaft is a fading column on each of its
 * stops, reaching above the deck (up) or below it (down), with the target deck name, never a column through other decks.
 *
 * Pure: no React, no three.js, no clock. Shafts are NOT re-derived (D-12): `validateShafts` decides kind,
 * grouping, alignment and size, and only its drawable shafts are read. Direction comes from a neighbouring
 * stop of the same shaft on a higher or lower deck level, or from a `shaft_continuations` entry; a
 * continuation carries no position, so its stub sits on the active deck's own stop with no target.
 *
 * Fog (D-12, D-17): a player gets no stub for a stop in a room marked hidden and none for a stop with no room
 * id. The 2D gate skips the fog check when a stop has no room key; that gap is deliberately not copied. The
 * server's list of hidden shaft ends is not an input at all, so a hidden end can never become a stub. The
 * player's stops are also removed BEFORE the shaft rules run, so a hidden neighbouring stop decides neither
 * validity nor direction. The GM gets every stop, dimmed to HIDDEN_ROOM_DIM when its room is hidden.
 *
 * Names (UI-SPEC amendment to D-11): the label is the target deck name cut at the first ' - ', uppercased and
 * capped; a viewer gets a name only for a deck present in `deckNames` (a player passes the decks of its
 * `adjacent_decks` only), otherwise UP or DOWN, so the server's withheld continuation targets stay withheld.
 *
 * Robustness (T-40-13): never throws, never mutates its input.
 */
import {
  validateShafts,
  type ShaftKind,
  type ShaftRulesDeck,
  type ValidShaft,
} from '@/components/domain/encounter/geometry/shaftRules';
import { sanitizeShaftSizes } from '@/components/domain/encounter/geometry/deckStack';
import { HIDDEN_ROOM_DIM } from '@/components/domain/hologram/hologramStyle';
import type { RoomVisibilityState, ShaftSize } from '@/types/encounterMap';

export type StubDirection = 'up' | 'down';

/** The label cap in characters, ellipsis included (UI-SPEC Shafts: Label). */
export const STUB_NAME_MAX_CHARS = 12;
const ELLIPSIS = '…';

/** One stub: a ladder or elevator stop of the active deck and the way it leads. */
export interface ShaftStub {
  /** `${shaft}|${direction}`: unique per stub, stable across frames. */
  id: string;
  shaft: string;
  kind: ShaftKind;
  direction: StubDirection;
  /** Grid position of the active deck's own stop. */
  x: number;
  y: number;
  roomId: string | null;
  /** Footprint in grid cells. */
  size: ShaftSize;
  /** The deck the stub leads to; null for a continuation (no target is known). */
  targetDeckId: string | null;
  label: string;
  title: string;
  /** 1, or HIDDEN_ROOM_DIM for a GM stub whose room is hidden. */
  dim: number;
}

export interface ShaftStubInput {
  activeDeckId: string;
  /** Decks with their flattened poi, as `validateShafts` reads them. */
  decks: readonly ShaftRulesDeck[];
  /** `MultiDeckMapData.shaft_continuations`, server-filtered. */
  continuations?: readonly { shaft: string; direction: StubDirection }[];
  /** The wire `shaft_sizes`, `{id: {w, h}}`. */
  shaftSizes?: unknown;
  /** Deck id to deck name, for the decks this viewer may name. */
  deckNames?: Readonly<Record<string, string>>;
  viewer: 'gm' | 'player';
  roomVisibility: RoomVisibilityState;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A room is hidden only when its visibility is explicitly false (the 2D `isRevealed` rule). */
function isHidden(room: string | null, roomVisibility: RoomVisibilityState | null | undefined): boolean {
  return room !== null && room !== '' && !!roomVisibility && roomVisibility[room] === false;
}

/**
 * The label of a stub: the deck name cut at its first ' - ', trimmed, uppercased and capped at
 * STUB_NAME_MAX_CHARS (11 characters plus an ellipsis when longer); UP or DOWN when the name is unknown.
 */
export function stubLabel(name: unknown, direction: StubDirection): string {
  const fallback = direction === 'up' ? 'UP' : 'DOWN';
  if (typeof name !== 'string') return fallback;
  const cut = name.split(' - ')[0].trim().toUpperCase();
  if (cut === '') return fallback;
  const chars = Array.from(cut);
  return chars.length > STUB_NAME_MAX_CHARS ? chars.slice(0, STUB_NAME_MAX_CHARS - 1).join('') + ELLIPSIS : cut;
}

/** The known full name of a deck: an own string entry of `deckNames`, else undefined. */
function knownName(deckNames: ShaftStubInput['deckNames'], deckId: string | null): string | undefined {
  if (deckId === null || !isRecord(deckNames) || !Object.prototype.hasOwnProperty.call(deckNames, deckId)) return undefined;
  const name = deckNames[deckId];
  return typeof name === 'string' && name.trim() !== '' ? name : undefined;
}

/**
 * A player's deck list with every shaft entry in a hidden room or with no room id removed (D-17).
 *
 * One exception, from the wire: a NEIGHBOURING deck's stops reach a player as geometry only (shaft, icon and
 * position, no `room` key, `GHOST_POI_KEYS`), already fog-judged by the server. A room-less stop on a deck other
 * than the active one therefore stays (it decides the direction and the target); a stop that names a hidden room
 * is still removed, and the active deck's own stop must still name a revealed room.
 */
function playerDecks(decks: readonly ShaftRulesDeck[], roomVisibility: RoomVisibilityState, activeDeckId: string): ShaftRulesDeck[] {
  const out: ShaftRulesDeck[] = [];
  for (const deck of decks) {
    if (!isRecord(deck) || !Array.isArray(deck.poi)) {
      out.push(deck);
      continue;
    }
    const neighbour = deck.id !== activeDeckId;
    const poi = deck.poi.filter((entry: unknown) => {
      if (!isRecord(entry) || entry.shaft === undefined || entry.shaft === null) return true;
      if (neighbour && !('room' in entry)) return true;
      return typeof entry.room === 'string' && entry.room !== '' && !isHidden(entry.room, roomVisibility);
    });
    out.push({ ...deck, poi });
  }
  return out;
}

/** The `shafts:` block `validateShafts` reads sizes from, built from the wire `shaft_sizes`. */
function sizeBlock(shaftSizes: unknown): Record<string, { size: ShaftSize }> | undefined {
  const sizes = sanitizeShaftSizes(shaftSizes);
  if (!sizes) return undefined;
  const block: Record<string, { size: ShaftSize }> = Object.create(null);
  for (const id of Object.keys(sizes)) block[id] = { size: sizes[id] };
  return block;
}

/** The continuation sides by shaft id; anything malformed is ignored. */
function continuationSides(raw: unknown): Map<string, Set<StubDirection>> {
  const sides = new Map<string, Set<StubDirection>>();
  if (!Array.isArray(raw)) return sides;
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.shaft !== 'string' || entry.shaft === '') continue;
    if (entry.direction !== 'up' && entry.direction !== 'down') continue;
    const set = sides.get(entry.shaft) ?? new Set<StubDirection>();
    set.add(entry.direction);
    sides.set(entry.shaft, set);
  }
  return sides;
}

/** The deck of the nearest stop above (`up`) or below the active level, else null. */
function neighbourDeck(shaft: ValidShaft, level: number, direction: StubDirection): string | null {
  const above = direction === 'up';
  let best: { deck: string; level: number } | null = null;
  for (const stop of shaft.stops) {
    if (above ? stop.level <= level : stop.level >= level) continue;
    if (best === null || (above ? stop.level < best.level : stop.level > best.level)) best = { deck: stop.deck, level: stop.level };
  }
  return best ? best.deck : null;
}

/**
 * The stubs of the active deck for one viewer, ordered by shaft id then direction (plain string compare).
 * One stub per (shaft, direction); a shaft with a single stop and no neighbour has none. Never throws.
 */
export function deriveShaftStubs(input: ShaftStubInput): ShaftStub[] {
  try {
    const { activeDeckId, viewer, roomVisibility } = input;
    const player = viewer !== 'gm';
    const decks = Array.isArray(input.decks) ? input.decks : [];
    const report = validateShafts(player ? playerDecks(decks, roomVisibility, activeDeckId) : decks, sizeBlock(input.shaftSizes));
    const sides = continuationSides(input.continuations);
    const stubs: ShaftStub[] = [];
    for (const shaftId of Object.keys(report.shafts)) {
      const shaft = report.shafts[shaftId];
      const own = shaft.stops.find((stop) => stop.deck === activeDeckId);
      if (!own) continue;
      const hidden = isHidden(own.room, roomVisibility);
      if (player && (own.room === null || own.room === '' || hidden)) continue;
      for (const direction of ['up', 'down'] as const) {
        const targetDeckId = neighbourDeck(shaft, own.level, direction);
        if (targetDeckId === null && !sides.get(shaftId)?.has(direction)) continue;
        const name = knownName(input.deckNames, targetDeckId);
        stubs.push({
          id: `${shaftId}|${direction}`,
          shaft: shaftId,
          kind: shaft.kind,
          direction,
          x: own.x,
          y: own.y,
          roomId: own.room,
          size: { w: shaft.size.w, h: shaft.size.h },
          targetDeckId,
          label: stubLabel(name, direction),
          title: name !== undefined ? `Jump to ${name}` : `Jump to deck ${direction === 'up' ? 'above' : 'below'}`,
          dim: hidden ? HIDDEN_ROOM_DIM : 1,
        });
      }
    }
    return stubs.sort((a, b) => compareText(a.shaft, b.shaft) || compareText(a.direction, b.direction));
  } catch {
    return [];
  }
}
