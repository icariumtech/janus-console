import { describe, it, expect } from 'vitest';
import { WIRE_NON_FINITE, isWireNonFinite, wireNonFiniteLines } from '../wireNonFinite';

// Quick 261204-cq4: the server spells a non-finite number as 'NaN', 'Infinity' or '-Infinity'
// (core/wire_json.py). A string in a numeric slot of a held deck is refused; names and ids never are.

const HEADING = 'Non-finite number in deck data: the server sent a value that is not a finite number.';
const CLOSING = 'Replace .nan, .inf and -.inf with a finite number in deckplan.yaml.';
const SPELLINGS = ['NaN', 'Infinity', '-Infinity'] as const;

function deck(extra: Record<string, unknown> = {}) {
  return {
    id: 'low',
    unit_size: 40,
    level: 1,
    rooms: [
      { id: 'a', name: 'A', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
      { id: 'p', name: 'P', polygon: [[10, 0], [14, 0], [14, 4]], holes: [[[11, 1], [12, 1], [12, 2]]] },
      { id: 'c', name: 'C', circle: { cx: 20, cy: 2, r: 3 } },
    ],
    ...extra,
  };
}

describe('isWireNonFinite', () => {
  it('is true for exactly the three spellings', () => {
    expect([...WIRE_NON_FINITE].sort()).toEqual([...SPELLINGS].sort());
    for (const s of SPELLINGS) expect(isWireNonFinite(s)).toBe(true);
  });
  it('is false for anything else', () => {
    for (const v of ['nan', 'NAN', 'inf', '1', '', 0, 1.5, null, undefined, NaN, Infinity, {}, []]) {
      expect(isWireNonFinite(v)).toBe(false);
    }
  });
});

describe('wireNonFiniteLines: clean input', () => {
  it('is empty for clean decks, a missing unit_size, and non-array or non-record input', () => {
    expect(wireNonFiniteLines([deck()])).toEqual([]);
    expect(wireNonFiniteLines([deck({ unit_size: undefined })])).toEqual([]);
    expect(wireNonFiniteLines([{ id: 'x' }])).toEqual([]);
    for (const v of [undefined, null, 'NaN', 5, {}, [null, 'NaN', 3, []]]) expect(wireNonFiniteLines(v)).toEqual([]);
  });
  it('never scans a room id or name, so a room named Infinity or NaN is fine', () => {
    const d = deck();
    d.rooms[0] = { ...d.rooms[0], id: 'NaN', name: 'Infinity' };
    expect(wireNonFiniteLines([d])).toEqual([]);
    expect(wireNonFiniteLines([deck({ id: 'Infinity', name: 'NaN' })])).toEqual([]);
  });
});

describe('wireNonFiniteLines: deck numbers', () => {
  it('names a non-finite unit_size and level', () => {
    for (const s of SPELLINGS) {
      expect(wireNonFiniteLines([deck({ unit_size: s })])).toEqual([HEADING, `low: unit_size ${s}`, CLOSING]);
      expect(wireNonFiniteLines([deck({ level: s })])).toEqual([HEADING, `low: level ${s}`, CLOSING]);
    }
  });
  it('lists unit_size before level, decks in order', () => {
    const lines = wireNonFiniteLines([deck({ id: 'one', unit_size: 'NaN', level: 'Infinity' }), deck({ id: 'two', level: '-Infinity' })]);
    expect(lines).toEqual([HEADING, 'one: unit_size NaN', 'one: level Infinity', 'two: level -Infinity', CLOSING]);
  });
  it('lists a deck id that is not a string as an empty id', () => {
    expect(wireNonFiniteLines([deck({ id: 7, unit_size: 'NaN' })])).toEqual([HEADING, ': unit_size NaN', CLOSING]);
  });
});

describe('wireNonFiniteLines: room geometry', () => {
  const mutate = (fn: (d: ReturnType<typeof deck>) => void) => {
    const d = deck();
    fn(d);
    return wireNonFiniteLines([d]);
  };
  it('reads rect x, y, w and h', () => {
    for (const key of ['x', 'y', 'w', 'h']) {
      expect(mutate((d) => { (d.rooms[0].rects![0] as Record<string, unknown>)[key] = 'NaN'; })).toEqual([HEADING, 'low: room a NaN', CLOSING]);
    }
  });
  it('reads circle cx, cy and r', () => {
    for (const key of ['cx', 'cy', 'r']) {
      expect(mutate((d) => { (d.rooms[2].circle as Record<string, unknown>)[key] = 'Infinity'; })).toEqual([HEADING, 'low: room c Infinity', CLOSING]);
    }
  });
  it('reads polygon points and hole rings', () => {
    expect(mutate((d) => { (d.rooms[1].polygon![1] as unknown[])[1] = '-Infinity'; })).toEqual([HEADING, 'low: room p -Infinity', CLOSING]);
    expect(mutate((d) => { (d.rooms[1].holes![0][2] as unknown[])[0] = 'NaN'; })).toEqual([HEADING, 'low: room p NaN', CLOSING]);
  });
  it('gives the first hit per room only', () => {
    const lines = mutate((d) => {
      (d.rooms[0].rects![0] as Record<string, unknown>).x = 'Infinity';
      (d.rooms[0].rects![0] as Record<string, unknown>).w = 'NaN';
    });
    expect(lines).toEqual([HEADING, 'low: room a Infinity', CLOSING]);
  });
  it('lists the deck numbers before the room lines of the same deck', () => {
    const d = deck({ unit_size: 'NaN' });
    (d.rooms[0].rects![0] as Record<string, unknown>).x = 'NaN';
    expect(wireNonFiniteLines([d])).toEqual([HEADING, 'low: unit_size NaN', 'low: room a NaN', CLOSING]);
  });
  it('never throws on malformed rooms and does not mutate its input', () => {
    const d = { id: 'm', rooms: [null, 'x', { id: 'r', rects: 'NaN', polygon: [null, 'NaN', [1]], circle: 'NaN', holes: [null] }] };
    const before = JSON.stringify(d);
    expect(() => wireNonFiniteLines([d])).not.toThrow();
    expect(JSON.stringify(d)).toBe(before);
  });
});
