/**
 * EncounterHologram: the composition of the 3D encounter display (Phase 39 plan 12, VIEW-01 to VIEW-05, VIEW-08,
 * DET-04, D-14, T-39-26, T-39-27). It mounts, behind the encounter prop of Ship3DView:
 *
 * - the phone profile canvas (`phoneBudget`: demand loop, DPR cap, canvas-only touch-action, degrade ladder),
 * - the camera rig (wire mode and rotation offset, RESET VIEW handle, divergence reported to the store),
 * - the scene (EncounterScene: merged rooms and walls, reveal animation, yaw), and inside its yaw group the
 *   overlays (details, vents, POI decals, door icons), the screen-space picker, the room labels and the anchor
 *   tracker,
 * - the DOM overlay UI (controls, POI card, door menu, empty state) in the canvas overlay slot.
 *
 * Memoisation rule (Phase 38): any re-render of the Canvas children makes EffectComposer rebuild its bloom pass.
 * So the component is memoised on content (like GeneratedHologram), and everything that changes with a tap lives
 * outside the canvas children: the selection store feeds the DOM overlay and a small leaf tracker, and the POI and
 * door lookups reach the overlay UI through an external store. `EncounterCanvasContent` is the separate memoised
 * subtree that takes only stable props, so it does not depend on who owns the Canvas (RESEARCH Open Question 7).
 *
 * A player surface has no write path: the selection store refuses door selections, the picker is given no door
 * anchors and `allowDoorPick` false, and the overlay UI mounts a control only for a callback it is given, so with
 * none of the GM callbacks there is no door menu, VENTS, rotate or camera button (D-02, D-14, T-39-26). The GM
 * console (plan 13) passes the callbacks.
 *
 * The room pick (plan 17, T-39-41) has five lines of defence, all keyed on `roomsAllowed` (isGM and an
 * onRoomToggle callback): the picker gets `allowRoomPick` and its room data only then, the store accepts a room
 * selection only then, the card anchors are built only then, and the overlay gets the room list, the live
 * visibility and the callback only then. A stray callback on an isGM false surface is never honoured.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import type * as THREE from 'three';
import { prefersReducedMotion } from '../encounter/useOrientationTransition';
import type { DoorStatusState, GridRoom, RoomVisibilityState, TokenData, TokenState, TokenStatus } from '@/types/encounterMap';
import { GM_HOLOGRAM_HINT, HologramCanvas } from '../hologram/HologramCanvas';
import type {
  RotateDelta,
  RotationOffset,
  ViewOrientation,
  ViewProjection,
} from '../encounter/geometry/viewOrientation';
import type { EditorSurfaceOptions } from './editor/editorOptions';
import { EncounterOverlays } from './EncounterOverlays';
import { EncounterScene, type SceneContext } from './EncounterScene';
import { CameraRig, type CameraRigHandle } from './camera/CameraRig';
import { createDragLock, type DragLock } from './camera/dragLock';
import type { FollowPose, PoseReport, StorageLike } from './camera/poseStore';
import { cameraModeFor, rotatedExtent } from './camera/cameraModes';
import { sceneExtent, sceneFloorY } from './scene/activeDeck';
import { ROOM_T } from './scene/contract';
import type { DeckFade } from './scene/deckCrossfade';
import { DeckFadeDriver } from './scene/DeckFadeDriver';
import { useDeckFade, type DeckSnapshot } from './scene/useDeckFade';
import type { DoorAnchor } from './scene/buildEncounterContent';
import type { SceneModel } from './scene/buildSceneModel';
import type { DoorStatus } from './scene/contract';
import type { PoiAnchor } from './scene/overlayContent';
import { overlayContentKey, type EncounterOverlayInput } from './scene/overlayInput';
import { jumpTargetOf, shaftPickAnchors } from './scene/shaftAnchors';
import { shaftInputKey, type ShaftSourceInput } from './scene/shaftInput';
import { ShaftStubLayer } from './scene/ShaftStubLayer';
import { deriveShaftStubs, type ShaftStub } from './scene/shaftStubs';
import { TokenDragLayer, type TokenDragLayerHandle } from './tokens/TokenDragLayer';
import { TokenPlacementLayer } from './tokens/TokenPlacementLayer';
import { TokenSceneLayer } from './tokens/TokenSceneLayer';
import { DISC_LIFT, hasCell, type TokenContentHandle } from './tokens/tokenContent';
import { canDragToken, dragViewKey } from './tokens/tokenDrag';
import { cellCentreWorld } from './tokens/tokenDrop';
import type { ArmedToken, TokenSurface } from './tokens/tokenSurface';
import { tokenContentKey, tokenVisibleTo, visibleTokens } from './tokens/tokenVisibility';
import { AnchorTracker } from './ui/AnchorTracker';
import { EncounterOverlayUi, type RoomLookup } from './ui/EncounterOverlayUi';
import { RoomLabelLayer } from './ui/RoomLabelLayer';
import { EditorInteractionLayer } from './editor/EditorInteractionLayer';
import { ScenePicker, type PickableAnchor, type ScenePick } from './ui/ScenePicker';
import { roomLabelAnchors } from './ui/labelAnchors';
import { roomAnchors, type RoomPickInput } from './ui/roomPick';
import { createSelectionStore, type SelectionStore } from './ui/selectionStore';

/** Camera options of a map surface (Phase 41, opt in): see `EncounterSurface.camera`. */
export interface HologramCameraOptions {
  /** Two-finger twist; default on. */
  twist?: boolean;
  /** Editor surface: one pointer pans and nothing rotates (top-down only, Phase 42 D-09). */
  panOnly?: boolean;
  /** The camera-mode control changes this display only: its title drops the (players follow) note. */
  localMode?: boolean;
  /** The local camera mode differs from the shared view, so RESET VIEW shows. */
  localDiverged?: boolean;
  /** Called after the rig reset when RESET VIEW is pressed. */
  onReset?: () => void;
  /** Appended to the rig's shared key: a change snaps the camera to the shared pose and clears the stored pose. */
  resetToken?: string;
  /** The player terminal reports its camera pose here, so the GM Player View card can mirror it. */
  onPoseReport?: (report: PoseReport | null) => void;
  /** A reported pose to mirror (the GM Player View card); null shows the shared pose. */
  followPose?: FollowPose | null;
}

