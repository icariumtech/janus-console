/**
 * floatingPlacement: clamp-and-flip placement for the POI card and the door menu
 * (Phase 39 plan 06, D-11, UI-SPEC POI card Technique and Door menu).
 */
import { describe, expect, it } from 'vitest';
import {
  ANCHOR_OFFSET_PX,
  VIEWPORT_MARGIN_PX,
  anchorVisible,
  placeFloating,
} from '../floatingPlacement';

const VIEWPORT = { width: 1000, height: 700 };
const CARD = { width: 260, height: 120 };
const MENU = { width: 160, height: 264 };

describe('constants', () => {
  it('use the 16 px UI-SPEC margin and offset', () => {
    expect(VIEWPORT_MARGIN_PX).toBe(16);
    expect(ANCHOR_OFFSET_PX).toBe(16);
  });
});

describe('placeFloating (card)', () => {
  it('opens above and to the right of the anchor by default', () => {
    const p = placeFloating({ x: 400, y: 300 }, CARD, VIEWPORT, 'card');
    expect(p.x).toBe(416);
    expect(p.y).toBe(164);
    expect(p.side).toBe('above');
    expect(p.flippedH).toBe(false);
  });

  it('flips to the left of the anchor when it would cross the right margin', () => {
    const p = placeFloating({ x: 900, y: 300 }, CARD, VIEWPORT, 'card');
    expect(p.flippedH).toBe(true);
    // Right edge sits 16 px left of the anchor.
    expect(p.x + CARD.width).toBe(900 - ANCHOR_OFFSET_PX);
    expect(p.y).toBe(164);
  });

  it('flips below the anchor when it would cross the top margin', () => {
    const p = placeFloating({ x: 400, y: 80 }, CARD, VIEWPORT, 'card');
    expect(p.side).toBe('below');
    expect(p.y).toBe(80 + ANCHOR_OFFSET_PX);
    expect(p.x).toBe(416);
  });

  it('flips both ways near the top-right corner', () => {
    const p = placeFloating({ x: 950, y: 40 }, CARD, VIEWPORT, 'card');
    expect(p.side).toBe('below');
    expect(p.flippedH).toBe(true);
    expect(p.x).toBe(950 - ANCHOR_OFFSET_PX - CARD.width);
    expect(p.y).toBe(40 + ANCHOR_OFFSET_PX);
  });

  it('clamps an oversize card to the margin and never reports negative coordinates', () => {
    const big = placeFloating({ x: 500, y: 350 }, { width: 980, height: 690 }, VIEWPORT, 'card');
    expect(big.x).toBeGreaterThanOrEqual(VIEWPORT_MARGIN_PX);
    expect(big.y).toBeGreaterThanOrEqual(VIEWPORT_MARGIN_PX);
    const tiny = placeFloating({ x: 20, y: 20 }, CARD, { width: 200, height: 100 }, 'card');
    expect(tiny.x).toBe(VIEWPORT_MARGIN_PX);
    expect(tiny.y).toBe(VIEWPORT_MARGIN_PX);
  });

  it('clamps a card flipped below back inside the bottom margin', () => {
    const p = placeFloating({ x: 400, y: 690 }, CARD, VIEWPORT, 'card');
    expect(p.y + CARD.height).toBeLessThanOrEqual(VIEWPORT.height - VIEWPORT_MARGIN_PX);
  });

  it('does not throw and stays finite for a non-finite anchor', () => {
    const p = placeFloating({ x: NaN, y: Infinity }, CARD, VIEWPORT, 'card');
    expect(Number.isFinite(p.x)).toBe(true);
    expect(Number.isFinite(p.y)).toBe(true);
  });
});

describe('placeFloating (menu)', () => {
  it('centres the menu horizontally above the anchor', () => {
    const p = placeFloating({ x: 500, y: 400 }, MENU, VIEWPORT, 'menu');
    expect(p.x).toBe(500 - MENU.width / 2);
    expect(p.y).toBe(400 - ANCHOR_OFFSET_PX - MENU.height);
    expect(p.side).toBe('above');
    expect(p.flippedH).toBe(false);
  });

  it('flips below near the top', () => {
    const p = placeFloating({ x: 500, y: 100 }, MENU, VIEWPORT, 'menu');
    expect(p.side).toBe('below');
    expect(p.y).toBe(100 + ANCHOR_OFFSET_PX);
  });

  it('clamps near the left and right sides', () => {
    const left = placeFloating({ x: 30, y: 400 }, MENU, VIEWPORT, 'menu');
    expect(left.x).toBe(VIEWPORT_MARGIN_PX);
    const right = placeFloating({ x: 990, y: 400 }, MENU, VIEWPORT, 'menu');
    expect(right.x + MENU.width).toBe(VIEWPORT.width - VIEWPORT_MARGIN_PX);
  });
});

describe('anchorVisible', () => {
  it('is true inside and on the edge of the viewport', () => {
    expect(anchorVisible({ x: 500, y: 300 }, VIEWPORT)).toBe(true);
    expect(anchorVisible({ x: 0, y: 0 }, VIEWPORT)).toBe(true);
    expect(anchorVisible({ x: 1000, y: 700 }, VIEWPORT)).toBe(true);
  });

  it('is false one pixel beyond any edge', () => {
    expect(anchorVisible({ x: -1, y: 300 }, VIEWPORT)).toBe(false);
    expect(anchorVisible({ x: 1001, y: 300 }, VIEWPORT)).toBe(false);
    expect(anchorVisible({ x: 500, y: -1 }, VIEWPORT)).toBe(false);
    expect(anchorVisible({ x: 500, y: 701 }, VIEWPORT)).toBe(false);
  });

  it('is false for a non-finite anchor', () => {
    expect(anchorVisible({ x: NaN, y: 10 }, VIEWPORT)).toBe(false);
    expect(anchorVisible({ x: 10, y: Infinity }, VIEWPORT)).toBe(false);
  });
});

describe('margin band', () => {
  it('is never overlapped on any side whenever the box fits at all', () => {
    for (const [size, pref] of [
      [CARD, 'card'],
      [MENU, 'menu'],
    ] as const) {
      for (let ax = 0; ax <= VIEWPORT.width; ax += 50) {
        for (let ay = 0; ay <= VIEWPORT.height; ay += 50) {
          const p = placeFloating({ x: ax, y: ay }, size, VIEWPORT, pref);
          expect(p.x).toBeGreaterThanOrEqual(VIEWPORT_MARGIN_PX);
          expect(p.y).toBeGreaterThanOrEqual(VIEWPORT_MARGIN_PX);
          expect(p.x + size.width).toBeLessThanOrEqual(VIEWPORT.width - VIEWPORT_MARGIN_PX);
          expect(p.y + size.height).toBeLessThanOrEqual(VIEWPORT.height - VIEWPORT_MARGIN_PX);
        }
      }
    }
  });
});
