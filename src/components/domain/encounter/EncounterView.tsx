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

import { memo, useState, useEffect, useMemo, useRef } from 'react';
import { GalaxyMap } from '@components/domain/maps/GalaxyMap';
import { SystemMap } from '@components/domain/maps/SystemMap';
import { OrbitMap } from '@components/domain/maps/OrbitMap';
import { EncounterMapDisplay } from './EncounterMapDisplay';
import { ShipHologramView } from '../hologram/ShipHologramView';
import { HologramCanvas } from '../hologram/HologramCanvas';
import { GeneratedShip } from '../ship3d/GeneratedShip';
import { buildSceneModel, type SceneModel } from '../ship3d/scene/buildSceneModel';
import { playerSceneInput } from '../ship3d/scene/sceneInput';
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
  /** GM toggle: show the 3D hologram instead of the 2D map (needs locationData.model_url) */
  hologram?: boolean;
  /** Dev switch (JANUS_DEV_3D): draw a map with no model.glb as a generated 3D ship */
  dev3d?: boolean;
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

const DEV_CAPTION = '3D PREVIEW (DEV)';

function sameRecord<T>(a: Record<string, T> | undefined, b: Record<string, T> | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

interface GeneratedHologramProps {
  model: SceneModel;
  label: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM: boolean;
}

/**
 * Memoized on content: the console re-renders every few seconds (polling) with a fresh model object, and any
 * re-render of the Canvas children makes EffectComposer rebuild its bloom pass (see HologramCanvas).
 */
const GeneratedHologram = memo(
  function GeneratedHologram({ model, label, roomVisibility, doorStatus, currentDeckId, isGM }: GeneratedHologramProps) {
    return (
      <HologramCanvas resetKey={model.key} label={label}>
        <GeneratedShip
          model={model}
          roomVisibility={roomVisibility}
          doorStatus={doorStatus}
          currentDeckId={currentDeckId}
          isGM={isGM}
        />
      </HologramCanvas>
    );
  },
  (prev, next) =>
    prev.model.key === next.model.key &&
    prev.model.rotationDeg === next.model.rotationDeg &&
    prev.label === next.label &&
    prev.currentDeckId === next.currentDeckId &&
    prev.isGM === next.isGM &&
    sameRecord(prev.roomVisibility, next.roomVisibility) &&
    sameRecord(prev.doorStatus, next.doorStatus),
);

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
  dev3d = false,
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

  // Dev-gated generated ship (D-07, D-08): only for a map with no model.glb. A map with no nodes, no centre or a
  // stamped structural fault gives no model, so the canvas never mounts and the 2D map stays the only content.
  const generated = useMemo((): { model: SceneModel; roomVisibility: RoomVisibilityState } | null => {
    if (!dev3d || viewMode !== 'map' || locationData?.model_url) return null;
    try {
      const input = playerSceneInput(locationData);
      // Same effective visibility as the 2D map: the live GM state, else the payload's.
      const visibility = roomVisibility || input.roomVisibility;
      const model = buildSceneModel({ ...input, roomVisibility: visibility }, { kind: isGM ? 'gm' : 'player' });
      return model.nodes.length > 0 ? { model, roomVisibility: visibility } : null;
    } catch (error) {
      console.error('Generated ship model failed:', error);
      return null;
    }
  }, [dev3d, viewMode, locationData, roomVisibility, isGM]);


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

      {/* Generated 3D ship - dev switch only, for a map with no model.glb */}
      {viewMode === 'map' && generated && (
        <GeneratedHologram
          model={generated.model}
          label={`${locationData?.name ?? ''} · ${DEV_CAPTION}`}
          roomVisibility={generated.roomVisibility}
          doorStatus={doorStatus}
          currentDeckId={currentDeckId}
          isGM={isGM}
        />
      )}

      {/* 2D Map display - shown for facilities (stations, ships, decks, rooms) */}
      {/* Level indicator is now rendered inside EncounterMapRenderer via CSS Grid */}
      {viewMode === 'map' && !generated && !(hologram && locationData?.model_url) && (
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
