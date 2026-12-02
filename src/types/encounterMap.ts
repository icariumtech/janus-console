/**
 * Encounter Map Data Types
 * Matches the YAML schema for encounter_map.yaml
 */

// Token types for encounter map tokens
export type TokenType = 'player' | 'npc' | 'creature' | 'object';
export type TokenStatus = 'wounded' | 'dead' | 'panicked' | 'stunned' | 'hidden';

export interface TokenData {
  type: TokenType;
  x: number;
  y: number;
  name: string;
  status: TokenStatus[];
  image_url: string;
  room_id: string;
}

export interface TokenState {
  [tokenId: string]: TokenData;
}

// Token image available for selection in GM gallery
export interface TokenImage {
  id: string;
  name: string;
  type: TokenType;
  url: string;
  source: 'crew' | 'npc' | 'images';
}

// Grid configuration
export interface GridConfig {
  width: number;
  height: number;
  unit_size?: number;
  show_grid?: boolean;
}

// Room status types
export type RoomStatus = 'OPERATIONAL' | 'WARNING' | 'HAZARD' | 'OFFLINE';

// Room definition
export interface RoomData {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  description?: string;
  status?: RoomStatus;
}

// Corridor definition
export interface CorridorData {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

// Door/Connection types and status
export type DoorType = 'standard' | 'airlock' | 'blast_door' | 'emergency' | 'open';
/** The ONE TypeScript list of door statuses (D-07); core/door_contract.py holds the Python one. */
export const DOOR_STATUSES = ['OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'] as const;
export type DoorStatus = (typeof DOOR_STATUSES)[number];

export interface DoorPosition {
  x: number;
  y: number;
  orientation: 'vertical' | 'horizontal';
}

export interface DoorData {
  id: string;
  type: DoorType;
  room_a: string;
  room_b: string | null;
  position?: DoorPosition;
  status?: DoorStatus;
}

// Connection between rooms (node-graph style)
export interface ConnectionData {
  id: string;
  from: string;
  to: string;
  door_type?: DoorType;
  door_status?: DoorStatus;
}

// Terminal definition
export interface TerminalPosition {
  x: number;
  y: number;
}

export interface TerminalData {
  id: string;
  room: string;
  position: TerminalPosition;
  terminal_slug: string;
  name: string;
}

// Point of Interest types
export type PoiType = 'objective' | 'item' | 'hazard' | 'npc' | 'player';

export interface PoiPosition {
  x: number;
  y: number;
}

export interface PoiData {
  id: string;
  type: PoiType;
  room: string;
  position: PoiPosition;
  name: string;
  icon: string;
  status?: string;
  description?: string;
  /** Optional shaft id (Phase 36): ladder and elevator POIs on different decks of one
   *  location that share the id are drawn as one column in the iso stacked view. */
  shaft?: string;
}

// Map metadata
export interface MapMetadata {
  author?: string;
  created?: string;
  version?: number;
  tags?: string[];
}

// Inter-deck connection (ladder, lift, etc.)
export interface InterDeckConnection {
  id: string;
  from_room: string;
  to_deck: string;
  to_room: string;
  type: 'ladder' | 'lift' | 'hatch' | 'stairs';
  status?: 'OPEN' | 'CLOSED' | 'LOCKED' | 'DAMAGED';
}

// Deck info for manifest
export interface DeckInfo {
  id: string;
  name: string;
  file: string;
  level: number;
  default?: boolean;
  description?: string;
}

// Multi-deck manifest
export interface EncounterManifest {
  name: string;
  facility_type?: string;
  total_decks: number;
  decks: DeckInfo[];
  hull?: HullDef;  // optional ship hull polygon — same outline shown on every deck
}

// Room visibility state (GM-controlled)
export interface RoomVisibilityState {
  [roomId: string]: boolean;
}


// Door status state (GM-controlled runtime overrides)
export interface DoorStatusState {
  [connectionId: string]: DoorStatus;
}

// Complete encounter map data structure
export interface EncounterMapData {
  name: string;
  location_name?: string;
  description?: string;
  deck_id?: string;  // Deck identifier for multi-deck maps
  grid: GridConfig;
  rooms: RoomData[];
  corridors?: CorridorData[];
  doors?: DoorData[];
  connections?: ConnectionData[];  // Node-graph style room connections
  inter_deck_connections?: InterDeckConnection[];  // Connections to other decks
  terminals?: TerminalData[];
  poi?: PoiData[];
  metadata?: MapMetadata;
  // Legacy support
  image_path?: string;
  slug?: string;
}

// Multi-deck map data (returned by API when manifest exists)
export interface MultiDeckMapData {
  is_multi_deck: true;
  manifest: EncounterManifest;
  current_deck: EncounterMapData;
  current_deck_id: string;
  room_visibility?: RoomVisibilityState;
  /** Neighbouring decks (up to 2 below and 2 above, level order) for the stacked
   *  iso view. Server-built, fog-filtered and allowlisted (Phase 35, D-08).
   *  Absent for single-deck locations and for ship_deck_* maps (D-21). */
  adjacent_decks?: GhostDeck[];
  /** Room ids shared across decks (D-22), ids only, sorted. Scoped by the server
   *  to ids authored on the decks this payload sends; hidden ids are omitted.
   *  Used to filter the transient exiting ghost. */
  colliding_room_ids?: string[];
  /** Hull outline, unit_size and rotation of EVERY deck of the location, sent
   *  beside `adjacent_decks` so the stack step is the same for every active
   *  deck (G-35-1). Never carries rooms. */
  deck_hulls?: DeckHullEntry[];
  /** Shafts that keep running past the stack window (Phase 36, D-07). Server-built from
   *  revealed stops only, so it never names a shaft a player has not been shown; sorted by
   *  shaft id. Absent when no shaft runs past the window. */
  shaft_continuations?: ShaftContinuation[];
  /** The ACTIVE deck's hidden-end shaft stops (Phase 36, D-13 amendment): stops of a shaft that is
   *  revealed elsewhere, in rooms the player has not seen. Server-built (`hidden_active_shaft_stops`),
   *  sorted by shaft id, geometry only (`shaft`, `icon`, `position`, never a room or label). Present
   *  only when non-empty. Feeds the shaft model; it is never a POI. */
  hidden_shaft_stops?: GhostPoi[];
  /** Footprints of the drawn shafts in grid cells (Phase 36, D-23), `{<shaft id>: {w, h}}`; only
   *  usable, non-1x1 sizes. Absent when no shaft has one. */
  shaft_sizes?: Record<string, ShaftSize>;
}

/** The way a shaft keeps running past the stack window: toward higher levels or lower ones. */
export type ShaftDirection = 'up' | 'down';

/** One shaft that has a revealed stop beyond the window on the given side (Phase 36, D-07). */
export interface ShaftContinuation {
  shaft: string;
  direction: ShaftDirection;
}

/**
 * The footprint of a shaft in grid cells (Phase 36, D-23): `w` runs along grid x and `h` along
 * grid y of the deck that holds the stop, so deck rotation applies as it does to rooms. A shaft
 * with no usable size is 1 by 1.
 */
export interface ShaftSize {
  w: number;
  h: number;
}

/**
 * One deck of the location, hull outline only (G-35-1). Never carries rooms,
 * doors, POIs, names or descriptions. `hull` is present only when authored.
 */
export interface DeckHullEntry {
  id: string;
  level: number;
  unit_size?: number;
  rotation?: number;
  hull?: HullDef;
}

/**
 * A room on a ghost deck. Geometry only: ghost rooms never carry doors, POIs
 * or labels. `name` exists only for the GM path and is never rendered.
 */
export interface GhostRoom {
  id: string;
  name?: string;
  rects?: GridRect[];
  circle?: { cx: number; cy: number; r: number };
  polygon?: [number, number][];
  holes?: [number, number][][];
}

/**
 * One shaft stop on a neighbouring deck (Phase 36, D-13): a ladder or elevator POI
 * reduced to the three keys a player may receive. A neighbour carries only this, never
 * a label, description or status. `room` exists on the GM listing only and never on the
 * player wire.
 */
export interface GhostPoi {
  shaft: string;
  icon: string;
  position: PoiPosition;
  room?: string;
}

/** A neighbouring deck drawn as an inert, faded layer under the iso projection. */
export interface GhostDeck {
  id: string;
  name?: string;
  level: number;
  rotation?: number;
  unit_size?: number;
  hull?: HullDef;
  rooms: GhostRoom[];
  /** Shaft stops of this deck (Phase 36); absent when it has none. */
  poi?: GhostPoi[];
}

/**
 * Input for the stacked-deck model: the active deck plus candidate neighbours.
 * `collidingRoomIds` is the set of room ids shared across decks (D-22): on the
 * player path the server supplies only ids authored on the decks it sends
 * (window-scoped, D-08 / D-17), on the GM path the bundle supplies the
 * location-wide set. It filters the transient exiting ghost (35-09); optional,
 * so fixtures that omit it stay valid.
 */
export interface DeckStackInput {
  activeDeckId: string;
  activeLevel: number;
  decks: GhostDeck[];
  collidingRoomIds?: ReadonlySet<string>;
  /** The full-location hull list the step is measured from (G-35-1). When
   *  absent the renderer measures the decks it holds. */
  deckHulls?: DeckHullEntry[];
  /** Shafts that run past the window (Phase 36, D-07): the same list as
   *  `MultiDeckMapData.shaft_continuations`, malformed entries already dropped. Read by the
   *  shaft model to clip a column at the window edge; the GM path supplies it from the bundle. */
  shaftContinuations?: ShaftContinuation[];
  /** The active deck's hidden shaft ends (Phase 36, D-13 amendment): `MultiDeckMapData.hidden_shaft_stops`
   *  rebuilt to `shaft`, `icon` and `position` only. Appended to the active layer's shaft stops;
   *  never a POI. */
  hiddenActiveStops?: GhostPoi[];
  /** Shaft footprints (Phase 36, D-23), `{<shaft id>: {w, h}}`, every entry already normalised and
   *  the map prototype-free. Handed to `buildShaftModel`. */
  shaftSizes?: Record<string, ShaftSize>;
}

// Single-deck map data (legacy format or single deck)
export interface SingleDeckMapData extends EncounterMapData {
  is_multi_deck?: false;
  room_visibility?: RoomVisibilityState;
}

// Union type for map data from API
export type MapDataResponse = MultiDeckMapData | SingleDeckMapData;

// Type guard to check if map data is an encounter map (has rooms)
export function isEncounterMap(mapData: any): mapData is EncounterMapData {
  return mapData && Array.isArray(mapData.rooms) && mapData.grid;
}

// Type guard to check if map data is multi-deck
export function isMultiDeckMap(mapData: any): mapData is MultiDeckMapData {
  return mapData && mapData.is_multi_deck === true && mapData.manifest;
}

// Tooltip content for hover display
export interface TooltipContent {
  title: string;
  description?: string;
  status?: string;
  type?: string;
}

// Tooltip state
export interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  content: TooltipContent;
}

