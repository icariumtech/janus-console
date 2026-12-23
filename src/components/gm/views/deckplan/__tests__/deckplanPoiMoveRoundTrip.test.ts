/**
 * Round-trip goldens for the cross-room POI move (plan 42-15, verification gap 1, review CR-01 and CR-02).
 *
 * Each case parses a fixture, moves a POI to a cell inside another room through the real plan, re-parses and
 * compares every key except the position. A move carries the POI's own source text and patches only the two
 * position scalars; the delete half removes only the item's own lines.
 */

import { describe, it, expect } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { planPoiMove } from '../deckplanEditorActions';
import { buildPoiRoomMoveEdit } from '../deckplanYamlEdits';
import { applyTextEdits } from './applyTextEdits';
import {
  assertParses,
  expectEditsDoNotOverlap,
  expectOnlyPositionChanged,
  leftoverLines,
  poiIndex,
} from './poiRoundTrip';

const TRACER_YAML = `name: Round Trip Vessel
decks:
- id: d1
  rooms:
  - id: r1
    rects: [{x: 0, y: 0, w: 4, h: 4}]
    poi:
    - {id: "p,1", icon: terminal, label: 'Bob "the" thing', description: "Keep me", shaft: s1, type: item, position: {x: 1, y: 1}}   # moves with it
    - {id: p9, icon: marker, type: item, position: {x: 2, y: 2}}
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
    poi:
    - {id: q1, icon: marker, type: item, position: {x: 9, y: 1}}
`;

describe('cross-room move: a quoted-label, comma-id POI keeps every authored key (CR-01)', () => {
  it('moves the POI text with only its position patched and the trailing comment kept', () => {
    const edits = planPoiMove(TRACER_YAML, 'd1', 'p,1', { x: 9, y: 2 });
    expect(edits).not.toBeNull();
    expect(edits).toHaveLength(2);
    expectEditsDoNotOverlap(TRACER_YAML, edits!);

    // Delete: exactly the one item line (start of its line to the start of the next line).
    const [del, add] = edits!;
    expect(del.text).toBe('');
    expect(del.startCol).toBe(1);
    expect(del.endCol).toBe(1);
    expect(del.endLine).toBe(del.startLine + 1);
    // Add: a pure insertion at r2's dash column, after its last list line.
    expect(add.startLine).toBe(add.endLine);
    expect(add.startCol).toBe(add.endCol);
    expect(add.text.startsWith('\n    - {id: "p,1"')).toBe(true);

    const out = applyTextEdits(TRACER_YAML, edits!);
    expectOnlyPositionChanged(TRACER_YAML, out, { deckId: 'd1', poiId: 'p,1', to: { x: 9, y: 2 }, toRoomId: 'r2' });
    expect(out).toContain('label: \'Bob "the" thing\', description: "Keep me", shaft: s1');
    expect(out).toContain('position: {x: 9, y: 2}}   # moves with it');

    // r1 keeps p9 and its own text; every original line but the moved item's survives in order.
    const idx = poiIndex(out);
    expect(idx.get('p9')!.owner).toBe('room:r1');
    const base = TRACER_YAML.split('\n').filter((l) => !l.includes('"p,1"'));
    const rest = leftoverLines(base, out.split('\n'));
    expect(rest).not.toBeNull();
    expect(rest).toHaveLength(1);
  });
});

/** A fixture with the moved POI in room r1 as `item` (a block of lines) and a destination room r2. */
const room = (r1Poi: string, r2Poi: string, extraR1 = '') =>
  `name: Shapes
decks:
- id: d1
  name: Deck One
  rooms:
  - id: r1
    rects: [{x: 0, y: 0, w: 4, h: 4}]
${r1Poi}${extraR1}  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
${r2Poi}`;

const R2_LIST = `    poi:
    - {id: q1, icon: marker, type: item, position: {x: 9, y: 1}}
`;

const MOVE_TO = { x: 9, y: 2 };