/** Canvas options of a map surface (Phase 41, opt in): see `EncounterSurface.canvas`. */
export interface HologramCanvasOptions {
  transparent?: boolean;
  onContextLost?: () => void;
  onRenderError?: () => void;
}

export interface EncounterHologramProps {
  /** The narrowed model: the active deck only. */
  model: SceneModel;
  /** The active deck's rooms (label anchors and the reveal hook). */
  rooms: GridRoom[];
  deckId: string;
  /** Changes when the map changes, so the reveal hook does not animate a map switch. */
  mapIdentity?: string;
  orientation: ViewOrientation;
  /** The active deck's details, vents and POIs for this viewer (`playerOverlayInput` / `gmOverlayInput`). */
  overlay: EncounterOverlayInput | null;
  ventsVisible: boolean;
  label?: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM: boolean;
  /** GM-only callbacks. A control (and the door pick) exists only for the callback supplied; the player passes none. */
  onDoorStatusChange?: (doorId: string, status: DoorStatus) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
  /**
   * GM-only: reveal or hide a room. The room pick and its card exist only with this callback on an isGM
   * surface; a player passes none (U-02, T-39-41).
   */
  onRoomToggle?: (roomId: string, visible: boolean) => void;
  /**
   * The tokens of the active deck (Phase 40, D-15). Only the token content reaches the canvas, through a stable
   * `TokenState` that changes identity when the content key changes, so an identical SSE payload never rebuilds it.
   */
  tokens?: TokenSurface;
  /**
   * The shaft stubs of the active deck (Phase 40 plan 11, D-11): the stub input for this viewer, and the GM-only jump
   * callback. A tap on a stub calls `onDeckJump` with its target deck only on an isGM surface that has the
   * callback; a player surface is given no tappable anchor and no callback, whatever its object carries (D-18, T-40-36).
   */
  shafts?: { input: ShaftSourceInput; onDeckJump?: (deckId: string) => void };
  /**
   * Phase 41 surface options, all opt in (absent: the Phase 39 and 40 behaviour). `passive` mounts no ScenePicker
   * (T-41-15); `roomLabels` false mounts no RoomLabelLayer.
   */
  passive?: boolean;
  roomLabels?: boolean;
  camera?: HologramCameraOptions;
  canvas?: HologramCanvasOptions;
  /** Editor behaviour (Phase 42), compared by identity; reaches `SceneLayers`. */
  editor?: EditorSurfaceOptions;
}

const NO_VISIBILITY: RoomVisibilityState = {};
const NO_DOOR_STATUS: DoorStatusState = {};
const NO_DOORS: readonly DoorAnchor[] = [];
const NO_ROOM_ANCHORS: readonly PickableAnchor[] = [];
const NO_ROOM_LOOKUPS: readonly RoomLookup[] = [];
const NO_TOKEN_ANCHORS: readonly PickableAnchor[] = [];
const NO_SHAFT_ANCHORS: readonly PickableAnchor[] = [];
const NO_STUBS: readonly ShaftStub[] = [];
const NO_DISARM = () => {};

