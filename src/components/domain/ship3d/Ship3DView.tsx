/**
 * Ship3DView: the one 3D surface of a ship (Phase 38 plan 11, D-02, D-08, D-12, D-13, D-17).
 *
 * Order of decisions:
 * 1. The fault gate runs first, on every path. A structurally faulty deckplan (a stamped flag on the deck the
 *    viewer holds, or the same rotation and door checks as the 2D map over every deck held) shows
 *    DECKPLAN DATA CORRUPT and mounts nothing, glb-backed maps included. Players get the fixed text only; the GM
 *    also gets the exact lines the 2D map shows (`sceneFaultDetails`).
 * 2. A map with a model.glb keeps the glb hologram (D-08).
 * 3. A model with no nodes renders nothing, so no empty canvas (the Phase 38 path; the encounter view differs, below).
 * 4. Otherwise the generated ship is drawn in the shared canvas, with the error boundary keyed on the model key.
 *
 * The encounter view (Phase 39) passes `encounter`: the scene is narrowed to the active deck AFTER the fault gate
 * (D-R3), and one EncounterHologram composes the camera rig (wire mode and yaw, D-01, D-R2), the scene, the
 * overlays, the picker, the labels and the DOM overlay UI. A deck with rooms keeps that surface even when nothing
 * is revealed to the player: the hologram then shows the empty state instead of a blank screen. Without
 * `encounter` the generated ship is drawn exactly as in Phase 38.
 *
 * The viewer kind comes from `isGM` alone, so a player model never holds a hidden room (T-38-17, T-38-21).
 */
import { memo, useMemo } from 'react';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import { DeckplanFaultScreen } from '../encounter/DeckplanFaultScreen';
import { GM_HOLOGRAM_HINT, HologramCanvas } from '../hologram/HologramCanvas';
import { ShipHologramView } from '../hologram/ShipHologramView';
import type { RotateDelta, ViewOrientation, ViewProjection } from '../encounter/geometry/viewOrientation';
import type { EditorSurfaceOptions } from './editor/editorOptions';
import { EncounterHologram, type HologramCameraOptions, type HologramCanvasOptions } from './EncounterHologram';
import { GeneratedShip } from './GeneratedShip';
import { narrowToActiveDeck } from './scene/activeDeck';
import { buildSceneModel, type SceneModel } from './scene/buildSceneModel';
import type { DoorStatus } from './scene/contract';
import type { EncounterOverlayInput } from './scene/overlayInput';
import type { ShaftSourceInput } from './scene/shaftInput';
import { sceneFaultDetails } from './scene/sceneFault';
import type { SceneInput } from './scene/sceneInput';
import type { TokenSurface } from './tokens/tokenSurface';

/** What the encounter view adds to the surface: the GM's orientation off the wire and the deck to draw. */
export interface EncounterSurface {
  /** Read from the wire only. */
  viewOrientation: ViewOrientation;
  /** The one deck drawn; an unknown or empty id falls back to the first deck. */
  activeDeckId?: string;
  /** The active deck's details, vents and POIs for this viewer (`playerOverlayInput` or `gmOverlayInput`). */
  overlay?: EncounterOverlayInput | null;
  /** Whether the vent layer is revealed (`encounter_vents_visible`); a player never receives vents while it is off. */
  ventsVisible?: boolean;
  /** Changes when the map changes, so the reveal animation does not play for a map switch. */
  mapIdentity?: string;
  /**
   * GM-only callbacks. The player surface passes none: a control and the door pick exist only for the callback
   * supplied (D-02, D-14).
   */
  onDoorStatusChange?: (doorId: string, status: DoorStatus) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
  /** GM-only: reveal or hide a room. The room pick and its card exist only for the callback supplied (U-02). */
  onRoomToggle?: (roomId: string, visible: boolean) => void;
  /** The tokens of the active deck and their callbacks (Phase 40). Absent: no token layer. */
  tokens?: TokenSurface;
  /**
   * The shaft stubs of the active deck (Phase 40 plan 11, D-11): the stub input for this viewer and, on the GM
   * console only, the callback a stub tap calls with its target deck. A player surface passes no callback.
   */
  shafts?: { input: ShaftSourceInput; onDeckJump?: (deckId: string) => void };
  /**
   * Phase 41 surface options, all opt in: with none set the surface is the Phase 39 and 40 one.
   * `passive` mounts no ScenePicker, so no room pick, POI card, token press or door menu exists (the BRIDGE and
   * STATUS maps). `roomLabels` false drops the room labels (the STATUS backdrop).
   */
  passive?: boolean;
  roomLabels?: boolean;
  /**
   * Camera options. `twist` false turns the two-finger twist off. `localMode`, `localDiverged` and `onReset` are
   * the local camera-mode control: the camera-mode button drops its (players follow) note, RESET VIEW shows while
   * the local mode differs from the shared view, and `onReset` runs after the rig reset. `resetToken` is added to
   * the rig's shared key: a change snaps the camera to the shared pose and clears the stored local pose.
   */
  camera?: HologramCameraOptions;
  /**
   * Canvas options. `transparent` clears the canvas to transparent (the STATUS backdrop). `onContextLost` is called
   * when the browser drops the WebGL context; `onRenderError` when the hologram fails to render, so the surface can
   * show its 2D map.
   */
  canvas?: HologramCanvasOptions;
  /**
   * Editor behaviour of the GM deckplan preview (Phase 42). GM only: `ShipMapSurface` drops it for a player. Never
   * mounted while the deckplan is faulty, because the fault screen returns before the hologram.
   */
  editor?: EditorSurfaceOptions;
}

