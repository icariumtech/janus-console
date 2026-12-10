/**
 * tokenGlyphs - status glyph table and initial-letter rules for 3D tokens (Phase 40, D-06, D-07, TOKN-09).
 *
 * Each status has its own shape in its own slot, so the shape alone tells them apart (colour-blind rule):
 * WOUNDED dot top-right, DEAD cross centred, PANICKED dashed ring on the rim, STUNNED bolt top-left. The
 * slots mirror the 2D `TokenStatusOverlay`. `hidden` has no glyph (D-22). No amber on the floor: PANICKED
 * is teal, and only the player disc is amber.
 *
 * Sizes are CSS px; the scene layer converts them to world units per camera change.
 *
 * Pure: no React, no 3D library.
 */
import type { TokenStatus } from '@/types/encounterMap';
import { COLORS } from '../../encounter/renderer/mapColors';

export type GlyphShape = 'dot' | 'cross' | 'ring' | 'bolt';
export type GlyphSlot = 'top-right' | 'top-left' | 'centre' | 'rim';

export interface GlyphSpec {
  status: TokenStatus;
  shape: GlyphShape;
  slot: GlyphSlot;
  colour: string;
  sizePx: number;
  opacity: number;
  dashPx?: { dash: number; gap: number };
  lineWidthPx?: number;
}

/** Teal bright of the 3D encounter palette (UI-SPEC Color); the 2D map's `COLORS.tealBright` is a darker value. */
const PANICKED_TEAL = '#7ab8b8';

/** Stunned blue-grey, defined once here (new value in this phase). */
export const STUNNED_COLOUR = '#5a6a7a';

/** The four status glyphs, in display order WOUNDED, DEAD, PANICKED, STUNNED. */
export const GLYPH_SPECS: readonly GlyphSpec[] = Object.freeze([
  Object.freeze({
    status: 'wounded',
    shape: 'dot',
    slot: 'top-right',
    colour: COLORS.hazard,
    sizePx: 8,
    opacity: 1,
  } as GlyphSpec),
  Object.freeze({
    status: 'dead',
    shape: 'cross',
    slot: 'centre',
    colour: COLORS.hazard,
    sizePx: 16,
    opacity: 0.7,
  } as GlyphSpec),
  Object.freeze({
    status: 'panicked',
    shape: 'ring',
    slot: 'rim',
    colour: PANICKED_TEAL,
    sizePx: 0,
    opacity: 1,
    lineWidthPx: 2,
    dashPx: Object.freeze({ dash: 4, gap: 4 }),
  } as GlyphSpec),
  Object.freeze({
    status: 'stunned',
    shape: 'bolt',
    slot: 'top-left',
    colour: STUNNED_COLOUR,
    sizePx: 16,
    opacity: 1,
  } as GlyphSpec),
]);

/** Specs of the active statuses in table order. Ignores `hidden` and unknown values; non-array gives []. */
export function glyphsFor(status: readonly TokenStatus[] | null | undefined): GlyphSpec[] {
  if (!Array.isArray(status)) return [];
  return GLYPH_SPECS.filter((g) => status.includes(g.status));
}

/** Smallest on-screen disc diameter (CSS px) at which the initial letter is drawn. */
export const INITIAL_MIN_DISC_PX = 24;

/** First letter of the trimmed name, upper-cased; '' for an empty or non-string name. */
export function tokenInitial(name: unknown): string {
  if (typeof name !== 'string') return '';
  return name.trim().charAt(0).toUpperCase();
}

/** True when the disc is at least INITIAL_MIN_DISC_PX across on screen; false for a non-finite size. */
export function shouldShowInitial(discPx: number): boolean {
  return Number.isFinite(discPx) && discPx >= INITIAL_MIN_DISC_PX;
}
