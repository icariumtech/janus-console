/**
 * DeckplanPreviewPane — live map preview for deckplan.yaml files.
 *
 * Parses the Monaco buffer text (debounced 200ms) and renders the
 * selected deck via MapPreview. Keeps the last-good parse so that a
 * mid-edit YAML error never blanks the preview (Pitfall 2 in RESEARCH).
 *
 * Selection persistence: keyed by deck id. If the previously-selected
 * id disappears after a re-parse, falls back to `default: true` deck
 * then `decks[0]` (Pitfall 1).
 *
 * Design tokens (per 29-UI-SPEC.md):
 *  - Pane background: #080e0e
 *  - Header label: #4a7070, 11px/600/1px letter-spacing (Label role)
 *  - Empty state copy: "NO PREVIEW AVAILABLE"
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { MapPreview, type MapPreviewScene3D } from '@/components/gm/MapPreview';
import { parseYamlSafe, deckToMapData, shaftReportFromDoc } from './useDeckplanModel';
import { DeckSelector, type DeckSelectorDeck } from './DeckSelector';
import { ShaftWarningStrip } from './ShaftWarningStrip';
import { shaftWarningRows, type ShaftWarningRow } from './shaftWarnings';
import { DoorWarningStrip } from './DoorWarningStrip';
import { doorWarningRows, type DoorWarningRow } from './doorWarnings';
import { RotationWarningStrip } from './RotationWarningStrip';
import { rotationWarningRows, type RotationWarningRow } from './rotationWarnings';
import { rotationFaultKind } from '@/components/domain/ship3d/scene/deckRotation';
import { validateDoorStructure } from '@/components/domain/encounter/doors/doorValidator';
import { resolveDoorWall } from '@/components/domain/encounter/doors/doorWall';
import { DEFAULT_VIEW_ORIENTATION } from '@/components/domain/encounter/geometry/viewOrientation';
import type { ShipMapSurfaceBehaviour } from '@/components/domain/ship3d/ShipMapSurface';
import type { SceneInput } from '@/components/domain/ship3d/scene/sceneInput';
import { EDITOR_SCENE_DEV3D, chooseEditorInput, editorSceneInput } from './editorSceneInput';
import { editorOverlayInput } from './editorOverlayInput';
import { overlayContentKey, type EncounterOverlayInput } from '@/components/domain/ship3d/scene/overlayInput';
import { EDITOR_CAPTION, type EditorSurfaceOptions } from '@/components/domain/ship3d/editor/editorOptions';
import { createEditorHighlight, createEditorParseSignal } from '@/components/domain/ship3d/editor/editorSignals';
import type { GridEncounterMapData } from '@/types/encounterMap';

const FONT_FAMILY = "'Share Tech Mono', 'Cascadia Code', 'Courier New', monospace";
const DEBOUNCE_MS = 200;

/** The map id of the editor surface when the caller names no file. */
const EDITOR_MAP_ID = 'deckplan-editor';

/**
 * How the editor's 3D surface behaves. `passive` turns the stock ScenePicker off (the editor has its own pick
 * layer, A14). `panOnly` is the D-09 pan and zoom camera (no orbit, yaw or twist). `localMode` is deliberately
 * absent: it would add the ORBIT VIEW button (D-09 seam).
 */
const EDITOR_SURFACE_BEHAVIOUR: ShipMapSurfaceBehaviour = Object.freeze({
  passive: true,
  roomLabels: true,
  twist: false,
  panOnly: true,
});

