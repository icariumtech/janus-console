/**
 * RotationWarningStrip — shows a mixed or invalid deck rotation in the editor preview
 * (Phase 38 plan 09, D-02, D-18). Same structure and style as DoorWarningStrip.
 *
 * Presentational and in flow, so the map never remounts when it appears. Renders nothing when there
 * are no rows. Plain text only: rows reach the DOM as React text children, never as markup (T-38-29).
 * The row text holds one GM line per line, so `pre-line` keeps the line breaks.
 */
import type { RotationWarningRow } from './rotationWarnings';

const FONT_FAMILY = "'Share Tech Mono', 'Cascadia Code', 'Courier New', monospace";

interface RotationWarningStripProps {
  rows: readonly RotationWarningRow[];
}

export function RotationWarningStrip({ rows }: RotationWarningStripProps) {
  if (rows.length === 0) return null;

  return (
    <div
      data-rotation-warnings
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
        ROTATION WARNING
      </div>
      <ul aria-label="Rotation warnings" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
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
                whiteSpace: 'pre-line',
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
