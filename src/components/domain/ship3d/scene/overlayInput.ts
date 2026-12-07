/**
 * overlayInput — what the overlay model is built from, and the player and GM adapters that read it (Phase 39).
 *
 * The overlays (POIs, vents, blueprint detail lines) of the active deck reach the 3D view through one typed
 * `EncounterOverlayInput`. The player adapter reads `location_data.map.current_deck`; the GM adapter reads the
 * deck-map object the GM surface already holds. This module NEVER filters by visibility: that is
 * `overlayModel`'s job, so there is exactly one place where fog is decided.
 *
 * Tampering rule (T-39-10): POI text is authored data that ends up in React text children. Every string field
 * is kept only when `typeof value === 'string'` and is otherwise dropped, never stringified. Text is not
 * trimmed, escaped or reformatted here; React renders it as a text child.
 *
 * Pure: no React, no three.js. Every list in the result is a copy, so mutating a result never touches the
 * payload it came from.
 */
import type { DetailEntry, GridRoom, PoiData, PoiType, VentPath } from '@/types/encounterMap';
import { geometryKey } from './geometryKey';

/** The active deck's overlay content, as both viewers receive it. */
export interface EncounterOverlayInput {
  deckId: string;
  rooms: GridRoom[];
  details: DetailEntry[];
  vents: VentPath[];
  poi: PoiData[];
}

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Deep copy of a JSON-shaped value (payload data is JSON), so the result never aliases the source. */
function copyOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readRoom(raw: unknown): GridRoom | null {
  if (!isObj(raw) || typeof raw.id !== 'string') return null;
  const room = copyOf(raw) as unknown as GridRoom;
  if (typeof room.name !== 'string') room.name = '';
  return room;
}

function readVent(raw: unknown): VentPath | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !Array.isArray(raw.points)) return null;
  const vent: VentPath = { id: raw.id, points: copyOf(raw.points) as VentPath['points'] };
  if (typeof raw.label === 'string') vent.label = raw.label;
  return vent;
}

function readPoi(raw: unknown): PoiData | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.room !== 'string' || typeof raw.icon !== 'string') {
    return null;
  }
  const position = raw.position;
  if (!isObj(position) || !finite(position.x) || !finite(position.y)) return null;
  const poi: PoiData = {
    id: raw.id,
    type: (typeof raw.type === 'string' ? raw.type : 'objective') as PoiType,
    room: raw.room,
    position: { x: position.x, y: position.y },
    name: typeof raw.name === 'string' ? raw.name : '',
    icon: raw.icon,
  };
  if (typeof raw.status === 'string') poi.status = raw.status;
  if (typeof raw.description === 'string') poi.description = raw.description;
  if (typeof raw.shaft === 'string') poi.shaft = raw.shaft;
  return poi;
}

/** The one extractor both public functions share: a deck-map object to the overlay input. */
function readDeck(deck: unknown): EncounterOverlayInput | null {
  if (!isObj(deck)) return null;
  const deckId = typeof deck.id === 'string' ? deck.id : typeof deck.deck_id === 'string' ? deck.deck_id : '';
  return {
    deckId,
    rooms: listOf(deck.rooms).map(readRoom).filter((r): r is GridRoom => r !== null),
    details: listOf(deck.details).filter(isObj).map((d) => copyOf(d) as DetailEntry),
    vents: listOf(deck.vents).map(readVent).filter((v): v is VentPath => v !== null),
    poi: listOf(deck.poi).map(readPoi).filter((p): p is PoiData => p !== null),
  };
}

/**
 * Player adapter: `location_data` (the encounter payload) to the active deck's overlay input, read from
 * `map.current_deck`. Null when the payload holds no current deck object. Nothing is fetched.
 */
export function playerOverlayInput(locationData: unknown): EncounterOverlayInput | null {
  if (!isObj(locationData) || !isObj(locationData.map)) return null;
  return readDeck(locationData.map.current_deck);
}

/** GM adapter: the deck-map object the GM surface holds (`bundle.mapData`) to the same overlay input. */
export function gmOverlayInput(deckMap: unknown): EncounterOverlayInput | null {
  return readDeck(deckMap);
}

/**
 * A content fingerprint of the overlay input, so a memoised view re-renders only when content changes
 * (the same idea as the scene model's geometry key). Equal for structurally equal inputs.
 */
export function overlayContentKey(overlay: EncounterOverlayInput | null): string {
  if (!overlay) return 'none';
  return geometryKey({
    deckId: overlay.deckId,
    rooms: overlay.rooms.map((r) => r.id),
    details: overlay.details,
    vents: overlay.vents,
    poi: overlay.poi,
  });
}
