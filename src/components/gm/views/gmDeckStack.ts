/**
 * gmDeckStack — builds the renderer's `deckStack` prop for the GM tactical map.
 *
 * GM ghosts come from the all-decks listing that useLocationMapBundle already
 * loads with the map (`bundle.allDecks`); nothing is fetched here. Hidden rooms
 * are kept because the GM sees them dimmed (D-07).
 *
 * Colliding room ids are dropped from every ghost deck as the user-approved
 * interim safeguard D-22 (same rule as the player path, `colliding_room_ids`
 * in core/encounter_utils.py): reveal state is one flat room-id map, so an id
 * shared by two decks must not draw a different room on a ghost. The safeguard
 * is inert once room ids are unique across decks. The set is computed over the
 * whole listing (location-wide: the GM is not a no-leak audience) and is
 * carried on the returned stack so the transient exiting ghost (35-09) can be
 * filtered with it too.
 *
 * Shaft stops (Phase 36): each ghost carries the listing's `poi` unchanged, `room` included, and
 * nothing is filtered by visibility (D-13: the GM sees every stop, a hidden-room stop draws dimmed).
 * `shaftContinuations` is derived by `gmShaftContinuations` (D-07). The listing's `shaft_sizes` (D-23)
 * arrives as the optional third argument, sanitised by the shared `sanitizeShaftSizes` into
 * `shaftSizes`; no usable entry leaves the key out.
 *
 * `deckHulls` (G-35-1) lists the hull data of EVERY unique deck of the listing,
 * the active deck included and never rooms: the GM list is the whole location,
 * so the GM union of hulls covers every deck whichever one is active.
 */
import type { DeckWithRooms } from '@/services/encounterApi';
import type { DeckStackInput, GhostDeck, GhostRoom, ShaftContinuation } from '@/types/encounterMap';
import { STACK_RADIUS, sanitizeShaftSizes, toDeckHullEntry } from '@/components/domain/encounter/geometry/deckStack';

/** The displayed map's own deck id, or undefined when absent / not a non-empty string. */
export function activeDeckIdOf(mapData: unknown): string | undefined {
  if (!mapData || typeof mapData !== 'object') return undefined;
  const id = (mapData as { deck_id?: unknown }).deck_id;
  return typeof id === 'string' && id !== '' ? id : undefined;
}

/** Entries of the listing with a string id; a repeated deck id keeps its first occurrence. */
function uniqueDecks(allDecks: DeckWithRooms[]): DeckWithRooms[] {
  const seen = new Set<string>();
  const out: DeckWithRooms[] = [];
  for (const d of allDecks) {
    if (!d || typeof d.id !== 'string' || seen.has(d.id)) continue;
    seen.add(d.id);
    out.push(d);
  }
  return out;
}

function roomIdOf(room: unknown): string | undefined {
  if (!room || typeof room !== 'object') return undefined;
  const id = (room as { id?: unknown }).id;
  return typeof id === 'string' ? id : undefined;
}

/**
 * Room ids that occur on more than one deck of the listing (D-22). Each id is
 * counted once per deck, so a repeat inside a single deck is not a collision.
 */
export function collidingRoomIds(allDecks: DeckWithRooms[]): Set<string> {
  const decksPerId = new Map<string, number>();
  for (const d of uniqueDecks(allDecks)) {
    if (!Array.isArray(d.rooms)) continue;
    const ids = new Set<string>();
    for (const room of d.rooms) {
      const id = roomIdOf(room);
      if (id !== undefined) ids.add(id);
    }
    ids.forEach((id) => decksPerId.set(id, (decksPerId.get(id) ?? 0) + 1));
  }
  const colliding = new Set<string>();
  decksPerId.forEach((count, id) => {
    if (count > 1) colliding.add(id);
  });
  return colliding;
}

