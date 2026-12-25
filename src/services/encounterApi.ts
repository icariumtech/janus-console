import { api } from './api';
import type { PoseReport } from '@/components/domain/ship3d/camera/poseStore';
import {
  MapDataResponse,
  RoomVisibilityState,
  DoorStatusState,
  DoorStatus,
  RoomData,
  EncounterManifest,
  TokenState,
  TokenType,
  TokenStatus,
  TokenImage,
  HullDef,
  GhostPoi,
  ShaftSize,
  AuthoredDoor,
} from '@/types/encounterMap';

interface SwitchLevelResponse {
  success: boolean;
  level: number;
  deck_id: string;
}

// Deck data with rooms for the all-decks endpoint
interface DeckWithRooms {
  id: string;
  name: string;
  level: number;
  rooms: RoomData[];
  /** Per-deck fields a ghost layer needs (Phase 35 D-07); the server always sends them. */
  rotation?: number;
  unit_size?: number;
  hull?: HullDef;
  /** Shaft stops of this deck (Phase 36 D-16): the GM listing, every drawable stop with its `room`,
   *  collision-filtered by the server. Always sent; `[]` for a stopless deck. */
  poi?: GhostPoi[];
  /** Authored doors of this deck (Phase 38 plan 04, D-11, D-17): the GM listing, so the 3D surface can draw
   *  doors and run the door check over every deck. Raw authored form; the browser validates each entry. */
  doors?: AuthoredDoor[];
}

/**
 * The server's `model_settings` block (Phase 38 plan 04, D-10, D-11): the ship centre every viewer shares,
 * the raw `deck_spacing` and the room accents. Untrusted: the browser validates `deck_spacing` itself
 * (`resolveDeckSpacing`) and reads each field defensively. The GM listing carries every room's accent; the
 * player payload carries only the accents of rooms that viewer can see.
 */
interface ModelSettingsPayload {
  grid_center?: [number, number] | null;
  deck_spacing?: unknown;
  accents?: Record<string, string>;
}

interface AllDecksResponse {
  is_multi_deck: boolean;
  manifest?: EncounterManifest;
  decks: DeckWithRooms[];
  room_visibility: RoomVisibilityState;
  current_deck_id?: string;
  /** Footprints of the drawable shafts with a non-default size (Phase 36 D-23): `{<shaft id>: {w, h}}`.
   *  The GM listing, fog-free; the server always sends it (`{}` when none). Untrusted, so the stack
   *  builder sanitises it. */
  shaft_sizes?: Record<string, ShaftSize>;
  /** Phase 38 plan 04, D-10, D-11: ship centre, deck spacing and the unfiltered accents (GM only). */
  model_settings?: ModelSettingsPayload;
}

interface ToggleRoomResponse {
  success: boolean;
  room_id: string;
  visible: boolean;
  room_visibility: RoomVisibilityState;
}

interface RoomVisibilityResponse {
  room_visibility: RoomVisibilityState;
}

interface SetDoorStatusResponse {
  success: boolean;
  connection_id: string;
  door_status: DoorStatus;
  all_door_status: DoorStatusState;
}

interface TokenResponse {
  success: boolean;
  token_id?: string;
  tokens: TokenState;
}

interface TokenImagesResponse {
  images: TokenImage[];
}

/**
 * Get map data for a location (includes visibility state for players)
 */
async function getMapData(locationSlug: string): Promise<MapDataResponse> {
  const response = await api.get<MapDataResponse>(`/encounter-map/${locationSlug}/`);
  return response.data;
}

/**
 * Get all decks' data for a location (GM only - for room visibility panel)
 */
async function getAllDecks(locationSlug: string): Promise<AllDecksResponse> {
  const response = await api.get<AllDecksResponse>(`/encounter-map/${locationSlug}/all-decks/`);
  return response.data;
}

/**
 * Switch to a different deck level (GM only)
 */
async function switchLevel(level: number, deckId: string): Promise<SwitchLevelResponse> {
  const response = await api.post<SwitchLevelResponse>('/gm/encounter/switch-level/', {
    level,
    deck_id: deckId
  });
  return response.data;
}

/**
 * Toggle room visibility (GM only)
 * If visible is not provided, toggles the current state
 */
async function toggleRoom(roomId: string, visible?: boolean): Promise<ToggleRoomResponse> {
  const response = await api.post<ToggleRoomResponse>('/gm/encounter/toggle-room/', {
    room_id: roomId,
    visible
  });
  return response.data;
}

/**
 * Get current room visibility state (GM only)
 */
async function getRoomVisibility(): Promise<RoomVisibilityState> {
  const response = await api.get<RoomVisibilityResponse>('/gm/encounter/room-visibility/');
  return response.data.room_visibility;
}

/**
 * Set all room visibility at once (GM only)
 */
async function setRoomVisibility(roomVisibility: RoomVisibilityState): Promise<RoomVisibilityState> {
  const response = await api.post<RoomVisibilityResponse>('/gm/encounter/room-visibility/', {
    room_visibility: roomVisibility
  });
  return response.data.room_visibility;
}

/**
 * Show all rooms (set all visible)
 */
async function showAllRooms(roomIds: string[]): Promise<RoomVisibilityState> {
  const visibility: RoomVisibilityState = {};
  roomIds.forEach(id => { visibility[id] = true; });
  return setRoomVisibility(visibility);
}

