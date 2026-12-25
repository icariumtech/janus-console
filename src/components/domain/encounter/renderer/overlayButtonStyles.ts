import type { CSSProperties } from 'react';

// Rotate glyphs. If either fails the human glyph check (shows as a box in the
// GM's Cascadia Code stack), switch these to the pre-declared text fallback
// 'CCW' / 'CW' (UI-SPEC glyph backstop).
export const ROTATE_CCW_LABEL = '⟲';
export const ROTATE_CW_LABEL = '⟳';

// Shared overlay button style (UI-SPEC touch row): RESET VIEW and the projection
// button use this directly; per-button overrides are only `color` and, for the
// projection button, `border`. The two rotate glyph buttons build on it via
// ROTATE_BUTTON_STYLE below. No hover style and no outline override.
export const OVERLAY_BUTTON_STYLE: CSSProperties = {
  pointerEvents: 'auto',
  background: 'rgba(15, 21, 21, 0.95)',
  border: '1px solid #4a6b6b',
  fontFamily: "'Cascadia Code', 'Courier New', monospace",
  fontSize: '11px',
  letterSpacing: '2px',
  padding: '8px 16px',
  minWidth: '44px',
  minHeight: '44px',
  cursor: 'pointer',
};

// G-34-5: the rotate glyph buttons read larger than the 11px text labels. Only
// size and padding differ from OVERLAY_BUTTON_STYLE: no tracking on a single
// centered glyph, line-height 1 so a fallback font's tall metrics cannot inflate
// the row, and 8px padding so the button stays the 44px minimum square.
export const ROTATE_GLYPH_FONT_SIZE = '18px';
export const ROTATE_BUTTON_STYLE: CSSProperties = {
  ...OVERLAY_BUTTON_STYLE,
  fontSize: ROTATE_GLYPH_FONT_SIZE,
  letterSpacing: '0',
  lineHeight: 1,
  padding: '8px',
  color: '#7ab8b8',
};