// ============================================================
// Grid-based encounter map types (Phase 7)
// ============================================================

/** A single axis-aligned rectangle in grid cell units */
export interface GridRect {
  x: number;  // grid cell X (left edge, 0-based)
  y: number;  // grid cell Y (top edge, 0-based)
  w: number;  // width in cells
  h: number;  // height in cells
  chamfer?: number;  // diagonal corner cut in grid-cell units (0 = square corners, 1 = 1-cell cut)
}

/** Cardinal wall sides for door attachment (legacy — retained for any
 *  remaining authored references; canonical doors use grid-space (x, y, angle)). */
export type WallSide = 'north' | 'south' | 'east' | 'west';

/** A room composed of one or more grid rectangles, a circle, or a freeform polygon.
 *  Doors are NOT nested under the room — they live at the map root as a
 *  top-level `doors:` array of `AuthoredDoor` (see GridEncounterMapData). */
export interface GridRoom {
  id: string;
  name: string;         // empty string = corridor/hallway (no label rendered)
  rects?: GridRect[];   // list of axis-aligned rectangles (absent or empty for circle/polygon rooms)
  circle?: { cx: number; cy: number; r: number };  // circular room (grid coords)
  polygon?: [number, number][];                      // freeform polygon vertices (grid coords)
  holes?: [number, number][][];                      // polygons punched out of the room floor
  description?: string;
  type?: string;        // optional tag: corridor | bridge | cargo | medical | etc.
  label_offset?: [number, number];  // [dx, dy] in grid-cell units — nudges label from computed center
}

