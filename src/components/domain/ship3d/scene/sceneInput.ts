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

/**
 * Player adapter: `location_data` (the encounter payload) to a `SceneInput`. Tolerates absent keys: a missing
 * `model_settings` gives a null centre, which the model turns into zero nodes.
 */
export function playerSceneInput(locationData: unknown): SceneInput {
  const location = isObj(locationData) ? locationData : {};
  const map = isObj(location.map) ? location.map : {};
  const deck = isObj(map.current_deck) ? map.current_deck : {};
  const settings = isObj(location.model_settings) ? location.model_settings : {};
  const manifest = isObj(map.manifest) ? map.manifest : {};

  const deckLevel = finiteNumber(deck.level) ? deck.level : 0;
  const manifestLevels = Array.isArray(manifest.decks)
    ? manifest.decks.filter(isObj).map((d) => d.level).filter(finiteNumber)
    : [];

  return {
    decks: [
      {
        id: typeof deck.id === 'string' ? deck.id : '',
        level: deckLevel,
        rotation: deck.rotation,
        rooms: Array.isArray(deck.rooms) ? (deck.rooms as GridRoom[]) : [],
        doors: Array.isArray(deck.doors) ? (deck.doors as AuthoredDoor[]) : [],
      },
    ],
    levels: manifestLevels.length > 0 ? manifestLevels : [deckLevel],
    sharedHull: isObj(manifest.hull) ? (manifest.hull as HullDef) : null,
    hullDecks: [],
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

export function gmSceneInput(_listing: GmListing): SceneInput {
  return {
    decks: [],
    levels: [],
    sharedHull: null,
    hullDecks: [],
    settings: { gridCenter: null, deckSpacing: undefined, accents: {} },
    faultFlags: { rotation: false, door: false },
    roomVisibility: {},
  };
}
