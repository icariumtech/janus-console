/**
 * DoorMenu - GM door status menu over the 3D encounter canvas (Phase 39 plan 11, D-09, VIEW-04).
 *
 * This is an approved exception to the CLAUDE.md panel rule (user decision, 2026-12-07): it uses
 * bespoke chrome (12 px chamfer by clip-path, 1 px border, own background) instead of
 * DashboardPanel or CompactPanel, because the rows need 14 px text and 44 px touch height for
 * phone legibility (VIEW-08) while CompactPanel text is 11 to 13 px.
 *
 * The menu is the only UI that can change world state, so it renders nothing without a GM
 * onSelect: a player display that is given no callback never shows it (T-39-24). Rows come
 * from DOOR_STATUSES and the row colour from styleFor, so a status outside the list can never
 * be sent and the menu agrees with the door (T-39-25, UI-SPEC Open Item 12).
 */
import { useEffect, useRef } from 'react';
import { DOOR_STATUSES, type DoorStatus } from '@/types/encounterMap';
import { styleFor } from '@/components/domain/hologram/hologramStyle';
import { placeFloating, type Point, type Size } from '../camera/floatingPlacement';
import { ChamferEdges } from './ChamferEdges';
import { CHAMFER_CLIP_PATH, FLOATING_FONT_FAMILY, useMeasuredSize } from './floatingChrome';

export const DOOR_MENU_MIN_WIDTH_PX = 160;
export const DOOR_MENU_ROW_HEIGHT_PX = 44;
const TITLE_HEIGHT_PX = 28;
const MENU_PADDING_PX = 8;
const ROW_GAP_PX = 4;
/** Extra bottom padding keeps the last button clear of the chamfered bottom-right corner. */
const MENU_BOTTOM_EXTRA_PX = 8;

/** Menu height from its rows, used before the first measure. */
const FALLBACK_SIZE: Size = {
  width: DOOR_MENU_MIN_WIDTH_PX,
  height:
    TITLE_HEIGHT_PX +
    DOOR_STATUSES.length * DOOR_MENU_ROW_HEIGHT_PX +
    DOOR_STATUSES.length * ROW_GAP_PX +
    MENU_PADDING_PX * 2 +
    MENU_BOTTOM_EXTRA_PX,
};

/** Rendered colour of a door in `status`, the same source the scene uses. */
function statusColor(doorId: string, status: DoorStatus): string | undefined {
  return styleFor({ janus_type: 'door', door_id: doorId, door_type: 'standard' }, { [doorId]: status })?.color;
}

interface DoorMenuProps {
  doorId: string;
  currentStatus: DoorStatus;
  /** Anchor point in CSS px of the canvas. */
  anchor: Point;
  viewport: Size;
  /** GM write path; without it the menu renders nothing. */
  onSelect?: (status: DoorStatus) => void;
  onClose(): void;
}

export function DoorMenu({ doorId, currentStatus, anchor, viewport, onSelect, onClose }: DoorMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useMeasuredSize(ref, FALLBACK_SIZE, [doorId, viewport.width, viewport.height]);
  const placement = placeFloating(anchor, size, viewport, 'menu');
  const enabled = onSelect !== undefined;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onOutside = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    // Attach after a zero timeout so the tap that opened the menu does not close it.
    const timer = setTimeout(() => document.addEventListener('pointerdown', onOutside), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [enabled, onClose]);

  if (!onSelect) return null;

  return (
    <div
      ref={ref}
      data-door-menu
      role="menu"
      style={{
        position: 'absolute',
        left: `${Math.round(placement.x)}px`,
        top: `${Math.round(placement.y)}px`,
        minWidth: `${DOOR_MENU_MIN_WIDTH_PX}px`,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: `${ROW_GAP_PX}px`,
        padding: `${MENU_PADDING_PX}px ${MENU_PADDING_PX}px ${MENU_PADDING_PX + MENU_BOTTOM_EXTRA_PX}px`,
        background: '#0f1515',
        border: '1px solid #4a6b6b',
        clipPath: CHAMFER_CLIP_PATH,
        fontFamily: FLOATING_FONT_FAMILY,
        fontSize: '14px',
        pointerEvents: 'auto',
        zIndex: 100,
      }}
    >
      <ChamferEdges color="#4a6b6b" />
      <div
        style={{
          color: '#7ab8b8',
          fontSize: '12px',
          lineHeight: 1.2,
          textTransform: 'uppercase',
          letterSpacing: '1px',
          minHeight: `${TITLE_HEIGHT_PX}px`,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        SET DOOR STATUS
      </div>
      {DOOR_STATUSES.map((status) => {
        const color = statusColor(doorId, status) ?? '#7ab8b8';
        const current = status === currentStatus;
        return (
          <button
            key={status}
            role="menuitem"
            onClick={() => {
              onSelect(status);
              onClose();
            }}
            style={{
              minHeight: `${DOOR_MENU_ROW_HEIGHT_PX}px`,
              background: current ? color : 'transparent',
              border: `1px solid ${color}`,
              color: current ? '#0a0a0a' : color,
              fontFamily: FLOATING_FONT_FAMILY,
              fontSize: '14px',
              fontWeight: 400,
              lineHeight: 1.2,
              textTransform: 'uppercase',
              letterSpacing: '1px',
              cursor: 'pointer',
              padding: '8px 16px',
              textAlign: 'center',
            }}
          >
            {status}
          </button>
        );
      })}
    </div>
  );
}