/**
 * Ship hull outline — optional outer frame polygon(s) for a deck or the
 * shared location/manifest silhouette.
 *
 * `polygon` (singular) and `polygons` (plural) are both accepted authored
 * forms and may both appear on the same hull — they combine into one
 * internal polygon list (a deliberate add-alongside transition; `polygon`
 * remains valid forever, no migration of existing authored data). `holes`
 * are subtracted from the hull fill (SVG fill-rule evenodd) and are NOT
 * paired to a specific outer polygon — a hole is "inside whichever polygon
 * contains it". See `hullNormalizer.normalizeHull` for the single
 * validation gate that resolves all three into a `NormalizedHull`.
 */
export interface HullDef {
  polygon?: [number, number][];        // single outer polygon, grid cell coords
  polygons?: [number, number][][];     // multiple disjoint outer polygons (pods, nacelles, detached modules)
  holes?: [number, number][][];        // polygons punched out of the hull fill; unpaired to any outer polygon
}

/**
 * Canonical post-normalization hull shape — always a flat outer-polygon
 * list plus a holes list, with `polygon`/`polygons` already combined and
 * every entry validated. Structurally assignable to `HullDef` (both fields
 * there are optional), so a `NormalizedHull` can be passed anywhere a
 * `HullDef` is expected — e.g. `mapView.bbox(rooms, hull?, padding)` — with
 * no signature churn.
 */
