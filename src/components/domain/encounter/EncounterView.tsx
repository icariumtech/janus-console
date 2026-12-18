/**
 * EncounterView - Clean map display for player terminal
 *
 * Renders the appropriate visualization based on selected location type:
 * - No location: Galaxy view (3D stars, routes, nebulae) with auto-rotate
 * - System: System view (3D solar system with planets)
 * - Planet/Moon: Orbit view (3D planet with moons/stations/surface)
 * - Station/Ship/Deck/Room: 2D encounter map image
 *
 * Supports multi-deck maps with level indicator and GM-controlled visibility.
 * No info panels, no navigation - just clean view with camera controls.
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { GalaxyMap } from '@components/domain/maps/GalaxyMap';
import { SystemMap } from '@components/domain/maps/SystemMap';
import { OrbitMap } from '@components/domain/maps/OrbitMap';
import { EncounterMapDisplay } from './EncounterMapDisplay';
import { Ship3DView } from '../ship3d/Ship3DView';
import { narrowToActiveDeck } from '../ship3d/scene/activeDeck';
import { playerOverlayInput } from '../ship3d/scene/overlayInput';
import { playerShaftInput } from '../ship3d/scene/shaftInput';
import { playerSceneInput } from '../ship3d/scene/sceneInput';
import { buildableOf, deckCountOf, hasCentreOf, show3DEncounter } from '../ship3d/surfaceChoice';
import type { TokenSurface } from '../ship3d/tokens/tokenSurface';
import type { FollowPose, PoseReport } from '../ship3d/camera/poseStore';
import { DEFAULT_VIEW_ORIENTATION, type ViewOrientation } from './geometry/viewOrientation';
import type { StarMapData } from '../../../types/starMap';
import type { RoomVisibilityState, DoorStatusState, TokenState, TokenStatus } from '../../../types/encounterMap';
import './EncounterView.css';

// Location data from API
interface LocationData {
  slug: string;
  name: string;
  type: string;
  status?: string;
  description?: string;
  has_map?: boolean;
  map?: {
    image_path?: string;
    name?: string;
    // Encounter map fields (when present, use SVG renderer)
    grid?: {
      width: number;
      height: number;
      unit_size?: number;
      show_grid?: boolean;
    };
    rooms?: any[];
    corridors?: any[];
    doors?: any[];
    terminals?: any[];
    poi?: any[];
  };
  // For systems/planets, we need parent info
  parent_slug?: string;
  system_slug?: string;
  /** Ship hologram .glb, present when the location has a `model:` field */
  model_url?: string;
  /** Server scene settings (grid_center, deck_spacing, accents); read by the generated ship. */
  model_settings?: Record<string, unknown>;
}

interface EncounterViewProps {
  /** Location slug to display */
  locationSlug: string | null;
  /** Location type (system, planet, moon, station, ship, base, deck, room) */
  locationType: string | null;
  /** Full location data from API */
  locationData: LocationData | null;
  /** Current deck level (1-indexed) */
  encounterLevel?: number;
  /** Total number of decks (for multi-deck maps) */
  totalDecks?: number;
  /** Current deck name */
  deckName?: string;
  /** Room visibility state from GM */
  roomVisibility?: RoomVisibilityState;
  /** Door status state from GM */
  doorStatus?: DoorStatusState;
  /** Vent visibility state from GM */
  ventsVisible?: boolean;
  /** GM-broadcast projection + rotation, rendered read-only (no controls) */
  viewOrientation?: ViewOrientation;
  /**
   * Dev switch (JANUS_DEV_3D, `activeView.dev_3d`): when on, a map with decks or a model.glb is drawn in 3D; when
   * off every map is the 2D map, glb maps included (D-15). The only control for 3D; no UI toggles it.
   */
  dev3d?: boolean;
  /** Active deck id, emphasised in the 3D view */
  currentDeckId?: string;
  /** Token state */
  tokens?: TokenState;
  /** Is this a GM view? */
  isGM?: boolean;
  /**
   * Pose key of the 3D camera. Defaults to the location slug. A second display of the same map on one page (the GM
   * Player View card) passes its own, so it never reads or writes the first one's saved local pose.
   */
  poseKey?: string;
  /** The terminal passes this so the server learns its camera pose (zoom, pan, orbit); the GM card mirrors it. */
  onPoseReport?: (report: PoseReport | null) => void;
  /** The GM Player View card passes the terminal's reported pose to mirror. Absent: no mirroring. */
  followPose?: FollowPose | null;
  /** False drops the room name labels (the GM Player View card is too small for them). Default true. */
  roomLabels?: boolean;
  /** Token callbacks */
  onTokenMove?: (id: string, x: number, y: number, roomId: string) => void;
  onTokenRemove?: (id: string) => void;
  onTokenStatusToggle?: (id: string, status: TokenStatus) => void;
}

