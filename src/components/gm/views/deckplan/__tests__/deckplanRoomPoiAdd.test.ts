/**
 * Tests for the room-level POI add (buildAddPoiEdit via planPoiAdd), plan 42-14.
 *
 * Covers verification gap 2 (review CR-04 and the add half of CR-03):
 * - a room whose `poi:` key is present but empty takes the new item under that key (no second key)
 * - rooms that cannot take a block line safely are refused (no edit), never written into
 * - the indent comes from the room's own keys
 * - a non-finite cell is refused
 */

import { describe, it, expect } from 'vitest';
import { parse as parseYaml, parseDocument } from 'yaml';
import { applyTextEdits } from './applyTextEdits';
import { buildAddPoiEdit } from '../deckplanYamlEdits';
import { planPoiAdd } from '../deckplanEditorActions';

interface ParsedRoom {
  id: string;
  poi?: { id: string; position: { x: number; y: number } }[];
}

const roomsOf = (text: string): ParsedRoom[] =>
  (parseYaml(text) as { decks: { rooms: ParsedRoom[] }[] }).decks[0].rooms;

/** Number of lines whose first non-space text is a `poi:` key. */
const poiKeyLines = (text: string): number => text.split('\n').filter((l) => /^\s*(- )?poi:/.test(l)).length;

/** The lines of `full` left over once `base` is matched as an in-order subsequence; null when it is not one. */
function leftoverLines(base: string[], full: string[]): string[] | null {
  const rest: string[] = [];
  let b = 0;
  for (const line of full) {
    if (b < base.length && line === base[b]) b++;
    else rest.push(line);
  }
  return b === base.length ? rest : null;
}

/** Apply a floor-tap add at (x, y) and return the patched text, asserting the tap produced an edit. */
function addAt(yaml: string, x: number, y: number): string {
  const edit = planPoiAdd(yaml, 'd1', { x, y }, 'new_poi');
  expect(edit).not.toBeNull();
  return applyTextEdits(yaml, [edit!]);
}

/** Assert the shared empty-key outcome: parses, one poi key, one new line, the new POI in room `roomId`. */
function expectSingleInsert(original: string, patched: string, roomId: string, x: number, y: number): void {
  expect(parseDocument(patched).errors).toEqual([]);
  expect(poiKeyLines(patched)).toBe(poiKeyLines(original));
  const rest = leftoverLines(original.split('\n'), patched.split('\n'));
  expect(rest).not.toBeNull();
  expect(rest).toHaveLength(1);
  const room = roomsOf(patched).find((r) => r.id === roomId)!;
  expect(room.poi).toHaveLength(1);
  expect(room.poi![0].id).toBe('new_poi');
  expect(room.poi![0].position).toEqual({ x, y });
}

// ----------------------------------------------------------------
// Task 1: empty `poi:` key
// ----------------------------------------------------------------

const EMPTY_LAST = `name: Vessel   # name comment
decks:
- id: d1   # deck comment
  name: Deck One
  rooms:
  - id: ra   # room a
    name: Room A
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
    poi:
  - id: rb
    name: Room B
    rects:
    - {x: 10, y: 2, w: 4, h: 4}
`;

const EMPTY_MID = `decks:
- id: d1
  rooms:
  - id: ra
    name: Room A
    poi:
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
    type: cargo   # a type
  - id: rb
    name: Room B
    rects:
    - {x: 10, y: 2, w: 4, h: 4}
`;

const EMPTY_COMMENT = `decks:
- id: d1
  rooms:
  - id: ra
    name: Room A
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
    poi:   # none yet
    type: cargo
`;

describe('room-level add: empty poi key (CR-04)', () => {
  it('inserts under an empty poi key that is the last key of the room', () => {
    const patched = addAt(EMPTY_LAST, 3, 3);
    expectSingleInsert(EMPTY_LAST, patched, 'ra', 3, 3);
    // The next room is untouched.
    expect(roomsOf(patched).find((r) => r.id === 'rb')!.poi).toBeUndefined();
  });

  it('inserts under an empty poi key in the middle of the room, leaving the following key untouched', () => {
    const patched = addAt(EMPTY_MID, 4, 4);
    expectSingleInsert(EMPTY_MID, patched, 'ra', 4, 4);
    expect(patched).toContain('    rects:\n    - {x: 2, y: 2, w: 4, h: 4}\n    type: cargo   # a type');
  });

  it('keeps the trailing comment on the key line and puts the item on the next line', () => {
    const patched = addAt(EMPTY_COMMENT, 3, 3);
    expectSingleInsert(EMPTY_COMMENT, patched, 'ra', 3, 3);
    const lines = patched.split('\n');
    const keyIdx = lines.findIndex((l) => l.includes('poi:'));
    expect(lines[keyIdx]).toBe('    poi:   # none yet');
    expect(lines[keyIdx + 1]).toContain('id: new_poi');
    expect(lines[keyIdx + 2]).toBe('    type: cargo');
  });
});

