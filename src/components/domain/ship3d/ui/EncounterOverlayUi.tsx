/**
 * EncounterOverlayUi - the DOM layer over the 3D encounter canvas (Phase 39 plan 15, D-02, D-09, D-11,
 * VIEW-01 to VIEW-05, T-39-32).
 *
 * It goes in HologramCanvas's overlay slot and reads the selection store with useSyncExternalStore, so a
 * tap changes this DOM and never re-renders the Canvas children (the bloom pass is not rebuilt).
 * It mounts only what its callbacks allow: a player surface passes none of the GM callbacks and gets
 * RESET VIEW (when the pose diverged), the POI card nothing that writes world state.
 * The room card (plan 17) is the same: it mounts only for a supplied onRoomToggle.
 * The token card (Phase 40 plan 07) mounts only for a supplied tokenLookup and is read-only unless both token
 * callbacks are supplied; the placement hint, CANCEL PLACE and the empty-state line show only for their props.
 *
 * The container has pointer-events none so the canvas keeps its touches; the controls, card and menu set
 * pointer-events auto themselves. Authored strings render as React text children only.
 *
 * Lookups are structural ({ id, poi } and { id, status }): a PoiAnchor or DoorAnchor from the scene
 * builders is assignable and this module imports neither.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import type { DoorStatus, PoiData, RoomVisibilityState, TokenData, TokenStatus } from '@/types/encounterMap';
import type { RotateDelta, ViewProjection } from '@/components/domain/encounter/geometry/viewOrientation';
import type { Size } from '../camera/floatingPlacement';
import { buildCardModel } from '../tokens/tokenCard';
import { placementHint, type ArmedToken } from '../tokens/tokenPlacement';
import { DoorMenu } from './DoorMenu';
import { PoiCard } from './PoiCard';
import { RoomCard } from './RoomCard';
import { TokenCard } from './TokenCard';
import { ViewControls } from './ViewControls';
import type { SelectionStore } from './selectionStore';

export interface PoiLookup {
  id: string;
  poi: PoiData;
}

export interface DoorLookup {
  id: string;
  status: DoorStatus;
}

export interface RoomLookup {
  id: string;
  name: string;
}

export interface EncounterOverlayUiProps {
  store: SelectionStore;
  poiAnchors: readonly PoiLookup[];
  doors: readonly DoorLookup[];
  /** Live door statuses by door id; wins over the status in `doors`. */
  doorStatus?: Readonly<Record<string, DoorStatus>>;
  projection: ViewProjection;
  ventsVisible?: boolean;
  onReset: () => void;
  /** GM callbacks: a control exists only for the callback supplied. */
  onDoorStatusChange?: (doorId: string, status: DoorStatus) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
  /** GM only: the room card exists only for a supplied callback (T-39-41). Players pass none. */
  onRoomToggle?: (roomId: string, visible: boolean) => void;
  /** Rooms the card can show (GM only); a player surface passes an empty list. */
  rooms?: readonly RoomLookup[];
  /** Live room visibility; a room is revealed unless its entry is false. */
  roomVisibility?: RoomVisibilityState;
  /**
   * Token card (Phase 40 plan 07, D-07). The card exists only for a supplied lookup. It carries controls only
   * when BOTH token callbacks are supplied (GM); a player surface passes neither and gets a read-only card
   * (D-16, T-40-23).
   */
  tokenLookup?: (id: string) => TokenData | undefined;
  onTokenStatusToggle?: (id: string, status: TokenStatus) => void;
  onTokenRemove?: (id: string) => void;
  /** Armed placement (GM, D-04): the hint and CANCEL PLACE show only while `armed` is set. */
  placement?: { armed: ArmedToken | null; onCancel: () => void };
  /** GM empty-state line; the caller decides when it applies. Hidden while placement is armed. */
  emptyLine?: string | null;
  /**
   * Surface options (Phase 41, opt in). `localMode`: the camera-mode control changes this display only, so its title
   * drops the (players follow) note. `localDiverged`: the local camera mode differs from the shared view, so RESET
   * VIEW shows even when the pose store has not diverged.
   */
  localMode?: boolean;
  localDiverged?: boolean;
  /** Editor caption (Phase 42, UI-7): a quiet non-interactive line at the top-left. Absent or empty: none. */
  caption?: string;
}

/** The editor caption: top-left, 16 px inset, 12 px, dimmer than the controls, never hit-tested. */
const CAPTION_STYLE: CSSProperties = {
  position: 'absolute',
  top: '16px',
  left: '16px',
  color: '#7ab8b8',
  opacity: 0.7,
  fontFamily: "'Cascadia Code', 'Courier New', monospace",
  fontSize: '12px',
  lineHeight: 1.2,
  letterSpacing: '1px',
  textTransform: 'uppercase',
  pointerEvents: 'none',
};

/** Bottom-centre slot of the placement hint, 64 px up so it sits above the centred view controls. */
const HINT_STYLE: CSSProperties = {
  position: 'absolute',
  left: '50%',
  bottom: '64px',
  transform: 'translateX(-50%)',
  maxWidth: 'calc(100% - 32px)',
  textAlign: 'center',
  color: '#7ab8b8',
  fontFamily: "'Cascadia Code', 'Courier New', monospace",
  fontSize: '12px',
  lineHeight: 1.2,
  letterSpacing: '1px',
  textTransform: 'uppercase',
  pointerEvents: 'none',
};

