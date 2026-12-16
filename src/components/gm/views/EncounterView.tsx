import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Button, Select, message } from 'antd';
import {
  TeamOutlined,
  UserOutlined,
  ApartmentOutlined,
  MessageOutlined,
  RobotOutlined,
  FileTextOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import { encounterApi, type DeckWithRooms } from '@/services/encounterApi';
import { gmConsoleApi } from '@/services/gmConsoleApi';
import type { ActiveView, Location } from '@/types/gmConsole';
import type { ShipStatusData } from '@/types/shipStatus';
import type {
  HullDef,
  RoomVisibilityState,
  DoorStatusState,
  DoorStatus,
  GridRect,
  TokenState,
  TokenType,
  TokenStatus,
} from '@/types/encounterMap';
import { toViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';
import { applyTokenMove, positionOf, revertTokenMove } from '@/components/domain/encounter/tokenMoveState';
import { useLocationMapBundle, type LocationMapBundle } from './useLocationMapBundle';
import { activeDeckIdOf, buildGmDeckStack } from './gmDeckStack';
import { MapPreview, type MapPreviewScene3D } from '../MapPreview';
import { MapPreviewCard } from '../MapPreviewCard';
import type { TokenSurface, ArmedToken } from '@/components/domain/ship3d/tokens/tokenSurface';
import { Ship3DView } from '@/components/domain/ship3d/Ship3DView';
import { gmSceneInput } from '@/components/domain/ship3d/scene/sceneInput';
import { narrowToActiveDeck } from '@/components/domain/ship3d/scene/activeDeck';
import { gmOverlayInput } from '@/components/domain/ship3d/scene/overlayInput';
import { gmShaftInput } from '@/components/domain/ship3d/scene/shaftInput';
import { buildableOf, deckCountOf, hasCentreOf, show3DEncounter } from '@/components/domain/ship3d/surfaceChoice';
import { useCanvasOccupancy } from '@/components/domain/ship3d/surface/useWebGLLease';
import { ToolRail, type ToolRailButton } from '../layout/ToolRail';
import { SlideOutPanel } from '../layout/SlideOutPanel';
import { TokenPalettePanel } from '../panels/TokenPalettePanel';
import { NpcPortraitsPanel } from '../panels/NpcPortraitsPanel';
import { LocationTreePanel } from '../panels/LocationTreePanel';
import { TerminalsPanel } from '../panels/TerminalsPanel';
import { JanusPanel } from '../JanusPanel';
import { DocumentsPanel } from '../panels/DocumentsPanel';
import './EncounterView.css';

// Room with deck info for display (supports both legacy and grid formats)
interface RoomWithDeck {
  id: string;
  name: string;
  deckId: string;
  deckName: string;
  deckLevel: number;
  rects?: GridRect[];
  type?: string;
  description?: string;
  status?: string;
}

interface EncounterViewProps {
  activeView: ActiveView | null;
  locations: Location[];
  expandedNodes: Set<string>;
  onToggleNode: (key: string) => void;
  onSelectLocation: (slug: string | null) => void;
  onShowTerminal: (locationSlug: string, terminalSlug: string) => void;
  janusChannel: string;
  janusDialogOpen: boolean;
  onDialogToggle: () => void;
  shipData?: ShipStatusData | null;
}

const DEV_CAPTION = '3D PREVIEW (DEV)';

// Stable empty list so memos over allDecks keep their identity while no bundle is loaded.
const NO_DECKS: DeckWithRooms[] = [];

const ENCOUNTER_TOOLS: ToolRailButton[] = [
  { key: 'locations', icon: <ApartmentOutlined />, tooltip: 'Locations' },
  { key: 'tokens', icon: <TeamOutlined />, tooltip: 'Token Palette' },
  { key: 'portraits', icon: <UserOutlined />, tooltip: 'NPC Portraits' },
  { key: 'terminals', icon: <MessageOutlined />, tooltip: 'Terminals' },
  { key: 'documents', icon: <FileTextOutlined />, tooltip: 'Documents' },
  { key: 'janus', icon: <RobotOutlined />, tooltip: 'JANUS' },
  { key: 'preview', icon: <EyeOutlined />, tooltip: 'Map Preview' },
];

// The Map Preview follows the broadcast pose with local pan and zoom only (UI-SPEC S3): no two-finger twist and no
// local camera-mode control. One constant, so the surface sees a stable object.
const PREVIEW_BEHAVIOUR: NonNullable<MapPreviewScene3D['behaviour']> = { twist: false };

export function EncounterView({
  activeView,
  locations,
  expandedNodes,
  onToggleNode,
  onSelectLocation,
  onShowTerminal,
  janusChannel,
  janusDialogOpen,
  onDialogToggle,
  shipData,
}: EncounterViewProps) {
  const [roomVisibility, setRoomVisibility] = useState<RoomVisibilityState>({});
  const [doorStatus, setDoorStatus] = useState<DoorStatusState>({});
  const [ventsVisible, setVentsVisible] = useState<boolean>(false);
  const [encounterTokens, setEncounterTokens] = useState<TokenState>({});
  const tokenMoveInFlight = useRef(false);
  // The palette token armed for 3D placement (D-04). Lifted here so the surface and the palette share it.
  const [armed, setArmed] = useState<ArmedToken | null>(null);
  // Mirrors encounterTokens so a move can capture the token's previous position outside a state updater.
  const encounterTokensRef = useRef(encounterTokens);
  encounterTokensRef.current = encounterTokens;
  const [activePanel, setActivePanel] = useState<string | null>(null);
  const [messageApi, contextHolder] = message.useMessage();

  const locationSlug = activeView?.location_slug || '';
  const currentDeckId = activeView?.encounter_deck_id || '';
  const locationType = activeView?.location_type || '';
  // Shared view comes from the SSE echo only (D-01) — no local view state.
  // toViewOrientation coerces any invalid value (45, string, null, undefined)
  // to top-down / 0 rather than feeding it to trig.
  const viewOrientation = useMemo(
    () => toViewOrientation(activeView?.encounter_projection, activeView?.encounter_rotation_offset),
    [activeView?.encounter_projection, activeView?.encounter_rotation_offset],
  );

  // Location types that have encounter maps (2D tactical maps)
  const encounterMapTypes = ['station', 'ship', 'base', 'deck', 'room', 'level', 'section'];
  const hasEncounterMap = encounterMapTypes.includes(locationType.toLowerCase());

  // Auto-open locations panel when no location is selected
  useEffect(() => {
    if (!locationSlug) {
      setActivePanel('locations');
    }
  }, [locationSlug]);

  // An armed token belongs to the location it was armed in.
  useEffect(() => {
    setArmed(null);
  }, [locationSlug]);

  // Map, manifest (hull) and room visibility for the active location load together and are
  // committed as one unit bound to a slug (G-34-6). While a new location loads, the previous
  // unit stays on screen; the room visibility reset happens in the same commit as the map.
  const handleLocationBundle = useCallback(
    (next: LocationMapBundle | null) => setRoomVisibility(next ? next.roomVisibility : {}),
    [],
  );
  const handleLoadError = useCallback((text: string) => messageApi.error(text), [messageApi]);
  const { bundle, loading, deckMapSettled } = useLocationMapBundle({
    locationSlug,
    enabled: hasEncounterMap,
    currentDeckId,
    onLocationBundle: handleLocationBundle,
    onError: handleLoadError,
  });
  const manifest = bundle?.manifest ?? null;
  const allDecks = bundle?.allDecks ?? NO_DECKS;
  const currentDeckMapData = bundle?.mapData ?? null;
  // Ghost decks come from the already-loaded all-decks listing. The active deck id is read
  // from the displayed map (committed with the bundle), not from activeView, so a deck
  // switch slides only once the new deck's geometry is on screen.
  const deckStack = useMemo(
    () => (bundle ? buildGmDeckStack(bundle.allDecks, activeDeckIdOf(bundle.mapData), bundle.shaftSizes) : undefined),
    [bundle],
  );

  // Build flat list of all rooms with deck info
  const allRooms: RoomWithDeck[] = useMemo(() => {
    const rooms: RoomWithDeck[] = [];
    for (const deck of allDecks) {
      for (const room of deck.rooms) {
        rooms.push({
          ...room,
          deckId: deck.id,
          deckName: deck.name,
          deckLevel: deck.level,
        });
      }
    }
    rooms.sort((a, b) => {
      if (a.deckLevel !== b.deckLevel) return a.deckLevel - b.deckLevel;
      return (a.name ?? '').localeCompare(b.name ?? '');
    });
    return rooms;
  }, [allDecks]);

  // Sync room visibility from activeView
  useEffect(() => {
    if (activeView?.encounter_room_visibility) {
      setRoomVisibility(activeView.encounter_room_visibility);
    }
  }, [activeView?.encounter_room_visibility]);

  // Sync door status from activeView
  useEffect(() => {
    if (activeView?.encounter_door_status) {
      setDoorStatus(activeView.encounter_door_status);
    }
  }, [activeView?.encounter_door_status]);

  // Sync vent visibility from activeView
  useEffect(() => {
    setVentsVisible(activeView?.encounter_vents_visible ?? false);
  }, [activeView?.encounter_vents_visible]);

  // Sync token state from activeView (skip during in-flight moves)
  useEffect(() => {
    if (tokenMoveInFlight.current) return;
    if (activeView?.encounter_tokens) {
      setEncounterTokens(activeView.encounter_tokens);
    } else {
      setEncounterTokens({});
    }
  }, [activeView?.encounter_tokens]);

  // Deck select handler
  const handleDeckSelect = useCallback(async (deckId: string) => {
    if (deckId === currentDeckId) return;
    const deck = manifest?.decks.find(d => d.id === deckId);
    if (!deck) return;

    try {
      await encounterApi.switchLevel(deck.level, deck.id);
      messageApi.success(`Switched to ${deck.name}`);
    } catch (err) {
      console.error('Error switching deck:', err);
      messageApi.error('Failed to switch deck');
    }
  }, [currentDeckId, manifest, messageApi]);

  const handleRoomToggle = useCallback(async (roomId: string, visible: boolean) => {
    try {
      const result = await encounterApi.toggleRoom(roomId, visible);
      setRoomVisibility(result.room_visibility);
    } catch (err) {
      console.error('Error toggling room:', err);
      messageApi.error('Failed to toggle room visibility');
    }
  }, [messageApi]);

  const handleVentsToggle = useCallback(async (visible: boolean) => {
    try {
      await encounterApi.setVentsVisible(visible);
      setVentsVisible(visible);
    } catch (err) {
      console.error('Error toggling vents:', err);
      messageApi.error('Failed to toggle vent visibility');
    }
  }, [messageApi]);

  // No optimistic update (D-01): the map re-projects when the SSE echo
  // updates activeView.encounter_rotation_offset.
  const handleRotate = useCallback(async (delta: 90 | -90) => {
    try {
      await encounterApi.rotateView(delta);
    } catch (err) {
      console.error('Error rotating map:', err);
      messageApi.error('Failed to rotate map — try again');
    }
  }, [messageApi]);

  // Same contract as handleRotate: no optimistic update, the button label and
  // the map follow the SSE echo of encounter_projection.
  const handleProjectionChange = useCallback(async (projection: 'top-down' | 'iso') => {
    try {
      await encounterApi.setProjection(projection);
    } catch (err) {
      console.error('Error switching projection:', err);
      messageApi.error('Failed to switch map projection — try again');
    }
  }, [messageApi]);

  const handleDoorStatusChange = useCallback(async (connectionId: string, status: DoorStatus) => {
    try {
      const result = await encounterApi.setDoorStatus(connectionId, status);
      setDoorStatus(result.all_door_status);
    } catch (err) {
      console.error('Error setting door status:', err);
      messageApi.error('Failed to set door status');
    }
  }, [messageApi]);

  const handleShowAll = useCallback(async () => {
    if (!allRooms.length) return;
    const roomIds = allRooms.map(r => r.id);
    try {
      const [result] = await Promise.all([
        encounterApi.showAllRooms(roomIds),
        encounterApi.setVentsVisible(true),
      ]);
      setRoomVisibility(result);
      setVentsVisible(true);
      messageApi.success('All rooms and vents visible');
    } catch (err) {
      console.error('Error showing all:', err);
      messageApi.error('Failed to show all');
    }
  }, [allRooms, messageApi]);

  const handleHideAll = useCallback(async () => {
    if (!allRooms.length) return;
    const roomIds = allRooms.map(r => r.id);
    try {
      const [result] = await Promise.all([
        encounterApi.hideAllRooms(roomIds),
        encounterApi.setVentsVisible(false),
      ]);
      setRoomVisibility(result);
      setVentsVisible(false);
      messageApi.success('All rooms and vents hidden');
    } catch (err) {
      console.error('Error hiding all:', err);
      messageApi.error('Failed to hide all');
    }
  }, [allRooms, messageApi]);

  // Token handlers
  const handleTokenPlace = useCallback(async (
    type: TokenType,
    name: string,
    x: number,
    y: number,
    imageUrl: string,
    roomId: string
  ) => {
    try {
      const result = await encounterApi.placeToken(type, name, x, y, imageUrl, roomId);
      setEncounterTokens(result.tokens);
      // One armed token places one token (D-04); a failed placement keeps it armed.
      setArmed(null);
      messageApi.success(`Placed token: ${name}`);
    } catch (err) {
      console.error('Error placing token:', err);
      messageApi.error('Failed to place token');
    }
  }, [messageApi]);

  const handleTokenMove = useCallback(async (id: string, x: number, y: number, roomId: string) => {
    const previous = positionOf(encounterTokensRef.current, id);
    setEncounterTokens(prev => applyTokenMove(prev, id, x, y, roomId));
    tokenMoveInFlight.current = true;
    try {
      const result = await encounterApi.moveToken(id, x, y, roomId);
      setEncounterTokens(result.tokens);
    } catch (err) {
      console.error('Error moving token:', err);
      // Never keep an optimistic position the server did not accept (D-03).
      setEncounterTokens(prev => revertTokenMove(prev, id, previous));
      messageApi.error('Failed to move token');
    } finally {
      tokenMoveInFlight.current = false;
    }
  }, [messageApi]);

  const handleTokenRemove = useCallback(async (id: string) => {
    try {
      const result = await encounterApi.removeToken(id);
      setEncounterTokens(result.tokens);
      messageApi.success('Token removed');
    } catch (err) {
      console.error('Error removing token:', err);
      messageApi.error('Failed to remove token');
    }
  }, [messageApi]);

  const handleTokenStatusToggle = useCallback(async (id: string, status: TokenStatus) => {
    const token = encounterTokens[id];
    if (!token) return;

    const newStatus = token.status.includes(status)
      ? token.status.filter(s => s !== status)
      : [...token.status, status];

    try {
      const result = await encounterApi.updateTokenStatus(id, newStatus);
      setEncounterTokens(result.tokens);
    } catch (err) {
      console.error('Error updating token status:', err);
      messageApi.error('Failed to update token status');
    }
  }, [encounterTokens, messageApi]);

  // NPC portrait toggle
  const handleTogglePortrait = useCallback(async (npcId: string) => {
    try {
      await encounterApi.togglePortrait(npcId);
    } catch (err) {
      console.error('Error toggling portrait:', err);
      messageApi.error('Failed to toggle portrait');
    }
  }, [messageApi]);

  // Panel toggle
  const handlePanelToggle = useCallback((key: string) => {
    setActivePanel(prev => (prev === key ? null : key));
  }, []);

  const closePanel = useCallback(() => {
    setActivePanel(null);
  }, []);

  // Arming closes the palette slide-out so the map is visible for the tap (D-04); disarming leaves it open.
  const handleArmTemplate = useCallback((template: ArmedToken | null) => {
    setArmed(template);
    if (template) setActivePanel(prev => (prev === 'tokens' ? null : prev));
  }, []);
  const handleDisarm = useCallback(() => setArmed(null), []);

  const handleSetShipLocation = useCallback(async (slug: string) => {
    try {
      await gmConsoleApi.setShipLocation(slug);
      messageApi.success('Ship position updated');
    } catch (err) {
      console.error('Failed to set ship location:', err);
      messageApi.error('Failed to update ship location');
    }
  }, [messageApi]);

  // Derive NPC list and active portrait IDs
  const npcs = useMemo(
    () => Object.values(activeView?.encounter_npc_data || {}),
    [activeView?.encounter_npc_data]
  );
  // Deck dropdown options
  const deckOptions = useMemo(() => {
    if (!manifest) return [];
    return manifest.decks.map(d => ({ value: d.id, label: d.name }));
  }, [manifest]);

  const noLocationSelected = !locationSlug;

  // Find the current location node in the tree
  const currentLocation = useMemo(() => {
    function findLocation(locs: Location[], slug: string): Location | null {
      for (const loc of locs) {
        if (loc.slug === slug) return loc;
        const found = findLocation(loc.children, slug);
        if (found) return found;
      }
      return null;
    }
    return locationSlug ? findLocation(locations, locationSlug) : null;
  }, [locations, locationSlug]);

  // The displayed bundle is current when it belongs to the selected location AND deck. Between
  // a location or deck change and the arrival of the new map the previous map stays frozen on
  // screen, so the new deck's tokens never paint onto the old deck while its map loads. A deck
  // mismatch only holds the map while the deck refetch is outstanding: once it settles (the
  // server fell back to the default deck, or the refetch failed) the bundle is current again,
  // so the controls are never left disabled with no way out.
  const bundleDeckId = activeDeckIdOf(bundle?.mapData);
  const deckMismatch = !!currentDeckId && !!bundleDeckId && bundleDeckId !== currentDeckId;
  const bundleIsCurrent =
    bundle !== null && bundle.slug === locationSlug && !(deckMismatch && !deckMapSettled);

  // Everything MapPreview renders that follows activeView. The orientation is always a
  // broadcast value (D-01). All five are held at the last values that were live for the
  // displayed bundle while that bundle is frozen, because the activeView-sync effects move
  // them to the new location immediately and would otherwise paint the new location's view,
  // tokens, doors, room shading and vents onto the old map.
  const liveMapInputs = useMemo(
    () => ({ viewOrientation, roomVisibility, doorStatus, encounterTokens, ventsVisible }),
    [viewOrientation, roomVisibility, doorStatus, encounterTokens, ventsVisible],
  );
  const latchedMapInputsRef = useRef(liveMapInputs);
  useEffect(() => {
    if (bundleIsCurrent) latchedMapInputsRef.current = liveMapInputs;
  }, [bundleIsCurrent, liveMapInputs]);
  const shownMapInputs = bundleIsCurrent ? liveMapInputs : latchedMapInputsRef.current;

  // Mutation gate (T-34-28): every GM mutating endpoint acts on the server's ACTIVE location
  // and takes no slug, so while the frozen bundle belongs to the previous location it cannot
  // be targeted. Withhold the mutating callbacks instead; they return with the new bundle.
  const mapMutationProps = useMemo(
    () =>
      bundleIsCurrent
        ? {
            onDoorStatusChange: handleDoorStatusChange,
            onTokenPlace: handleTokenPlace,
            onTokenMove: handleTokenMove,
            onTokenRemove: handleTokenRemove,
            onTokenStatusToggle: handleTokenStatusToggle,
            onRoomToggle: handleRoomToggle,
            onVentsToggle: handleVentsToggle,
          }
        : {},
    [
      bundleIsCurrent,
      handleDoorStatusChange,
      handleTokenPlace,
      handleTokenMove,
      handleTokenRemove,
      handleTokenStatusToggle,
      handleRoomToggle,
      handleVentsToggle,
    ],
  );
  // The token surface of the 3D view. Every callback comes from the mutation gate, so a frozen bundle of the
  // previous location gets no write path (T-34-28, RESEARCH Pitfall 7). The callbacks are stable, so the surface
  // only changes with the tokens or the armed template.
  const tokenSurface = useMemo<TokenSurface>(
    () => ({
      tokens: shownMapInputs.encounterTokens,
      onMove: mapMutationProps.onTokenMove,
      onPlace: mapMutationProps.onTokenPlace,
      onRemove: mapMutationProps.onTokenRemove,
      onStatusToggle: mapMutationProps.onTokenStatusToggle,
      armed,
      onDisarm: handleDisarm,
    }),
    [
      shownMapInputs.encounterTokens,
      mapMutationProps.onTokenMove,
      mapMutationProps.onTokenPlace,
      mapMutationProps.onTokenRemove,
      mapMutationProps.onTokenStatusToggle,
      armed,
      handleDisarm,
    ],
  );
  const viewControl = useMemo(
    () =>
      bundleIsCurrent
        ? { mode: 'broadcast' as const, onProjectionChange: handleProjectionChange, onRotate: handleRotate }
        : { mode: 'broadcast' as const },
    [bundleIsCurrent, handleProjectionChange, handleRotate],
  );

  // The dev 3D surface belongs to the active location, so it is offered only while the shown bundle is that location
  // (T-38-24). The scene input is the all-decks listing: every deck with its doors and unfiltered accents (D-14).
  // Gated on the LOCATION only, not on the deck: the all-decks listing covers the whole location, and holding the
  // surface across a deck switch keeps Ship3DView mounted, so the GM camera stays put like the player's does. The
  // surface deck (`surfaceDeckId`) follows the displayed map, so it changes when the new deck's map arrives.
  const bundleIsLocation = bundle !== null && bundle.slug === locationSlug;
  const modelUrl = bundleIsLocation ? activeView?.location_data?.model_url : undefined;
  const gmInput = useMemo(
    () =>
      bundleIsLocation && bundle
        ? gmSceneInput({ manifest: bundle.manifest ?? undefined, decks: bundle.allDecks, model_settings: bundle.modelSettings })
        : null,
    [bundleIsLocation, bundle],
  );
  // Built only with the dev switch on, so live play with it off never runs scene-model code from this view (T-38-41).
  // The GM keeps hidden rooms, so this is false only for a centre-less, empty or malformed model (built once).
  const gmDev3d = activeView?.dev_3d === true;
  // The 3D view draws the active deck only (D-R3). The id comes from the displayed map, like the deck stack, so
  // the surface follows the geometry on screen; the activeView id is the fallback.
  const surfaceDeckId = bundleDeckId ?? (currentDeckId || undefined);
  const activeInput = useMemo(
    () => (gmInput ? narrowToActiveDeck(gmInput, surfaceDeckId) : null),
    [gmInput, surfaceDeckId],
  );
  // Memoized because it builds one model; false without the switch so the model is never built (WR-05).
  const gmBuildable = useMemo(() => (gmDev3d ? buildableOf(gmInput, true) : false), [gmDev3d, gmInput]);
  const showShip3D = show3DEncounter({
    dev3d: gmDev3d,
    modelUrl,
    deckCount: deckCountOf(activeInput),
    hasCentre: hasCentreOf(gmInput),
    buildable: gmBuildable,
  });
  // The tactical map's canvas is drawn by Ship3DView directly, not through a leasing surface. Counting it here lets
  // the Map Preview lease see the true count (tactical 1, preview 1, within the cap of 3; D-01, D-02).
  useCanvasOccupancy(showShip3D);
  // The active deck's details, vents and POIs come from the deck map this console already loaded: the all-decks
  // listing carries none of them. The GM is trusted with hidden content, so nothing is filtered here.
  const gmOverlay = useMemo(
    () => (showShip3D && gmDev3d ? gmOverlayInput(currentDeckMapData) : null),
    [showShip3D, gmDev3d, currentDeckMapData],
  );

  // The shaft stubs of the active deck (Phase 40 plan 11, D-11): every stop of every deck the GM holds, from the
  // all-decks listing and the bundle's shaft sizes. A tap jumps through handleDeckSelect itself, so it is the very
  // call the deck dropdown makes and every player display follows the broadcast deck id (D-18). Withheld by the same
  // mutation gate as the other write paths, so a frozen bundle of the previous location can never switch a deck.
  const shaftInput = useMemo(
    () => (showShip3D && gmDev3d && bundle ? gmShaftInput(bundle.allDecks, bundleDeckId, bundle.shaftSizes) : null),
    [showShip3D, gmDev3d, bundle, bundleDeckId],
  );
  const shaftSurface = useMemo(
    () => (shaftInput ? { input: shaftInput, onDeckJump: bundleIsCurrent ? handleDeckSelect : undefined } : undefined),
    [shaftInput, bundleIsCurrent, handleDeckSelect],
  );

  // The Map Preview panel (SURF-03, D-07 amended): the same data the tactical map draws, through the shared surface.
  // The token surface has move, remove and status only. Placement stays on the tactical map (D-09b), so a token can
  // never be placed from two canvases. Every callback comes from the mutation gate, so a frozen bundle of the
  // previous location gets no write path from the preview either (T-34-28, T-41-24).
  const previewTokenSurface = useMemo<TokenSurface>(
    () => ({
      tokens: shownMapInputs.encounterTokens,
      onMove: mapMutationProps.onTokenMove,
      onRemove: mapMutationProps.onTokenRemove,
      onStatusToggle: mapMutationProps.onTokenStatusToggle,
    }),
    [
      shownMapInputs.encounterTokens,
      mapMutationProps.onTokenMove,
      mapMutationProps.onTokenRemove,
      mapMutationProps.onTokenStatusToggle,
    ],
  );
  const previewGm = useMemo(
    () => ({
      onDoorStatusChange: mapMutationProps.onDoorStatusChange,
      onVentsToggle: mapMutationProps.onVentsToggle,
      onRoomToggle: mapMutationProps.onRoomToggle,
      tokens: previewTokenSurface,
      shafts: shaftSurface,
    }),
    [
      mapMutationProps.onDoorStatusChange,
      mapMutationProps.onVentsToggle,
      mapMutationProps.onRoomToggle,
      previewTokenSurface,
      shaftSurface,
    ],
  );
  const locationName = activeView?.location_data?.name ?? '';
  // Only while the 3D map is on offer; without it the card shows the 2D preview, as the EncounterPanel card did.
  // No projection or rotate callback and no local mode: the preview takes the broadcast pose and nothing else.
  const previewScene3d = useMemo<MapPreviewScene3D | undefined>(
    () =>
      showShip3D
        ? {
            dev3d: gmDev3d,
            input: gmInput,
            isGM: true,
            kind: 'preview',
            mapId: locationSlug,
            activeDeckId: surfaceDeckId,
            orientation: shownMapInputs.viewOrientation,
            overlay: gmOverlay,
            ventsVisible: shownMapInputs.ventsVisible,
            roomVisibility: shownMapInputs.roomVisibility,
            doorStatus: shownMapInputs.doorStatus,
            currentDeckId,
            modelUrl,
            label: `${locationName} · ${DEV_CAPTION}`,
            gm: previewGm,
            behaviour: PREVIEW_BEHAVIOUR,
          }
        : undefined,
    [
      showShip3D,
      gmDev3d,
      gmInput,
      locationSlug,
      surfaceDeckId,
      shownMapInputs.viewOrientation,
      shownMapInputs.ventsVisible,
      shownMapInputs.roomVisibility,
      shownMapInputs.doorStatus,
      gmOverlay,
      currentDeckId,
      modelUrl,
      locationName,
      previewGm,
    ],
  );

  return (
    <div className="gm-encounter-view">
      {contextHolder}

      {/* Full-screen map */}
      <div className="gm-encounter-view__map">
        {showShip3D ? (
          <Ship3DView
            input={gmInput}
            modelUrl={modelUrl}
            roomVisibility={shownMapInputs.roomVisibility}
            doorStatus={shownMapInputs.doorStatus}
            currentDeckId={currentDeckId}
            isGM={true}
            label={`${activeView?.location_data?.name ?? ''} · ${DEV_CAPTION}`}
            encounter={{
              viewOrientation: shownMapInputs.viewOrientation,
              activeDeckId: surfaceDeckId,
              overlay: gmOverlay,
              ventsVisible: shownMapInputs.ventsVisible,
              mapIdentity: locationSlug,
              // Withheld by the mutation gate until the shown bundle is the active location (T-34-28).
              onDoorStatusChange: mapMutationProps.onDoorStatusChange,
              onVentsToggle: mapMutationProps.onVentsToggle,
              // The existing handleRoomToggle, withheld by the same gate: a toggle can never target a stale map.
              onRoomToggle: mapMutationProps.onRoomToggle,
              onProjectionChange: viewControl.onProjectionChange,
              onRotate: viewControl.onRotate,
              tokens: tokenSurface,
              shafts: shaftSurface,
            }}
          />
        ) : currentDeckMapData ? (
          <MapPreview
            mapData={currentDeckMapData}
            roomVisibility={shownMapInputs.roomVisibility}
            doorStatus={shownMapInputs.doorStatus}
            showAllRooms={true}
            tokens={shownMapInputs.encounterTokens}
            isGM={true}
            fill={true}
            {...mapMutationProps}
            hull={manifest?.hull as HullDef | undefined}
            ventsVisible={shownMapInputs.ventsVisible}
            viewOrientation={shownMapInputs.viewOrientation}
            viewControl={viewControl}
            locationKey={bundle?.slug}
            deckStack={deckStack}
          />
        ) : noLocationSelected ? (
          <div className="gm-encounter-view__empty">
            Select a location to view the encounter map
            <Button onClick={() => setActivePanel('locations')}>Open Locations</Button>
          </div>
        ) : loading ? (
          <div className="gm-encounter-view__loading">Loading map data...</div>
        ) : !hasEncounterMap ? (
          <div className="gm-encounter-view__empty">
            {locationType === 'system' ? 'System view' :
             locationType === 'planet' || locationType === 'moon' ? 'Orbit view' : 'Map view'}
            {' '}for {activeView?.location_name || locationType}
          </div>
        ) : (
          <div className="gm-encounter-view__loading">Loading...</div>
        )}

        {/* Floating centered top controls (only when map is loaded) */}
        {currentDeckMapData && (
          <div className="gm-encounter-view__floating-controls">
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="small" disabled={!bundleIsCurrent} onClick={handleShowAll} style={{ color: '#4a6b6b', borderColor: '#2a3a3a' }}>
                REVEAL ALL
              </Button>
              <Button size="small" disabled={!bundleIsCurrent} onClick={handleHideAll} style={{ color: '#8b5555', borderColor: '#2a3a3a' }}>
                HIDE ALL
              </Button>
            </div>
            {manifest && manifest.decks.length > 1 && (
              <Select
                value={currentDeckId}
                onChange={handleDeckSelect}
                disabled={!bundleIsCurrent}
                options={deckOptions}
                size="small"
                style={{ minWidth: 140 }}
              />
            )}
          </div>
        )}
      </div>

      {/* Right tool rail + slide-out panels */}
      <div className="gm-encounter-view__right">
        <ToolRail tools={ENCOUNTER_TOOLS} activePanel={activePanel} onToggle={handlePanelToggle} />

        <SlideOutPanel open={activePanel === 'tokens'} title="Token Palette" onClose={closePanel}>
          {/* CLEAR ALL acts on the active location, so the palette is not offered while the previous map is frozen. */}
          {bundleIsCurrent && (
            <TokenPalettePanel
              activeView={activeView}
              tokens={encounterTokens}
              onTokensChange={setEncounterTokens}
              mapData={currentDeckMapData}
              roomVisibility={roomVisibility}
              armedTemplate={armed}
              onArmTemplate={handleArmTemplate}
            />
          )}
        </SlideOutPanel>

        <SlideOutPanel open={activePanel === 'portraits'} title="NPC Portraits" onClose={closePanel}>
          <NpcPortraitsPanel
            npcs={npcs}
            activePortraits={activeView?.encounter_active_portraits || []}
            onToggle={handleTogglePortrait}
          />
        </SlideOutPanel>

        <SlideOutPanel open={activePanel === 'locations'} title="Locations" onClose={closePanel}>
          <LocationTreePanel
            locations={locations}
            selectedLocationSlug={locationSlug || null}
            activeTerminalLocationSlug={activeView?.overlay_location_slug || null}
            activeTerminalSlug={activeView?.overlay_terminal_slug || null}
            expandedNodes={expandedNodes}
            onToggleNode={onToggleNode}
            onSelectLocation={onSelectLocation}
            onShowTerminal={onShowTerminal}
            onSetShipLocation={handleSetShipLocation}
            shipLocationSlug={shipData?.location_slug}
            shipName={shipData?.name}
            shipSlug={shipData?.slug}
          />
        </SlideOutPanel>

        <SlideOutPanel open={activePanel === 'terminals'} title="Terminals" onClose={closePanel}>
          <TerminalsPanel
            locations={currentLocation ? [currentLocation] : []}
            activeTerminalLocationSlug={activeView?.overlay_location_slug || null}
            activeTerminalSlug={activeView?.overlay_terminal_slug || null}
            onShowTerminal={onShowTerminal}
          />
        </SlideOutPanel>

        <SlideOutPanel open={activePanel === 'documents'} title="Documents" onClose={closePanel}>
          <DocumentsPanel activeDocSlug={activeView?.overlay_doc_slug || ''} />
        </SlideOutPanel>

        <SlideOutPanel open={activePanel === 'preview'} title="Map Preview" onClose={closePanel}>
          <MapPreviewCard
            fill
            mapData={currentDeckMapData}
            roomVisibility={shownMapInputs.roomVisibility}
            doorStatus={shownMapInputs.doorStatus}
            tokens={shownMapInputs.encounterTokens}
            {...mapMutationProps}
            hull={manifest?.hull as HullDef | undefined}
            ventsVisible={shownMapInputs.ventsVisible}
            viewOrientation={shownMapInputs.viewOrientation}
            locationKey={bundle?.slug}
            scene3d={previewScene3d}
          />
        </SlideOutPanel>

        <SlideOutPanel open={activePanel === 'janus'} title="JANUS" onClose={closePanel}>
          <JanusPanel
            channel={janusChannel}
            currentViewType="ENCOUNTER"
            janusDialogOpen={janusDialogOpen}
            onDialogToggle={onDialogToggle}
          />
        </SlideOutPanel>
      </div>
    </div>
  );
}
