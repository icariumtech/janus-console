/**
 * parity — the TypeScript scene constants against the Blender source text (Phase 38, D-14 (f)).
 *
 * contract.ts mirrors numbers that live in tools/blender/shapes.py, ship_builders.py and deckplan_to_blend.py (the
 * circle segment count, the slab thicknesses, the door marker size and the deck spacing default). This file makes
 * silent drift between the two rules a test failure.
 * The parser helpers are themselves mutation-tested, so a regex that matches nothing, or ignores the number, or
 * reads a commented line, cannot pass (the doorStatusParity pattern).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DOOR_STATUSES as TYPES_DOOR_STATUSES } from '@/types/encounterMap';
import {
  CIRCLE_SEGMENTS,
  DEFAULT_DECK_SPACING,
  DOOR_H,
  DOOR_STATUSES,
  DOOR_T,
  FLOOR_T,
  ROOM_T,
} from '../contract';

function readRepoFile(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

const NUMBER = '(-?\\d+(?:\\.\\d+)?)';

/** Code part of a Python line: comment text after `#` is dropped, a whole-line comment becomes empty. */
function code(line: string): string {
  const hash = line.indexOf('#');
  return (hash === -1 ? line : line.slice(0, hash)).trim();
}

/** The number in a plain assignment such as `CIRCLE_SEGS = 48`, or null when no such line exists. */
function pythonNumber(text: string, name: string): number | null {
  const re = new RegExp(`^${name}\\s*=\\s*${NUMBER}$`);
  for (const line of text.split('\n')) {
    const m = re.exec(code(line));
    if (m) return Number(m[1]);
  }
  return null;
}

/** The number a tuple assignment gives one name, such as `DOOR_H, DOOR_T = 0.3, 0.35`, or null. */
function pythonTupleNumber(text: string, name: string): number | null {
  for (const line of text.split('\n')) {
    const m = new RegExp(`^([A-Za-z_][A-Za-z_0-9]*(?:\\s*,\\s*[A-Za-z_][A-Za-z_0-9]*)+)\\s*=\\s*(.+)$`).exec(code(line));
    if (!m) continue;
    const names = m[1].split(',').map((s) => s.trim());
    const values = m[2].split(',').map((s) => s.trim());
    const at = names.indexOf(name);
    if (at === -1 || names.length !== values.length || !new RegExp(`^${NUMBER}$`).test(values[at])) continue;
    return Number(values[at]);
  }
  return null;
}

/** The default in `NAME = X.get('key', 3.2)`, or null when no such call exists on a code line. */
function pythonGetDefault(text: string, key: string): number | null {
  const re = new RegExp(`\\.get\\(\\s*['"]${key}['"]\\s*,\\s*${NUMBER}\\s*\\)`);
  for (const line of text.split('\n')) {
    const m = re.exec(code(line));
    if (m) return Number(m[1]);
  }
  return null;
}

/** A name defined either as a plain assignment or in a tuple assignment. */
function pythonConstant(text: string, name: string): number | null {
  return pythonNumber(text, name) ?? pythonTupleNumber(text, name);
}

describe('contract constants equal the Blender source text', () => {
  const shapes = readRepoFile('tools/blender/shapes.py');
  const builders = readRepoFile('tools/blender/ship_builders.py');
  const deckplan = readRepoFile('tools/blender/deckplan_to_blend.py');

  it('every parser finds its number, so a regex that matches nothing cannot pass', () => {
    expect(pythonConstant(shapes, 'CIRCLE_SEGS')).not.toBeNull();
    for (const name of ['FLOOR_T', 'ROOM_T', 'DOOR_H', 'DOOR_T']) {
      expect(pythonConstant(builders, name), name).not.toBeNull();
    }
    expect(pythonGetDefault(deckplan, 'deck_spacing')).not.toBeNull();
  });

  it('CIRCLE_SEGMENTS equals CIRCLE_SEGS in shapes.py (holo_lib.py re-exports it)', () => {
    expect(CIRCLE_SEGMENTS).toBe(pythonConstant(shapes, 'CIRCLE_SEGS'));
  });

  it('FLOOR_T equals ship_builders.py FLOOR_T', () => {
    expect(FLOOR_T).toBe(pythonConstant(builders, 'FLOOR_T'));
  });

  it('ROOM_T equals ship_builders.py ROOM_T', () => {
    expect(ROOM_T).toBe(pythonConstant(builders, 'ROOM_T'));
  });

  it('DOOR_H equals ship_builders.py DOOR_H', () => {
    expect(DOOR_H).toBe(pythonConstant(builders, 'DOOR_H'));
  });

  it('DOOR_T equals ship_builders.py DOOR_T', () => {
    expect(DOOR_T).toBe(pythonConstant(builders, 'DOOR_T'));
  });

  it('DEFAULT_DECK_SPACING equals the deck_spacing default in deckplan_to_blend.py', () => {
    expect(DEFAULT_DECK_SPACING).toBe(pythonGetDefault(deckplan, 'deck_spacing'));
  });

  it('the contract DOOR_STATUSES is the very same array object as the one in the types file', () => {
    expect(DOOR_STATUSES).toBe(TYPES_DOOR_STATUSES);
  });
});