export interface NormalizedHull {
  polygons: [number, number][][];
  holes: [number, number][][];
}

/** A ventilation path — a multi-segment polyline through the ship */
export interface VentPath {
  id: string;
  points: [number, number][];
  label?: string;
}

/**
 * A decorative detail primitive — consoles, beds, furniture, machinery
 * blocks, hull greebles — drawn in one fixed blueprint-grade renderer style
 * (D-10). An entry carries exactly ONE of `points` (polyline) or `circle`;
 * all coordinates are in grid-cell units, matching `VentPath.points`.
 *
 * `room` is the gating condition (D-08): present makes the entry INTERIOR
 * — reveal-gated, rendered only inside that room's SVG group so it inherits
 * the room's CRT flicker cascade and GM dimming for free (D-12/D-13);
 * absent makes the entry EXTERIOR — always visible regardless of any
 * room's reveal state (DET-03). A `room` value matching no room on the
 * deck is a fail-safe (D-14): dropped for players, shown to the GM with a
 * console warning — see `details/detailNormalizer.ts`.
 *
 * `id` is optional (D-09) — hand-authors name only what matters for future
 * editor/MCP targeting; Phase 32's `svg_to_map.py` emits an id only when
 * the Inkscape object carries a label, and flattens Inkscape curves into
 * polyline segments.
 *
 * There are NO styling fields — appearance (stroke color/width) is fixed
 * in the renderer (D-10); `filled` is the only appearance flag the format
 * accepts, and only affects closed shapes (a `closed` polyline or a circle).
 */
export interface DetailEntry {
  id?: string;
  room?: string;                        // presence = interior/reveal-gated; absence = exterior/always-visible
  points?: [number, number][];          // polyline variant — exactly one of points/circle
  closed?: boolean;                     // close the polyline into a shape
  circle?: { cx: number; cy: number; r: number };  // circle variant
  filled?: boolean;                     // faint fill for closed shapes only (D-11)
}

/** Complete grid-based encounter map (new format) */
export interface GridEncounterMapData {
  name: string;
  deck_id?: string;
  location_name?: string;
  description?: string;
  unit_size?: number;   // pixels per cell — default 40 if omitted
  rotation?: number;    // fixed display rotation in degrees (0, 90, 180, 270)
  hull?: HullDef;       // optional ship/structure outer frame polygon
  rooms: GridRoom[];
  /**
   * Top-level canonical doors (Phase 21 schema). YAML carries the authored
   * AuthoredDoor shapes (B-rel or B-pos); the frontend's `doorNormalizer`
   * validates each entry into a canonical `Door`. Plan 21-04 made this the
   * single source of truth — doors are no longer nested under GridRoom.
   */
  doors?: AuthoredDoor[];
  /** Ventilation paths — hidden from players until revealed by the GM */
  vents?: VentPath[];
  /**
   * Decorative detail linework — lives at the DECK level (mirrors `vents`),
   * NOT nested under `GridRoom` (D-06). Each entry references a room by id
   * (or omits `room` for exterior/hull details) rather than being authored
   * inside that room's own list. See `DetailEntry` for the gating contract.
   */
  details?: DetailEntry[];
  terminals?: TerminalData[];
  poi?: PoiData[];
  metadata?: MapMetadata;
}

/**
 * Type guard: identifies grid-based maps by presence of rects/circle/polygon on first room.
 * Used by EncounterMapDisplay to route to the new renderer.
 */
