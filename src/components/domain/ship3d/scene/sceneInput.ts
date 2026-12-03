/**
 * sceneInput — what the scene model is built from, and the player adapter that reads it off the payload.
 *
 * The player payload carries ONE deck (`current_deck`) plus a manifest, so every fail-closed signal must be
 * readable from that deck alone: the loader stamps `rotation_structure_fault` and `door_structure_fault` on
 * every deck of a faulty deckplan, and this adapter reads them from the deck the viewer holds. That is what
 * keeps a one-deck payload (no `deck_hulls`) from failing open (D-02, D-13, D-17).
 */
import type { AuthoredDoor, GridRoom, HullDef, RoomVisibilityState } from '@/types/encounterMap';
import type { AllDecksResponse } from '@/services/encounterApi';

/** Server-delivered settings. `gridCenter` is the server's whole-location ship centre (D-10). */
export interface SceneSettings {
  gridCenter: [number, number] | null;
  /** Raw payload value; `resolveDeckSpacing` decides what it means. */
  deckSpacing: unknown;
  /** Room id to accent word. Read only to stamp each room's own node; never copied into the model. */
  accents: Record<string, string>;
}

/** Loader-stamped structural-fault flags (flags only, they never name a room or door). */
export interface SceneFaultFlags {
  rotation: boolean;
  door: boolean;
}

export interface SceneDeckInput {
  id: string;
  level: number;
  /** Raw payload value; the model accepts a finite number and treats anything else as 0. */
  rotation: unknown;
  rooms: GridRoom[];
  doors: AuthoredDoor[];
}

/** A deck that gets a hull shell. `rotation` rides along so the fault gate sees every deck of the location. */
export interface SceneHullDeckInput {
  id: string;
  level: number;
  /** Raw payload value, as on `SceneDeckInput`. */
  rotation: unknown;
  /** This deck's own additions to the shared hull; raw authored form, validated where it is used. */
  hull: HullDef | null | undefined;
}

export interface SceneInput {
  /** The decks the viewer holds with rooms: the current deck, then any adjacent decks (ghosts carry no doors). */
  decks: SceneDeckInput[];
  /** Every deck level of the location (manifest), so the lowest floor is the same on every deck. */
  levels: number[];
  /** The shared (manifest) hull. Raw authored form, validated where it is used. */
  sharedHull: HullDef | null;
  /** Every deck that gets a shell (the whole location for a multi-deck payload and for the GM). */
  hullDecks: SceneHullDeckInput[];
  settings: SceneSettings;
  faultFlags: SceneFaultFlags;
  roomVisibility: RoomVisibilityState;
}

/** Who is looking: a player never receives hidden geometry; the GM keeps it, flagged (D-09). */
export interface Viewer {
  kind: 'player' | 'gm';
}

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readGridCenter(settings: Obj): [number, number] | null {
  const raw = settings.grid_center;
  if (Array.isArray(raw) && raw.length === 2 && finiteNumber(raw[0]) && finiteNumber(raw[1])) {
    return [raw[0], raw[1]];
  }
  return null;
}

function readAccents(settings: Obj): Record<string, string> {
  const accents: Record<string, string> = {};
  if (isObj(settings.accents)) {
    for (const [roomId, accent] of Object.entries(settings.accents)) {
      if (typeof accent === 'string') accents[roomId] = accent;
    }
  }
  return accents;
}

/** A ghost room as the model reads it: geometry only, and an empty name (a ghost room name is never rendered). */
function ghostRoom(room: unknown): GridRoom | null {
  if (!isObj(room) || typeof room.id !== 'string') return null;
  const out: GridRoom = { id: room.id, name: '' };
  if (Array.isArray(room.rects)) out.rects = room.rects as GridRoom['rects'];
  if (isObj(room.circle)) out.circle = room.circle as GridRoom['circle'];
  if (Array.isArray(room.polygon)) out.polygon = room.polygon as GridRoom['polygon'];
  if (Array.isArray(room.holes)) out.holes = room.holes as GridRoom['holes'];
  return out;
}

function hullOf(value: unknown): HullDef | undefined {
  return isObj(value) ? (value as HullDef) : undefined;
}

function levelOf(value: unknown): number {
  return finiteNumber(value) ? value : 0;
}

function idOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * Player adapter: `location_data` (the encounter payload) to a `SceneInput`. The viewer holds the current deck
 * (rooms and doors) plus the adjacent decks the payload already carries (rooms only); shells come from
 * `deck_hulls` for every deck of the location, or from `current_deck.hull` on a single-deck map (D-14 (e)).
 * Nothing is fetched. Tolerates absent keys: a missing `model_settings` gives a null centre, which the model
 * turns into zero nodes.
 */