function move(yaml: string, poiId: string, deckId = 'd1'): { edits: ReturnType<typeof planPoiMove>; out: string } {
  const edits = planPoiMove(yaml, deckId, poiId, MOVE_TO);
  expect(edits).not.toBeNull();
  const out = applyTextEdits(yaml, edits!);
  return { edits, out };
}

describe('cross-room move: block-list source shapes', () => {
  const SOLE_BLOCK = room(
    `    poi:
    - id: bp
      icon: terminal
      description: |
        Line one
          indented line two
        Line three
      position:
        x: 1
        y: 1
        z: 5
`,
    R2_LIST,
    '    name: Room One\n',
  );

  it('moves a sole multi-line block item, drops the bare poi key and keeps the sibling key', () => {
    const { edits, out } = move(SOLE_BLOCK, 'bp');
    expect(edits).toHaveLength(2);
    expectEditsDoNotOverlap(SOLE_BLOCK, edits!);
    expectOnlyPositionChanged(SOLE_BLOCK, out, { deckId: 'd1', poiId: 'bp', to: MOVE_TO, toRoomId: 'r2' });
    const idx = poiIndex(out);
    expect((idx.get('bp')!.poi.position as Record<string, number>).z).toBe(5);
    expect(idx.get('bp')!.poi.description).toBe('Line one\n  indented line two\nLine three\n');
    expect(out).toContain('    name: Room One\n');
    // r1 lost its poi key line along with the sole item.
    const r1Text = out.slice(out.indexOf('- id: r1'), out.indexOf('- id: r2'));
    expect(r1Text).not.toContain('poi:');
  });

  const TWO_BLOCK = room(
    `    poi:
    - id: first
      icon: terminal
      position: {x: 1, y: 1}
    - id: second
      icon: marker
      position: {x: 2, y: 2}
`,
    R2_LIST,
  );

  it('moves the first of two block items and leaves the other untouched', () => {
    const { edits, out } = move(TWO_BLOCK, 'first');
    expectEditsDoNotOverlap(TWO_BLOCK, edits!);
    expectOnlyPositionChanged(TWO_BLOCK, out, { deckId: 'd1', poiId: 'first', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('    - id: second\n      icon: marker\n      position: {x: 2, y: 2}\n');
  });

  it('moves a deck-level sole item with a trailing comment into a room and removes the deck poi key', () => {
    const yaml = `name: Deck Source
decks:
- id: d1
  rooms:
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
    poi:
    - {id: q1, icon: marker, type: item, position: {x: 9, y: 1}}
  poi:
  - {id: dp, icon: marker, type: item, position: {x: 30, y: 30}}   # deck comment
`;
    const { out } = move(yaml, 'dp');
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'dp', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('position: {x: 9, y: 2}}   # deck comment');
    expect(out).not.toMatch(/^ {2}poi:/m);
  });

  it('keeps a three-space dash gap so the keys stay aligned after the move', () => {
    const yaml = room(
      `    poi:
    -   id: wide
        icon: terminal
        position: {x: 1, y: 1}
`,
      R2_LIST,
    );
    const { out } = move(yaml, 'wide');
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'wide', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('    -   id: wide\n        icon: terminal\n        position: {x: 9, y: 2}\n');
  });
});

describe('cross-room move: destination shapes', () => {
  const SRC = `    poi:
    - {id: mv, icon: terminal, label: 'A "b" c', type: item, position: {x: 1, y: 1}}   # note
    - {id: stay, icon: marker, type: item, position: {x: 2, y: 2}}
`;

  const cases: [string, string, string][] = [
    [
      'a list whose last item is a multi-line block item',
      `    poi:
    - {id: q1, icon: marker, type: item, position: {x: 9, y: 1}}
    - id: q2
      description: |
        text
      position:
        x: 10
        y: 1
`,
      'room:r2',
    ],
    [
      'an empty poi key with a key-line comment',
      `    poi:   # keep me
    name: Two
`,
      'room:r2',
    ],
    ['no poi key', '    name: Two\n', 'room:r2'],
  ];

  it.each(cases)('inserts into %s', (_name, r2Poi) => {
    const yaml = room(SRC, r2Poi);
    const { edits, out } = move(yaml, 'mv');
    expect(edits).toHaveLength(2);
    expectEditsDoNotOverlap(yaml, edits!);
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('position: {x: 9, y: 2}}   # note');
    if (r2Poi.includes('# keep me')) expect(out).toContain('poi:   # keep me');
    expect(poiIndex(out).get('stay')!.owner).toBe('room:r1');
  });

  it('writes the dash and keys at the right columns in a four-space-indented document', () => {
    const yaml = `name: Four
decks:
    - id: d1
      rooms:
          - id: r1
            rects: [{x: 0, y: 0, w: 4, h: 4}]
            poi:
                - {id: mv, icon: terminal, type: item, position: {x: 1, y: 1}}
                - {id: stay, icon: marker, type: item, position: {x: 2, y: 2}}
          - id: r2
            rects: [{x: 8, y: 0, w: 4, h: 4}]
            name: Two
`;
    const { out } = move(yaml, 'mv');
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('            name: Two\n            poi:\n            - {id: mv');
  });

  it('re-parents a POI left in room r1 by an earlier fallback when dropped at its own cell, writing no number', () => {
    const yaml = room(
      `    poi:
    - {id: mv, icon: terminal, type: item, position: {x: 9, y: 2}}
`,
      R2_LIST,
    );
    const edits = buildPoiRoomMoveEdit(yaml, 'd1', 'mv', 9, 2);
    expect(edits).toHaveLength(2);
    const out = applyTextEdits(yaml, edits);
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('position: {x: 9, y: 2}}');
  });
});

describe('cross-room move: refused destinations fall back to the position-only edit', () => {
  const SRC = `    poi:
    - {id: mv, icon: terminal, type: item, position: {x: 1, y: 2}}
    - {id: stay, icon: marker, type: item, position: {x: 2, y: 2}}
`;

  const FLOW_ROOM = `name: Flow
decks:
- id: d1
  rooms:
  - id: r1
    rects: [{x: 0, y: 0, w: 4, h: 4}]
    poi:
    - {id: mv, icon: terminal, type: item, position: {x: 1, y: 2}}
    - {id: stay, icon: marker, type: item, position: {x: 2, y: 2}}
  - {id: r2, rects: [{x: 8, y: 0, w: 4, h: 4}], poi: []}
`;

  const FLOW_LIST = room(SRC, `    poi: [{id: q1, icon: marker, type: item, position: {x: 9, y: 1}}]\n`);

  // The POI already sits on row 2, so the position patch is the single `x` scalar.
  it.each([
    ['a flow-style target room', FLOW_ROOM],
    ['a flow target list', FLOW_LIST],
  ])('gives one position patch for %s', (_name, yaml) => {
    const edits = buildPoiRoomMoveEdit(yaml, 'd1', 'mv', 9, 2);
    expect(edits).toHaveLength(1);
    const out = applyTextEdits(yaml, edits);
    assertParses(out);
    const mv = poiIndex(out).get('mv')!;
    expect(mv.owner).toBe('room:r1');
    expect(mv.poi.position).toEqual({ x: 9, y: 2 });
    expect(poiIndex(out).get('stay')!.poi).toEqual(poiIndex(yaml).get('stay')!.poi);
  });
});

describe('cross-room move: sole-item key cleanup stays conservative (A-15-5)', () => {
  const ITEM = '    - {id: mv, icon: terminal, type: item, position: {x: 1, y: 1}}\n';

  it('keeps a poi key line that carries a comment, leaving it empty', () => {
    const yaml = room(`    poi:   # keep this\n${ITEM}`, R2_LIST);
    const { edits, out } = move(yaml, 'mv');
    expect(edits).toHaveLength(2);
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('    poi:   # keep this\n  - id: r2');
  });

  it('keeps the poi key when a comment line sits between the key and the item', () => {
    const yaml = room(`    poi:\n    # about the item\n${ITEM}`, R2_LIST);
    const { out } = move(yaml, 'mv');
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('    poi:\n    # about the item\n  - id: r2');
  });

  it('leaves the other lines of the source room untouched when the moved item is the last of two', () => {
    const yaml = room(
      `    poi:
    - {id: stay, icon: marker, type: item, position: {x: 2, y: 2}}
${ITEM}`,
      R2_LIST,
      '    name: Room One\n',
    );
    const { out } = move(yaml, 'mv');
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('    - {id: stay, icon: marker, type: item, position: {x: 2, y: 2}}\n    name: Room One\n');
  });

  it('moves the sole item of a flow source list and leaves an empty flow list behind', () => {
    const yaml = room(
      '    poi: [{id: mv, icon: terminal, type: item, position: {x: 1, y: 2}}]\n',
      R2_LIST,
    );
    const { edits, out } = move(yaml, 'mv');
    expect(edits).toHaveLength(2);
    expectEditsDoNotOverlap(yaml, edits!);
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('    poi: []\n');
  });
});

describe('cross-room move: flow-list source, tracer (CR-03 delete half, plan 42-16)', () => {
  const FLOW_ROOM_SRC = `name: Flow Source
decks:
- id: d1
  rooms:
  - {id: r1, name: A, rects: [{x: 0, y: 0, w: 4, h: 3}], poi: [{id: p1, label: "Flow one", position: {x: 1, y: 1}}]}   # room line
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
    poi:
    - {id: q1, icon: marker, type: item, position: {x: 9, y: 1}}
`;

  it('moves the only POI out of a flow-style room and keeps the room, its keys and its comment', () => {
    const edits = planPoiMove(FLOW_ROOM_SRC, 'd1', 'p1', MOVE_TO);
    expect(edits).not.toBeNull();
    expect(edits).toHaveLength(2);
    expectEditsDoNotOverlap(FLOW_ROOM_SRC, edits!);

    const out = applyTextEdits(FLOW_ROOM_SRC, edits!);
    expectOnlyPositionChanged(FLOW_ROOM_SRC, out, { deckId: 'd1', poiId: 'p1', to: MOVE_TO, toRoomId: 'r2' });

    // Room r1 survives with its keys, an empty poi list and its trailing comment.
    const deck = (parseYaml(out) as { decks: { rooms: Record<string, unknown>[] }[] }).decks[0];
    const r1 = deck.rooms.find((r) => r.id === 'r1')!;
    expect(r1.name).toBe('A');
    expect(r1.rects).toEqual([{ x: 0, y: 0, w: 4, h: 3 }]);
    expect(r1.poi).toEqual([]);
    expect(out).toContain('poi: []}   # room line');

    // Only the item's own characters left the room line.
    const before = FLOW_ROOM_SRC.split('\n')[4];
    const after = out.split('\n')[4];
    const item = '{id: p1, label: "Flow one", position: {x: 1, y: 1}}';
    expect(before.replace(item, '')).toBe(after);
    // The moved item carries its own source text with only the position patched.
    expect(out).toContain('    - {id: p1, label: "Flow one", position: {x: 9, y: 2}}\n');
  });
});

/** Assert one moved POI re-homed into r2 with the siblings' text untouched; returns the output. */
function expectMoved(yaml: string, poiId: string, siblings: string[] = []): string {
  const { edits, out } = move(yaml, poiId);
  expect(edits).toHaveLength(2);
  expectEditsDoNotOverlap(yaml, edits!);
  expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId, to: MOVE_TO, toRoomId: 'r2' });
  for (const text of siblings) expect(out).toContain(text);
  return out;
}

