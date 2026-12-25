/**
 * PoiCard - floating POI card over the 3D encounter canvas (Phase 39 plan 11, D-11, VIEW-05).
 *
 * This is an approved exception to the CLAUDE.md panel rule (user decision, 2026-12-07): it uses
 * bespoke chrome (12 px chamfer by clip-path, 1 px border, own background) instead of
 * DashboardPanel or CompactPanel, because the card needs 16 px name and 14 px body text for
 * phone legibility (VIEW-08) while CompactPanel text is 11 to 13 px. It covers the POI card and
 * the door menu only.
 *
 * Authored strings (name, status, description) are rendered as React text children only
 * (T-39-23). The card closes on Escape and when its anchor leaves the viewport (D-11).
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import type { PoiData } from '@/types/encounterMap';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { anchorVisible, placeFloating, type Point, type Size } from '../camera/floatingPlacement';
import { ChamferEdges } from './ChamferEdges';
import { CHAMFER_CLIP_PATH, FLOATING_FONT_FAMILY, useMeasuredSize } from './floatingChrome';

/** Card width, inside the UI-SPEC 240 to 280 range. */
export const POI_CARD_WIDTH_PX = 260;
/** Card max height as a share of the viewport height. */
export const POI_CARD_MAX_HEIGHT_RATIO = 0.4;
/** Height assumed before the first measure. */
const FALLBACK_HEIGHT_PX = 120;

/** Border colour by POI type, the same mapping as the 2D PoiInfoPopup. */
export function poiBorderColor(type: PoiData['type']): string {
  switch (type) {
    case 'hazard':
      return COLORS.hazard;
    case 'objective':
      return COLORS.amber;
    case 'item':
      return COLORS.tealBright;
    default:
      return COLORS.teal;
  }
}

const NAME_STYLE: CSSProperties = {
  color: COLORS.textPrimary,
  fontSize: '16px',
  fontWeight: 700,
  lineHeight: 1.2,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  flexShrink: 0,
};

const STATUS_STYLE: CSSProperties = {
  fontSize: '14px',
  fontWeight: 400,
  lineHeight: 1.5,
  textTransform: 'uppercase',
  letterSpacing: '1px',
  flexShrink: 0,
};

const DESCRIPTION_STYLE: CSSProperties = {
  color: '#7ab8b8',
  fontSize: '14px',
  fontWeight: 400,
  lineHeight: 1.5,
  overflowY: 'auto',
  minHeight: 0,
};

interface PoiCardProps {
  poi: PoiData;
  /** Anchor point in CSS px of the canvas. */
  anchor: Point;
  viewport: Size;
  onClose(): void;
}

export function PoiCard({ poi, anchor, viewport, onClose }: PoiCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const maxHeight = viewport.height * POI_CARD_MAX_HEIGHT_RATIO;
  const size = useMeasuredSize(
    ref,
    { width: POI_CARD_WIDTH_PX, height: Math.min(FALLBACK_HEIGHT_PX, maxHeight) },
    [poi, viewport.width, viewport.height],
  );
  const placement = placeFloating(anchor, size, viewport, 'card');

  // Close when the anchor leaves the viewport (D-11).
  const visible = anchorVisible(anchor, viewport);
  useEffect(() => {
    if (!visible) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const borderColor = poiBorderColor(poi.type);

  return (
    <div
      ref={ref}
      data-poi-card
      style={{
        position: 'absolute',
        left: `${Math.round(placement.x)}px`,
        top: `${Math.round(placement.y)}px`,
        width: `${POI_CARD_WIDTH_PX}px`,
        maxHeight: `${maxHeight}px`,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        padding: '8px 16px',
        background: 'rgba(10, 10, 10, 0.97)',
        border: `1px solid ${borderColor}`,
        clipPath: CHAMFER_CLIP_PATH,
        fontFamily: FLOATING_FONT_FAMILY,
        fontSize: '14px',
        pointerEvents: 'auto',
        zIndex: 10,
      }}
    >
      <ChamferEdges color={borderColor} />
      <div data-poi-name style={NAME_STYLE}>
        {poi.name}
      </div>
      {poi.status && (
        <div
          data-poi-status
          style={{ ...STATUS_STYLE, color: poi.type === 'hazard' ? COLORS.hazard : COLORS.amber }}
        >
          {poi.status}
        </div>
      )}
      {poi.description && (
        <div data-poi-description style={DESCRIPTION_STYLE}>
          {poi.description}
        </div>
      )}
    </div>
  );
}
