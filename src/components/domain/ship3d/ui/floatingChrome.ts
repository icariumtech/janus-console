/**
 * floatingChrome - style and measuring helpers shared by the 3D encounter view's
 * floating DOM pieces (PoiCard, DoorMenu), Phase 39 plan 11.
 *
 * Both pieces use bespoke chrome (an approved exception to the CLAUDE.md panel rule),
 * so the chamfer, font and size measuring live here once instead of in each component.
 */
import { useLayoutEffect, useState, type RefObject } from 'react';
import type { Size } from '../camera/floatingPlacement';

/** Cascadia Code on every 3D text (D-R5). */
export const FLOATING_FONT_FAMILY = "'Cascadia Code', 'Courier New', monospace";

/** 12 px angular corner cut (top-left and bottom-right), the project chamfer. */
export const CHAMFER_CLIP_PATH =
  'polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)';

/**
 * Draws the two chamfer diagonals (top-left, bottom-right) that clip-path cuts out of the 1 px
 * border. Spread into a card's style next to `background`/`clipPath`; `color` matches its border.
 */
export function chamferEdgeStyle(color: string, background: string): {
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
  backgroundRepeat: string;
  backgroundOrigin: string;
} {
  const line = (angle: number) =>
    `linear-gradient(${angle}deg, transparent 8.5px, ${color} 8.5px, ${color} 9.5px, transparent 9.5px)`;
  return {
    backgroundColor: background,
    backgroundImage: `${line(135)}, ${line(315)}`,
    backgroundSize: '12px 12px, 12px 12px',
    backgroundPosition: 'top left, bottom right',
    backgroundRepeat: 'no-repeat, no-repeat',
    // Anchor to the border box so the lines sit on the outer edge, not 1 px inside it.
    backgroundOrigin: 'border-box, border-box',
  };
}

/**
 * Measured border-box size of the element behind `ref`, or `fallback` until the
 * first non-empty measure (and in environments with no layout).
 */
export function useMeasuredSize(ref: RefObject<HTMLElement | null>, fallback: Size, deps: readonly unknown[]): Size {
  const [size, setSize] = useState<Size>(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return size;
}