/** Assert a refused re-parent: exactly one position edit, a parsing buffer, the POI still in its own room. */
function expectRefused(yaml: string, poiId: string, ownerRoom = 'r1'): void {
  const edits = buildPoiRoomMoveEdit(yaml, 'd1', poiId, MOVE_TO.x, MOVE_TO.y);
  expect(edits).toHaveLength(1);
  const out = applyTextEdits(yaml, edits);
  assertParses(out);
  const moved = poiIndex(out).get(poiId)!;
  expect(moved.owner).toBe(`room:${ownerRoom}`);
  expect(moved.poi.position).toEqual(MOVE_TO);
  expect([...poiIndex(out).keys()].sort()).toEqual([...poiIndex(yaml).keys()].sort());
}

describe('cross-room move: flow lists on one line (CR-03 sibling deletion)', () => {
  const A = '{id: pa, icon: marker, position: {x: 1, y: 1}}';
  const B = '{id: pb, icon: marker, position: {x: 2, y: 2}}';
  const C = '{id: pc, icon: marker, position: {x: 3, y: 3}}';

  it('moves the first of two POIs on one line and leaves the second byte-identical', () => {
    const yaml = room(`    poi: [${A}, ${B}]\n`, R2_LIST);
    const out = expectMoved(yaml, 'pa', [`    poi: [${B}]\n`]);
    expect(out).not.toContain('pa, icon: marker, position: {x: 1');
  });

  it('moves the last of two POIs on one line through the comma before it', () => {
    const yaml = room(`    poi: [${A}, ${B}]\n`, R2_LIST);
    expectMoved(yaml, 'pb', [`    poi: [${A}]\n`]);
  });

  it('moves the middle of three POIs and keeps both neighbours byte-identical', () => {
    const yaml = room(`    poi: [${A}, ${B}, ${C}]\n`, R2_LIST);
    expectMoved(yaml, 'pb', [`    poi: [${A}, ${C}]\n`]);
  });

  it('moves a sole item that has a trailing comma and leaves an empty list', () => {
    const yaml = room(`    poi: [${A}, ]\n`, R2_LIST);
    expectMoved(yaml, 'pa', ['    poi: []\n']);
  });

  it('moves one POI out of a flow room that holds two on its line', () => {
    const yaml = `name: Flow
decks:
- id: d1
  rooms:
  - {id: r1, rects: [{x: 0, y: 0, w: 4, h: 4}], poi: [${A}, ${B}]}   # keep
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
${R2_LIST}`;
    expectMoved(yaml, 'pa', [`poi: [${B}]}   # keep`]);
  });

  it('moves one item of a deck-level flow list into a room', () => {
    const yaml = `name: Deck Flow
decks:
- id: d1
  rooms:
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
${R2_LIST}  poi: [${A}, ${B}]
`;
    expectMoved(yaml, 'pa', [`  poi: [${B}]\n`]);
  });
});