/**
 * Hide all rooms (set all hidden)
 */
async function hideAllRooms(roomIds: string[]): Promise<RoomVisibilityState> {
  const visibility: RoomVisibilityState = {};
  roomIds.forEach(id => { visibility[id] = false; });
  return setRoomVisibility(visibility);
}

/**
 * Set door status for a connection (GM only)
 */
async function setDoorStatus(connectionId: string, doorStatus: DoorStatus): Promise<SetDoorStatusResponse> {
  const response = await api.post<SetDoorStatusResponse>('/gm/encounter/set-door-status/', {
    connection_id: connectionId,
    door_status: doorStatus
  });
  return response.data;
}

/**
 * Place a new token on the encounter map (GM only)
 */
async function placeToken(
  type: TokenType,
  name: string,
  x: number,
  y: number,
  imageUrl?: string,
  roomId?: string
): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>('/gm/encounter/place-token/', {
    type,
    name,
    x,
    y,
    image_url: imageUrl || '',
    room_id: roomId || '',
  });
  return response.data;
}

/**
 * Move an existing token to a new position (GM only)
 */
/**
 * The player terminal reports its camera pose (null clears it). Public like the player token move; the GM Player
 * View card mirrors it. Fire and forget: a failed report only means the card shows the shared pose.
 */
async function reportPlayerPose(report: PoseReport | null): Promise<void> {
  await api.post('/encounter/player-pose/', {
    pose: report
      ? {
          slug: report.wire.slug,
          deck_id: report.wire.deckId,
          projection: report.wire.projection,
          rotation_offset: report.wire.rotationOffset,
          position: report.pose.position,
          target: report.pose.target,
          zoom: report.pose.zoom,
          view_height: report.viewHeight,
        }
      : null,
  });
}

async function moveToken(tokenId: string, x: number, y: number, roomId?: string): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>('/gm/encounter/move-token/', {
    token_id: tokenId,
    x,
    y,
    room_id: roomId || '',
  });
  return response.data;
}

/**
 * Remove a token from the encounter map (GM only)
 */
async function removeToken(tokenId: string): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>('/gm/encounter/remove-token/', {
    token_id: tokenId,
  });
  return response.data;
}

/**
 * Update token status flags (GM only)
 */
async function updateTokenStatus(tokenId: string, status: TokenStatus[]): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>('/gm/encounter/update-token-status/', {
    token_id: tokenId,
    status,
  });
  return response.data;
}

/**
 * Clear all tokens from the encounter map (GM only)
 */
async function clearAllTokens(): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>('/gm/encounter/clear-tokens/', {});
  return response.data;
}

/**
 * Get list of available token images from campaign data (GM only)
 */
async function getTokenImages(): Promise<TokenImage[]> {
  const response = await api.get<TokenImagesResponse>('/gm/encounter/token-images/');
  return response.data.images;
}

/**
 * Show or hide all vents for players (GM only)
 */
async function setVentsVisible(visible: boolean): Promise<{ success: boolean; vents_visible: boolean }> {
  const response = await api.post<{ success: boolean; vents_visible: boolean }>(
    '/gm/encounter/set-vents-visible/',
    { visible }
  );
  return response.data;
}

/**
 * Rotate the shared encounter view one 90-degree step (GM only).
 * The server applies the relative delta to its own state; the map follows the SSE echo.
 */
async function rotateView(delta: 90 | -90): Promise<{ success: boolean; rotation_offset: number }> {
  const response = await api.post<{ success: boolean; rotation_offset: number }>(
    '/gm/encounter/rotate-view/',
    { delta }
  );
  return response.data;
}

/**
 * Set the shared encounter projection (GM only).
 * The server stores and broadcasts it; the map follows the SSE echo.
 */
async function setProjection(projection: 'top-down' | 'iso'): Promise<{ success: boolean; projection: string }> {
  const response = await api.post<{ success: boolean; projection: string }>(
    '/gm/encounter/set-projection/',
    { projection }
  );
  return response.data;
}

/**
 * Toggle an NPC portrait display on the terminal (GM only).
 * If npcId is active, dismisses it. If not active, shows it.
 */
async function togglePortrait(npcId: string): Promise<{ success: boolean; active_portraits: string[] }> {
  const response = await api.post<{ success: boolean; active_portraits: string[] }>(
    '/gm/encounter/toggle-portrait/',
    { npc_id: npcId }
  );
  return response.data;
}

export const encounterApi = {
  getMapData,
  getAllDecks,
  switchLevel,
  toggleRoom,
  showAllRooms,
  hideAllRooms,
  setDoorStatus,
  setVentsVisible,
  rotateView,
  setProjection,
  placeToken,
  moveToken,
  reportPlayerPose,
  removeToken,
  updateTokenStatus,
  clearAllTokens,
  getTokenImages,
  togglePortrait,
};

export type { DeckWithRooms, AllDecksResponse, ModelSettingsPayload };

// getRoomVisibility is retained (not exported) per D-03 — the endpoint exists
// but is no longer part of the public encounterApi surface. Void reference
// prevents TS6133 "declared but never read" until a future plan decides to
// expose or remove it.
void getRoomVisibility;