/** `window.sessionStorage`, or null where the browser refuses it (private mode, a sandboxed frame). Read once. */
function sessionStorageOrNull(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** The card anchor sits this far above the disc centre, so it never lies inside the disc (world units). */
const TOKEN_CARD_LIFT = 0.1;

function sameRecord(a?: Record<string, unknown>, b?: Record<string, unknown>): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/** An armed template by content: a surface may build a fresh object per render. */
function sameArmed(a: ArmedToken | null | undefined, b: ArmedToken | null | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return !a && !b;
  return a.type === b.type && a.name === b.name && a.imageUrl === b.imageUrl;
}

/** What the room list is worth to the canvas: ids, names and label offsets (geometry is covered by the model key). */
function roomsKeyOf(rooms: readonly GridRoom[]): string {
  return rooms.map((room) => `${room.id}:${room.name}:${room.label_offset ? room.label_offset.join(',') : ''}`).join('|');
}

// ---------------------------------------------------------------------------------------------------------------------
// The anchor lookups: what the picker, the tracker and the DOM overlay read about the drawn POIs and doors.
// ---------------------------------------------------------------------------------------------------------------------

interface AnchorLookupSnapshot {
  pois: readonly PoiAnchor[];
  doors: readonly DoorAnchor[];
}

interface AnchorLookups {
  getSnapshot(): AnchorLookupSnapshot;
  getPois(): readonly PoiAnchor[];
  subscribe(listener: () => void): () => void;
  setPois(pois: readonly PoiAnchor[]): void;
  setDoors(doors: readonly DoorAnchor[]): void;
}

/** An external store, so a POI rebuild reaches the DOM overlay without re-rendering the canvas children. */
function createAnchorLookups(): AnchorLookups {
  let snapshot: AnchorLookupSnapshot = { pois: [], doors: NO_DOORS };
  const listeners = new Set<() => void>();
  const commit = (next: AnchorLookupSnapshot) => {
    snapshot = next;
    for (const listener of [...listeners]) listener();
  };
  return {
    getSnapshot: () => snapshot,
    getPois: () => snapshot.pois,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setPois(pois) {
      if (pois !== snapshot.pois) commit({ ...snapshot, pois });
    },
    setDoors(doors) {
      if (doors !== snapshot.doors) commit({ ...snapshot, doors });
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Inside the canvas
// ---------------------------------------------------------------------------------------------------------------------

interface TrackedSelectionProps {
  root: RefObject<THREE.Object3D | null>;
  doors: readonly DoorAnchor[];
  /** Card anchors of the selectable rooms; empty on a player surface. */
  rooms: readonly PickableAnchor[];
  /** Disc-centre anchors of the tokens the viewer is shown; a card never opens for any other token (D-08). */
  tokens: readonly PickableAnchor[];
  store: SelectionStore;
  lookups: AnchorLookups;
}

/**
 * The only canvas leaf that follows the selection: it re-renders on a selection change (never on an anchor move,
 * the store keeps the selection reference) and hands the selected anchor to the tracker.
 */
function TrackedSelection({ root, doors, rooms, tokens, store, lookups }: TrackedSelectionProps) {
  const selection = useSyncExternalStore(store.subscribe, () => store.getSnapshot().selection);
  const pois = useSyncExternalStore(lookups.subscribe, lookups.getPois);
  const selected = useMemo(() => {
    if (!selection) return null;
    const list: readonly PickableAnchor[] =
      selection.kind === 'poi' ? pois : selection.kind === 'door' ? doors : selection.kind === 'token' ? tokens : rooms;
    const found = list.find((anchor) => anchor.id === selection.id);
    if (!found) return null;
    // A token card anchors a little above the disc centre and follows the camera.
    if (selection.kind === 'token') {
      const [x, y, z] = found.position;
      return { id: found.id, position: [x, y + TOKEN_CARD_LIFT, z] as [number, number, number] };
    }
    // A room card anchors at the tapped point when there is one, else at the room's label point.
    return { id: found.id, position: selection.kind === 'room' && selection.point ? selection.point : found.position };
  }, [selection, pois, doors, rooms, tokens]);
  // A room card is dismissed when the view turns (ship rotation or camera orbit), not followed.
  return <AnchorTracker root={root} selected={selected} store={store} dismissOnViewChange={selection?.kind === 'room'} />;
}

interface SceneLayersProps {
  ctx: SceneContext;
  model: SceneModel;
  rooms: GridRoom[];
  viewer: 'player' | 'gm';
  roomVisibility: RoomVisibilityState;
  doorStatus: DoorStatusState;
  overlay: EncounterOverlayInput | null;
  ventsVisible: boolean;
  floorY: number;
  store: SelectionStore;
  lookups: AnchorLookups;
  allowDoorPick: boolean;
  allowRoomPick: boolean;
  tokens?: TokenState;
  /** The surface move callback; absent means no token can be dragged (D-16). */
  onTokenMove?: TokenSurface['onMove'];
  /** The camera lock a drag takes; the rig holds the same object. */
  dragLock: DragLock;
  /** Points at the token content on screen, for the drag previews. */
  tokenHandleRef: MutableRefObject<TokenContentHandle | null>;
  /** Changes with the camera mode, ship rotation or deck: an active drag is cancelled (D-05). */
  viewKey: string;
  /**
   * Armed placement (Phase 40 plan 10, D-04). The hub passes all three only on an isGM surface with an armed palette
   * token and an `onPlace` callback; otherwise none, and no placement layer is mounted (D-16).
   */
  armed?: ArmedToken;
  onPlace?: TokenSurface['onPlace'];
  onDisarm?: TokenSurface['onDisarm'];
  /** The drawn deck's id, so a stub that leads to it is not tappable. */
  deckId: string;
  /** The shaft stub input (stable by content) and the GM jump callback; the callback exists only for a GM viewer. */
  shafts?: ShaftSourceInput;
  onDeckJump?: (deckId: string) => void;
  /** Phase 41: no picker on a passive surface; no label layer when labels are off. */
  passive: boolean;
  roomLabels: boolean;
  /** Phase 42: the editor option; its presence mounts the editor interaction layer (plan 08). */
  editor?: EditorSurfaceOptions;
}

/** Everything drawn inside the yaw group beside the scene content: overlays, picker, labels and the tracker. */
function SceneLayers({
  ctx,
  model,
  rooms,
  viewer,
  roomVisibility,
  doorStatus,
  overlay,
  ventsVisible,
  floorY,
  store,
  lookups,
  allowDoorPick,
  allowRoomPick,
  tokens,
  onTokenMove,
  dragLock,
  tokenHandleRef,
  viewKey,
  armed,
  onPlace,
  onDisarm,
  deckId,
  shafts,
  onDeckJump,
  passive,
  roomLabels,
  editor,
}: SceneLayersProps) {
  const { drawnRoomIds, doors, root } = ctx;
  const centre = model.centre;
  const pois = useSyncExternalStore(lookups.subscribe, lookups.getPois);

  // The DOM overlay reads the door anchors of the current content too (door menu current status).
  useEffect(() => {
    lookups.setDoors(doors);
  }, [lookups, doors]);

  const onPoiAnchors = useCallback((anchors: PoiAnchor[]) => lookups.setPois(anchors), [lookups]);

  // The shaft stubs of this viewer (the layer derives the same set to draw). A stub is tappable only for a GM viewer
  // with a jump callback and only when its target deck is known and is not the deck on screen (D-11, T-40-36).
  const stubs = useMemo<readonly ShaftStub[]>(
    () => (shafts ? deriveShaftStubs({ ...shafts, viewer, roomVisibility }) : NO_STUBS),
    [shafts, viewer, roomVisibility],
  );
  const jumpOn = viewer === 'gm' && onDeckJump !== undefined;
  const shaftAnchors = useMemo(
    () => (jumpOn && centre ? shaftPickAnchors(stubs, deckId, centre, floorY) : NO_SHAFT_ANCHORS),
    [jumpOn, centre, stubs, deckId, floorY],
  );

  const isCardOpen = useCallback(() => store.getSnapshot().selection !== null, [store]);

  const onPick = useCallback(
    (pick: ScenePick | null) => {
      // A stub tap is a deck switch, never a selection: it opens no card and goes through the one deck-select call.
      if (pick?.kind === 'shaft') {
        const target = jumpOn ? jumpTargetOf(stubs, deckId, pick.id) : null;
        if (target !== null) onDeckJump?.(target);
        return;
      }
      store.select(pick ? { kind: pick.kind, id: pick.id, ...(pick.point ? { point: pick.point } : {}) } : null);
    },
    [store, jumpOn, stubs, deckId, onDeckJump],
  );

  // One per-room floor map for the labels and the room card anchors.
  const floorOf = useMemo(() => {
    const map = new Map<string, number>();
    for (const node of model.nodes) if (node.kind === 'room') map.set(node.id, node.floorY);
    return map;
  }, [model]);

  const labels = useMemo(() => {
    if (!centre) return [];
    return roomLabelAnchors(rooms, centre, (roomId) => floorOf.get(roomId) ?? floorY, {
      // A player labels only the rooms that are drawn; the GM labels every room, hidden ones as ghosts.
      presentRoomIds: viewer === 'player' ? drawnRoomIds : null,
      roomVisibility,
    });
  }, [centre, floorOf, rooms, floorY, viewer, drawnRoomIds, roomVisibility]);

  // A player surface gets no room data at all: a room tap cannot even be a candidate (T-39-41, T-39-45).
  const roomPick = useMemo<RoomPickInput | null>(
    () => (allowRoomPick && centre ? { rooms, centre, groundY: floorY + ROOM_T } : null),
    [allowRoomPick, centre, rooms, floorY],
  );
  const roomCardAnchors = useMemo(
    () => (allowRoomPick && centre ? roomAnchors(rooms, centre, (roomId) => floorOf.get(roomId) ?? floorY) : NO_ROOM_ANCHORS),
    [allowRoomPick, centre, rooms, floorOf, floorY],
  );

  // The tokens the viewer is shown, as picker anchors at the disc centre, and the ones a press may drag. A player
  // gets own player tokens only, and none at all without a move callback (D-16, T-40-25).
  const tokenPicking = useMemo(() => {
    if (!tokens || !centre) return null;
    const anchors: PickableAnchor[] = [];
    const draggable = new Set<string>();
    for (const entry of visibleTokens(tokens, roomVisibility, viewer)) {
      if (!hasCell(entry)) continue;
      const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, centre);
      anchors.push({ id: entry.id, position: [at.x, floorY + ROOM_T + DISC_LIFT, at.z] });
      if (canDragToken(entry.token, viewer, onTokenMove !== undefined)) draggable.add(entry.id);
    }
    return { anchors, draggable };
  }, [tokens, centre, roomVisibility, viewer, floorY, onTokenMove]);

  const dragRef = useRef<TokenDragLayerHandle | null>(null);
  const onTokenPress = useCallback(
    (press: { id: string; pointerId: number; sample: { x: number; y: number; t: number } }) =>
      dragRef.current?.press(press.id, press.pointerId, press.sample),
    [],
  );
  // A tap selects the token (read-only for a player, D-07); a drag closes whatever card is open (D-05).
  const onTokenTap = useCallback((id: string) => store.select({ kind: 'token', id }), [store]);
  const onTokenDragStart = useCallback(() => store.select(null), [store]);

  // Second line of defence beside the hub's gate: placement mounts only for the GM viewer with all three in hand.
  const placing = viewer === 'gm' && tokens !== undefined && armed !== undefined && onPlace !== undefined;

  if (!centre) return null;
  return (
    <>
      <EncounterOverlays
        overlay={overlay}
        viewer={viewer}
        roomVisibility={roomVisibility}
        ventsVisible={ventsVisible}
        doorStatus={doorStatus}
        drawnRoomIds={drawnRoomIds}
        doors={doors}
        centre={centre}
        floorY={floorY}
        onPoiAnchors={onPoiAnchors}
      />
      {shafts && (
        <ShaftStubLayer input={shafts} viewer={viewer} roomVisibility={roomVisibility} centre={centre} floorY={floorY} />
      )}
      {/* A player surface gets no door anchors at all: a door tap cannot even be a candidate (T-39-26). */}
      {/* A passive surface mounts no picker at all: no room pick, POI card, token press or door menu (T-41-15). */}
      {!passive && (
        <ScenePicker
          root={root}
          doors={allowDoorPick ? doors : NO_DOORS}
          pois={pois}
          allowDoorPick={allowDoorPick}
          allowRoomPick={allowRoomPick}
          roomPick={roomPick}
          tokens={tokenPicking?.anchors ?? NO_TOKEN_ANCHORS}
          draggableIds={tokenPicking?.draggable}
          onTokenPress={onTokenPress}
          shafts={shaftAnchors}
          suspended={placing}
          isCardOpen={isCardOpen}
          onPick={onPick}
        />
      )}
      {tokens && (
        <TokenSceneLayer
          root={root}
          tokens={tokens}
          centre={centre}
          floorY={floorY}
          viewer={viewer}
          roomVisibility={roomVisibility}
          handleRef={tokenHandleRef}
        />
      )}
      {tokens && (
        <TokenDragLayer
          ref={dragRef}
          root={root}
          tokens={tokens}
          centre={centre}
          floorY={floorY}
          rooms={rooms}
          roomVisibility={roomVisibility}
          viewer={viewer}
          handleRef={tokenHandleRef}
          dragLock={dragLock}
          onMove={onTokenMove}
          onTap={onTokenTap}
          onDragStart={onTokenDragStart}
          viewKey={viewKey}
        />
      )}
      {placing && (
        <TokenPlacementLayer
          root={root}
          centre={centre}
          floorY={floorY}
          rooms={rooms}
          roomVisibility={roomVisibility}
          tokens={tokens}
          armed={armed}
          handleRef={tokenHandleRef}
          onPlace={onPlace}
          onDisarm={onDisarm ?? NO_DISARM}
        />
      )}
      {roomLabels && <RoomLabelLayer root={root} labels={labels} />}
      {/* Phase 42 plan 08: the editor's press, POI drag and drop layer. GM-only by construction: it exists only when the
          GM console passes the editor option (T-42-14). It replaces the plan 04 probe, so one layer claims a press. */}
      {editor && (
        <EditorInteractionLayer
          root={root}
          doors={doors}
          pois={pois}
          rooms={rooms}
          labels={labels}
          deckId={deckId}
          centre={centre}
          floorY={floorY}
          dragLock={dragLock}
          viewKey={viewKey}
          editor={editor}
        />
      )}
      <TrackedSelection
        root={root}
        doors={doors}
        rooms={roomCardAnchors}
        tokens={tokenPicking?.anchors ?? NO_TOKEN_ANCHORS}
        store={store}
        lookups={lookups}
      />
    </>
  );
}

interface PassiveLayersProps {
  ctx: SceneContext;
  snapshot: DeckSnapshot;
  viewer: 'player' | 'gm';
}

/**
 * What the outgoing deck of a crossfade draws beside its scene (plan 12, D-09): its overlays and its tokens, from the
 * snapshot, and nothing interactive. There is no picker, label layer, tracker, drag or placement layer, no shaft stub,
 * and no write into the anchor lookups, so the deck on its way out can neither be tapped nor disturb the live one.
 */
function PassiveLayers({ ctx, snapshot, viewer }: PassiveLayersProps) {
  const { model, overlay, tokens, ventsVisible, roomVisibility, doorStatus } = snapshot;
  const floorY = useMemo(
    () => sceneFloorY(model),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model.key],
  );
  const centre = model.centre;
  if (!centre) return null;
  return (
    <>
      <EncounterOverlays
        overlay={overlay}
        viewer={viewer}
        roomVisibility={roomVisibility}
        ventsVisible={ventsVisible}
        doorStatus={doorStatus}
        drawnRoomIds={ctx.drawnRoomIds}
        doors={ctx.doors}
        centre={centre}
        floorY={floorY}
      />
      {tokens && (
        <TokenSceneLayer root={ctx.root} tokens={tokens} centre={centre} floorY={floorY} viewer={viewer} roomVisibility={roomVisibility} />
      )}
    </>
  );
}

interface EncounterCanvasContentProps {
  model: SceneModel;
  rooms: GridRoom[];
  mapIdentity: string;
  viewer: 'player' | 'gm';
  roomVisibility: RoomVisibilityState;
  doorStatus: DoorStatusState;
  overlay: EncounterOverlayInput | null;
  ventsVisible: boolean;
  rotationOffset: RotationOffset;
  currentDeckId?: string;
  floorY: number;
  store: SelectionStore;
  lookups: AnchorLookups;
  allowDoorPick: boolean;
  allowRoomPick: boolean;
  tokens?: TokenState;
  onTokenMove?: TokenSurface['onMove'];
  dragLock: DragLock;
  tokenHandleRef: MutableRefObject<TokenContentHandle | null>;
  viewKey: string;
  armed?: ArmedToken;
  onPlace?: TokenSurface['onPlace'];
  onDisarm?: TokenSurface['onDisarm'];
  deckId: string;
  shafts?: ShaftSourceInput;
  onDeckJump?: (deckId: string) => void;
  passive: boolean;
  roomLabels: boolean;
  editor?: EditorSurfaceOptions;
  /** The deck fading out and the running fade (plan 12, D-09); both null at rest. */
  outgoing: DeckSnapshot | null;
  fade: DeckFade | null;
  onFadeDone: (startMs: number) => void;
}

function sameCanvasContent(prev: EncounterCanvasContentProps, next: EncounterCanvasContentProps): boolean {
  return (
    prev.model.key === next.model.key &&
    prev.model.rotationDeg === next.model.rotationDeg &&
    prev.rooms === next.rooms &&
    prev.mapIdentity === next.mapIdentity &&
    prev.viewer === next.viewer &&
    prev.ventsVisible === next.ventsVisible &&
    prev.rotationOffset === next.rotationOffset &&
    prev.currentDeckId === next.currentDeckId &&
    prev.floorY === next.floorY &&
    prev.store === next.store &&
    prev.lookups === next.lookups &&
    prev.allowDoorPick === next.allowDoorPick &&
    prev.allowRoomPick === next.allowRoomPick &&
    prev.tokens === next.tokens &&
    prev.onTokenMove === next.onTokenMove &&
    prev.dragLock === next.dragLock &&
    prev.tokenHandleRef === next.tokenHandleRef &&
    prev.viewKey === next.viewKey &&
    prev.armed === next.armed &&
    prev.onPlace === next.onPlace &&
    prev.onDisarm === next.onDisarm &&
    prev.deckId === next.deckId &&
    prev.shafts === next.shafts &&
    prev.onDeckJump === next.onDeckJump &&
    prev.passive === next.passive &&
    prev.roomLabels === next.roomLabels &&
    prev.editor === next.editor &&
    prev.outgoing === next.outgoing &&
    prev.fade === next.fade &&
    prev.onFadeDone === next.onFadeDone &&
    overlayContentKey(prev.overlay) === overlayContentKey(next.overlay) &&
    sameRecord(prev.roomVisibility, next.roomVisibility) &&
    sameRecord(prev.doorStatus, next.doorStatus)
  );
}

/**
 * The Canvas children. Nothing that changes with a tap or a camera move is a prop here, and it is memoised on
 * content, so opening a POI card never re-renders it and the bloom pass is not rebuilt.
 */
const EncounterCanvasContent = memo(function EncounterCanvasContent({
  model,
  rooms,
  mapIdentity,
  viewer,
  roomVisibility,
  doorStatus,
  overlay,
  ventsVisible,
  rotationOffset,
  currentDeckId,
  floorY,
  store,
  lookups,
  allowDoorPick,
  allowRoomPick,
  tokens,
  onTokenMove,
  dragLock,
  tokenHandleRef,
  viewKey,
  armed,
  onPlace,
  onDisarm,
  deckId,
  shafts,
  onDeckJump,
  passive,
  roomLabels,
  editor,
  outgoing,
  fade,
  onFadeDone,
}: EncounterCanvasContentProps) {
  // The yaw groups of the two decks, which the fade driver writes the opacity of (plan 12, D-09).
  const incomingRoot = useRef<THREE.Group | null>(null);
  const outgoingRoot = useRef<THREE.Group | null>(null);
  return (
    <>
      <EncounterScene
        model={model}
        viewer={viewer}
        roomVisibility={roomVisibility}
        doorStatus={doorStatus}
        rooms={rooms}
        mapIdentity={mapIdentity}
        rotationOffset={rotationOffset}
        currentDeckId={currentDeckId}
        rootRef={incomingRoot}
      >
        {(ctx) => (
          <SceneLayers
            ctx={ctx}
            model={model}
            rooms={rooms}
            viewer={viewer}
            roomVisibility={roomVisibility}
            doorStatus={doorStatus}
            overlay={overlay}
            ventsVisible={ventsVisible}
            floorY={floorY}
            store={store}
            lookups={lookups}
            allowDoorPick={allowDoorPick}
            allowRoomPick={allowRoomPick}
            tokens={tokens}
            onTokenMove={onTokenMove}
            dragLock={dragLock}
            tokenHandleRef={tokenHandleRef}
            viewKey={viewKey}
            armed={armed}
            onPlace={onPlace}
            onDisarm={onDisarm}
            deckId={deckId}
            shafts={shafts}
            onDeckJump={onDeckJump}
            passive={passive}
            roomLabels={roomLabels}
            editor={editor}
          />
        )}
      </EncounterScene>
      {outgoing && (
        <EncounterScene
          key={`outgoing|${outgoing.deckId}`}
          model={outgoing.model}
          viewer={viewer}
          roomVisibility={outgoing.roomVisibility}
          doorStatus={outgoing.doorStatus}
          rooms={outgoing.rooms}
          mapIdentity={`${outgoing.mapIdentity ?? ''}|${outgoing.deckId}`}
          rotationOffset={rotationOffset}
          currentDeckId={currentDeckId}
          rootRef={outgoingRoot}
        >
          {(ctx) => <PassiveLayers ctx={ctx} snapshot={outgoing} viewer={viewer} />}
        </EncounterScene>
      )}
      {fade && outgoing && <DeckFadeDriver fade={fade} incomingRoot={incomingRoot} outgoingRoot={outgoingRoot} onDone={onFadeDone} />}
    </>
  );
}, sameCanvasContent);

// ---------------------------------------------------------------------------------------------------------------------
// The DOM overlay
// ---------------------------------------------------------------------------------------------------------------------

interface OverlayHostProps {
  store: SelectionStore;
  lookups: AnchorLookups;
  rigRef: RefObject<CameraRigHandle | null>;
  doorStatus: DoorStatusState;
  projection: ViewProjection;
  ventsVisible: boolean;
  onDoorStatusChange?: (doorId: string, status: DoorStatus) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
  /** GM only: present only on a roomsAllowed surface, together with the room list and the live visibility. */
  onRoomToggle?: (roomId: string, visible: boolean) => void;
  rooms: readonly RoomLookup[];
  roomVisibility?: RoomVisibilityState;
  /** The token the viewer may open a card for; absent without tokens (Phase 40 plan 10, D-07, D-08). */
  tokenLookup?: (id: string) => TokenData | undefined;
  /** GM only, and only on an isGM surface: a stray callback on a player surface never reaches here (D-16). */
  onTokenStatusToggle?: (id: string, status: TokenStatus) => void;
  onTokenRemove?: (id: string) => void;
  /** Armed placement, GM only: the hint and CANCEL PLACE (Phase 40 plan 10, D-04). */
  placement?: { armed: ArmedToken | null; onCancel: () => void };
  /** The GM empty-state line; null for a player and whenever the rule says no. */
  emptyLine?: string | null;
  /** Phase 41, opt in: the local camera-mode control and its RESET VIEW (see `HologramCameraOptions`). */
  localMode?: boolean;
  localDiverged?: boolean;
  /** Phase 42: the editor caption line (`editor.caption`); absent on every other surface. */
  caption?: string;
  /** Runs after the rig reset when RESET VIEW is pressed. */
  onAfterReset?: () => void;
}

/** Reads the lookups from their store, so a POI rebuild re-renders this DOM and never the canvas children. */
function OverlayHost({ store, lookups, rigRef, doorStatus, onAfterReset, ...ui }: OverlayHostProps) {
  const { pois, doors } = useSyncExternalStore(lookups.subscribe, lookups.getSnapshot, lookups.getSnapshot);
  const onReset = useCallback(() => {
    rigRef.current?.resetView();
    onAfterReset?.();
  }, [rigRef, onAfterReset]);

  // A POI card whose POI left the drawn set (its room was hidden) closes instead of waiting to reappear.
  useEffect(() => {
    const selection = store.getSnapshot().selection;
    if (selection?.kind === 'poi' && pois.length > 0 && !pois.some((poi) => poi.id === selection.id)) store.select(null);
  }, [pois, store]);

  return <EncounterOverlayUi store={store} poiAnchors={pois} doors={doors} doorStatus={doorStatus} onReset={onReset} {...ui} />;
}

// ---------------------------------------------------------------------------------------------------------------------
// The composition
// ---------------------------------------------------------------------------------------------------------------------

function sameFollow(a?: FollowPose | null, b?: FollowPose | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.zoom === b.zoom &&
    a.viewHeight === b.viewHeight &&
    a.position.every((v, i) => v === b.position[i]) &&
    a.target.every((v, i) => v === b.target[i])
  );
}

function sameHologram(prev: EncounterHologramProps, next: EncounterHologramProps): boolean {
  return (
    prev.model.key === next.model.key &&
    prev.model.rotationDeg === next.model.rotationDeg &&
    prev.deckId === next.deckId &&
    prev.mapIdentity === next.mapIdentity &&
    prev.orientation.projection === next.orientation.projection &&
    prev.orientation.rotationOffset === next.orientation.rotationOffset &&
    prev.ventsVisible === next.ventsVisible &&
    prev.label === next.label &&
    prev.currentDeckId === next.currentDeckId &&
    prev.isGM === next.isGM &&
    prev.onDoorStatusChange === next.onDoorStatusChange &&
    prev.onVentsToggle === next.onVentsToggle &&
    prev.onProjectionChange === next.onProjectionChange &&
    prev.onRotate === next.onRotate &&
    prev.onRoomToggle === next.onRoomToggle &&
    prev.passive === next.passive &&
    prev.roomLabels === next.roomLabels &&
    prev.editor === next.editor &&
    prev.camera?.twist === next.camera?.twist &&
    prev.camera?.panOnly === next.camera?.panOnly &&
    prev.camera?.localMode === next.camera?.localMode &&
    prev.camera?.localDiverged === next.camera?.localDiverged &&
    prev.camera?.onReset === next.camera?.onReset &&
    prev.camera?.resetToken === next.camera?.resetToken &&
    prev.camera?.onPoseReport === next.camera?.onPoseReport &&
    sameFollow(prev.camera?.followPose, next.camera?.followPose) &&
    prev.canvas?.transparent === next.canvas?.transparent &&
    prev.canvas?.onContextLost === next.canvas?.onContextLost &&
    prev.canvas?.onRenderError === next.canvas?.onRenderError &&
    prev.tokens?.onMove === next.tokens?.onMove &&
    prev.tokens?.onStatusToggle === next.tokens?.onStatusToggle &&
    prev.tokens?.onRemove === next.tokens?.onRemove &&
    prev.tokens?.onPlace === next.tokens?.onPlace &&
    prev.tokens?.onDisarm === next.tokens?.onDisarm &&
    sameArmed(prev.tokens?.armed, next.tokens?.armed) &&
    prev.shafts?.onDeckJump === next.shafts?.onDeckJump &&
    shaftInputKey(prev.shafts?.input) === shaftInputKey(next.shafts?.input) &&
    (prev.tokens === undefined) === (next.tokens === undefined) &&
    tokenContentKey(prev.tokens?.tokens) === tokenContentKey(next.tokens?.tokens) &&
    overlayContentKey(prev.overlay) === overlayContentKey(next.overlay) &&
    roomsKeyOf(prev.rooms) === roomsKeyOf(next.rooms) &&
    sameRecord(prev.roomVisibility, next.roomVisibility) &&
    sameRecord(prev.doorStatus, next.doorStatus)
  );
}

/** Memoized on content: consoles re-render every few seconds (polling) with fresh objects. */
export const EncounterHologram = memo(function EncounterHologram({
  model,
  rooms,
  deckId,
  mapIdentity,
  orientation,
  overlay,
  ventsVisible,
  label,
  roomVisibility,
  doorStatus,
  currentDeckId,
  isGM,
  onDoorStatusChange,
  onVentsToggle,
  onProjectionChange,
  onRotate,
  onRoomToggle,
  tokens,
  shafts,
  passive = false,
  roomLabels = true,
  camera,
  canvas,
  editor,
}: EncounterHologramProps) {
  const mode = cameraModeFor(orientation.projection);
  const yawDeg = orientation.rotationOffset;
  const viewer = isGM ? 'gm' : 'player';
  // Doors can be selected (and the door menu mounted) only when the surface can change their status.
  const doorsAllowed = onDoorStatusChange !== undefined;

  // Rooms can be selected (and the room card mounted) only on a GM surface that can change their visibility. The
  // isGM term is a second line of defence: a stray callback on a player surface is never honoured (T-39-41).
  const roomsAllowed = isGM && onRoomToggle !== undefined;

  // A token card (read-only for a player, D-07) can open only on a surface that has tokens to show.
  const tokensAllowed = tokens !== undefined;

  const store = useMemo(
    () => createSelectionStore({ doorsAllowed, roomsAllowed, tokensAllowed }),
    [doorsAllowed, roomsAllowed, tokensAllowed],
  );
  const lookups = useMemo(createAnchorLookups, []);
  const rigRef = useRef<CameraRigHandle | null>(null);
  // One lock per hologram: the drag layer takes it from a token press, the rig switches the controls off (D-01).
  const dragLock = useMemo(createDragLock, []);
  const tokenHandleRef = useRef<TokenContentHandle | null>(null);
  const viewKey = dragViewKey(mode, yawDeg, deckId);

  // A new deck is a new selection space.
  useEffect(() => {
    store.select(null);
  }, [deckId, store]);

  // The room card does not survive a projection change or a ship rotation.
  useEffect(() => {
    if (store.getSnapshot().selection?.kind === 'room') store.select(null);
  }, [mode, yawDeg, store]);

  const onPoseDiverged = useCallback((diverged: boolean) => store.setDiverged(diverged), [store]);

  // The local pose store and the wire values a saved pose must match (plan 12, D-13, D-14). The deck is a wire value
  // of the saved pose but not of the shared key: a deck switch keeps the camera (D-19).
  const poseStorage = useMemo(sessionStorageOrNull, []);
  const slug = mapIdentity ?? '';
  const projection = orientation.projection;
  const poseContext = useMemo(
    () => ({ storage: poseStorage, wire: { slug, projection, rotationOffset: yawDeg, deckId } }),
    [poseStorage, slug, projection, yawDeg, deckId],
  );

  // The footprint after the ship root turns, so the rest pose frames what is on screen.
  const extent = useMemo(
    () => rotatedExtent(sceneExtent(model), model.rotationDeg + yawDeg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model.key, model.rotationDeg, yawDeg],
  );
  const floorY = useMemo(
    () => sceneFloorY(model),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model.key],
  );

  // The reveal hook and the label layer keep the same room list between polls.
  const roomsKey = `${deckId}|${model.key}|${roomsKeyOf(rooms)}`;
  const stableRooms = useMemo(
    () => rooms,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomsKey],
  );

  // What the room card can name: ids and names only, and nothing at all unless rooms are allowed (T-39-45).
  const overlayRooms = useMemo<readonly RoomLookup[]>(
    () => (roomsAllowed ? stableRooms.map((room) => ({ id: room.id, name: room.name })) : NO_ROOM_LOOKUPS),
    [roomsAllowed, stableRooms],
  );

  // The token content as one stable value: a poll or an SSE push that carries identical tokens keeps the same
  // object, so the memoised canvas subtree is not re-rendered and the bloom pass is not rebuilt (D-15).
  const tokenKey = tokens ? tokenContentKey(tokens.tokens) : null;
  const stableTokens = useMemo<TokenState | undefined>(
    () => (tokens ? tokens.tokens : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tokenKey],
  );

  // The card lookup: a token the viewer is not shown (a hidden room, the hidden status) has no card, and an open
  // card for one closes (D-08). Own keys only, so an id like `constructor` is never a token.
  const tokenLookup = useMemo<((id: string) => TokenData | undefined) | undefined>(() => {
    if (!stableTokens) return undefined;
    return (id) => {
      if (!Object.prototype.hasOwnProperty.call(stableTokens, id)) return undefined;
      const token = stableTokens[id];
      return token && tokenVisibleTo(token, roomVisibility, viewer).visible ? token : undefined;
    };
  }, [stableTokens, roomVisibility, viewer]);

  // The card controls are GM-only: a stray status or remove callback on a player surface is never honoured (D-16).
  // The surface callbacks pass unchanged, so the GM mutation gate stays the one gate.
  const onTokenStatusToggle = isGM ? tokens?.onStatusToggle : undefined;
  const onTokenRemove = isGM ? tokens?.onRemove : undefined;

  // Armed placement is GM only (D-16): it needs an isGM surface, an armed palette token and the place callback. A
  // player surface can never turn it on, whatever its surface object carries.
  const armedToken = tokens?.armed ?? null;
  const placementOn = isGM && armedToken !== null && tokens?.onPlace !== undefined;
  const armedKey = armedToken ? `${armedToken.type}|${armedToken.name}|${armedToken.imageUrl}` : '';
  const stableArmed = useMemo<ArmedToken | undefined>(
    () => (placementOn && armedToken ? armedToken : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placementOn, armedKey],
  );
  const onDisarm = tokens?.onDisarm;
  const placement = useMemo(
    () => (stableArmed ? { armed: stableArmed, onCancel: onDisarm ?? NO_DISARM } : undefined),
    [stableArmed, onDisarm],
  );
  // The shaft stub input as one stable value: a poll that carries identical shafts keeps the same object, so the
  // memoised canvas subtree is not re-rendered (D-15). An input built for another deck than the one drawn is
  // stale and draws nothing. The jump callback exists for a GM viewer only (D-18, T-40-36).
  const shaftKey = shafts && shafts.input.activeDeckId === deckId ? shaftInputKey(shafts.input) : null;
  const stableShafts = useMemo<ShaftSourceInput | undefined>(
    () => (shaftKey !== null && shafts ? shafts.input : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shaftKey],
  );
  const onDeckJump = isGM && stableShafts ? shafts?.onDeckJump : undefined;

  // The deck crossfade (plan 12, D-09): the snapshot is what this render draws for the deck on screen, so when the
  // wire moves to another deck the old one keeps its own tokens and props for the 400 ms it fades out.
  const snapshot: DeckSnapshot = {
    deckId,
    mapIdentity,
    model,
    rooms: stableRooms,
    overlay,
    tokens: stableTokens,
    ventsVisible,
    roomVisibility: roomVisibility ?? NO_VISIBILITY,
    doorStatus: doorStatus ?? NO_DOOR_STATUS,
  };
  const { outgoing, fade, onDone: onFadeDone } = useDeckFade({ deckId, snapshot, reducedMotion: prefersReducedMotion() });

  // The context guard object is stable by callback, so a re-rendering parent never re-renders the canvas children.
  const onContextLost = canvas?.onContextLost;
  const contextGuard = useMemo(() => (onContextLost ? { onLost: onContextLost } : undefined), [onContextLost]);
  // A reset token joins the shared key: a change snaps the camera to the shared pose and clears the stored pose (D-06).
  const resetToken = camera?.resetToken;
  const sharedKey = resetToken ? `${mode}|${yawDeg}|${resetToken}` : `${mode}|${yawDeg}`;

  // Zero revealed rooms for a player: the empty canvas plus the empty state (UI-SPEC).

  return (
    <HologramCanvas
      resetKey={`${model.key}|${deckId}`}
      label={label}
      isGM={isGM}
      gmHint={GM_HOLOGRAM_HINT}
      transparent={canvas?.transparent}
      contextGuard={contextGuard}
      onRenderError={canvas?.onRenderError}
      phoneBudget
      cameraRig={
        <CameraRig
          ref={rigRef}
          mode={mode}
          extent={extent}
          floorY={floorY}
          sharedKey={sharedKey}
          onPoseDiverged={onPoseDiverged}
          dragLock={dragLock}
          pose={poseContext}
          twist={camera?.twist}
          panOnly={camera?.panOnly}
          onPoseReport={camera?.onPoseReport}
          followPose={camera?.followPose}
        />
      }
      overlay={
        <OverlayHost
          store={store}
          lookups={lookups}
          rigRef={rigRef}
          doorStatus={doorStatus ?? NO_DOOR_STATUS}
          projection={orientation.projection}
          ventsVisible={ventsVisible}
          onDoorStatusChange={onDoorStatusChange}
          onVentsToggle={onVentsToggle}
          onProjectionChange={onProjectionChange}
          onRotate={onRotate}
          onRoomToggle={roomsAllowed ? onRoomToggle : undefined}
          rooms={overlayRooms}
          roomVisibility={roomsAllowed ? (roomVisibility ?? NO_VISIBILITY) : undefined}
          tokenLookup={tokenLookup}
          onTokenStatusToggle={onTokenStatusToggle}
          onTokenRemove={onTokenRemove}
          placement={placement}
          localMode={camera?.localMode}
          localDiverged={camera?.localDiverged}
          caption={editor?.caption}
          onAfterReset={camera?.onReset}
        />
      }
    >
      <EncounterCanvasContent
        model={model}
        rooms={stableRooms}
        mapIdentity={`${mapIdentity ?? ''}|${deckId}`}
        viewer={viewer}
        roomVisibility={roomVisibility ?? NO_VISIBILITY}
        doorStatus={doorStatus ?? NO_DOOR_STATUS}
        overlay={overlay}
        ventsVisible={ventsVisible}
        rotationOffset={yawDeg}
        currentDeckId={currentDeckId}
        floorY={floorY}
        store={store}
        lookups={lookups}
        allowDoorPick={doorsAllowed}
        allowRoomPick={roomsAllowed}
        tokens={stableTokens}
        onTokenMove={tokens?.onMove}
        dragLock={dragLock}
        tokenHandleRef={tokenHandleRef}
        viewKey={viewKey}
        armed={stableArmed}
        onPlace={stableArmed ? tokens?.onPlace : undefined}
        onDisarm={stableArmed ? onDisarm : undefined}
        deckId={deckId}
        shafts={stableShafts}
        onDeckJump={onDeckJump}
        passive={passive}
        roomLabels={roomLabels}
        editor={editor}
        outgoing={outgoing}
        fade={fade}
        onFadeDone={onFadeDone}
      />
    </HologramCanvas>
  );
}, sameHologram);