describe('room-level add: existing branches unchanged', () => {
  const BLOCK_LIST = `decks:
- id: d1
  rooms:
  - id: ra
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
    poi:
    - id: multi
      icon: marker
      type: item
      position: {x: 3, y: 3}
    type: cargo
`;
  const NO_KEY = `decks:
- id: d1
  rooms:
  - id: ra
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
    type: cargo
  - id: rb
    rects:
    - {x: 10, y: 2, w: 4, h: 4}
`;

  it('appends after the last line of a multi-line block item at the first dash column', () => {
    const patched = addAt(BLOCK_LIST, 4, 4);
    expect(parseDocument(patched).errors).toEqual([]);
    expect(roomsOf(patched)[0].poi!.map((p) => p.id)).toEqual(['multi', 'new_poi']);
    const lines = patched.split('\n');
    const i = lines.findIndex((l) => l.includes('new_poi'));
    expect(lines[i - 1]).toBe('      position: {x: 3, y: 3}');
    expect(lines[i].startsWith('    - {id: new_poi')).toBe(true);
    expect(lines[i + 1]).toBe('    type: cargo');
  });

  it('adds a poi key and the item after the last key of a room with no poi key', () => {
    const patched = addAt(NO_KEY, 3, 3);
    expect(parseDocument(patched).errors).toEqual([]);
    expect(roomsOf(patched)[0].poi!.map((p) => p.id)).toEqual(['new_poi']);
    const rest = leftoverLines(NO_KEY.split('\n'), patched.split('\n'));
    expect(rest).toHaveLength(2);
    expect(rest![0]).toBe('    poi:');
  });
});

// ----------------------------------------------------------------
// Task 2: refusals, indent from the room's own keys, non-finite cells
// ----------------------------------------------------------------

describe('room-level add: refused shapes write nothing (CR-03 add half, A-14-1)', () => {
  const deck = (room: string): string => `decks:
- id: d1
  poi:
  - {id: deck_poi, name: Loose, type: marker, icon: marker, position: {x: 70, y: 70}}
  rooms:
${room}`;

  const cases: [string, string][] = [
    ['a flow-style room with no poi key', '  - {id: r1, name: A, rects: [{x: 2, y: 2, w: 4, h: 4}]}\n'],
    [
      'a flow-style room with a flow poi list',
      '  - {id: r1, rects: [{x: 2, y: 2, w: 4, h: 4}], poi: [{id: a, position: {x: 3, y: 3}}]}\n',
    ],
    [
      'a block room whose poi value is a flow list',
      '  - id: r1\n    rects:\n    - {x: 2, y: 2, w: 4, h: 4}\n    poi: [{id: a, position: {x: 3, y: 3}}]\n',
    ],
    ['a block room with poi: null', '  - id: r1\n    rects:\n    - {x: 2, y: 2, w: 4, h: 4}\n    poi: null\n'],
    ['a block room with poi: ~', '  - id: r1\n    rects:\n    - {x: 2, y: 2, w: 4, h: 4}\n    poi: ~\n'],
    ['a block room with poi: []', '  - id: r1\n    rects:\n    - {x: 2, y: 2, w: 4, h: 4}\n    poi: []\n'],
    ['a block room with poi followed by a plain string', '  - id: r1\n    rects:\n    - {x: 2, y: 2, w: 4, h: 4}\n    poi: nothing\n'],
  ];

  it.each(cases)('refuses a tap inside %s', (_name, room) => {
    const yaml = deck(room);
    expect(buildAddPoiEdit(yaml, 'd1', 3, 3, { id: 'new_poi' })).toBeNull();
    expect(planPoiAdd(yaml, 'd1', { x: 3, y: 3 }, 'new_poi')).toBeNull();
  });

  it('still adds to the deck list for a cell outside every room', () => {
    const yaml = deck(cases[0][1]);
    const edit = buildAddPoiEdit(yaml, 'd1', 90, 90, { id: 'new_poi' });
    expect(edit).not.toBeNull();
    const patched = applyTextEdits(yaml, [edit!]);
    expect(parseDocument(patched).errors).toEqual([]);
  });
});

describe('room-level add: indent from the room own keys', () => {
  const FOUR_SPACE = `decks:
    - id: d1
      rooms:
          - id: deep
            name: Deep Room
            rects:
                - {x: 2, y: 2, w: 4, h: 4}
            type: cargo
`;

  it('puts poi: and the item at the column of the room keys and parses the item into that room', () => {
    const patched = addAt(FOUR_SPACE, 3, 3);
    expect(parseDocument(patched).errors).toEqual([]);
    const lines = patched.split('\n');
    const idCol = lines.find((l) => l.includes('id: deep'))!.indexOf('id:');
    const poiLine = lines.find((l) => /^\s*poi:/.test(l))!;
    expect(poiLine.indexOf('poi:')).toBe(idCol);
    const itemLine = lines.find((l) => l.includes('id: new_poi'))!;
    expect(itemLine.indexOf('-')).toBe(idCol);
    expect(roomsOf(patched)[0].poi!.map((p) => p.id)).toEqual(['new_poi']);
  });
});

describe('buildAddPoiEdit: non-finite cell (T-42-32)', () => {
  const YAML = `decks:
- id: d1
  rooms:
  - id: ra
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
`;

  it.each([NaN, Infinity, -Infinity])('returns null when x is %s', (bad) => {
    expect(buildAddPoiEdit(YAML, 'd1', bad, 3)).toBeNull();
  });

  it.each([NaN, Infinity, -Infinity])('returns null when y is %s', (bad) => {
    expect(buildAddPoiEdit(YAML, 'd1', 3, bad)).toBeNull();
  });

  it('still adds for a finite cell', () => {
    expect(buildAddPoiEdit(YAML, 'd1', 3, 3, { id: 'new_poi' })).not.toBeNull();
  });
});