interface DeckplanPreviewPaneProps {
  /** Raw YAML text from the Monaco buffer. */
  yamlText: string;
  /** Currently selected deck id (controlled from parent). */
  selectedDeckId: string | null;
  /** Called when user switches decks in the selector. */
  onDeckSelect: (deckId: string) => void;
  // Editor-mode callbacks (Plan 29-04 wires these to Monaco)
  onRoomClick?: (roomId: string) => void;
  onDoorClick?: (doorId: string) => void;
  onPoiClick?: (poiId: string) => void;
  /** A POI was moved to a cell. The 3D editor reads the result: false means refused, so the ghost slides home (plan 08). */
  onPoiMove?: (poiId: string, x: number, y: number) => boolean | void;
  /**
   * A door was moved along its wall (plan 10). 3D only: it is never passed to the 2D map, which has no door drag.
   * False means the edit was refused, so the 3D ghost slides home.
   */
  onDoorMove?: (doorId: string, x: number, y: number) => boolean;
  /** A tap on empty floor. The 3D editor reads the result: the id of the POI that was added, or null (plan 09). */
  onEmptyCellClick?: (x: number, y: number) => string | null | void;
  /**
   * The identity of the open file. It is the `mapId` of the 3D surface, so the Canvas and the camera pose live per
   * file and never per keystroke (Phase 42 plan 07). Absent: the constant `deckplan-editor`.
   */
  fileKey?: string;
}

interface ParsedDeckplan {
  decks: Array<{ id: string; name?: string; default?: boolean }>;
  [key: string]: unknown;
}

/**
 * Extract the deck list from a parsed deckplan object.
 */
function extractDecks(parsed: unknown): Array<{ id: string; name?: string; default?: boolean }> {
  if (!parsed || typeof parsed !== 'object') return [];
  const p = parsed as Record<string, unknown>;
  if (!Array.isArray(p.decks)) return [];
  return p.decks.filter(
    (d: unknown): d is { id: string; name?: string; default?: boolean } =>
      d !== null && typeof d === 'object' && typeof (d as Record<string, unknown>).id === 'string',
  );
}

/**
 * Resolve which deck to show. Prefers the previously-selected id; falls back
 * to the `default: true` deck, then decks[0].
 */
function resolveSelectedDeckId(
  decks: Array<{ id: string; default?: boolean }>,
  currentId: string | null,
): string | null {
  if (decks.length === 0) return null;
  if (currentId && decks.some((d) => d.id === currentId)) return currentId;
  const defaultDeck = decks.find((d) => d.default === true);
  if (defaultDeck) return defaultDeck.id;
  return decks[0].id;
}

/**
 * The map data of one deck, marked `door_structure_fault` when ANY deck of the document has a
 * structural door fault, so the preview refuses the whole deckplan like the console does (D-08).
 * Null stays null; with no fault the map data is returned unchanged (no key at all).
 */
function withDoorFault(
  mapData: GridEncounterMapData | null,
  parsed: Parameters<typeof deckToMapData>[0],
): GridEncounterMapData | null {
  if (!mapData || !parsed) return mapData;
  return validateDoorStructure(parsed.decks).length > 0 ? { ...mapData, door_structure_fault: true } : mapData;
}

/**
 * The map data of one deck, marked `rotation_structure_fault` when the decks of the document are mixed or
 * invalid in rotation, so the preview refuses the whole deckplan like the console does (D-02, D-12).
 * Null stays null; with no fault the map data is returned unchanged (no key at all).
 */
function withRotationFault(
  mapData: GridEncounterMapData | null,
  parsed: Parameters<typeof deckToMapData>[0],
): GridEncounterMapData | null {
  if (!mapData || !parsed) return mapData;
  return rotationFaultKind(parsed.decks) !== null ? { ...mapData, rotation_structure_fault: true } : mapData;
}

/** Both refusal markers, door first. */
function withFaults(
  mapData: GridEncounterMapData | null,
  parsed: Parameters<typeof deckToMapData>[0],
): GridEncounterMapData | null {
  return withRotationFault(withDoorFault(mapData, parsed), parsed);
}

