/**
 * deckRotation: the TypeScript half of the single-rotation rule (Phase 38 plan 05, D-01, D-02, D-12, D-18).
 * core/deck_rotation.py is the Python half; both read the same golden file, so a rule or a line that
 * drifts on either side fails here or in core/tests/test_deck_rotation.py.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  ANOTHER_DECK_ROTATION_LINE,
  VALID_ROTATIONS,
  normalizedRotation,
  rotationFaultKind,
  rotationFaultLines,
} from '../deckRotation';

interface VectorCase {
  name: string;
  decks: unknown;
  fault: boolean;
  kind: 'none' | 'mixed' | 'invalid';
  lines?: string[];
}

const VECTORS = JSON.parse(
  readFileSync(resolve(process.cwd(), 'core/tests/fixtures/deck_rotation_vectors.json'), 'utf8'),
) as { cases: VectorCase[] };

describe('deck rotation golden vectors', () => {
  it('the vectors file has at least 12 cases and covers more than one kind', () => {
    expect(VECTORS.cases.length).toBeGreaterThanOrEqual(12);
    const kinds = new Set(VECTORS.cases.map((c) => c.kind));
    expect(kinds.size).toBeGreaterThan(1);
    expect(kinds.has('none')).toBe(true);
    expect(kinds.has('mixed')).toBe(true);
    expect(kinds.has('invalid')).toBe(true);
  });

  it.each(VECTORS.cases.map((c) => [c.name, c] as const))('%s: kind equals the vector kind', (_name, c) => {
    expect(rotationFaultKind(c.decks)).toBe(c.kind === 'none' ? null : c.kind);
  });

  it.each(VECTORS.cases.map((c) => [c.name, c] as const))('%s: lines equal the vector lines exactly', (_name, c) => {
    expect(rotationFaultLines(c.decks)).toEqual(c.lines ?? []);
  });
});

describe('normalizedRotation', () => {
  it('reads undefined and null as 0', () => {
    expect(normalizedRotation(undefined)).toBe(0);
    expect(normalizedRotation(null)).toBe(0);
  });

  it('accepts 0, 90, 180, 270 and integral floats of those', () => {
    for (const v of [0, 90, 180, 270]) expect(normalizedRotation(v)).toBe(v);
    expect(normalizedRotation(90.0)).toBe(90);
    expect(VALID_ROTATIONS).toEqual([0, 90, 180, 270]);
  });

  it('rejects everything else', () => {
    for (const v of [45, -90, 360, 90.5, '90', 'NaN', 'Infinity', '-Infinity', true, false, NaN, Infinity, -Infinity, [90], {}]) {
      expect(normalizedRotation(v)).toBeNull();
    }
  });

  it('reads the wire strings of a non-finite rotation as invalid and writes them verbatim', () => {
    for (const wire of ['NaN', 'Infinity', '-Infinity']) {
      expect(rotationFaultKind([{ id: 'a', rotation: wire }])).toBe('invalid');
      expect(rotationFaultLines([{ id: 'a', rotation: wire }])).toContain(`a: rotation ${wire}`);
    }
  });

  it('maps negative zero to 0', () => {
    expect(Object.is(normalizedRotation(-0), 0)).toBe(true);
  });
});

describe('rotationFaultKind', () => {
  it('invalid wins over mixed', () => {
    expect(rotationFaultKind([{ id: 'a', rotation: 0 }, { id: 'b', rotation: 45 }, { id: 'c', rotation: 90 }])).toBe('invalid');
  });

  it('a single valid deck is never mixed; a single invalid deck is refused', () => {
    expect(rotationFaultKind([{ id: 'a', rotation: 90 }])).toBeNull();
    expect(rotationFaultKind([{ id: 'a', rotation: 45 }])).toBe('invalid');
  });

  it('an empty list or a non-list is no fault and never throws', () => {
    expect(rotationFaultKind([])).toBeNull();
    expect(rotationFaultKind(undefined)).toBeNull();
    expect(rotationFaultKind('junk')).toBeNull();
    expect(rotationFaultLines([])).toEqual([]);
    expect(rotationFaultLines(undefined)).toEqual([]);
  });

  it('a null deck entry or a non-string id does not throw and lists with an empty id', () => {
    expect(() => rotationFaultKind([null, { id: 7, rotation: 90 }, { id: 'b', rotation: 0 }])).not.toThrow();
    const lines = rotationFaultLines([null, { id: 7, rotation: 90 }, { id: 'b', rotation: 0 }]);
    expect(lines).toContain(': rotation 90');
    expect(lines).toContain('b: rotation 0');
  });

  it('lists every deck with no truncation, in file order', () => {
    const decks = Array.from({ length: 40 }, (_, i) => ({ id: `d${i}`, rotation: i === 39 ? 90 : 0 }));
    const lines = rotationFaultLines(decks);
    expect(lines.length).toBe(42);
    expect(lines[1]).toBe('d0: rotation 0');
    expect(lines[40]).toBe('d39: rotation 90');
  });
});

describe('ANOTHER_DECK_ROTATION_LINE', () => {
  it('is one line about rotation that never says door', () => {
    expect(ANOTHER_DECK_ROTATION_LINE).toBe(
      "Another deck of this deckplan has a rotation error. Open the deckplan editor to see every deck's rotations.",
    );
    expect(ANOTHER_DECK_ROTATION_LINE).not.toContain('\n');
    expect(ANOTHER_DECK_ROTATION_LINE.toLowerCase()).not.toContain('door');
  });
});
