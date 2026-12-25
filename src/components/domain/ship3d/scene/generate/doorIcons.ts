/**
 * doorIcons — the door status glyph table (Phase 39, D-08, VIEW-04).
 *
 * Each status has a distinct SHAPE, so the cue never rests on colour alone (colour-blind legibility), plus a
 * colour. The ops are plain drawing operations in a 64 by 64 box; the renderer maps them onto a 2D canvas
 * context. This module stays pure (no canvas, no three.js) so the table is testable without WebGL.
 *
 * The table is built by iterating the one TypeScript status list, never by retyping the five words (T-39-11):
 * `GLYPHS` is typed `Record<DoorStatus, ...>`, so a status added to the list fails typecheck until it gets a
 * glyph, and a test compares the table keys with the Python list.
 */
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { styleFor } from '@/components/domain/hologram/hologramStyle';
import { DOOR_STATUSES, type DoorStatus } from '../contract';

/** One drawing operation in the 64 by 64 icon box. `stroke` true outlines the shape, false fills it. */
export type IconOp =
  | { op: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: boolean }
  | { op: 'polyline'; points: [number, number][]; closed: boolean; stroke: boolean }
  | { op: 'rect'; x: number; y: number; w: number; h: number; stroke: boolean }
  | { op: 'arc'; cx: number; cy: number; r: number; start: number; end: number; stroke: boolean };

export interface DoorIconSpec {
  status: DoorStatus;
  /** A name for the glyph shape; distinct per status. */
  shape: string;
  colour: string;
  ops: IconOp[];
}

/** The neutral glyph colour: the same teal-grey a calm room draws in (no new hex literal). */
const NEUTRAL = styleFor({ janus_type: 'room' })?.color ?? COLORS.teal;

interface Glyph {
  shape: string;
  colour: string;
  ops: IconOp[];
}

const GLYPHS: Record<DoorStatus, Glyph> = {
  // Two outward chevrons: the way through is open.
  OPEN: {
    shape: 'chevrons',
    colour: NEUTRAL,
    ops: [
      { op: 'polyline', points: [[26, 18], [10, 32], [26, 46]], closed: false, stroke: true },
      { op: 'polyline', points: [[38, 18], [54, 32], [38, 46]], closed: false, stroke: true },
    ],
  },
  // A solid bar across the opening.
  CLOSED: {
    shape: 'bar',
    colour: NEUTRAL,
    ops: [{ op: 'rect', x: 6, y: 27, w: 52, h: 10, stroke: false }],
  },
  // A padlock: a filled body under a half-circle shackle.
  LOCKED: {
    shape: 'padlock',
    colour: COLORS.amber,
    ops: [
      { op: 'rect', x: 16, y: 30, w: 32, h: 24, stroke: false },
      { op: 'arc', cx: 32, cy: 30, r: 10, start: Math.PI, end: 2 * Math.PI, stroke: true },
      { op: 'line', x1: 22, y1: 30, x2: 22, y2: 24, stroke: true },
      { op: 'line', x1: 42, y1: 30, x2: 42, y2: 24, stroke: true },
    ],
  },
  // A box with diagonal hatching: heavy-duty, sealed shut.
  SEALED: {
    shape: 'hatched-box',
    colour: COLORS.hazard,
    ops: [
      { op: 'rect', x: 10, y: 10, w: 44, h: 44, stroke: true },
      { op: 'line', x1: 10, y1: 30, x2: 30, y2: 10, stroke: true },
      { op: 'line', x1: 10, y1: 50, x2: 50, y2: 10, stroke: true },
      { op: 'line', x1: 14, y1: 54, x2: 54, y2: 14, stroke: true },
      { op: 'line', x1: 34, y1: 54, x2: 54, y2: 34, stroke: true },
    ],
  },
  // A jagged crack running top to bottom.
  DAMAGED: {
    shape: 'crack',
    colour: COLORS.hazard,
    ops: [{ op: 'polyline', points: [[34, 6], [26, 22], [38, 32], [28, 46], [34, 58]], closed: false, stroke: true }],
  },
};

/** One spec per status, in DOOR_STATUSES order. */
export const DOOR_ICON_SPECS = Object.fromEntries(
  DOOR_STATUSES.map((status) => [status, { status, ...GLYPHS[status] }]),
) as Record<DoorStatus, DoorIconSpec>;

/** The spec for a status word; anything unknown (or not a string) gets the CLOSED glyph. */
export function doorIconSpec(status: unknown): DoorIconSpec {
  const known = typeof status === 'string' && (DOOR_STATUSES as readonly string[]).includes(status);
  return DOOR_ICON_SPECS[known ? (status as DoorStatus) : 'CLOSED'];
}