describe('parity parsers (mutation checks)', () => {
  const plain = 'MASTER_FORMAT = 1\nCIRCLE_SEGS = 48\n';
  const tuple = 'FLOOR_T = 0.08   # deck plate\nDOOR_H, DOOR_T = 0.3, 0.35   # door marker\n';
  const spacing = "DECK_SPACING = OVR.get('deck_spacing', 3.2)   # floor-to-floor\n";

  it('pythonNumber reads a plain assignment and follows a changed value', () => {
    expect(pythonNumber(plain, 'CIRCLE_SEGS')).toBe(48);
    expect(pythonNumber(plain.replace('48', '32'), 'CIRCLE_SEGS')).toBe(32);
    expect(pythonNumber(tuple, 'FLOOR_T')).toBe(0.08);
    expect(pythonNumber(tuple.replace('0.08', '0.1'), 'FLOOR_T')).toBe(0.1);
  });

  it('pythonNumber returns null when the line is removed', () => {
    expect(pythonNumber('MASTER_FORMAT = 1\n', 'CIRCLE_SEGS')).toBeNull();
    expect(pythonNumber('', 'CIRCLE_SEGS')).toBeNull();
  });

  it('pythonNumber ignores a commented line and a name that only ends the same way', () => {
    expect(pythonNumber('# CIRCLE_SEGS = 48\n', 'CIRCLE_SEGS')).toBeNull();
    expect(pythonNumber('    # CIRCLE_SEGS = 48\nCIRCLE_SEGS = 12\n', 'CIRCLE_SEGS')).toBe(12);
    expect(pythonNumber('OLD_CIRCLE_SEGS = 48\n', 'CIRCLE_SEGS')).toBeNull();
  });

  it('pythonTupleNumber reads each name of a tuple assignment and follows a changed value', () => {
    expect(pythonTupleNumber(tuple, 'DOOR_H')).toBe(0.3);
    expect(pythonTupleNumber(tuple, 'DOOR_T')).toBe(0.35);
    expect(pythonTupleNumber(tuple.replace('0.35', '0.4'), 'DOOR_T')).toBe(0.4);
    expect(pythonTupleNumber(tuple.replace('0.3,', '0.2,'), 'DOOR_H')).toBe(0.2);
  });

  it('pythonTupleNumber returns null when the line is removed or commented, or the name is absent', () => {
    expect(pythonTupleNumber('FLOOR_T = 0.08\n', 'DOOR_H')).toBeNull();
    expect(pythonTupleNumber(`# ${tuple.split('\n')[1]}\n`, 'DOOR_H')).toBeNull();
    expect(pythonTupleNumber(tuple, 'DOOR_X')).toBeNull();
  });

  it('pythonGetDefault reads the default and follows a changed value', () => {
    expect(pythonGetDefault(spacing, 'deck_spacing')).toBe(3.2);
    expect(pythonGetDefault(spacing.replace('3.2', '4'), 'deck_spacing')).toBe(4);
  });

  it('pythonGetDefault returns null when the call is removed or commented, or the key differs', () => {
    expect(pythonGetDefault('DECK_SPACING = 3.2\n', 'deck_spacing')).toBeNull();
    expect(pythonGetDefault(`# ${spacing}`, 'deck_spacing')).toBeNull();
    expect(pythonGetDefault(spacing, 'room_height')).toBeNull();
  });

  it('pythonConstant reaches both assignment forms', () => {
    expect(pythonConstant(`${plain}${tuple}`, 'CIRCLE_SEGS')).toBe(48);
    expect(pythonConstant(`${plain}${tuple}`, 'DOOR_T')).toBe(0.35);
    expect(pythonConstant(`${plain}${tuple}`, 'FLOOR_T')).toBe(0.08);
  });

  it('a mutated source text breaks parity with the contract (the comparison can fail)', () => {
    const shapes = readRepoFile('tools/blender/shapes.py');
    expect(pythonConstant(shapes.replace(/^CIRCLE_SEGS = 48/m, 'CIRCLE_SEGS = 32'), 'CIRCLE_SEGS')).not.toBe(CIRCLE_SEGMENTS);
    const builders = readRepoFile('tools/blender/ship_builders.py');
    expect(pythonConstant(builders.replace(/^ROOM_T = 0\.12/m, 'ROOM_T = 0.2'), 'ROOM_T')).not.toBe(ROOM_T);
    const deckplan = readRepoFile('tools/blender/deckplan_to_blend.py');
    expect(pythonGetDefault(deckplan.replace("'deck_spacing', 3.2", "'deck_spacing', 4.0"), 'deck_spacing')).not.toBe(
      DEFAULT_DECK_SPACING,
    );
  });
});