export interface Ship3DViewProps {
  /** What the model is built from (`playerSceneInput` or `gmSceneInput`); null when there is no deck data yet. */
  input: SceneInput | null;
  /** The map's model.glb; when set the glb hologram is used instead of the generated ship. */
  modelUrl?: string;
  /** Live room visibility; overrides the payload's own when given. */
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** Deck to emphasise; others are dimmed. Empty = no emphasis. */
  currentDeckId?: string;
  isGM: boolean;
  /** Caption shown top-left. */
  label?: string;
  /** Set by the encounter view: active deck only, wire camera mode and yaw. Absent: the Phase 38 surface. */
  encounter?: EncounterSurface;
}

function sameRecord(a?: Record<string, unknown>, b?: Record<string, unknown>): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

interface GeneratedHologramProps {
  model: SceneModel;
  label?: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM: boolean;
}

/**
 * Memoized on content: consoles re-render every few seconds (polling) with a fresh model object, and any
 * re-render of the Canvas children makes EffectComposer rebuild its bloom pass (see HologramCanvas).
 */
const GeneratedHologram = memo(
  function GeneratedHologram({ model, label, roomVisibility, doorStatus, currentDeckId, isGM }: GeneratedHologramProps) {
    return (
      <HologramCanvas resetKey={model.key} label={label} isGM={isGM} gmHint={GM_HOLOGRAM_HINT}>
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

export function Ship3DView({ input, modelUrl, roomVisibility, doorStatus, currentDeckId, isGM, label, encounter }: Ship3DViewProps) {
  const model = useMemo(
    () =>
      input
        ? buildSceneModel(
            roomVisibility ? { ...input, roomVisibility } : input,
            { kind: isGM ? 'gm' : 'player' },
          )
        : null,
    [input, roomVisibility, isGM],
  );
  // The encounter view draws the active deck only. Narrowing runs after the fault gate (which judged the full
  // input above) and the viewer-aware filter still runs on the narrowed input (T-39-01). Quiet: the full build
  // already logged every warning of the decks it holds.
  const activeDeckId = encounter?.activeDeckId;
  const isEncounter = !!encounter;
  // The glb branch reports a lost context through the same guard object the canvas takes; stable by callback.
  const onContextLost = encounter?.canvas?.onContextLost;
  const contextGuard = useMemo(() => (onContextLost ? { onLost: onContextLost } : undefined), [onContextLost]);
  const faulty = !!model?.fault;
  const drawn = useMemo(() => {
    if (!input || !isEncounter || faulty) return null;
    const narrowed = narrowToActiveDeck(roomVisibility ? { ...input, roomVisibility } : input, activeDeckId);
    const deck = narrowed.decks[0];
    return {
      model: buildSceneModel(narrowed, { kind: isGM ? 'gm' : 'player' }, { quiet: true }),
      deckId: deck?.id ?? '',
      rooms: deck?.rooms ?? [],
      hasRooms: (deck?.rooms.length ?? 0) > 0,
    };
  }, [input, roomVisibility, isGM, activeDeckId, isEncounter, faulty]);
  // The detail lines are the GM's alone: a player never receives a deck id or a detail line (D-09 of Phase 37).
  const faultDetails = useMemo(
    () => (input && model?.fault && isGM ? sceneFaultDetails(input) : undefined),
    [input, model, isGM],
  );

  if (model?.fault) return <DeckplanFaultScreen details={faultDetails} />;
  if (modelUrl) {
    return (
      <ShipHologramView
        url={modelUrl}
        roomVisibility={roomVisibility ?? input?.roomVisibility}
        doorStatus={doorStatus}
        currentDeckId={currentDeckId}
        isGM={isGM}
        label={label}
        contextGuard={contextGuard}
        onRenderError={encounter?.canvas?.onRenderError}
      />
    );
  }
  if (encounter) {
    // A deck with rooms and a usable centre keeps the encounter surface even with nothing revealed: zero nodes
    // draws the empty canvas and the empty state, never a blank screen (the full model's node count is not asked).
    if (!drawn || !drawn.hasRooms || !drawn.model.centre) return null;
    return (
      <EncounterHologram
        model={drawn.model}
        rooms={drawn.rooms}
        deckId={drawn.deckId}
        mapIdentity={encounter.mapIdentity}
        orientation={encounter.viewOrientation}
        overlay={encounter.overlay ?? null}
        ventsVisible={encounter.ventsVisible ?? false}
        label={label}
        roomVisibility={roomVisibility ?? input?.roomVisibility}
        doorStatus={doorStatus}
        currentDeckId={currentDeckId}
        isGM={isGM}
        onDoorStatusChange={encounter.onDoorStatusChange}
        onVentsToggle={encounter.onVentsToggle}
        onProjectionChange={encounter.onProjectionChange}
        onRotate={encounter.onRotate}
        onRoomToggle={encounter.onRoomToggle}
        tokens={encounter.tokens}
        shafts={encounter.shafts}
        passive={encounter.passive}
        roomLabels={encounter.roomLabels}
        camera={encounter.camera}
        canvas={encounter.canvas}
        editor={encounter.editor}
      />
    );
  }
  if (!model || model.nodes.length === 0) return null;
  return (
    <GeneratedHologram
      model={model}
      label={label}
      roomVisibility={roomVisibility ?? input?.roomVisibility}
      doorStatus={doorStatus}
      currentDeckId={currentDeckId}
      isGM={isGM}
    />
  );
}
