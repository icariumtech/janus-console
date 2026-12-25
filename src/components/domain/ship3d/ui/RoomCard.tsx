/**
 * RoomCard - GM select-then-confirm card for revealing or hiding a room over the 3D encounter canvas
 * (Phase 39 plan 17, U-01, U-02, D-09, D-11, T-39-41, T-39-43, T-39-44).
 *
 * This is covered by the 2026-12-07 approved exception to the CLAUDE.md panel rule (bespoke chrome: 12 px
 * chamfer by clip-path, 1 px border, own background, instead of DashboardPanel or CompactPanel, because the
 * button needs 14 px text and 44 px touch height), extended to the room card by the user's 2026-12-08
 * instruction to use the same chrome as PoiCard and DoorMenu.
 *
 * It is the only UI that can reveal or hide a room, so it renders nothing without a GM onToggle: a player
 * display that is given no callback never shows it (T-39-41). The pick that opened it changed nothing; only
 * the single button calls onToggle, once, and then the card closes. Escape, a pointer-down on a non-canvas
 * part of the page and the anchor leaving the viewport (the overlay's job) close it without a call. Canvas
 * taps belong to the picker, which reports null or the next room.
 *
 * The room name is authored text and renders as a React text child only (T-39-44).
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { placeFloating, type Point, type Size } from '../camera/floatingPlacement';
import { ChamferEdges } from './ChamferEdges';
import { CHAMFER_CLIP_PATH, FLOATING_FONT_FAMILY, useMeasuredSize } from './floatingChrome';

export const ROOM_CARD_MIN_WIDTH_PX = 160;
export const ROOM_CARD_BUTTON_HEIGHT_PX = 44;
const CARD_PADDING_PX = 8;
/** Extra bottom padding keeps the confirm button clear of the chamfered bottom-right corner. */
const CARD_BOTTOM_EXTRA_PX = 8;
const CARD_GAP_PX = 4;

/** Size assumed before the first measure. */
const FALLBACK_SIZE: Size = { width: ROOM_CARD_MIN_WIDTH_PX, height: 128 };

const NAME_STYLE: CSSProperties = {
  color: COLORS.textPrimary,
  fontSize: '16px',
  fontWeight: 700,
  lineHeight: 1.2,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
};

const STATE_STYLE: CSSProperties = {
  color: '#7ab8b8',
  fontSize: '14px',
  lineHeight: 1.5,
  textTransform: 'uppercase',
  letterSpacing: '1px',
};

const BUTTON_STYLE: CSSProperties = {
  minHeight: `${ROOM_CARD_BUTTON_HEIGHT_PX}px`,
  background: 'transparent',
  border: '1px solid #4a6b6b',
  color: '#7ab8b8',
  fontFamily: FLOATING_FONT_FAMILY,
  fontSize: '14px',
  fontWeight: 400,
  lineHeight: 1.2,
  textTransform: 'uppercase',
  letterSpacing: '1px',
  cursor: 'pointer',
  padding: '8px 16px',
  textAlign: 'center',
};

interface RoomCardProps {
  roomId: string;
  /** Authored room name; empty for a corridor, which shows the id instead. */
  name: string;
  /** True when the room is currently revealed to the players. */
  visible: boolean;
  /** Anchor point in CSS px of the canvas. */
  anchor: Point;
  viewport: Size;
  /** GM write path: called with no arguments, the caller closes over the room id and the negated state. */
  onToggle?: () => void;
  onClose(): void;
}

export function RoomCard({ roomId, name, visible, anchor, viewport, onToggle, onClose }: RoomCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useMeasuredSize(ref, FALLBACK_SIZE, [roomId, viewport.width, viewport.height]);
  const placement = placeFloating(anchor, size, viewport, 'menu');
  const enabled = onToggle !== undefined;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onOutside = (e: Event) => {
      const target = e.target;
      if (ref.current && target instanceof Node && ref.current.contains(target)) return;
      // Canvas taps belong to the picker, which reports null or the next room.
      if (target instanceof Element && target.closest('canvas')) return;
      onClose();
    };
    // Attach after a zero timeout so the tap that opened the card does not close it.
    const timer = setTimeout(() => document.addEventListener('pointerdown', onOutside), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [enabled, onClose]);

  if (!onToggle) return null;

  return (
    <div
      ref={ref}
      data-room-card
      role="dialog"
      style={{
        position: 'absolute',
        left: `${Math.round(placement.x)}px`,
        top: `${Math.round(placement.y)}px`,
        minWidth: `${ROOM_CARD_MIN_WIDTH_PX}px`,
        maxWidth: '260px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: `${CARD_GAP_PX}px`,
        padding: `${CARD_PADDING_PX}px ${CARD_PADDING_PX}px ${CARD_PADDING_PX + CARD_BOTTOM_EXTRA_PX}px`,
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
      <div data-room-name style={NAME_STYLE}>
        {name.trim() === '' ? roomId : name}
      </div>
      <div data-room-state style={STATE_STYLE}>
        {visible ? 'REVEALED' : 'HIDDEN'}
      </div>
      <button
        type="button"
        data-room-toggle
        onClick={() => {
          onToggle();
          onClose();
        }}
        style={BUTTON_STYLE}
      >
        {visible ? 'HIDE' : 'REVEAL'}
      </button>
    </div>
  );
}
