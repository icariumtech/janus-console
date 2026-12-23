/**
 * Tests for deckplanYamlEdits.ts — buildPositionEdit and buildAddPoiEdit
 *
 * Covers:
 * - buildPositionEdit: scalar x/y patches (flow and block layout kept)
 * - buildPositionEdit: returns [] for unknown ids and broken YAML (never throws)
 * - buildAddPoiEdit (poi-exists): inserts at end of existing poi seq
 * - buildAddPoiEdit (poi-absent): inserts new poi: key + first item
 * - buildAddPoiEdit: defaults name "New POI", type/icon "marker"
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parse as parseYaml } from 'yaml';
import { applyTextEdits } from './applyTextEdits';
import { buildPositionEdit, buildAddPoiEdit, buildPoiRoomMoveEdit, type TextEdit } from '../deckplanYamlEdits';

const FIXTURE_PATH = resolve(__dirname, '../__fixtures__/deckplan.fixture.yaml');
const FIXTURE_TEXT = readFileSync(FIXTURE_PATH, 'utf8');

// ----------------------------------------------------------------
// buildPositionEdit
// ----------------------------------------------------------------

describe('buildPositionEdit', () => {
  const apply = (text: string, edits: TextEdit[]) => applyTextEdits(text, edits);

  it('returns [] for an unknown poiId', () => {
    expect(buildPositionEdit(FIXTURE_TEXT, 'main_deck', 'nonexistent_poi', 10, 20)).toEqual([]);
  });

  it('returns [] for an unknown deckId', () => {
    expect(buildPositionEdit(FIXTURE_TEXT, 'nonexistent_deck', 'poi_alpha', 10, 20)).toEqual([]);
  });

  it('returns [] on broken YAML without throwing', () => {
    expect(() => buildPositionEdit('garbage: [', 'main_deck', 'poi_alpha', 5, 7)).not.toThrow();
    expect(buildPositionEdit('garbage: [', 'main_deck', 'poi_alpha', 5, 7)).toEqual([]);
  });

  it('returns one scalar edit per changed coordinate, last-in-file first', () => {
    const edits = buildPositionEdit(FIXTURE_TEXT, 'main_deck', 'poi_alpha', 10, 20);
    expect(edits).toHaveLength(2);
    // y (4 -> 20) sits after x (5 -> 10) on the same line, so it comes first.
    expect(edits.map((e) => e.text)).toEqual(['20', '10']);
    for (const e of edits) {
      expect(e.startLine).toBeGreaterThanOrEqual(1);
      expect(e.startCol).toBeGreaterThanOrEqual(1);
      expect(e.endLine).toBeGreaterThanOrEqual(e.startLine);
    }
  });

  it('applying the edits changes only the two numbers on the POI line', () => {
    const edits = buildPositionEdit(FIXTURE_TEXT, 'main_deck', 'poi_alpha', 10, 20);
    const patched = apply(FIXTURE_TEXT, edits);
    expect(patched).toContain('position: {x: 10, y: 20}}');
    expect(patched).not.toContain('{x: 5, y: 4}');
    expect(patched.split('\n')).toHaveLength(FIXTURE_TEXT.split('\n').length);
  });

  it('patches a block-style position without collapsing it', () => {
    const blockYaml = [
      'name: Test',
      'decks:',
      '- id: main_deck',
      '  name: Main',
      '  rooms: []',
      '  poi:',
      '  - id: poi_block',
      '    name: Block POI',
      '    type: objective',
      '    icon: marker',
      '    position:',
      '      x: 1',
      '      y: 2',
    ].join('\n');
    const edits = buildPositionEdit(blockYaml, 'main_deck', 'poi_block', 5, 7);
    expect(edits).toHaveLength(2);
    const patched = apply(blockYaml, edits);
    expect(patched).toContain('    position:\n      x: 5\n      y: 7');
    expect(patched.split('\n')).toHaveLength(blockYaml.split('\n').length);
  });
});

// ----------------------------------------------------------------
// buildAddPoiEdit
// ----------------------------------------------------------------

describe('buildAddPoiEdit', () => {
  it('returns null for an unknown deckId', () => {
    const result = buildAddPoiEdit(FIXTURE_TEXT, 'nonexistent_deck', 3, 4);
    expect(result).toBeNull();
  });

  it('returns null on broken YAML without throwing', () => {
    expect(() => buildAddPoiEdit('garbage: [', 'main_deck', 3, 4)).not.toThrow();
    expect(buildAddPoiEdit('garbage: [', 'main_deck', 3, 4)).toBeNull();
  });

  describe('poi-exists branch (main_deck has a poi: list)', () => {
    it('returns a TextEdit for insertion', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 7, 10);
      expect(edit).not.toBeNull();
    });

    it('inserted text contains default name "New POI"', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 7, 10);
      expect(edit!.text).toContain('New POI');
    });

    it('inserted text contains default type "marker"', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 7, 10);
      expect(edit!.text).toContain('marker');
    });

    it('inserted text contains the given x and y coordinates', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 7, 10);
      expect(edit!.text).toContain('7');
      expect(edit!.text).toContain('10');
    });

    it('opts override the defaults', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 3, 4, {
        name: 'Custom Name',
        type: 'hazard',
        icon: 'reactor core',
      });
      expect(edit!.text).toContain('Custom Name');
      expect(edit!.text).toContain('hazard');
      expect(edit!.text).toContain('reactor core');
    });

    it('insertion point is at end of existing poi seq (startLine >= poi list line)', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 7, 10);
      expect(edit).not.toBeNull();
      // The insertion should be within the main_deck poi area (not at beginning of file)
      expect(edit!.startLine).toBeGreaterThan(1);
    });

    it('applying edit adds a new poi item to the existing list', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'main_deck', 7, 10);
      expect(edit).not.toBeNull();
      // Apply: the edit is an insertion (startLine==endLine, replacement text is the new content)
      const lines = FIXTURE_TEXT.split('\n');
      const startIdx = edit!.startLine - 1;
      const endIdx = edit!.endLine - 1;
      const startCol = edit!.startCol - 1;
      const endCol = edit!.endCol - 1;
      const before = lines[startIdx].slice(0, startCol);
      const after = lines[endIdx].slice(endCol);
      lines[startIdx] = before + edit!.text + after;
      if (endIdx > startIdx) {
        lines.splice(startIdx + 1, endIdx - startIdx);
      }
      const patched = lines.join('\n');
      // Should still contain the original poi
      expect(patched).toContain('poi_alpha');
      // And the new inserted content
      expect(patched).toContain('New POI');
    });
  });

  describe('poi-absent branch (lower_deck has no poi: list)', () => {
    it('returns a TextEdit for insertion', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'lower_deck', 5, 9);
      expect(edit).not.toBeNull();
    });

    it('inserted text contains a poi: key and the new item', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'lower_deck', 5, 9);
      expect(edit!.text).toContain('poi:');
      expect(edit!.text).toContain('New POI');
    });

    it('inserted text contains x and y coordinates', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'lower_deck', 5, 9);
      expect(edit!.text).toContain('5');
      expect(edit!.text).toContain('9');
    });

    it('applying edit does NOT swallow the next sibling or EOF', () => {
      const edit = buildAddPoiEdit(FIXTURE_TEXT, 'lower_deck', 5, 9);
      expect(edit).not.toBeNull();
      const lines = FIXTURE_TEXT.split('\n');
      const startIdx = edit!.startLine - 1;
      const endIdx = edit!.endLine - 1;
      const startCol = edit!.startCol - 1;
      const endCol = edit!.endCol - 1;
      const before = lines[startIdx].slice(0, startCol);
      const after = lines[endIdx].slice(endCol);
      lines[startIdx] = before + edit!.text + after;
      if (endIdx > startIdx) {
        lines.splice(startIdx + 1, endIdx - startIdx);
      }
      const patched = lines.join('\n');
      // Must still contain both deck ids
      expect(patched).toContain('main_deck');
      expect(patched).toContain('lower_deck');
      // New poi content present
      expect(patched).toContain('poi:');
      expect(patched).toContain('New POI');
    });
  });
});

// ----------------------------------------------------------------
// Phase 42 plan 02: footprint-aware room membership (B1, D-02, D-03)
// ----------------------------------------------------------------

/** Apply 1-based line/col TextEdits to text, last-in-file first so earlier offsets stay valid. */
function applyEdits(text: string, edits: TextEdit[]): string {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const offsetOf = (line: number, col: number): number => (line - 1 < starts.length ? starts[line - 1] + col - 1 : text.length);
  const sorted = [...edits].sort((a, b) => b.startLine - a.startLine || b.startCol - a.startCol);
  let out = text;
  for (const e of sorted) {
    out = out.slice(0, offsetOf(e.startLine, e.startCol)) + e.text + out.slice(offsetOf(e.endLine, e.endCol));
  }
  return out;
}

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