const CONTAINER_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  overflow: 'hidden',
};

/** Size of the overlay container, falling back to the window where there is no layout (tests). */
function useViewportSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const next = rect.width > 0 && rect.height > 0 ? { width: rect.width, height: rect.height } : { width: window.innerWidth, height: window.innerHeight };
      setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export function EncounterOverlayUi({
  store,
  poiAnchors,
  doors,
  doorStatus,
  projection,
  ventsVisible = false,
  onReset,
  onDoorStatusChange,
  onVentsToggle,
  onProjectionChange,
  onRotate,
  onRoomToggle,
  rooms,
  roomVisibility,
  tokenLookup,
  onTokenStatusToggle,
  onTokenRemove,
  placement,
  emptyLine,
  localMode,
  localDiverged,
  caption,
}: EncounterOverlayUiProps) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewport = useViewportSize(containerRef);
  const { selection, anchor, diverged } = snapshot;

  const close = useCallback(() => store.select(null), [store]);

  // D-11: the card and menu close when their anchor leaves the viewport.
  const anchorGone = anchor !== null && !anchor.visible;
  useEffect(() => {
    if (anchorGone) store.select(null);
  }, [anchorGone, store]);

  // Placement: Escape disarms (the picker and palette handle the other ways out).
  const armed = placement?.armed ?? null;
  const cancelPlace = placement?.onCancel;
  useEffect(() => {
    if (!armed || !cancelPlace) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelPlace();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [armed, cancelPlace]);

  const tokenId = selection?.kind === 'token' ? selection.id : undefined;
  const token = tokenId !== undefined ? tokenLookup?.(tokenId) : undefined;
  // A selected token that left the payload closes its card (the lookup is the source of truth).
  const tokenGone = tokenId !== undefined && tokenLookup !== undefined && token === undefined;
  useEffect(() => {
    if (tokenGone) store.select(null);
  }, [tokenGone, store]);
  // Controls need both callbacks: no half-editable card (T-40-23).
  const canEditToken = onTokenStatusToggle !== undefined && onTokenRemove !== undefined;
  const tokenModel = useMemo(
    () =>
      tokenId !== undefined && token
        ? buildCardModel({ id: tokenId, token, canEdit: canEditToken, removeArmedAtMs: null, nowMs: 0 })
        : null,
    [tokenId, token, canEditToken],
  );

  const handleVents = useCallback(() => onVentsToggle?.(!ventsVisible), [onVentsToggle, ventsVisible]);

  const poi = selection?.kind === 'poi' ? poiAnchors.find((p) => p.id === selection.id)?.poi : undefined;
  const doorId = selection?.kind === 'door' ? selection.id : undefined;
  const doorCurrent = doorId !== undefined ? (doorStatus?.[doorId] ?? doors.find((d) => d.id === doorId)?.status) : undefined;
  const roomId = selection?.kind === 'room' ? selection.id : undefined;
  const room = roomId !== undefined ? rooms?.find((r) => r.id === roomId) : undefined;
  const point = anchor && anchor.visible ? { x: anchor.x, y: anchor.y } : null;

  return (
    <div ref={containerRef} data-encounter-overlay style={CONTAINER_STYLE}>
      <ViewControls
        projection={projection}
        showReset={diverged || localDiverged === true}
        local={localMode === true}
        ventsVisible={ventsVisible}
        onReset={onReset}
        onProjectionChange={onProjectionChange}
        onRotate={onRotate}
        onVentsToggle={onVentsToggle ? handleVents : undefined}
        onCancelPlace={armed ? cancelPlace : undefined}
      />

      {typeof caption === 'string' && caption !== '' && (
        <div data-editor-caption style={CAPTION_STYLE}>
          {caption}
        </div>
      )}

      {armed ? (
        <div data-placement-hint style={HINT_STYLE}>
          {placementHint(armed)}
        </div>
      ) : (
        typeof emptyLine === 'string' &&
        emptyLine !== '' && (
          <div data-empty-deck-line style={HINT_STYLE}>
            {emptyLine}
          </div>
        )
      )}

      {poi && point && <PoiCard poi={poi} anchor={point} viewport={viewport} onClose={close} />}

      {doorId !== undefined && doorCurrent !== undefined && point && (
        <DoorMenu
          doorId={doorId}
          currentStatus={doorCurrent}
          anchor={point}
          viewport={viewport}
          onSelect={onDoorStatusChange ? (status) => onDoorStatusChange(doorId, status) : undefined}
          onClose={close}
        />
      )}

      {tokenModel && tokenId !== undefined && point && (
        <TokenCard
          key={tokenId}
          model={tokenModel}
          anchor={anchor}
          viewport={viewport}
          onToggleStatus={canEditToken ? (status) => onTokenStatusToggle?.(tokenId, status) : undefined}
          onRemove={
            canEditToken
              ? () => {
                  onTokenRemove?.(tokenId);
                  close();
                }
              : undefined
          }
          onClose={close}
        />
      )}

      {room && onRoomToggle && point && (
        <RoomCard
          key={room.id}
          roomId={room.id}
          name={room.name}
          visible={roomVisibility?.[room.id] !== false}
          anchor={point}
          viewport={viewport}
          onToggle={() => onRoomToggle(room.id, roomVisibility?.[room.id] === false)}
          onClose={close}
        />
      )}
    </div>
  );
}
