/**
 * TokenCard - floating token card over the 3D encounter canvas (Phase 40 plan 07, D-07, TOKN-09).
 *
 * Built with the Phase 39 POI card technique, a plain DOM card positioned from the selection store's anchor
 * through placeFloating, not a drei `Html` per token (RESEARCH Conflict 7). Like the POI card and the door
 * menu it is an approved exception to the CLAUDE.md panel rule: bespoke chrome (12 px chamfer by clip-path,
 * 1 px border in the token type colour) because the card needs 16 px name and 14 px body text and 44 px rows
 * for touch legibility, which CompactPanel cannot give.
 *
 * Authored strings (the name) render as React text children only (T-40-22). The status rows and the remove
 * row exist only when the model carries them AND the matching callback is supplied, so a player card has no
 * control and no path to a GM callback (T-40-23). REMOVE TOKEN needs a second press inside 3 s (T-40-24).
 * The card closes on Escape and when its anchor leaves the viewport (D-07).
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TokenStatus } from '@/types/encounterMap';
import { anchorVisible, placeFloating, type Size } from '../camera/floatingPlacement';
import {
  CONFIRM_REMOVE_LABEL,
  REMOVE_CONFIRM_MS,
  pressRemove,
  type CardModel,
} from '../tokens/tokenCard';
import { ChamferEdges } from './ChamferEdges';
import { CHAMFER_CLIP_PATH, FLOATING_FONT_FAMILY, useMeasuredSize } from './floatingChrome';
import type { AnchorScreen } from './selectionStore';

/** Card width, inside the UI-SPEC 240 to 280 range (same as the POI card). */
export const TOKEN_CARD_WIDTH_PX = 260;
/** Card max height as a share of the viewport height. */
export const TOKEN_CARD_MAX_HEIGHT_RATIO = 0.4;
/** Touch height of every status row and the remove row. */
export const TOKEN_CARD_ROW_HEIGHT_PX = 44;
/** Height assumed before the first measure. */
const FALLBACK_HEIGHT_PX = 160;

const TEXT_COLOUR = '#7ab8b8';
const DARK = '#0a0a0a';
const HAZARD = '#8b5555';

/**
 * A shape beside each status name so colour is never the only cue (colour-blind rule); the shapes match the
 * glyphs drawn on the token.
 */
const STATUS_SHAPES: Record<string, string> = {
  wounded: '●', // dot
  dead: '✕', // cross
  panicked: '◌', // dashed ring
  stunned: '↯', // bolt
};

const NAME_STYLE: CSSProperties = {
  color: '#9a9a9a',
  fontSize: '16px',
  fontWeight: 700,
  lineHeight: 1.2,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  flexShrink: 0,
};

const BODY_STYLE: CSSProperties = {
  color: TEXT_COLOUR,
  fontSize: '14px',
  fontWeight: 400,
  lineHeight: 1.5,
  textTransform: 'uppercase',
  letterSpacing: '1px',
  flexShrink: 0,
};

const ROW_STYLE: CSSProperties = {
  minHeight: `${TOKEN_CARD_ROW_HEIGHT_PX}px`,
  fontFamily: FLOATING_FONT_FAMILY,
  fontSize: '14px',
  lineHeight: 1.2,
  textTransform: 'uppercase',
  letterSpacing: '1px',
  cursor: 'pointer',
  padding: '8px 16px',
  textAlign: 'center',
  flexShrink: 0,
};

export interface TokenCardProps {
  model: CardModel;
  /** Anchor in CSS px of the canvas; null renders nothing. */
  anchor: AnchorScreen | null;
  /** Size of the overlay; defaults to the window where the caller has none. */
  viewport?: Size;
  /** GM write path: status rows exist only with it. */
  onToggleStatus?: (status: TokenStatus) => void;
  /** GM write path: the remove row exists only with it. */
  onRemove?: () => void;
  onClose: () => void;
}

