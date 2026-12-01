/**
 * shaftWarnings — row copy for the editor warning strip (Phase 36 plan 05, UI-SPEC "Row copy by code").
 */
import { describe, it, expect } from 'vitest';
import { shaftWarningRows } from '../shaftWarnings';
import type { ShaftIssue } from '@/components/domain/encounter/geometry/shaftRules';

const NAMES = { a: 'Lower Deck', b: 'Main Deck' };
const textOf = (issue: ShaftIssue, names: Record<string, string> = NAMES) => shaftWarningRows([issue], names)[0]?.text;

describe('shaftWarningRows copy', () => {
  it('Test W1: misaligned names every deck and the 1 cell limit', () => {
    expect(textOf({ code: 'misaligned', shaft: 'L', decks: ['a', 'b'] })).toBe(
      'shaft "L": stops on Lower Deck, Main Deck are more than 1 cell apart. Not drawn. Move the stops to line up.',
    );
  });

  it('Test W2: a non-ladder icon is ignored', () => {
    expect(textOf({ code: 'icon-not-ladder-or-elevator', shaft: 'L', decks: ['a'], icon: 'airlock' })).toBe(
      'shaft "L" on Lower Deck is set on a "airlock" POI. Only ladder and elevator icons take a shaft id. Ignored.',
    );
  });

  it('Test W3: mixed kinds', () => {
    expect(textOf({ code: 'mixed-kinds', shaft: 'L', decks: ['a', 'b'] })).toBe(
      'shaft "L" mixes ladder and elevator icons. Not drawn. Use one kind.',
    );
  });

  it('Test W4: a single stop names its deck', () => {
    expect(textOf({ code: 'single-stop', shaft: 'L', decks: ['a'] })).toBe(
      'shaft "L" has one stop (Lower Deck). Not drawn. Add a ladder or elevator with the same id on another deck.',
    );
  });

  it('Test W5: a duplicate stop on one deck', () => {
    expect(textOf({ code: 'duplicate-stop-on-deck', shaft: 'L', decks: ['a'] })).toBe(
      'shaft "L" has two stops on Lower Deck. Not drawn. Keep one.',
    );
  });

  it('Test W6: an invalid shaft id has no id in the copy', () => {
    expect(textOf({ code: 'invalid-shaft-id', shaft: null, decks: ['a'] })).toBe(
      'shaft on Lower Deck is not a non-empty string. Ignored. Give the shaft a non-empty id.',
    );
  });

  it('Test W7: an unresolved position', () => {
    expect(textOf({ code: 'unresolved-position', shaft: 'L', decks: ['a'] })).toBe(
      'shaft "L" stop on Lower Deck has no position. Not drawn.',
    );
  });

  it('uses the deck id when the deck has no name, including ids that look like object keys', () => {
    expect(textOf({ code: 'single-stop', shaft: 'L', decks: ['zz'] })).toContain('(zz)');
    expect(textOf({ code: 'single-stop', shaft: 'L', decks: ['constructor'] })).toContain('(constructor)');
  });

  it('Test W8: keeps issue order, gives unique stable keys and treats a hostile id as text', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const issues: ShaftIssue[] = [
      { code: 'single-stop', shaft: hostile, decks: ['a'] },
      { code: 'single-stop', shaft: hostile, decks: ['a'] },
      { code: 'misaligned', shaft: 'L', decks: ['a', 'b'] },
    ];
    const rows = shaftWarningRows(issues, NAMES);
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.key)).size).toBe(3);
    expect(rows[0].text).toContain(`shaft "${hostile}" has one stop`);
    expect(rows[2].text).toContain('shaft "L"');
    expect(shaftWarningRows(issues, NAMES).map((r) => r.key)).toEqual(rows.map((r) => r.key));
  });
});

describe('shaftWarningRows copy for the shafts: block (Phase 36 plan 36-17, D-23)', () => {
  it('Test E3: an unusable size names the id, the 1 by 1 fallback and the limits', () => {
    expect(textOf({ code: 'invalid-shaft-size', shaft: 'L', decks: [] })).toBe(
      'shaft "L": size is not usable. Drawn 1 by 1. Give w and h as numbers above 0 and up to 20.',
    );
  });

  it('Test E3: an unusable block or key has no id in the copy', () => {
    expect(textOf({ code: 'invalid-shaft-size', shaft: null, decks: [] })).toBe(
      'shafts block: an entry or the block itself is not usable. Ignored. Write shafts: {id: {size: {w, h}}} with w and h above 0 and up to 20.',
    );
  });

  it('Test E3: an entry with no stops', () => {
    expect(textOf({ code: 'shaft-entry-without-stops', shaft: 'X', decks: [] })).toBe(
      'shaft "X" has a size entry but no ladder or elevator stop uses that id. Entry ignored. Check the id.',
    );
  });

  it('Test E3: a hostile id appears only inside the string, and two issues of one code keep unique stable keys', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const issues: ShaftIssue[] = [
      { code: 'invalid-shaft-size', shaft: hostile, decks: [] },
      { code: 'invalid-shaft-size', shaft: hostile, decks: [] },
      { code: 'shaft-entry-without-stops', shaft: hostile, decks: [] },
      { code: 'invalid-shaft-size', shaft: null, decks: [] },
      { code: 'invalid-shaft-size', shaft: null, decks: [] },
    ];
    const rows = shaftWarningRows(issues, NAMES);
    expect(rows[0].text).toContain(`shaft "${hostile}": size is not usable.`);
    expect(rows[2].text).toContain(`shaft "${hostile}" has a size entry`);
    expect(new Set(rows.map((r) => r.key)).size).toBe(5);
    expect(shaftWarningRows(issues, NAMES).map((r) => r.key)).toEqual(rows.map((r) => r.key));
  });
});