/**
 * The D-07 continuation list for the GM stack: the same rule as `shaft_continuations` in
 * core/encounter_shafts.py (golden file core/tests/fixtures/shaft_continuation_vectors.json).
 *
 * The window is the active deck plus `STACK_RADIUS` decks each side in level order (list order is
 * irrelevant, a repeated deck id counts once). A shaft is listed `up` when at least two of its
 * stops lie on decks inside the window and another lies above it, `down` mirrored. The listing is
 * already filtered by the server (invalid shafts, colliding rooms) and nothing here reads
 * visibility: the GM sees every stop. Sorted by shaft then direction with plain string
 * comparison so the order matches Python. Never throws; malformed `poi` adds nothing.
 */
export function gmShaftContinuations(allDecks: DeckWithRooms[], activeDeckId: string): ShaftContinuation[] {
  const ordered = [...uniqueDecks(allDecks)].sort((a, b) => a.level - b.level);
  const activeIndex = ordered.findIndex((d) => d.id === activeDeckId);
  if (activeIndex < 0) return [];
  const low = Math.max(0, activeIndex - STACK_RADIUS);
  const high = Math.min(ordered.length - 1, activeIndex + STACK_RADIUS);

  const positions = new Map<string, number[]>();
  ordered.forEach((d, index) => {
    if (!Array.isArray(d.poi)) return;
    for (const entry of d.poi as unknown[]) {
      const shaft = entry && typeof entry === 'object' ? (entry as { shaft?: unknown }).shaft : undefined;
      if (typeof shaft !== 'string' || shaft === '') continue;
      const list = positions.get(shaft);
      if (list) list.push(index);
      else positions.set(shaft, [index]);
    }
  });

  const entries: ShaftContinuation[] = [];
  positions.forEach((indices, shaft) => {
    if (indices.filter((i) => i >= low && i <= high).length < 2) return;
    if (indices.some((i) => i > high)) entries.push({ shaft, direction: 'up' });
    if (indices.some((i) => i < low)) entries.push({ shaft, direction: 'down' });
  });
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return entries.sort((a, b) => compare(a.shaft, b.shaft) || compare(a.direction, b.direction));
}

/**
 * Turn the committed all-decks listing and the displayed map's deck id into the
 * renderer's `deckStack`. Returns undefined (active deck alone) when the id is
 * missing or unknown, or the location has fewer than two decks.
 */
export function buildGmDeckStack(
  allDecks: DeckWithRooms[],
  activeDeckId: string | undefined,
  shaftSizes?: unknown,
): DeckStackInput | undefined {
  if (!activeDeckId) return undefined;
  const decks = uniqueDecks(allDecks);
  const active = decks.find((d) => d.id === activeDeckId);
  if (!active || decks.length < 2) return undefined;

  const colliding = collidingRoomIds(decks);
  const ghosts: GhostDeck[] = decks
    .filter((d) => d.id !== activeDeckId)
    .map((d) => {
      // The listing carries grid rooms at runtime although the legacy type says otherwise.
      const rooms = d.rooms as unknown as GhostRoom[];
      const keepsAll = !Array.isArray(rooms) || !rooms.some((r) => colliding.has(roomIdOf(r) ?? ''));
      return {
        id: d.id,
        name: d.name,
        level: d.level,
        rotation: d.rotation,
        unit_size: d.unit_size,
        hull: d.hull,
        poi: d.poi,
        rooms: keepsAll ? rooms : rooms.filter((r) => !colliding.has(roomIdOf(r) ?? '')),
      };
    });

  const stack: DeckStackInput = {
    activeDeckId,
    activeLevel: active.level,
    decks: ghosts,
    deckHulls: decks.map(toDeckHullEntry),
  };
  if (colliding.size > 0) stack.collidingRoomIds = colliding;
  const shaftContinuations = gmShaftContinuations(decks, activeDeckId);
  if (shaftContinuations.length > 0) stack.shaftContinuations = shaftContinuations;
  const sizes = sanitizeShaftSizes(shaftSizes);
  if (sizes !== undefined) stack.shaftSizes = sizes;
  return stack;
}