const MEMBERSHIP_YAML = `# ship file
name: Membership Vessel   # name comment
decks:
- id: d1   # deck comment
  name: Deck One
  rooms:
  - id: rect_a   # rect a
    name: Rect A
    rects:
    - {x: 2, y: 2, w: 4, h: 4}   # a geometry
    poi:
    - {id: p_existing, icon: marker, type: item, position: {x: 3, y: 3}}   # existing poi
  - id: rect_b   # rect b
    name: Rect B
    rects:
    - {x: 10, y: 2, w: 4, h: 4}   # b geometry
    type: cargo   # b type
  - id: circ
    name: Circle Room
    circle: {cx: 20, cy: 4, r: 3}   # circle geometry
    type: lab   # circle type
  - id: poly
    name: Poly Room
    polygon:
    - [26, 0]
    - [32, 0]
    - [32, 6]
    - [26, 6]
    type: bay   # poly type
  - id: ring
    name: Ring Room
    polygon:
    - [40, 0]
    - [52, 0]
    - [52, 12]
    - [40, 12]
    holes:
    - - [44, 4]
      - [48, 4]
      - [48, 8]
      - [44, 8]
    type: hold   # ring type
  poi:
  - {id: deck_poi, name: Loose, type: marker, icon: marker, position: {x: 70, y: 70}}   # deck poi
`;

