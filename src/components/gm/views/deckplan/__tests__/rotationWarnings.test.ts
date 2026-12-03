/**
 * rotationWarnings — the editor row for a mixed or invalid deck rotation (Phase 38 plan 09, D-02, D-12, D-18).
 */
import { describe, it, expect } from 'vitest';
import { rotationWarningRows } from '../rotationWarnings';
import { rotationFaultLines } from '@/components/domain/ship3d/scene/deckRotation';

const deck = (id: string, rotation?: unknown) =>
  rotation === undefined ? { id } : { id, rotation };

describe('rotationWarningRows', () => {
  it('Test R1: agreeing decks and a single valid deck give no row', () => {
    expect(rotationWarningRows({ decks: [deck('a', 90), deck('b', 90)] })).toEqual([]);
    expect(rotationWarningRows({ decks: [deck('a', 270)] })).toEqual([]);
    expect(rotationWarningRows({ decks: [deck('a'), deck('b', 0)] })).toEqual([]);
  });

  it('Test R2: mixed rotations give exactly one row carrying the console lines in file order', () => {
    const decks = [deck('lower', 0), deck('main', 90), deck('upper', 0)];
    const rows = rotationWarningRows({ decks });
    expect(rows).toHaveLength(1);
    expect(rows[0].key).toBe('rotation');
    expect(rows[0].text).toBe(rotationFaultLines(decks).join('\n'));
    const lines = rows[0].text.split('\n');
    expect(lines[0]).toBe('Mixed deck rotation: every deck must share one rotation.');
    expect(lines.slice(1, 4)).toEqual(['lower: rotation 0', 'main: rotation 90', 'upper: rotation 0']);
  });

  it('Test R3: a single deck of rotation 45 gives one invalid row', () => {
    const rows = rotationWarningRows({ decks: [deck('a', 45)] });
    expect(rows).toHaveLength(1);
    expect(rows[0].text.split('\n')[0]).toBe('Invalid deck rotation: use 0, 90, 180 or 270.');
    expect(rows[0].text).toContain('a: rotation 45');
  });

  it('Test R4: a deck without a rotation key reads 0', () => {
    const rows = rotationWarningRows({ decks: [deck('a'), deck('b', 90)] });
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain('a: rotation 0');
    expect(rows[0].text).toContain('b: rotation 90');
  });

  it('Test R5: a document with no decks array, or decks that are not objects, gives no row and never throws', () => {
    for (const doc of [null, undefined, 'text', 42, [], {}, { decks: 'x' }, { decks: {} }, { decks: [null, 3, 'a', []] }]) {
      expect(() => rotationWarningRows(doc)).not.toThrow();
      expect(rotationWarningRows(doc)).toEqual([]);
    }
  });

  it('Test R6: a hostile deck id stays data in the row text', () => {
    const hostile = '<b>x</b>';
    const rows = rotationWarningRows({ decks: [deck(hostile, 0), deck('b', 90)] });
    expect(rows[0].text).toContain(`${hostile}: rotation 0`);
  });
});
