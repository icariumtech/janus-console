/**
 * ShaftWarningStrip — lists every shaft problem of the location in the deckplan preview
 * (Phase 36 plan 05, D-15 item 3, UI-SPEC "Editor Warning Surface").
 *
 * Presentational and in flow: it sits between the DeckSelector and the map container, so the
 * map shrinks while it shows and is never remounted. Renders nothing when there are no rows
 * (no all-clear message). Plain text only: no live region, no button, no link and no
 * click-to-jump, and the rows reach the DOM as React text children, never as markup (T-36-11).
 */
import type { ShaftWarningRow } from './shaftWarnings';

const FONT_FAMILY = "'Share Tech Mono', 'Cascadia Code', 'Courier New', monospace";

interface ShaftWarningStripProps {
  rows: readonly ShaftWarningRow[];
}

export function ShaftWarningStrip({ rows }: ShaftWarningStripProps) {
  if (rows.length === 0) return null;

  return (
    <div
      data-shaft-warnings
      style={{
        background: '#0d1616',
        borderBottom: '1px solid #1e3333',
        flexShrink: 0,
        maxHeight: 96,
        overflowY: 'auto',
        fontFamily: FONT_FAMILY,
      }}
    >
      <div
        style={{
          height: 24,
          display: 'flex',
          alignItems: 'center',
          paddingLeft: 16,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '1px',
          textTransform: 'uppercase',
          color: '#4a7070',
        }}
      >
        {`SHAFT WARNINGS (${rows.length})`}
      </div>
      <ul aria-label="Shaft warnings" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {rows.map((row) => (
          <li
            key={row.key}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: '4px 16px',
              minHeight: 24,
              boxSizing: 'border-box',
            }}
          >
            <span
              aria-hidden="true"
              style={{ width: 8, height: 8, marginTop: 5, flexShrink: 0, background: '#8b5555' }}
            />
            <span
              style={{
                fontSize: 12,
                lineHeight: 1.5,
                fontWeight: 400,
                color: '#7ab8b8',
                overflowWrap: 'anywhere',
              }}
            >
              {row.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