interface ParsedDeck {
  rooms: { id: string; poi?: { id: string; position: { x: number; y: number } }[] }[];
  poi?: { id: string; position: { x: number; y: number } }[];
}
const deckOf = (text: string): ParsedDeck => (parseYaml(text) as { decks: ParsedDeck[] }).decks[0];
const roomPoiIds = (text: string, roomId: string): string[] =>
  (deckOf(text).rooms.find((r) => r.id === roomId)?.poi ?? []).map((p) => p.id);
const deckPoiIds = (text: string): string[] => (deckOf(text).poi ?? []).map((p) => p.id);

describe('buildAddPoiEdit: room membership by footprint (D-02)', () => {
  const addAt = (x: number, y: number) => {
    const edit = buildAddPoiEdit(MEMBERSHIP_YAML, 'd1', x, y, { id: 'new_poi' });
    expect(edit).not.toBeNull();
    return applyEdits(MEMBERSHIP_YAML, [edit!]);
  };

  it('adds to a RECT room that has no poi list yet, and not to the deck list', () => {
    const patched = addAt(11, 3);
    expect(roomPoiIds(patched, 'rect_b')).toEqual(['new_poi']);
    expect(deckPoiIds(patched)).toEqual(['deck_poi']);
  });

  it('adds to a RECT room that already has a poi list, after the existing item', () => {
    const patched = addAt(4, 4);
    expect(roomPoiIds(patched, 'rect_a')).toEqual(['p_existing', 'new_poi']);
    expect(deckPoiIds(patched)).toEqual(['deck_poi']);
  });

  it('adds to a CIRCLE room', () => {
    const patched = addAt(20, 4);
    expect(roomPoiIds(patched, 'circ')).toEqual(['new_poi']);
    expect(deckPoiIds(patched)).toEqual(['deck_poi']);
  });

  it('adds to a POLYGON room', () => {
    const patched = addAt(28, 2);
    expect(roomPoiIds(patched, 'poly')).toEqual(['new_poi']);
    expect(deckPoiIds(patched)).toEqual(['deck_poi']);
  });

  it('adds to a polygon-with-hole room on the ring, and to the deck list inside the hole', () => {
    const onRing = addAt(41, 1);
    expect(roomPoiIds(onRing, 'ring')).toEqual(['new_poi']);
    const inHole = addAt(45, 5);
    expect(roomPoiIds(inHole, 'ring')).toEqual([]);
    expect(deckPoiIds(inHole)).toEqual(['deck_poi', 'new_poi']);
  });

  it('adds to the deck list for a cell outside every room (fallback kept)', () => {
    const patched = addAt(90, 90);
    expect(deckPoiIds(patched)).toEqual(['deck_poi', 'new_poi']);
  });

  it('resolves a cell whose corner is exactly on the room corner by its centre', () => {
    const patched = addAt(2, 2);
    expect(roomPoiIds(patched, 'rect_a')).toEqual(['p_existing', 'new_poi']);
  });

  it('writes the integer cell as the position and leaves every other line byte-identical', () => {
    const patched = addAt(11, 3);
    const rest = leftoverLines(MEMBERSHIP_YAML.split('\n'), patched.split('\n'));
    expect(rest).not.toBeNull();
    // Only the inserted `poi:` key and the one new item line are new.
    expect(rest).toHaveLength(2);
    expect(rest!.join('\n')).toContain('position: {x: 11, y: 3}');
    expect(rest!.join('\n')).toContain('id: new_poi');
  });
});