export function playerSceneInput(locationData: unknown): SceneInput {
  const location = isObj(locationData) ? locationData : {};
  const map = isObj(location.map) ? location.map : {};
  const deck = isObj(map.current_deck) ? map.current_deck : {};
  const settings = isObj(location.model_settings) ? location.model_settings : {};
  const manifest = isObj(map.manifest) ? map.manifest : {};

  const deckId = idOf(deck.id);
  const deckLevel = levelOf(deck.level);
  const manifestLevels = Array.isArray(manifest.decks)
    ? manifest.decks.filter(isObj).map((d) => d.level).filter(finiteNumber)
    : [];

  const decks: SceneDeckInput[] = [
    {
      id: deckId,
      level: deckLevel,
      rotation: deck.rotation,
      rooms: Array.isArray(deck.rooms) ? (deck.rooms as GridRoom[]) : [],
      doors: Array.isArray(deck.doors) ? (deck.doors as AuthoredDoor[]) : [],
    },
  ];
  const adjacent = Array.isArray(map.adjacent_decks) ? map.adjacent_decks.filter(isObj) : [];
  for (const ghost of adjacent) {
    if (idOf(ghost.id) === deckId || !finiteNumber(ghost.level)) continue;
    decks.push({
      id: idOf(ghost.id),
      level: ghost.level,
      rotation: ghost.rotation,
      rooms: (Array.isArray(ghost.rooms) ? ghost.rooms : []).map(ghostRoom).filter((r): r is GridRoom => r !== null),
      doors: [],
    });
  }

  const listed = Array.isArray(map.deck_hulls) ? map.deck_hulls.filter(isObj) : [];
  const hullSource: Obj[] = listed.length > 0 ? listed : [deck, ...adjacent.filter((g) => idOf(g.id) !== deckId)];
  const hullDecks: SceneHullDeckInput[] = hullSource.map((entry) => ({
    id: idOf(entry.id) || deckId,
    level: levelOf(entry.level),
    rotation: entry.rotation,
    hull: hullOf(entry.hull),
  }));

  return {
    decks,
    levels: manifestLevels.length > 0 ? manifestLevels : [deckLevel],
    sharedHull: hullOf(manifest.hull) ?? null,
    hullDecks,
    settings: {
      gridCenter: readGridCenter(settings),
      deckSpacing: settings.deck_spacing,
      accents: readAccents(settings),
    },
    faultFlags: {
      rotation: deck.rotation_structure_fault === true,
      door: deck.door_structure_fault === true,
    },
    roomVisibility: isObj(map.room_visibility) ? (map.room_visibility as RoomVisibilityState) : {},
  };
}

/** What the GM surface passes in: the pieces of the all-decks listing the scene needs. */
export type GmListing = Pick<AllDecksResponse, 'manifest' | 'decks' | 'model_settings'> &
  Partial<Pick<AllDecksResponse, 'room_visibility'>>;

/**
 * GM adapter: the all-decks listing to a `SceneInput`. Every deck is held with its rooms and doors and every
 * deck gets a shell. No fault flag comes with the listing, so the fault gate checks the decks themselves
 * (rotation and doors, D-12, D-17). Pure; tolerates absent keys.
 */
export function gmSceneInput(listing: GmListing): SceneInput {
  const source = isObj(listing) ? listing : ({} as Partial<GmListing>);
  const listed = Array.isArray(source.decks) ? (source.decks as unknown[]).filter(isObj) : [];
  const settings: Obj = isObj(source.model_settings) ? (source.model_settings as Obj) : {};
  const manifest: Obj = isObj(source.manifest) ? (source.manifest as unknown as Obj) : {};
  const decks: SceneDeckInput[] = listed.map((deck) => ({
    id: idOf(deck.id),
    level: levelOf(deck.level),
    rotation: deck.rotation,
    rooms: Array.isArray(deck.rooms) ? (deck.rooms as GridRoom[]) : [],
    doors: Array.isArray(deck.doors) ? (deck.doors as AuthoredDoor[]) : [],
  }));
  return {
    decks,
    levels: decks.map((d) => d.level),
    sharedHull: hullOf(manifest.hull) ?? null,
    hullDecks: listed.map((deck) => ({
      id: idOf(deck.id),
      level: levelOf(deck.level),
      rotation: deck.rotation,
      hull: hullOf(deck.hull),
    })),
    settings: {
      gridCenter: readGridCenter(settings),
      deckSpacing: settings.deck_spacing,
      accents: readAccents(settings),
    },
    faultFlags: { rotation: false, door: false },
    roomVisibility: isObj(source.room_visibility) ? (source.room_visibility as RoomVisibilityState) : {},
  };
}
