/**
 * DeckplanFaultScreen — what a refused deckplan shows instead of its map (Phase 37 plan 09,
 * D-08, D-09, D-10).
 *
 * Players get fixed in-character text only. The GM may pass `details` (one string per line);
 * the component takes no door or room data any other way. Every string reaches the DOM as a
 * React text child, never as markup (T-37-24). Styled inline so no stylesheet is added.
 */
import type { CSSProperties } from 'react';

const FONT_FAMILY = "'Cascadia Code', 'Share Tech Mono', 'Courier New', monospace";

const CHAMFER = 12;
const CHAMFER_CLIP =
  `polygon(${CHAMFER}px 0, calc(100% - ${CHAMFER}px) 0, 100% ${CHAMFER}px, 100% calc(100% - ${CHAMFER}px), ` +
  `calc(100% - ${CHAMFER}px) 100%, ${CHAMFER}px 100%, 0 calc(100% - ${CHAMFER}px), 0 ${CHAMFER}px)`;

const WRAPPER_STYLE: CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#0a0a0a',
  fontFamily: FONT_FAMILY,
  boxSizing: 'border-box',
  padding: 16,
};

const PANEL_STYLE: CSSProperties = {
  maxWidth: 520,
  width: '100%',
  boxSizing: 'border-box',
  padding: '24px 28px',
  background: '#0d1616',
  border: '1px solid #4a6b6b',
  clipPath: CHAMFER_CLIP,
  textAlign: 'center',
  color: '#4a6b6b',
};

interface DeckplanFaultScreenProps {
  /** GM only: one line per entry. Omit for players (D-09). */
  details?: readonly string[];
}

export function DeckplanFaultScreen({ details }: DeckplanFaultScreenProps) {
  return (
    <div style={WRAPPER_STYLE}>
      <div role="alert" data-testid="deckplan-fault" style={PANEL_STYLE}>
        <div style={{ fontSize: 16, letterSpacing: '3px', fontWeight: 600, color: '#8b5555' }}>
          DECKPLAN DATA CORRUPT
        </div>
        <div style={{ marginTop: 8, fontSize: 13, letterSpacing: '3px', textTransform: 'uppercase' }}>
          {'// SCHEMATIC UNAVAILABLE'}
        </div>
        {details && details.length > 0 && (
          <ul
            aria-label="Deckplan errors"
            style={{
              margin: '16px 0 0',
              padding: 0,
              listStyle: 'none',
              textAlign: 'left',
              fontSize: 12,
              lineHeight: 1.5,
              color: '#7ab8b8',
              overflowWrap: 'anywhere',
            }}
          >
            {details.map((line, index) => (
              <li key={index} style={{ padding: '2px 0' }}>
                {line}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
