/**
 * doorWarnings — row copy and strip for the deckplan editor (Phase 37 plan 09, D-10, D-11).
 */
import { describe, it, expect } from 'vitest';
import { doorWarningRows } from '../doorWarnings';

const NAMES = { a: 'Lower Deck', b: 'Main Deck' };

const ROOMS = [
  { id: 'r1', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'r2', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
];
const door = (id: string, y: number, extra: Record<string, unknown> = {}) => ({
  id,
  rooms: ['r1', 'r2'],
  position: { x: 4, y, angle: 90 },
  ...extra,
});
const doc = (aDoors: unknown[], bDoors: unknown[] = []) => ({
  decks: [
    { id: 'a', name: 'Lower Deck', rooms: ROOMS, doors: aDoors },
    { id: 'b', name: 'Main Deck', rooms: ROOMS, doors: bDoors },
  ],
});

describe('doorWarningRows', () => {
  it('Test D1: a clean deckplan has no rows', () => {
    expect(doorWarningRows(doc([door('d1', 1)], [door('d2', 1)]), NAMES)).toEqual([]);
  });

  it('Test D2: relational placement names the door and the deck and says what to add', () => {
    const rows = doorWarningRows(doc([{ id: 'old', rooms: ['r1', 'r2'], along: 0.5 }]), NAMES);
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toBe(
      'door "old" on Lower Deck uses relational placement. The map is not drawn. Give it a position {x, y, angle}.',
    );
  });

  it('Test D3: a duplicate id across two decks gives a row on the later deck', () => {
    const rows = doorWarningRows(doc([door('same', 1)], [door('same', 1)]), NAMES);
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain('"same"');
    expect(rows[0].text).toContain('Main Deck');
    expect(rows[0].text).not.toContain('on Lower Deck uses');
  });

  it('Test D4: missing position, missing id and unknown status each give one row', () => {
    const rows = doorWarningRows(
      doc([
        { id: 'np', rooms: ['r1', 'r2'] },
        { rooms: ['r1', 'r2'], position: { x: 4, y: 1, angle: 90 } },
        door('bad_status', 3, { status: 'AJAR' }),
      ]),
      NAMES,
    );
    expect(rows).toHaveLength(3);
    expect(rows[0].text).toContain('"np"');
    expect(rows[0].text).toContain('position');
    expect(rows[1].text).toContain('[r1, r2]');
    expect(rows[1].text).toContain('id');
    expect(rows[2].text).toContain('"bad_status"');
    expect(rows[2].text).toContain('AJAR');
  });

  it('Test D5: two overlapping doors give a row naming the later door and the earlier door', () => {
    const rows = doorWarningRows(doc([door('first', 1), door('second', 1.5)]), NAMES);
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain('second');
    expect(rows[0].text).toContain('first');
    expect(rows[0].text).toContain('Lower Deck');
    expect(rows[0].text).toContain('not drawn');
  });

  it('Test D6: a door off its wall gives a geometry row that says it is not drawn', () => {
    const rows = doorWarningRows(doc([door('stray', 1, { position: { x: 7, y: 7, angle: 0 } })]), NAMES);
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain('"stray"');
    expect(rows[0].text).toContain('cannot be placed');
    expect(rows[0].text).toContain('not drawn');
  });

  it('Test D7: a deck with a structural issue gets no lenient rows, another deck still does', () => {
    const rows = doorWarningRows(
      doc(
        [{ id: 'old', rooms: ['r1', 'r2'], along: 0.5 }, door('x', 1), door('y', 1.5)],
        [door('p', 1), door('q', 1.5)],
      ),
      NAMES,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].text).toContain('relational placement');
    expect(rows[1].text).toContain('Main Deck');
    expect(rows[1].text).toContain('q');
  });

  it('Test D8: keys are unique and stable', () => {
    const rows = doorWarningRows(doc([door('same', 1), door('same', 3)], [door('same', 1)]), NAMES);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    expect(doorWarningRows(doc([door('same', 1), door('same', 3)], [door('same', 1)]), NAMES).map((r) => r.key)).toEqual(
      rows.map((r) => r.key),
    );
  });

  it('Test D9: an empty or non-object doc yields no rows and never throws', () => {
    for (const bad of [null, undefined, 5, 'x', [], {}, { decks: 'no' }, { decks: [null, 3, { id: 'a' }] }]) {
      expect(doorWarningRows(bad, NAMES)).toEqual([]);
    }
  });

  it('Test D10: a deck without a name is shown by its id', () => {
    const rows = doorWarningRows(doc([{ id: 'old', rooms: ['r1', 'r2'], along: 1 }]), {});
    expect(rows[0].text).toContain('on a ');
  });
});
