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
import { ShipHologramView } from '../hologram/ShipHologramView';
import type { ViewOrientation } from './geometry/viewOrientation';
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
  /** GM toggle: show the 3D hologram instead of the 2D map (needs locationData.model_url) */
  hologram?: boolean;
  /** Active deck id, emphasised in the hologram */
  currentDeckId?: string;
  /** Token state */
  tokens?: TokenState;
  /** Is this a GM view? */
  isGM?: boolean;
  /** Token callbacks */
  onTokenMove?: (id: string, x: number, y: number, roomId: string) => void;
  onTokenRemove?: (id: string) => void;
  onTokenStatusToggle?: (id: string, status: TokenStatus) => void;
}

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
  hologram = false,
  currentDeckId,
  tokens,
  isGM = false,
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

      {/* 3D ship hologram - GM toggle, only for locations with a model */}
      {viewMode === 'map' && hologram && locationData?.model_url && (
        <ShipHologramView
          url={locationData.model_url}
          roomVisibility={roomVisibility}
          doorStatus={doorStatus}
          currentDeckId={currentDeckId}
          isGM={isGM}
          label="HOLOGRAPHIC SCHEMATIC"
        />
      )}

      {/* 2D Map display - shown for facilities (stations, ships, decks, rooms) */}
      {/* Level indicator is now rendered inside EncounterMapRenderer via CSS Grid */}
      {viewMode === 'map' && !(hologram && locationData?.model_url) && (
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