describe('buildPoiRoomMoveEdit: room membership by footprint (D-03)', () => {
  it('moves a POI from room A to a cell inside RECT room B with a delete-and-add pair', () => {
    const edits = buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 11, 3);
    expect(edits).toHaveLength(2);
    const patched = applyEdits(MEMBERSHIP_YAML, edits);
    expect(roomPoiIds(patched, 'rect_b')).toEqual(['p_existing']);
    expect(roomPoiIds(patched, 'rect_a')).toEqual([]);
    const moved = deckOf(patched).rooms.find((r) => r.id === 'rect_b')!.poi![0];
    expect(moved.position).toEqual({ x: 11, y: 3 });
  });

  it('keeps every other line byte-identical across a cross-room move', () => {
    const edits = buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 11, 3);
    const patched = applyEdits(MEMBERSHIP_YAML, edits);
    const original = MEMBERSHIP_YAML.split('\n');
    // The old item line and its now-empty `poi:` key line are the only removed lines.
    const removed = original.filter((l) => l.includes('id: p_existing') || l === '    poi:');
    expect(removed).toHaveLength(2);
    const base = original.filter((l) => !removed.includes(l));
    const rest = leftoverLines(base, patched.split('\n'));
    expect(rest).not.toBeNull();
    expect(rest).toHaveLength(2); // the new `poi:` key and the re-added item
  });

  it('moves into a CIRCLE room and a POLYGON room', () => {
    const toCircle = applyEdits(MEMBERSHIP_YAML, buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 20, 4));
    expect(roomPoiIds(toCircle, 'circ')).toEqual(['p_existing']);
    const toPoly = applyEdits(MEMBERSHIP_YAML, buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 28, 2));
    expect(roomPoiIds(toPoly, 'poly')).toEqual(['p_existing']);
  });

  it('gives position-only scalar edits (x and y) for a drop inside the POI own room', () => {
    const edits = buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 4, 5);
    expect(edits).toEqual(buildPositionEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 4, 5));
    expect(edits.length).toBeGreaterThan(0);
    expect(edits.length).toBeLessThanOrEqual(2);
    const patched = applyEdits(MEMBERSHIP_YAML, edits);
    expect(roomPoiIds(patched, 'rect_a')).toEqual(['p_existing']);
    const original = MEMBERSHIP_YAML.split('\n');
    const after = patched.split('\n');
    expect(after).toHaveLength(original.length);
    const changed = after.filter((l, i) => l !== original[i]);
    expect(changed).toHaveLength(1);
    expect(changed[0]).toContain('position: {x: 4, y: 5}');
    expect(changed[0]).toContain('# existing poi');
  });

  it('gives position-only scalar edits for a drop outside every room (2D fallback kept)', () => {
    const edits = buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 90, 90);
    expect(edits).toEqual(buildPositionEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 90, 90));
    expect(edits).toHaveLength(2);
    const patched = applyEdits(MEMBERSHIP_YAML, edits);
    expect(roomPoiIds(patched, 'rect_a')).toEqual(['p_existing']);
    expect(patched).toContain('position: {x: 90, y: 90}');
  });

  it('treats a drop inside a hole as outside the room', () => {
    const edits = buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 45, 5);
    expect(edits).toEqual(buildPositionEdit(MEMBERSHIP_YAML, 'd1', 'p_existing', 45, 5));
    expect(edits).toHaveLength(2);
  });

  it('returns [] for an unknown POI, an unknown deck and an unparseable buffer', () => {
    expect(buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'd1', 'nope', 11, 3)).toEqual([]);
    expect(buildPoiRoomMoveEdit(MEMBERSHIP_YAML, 'nope', 'p_existing', 11, 3)).toEqual([]);
    expect(buildPoiRoomMoveEdit('garbage: [', 'd1', 'p_existing', 11, 3)).toEqual([]);
  });
});