export function isGridEncounterMap(mapData: unknown): mapData is GridEncounterMapData {
  if (!mapData || typeof mapData !== 'object') return false;
  const m = mapData as Record<string, unknown>;
  if (!Array.isArray(m.rooms) || m.rooms.length === 0) return false;
  const firstRoom = m.rooms[0] as Record<string, unknown>;
  return (
    Array.isArray(firstRoom.rects) ||
    (typeof firstRoom.circle === 'object' && firstRoom.circle !== null) ||
    Array.isArray(firstRoom.polygon)
  );
}

// ============================================================
// Phase 21: canonical Door model (top-level)
// ------------------------------------------------------------
// Maps carry a top-level `doors: AuthoredDoor[]` array. The frontend's
// `doorNormalizer` validates each authored entry (B-rel or B-pos) into
// the canonical `Door` shape used by the renderer. Doors are NOT nested
// under rooms — the legacy `GridRoom.doors[]` and `DoorDef` were removed
// in plan 21-04 once all maps had migrated to the top-level schema.
// ============================================================

/**
 * Canonical Door — top-level, used by roomGeometry, mapView, renderer.
 *
 * Invariant (enforced at normalize time): `(x, y)` lies on the shared
 * edge of `(roomA, roomB)` within a small epsilon. When `roomB` is
 * `null` the door connects `roomA` to the exterior (e.g. an airlock
 * onto space) and `(x, y)` lies on `roomA`'s exterior boundary.
 */
export interface Door {
  /** Stable identifier — explicit from authored YAML, or derived as
   *  `${roomA}__${roomB|exterior}__${index}` by the normalizer. */
  id: string;
  /** Door center, grid coordinates. */
  x: number;
  y: number;
  /** Door slot orientation in degrees. Any value, supporting diagonal
   *  doors. Convention: 0 = horizontal slot (N/S wall), 90 = vertical
   *  slot (E/W wall). The normalizer derives this from edge geometry
   *  for B-rel inputs and preserves authored values for B-pos inputs. */
  angle: number;
  /** Door width in grid cells. Default 1. Fractional values allowed. */
  width: number;
  /** First (always-present) endpoint room id. */
  roomA: string;
  /** Second endpoint room id, or `null` for exterior doors. */
  roomB: string | null;
  type: DoorType;
  status: DoorStatus;
}

/**
 * Authored relational door — primary YAML form.
 *
 * Humans, AI, and tools like `svg_to_map.py` write this shape. It is a
 * *relational* statement of intent: the door sits on the shared edge of
 * `rooms`, `along` fraction of the way along that edge. Easy for humans
 * to write, easy for LLMs to generate, robust to small geometric edits.
 *
 * Single-element `rooms` list = exterior door (e.g. `[bridge]`).
 */
export interface AuthoredDoorRel {
  id?: string;
  /** Endpoint room ids. `[a, b]` = interior door, `[a]` = exterior door. */
  rooms: [string, string] | [string];
  /** Fraction along the shared edge, 0..1. Door center sits here. */
  along: number;
  /** Door width in grid cells. Default 1. */
  width?: number;
  type: DoorType;
  status: DoorStatus;
}

/**
 * Authored position-override door — escape hatch for fine control.
 *
 * Used when `(x, y, angle)` are known explicitly (e.g. from
 * `svg_to_map.py --detect-doors`, or for unusual door geometry the
 * relational form can't express cleanly). The normalizer still
 * validates that `(x, y)` lies on a shared edge of `rooms`.
 */
export interface AuthoredDoorPos {
  id?: string;
  rooms: [string, string] | [string];
  position: { x: number; y: number; angle: number };
  width?: number;
  type: DoorType;
  status: DoorStatus;
}

/** Tagged union of authored YAML door shapes. */
export type AuthoredDoor = AuthoredDoorRel | AuthoredDoorPos;

/** Type guard: distinguishes B-pos (with explicit position) from B-rel. */
export function isAuthoredDoorPos(d: AuthoredDoor): d is AuthoredDoorPos {
  return 'position' in d;
}

/**
 * Error type thrown by `doorNormalizer` when authored YAML fails to
 * resolve / validate. The offending authored entry is attached so
 * callers can surface useful messages in the UI / logs.
 */
export class DoorNormalizationError extends Error {
  public readonly authored: AuthoredDoor;
  constructor(message: string, authored: AuthoredDoor) {
    super(message);
    this.name = 'DoorNormalizationError';
    this.authored = authored;
  }
}
