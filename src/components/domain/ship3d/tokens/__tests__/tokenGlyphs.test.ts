import { describe, it, expect } from 'vitest';
import {
  GLYPH_SPECS,
  glyphsFor,
  tokenInitial,
  shouldShowInitial,
  INITIAL_MIN_DISC_PX,
} from '../tokenGlyphs';
import type { TokenStatus } from '@/types/encounterMap';

const spec = (status: string) => GLYPH_SPECS.find((g) => g.status === status)!;

describe('GLYPH_SPECS', () => {
  it('has one entry per status with its shape and slot, in table order', () => {
    expect(GLYPH_SPECS.map((g) => [g.status, g.shape, g.slot])).toEqual([
      ['wounded', 'dot', 'top-right'],
      ['dead', 'cross', 'centre'],
      ['panicked', 'ring', 'rim'],
      ['stunned', 'bolt', 'top-left'],
    ]);
  });

  it('uses four distinct shapes and four distinct slots (shape alone tells them apart)', () => {
    expect(new Set(GLYPH_SPECS.map((g) => g.shape)).size).toBe(4);
    expect(new Set(GLYPH_SPECS.map((g) => g.slot)).size).toBe(4);
  });

  it('has no hidden glyph', () => {
    expect(GLYPH_SPECS.some((g) => (g.status as string) === 'hidden')).toBe(false);
  });

  it('colours: red wounded and dead, teal panicked, blue-grey stunned, no amber', () => {
    expect(spec('wounded').colour).toBe('#8b5555');
    expect(spec('dead').colour).toBe('#8b5555');
    expect(spec('panicked').colour).toBe('#7ab8b8');
    expect(spec('stunned').colour).toBe('#5a6a7a');
    expect(GLYPH_SPECS.some((g) => g.colour.toLowerCase() === '#8b7355')).toBe(false);
  });

  it('sizes: dot 8, cross 16, bolt 16; ring is a 2 px line with a 4 px dash and 4 px gap', () => {
    expect(spec('wounded').sizePx).toBe(8);
    expect(spec('dead').sizePx).toBe(16);
    expect(spec('stunned').sizePx).toBe(16);
    expect(spec('panicked').lineWidthPx).toBe(2);
    expect(spec('panicked').dashPx).toEqual({ dash: 4, gap: 4 });
  });

  it('dead is drawn at 0.7 opacity, the others at 1', () => {
    expect(spec('dead').opacity).toBe(0.7);
    expect(spec('wounded').opacity).toBe(1);
    expect(spec('panicked').opacity).toBe(1);
    expect(spec('stunned').opacity).toBe(1);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(GLYPH_SPECS)).toBe(true);
  });
});

describe('glyphsFor', () => {
  it('returns the specs of the active statuses in table order', () => {
    const out = glyphsFor(['stunned', 'wounded'] as TokenStatus[]);
    expect(out.map((g) => g.status)).toEqual(['wounded', 'stunned']);
    expect(glyphsFor(['dead', 'panicked', 'stunned', 'wounded']).length).toBe(4);
  });

  it('ignores hidden and unknown values', () => {
    expect(glyphsFor(['hidden', 'bogus' as TokenStatus])).toEqual([]);
    expect(glyphsFor(['hidden', 'dead']).map((g) => g.status)).toEqual(['dead']);
  });

  it('returns [] for no status or a non-array', () => {
    expect(glyphsFor([])).toEqual([]);
    expect(glyphsFor(undefined as unknown as TokenStatus[])).toEqual([]);
    expect(glyphsFor('wounded' as unknown as TokenStatus[])).toEqual([]);
    expect(glyphsFor(null as unknown as TokenStatus[])).toEqual([]);
  });
});

describe('tokenInitial and shouldShowInitial', () => {
  it('gives the first letter of the trimmed name, upper-cased', () => {
    expect(tokenInitial('  ash')).toBe('A');
    expect(tokenInitial('Bishop')).toBe('B');
  });

  it("gives '' for an empty or non-string name", () => {
    expect(tokenInitial('')).toBe('');
    expect(tokenInitial('   ')).toBe('');
    expect(tokenInitial(undefined as unknown as string)).toBe('');
    expect(tokenInitial(42 as unknown as string)).toBe('');
  });

  it('shows the initial only when the disc is at least 24 CSS px across', () => {
    expect(INITIAL_MIN_DISC_PX).toBe(24);
    expect(shouldShowInitial(23.9)).toBe(false);
    expect(shouldShowInitial(24)).toBe(true);
    expect(shouldShowInitial(60)).toBe(true);
  });

  it('is false for a non-finite size', () => {
    expect(shouldShowInitial(NaN)).toBe(false);
    expect(shouldShowInitial(Infinity)).toBe(false);
    expect(shouldShowInitial(undefined as unknown as number)).toBe(false);
  });
});