const DEV_CAPTION = '3D PREVIEW (DEV)';

// Determine view mode based on location type
type ViewMode = 'galaxy' | 'system' | 'orbit' | 'map';

function getViewMode(locationType: string | null): ViewMode {
  if (!locationType) return 'galaxy';

  switch (locationType.toLowerCase()) {
    case 'system':
      return 'system';
    case 'planet':
    case 'moon':
      return 'orbit';
    case 'station':
    case 'ship':
    case 'base':
    case 'deck':
    case 'room':
    case 'level':
    case 'section':
      return 'map';
    default:
      return 'galaxy';
  }
}

export function EncounterView({
  locationSlug,
  locationType,
  locationData,
  encounterLevel = 1,
  totalDecks = 1,
  deckName,
  roomVisibility,
  doorStatus,
  ventsVisible,
  viewOrientation,
  dev3d = false,
  currentDeckId,
  tokens,
  isGM = false,
  poseKey,
  onPoseReport,
  followPose,
  roomLabels,
  onTokenMove,
  onTokenRemove,
  onTokenStatusToggle,
}: EncounterViewProps) {
  const [starMapData, setStarMapData] = useState<StarMapData | null>(null);

  // Determine view mode
  const viewMode = useMemo(() => getViewMode(locationType), [locationType]);

  // Glitch animation when map changes (deck switch or location switch)
  const mapWrapperRef = useRef<HTMLDivElement>(null);
  const prevLevelRef = useRef(encounterLevel);
  const prevSlugRef = useRef(locationSlug);
  useEffect(() => {
    const levelChanged = prevLevelRef.current !== encounterLevel;
    const slugChanged = prevSlugRef.current !== locationSlug;
    prevLevelRef.current = encounterLevel;
    prevSlugRef.current = locationSlug;
    if (!levelChanged && !slugChanged) return;
    const el = mapWrapperRef.current;
    if (!el || viewMode !== 'map') return;
    el.classList.remove('encounter-deck-glitch');
    void el.offsetWidth;
    el.classList.add('encounter-deck-glitch');
  }, [encounterLevel, locationSlug, viewMode]);

  // Fetch star map data for galaxy view
  useEffect(() => {
    async function fetchStarMapData() {
      try {
        const response = await fetch('/api/star-map/');
        const data = await response.json();
        setStarMapData(data);
      } catch (error) {
        console.error('Failed to fetch star map data:', error);
      }
    }
    fetchStarMapData();
  }, []);

  // Extract system and body slugs from location data
  // For orbit view, we need both system_slug and body_slug
  const systemSlug = useMemo(() => {
    if (viewMode === 'system') {
      return locationSlug;
    }
    if (viewMode === 'orbit' && locationData) {
      // Planet/moon needs parent system slug
      return locationData.system_slug || locationData.parent_slug || null;
    }
    return null;
  }, [viewMode, locationSlug, locationData]);

  const bodySlug = useMemo(() => {
    if (viewMode === 'orbit') {
      return locationSlug;
    }
    return null;
  }, [viewMode, locationSlug]);

  // The token surface of the 3D view (D-05, D-16). A player gets the live tokens and a move callback only; the
  // remove and status callbacks come only for a GM-flagged view. Placement and the armed token are GM-console
  // only (D-04) and never pass through here. Memoised so an identical payload keeps the same surface.
  const tokenSurface = useMemo<TokenSurface | undefined>(() => {
    if (!tokens) return undefined;
    return isGM
      ? { tokens, onMove: onTokenMove, onRemove: onTokenRemove, onStatusToggle: onTokenStatusToggle }
      : { tokens, onMove: onTokenMove };
  }, [tokens, isGM, onTokenMove, onTokenRemove, onTokenStatusToggle]);

  // One rule for both displays (D-07, D-08, D-15). The scene input comes from the payload alone: the current deck,
  // the adjacent decks it already carries and deck_hulls for shells. Nothing is fetched and the GM adapter is
  // never used here (T-38-23).
  const sceneInput = useMemo(
    () => (viewMode === 'map' && dev3d ? playerSceneInput(locationData) : null),
    [viewMode, dev3d, locationData],
  );
  // The encounter surface keeps the 3D view for a deck that has rooms even when nothing is revealed to this viewer
  // (the empty state, VIEW-03), so the rule asks whether the active deck has rooms and whether the model builds,
  // not whether it holds a node. The fault gate still judges the full input inside Ship3DView.
  const activeDeckInput = useMemo(
    () => (sceneInput ? narrowToActiveDeck(sceneInput, currentDeckId) : null),
    [sceneInput, currentDeckId],
  );
  // Memoized because it builds one model.
  const buildable = useMemo(
    () => buildableOf(sceneInput, isGM, roomVisibility),
    [sceneInput, isGM, roomVisibility],
  );
  // The active deck's details, vents and POIs from the payload's current_deck only; no GM data reaches this path.
  const overlay = useMemo(
    () => (viewMode === 'map' && dev3d ? playerOverlayInput(locationData) : null),
    [viewMode, dev3d, locationData],
  );
  // The shaft stubs come from the same payload alone: the current deck, the adjacent decks, their continuations and
  // sizes. The server's hidden shaft ends are never read, and no jump callback is ever passed (D-11, D-12, D-17):
  // a player cannot switch decks. Memoised on the payload; the hologram keys it by content.
  const shaftInput = useMemo(
    () => (viewMode === 'map' && dev3d ? playerShaftInput(locationData, currentDeckId) : null),
    [viewMode, dev3d, locationData, currentDeckId],
  );
  const shaftSurface = useMemo(() => (shaftInput ? { input: shaftInput } : undefined), [shaftInput]);
  // Stable while the callback and the followed pose are: the memoised hologram compares them.
  const cameraOptions = useMemo(
    () => (onPoseReport || followPose !== undefined ? { onPoseReport, followPose } : undefined),
    [onPoseReport, followPose],
  );
  const modelUrl = locationData?.model_url;
  const showShip3D =
    viewMode === 'map' &&
    show3DEncounter({
      dev3d,
      modelUrl,
      deckCount: deckCountOf(activeDeckInput),
      hasCentre: hasCentreOf(sceneInput),
      buildable,
    });

  return (
    <div className="encounter-view">
      {/* Galaxy view - shown when no location selected */}
      {viewMode === 'galaxy' && (
        <GalaxyMap
          data={starMapData}
          selectedSystem={null}
          // No onSystemSelect - navigation disabled
          visible={true}
        />
      )}

      {/* System view - shown for system locations */}
      {viewMode === 'system' && systemSlug && (
        <SystemMap
          systemSlug={systemSlug}
          selectedPlanet={null}
          // No callbacks - navigation disabled, camera only
        />
      )}

      {/* Orbit view - shown for planet/moon locations */}
      {viewMode === 'orbit' && systemSlug && bodySlug && (
        <OrbitMap
          systemSlug={systemSlug}
          bodySlug={bodySlug}
          selectedElement={null}
          selectedElementType={null}
          // No callbacks - navigation disabled, camera only
        />
      )}

      {/* 3D ship - dev switch only: the Blender model for a map with a model.glb, else the generated ship */}
      {showShip3D && (
        <Ship3DView
          input={sceneInput}
          modelUrl={modelUrl}
          roomVisibility={roomVisibility}
          doorStatus={doorStatus}
          currentDeckId={currentDeckId}
          isGM={isGM}
          label={`${locationData?.name ?? ''} · ${DEV_CAPTION}`}
          encounter={{
            viewOrientation: viewOrientation ?? DEFAULT_VIEW_ORIENTATION,
            activeDeckId: currentDeckId,
            overlay,
            ventsVisible: ventsVisible ?? false,
            mapIdentity: poseKey ?? locationSlug ?? '',
            tokens: tokenSurface,
            shafts: shaftSurface,
            camera: cameraOptions,
            roomLabels,
          }}
        />
      )}

      {/* 2D Map display - shown for facilities (stations, ships, decks, rooms) */}
      {/* Level indicator is now rendered inside EncounterMapRenderer via CSS Grid */}
      {viewMode === 'map' && !showShip3D && (
        <div ref={mapWrapperRef} className="encounter-map-wrapper encounter-deck-glitch">
          <EncounterMapDisplay
            locationData={locationData}
            roomVisibility={roomVisibility}
            doorStatus={doorStatus}
            ventsVisible={ventsVisible}
            viewOrientation={viewOrientation}
            currentLevel={encounterLevel}
            totalLevels={totalDecks}
            deckName={deckName}
            tokens={tokens}
            isGM={isGM}
            onTokenMove={onTokenMove}
            onTokenRemove={onTokenRemove}
            onTokenStatusToggle={onTokenStatusToggle}
          />
        </div>
      )}
    </div>
  );
}
