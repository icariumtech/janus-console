import { AuthoredDoor, HullDef, PoiData, RoomVisibilityState, DoorStatusState, TokenState, VentPath } from './encounterMap';

export interface Terminal {
  slug: string;
  name: string;
  owner?: string;
  description?: string;
}

export interface Location {
  slug: string;
  name: string;
  type: string;  // system, planet, station, deck, room, etc.
  status?: string;
  description?: string;
  children: Location[];
  terminals: Terminal[];
  has_map?: boolean;
}

export interface ShipDeckData {
  is_multi_deck: boolean;
  manifest: {
    name: string;
    facility_type: string;
    total_decks: number;
    decks: Array<{ id: string; name: string; file: string; level: number; default?: boolean }>;
    /** Shared ship hull outline; the server sends it as authored, so it is raw until a normalizer validates it. */
    hull?: HullDef | null;
  };
  current_deck: {
    deck_id: string;
    name: string;
    unit_size: number;
    /** Fields the 3D scene adapter (`playerSceneInput`) reads; the server omits some of them on some decks. */
    id?: string;
    level?: number;
    rotation?: number;
    rotation_structure_fault?: boolean;
    door_structure_fault?: boolean;
    doors?: AuthoredDoor[];
    hull?: HullDef | null;
    poi?: PoiData[];
    vents?: VentPath[];
    rooms: Array<{
      id: string;
      name: string;
      polygon?: number[][];
      rects?: Array<{ x: number; y: number; w: number; h: number; chamfer?: number }>;
      doors?: Array<{ x?: number; y?: number; angle?: number; wall?: string; position?: number; type?: string; status?: string }>;
    }>;
  } | null;
  current_deck_id: string;
  slug: string;
  /**
   * Campaign ship centre and accents for the 3D map (Phase 41 D-08). Added per request by the server, so it is
   * absent on an older server and never present on a deck of `ship_deck_all_decks`.
   */
  model_settings?: {
    grid_center: [number, number] | null;
    deck_spacing?: number | string;
    accents: Record<string, string>;
  };
}

export interface NpcPortraitData {
  id: string;
  name: string;
  portrait: string;  // URL path like "/data/campaign/images/portraits/lucia_vance.png" or ""
  met: boolean;      // true = players have met this NPC; shown in their Personnel section
}

/** The terminal's camera pose as it travels on the wire (`view_height` is the terminal canvas height in CSS px). */
export interface PlayerCameraPose {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
  view_height: number;
}

export interface ActiveView {
  location_slug: string;
  view_type: string;
  view_slug: string;
  bridge_tab?: string;
  bridge_map_mode?: 'galaxy' | 'system' | 'orbit';
  bridge_label?: string;
  overlay_location_slug: string;
  overlay_terminal_slug: string;
  overlay_doc_slug: string;
  janus_mode: 'DISPLAY' | 'QUERY';
  janus_dialog_open: boolean;
  janus_active_channel?: string;
  // Location info (when in ENCOUNTER view)
  location_type?: string;
  location_name?: string;
  // Encounter map fields
  encounter_level: number;
  encounter_deck_id: string;
  encounter_room_visibility: RoomVisibilityState;
  encounter_door_status: DoorStatusState;
  encounter_tokens: TokenState;
  encounter_vents_visible: boolean;
  encounter_projection?: string;
  encounter_rotation_offset?: number;
  /** The player terminal's reported camera pose; null when none, or when it no longer matches the live view. */
  encounter_player_pose?: PlayerCameraPose | null;
  /** Retired GM toggle. The server still sends it; the client ignores it until Phase 47 removes it. */
  encounter_hologram?: boolean;
  /** Dev switch (JANUS_DEV_3D on the server): when on, maps with decks or a model.glb are drawn in 3D. */
  dev_3d?: boolean;
  /** Active location (ENCOUNTER view); only the fields the GM console reads. */
  location_data?: { name?: string; model_url?: string };
  encounter_active_portraits: string[];          // ordered list of NPC IDs
  encounter_npc_data: { [id: string]: NpcPortraitData };  // NPC lookup map
  // Ship deck map data (populated when view_type == 'BRIDGE')
  ship_deck_data?: ShipDeckData;
  ship_deck_total_decks?: number;
  ship_deck_all_decks?: Record<string, ShipDeckData['current_deck']>;
  updated_at: string;
}

export interface BroadcastMessage {
  sender: string;
  content: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
}