export function DeckplanPreviewPane({
  yamlText,
  selectedDeckId,
  onDeckSelect,
  onRoomClick,
  onDoorClick,
  onPoiClick,
  onPoiMove,
  onDoorMove,
  onEmptyCellClick,
  fileKey,
}: DeckplanPreviewPaneProps) {
  // Last successfully parsed deckplan (kept on parse error — Pitfall 2)
  const lastGoodParsedRef = useRef<ParsedDeckplan | null>(null);
  // Track whether we've ever successfully parsed this file
  const hasEverParsedRef = useRef(false);

  const [decks, setDecks] = useState<DeckSelectorDeck[]>([]);
  const [mapData, setMapData] = useState<GridEncounterMapData | null>(null);
  const [parseError, setParseError] = useState(false);
  // Shaft problems of the whole location from the last good parse (D-15 item 3)
  const [shaftRows, setShaftRows] = useState<ShaftWarningRow[]>([]);
  // Door problems of the whole deckplan from the last good parse (D-10, D-11)
  const [doorRows, setDoorRows] = useState<DoorWarningRow[]>([]);
  // Rotation fault of the whole deckplan from the last good parse (D-02, D-18)
  const [rotationRows, setRotationRows] = useState<RotationWarningRow[]>([]);
  // Scene input of the 3D preview from the last good parse (EDIT-07); a failed parse leaves it as-is.
  const [sceneInput, setSceneInput] = useState<SceneInput | null>(null);
  // The scene input the preview last showed: a half-typed edit that cannot be built keeps it (chooseEditorInput).
  const lastGoodSceneRef = useRef<SceneInput | null>(null);

  // The outcome of the latest debounced parse and a counter that changes once per parse. The editor's parse signal
  // is published from an effect on the counter, so the ghost of a 3D drag is released only after React has committed
  // the new scene input (plan 08, D-13), never from inside `doParse`.
  const lastOkRef = useRef(true);
  const [parseTick, setParseTick] = useState(0);

  // Debounce ref for YAML re-parse
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doParse = useCallback((text: string, currentDeckId: string | null) => {
    const parsed = parseYamlSafe(text);
    if (!parsed) {
      lastOkRef.current = false;
      setParseTick((t) => t + 1);
      setParseError(true);
      // Keep last-good state — only show empty if we never had a good parse
      if (lastGoodParsedRef.current && hasEverParsedRef.current) {
        // Stale preview is better than blanking (Pitfall 2) — leave state as-is
      }
      return;
    }

    // Successful parse
    lastOkRef.current = true;
    setParseTick((t) => t + 1);
    lastGoodParsedRef.current = parsed as ParsedDeckplan;
    hasEverParsedRef.current = true;
    setParseError(false);

    const deckList = extractDecks(parsed);
    const resolvedId = resolveSelectedDeckId(deckList, currentDeckId);

    setDecks(deckList.map((d) => ({ id: d.id, name: d.name })));

    // Location-wide shaft warnings, recomputed on every good parse; a failed parse leaves them as-is.
    const deckNames: Record<string, string> = Object.create(null);
    for (const d of deckList) {
      if (typeof d.name === 'string' && d.name !== '') deckNames[d.id] = d.name;
    }
    setShaftRows(shaftWarningRows(shaftReportFromDoc(parsed).issues, deckNames));
    setDoorRows(doorWarningRows(parsed, deckNames));
    setRotationRows(rotationWarningRows(parsed));
    const chosen = chooseEditorInput(editorSceneInput(parsed), lastGoodSceneRef.current, resolvedId ?? undefined);
    lastGoodSceneRef.current = chosen;
    setSceneInput(chosen);

    if (resolvedId) {
      // If the resolved id differs from current, notify parent
      if (resolvedId !== currentDeckId) {
        onDeckSelect(resolvedId);
      }
      setMapData(withFaults(deckToMapData(parsed, resolvedId), parsed));
    } else {
      setMapData(null);
    }
  }, [onDeckSelect]);

  // Re-parse whenever yamlText changes (debounced)
  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      doParse(yamlText, selectedDeckId);
    }, DEBOUNCE_MS);
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [yamlText, doParse]); // Note: selectedDeckId excluded intentionally — deck switches are immediate

  // When selectedDeckId changes (user clicked a tab), update map data immediately
  useEffect(() => {
    if (!lastGoodParsedRef.current || !selectedDeckId) return;
    const parsed = lastGoodParsedRef.current;
    setMapData(withFaults(deckToMapData(parsed, selectedDeckId), parsed));
    // The zero-room rule is per deck: re-choose for the newly selected deck.
    const chosen = chooseEditorInput(editorSceneInput(parsed), lastGoodSceneRef.current, selectedDeckId);
    lastGoodSceneRef.current = chosen;
    setSceneInput(chosen);
  }, [selectedDeckId]);

  // One imperative parse signal for the life of the pane (it never changes identity, so a parse never re-renders the canvas).
  const parseSignal = useMemo(() => createEditorParseSignal(), []);
  useEffect(() => {
    // Tick 0 is "no parse yet". A deck switch does not touch the tick, so it publishes nothing.
    if (parseTick > 0) parseSignal.publish(lastOkRef.current);
  }, [parseTick, parseSignal]);

  // The latest POI move handler, read by the stable `onPoiDrop` wrapper below so the option never changes identity.
  const onPoiMoveRef = useRef(onPoiMove);
  onPoiMoveRef.current = onPoiMove;

  // The latest door move handler and the deck on screen, read by the stable `onDoorDrop` and `doorWallOf` wrappers (plan 10).
  const onDoorMoveRef = useRef(onDoorMove);
  onDoorMoveRef.current = onDoorMove;
  const selectedDeckIdRef = useRef(selectedDeckId);
  selectedDeckIdRef.current = selectedDeckId;

  // The latest click-to-jump and add handlers, read by the stable `onPick` and `onFloorAdd` wrappers (plan 09).
  const pickRef = useRef({ onRoomClick, onDoorClick, onPoiClick, onEmptyCellClick });
  pickRef.current = { onRoomClick, onDoorClick, onPoiClick, onEmptyCellClick };

  // The marked element of the 3D preview: its own store, not the stock selection store, whose selection opens the
  // POI, door and room cards the editor must not show (plan 09, UI-8). One for the life of the pane.
  const highlight = useMemo(() => createEditorHighlight(), []);

  // The one GM-only editor option (T-42-02). Stable for the life of the pane: the hologram memo compares it by
  // identity. `onPoiDrop` forwards a 3D POI drop to the pane's `onPoiMove` prop: false only when that prop returned false.
  // `onPick` forwards a tap on a door, POI or room label to the same click-to-jump props the 2D map uses (D-11).
  // `onFloorAdd` forwards a floor tap to `onEmptyCellClick` and returns the id of the POI it added.
  const editor = useMemo<EditorSurfaceOptions>(
    () => ({
      caption: EDITOR_CAPTION,
      onPoiDrop: (poiId, cell) => onPoiMoveRef.current?.(poiId, cell.x, cell.y) !== false,
      // The wall run a door stands on, from the LAST GOOD parse of the deck on screen (never from a failed one), and the
      // door's width. Null for an `along` door, an unknown door or a door with no resolvable wall: it is then a tap
      // target only (plan 10, D-05, D-06). The layer reads it once, at press time.
      doorWallOf: (doorId) => {
        const parsed = lastGoodParsedRef.current;
        if (!parsed) return null;
        const deckId = resolveSelectedDeckId(extractDecks(parsed), selectedDeckIdRef.current);
        const deck = deckId ? deckToMapData(parsed as Parameters<typeof deckToMapData>[0], deckId) : null;
        const door = deck?.doors?.find((d) => d?.id === doorId);
        if (!deck || !door || 'along' in door) return null;
        const wall = resolveDoorWall(door, deck.rooms);
        return wall ? { wall, width: door.width ?? 1 } : null;
      },
      // A 3D door drop forwards to `onDoorMove`; anything but an explicit true (no handler, nothing returned) is a refusal.
      onDoorDrop: (doorId, position) => onDoorMoveRef.current?.(doorId, position.x, position.y) === true,
      onPick: (kind, id) => {
        const handlers = pickRef.current;
        if (kind === 'door') handlers.onDoorClick?.(id);
        else if (kind === 'poi') handlers.onPoiClick?.(id);
        else handlers.onRoomClick?.(id);
      },
      // A floor tap adds a POI through the same handler the 2D map uses; its result is the new id, or null (D-02).
      onFloorAdd: (cell) => pickRef.current.onEmptyCellClick?.(cell.x, cell.y) ?? null,
      highlight,
      parseSignal,
    }),
    [parseSignal, highlight],
  );

  // The active deck's overlay (POI decals, details, vents). It follows `mapData`, which changes only on a good
  // parse or a deck switch, so a failed parse leaves the last overlay. A re-parse that changes no overlay content
  // keeps the previous object (keyed by content), so the decals are not rebuilt on every keystroke.
  const overlayRef = useRef<{ key: string; value: EncounterOverlayInput | null } | null>(null);
  const overlay = useMemo(() => {
    const next = editorOverlayInput(mapData);
    const key = overlayContentKey(next);
    if (overlayRef.current && overlayRef.current.key === key) return overlayRef.current.value;
    overlayRef.current = { key, value: next };
    return next;
  }, [mapData]);

  // The 3D surface of the preview: 3D always, the 2D map as its fallback (D-08). Absent until a good parse.
  const scene3d = useMemo<MapPreviewScene3D | undefined>(
    () =>
      sceneInput
        ? {
            dev3d: EDITOR_SCENE_DEV3D,
            input: sceneInput,
            isGM: true,
            kind: 'preview',
            mapId: fileKey ?? EDITOR_MAP_ID,
            activeDeckId: selectedDeckId ?? undefined,
            orientation: DEFAULT_VIEW_ORIENTATION,
            behaviour: EDITOR_SURFACE_BEHAVIOUR,
            editor,
            overlay,
          }
        : undefined,
    [sceneInput, selectedDeckId, editor, overlay, fileKey],
  );

  // Empty state: show only if we have never successfully parsed this file
  const showEmptyState = !hasEverParsedRef.current || (parseError && !lastGoodParsedRef.current);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#080e0e',
        overflow: 'hidden',
      }}
    >
      {/* Preview pane header */}
      <div
        style={{
          height: 28,
          display: 'flex',
          alignItems: 'center',
          paddingLeft: 16,
          flexShrink: 0,
          fontSize: 11,
          fontWeight: 600,
          fontFamily: FONT_FAMILY,
          letterSpacing: '1px',
          color: '#4a7070',
          textTransform: 'uppercase',
          background: '#0d1616',
          borderBottom: '1px solid #1e3333',
        }}
      >
        MAP PREVIEW
      </div>

      {/* Deck selector (only when decks are available) */}
      {decks.length > 0 && (
        <DeckSelector
          decks={decks}
          selectedDeckId={selectedDeckId}
          onSelect={onDeckSelect}
        />
      )}

      {/* Shaft problems of the whole location; a sibling placed before the map so the map never remounts */}
      <ShaftWarningStrip rows={shaftRows} />

      {/* Door problems of the whole deckplan, after the shaft strip; also a sibling before the map */}
      <DoorWarningStrip rows={doorRows} />

      {/* Rotation fault of the whole deckplan, after the door strip; also a sibling before the map */}
      <RotationWarningStrip rows={rotationRows} />

      {/* Map preview or empty state */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {showEmptyState ? (
          <div
            className="gm-file-editor-view__empty-state"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              gap: 8,
            }}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: '#2a4a4a',
                letterSpacing: '1px',
                fontFamily: FONT_FAMILY,
                textTransform: 'uppercase',
              }}
            >
              NO PREVIEW AVAILABLE
            </div>
            <div
              style={{
                fontSize: 12,
                color: '#2a4a4a',
                fontFamily: FONT_FAMILY,
                textAlign: 'center',
                maxWidth: 320,
              }}
            >
              Fix the YAML syntax error above to restore the live map preview. Your edits are not lost.
            </div>
          </div>
        ) : mapData ? (
          <MapPreview
            mapData={mapData}
            roomVisibility={{}}
            fill
            isGM
            editable
            viewControl={{ mode: 'local' }}
            scene3d={scene3d}
            onRoomClick={onRoomClick}
            onDoorClick={onDoorClick}
            onPoiClick={onPoiClick}
            onPoiMove={onPoiMove}
            onEmptyCellClick={onEmptyCellClick}
          />
        ) : (
          // We have a good parse but deck has no renderable data — still better than empty state
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              fontSize: 11,
              color: '#2a4a4a',
              fontFamily: FONT_FAMILY,
              letterSpacing: '1px',
            }}
          >
            NO DECK DATA
          </div>
        )}
      </div>
    </div>
  );
}
