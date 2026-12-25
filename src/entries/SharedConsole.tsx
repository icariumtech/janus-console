import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, startTransition } from 'react';
import ReactDOM from 'react-dom/client';
import gsap from 'gsap';
import '../styles/global.css';
import './SharedConsole.css';
import { TerminalHeader } from '@components/layout/TerminalHeader';
import { StandbyView } from '@components/domain/dashboard/StandbyView';
import { BridgeView } from '@components/domain/dashboard/BridgeView';
import { BridgeTab } from '@components/domain/dashboard/TabBar';
import { InfoPanel, buildSystemInfoHTML, buildPlanetInfoHTML, buildMoonInfoHTML, buildStationInfoHTML, buildSurfaceMarkerInfoHTML } from '@components/domain/dashboard/InfoPanel';
import { StarMapPanel } from '@components/domain/dashboard/StarMapPanel';
import { GalaxyMap, GalaxyMapHandle } from '@components/domain/maps/GalaxyMap';
import { SystemMap, SystemMapHandle } from '@components/domain/maps/SystemMap';
import { OrbitMap, OrbitMapHandle } from '@components/domain/maps/OrbitMap';
import {
  applyWhenMounted,
  shouldMountGalaxyMap,
  shouldMountOrbitMap,
  shouldMountSystemMap,
} from '@components/domain/maps/starMapMount';
import { JanusDialog } from '@components/domain/janus/JanusDialog';
import { CommTerminalDialog } from '@components/domain/terminal/CommTerminalDialog';
import { DocumentDialog } from '@components/domain/DocumentDialog';
import { EncounterView } from '@components/domain/encounter/EncounterView';
import { NPCPortraitOverlay } from '@components/domain/encounter/NPCPortraitOverlay';
import { janusApi } from '@/services/janusApi';
import { terminalApi } from '@/services/terminalApi';
import { encounterApi } from '@/services/encounterApi';
import type { PoseReport } from '@/components/domain/ship3d/camera/poseStore';
import { applyTokenMove, positionOf, revertTokenMove } from '@/components/domain/encounter/tokenMoveState';
import { toViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';
import { useTransitionGuard } from '@hooks/useDebounce';
import { useSSE } from '@hooks/useSSE';
import { useViewTransition } from '@hooks/useViewTransition';
import { ViewStatusOverlay } from '@components/ui/ViewStatusOverlay';
import { SSEConnectionToast } from '@components/ui/SSEConnectionToast';
import {
  useSceneStore,
  useMapViewMode,
  useGalaxyTransition,
  useSystemTransition,
  useOrbitTransition,
  useStarMapData,
  useSystemMapData,
  useOrbitMapData,
  useCurrentSystemSlug,
  useCurrentBodySlug,
  useSelectedSystem,
  useSelectedPlanet,
  useSelectedOrbitElement,
} from '@/stores/sceneStore';
import { TRANSITION_TIMING, waitForTypewriter } from '@/utils/transitionCoordinator';
import type { SystemMapData, BodyData } from '../types/systemMap';
import type { MoonData, StationData, SurfaceMarkerData, OrbitMapData } from '../types/orbitMap';
import type { DoorStatusState, TokenState } from '../types/encounterMap';

// View types matching Django's ActiveView model
type ViewType = 'STANDBY' | 'BRIDGE' | 'ENCOUNTER' | 'COMM_TERMINAL' | 'MESSAGES' | 'SHIP_DASHBOARD';

interface ActiveView {
  view_type: ViewType;
  location_slug: string;
  view_slug: string;
  overlay_location_slug: string;
  overlay_terminal_slug: string;
  overlay_doc_slug: string;
  janus_dialog_open: boolean;
  janus_active_channel?: string;
  /** Dev switch (JANUS_DEV_3D on the server): when on, maps with decks or a model.glb are drawn in 3D; off = 2D everywhere */
  dev_3d?: boolean;
  updated_at: string;
  // ENCOUNTER view specific fields
  location_type?: string;
  location_name?: string;
  location_data?: {
    slug: string;
    name: string;
    type: string;
    status?: string;
    description?: string;
    has_map?: boolean;
    map?: {
      image_path?: string;
      name?: string;
    };
    parent_slug?: string;
    system_slug?: string;
    /** Ship hologram .glb (from the location's optional `model:` field). */
    model_url?: string;
  };
  // Multi-deck encounter fields
  encounter_level?: number;
  encounter_deck_id?: string;
  encounter_room_visibility?: { [roomId: string]: boolean };
  encounter_door_status?: DoorStatusState;
  encounter_vents_visible?: boolean;
  // GM-controlled map view (Phase 34)
  encounter_projection?: string;
  encounter_rotation_offset?: number;
  /** Retired GM toggle. The server still sends it; the client ignores it until Phase 47 removes it. */
  encounter_hologram?: boolean;
  // Multi-deck manifest info (added by API)
  encounter_total_decks?: number;
  encounter_deck_name?: string;
  // Token state
  encounter_tokens?: TokenState;
  // Portrait overlay state
  encounter_active_portraits?: string[];
  encounter_npc_data?: { [id: string]: { id: string; name: string; portrait: string } };
  // Ship deck map (BRIDGE view)
  ship_deck_data?: import('../types/gmConsole').ShipDeckData;
  ship_deck_total_decks?: number;
  ship_deck_all_decks?: Record<string, import('../types/gmConsole').ShipDeckData['current_deck']>;
}

interface CorporationData {
  name: string;
  motto: string;
  logo_url: string;
  version: string;
  firmware: string;
}

interface InitialData {
  activeView: ActiveView;
  campaignTitle?: string;
  crew?: import('@components/domain/dashboard/BridgeView').CrewMember[];
  npcs?: import('@components/domain/dashboard/BridgeView').NPC[];
  sessions?: import('@/types/session').SessionLog[];
  shipStatus?: import('@/types/shipStatus').ShipStatusData;
}

// Get initial data from Django (passed via window object)
declare global {
  interface Window {
    INITIAL_DATA?: InitialData;
  }
}

function SharedConsole() {
  const [activeView, setActiveView] = useState<ActiveView | null>(
    window.INITIAL_DATA?.activeView || null
  );
  // Map/scene state lives in sceneStore (single source of truth shared with
  // the R3F scene components — see codemaps/frontend.md "Known Issues" #1).
  const selectedSystem = useSelectedSystem();
  const starMapData = useStarMapData();
  const mapViewMode = useMapViewMode();
  const currentSystemSlug = useCurrentSystemSlug();
  const systemMapData = useSystemMapData();
  const selectedPlanet = useSelectedPlanet();
  const currentBodySlug = useCurrentBodySlug();
  const orbitMapData = useOrbitMapData();
  const { type: selectedOrbitElementType, name: selectedOrbitElement, data: selectedOrbitElementData } = useSelectedOrbitElement();
  const galaxyTransition = useGalaxyTransition();
  const systemTransition = useSystemTransition();
  const orbitTransition = useOrbitTransition();

  const selectSystem = useSceneStore((state) => state.selectSystem);
  const setStarMapData = useSceneStore((state) => state.setStarMapData);
  const setMapViewMode = useSceneStore((state) => state.setMapViewMode);
  const setCurrentSystemSlug = useSceneStore((state) => state.setCurrentSystemSlug);
  const setSystemMapData = useSceneStore((state) => state.setSystemMapData);
  const selectPlanet = useSceneStore((state) => state.selectPlanet);
  const setCurrentBodySlug = useSceneStore((state) => state.setCurrentBodySlug);
  const setOrbitMapData = useSceneStore((state) => state.setOrbitMapData);
  const selectOrbitElement = useSceneStore((state) => state.selectOrbitElement);
  const setGalaxyTransition = useSceneStore((state) => state.setGalaxyTransition);
  const setSystemTransition = useSceneStore((state) => state.setSystemTransition);
  const setOrbitTransition = useSceneStore((state) => state.setOrbitTransition);

  // Refs for stable SSE callback closures (avoids reconnect storms from dependency changes)
  const activeViewRef = useRef(activeView);
  useEffect(() => { activeViewRef.current = activeView; }, [activeView]);

  // Encounter token state
  const [encounterTokens, setEncounterTokens] = useState<TokenState>({});
  const tokenMoveInFlight = useRef(false);

  // Player token move handler — optimistic update to prevent poll snap-back
  const encounterTokensRef = useRef(encounterTokens);
  encounterTokensRef.current = encounterTokens;
  // The terminal reports its camera pose so the GM Player View card can mirror it. A failure only costs the mirror.
  const handlePoseReport = useCallback((report: PoseReport | null) => {
    encounterApi.reportPlayerPose(report).catch(() => {});
  }, []);

  const handleTokenMove = useCallback(async (id: string, x: number, y: number, roomId: string) => {
    // Optimistic update: move token locally before API responds
    const previous = positionOf(encounterTokensRef.current, id);
    setEncounterTokens(prev => applyTokenMove(prev, id, x, y, roomId));

    tokenMoveInFlight.current = true;
    try {
      const result = await encounterApi.moveToken(id, x, y, roomId);
      setEncounterTokens(result.tokens);
    } catch (err) {
      console.error('Error moving token:', err);
      // A refused or failed move snaps back (D-03); a player display has no message API, so log only.
      setEncounterTokens(prev => revertTokenMove(prev, id, previous));
    } finally {
      tokenMoveInFlight.current = false;
    }
  }, []);

  // Performance mode state - reduces visual effects for low-powered devices
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [performanceMode, _setPerformanceMode] = useState<boolean>(() => {
    // Check URL parameter first, then localStorage
    const urlParams = new URLSearchParams(window.location.search);
    const urlPerf = urlParams.get('perf');
    if (urlPerf === '1' || urlPerf === 'true') {
      localStorage.setItem('performanceMode', 'true');
      return true;
    }
    if (urlPerf === '0' || urlPerf === 'false') {
      localStorage.setItem('performanceMode', 'false');
      return false;
    }
    // Fall back to localStorage
    return localStorage.getItem('performanceMode') === 'true';
  });

  // Apply performance mode class to body
  useEffect(() => {
    if (performanceMode) {
      document.body.classList.add('performance-mode');
    } else {
      document.body.classList.remove('performance-mode');
    }
  }, [performanceMode]);

  // Corporation branding — loaded once on mount for view transition overlay
  const [corporation, setCorporation] = useState<CorporationData | null>(null);
  useEffect(() => {
    fetch('/api/corporation/')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setCorporation(data); })
      .catch(() => {});
  }, []);

  const [standbyConfig, setStandbyConfig] = useState<{ title: string; subtitle: string }>({ title: 'JANUS', subtitle: '' });
  useEffect(() => {
    fetch('/api/standby/')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setStandbyConfig(data); })
      .catch(() => {});
  }, []);

  // Map view state
  const [shipData, setShipData] = useState(window.INITIAL_DATA?.shipStatus ?? null);

  // Tab state management
  const [activeTab, setActiveTab] = useState<BridgeTab>('status');
  const [tabTransition, setTabTransition] = useState<'idle' | 'transitioning'>('idle');

  // Vertical offset (px) used to re-center map content between the header and
  // the floating tab bar. Measured from the live tab-bar position so it tracks
  // layout and window resizes; passed into each map's <ViewOffset>.
  const [mapCenterOffsetPx, setMapCenterOffsetPx] = useState(0);
  // useLayoutEffect + synchronous measure so the offset is applied before paint
  // (prevents the map visibly jumping when the map tab is first opened). The tab
  // bar is position:fixed so its top is stable across tabs — no rAF defer needed.
  useLayoutEffect(() => {
    const measure = () => {
      const nav = document.querySelector('.tab-bar-panel') as HTMLElement | null;
      if (!nav) return;
      const navTop = nav.getBoundingClientRect().top;
      // The canvas spans [headerBottom, viewportBottom] but the usable area tops
      // out at the nav bar. Shifting content up by half the bottom band lands
      // the focal center halfway between the header bottom and the nav bar top.
      setMapCenterOffsetPx(Math.max(0, (window.innerHeight - navTop) / 2));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeTab, activeView?.view_type]);


  // State cleanup effects - clear child view states when parent view changes
  useEffect(() => {
    if (mapViewMode === 'galaxy') {
      // When in galaxy view, clear all child view states (system and orbit)
      selectPlanet(null);
      selectOrbitElement(null, null);
    } else if (mapViewMode === 'system') {
      // When in system view, clear only orbit view states
      selectOrbitElement(null, null);
    }
  }, [mapViewMode, selectPlanet, selectOrbitElement]);

  // JANUS dialog state
  const [janusDialogOpen, setJanusDialogOpen] = useState(false);

  // Bridge JANUS message indicator
  const [janusHasMessages, setJanusHasMessages] = useState(false);
  const [lastReadMessageId, setLastReadMessageId] = useState<string | null>(null);

  // Comm terminal overlay state
  const [terminalOverlayOpen, setTerminalOverlayOpen] = useState(false);
  const [terminalOverlayLocation, setTerminalOverlayLocation] = useState('');
  const [terminalOverlaySlug, setTerminalOverlaySlug] = useState('');
  const [docOverlayOpen, setDocOverlayOpen] = useState(false);
  const [docOverlaySlug, setDocOverlaySlug] = useState('');

  // Refs for map components to call dive methods
  const galaxyMapRef = useRef<GalaxyMapHandle>(null);
  const systemMapRef = useRef<SystemMapHandle>(null);
  const orbitMapRef = useRef<OrbitMapHandle>(null);
  const infoPanelRef = useRef<HTMLDivElement>(null);

  // Transition lock to prevent concurrent transitions
  const transitionLockRef = useRef<boolean>(false);

  // View transition hook — sequences glitch-out/dark/fade-in on SSE view_type changes
  const { transitionPhase, statusLabel, handleViewChange, contentRef, onOverlayComplete } = useViewTransition();

  // Bridge reveal key — incremented when glitch-in completes on BRIDGE view, triggers StatusSection re-animation
  const [bridgeRevealKey, setBridgeRevealKey] = useState(0);
  const prevTransitionPhaseRef = useRef(transitionPhase);
  useEffect(() => {
    const prev = prevTransitionPhaseRef.current;
    prevTransitionPhaseRef.current = transitionPhase;
    if (prev === 'glitching-in' && transitionPhase === 'idle' && activeView?.view_type === 'BRIDGE') {
      setBridgeRevealKey(k => k + 1);
    }
  }, [transitionPhase, activeView?.view_type]);

  // Track when scenes are ready (callback-based)
  const sceneReadyResolveRef = useRef<(() => void) | null>(null);

  // Zustand store actions for typewriter coordination and scene pause
  const startTypewriter = useSceneStore((state) => state.startTypewriter);
  const completeTypewriter = useSceneStore((state) => state.completeTypewriter);
  const setPaused = useSceneStore((state) => state.setPaused);

  // Scene ready callback
  const handleSceneReady = useCallback(() => {
    if (sceneReadyResolveRef.current) {
      sceneReadyResolveRef.current();
      sceneReadyResolveRef.current = null;
    }
  }, []);

  // Wait for scene to be ready
  const waitForSceneReady = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      sceneReadyResolveRef.current = resolve;
      // Fallback timeout in case onReady is never called
      setTimeout(() => {
        if (sceneReadyResolveRef.current) {
          console.warn('[Transition] Scene ready timeout - proceeding anyway');
          sceneReadyResolveRef.current();
          sceneReadyResolveRef.current = null;
        }
      }, 2000); // 2 second timeout
    });
  }, []);

  // Fetch star map data on mount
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

  // Shared helper: apply a fresh ActiveView payload through the view transition path.
  // Used by both the SSE onEvent path and the data-changed re-fetch path so the same
  // transition animation / state resets fire regardless of how the data arrives.
  const applyActiveView = useCallback((data: ActiveView) => {
    // Update encounter tokens if present (skip during in-flight moves to prevent snap-back)
    if (data.encounter_tokens && !tokenMoveInFlight.current) {
      setEncounterTokens(data.encounter_tokens);
    }

    // Read previous view type from ref (stable — no reconnect storm risk)
    const previousViewType = activeViewRef.current?.view_type;

    // Buffer data through view transition — animates out before committing new view
    handleViewChange(data, (newData) => {
      setActiveView(newData);
      setJanusDialogOpen(newData.janus_dialog_open);

      // Reset map state when transitioning TO BRIDGE from another view type
      if (newData.view_type === 'BRIDGE' && previousViewType !== 'BRIDGE') {
        selectSystem(null);
        setMapViewMode('galaxy');
        setCurrentSystemSlug(null);
        selectPlanet(null);
        setCurrentBodySlug(null);
        selectOrbitElement(null, null);
        setActiveTab('status');
      }

      // Sync terminal overlay state
      if (newData.overlay_terminal_slug && newData.overlay_location_slug) {
        setTerminalOverlayLocation(newData.overlay_location_slug);
        setTerminalOverlaySlug(newData.overlay_terminal_slug);
        setTerminalOverlayOpen(true);
      } else {
        setTerminalOverlayOpen(false);
      }

      // Sync document overlay state
      if (newData.overlay_doc_slug) {
        setDocOverlaySlug(newData.overlay_doc_slug);
        setDocOverlayOpen(true);
      } else {
        setDocOverlayOpen(false);
      }
    }, previousViewType);
  }, []);

  // SSE subscription — replaces polling. onEvent uses refs to avoid reconnect storms.
  // failureThreshold: 5 — player terminal is more tolerant (shows warning after 5 failed reconnects)
  const { connectionLost } = useSSE({
    url: '/api/active-view/stream/',
    onEvent: useCallback((rawData: unknown) => {
      applyActiveView(rawData as ActiveView);
    }, [applyActiveView]),
    onShipStatusEvent: useCallback((rawData: unknown) => {
      setShipData(rawData as typeof shipData);
    }, []),
    onDataChanged: useCallback(async (payload: unknown) => {
      console.log('[SSE] data-changed received', payload);
      // Notify section components (e.g. Personnel) that campaign data changed so
      // they can re-fetch their own data alongside the active-view refresh.
      window.dispatchEvent(new CustomEvent('janus:data-changed', { detail: payload }));
      const response = await fetch('/api/active-view/');
      if (!response.ok) { console.error('[SSE] active-view re-fetch failed', response.status); return; }
      const fresh = await response.json() as ActiveView;
      applyActiveView(fresh);
    }, [applyActiveView]),
    failureThreshold: 5,
    retryDelayMs: 3000,
  });

  // Poll bridge channel for new messages (for JANUS tab indicator).
  // When the JANUS tab is active, auto-mark messages as read so the indicator
  // doesn't flash when switching away.
  useEffect(() => {
    const pollBridgeMessages = async () => {
      try {
        const data = await janusApi.getChannelConversation('bridge');
        if (data.messages.length > 0) {
          const lastMessage = data.messages[data.messages.length - 1];
          if (activeTab === 'janus') {
            // User is viewing JANUS — keep lastReadMessageId in sync
            setLastReadMessageId(lastMessage.message_id);
            setJanusHasMessages(false);
          } else if (!lastReadMessageId || lastMessage.message_id !== lastReadMessageId) {
            setJanusHasMessages(true);
          }
        }
      } catch (error) {
        console.error('Failed to poll bridge messages:', error);
      }
    };

    pollBridgeMessages();
    const pollInterval = setInterval(pollBridgeMessages, 3000);
    return () => clearInterval(pollInterval);
  }, [lastReadMessageId, activeTab]);

  const viewType = activeView?.view_type || 'STANDBY';
  const isStandby = viewType === 'STANDBY';
  // Get selected system data and build content HTML
  const selectedSystemData = useMemo(() => {
    if (!selectedSystem || !starMapData) return null;
    const system = starMapData.systems.find(s => s.name === selectedSystem);
    if (!system) return null;
    return {
      name: system.name,
      type: system.type,
      description: system.info?.description,
      population: system.info?.population,
      position: system.position,
      has_system_map: !!system.location_slug,
      location_slug: system.location_slug,
    };
  }, [selectedSystem, starMapData]);

  // Build info panel content based on current view mode and selection
  const infoPanelContent = useMemo(() => {
    // Orbit mode - show element or planet info
    if (mapViewMode === 'orbit') {
      if (selectedOrbitElementData && selectedOrbitElementType) {
        if (selectedOrbitElementType === 'moon') {
          return buildMoonInfoHTML(selectedOrbitElementData as MoonData);
        }
        if (selectedOrbitElementType === 'station') {
          return buildStationInfoHTML(selectedOrbitElementData as StationData);
        }
        if (selectedOrbitElementType === 'surface') {
          return buildSurfaceMarkerInfoHTML(selectedOrbitElementData as SurfaceMarkerData);
        }
      }
      // Show planet info if in orbit view but no element selected
      if (selectedPlanet) {
        return buildPlanetInfoHTML(selectedPlanet);
      }
      return '';
    }
    // System mode
    if (mapViewMode === 'system' && selectedPlanet) {
      return buildPlanetInfoHTML(selectedPlanet);
    }
    if (mapViewMode === 'system' && !selectedPlanet) {
      // Show system info when in system view but no planet selected
      // Use selectedSystemData from galaxy map (has description, population, etc.)
      // Fall back to systemMapData if no selection data available
      if (selectedSystemData) {
        return buildSystemInfoHTML(selectedSystemData);
      }
      if (systemMapData) {
        return buildSystemInfoHTML({
          type: systemMapData.star.type,
        });
      }
    }
    // Galaxy mode
    if (mapViewMode === 'galaxy' && selectedSystemData) {
      return buildSystemInfoHTML(selectedSystemData);
    }
    return '';
  }, [selectedSystemData, mapViewMode, selectedPlanet, systemMapData, selectedOrbitElementData, selectedOrbitElementType]);

  // Determine info panel title
  const infoPanelTitle = useMemo(() => {
    // Orbit mode
    if (mapViewMode === 'orbit') {
      if (selectedOrbitElement) {
        return selectedOrbitElement.toUpperCase();
      }
      if (selectedPlanet) {
        return selectedPlanet.name.toUpperCase();
      }
      return 'PLANET INFO';
    }
    // System mode
    if (mapViewMode === 'system' && selectedPlanet) {
      return selectedPlanet.name.toUpperCase();
    }
    if (mapViewMode === 'system' && systemMapData) {
      return systemMapData.star.name.toUpperCase();
    }
    // Galaxy mode
    if (selectedSystemData) {
      return selectedSystemData.name.toUpperCase();
    }
    return 'SYSTEM INFO';
  }, [selectedSystemData, mapViewMode, selectedPlanet, systemMapData, selectedOrbitElement]);

  // Determine if info panel should be visible
  const infoPanelVisible = useMemo(() => {
    if (mapViewMode === 'galaxy') {
      return !!selectedSystem;
    }
    if (mapViewMode === 'system') {
      return true; // Always show panel in system view
    }
    if (mapViewMode === 'orbit') {
      return true; // Always show panel in orbit view
    }
    return false;
  }, [mapViewMode, selectedSystem]);

  // Trigger typewriter when info panel content changes
  useEffect(() => {
    if (infoPanelContent && infoPanelVisible) {
      // Start typewriter animation in Zustand store
      // This will be picked up by TypewriterController in the Canvas RAF loop
      startTypewriter(infoPanelContent);
    } else {
      // Complete/clear typewriter if panel is hidden
      completeTypewriter();
    }
  }, [infoPanelContent, infoPanelVisible, startTypewriter, completeTypewriter]);

  const handleSystemSelect = useCallback((systemName: string) => {
    selectSystem(systemName);
  }, [selectSystem]);

  const handleBackToGalaxyInternal = useCallback(async () => {
    // Check transition lock
    if (transitionLockRef.current) {
      console.warn('[Transition] Transition already in progress, ignoring');
      return;
    }
    transitionLockRef.current = true;

    try {
      // Phase 0: If a planet is selected, deselect it first and wait for animation
      if (selectedPlanet) {
        selectPlanet(null);
        // Wait for deselect camera animation (return to default view)
        await new Promise(resolve => setTimeout(resolve, 1500)); // 1500ms for returnToDefault animation
      }

      // Phase 1: Fade out current view
      setSystemTransition('transitioning-out');
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_OUT_TIME));

      // Phase 2: Switch to galaxy view with React.startTransition
      startTransition(() => {
        setMapViewMode('galaxy');
        selectPlanet(null);
        setGalaxyTransition('transitioning-in');
      });

      // Phase 3: Wait for React to render galaxy view
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.VIEW_RENDER_DELAY));

      // Phase 4: Position camera on selected system. The galaxy map was unmounted while the system was shown, so its
      // scene may not exist yet: retry per frame (bounded, fire and forget) until it does.
      if (selectedSystem) {
        applyWhenMounted(() => galaxyMapRef.current?.positionCameraOnSystem(selectedSystem) ?? false);
      }

      // Phase 5: Wait for fade-in
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_TIME));

      // Phase 6: Reset states and cleanup
      setSystemTransition('idle');
      setGalaxyTransition('idle');
      setCurrentSystemSlug(null);
      setSystemMapData(null);
    } finally {
      transitionLockRef.current = false;
    }
  }, [selectedSystem, selectedPlanet, selectPlanet, setMapViewMode, setSystemTransition, setGalaxyTransition, setCurrentSystemSlug, setSystemMapData]);

  // Debounced version with transition guard
  const [handleBackToGalaxy] = useTransitionGuard(handleBackToGalaxyInternal, 300);

  const handleSystemLoaded = useCallback((data: SystemMapData | null) => {
    setSystemMapData(data);
  }, [setSystemMapData]);

  const handlePlanetSelect = useCallback((planetData: BodyData | null) => {
    selectPlanet(planetData);
  }, [selectPlanet]);


  const handleBackToSystemInternal = useCallback(async () => {
    // Check transition lock
    if (transitionLockRef.current) {
      console.warn('[Transition] Transition already in progress, ignoring');
      return;
    }
    transitionLockRef.current = true;

    try {
      // Phase 0: If an orbit element is selected, deselect it first and wait for animation
      if (selectedOrbitElement) {
        selectOrbitElement(null, null);
        // Wait for deselect camera animation (return to default view)
        await new Promise(resolve => setTimeout(resolve, 800)); // 800ms for returnToDefault animation
      }

      // Phase 1: Fade out current view
      setOrbitTransition('transitioning-out');
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_OUT_TIME));

      // Phase 2: Switch to system view with React.startTransition
      startTransition(() => {
        selectOrbitElement(null, null);
        setMapViewMode('system');
        setSystemTransition('transitioning-in');
      });

      // Phase 3: Wait for React to render system view
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.VIEW_RENDER_DELAY));

      // Phase 4: Position camera on selected planet (the system map was unmounted behind the orbit map; same retry)
      if (selectedPlanet?.name) {
        const planetName = selectedPlanet.name;
        applyWhenMounted(() => systemMapRef.current?.positionCameraOnPlanet(planetName) ?? false);
      }

      // Phase 5: Wait for fade-in
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_TIME));

      // Phase 6: Reset states and cleanup
      setOrbitTransition('idle');
      setSystemTransition('idle');
      setCurrentBodySlug(null);
    } finally {
      transitionLockRef.current = false;
    }
  }, [selectedPlanet, selectedOrbitElement, selectOrbitElement, setOrbitTransition, setMapViewMode, setSystemTransition, setCurrentBodySlug]);

  // Debounced version with transition guard
  const [handleBackToSystem] = useTransitionGuard(handleBackToSystemInternal, 300);

  const handleOrbitMapLoaded = useCallback((data: OrbitMapData | null) => {
    setOrbitMapData(data);
  }, [setOrbitMapData]);

  // Sync bridge tab to backend so GM console can track it
  useEffect(() => {
    if (viewType !== 'BRIDGE') return;
    terminalApi.updateBridgeTab(activeTab).catch(() => {});
  }, [viewType, activeTab]);

  // Sync bridge map selection to backend so GM console can track it
  useEffect(() => {
    if (viewType !== 'BRIDGE') return;

    let slug = '';
    if (mapViewMode === 'orbit') {
      slug = (selectedOrbitElementData as { location_slug?: string } | null)?.location_slug
        || currentBodySlug
        || '';
    } else if (mapViewMode === 'system') {
      slug = selectedPlanet?.location_slug || currentSystemSlug || '';
    } else {
      slug = selectedSystemData?.location_slug || '';
    }

    const timer = setTimeout(() => {
      terminalApi.updateBridgeSelection(slug, mapViewMode).catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [viewType, mapViewMode, selectedSystemData, currentSystemSlug, selectedPlanet, currentBodySlug, selectedOrbitElementData]);

  const handleOrbitElementSelect = useCallback((elementType: string | null, elementData: MoonData | StationData | SurfaceMarkerData | null) => {
    if (elementType && elementData) {
      selectOrbitElement(elementType as 'moon' | 'station' | 'surface', elementData);
    } else {
      selectOrbitElement(null, null);
    }
  }, [selectOrbitElement]);

  // Navigate from galaxy to system view - with transition guard and RAF coordination
  const handleDiveToSystemInternal = useCallback(async (systemName: string) => {
    // Check transition lock
    if (transitionLockRef.current) {
      console.warn('[Transition] Transition already in progress, ignoring');
      return;
    }
    transitionLockRef.current = true;

    try {
      // Find the system slug from the star map data
      const system = starMapData?.systems.find(s => s.name === systemName);
      if (!system?.location_slug) {
        console.warn('No location_slug for system:', systemName);
        return;
      }

      // Extract location_slug (guaranteed to exist after check above)
      const systemSlug = system.location_slug;

      // Phase 0: Pre-fetch system data to eliminate loading delay
      let systemData: SystemMapData | null = null;
      try {
        const response = await fetch(`/api/system-map/${systemSlug}/`);
        if (response.ok) {
          systemData = await response.json();
          setSystemMapData(systemData);
        }
      } catch (error) {
        console.error('Error pre-fetching system data:', error);
      }

      // Phase 1: Select system and wait for camera animation + typewriter to complete
      if (selectedSystem !== systemName) {
        // Select the system - this triggers all the UI updates (reticle, info panel, camera)
        selectSystem(systemName);

        // Wait one frame for React to re-render and show reticle/info panel
        await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)));

        // The GalaxyScene useEffect will automatically start camera animation
        await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.CAMERA_MOVE_TIME));

        // Wait for typewriter to complete using utility function
        await waitForTypewriter(TRANSITION_TIMING.TYPEWRITER_MAX_WAIT);
      }

      // Phase 2: Fade out galaxy view
      setGalaxyTransition('transitioning-out');
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_OUT_TIME));

      // Phase 3: Switch view mode with React.startTransition (data already loaded)
      startTransition(() => {
        setMapViewMode('system');
        setCurrentSystemSlug(systemSlug);
        setSystemTransition('transitioning-in');
      });

      // Phase 4: Wait for scene to be ready
      await waitForSceneReady();

      // Phase 5: Fade in new view
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_TIME));

      // Phase 6: Reset transition states
      setGalaxyTransition('idle');
      setSystemTransition('idle');
    } finally {
      transitionLockRef.current = false;
    }
  }, [starMapData, selectedSystem, selectSystem, setSystemMapData, setGalaxyTransition, setMapViewMode, setCurrentSystemSlug, setSystemTransition]);

  // Debounced version with transition guard (300ms minimum between calls)
  const [handleDiveToSystem] = useTransitionGuard(handleDiveToSystemInternal, 300);

  // Navigate from system to orbit view - with transition guard and RAF coordination
  const handleOrbitMapNavigateInternal = useCallback(async (systemSlug: string, planetSlug: string) => {
    // Check transition lock
    if (transitionLockRef.current) {
      console.warn('[Transition] Transition already in progress, ignoring');
      return;
    }
    transitionLockRef.current = true;

    try {
      // Find the planet data
      const planet = systemMapData?.bodies?.find(b => b.location_slug === planetSlug);
      if (!planet) return;

      // Phase 0: Pre-fetch orbit data to eliminate loading delay
      let orbitData: OrbitMapData | null = null;
      try {
        const response = await fetch(`/api/orbit-map/${systemSlug}/${planetSlug}/`);
        if (response.ok) {
          orbitData = await response.json();
          setOrbitMapData(orbitData);
        }
      } catch (error) {
        console.error('Error pre-fetching orbit data:', error);
      }

      // Phase 1: Select planet and wait for camera animation + typewriter to complete
      if (selectedPlanet?.location_slug !== planetSlug) {
        // Select the planet - triggers camera animation, reticle, and info panel
        selectPlanet(planet);

        // Wait one frame for React to re-render
        await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)));

        // Wait for camera animation to complete
        await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.CAMERA_MOVE_TIME));

        // Wait for typewriter to complete
        await waitForTypewriter(TRANSITION_TIMING.TYPEWRITER_MAX_WAIT);
      }

      // Phase 2: Pause planet orbits to prevent camera tracking issues
      setPaused(true);

      // Phase 3: Fade out system view
      setSystemTransition('transitioning-out');
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_OUT_TIME));

      // Phase 4: Switch view mode with React.startTransition (data already loaded)
      startTransition(() => {
        setMapViewMode('orbit');
        setCurrentBodySlug(planetSlug);
        setOrbitTransition('transitioning-in');
      });

      // Phase 5: Wait for scene to be ready
      await waitForSceneReady();

      // Phase 6: Fade in new view
      await new Promise(resolve => setTimeout(resolve, TRANSITION_TIMING.FADE_TIME));

      // Phase 7: Reset transition states
      setSystemTransition('idle');
      setOrbitTransition('idle');
    } finally {
      // Always unpause animations and release transition lock
      setPaused(false);
      transitionLockRef.current = false;
    }
  }, [systemMapData, selectedPlanet, selectPlanet, setOrbitMapData, setPaused, setSystemTransition, setMapViewMode, setCurrentBodySlug, setOrbitTransition]);

  // Debounced version with transition guard
  const [handleOrbitMapNavigate] = useTransitionGuard(handleOrbitMapNavigateInternal, 300);

  // Tab change handler with GSAP transitions
  const handleTabChange = useCallback((newTab: BridgeTab) => {
    if (newTab === activeTab) return; // No-op if already active
    if (tabTransition !== 'idle') return; // Block during transition

    setTabTransition('transitioning');

    // GSAP timeline for coordinated fade
    const timeline = gsap.timeline({
      onComplete: () => setTabTransition('idle')
    });

    // Fade out current section (300ms)
    timeline.to('.bridge-content-area', { opacity: 0, duration: 0.3 });

    // Update state (instant)
    timeline.call(() => setActiveTab(newTab));

    // Fade in new section (300ms)
    timeline.to('.bridge-content-area', { opacity: 1, duration: 0.3 });
  }, [activeTab, tabTransition]);

  // JANUS dialog handlers
  const handleJanusDialogClose = useCallback(async () => {
    setJanusDialogOpen(false); // Immediate feedback
    try {
      await janusApi.toggleDialog(false);
    } catch (error) {
      console.error('Failed to close JANUS dialog:', error);
      setJanusDialogOpen(true); // Revert on error
    }
  }, []);

  const handleDocOverlayClose = useCallback(() => {
    setDocOverlayOpen(false);
  }, []);

  // Terminal overlay handlers
  // When players close the dialog, notify the GM view to unselect the terminal
  const handleTerminalOverlayClose = useCallback(async () => {
    setTerminalOverlayOpen(false); // Immediate feedback
    try {
      await terminalApi.hideTerminal();
    } catch (error) {
      console.error('Failed to hide terminal overlay:', error);
      // Don't revert - let user close it locally even if API fails
    }
  }, []);

  // GM-broadcast map view (projection + rotation), mirrored read-only on every player map
  const viewOrientation = toViewOrientation(activeView?.encounter_projection, activeView?.encounter_rotation_offset);

  return (
    <>
      {/* SSE connection lost warning — shown after 5 failed reconnects */}
      {connectionLost && <SSEConnectionToast />}

      {/* Scanline overlay */}
      <div className="scanline-overlay" />

      {/* Content wrapper — receives view transition classes for glitch/dark/fade-in */}
      <div
        className={`console-content-wrapper${transitionPhase === 'glitching-out' ? ' view-glitch-out' : transitionPhase === 'dark' ? ' view-dark' : transitionPhase === 'glitching-in' ? ' view-glitch-in' : ''}`}
        ref={contentRef}
      >

      {/* Header - hidden in standby and JANUS terminal modes */}
      <TerminalHeader
        title={viewType === 'ENCOUNTER' ? (activeView?.location_name?.toUpperCase() || '') : viewType === 'BRIDGE' ? (shipData?.name?.toUpperCase() || 'JANUS') : 'JANUS'}
        subtitle={viewType === 'ENCOUNTER' || viewType === 'BRIDGE' ? undefined : 'TERMINAL'}
        rightText={viewType === 'ENCOUNTER' || viewType === 'BRIDGE' ? undefined : 'STATION ACCESS'}
        rightDescription={viewType === 'BRIDGE' ? (shipData?.class || undefined) : undefined}
        hidden={isStandby}
        typewriterTitle={viewType === 'ENCOUNTER'}
      />

      {/* View content */}
      {viewType === 'STANDBY' && (
        <StandbyView title={standbyConfig.title} subtitle={standbyConfig.subtitle} />
      )}

      {viewType === 'BRIDGE' && (
        <BridgeView
          activeTab={activeTab}
          onTabChange={handleTabChange}
          tabTransitionActive={tabTransition !== 'idle'}
          janusHasMessages={janusHasMessages}
          shipData={shipData}
          shipDeckData={activeView?.ship_deck_data}
          shipDeckTotalDecks={activeView?.ship_deck_total_decks}
          shipDeckAllDecks={activeView?.ship_deck_all_decks}
          revealKey={bridgeRevealKey}
          viewOrientation={viewOrientation}
          dev3d={activeView?.dev_3d}
        >
          {/* Map components - only visible when map tab is active */}
          <>
            {/* Map container - wraps maps and UI panels */}
            <div className="map-view-container">
              {/* Star maps: only the active mode keeps a canvas (D-01, D-02); an outgoing map stays mounted for its fade.
                  hidden/paused cover the 120 ms tab-exit window only, after which the whole map tab unmounts. */}
              {/* Galaxy Map - renders behind dashboard panels */}
              {shouldMountGalaxyMap(mapViewMode, galaxyTransition) && (
                <GalaxyMap
                  ref={galaxyMapRef}
                  data={starMapData}
                  selectedSystem={selectedSystem}
                  onSystemSelect={handleSystemSelect}
                  transitionState={galaxyTransition}
                  hidden={activeTab !== 'map'}
                  paused={activeTab !== 'map'}
                  centerOffsetPx={mapCenterOffsetPx}
                />
              )}

              {/* System Map - renders when viewing a specific system */}
              {shouldMountSystemMap(mapViewMode, systemTransition) && (
                <SystemMap
                  ref={systemMapRef}
                  systemSlug={currentSystemSlug}
                  selectedPlanet={selectedPlanet?.name || null}
                  onPlanetSelect={handlePlanetSelect}
                  onOrbitMapNavigate={handleOrbitMapNavigate}
                  onBackToGalaxy={handleBackToGalaxy}
                  onSystemLoaded={handleSystemLoaded}
                  onReady={handleSceneReady}
                  transitionState={systemTransition}
                  hidden={activeTab !== 'map'}
                  paused={activeTab !== 'map'}
                  centerOffsetPx={mapCenterOffsetPx}
                />
              )}

              {/* Orbit Map - renders when viewing a specific planet */}
              {shouldMountOrbitMap(mapViewMode, orbitTransition) && (
                <OrbitMap
                  ref={orbitMapRef}
                  systemSlug={currentSystemSlug}
                  bodySlug={currentBodySlug}
                  selectedElement={selectedOrbitElement}
                  selectedElementType={selectedOrbitElementType}
                  onElementSelect={handleOrbitElementSelect}
                  onBackToSystem={handleBackToSystem}
                  onOrbitMapLoaded={handleOrbitMapLoaded}
                  onReady={handleSceneReady}
                  transitionState={orbitTransition}
                  hidden={activeTab !== 'map'}
                  paused={activeTab !== 'map'}
                  centerOffsetPx={mapCenterOffsetPx}
                />
              )}

              {/* Star Map Panel - left side - shows lists based on map view mode */}
              <StarMapPanel
                mapViewMode={mapViewMode}
                starMapData={starMapData}
                selectedSystem={selectedSystem}
                onSystemSelect={handleSystemSelect}
                systemMapData={systemMapData}
                currentSystemSlug={currentSystemSlug}
                selectedPlanet={selectedPlanet}
                onPlanetSelect={handlePlanetSelect}
                onBackToGalaxy={handleBackToGalaxy}
                orbitMapData={orbitMapData}
                currentBodySlug={currentBodySlug}
                selectedOrbitElement={selectedOrbitElement}
                selectedOrbitElementType={selectedOrbitElementType}
                onOrbitElementSelect={handleOrbitElementSelect}
                onBackToSystem={handleBackToSystem}
                onDiveToSystem={handleDiveToSystem}
                onOrbitMapNavigate={handleOrbitMapNavigate}
                visible={activeTab === 'map'}
              />

              {/* Info Panel - right side - reusable floating panel for selected item info */}
              <InfoPanel
                ref={infoPanelRef}
                title={infoPanelTitle}
                content={infoPanelContent}
                visible={infoPanelVisible && activeTab === 'map'}
              />
            </div>
          </>
        </BridgeView>
      )}

      {/* ENCOUNTER view - clean display for player terminal */}
      {viewType === 'ENCOUNTER' && (
        <EncounterView
          locationSlug={activeView?.location_slug || null}
          locationType={activeView?.location_type || null}
          locationData={activeView?.location_data || null}
          encounterLevel={activeView?.encounter_level}
          totalDecks={activeView?.encounter_total_decks}
          deckName={activeView?.encounter_deck_name}
          roomVisibility={activeView?.encounter_room_visibility}
          doorStatus={activeView?.encounter_door_status}
          ventsVisible={activeView?.encounter_vents_visible}
          viewOrientation={viewOrientation}
          dev3d={!!activeView?.dev_3d}
          currentDeckId={activeView?.encounter_deck_id}
          tokens={encounterTokens}
          isGM={false}
          onTokenMove={handleTokenMove}
          onPoseReport={handlePoseReport}
        />
      )}

      {/* NPC Portrait overlay — shown for any view type when GM has active portraits */}
      {(activeView?.encounter_active_portraits?.length ?? 0) > 0 && (
        <NPCPortraitOverlay
          activePortraitIds={activeView?.encounter_active_portraits || []}
          npcData={activeView?.encounter_npc_data || {}}
        />
      )}

      {/* Other view types can be added here */}
      {viewType !== 'STANDBY' && viewType !== 'BRIDGE' && viewType !== 'ENCOUNTER' && (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          color: 'var(--color-text-muted)'
        }}>
          View type "{viewType}" not yet implemented in React
        </div>
      )}

      {/* JANUS Dialog - overlay for quick JANUS access from dashboard */}
      <JanusDialog
        open={janusDialogOpen}
        onClose={handleJanusDialogClose}
        channel={activeView?.janus_active_channel || 'story'}
        disableClose={false}
      />

      {/* Document Dialog - overlay for viewing campaign docs pushed by GM */}
      <DocumentDialog
        open={docOverlayOpen}
        docSlug={docOverlaySlug}
        onClose={handleDocOverlayClose}
      />

      {/* Comm Terminal Dialog - overlay for viewing terminal messages */}
      <CommTerminalDialog
        open={terminalOverlayOpen}
        locationSlug={terminalOverlayLocation}
        terminalSlug={terminalOverlaySlug}
        onClose={handleTerminalOverlayClose}
      />

      </div>{/* end console-content-wrapper */}

      {/* View status overlay — typewriter boot label during view transitions */}
      <ViewStatusOverlay label={statusLabel} onComplete={onOverlayComplete} corporation={corporation} />
    </>
  );
}

// Mount the app
const root = document.getElementById('shared-console-root');
if (root) {
  ReactDOM.createRoot(root).render(<SharedConsole />);
}