describe('cross-room move: multi-line flow lists', () => {
  // Every item already sits on row 2, so a refused item's position patch is the single `x` scalar.
  const list = (id: string, x: number, comma: boolean) =>
    `      {id: ${id}, icon: marker, position: {x: ${x}, y: 2}}${comma ? ',' : ''}\n`;
  const MULTI = room(
    `    poi: [\n${list('fa', 1, true)}${list('fb', 3, true)}${list('fc', 4, false)}    ]\n`,
    R2_LIST,
  );

  it('moves the first item (comma on its own line) and leaves the others', () => {
    const out = expectMoved(MULTI, 'fa', [list('fb', 3, true), list('fc', 4, false)]);
    expect(out).not.toContain('{id: fa, icon: marker, position: {x: 1');
  });

  it('moves a middle item', () => {
    expectMoved(MULTI, 'fb', [list('fa', 1, true), list('fc', 4, false)]);
  });

  it('refuses the last item because its comma is on the previous line', () => {
    expectRefused(MULTI, 'fc');
  });

  it('refuses a flow item that spans lines', () => {
    const yaml = room(
      `    poi: [
      {id: ml,
       icon: marker, position: {x: 1, y: 2}},
      {id: other, icon: marker, position: {x: 4, y: 4}}
    ]\n`,
      R2_LIST,
    );
    expectRefused(yaml, 'ml');
  });
});

