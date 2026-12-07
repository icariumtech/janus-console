/**
 * floatingPlacement - clamp-and-flip placement for the POI card and the door
 * menu in the 3D encounter view (Phase 39 plan 06, D-11; UI-SPEC POI card
 * Technique and Door menu).
 *
 * Pure: anchor, size and viewport are CSS px in the canvas element's space.
 * Per D-11 a card or menu whose anchor leaves the viewport is closed by the
 * caller; this module only reports it through anchorVisible.
 */

/** Distance kept from every viewport edge. */
export const VIEWPORT_MARGIN_PX = 16;
/** Gap between the anchor and the floating box. */
export const ANCHOR_OFFSET_PX = 16;

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Placement {
  /** Top-left CSS px of the floating box. */
  x: number;
  y: number;
  /** Which side of the anchor the box ended up on. */
  side: 'above' | 'below';
  /** True when a card was flipped to the left of its anchor. */
  flippedH: boolean;
}

/** 'card': above-right of the anchor. 'menu': above, horizontally centred. */
export type FloatingPreference = 'card' | 'menu';

const clamp = (value: number, min: number, max: number): number =>
  // When the box cannot fit (max < min) pin to the margin.
  Math.max(min, Math.min(value, max));

/**
 * Top-left position for a floating box next to `anchor`, inside the 16 px
 * viewport margin. Flips below when the preferred above position crosses the
 * top margin, flips a card left of the anchor when it crosses the right margin,
 * then clamps. A non-finite anchor, size or viewport pins the box to the margin.
 */
export function placeFloating(
  anchor: Point,
  size: Size,
  viewport: Size,
  preference: FloatingPreference,
): Placement {
  const m = VIEWPORT_MARGIN_PX;
  const finite = [anchor.x, anchor.y, size.width, size.height, viewport.width, viewport.height].every(
    Number.isFinite,
  );
  if (!finite) return { x: m, y: m, side: 'above', flippedH: false };

  let x: number;
  let flippedH = false;
  if (preference === 'menu') {
    x = anchor.x - size.width / 2;
  } else {
    x = anchor.x + ANCHOR_OFFSET_PX;
    if (x + size.width > viewport.width - m) {
      x = anchor.x - ANCHOR_OFFSET_PX - size.width;
      flippedH = true;
    }
  }

  let side: Placement['side'] = 'above';
  let y = anchor.y - ANCHOR_OFFSET_PX - size.height;
  if (y < m) {
    side = 'below';
    y = anchor.y + ANCHOR_OFFSET_PX;
  }

  return {
    x: clamp(x, m, viewport.width - size.width - m),
    y: clamp(y, m, viewport.height - size.height - m),
    side,
    flippedH,
  };
}

/** True when the anchor lies inside (edges included) the viewport rectangle. */
export function anchorVisible(anchor: Point, viewport: Size): boolean {
  if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) return false;
  return anchor.x >= 0 && anchor.x <= viewport.width && anchor.y >= 0 && anchor.y <= viewport.height;
}
