/**
 * buildDoorPositionEdit - the surgical, refusing writer for one door's `position` x and y
 * (Phase 42 plan 02, D-07, EDIT-08, T-42-05, T-42-06, T-42-07).
 */
import { describe, it, expect } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { buildDoorPositionEdit, type TextEdit } from '../deckplanYamlEdits';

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

const DOORS_YAML = `# ship file
name: Door Vessel   # name comment
decks:
- id: d1   # deck one
  name: Deck One
  doors:   # doors list
  - {id: door_flow, rooms: [a, b], position: {x: 26, y: 32, angle: 0}, width: 1, type: standard, status: closed}   # flow door
  - id: door_block   # block door
    rooms: [a, b]   # rooms
    position:   # pos
      y: 8   # y first
      x: 4   # x second
      angle: 90   # angle
    width: 2
    type: standard
    status: open   # status
  - id: door_along
    rooms: [a, b]
    along: {room: a, side: east}
    type: standard
    status: closed
  - id: dupe
    rooms: [a, b]
    position: {x: 1, y: 1, angle: 0}
    type: standard
    status: closed
  - id: dupe
    rooms: [a, b]
    position: {x: 2, y: 2, angle: 0}
    type: standard
    status: closed
  - id: no_position
    rooms: [a, b]
    type: standard
    status: closed
  - id: bad_position
    rooms: [a, b]
    position: [1, 2]
    type: standard
    status: closed
  - id: no_y
    rooms: [a, b]
    position: {x: 3, angle: 0}
    type: standard
    status: closed
  - id: quoted_x
    rooms: [a, b]
    position: {x: "3", y: 4, angle: 0}
    type: standard
    status: closed
  - id: "evil: {x: 1}, #"
    rooms: [a, b]
    position: {x: 7, y: 7, angle: 0}
    type: standard
    status: closed
  - id: "   "
    rooms: [a, b]
    position: {x: 9, y: 9, angle: 0}
    type: standard
    status: closed
  - id: 12
    rooms: [a, b]
    position: {x: 9, y: 9, angle: 0}
    type: standard
    status: closed
- id: d2   # deck two
  name: Deck Two
  doors:
  - {id: door_flow, rooms: [c, d], position: {x: 11, y: 12, angle: 0}, type: standard, status: closed}   # d2 flow door
`;

interface ParsedDoor {
  id: unknown;
  position: { x: number; y: number; angle: number };
}
const doorsOf = (text: string, deckIndex: number): ParsedDoor[] =>
  (parseYaml(text) as { decks: { doors: ParsedDoor[] }[] }).decks[deckIndex].doors;

describe('buildDoorPositionEdit: flow style', () => {
  it('changes only the 26 of `x: 26`, leaving y, angle, braces and every other line', () => {
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 27.5, 32);
    expect(edits).toHaveLength(1);
    expect(edits[0].text).toBe('27.5');
    const patched = applyEdits(DOORS_YAML, edits);
    expect(patched).toBe(
      DOORS_YAML.replace('position: {x: 26, y: 32, angle: 0}', 'position: {x: 27.5, y: 32, angle: 0}'),
    );
  });

  it('patches both scalars when both change, last-in-file first', () => {
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 27.5, 33);
    expect(edits).toHaveLength(2);
    expect(edits[0].startCol).toBeGreaterThan(edits[1].startCol);
    const patched = applyEdits(DOORS_YAML, edits);
    expect(patched).toBe(
      DOORS_YAML.replace('position: {x: 26, y: 32, angle: 0}', 'position: {x: 27.5, y: 33, angle: 0}'),
    );
  });

  it('parses after the edit with the new x and y and the old angle', () => {
    const patched = applyEdits(DOORS_YAML, buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 27.5, 33));
    const door = doorsOf(patched, 0).find((d) => d.id === 'door_flow')!;
    expect(door.position).toEqual({ x: 27.5, y: 33, angle: 0 });
  });
});