export function TokenCard({ model, anchor, viewport, onToggleStatus, onRemove, onClose }: TokenCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const view: Size = viewport ?? { width: window.innerWidth, height: window.innerHeight };
  const maxHeight = view.height * TOKEN_CARD_MAX_HEIGHT_RATIO;
  const size = useMeasuredSize(
    ref,
    { width: TOKEN_CARD_WIDTH_PX, height: Math.min(FALLBACK_HEIGHT_PX, maxHeight) },
    [model, view.width, view.height],
  );

  // When the remove row was armed; held here, the model stays pure and clock-free.
  const [armedAt, setArmedAt] = useState<number | null>(null);

  // A different token starts with a fresh remove row.
  useEffect(() => {
    setArmedAt(null);
  }, [model.id]);

  // Revert to REMOVE TOKEN after the confirm window; cleared on unmount.
  useEffect(() => {
    if (armedAt === null) return;
    const timer = setTimeout(() => setArmedAt(null), REMOVE_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [armedAt]);

  // Close when the anchor leaves the viewport (D-07).
  const gone = anchor !== null && (!anchor.visible || !anchorVisible(anchor, view));
  useEffect(() => {
    if (gone) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!anchor || gone) return null;

  const placement = placeFloating(anchor, size, view, 'card');
  const confirming = armedAt !== null;
  const showRows = model.rows !== null && onToggleStatus !== undefined;
  const showRemove = model.remove !== null && onRemove !== undefined;

  const handleRemove = () => {
    const press = pressRemove(armedAt, Date.now());
    setArmedAt(press.armedAtMs);
    if (press.action === 'remove') onRemove?.();
  };

  return (
    <div
      ref={ref}
      data-token-card
      style={{
        position: 'absolute',
        left: `${Math.round(placement.x)}px`,
        top: `${Math.round(placement.y)}px`,
        width: `${TOKEN_CARD_WIDTH_PX}px`,
        maxHeight: `${maxHeight}px`,
        // The chamfer SVGs sit 1px outside the padding box; without overflow-x hidden that spill adds a
        // scrollbar (white corner square, hover highlight). Thin teal scrollbar for tall cards only.
        overflowX: 'hidden',
        overflowY: 'auto',
        scrollbarWidth: 'thin',
        scrollbarColor: '#4a6b6b transparent',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        padding: '8px 16px',
        background: 'rgba(10, 10, 10, 0.97)',
        border: `1px solid ${model.borderColour}`,
        clipPath: CHAMFER_CLIP_PATH,
        fontFamily: FLOATING_FONT_FAMILY,
        fontSize: '14px',
        pointerEvents: 'auto',
        zIndex: 10,
      }}
    >
      <ChamferEdges color={model.borderColour} />
      <div data-token-name style={NAME_STYLE}>
        {model.name}
      </div>
      <div data-token-type style={BODY_STYLE}>
        {model.typeLabel}
      </div>
      {model.statusLines.map((line) => (
        <div key={line} data-token-status-line style={BODY_STYLE}>
          {line}
        </div>
      ))}

      {showRows &&
        model.rows?.map((row) => (
          <button
            key={row.status}
            type="button"
            data-token-status-row={row.status}
            aria-pressed={row.active}
            onClick={() => onToggleStatus?.(row.status)}
            style={{
              ...ROW_STYLE,
              background: row.active ? row.colour : 'transparent',
              border: `1px solid ${row.colour}`,
              color: row.active ? DARK : TEXT_COLOUR,
              fontWeight: 400,
            }}
          >
            <span aria-hidden style={{ marginRight: '8px', fontSize: '14px' }}>
              {STATUS_SHAPES[row.status] ?? ''}
            </span>
            {row.label}
          </button>
        ))}

      {showRemove && (
        <button
          type="button"
          data-token-remove
          onClick={handleRemove}
          style={{
            ...ROW_STYLE,
            background: confirming ? HAZARD : 'transparent',
            border: `1px solid ${HAZARD}`,
            color: confirming ? DARK : HAZARD,
            fontWeight: 700,
          }}
        >
          {confirming ? CONFIRM_REMOVE_LABEL : model.remove?.label}
        </button>
      )}
    </div>
  );
}