describe('cross-room move: CRLF buffers', () => {
  it('moves a sole block item between block lists and keeps every key', () => {
    const lf = room(
      `    poi:
    - {id: mv, icon: terminal, label: "Two words", position: {x: 1, y: 1}}   # note
`,
      R2_LIST,
    );
    const yaml = lf.replace(/\n/g, '\r\n');
    const { edits, out } = move(yaml, 'mv');
    expect(edits).toHaveLength(2);
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'mv', to: MOVE_TO, toRoomId: 'r2' });
    expect(out).toContain('position: {x: 9, y: 2}}   # note');
  });

  it('moves a flow-list item in a CRLF buffer', () => {
    const lf = room(
      `    poi: [{id: pa, icon: marker, position: {x: 1, y: 1}}, {id: pb, icon: marker, position: {x: 2, y: 2}}]\n`,
      R2_LIST,
    );
    const yaml = lf.replace(/\n/g, '\r\n');
    const { out } = move(yaml, 'pa');
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: 'pa', to: MOVE_TO, toRoomId: 'r2' });
  });
});

describe('cross-room move: every source shape by every block destination', () => {
  type Source = { id: string; build: (r2Poi: string) => string };
  const ITEM = (id: string) => `{id: ${id}, icon: marker, type: item, position: {x: 1, y: 1}}`;

  const sources: Source[] = [
    {
      id: 'p,1',
      build: (r2) =>
        room(
          `    poi:
    - {id: "p,1", icon: terminal, label: 'Bob "the" thing', description: "Keep", shaft: s1, type: item, position: {x: 1, y: 1}}   # c
    - ${ITEM('stay')}
`,
          r2,
        ),
    },
    {
      id: 'bp',
      build: (r2) =>
        room(
          `    poi:
    - id: bp
      description: |
        Line one
          two
      position:
        x: 1
        y: 1
        z: 5
`,
          r2,
          '    name: Room One\n',
        ),
    },
    {
      id: 'first',
      build: (r2) =>
        room(
          `    poi:
    - id: first
      icon: terminal
      position: {x: 1, y: 1}
    - ${ITEM('second')}
`,
          r2,
        ),
    },
    {
      id: 'dp',
      build: (r2) => `name: Deck
decks:
- id: d1
  rooms:
  - id: r1
    rects: [{x: 0, y: 0, w: 4, h: 4}]
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
${r2}  poi:
  - ${ITEM('dp')}   # deck comment
`,
    },
    {
      id: 'wide',
      build: (r2) =>
        room(
          `    poi:
    -   id: wide
        icon: terminal
        position: {x: 1, y: 1}
`,
          r2,
        ),
    },
    {
      id: 'fs',
      build: (r2) => `name: Flow Room
decks:
- id: d1
  rooms:
  - {id: r1, name: A, rects: [{x: 0, y: 0, w: 4, h: 4}], poi: [${ITEM('fs')}]}   # room line
  - id: r2
    rects: [{x: 8, y: 0, w: 4, h: 4}]
${r2}`,
    },
    { id: 'one', build: (r2) => room(`    poi: [${ITEM('one')}, ${ITEM('two')}]\n`, r2) },
    { id: 'two', build: (r2) => room(`    poi: [${ITEM('one')}, ${ITEM('two')}]\n`, r2) },
  ];

  const destinations: [string, string][] = [
    ['an existing list', R2_LIST],
    ['an empty poi key', '    poi:\n'],
    ['no poi key', '    name: Two\n'],
  ];

  const matrix = sources.flatMap((s) => destinations.map(([dn, dp]) => [s.id, dn, s, dp] as const));

  it.each(matrix)('moves %s into %s', (_id, _dn, source, destPoi) => {
    const yaml = source.build(destPoi);
    const edits = planPoiMove(yaml, 'd1', source.id, MOVE_TO);
    expect(edits).not.toBeNull();
    expect(edits).toHaveLength(2);
    expectEditsDoNotOverlap(yaml, edits!);
    const out = applyTextEdits(yaml, edits!);
    expectOnlyPositionChanged(yaml, out, { deckId: 'd1', poiId: source.id, to: MOVE_TO, toRoomId: 'r2' });
  });
});
