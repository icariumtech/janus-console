/**
 * EncounterOverlayUi - the DOM layer over the 3D encounter canvas (Phase 39 plan 15, D-02, D-09, D-11,
 * VIEW-01 to VIEW-05, T-39-32).
 *
 * It goes in HologramCanvas's overlay slot and reads the selection store with useSyncExternalStore, so a
 * tap changes this DOM and never re-renders the Canvas children (the bloom pass is not rebuilt).
 * It mounts only what its callbacks allow: a player surface passes none of the GM callbacks and gets
 * RESET VIEW (when the pose diverged), the POI card and the empty state, nothing that writes world state.
 *
 * The container has pointer-events none so the canvas keeps its touches; the controls, card and menu set
 * pointer-events auto themselves. Authored strings render as React text children only.
 *
 * Lookups are structural ({ id, poi } and { id, status }): a PoiAnchor or DoorAnchor from the scene
 * builders is assignable and this module imports neither.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import type { DoorStatus, PoiData } from '@/types/encounterMap';
import type { RotateDelta, ViewProjection } from '@/components/domain/encounter/geometry/viewOrientation';
import type { Size } from '../camera/floatingPlacement';
import { FLOATING_FONT_FAMILY } from './floatingChrome';
import { DoorMenu } from './DoorMenu';
import { PoiCard } from './PoiCard';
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

export const EMPTY_HEADING = 'NO SCHEMATIC REVEALED';
export const EMPTY_BODY = 'The GM has not revealed any rooms on this deck yet.';

export interface EncounterOverlayUiProps {
  store: SelectionStore;
  poiAnchors: readonly PoiLookup[];
  doors: readonly DoorLookup[];
  /** Live door statuses by door id; wins over the status in `doors`. */
  doorStatus?: Readonly<Record<string, DoorStatus>>;
  /** Player with zero revealed rooms on a deck that has rooms. */
  emptyState: boolean;
  projection: ViewProjection;
  ventsVisible?: boolean;
  onReset: () => void;
  /** GM callbacks: a control exists only for the callback supplied. */
  onDoorStatusChange?: (doorId: string, status: DoorStatus) => void;
  onVentsToggle?: (next: boolean) => void;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
}

const CONTAINER_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  overflow: 'hidden',
};

const EMPTY_STYLE: CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  transform: 'translate(-50%, -50%)',
  maxWidth: 'min(90%, 480px)',
  textAlign: 'center',
  fontFamily: FLOATING_FONT_FAMILY,
  fontSize: '14px',
  pointerEvents: 'none',
};

const EMPTY_HEADING_STYLE: CSSProperties = {
  color: '#4a6b6b',
  fontSize: '16px',
  fontWeight: 700,
  lineHeight: 1.2,
  textTransform: 'uppercase',
  letterSpacing: '1px',
};

const EMPTY_BODY_STYLE: CSSProperties = {
  color: '#7ab8b8',
  fontSize: '14px',
  fontWeight: 400,
  lineHeight: 1.5,
  marginTop: '8px',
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
  emptyState,
  projection,
  ventsVisible = false,
  onReset,
  onDoorStatusChange,
  onVentsToggle,
  onProjectionChange,
  onRotate,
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

  const handleVents = useCallback(() => onVentsToggle?.(!ventsVisible), [onVentsToggle, ventsVisible]);

  const poi = selection?.kind === 'poi' ? poiAnchors.find((p) => p.id === selection.id)?.poi : undefined;
  const doorId = selection?.kind === 'door' ? selection.id : undefined;
  const doorCurrent = doorId !== undefined ? (doorStatus?.[doorId] ?? doors.find((d) => d.id === doorId)?.status) : undefined;
  const point = anchor && anchor.visible ? { x: anchor.x, y: anchor.y } : null;

  return (
    <div ref={containerRef} data-encounter-overlay style={CONTAINER_STYLE}>
      <ViewControls
        projection={projection}
        showReset={diverged}
        ventsVisible={ventsVisible}
        onReset={onReset}
        onProjectionChange={onProjectionChange}
        onRotate={onRotate}
        onVentsToggle={onVentsToggle ? handleVents : undefined}
      />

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

      {emptyState && (
        <div role="status" style={EMPTY_STYLE}>
          <div data-empty-heading style={EMPTY_HEADING_STYLE}>
            {EMPTY_HEADING}
          </div>
          <div data-empty-body style={EMPTY_BODY_STYLE}>
            {EMPTY_BODY}
          </div>
        </div>
      )}
    </div>
  );
}