describe('buildDoorPositionEdit: block style', () => {
  it('patches the two scalars only, with y listed before x, keeping every comment', () => {
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_block', 5, 9);
    expect(edits).toHaveLength(2);
    const patched = applyEdits(DOORS_YAML, edits);
    expect(patched).toBe(DOORS_YAML.replace('y: 8   # y first', 'y: 9   # y first').replace('x: 4   # x second', 'x: 5   # x second'));
    expect(doorsOf(patched, 0).find((d) => d.id === 'door_block')!.position).toEqual({ x: 5, y: 9, angle: 90 });
  });
});

describe('buildDoorPositionEdit: scope', () => {
  it('leaves the same id in another deck untouched', () => {
    const patched = applyEdits(DOORS_YAML, buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 27.5, 33));
    expect(doorsOf(patched, 1)[0].position).toEqual({ x: 11, y: 12, angle: 0 });
    const d2 = applyEdits(DOORS_YAML, buildDoorPositionEdit(DOORS_YAML, 'd2', 'door_flow', 20, 21));
    expect(doorsOf(d2, 1)[0].position).toEqual({ x: 20, y: 21, angle: 0 });
    expect(doorsOf(d2, 0)[0].position).toEqual({ x: 26, y: 32, angle: 0 });
  });
});

describe('buildDoorPositionEdit: number formatting', () => {
  it('rounds to 4 decimals before writing and drops an edit equal to the old value', () => {
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 27.00000001, 32.0000000004);
    expect(edits).toHaveLength(1);
    expect(edits[0].text).toBe('27');
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 26.000000001, 32)).toEqual([]);
  });

  it('writes negative zero as 0', () => {
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_block', -0, -0.00001);
    expect(edits.map((e) => e.text).sort()).toEqual(['0', '0']);
    const patched = applyEdits(DOORS_YAML, edits);
    expect(patched).not.toContain('-0');
  });

  it('returns [] when both new values equal the old ones', () => {
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 26, 32)).toEqual([]);
  });

  it('writes plain decimal text for small fractions (never exponent form)', () => {
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 0.0001, 999999.9999);
    expect(edits.map((e) => e.text).sort()).toEqual(['0.0001', '999999.9999']);
    for (const e of edits) expect(e.text).not.toMatch(/e/i);
  });
});

describe('buildDoorPositionEdit: refusals return []', () => {
  it('refuses an along door', () => {
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_along', 5, 5)).toEqual([]);
  });

  it('refuses an unknown door id and an unknown deck', () => {
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'nope', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'nope', 'door_flow', 5, 5)).toEqual([]);
  });

  it('refuses a duplicate id inside one deck', () => {
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'dupe', 5, 5)).toEqual([]);
  });

  it('refuses a blank, whitespace or non-string id argument and a door with a non-string id', () => {
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', '', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', '   ', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 12 as unknown as string, 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', null as unknown as string, 5, 5)).toEqual([]);
  });

  it('refuses a missing position, a non-map position, a missing y and a quoted x', () => {
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'no_position', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'bad_position', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'no_y', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'quoted_x', 5, 5)).toEqual([]);
  });

  it('refuses an unparseable buffer without throwing', () => {
    expect(() => buildDoorPositionEdit('garbage: [', 'd1', 'door_flow', 5, 5)).not.toThrow();
    expect(buildDoorPositionEdit('garbage: [', 'd1', 'door_flow', 5, 5)).toEqual([]);
    expect(buildDoorPositionEdit('', 'd1', 'door_flow', 5, 5)).toEqual([]);
  });

  it('refuses non-finite and absurd coordinates (T-42-06)', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 1000001, -1000001, 1e21]) {
      expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', bad, 5)).toEqual([]);
      expect(buildDoorPositionEdit(DOORS_YAML, 'd1', 'door_flow', 5, bad)).toEqual([]);
    }
  });
});

describe('buildDoorPositionEdit: hostile ids (T-42-05)', () => {
  it('matches an id full of YAML control characters and emits numbers only', () => {
    const id = 'evil: {x: 1}, #';
    const edits = buildDoorPositionEdit(DOORS_YAML, 'd1', id, 8, 9);
    expect(edits).toHaveLength(2);
    for (const e of edits) expect(e.text).toMatch(/^-?\d+(\.\d+)?$/);
    const patched = applyEdits(DOORS_YAML, edits);
    expect(doorsOf(patched, 0).find((d) => d.id === id)!.position).toEqual({ x: 8, y: 9, angle: 0 });
  });
});
