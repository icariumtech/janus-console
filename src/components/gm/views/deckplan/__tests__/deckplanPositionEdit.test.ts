/**
 * buildPositionEdit: refusal set and layout-preservation goldens (Phase 42 plan 13, WR-02, T-42-27, T-42-28).
 * The door builder shares the same `_positionScalarPatches` helper; its own suite is deckplanDoorEdit.test.ts.
 */
import { describe, it, expect } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { buildPositionEdit, type TextEdit } from '../deckplanYamlEdits';
import { applyTextEdits } from './applyTextEdits';

const poiLine = (position: string): string =>
  `decks:\n- id: d1\n  rooms:\n  - id: r1\n    poi:\n    - {id: p1, icon: marker, type: marker, position: ${position}}   # c\n`;

const POI_FLOW = poiLine('{x: 4, y: 1}');

interface Plain {
  decks: { id: string; rooms?: { poi?: { id: string; position?: unknown }[] }[]; poi?: { id: string; position?: unknown }[] }[];
}
const positionOf = (text: string, id = 'p1'): unknown => {
  const deck = (parseYaml(text) as Plain).decks[0];
  const all = [...(deck.rooms ?? []).flatMap((r) => r.poi ?? []), ...(deck.poi ?? [])];
  return all.find((p) => p.id === id)?.position;
};
const noOverlap = (edits: TextEdit[]): boolean =>
  edits.every((e, i) => i === 0 || (e.endLine < edits[i - 1].startLine ||
    (e.endLine === edits[i - 1].startLine && e.endCol <= edits[i - 1].startCol)));

describe('buildPositionEdit: refusals return [] and never throw', () => {
  const refuse = (text: string, x: number, y: number, deck = 'd1', poi = 'p1'): void => {
    expect(() => buildPositionEdit(text, deck, poi, x, y)).not.toThrow();
    expect(buildPositionEdit(text, deck, poi, x, y)).toEqual([]);
  };

  it('refuses NaN and both infinities', () => {
    refuse(POI_FLOW, Number.NaN, 1);
    refuse(POI_FLOW, 5, Number.NaN);
    refuse(POI_FLOW, Number.POSITIVE_INFINITY, 1);
    refuse(POI_FLOW, 5, Number.NEGATIVE_INFINITY);
  });

  it('refuses a magnitude above 1000000', () => {
    refuse(POI_FLOW, 1_000_001, 1);
    refuse(POI_FLOW, 5, -1_000_001);
  });

  it('refuses a quoted-string x and a position missing y', () => {
    refuse(poiLine('{x: "4", y: 1}'), 6, 2);
    refuse(poiLine('{x: 4}'), 6, 2);
  });

  it('refuses a position that is a scalar or a sequence, and a POI with no position', () => {
    refuse(poiLine('5'), 6, 2);
    refuse(poiLine('[4, 1]'), 6, 2);
    refuse(POI_FLOW.replace(', position: {x: 4, y: 1}', ''), 6, 2);
  });

  it('refuses an unknown deck, an unknown POI and an unparseable buffer', () => {
    refuse(POI_FLOW, 6, 2, 'nope');
    refuse(POI_FLOW, 6, 2, 'd1', 'nope');
    refuse('decks: [unclosed\n  - {', 6, 2);
    refuse('', 6, 2);
  });

  it('refuses an own-cell drop (nothing to change)', () => {
    refuse(POI_FLOW, 4, 1);
  });
});

describe('buildPositionEdit: layout-preserving patches', () => {
  it('patches key order y before x without touching the rest', () => {
    const text = poiLine('{y: 1, x: 4}');
    const edits = buildPositionEdit(text, 'd1', 'p1', 6, 2);
    expect(edits).toHaveLength(2);
    expect(noOverlap(edits)).toBe(true);
    const out = applyTextEdits(text, edits);
    expect(out).toBe(text.replace('{y: 1, x: 4}', '{y: 2, x: 6}'));
  });

  it('keeps a block position with an extra key and inline comments', () => {
    const text = [
      'decks:',
      '- id: d1',
      '  poi:',
      '  - id: p1',
      '    position:   # where',
      '      x: 4   # col',
      '      z: 9',
      '      y: 1',
      '    type: marker',
      '',
    ].join('\n');
    const out = applyTextEdits(text, buildPositionEdit(text, 'd1', 'p1', 7, 3));
    expect(out).toBe(text.replace('x: 4', 'x: 7').replace('y: 1', 'y: 3'));
    expect(positionOf(out)).toEqual({ x: 7, z: 9, y: 3 });
  });

  it('patches a POI in a room list and a POI in the deck list the same way', () => {
    const text = `decks:
- id: d1
  rooms:
  - id: r1
    poi:
    - {id: in_room, position: {x: 1, y: 1}}
  poi:
  - {id: on_deck, position: {x: 2, y: 2, z: 5}}
`;
    const a = applyTextEdits(text, buildPositionEdit(text, 'd1', 'in_room', 8, 9));
    expect(positionOf(a, 'in_room')).toEqual({ x: 8, y: 9 });
    expect(positionOf(a, 'on_deck')).toEqual({ x: 2, y: 2, z: 5 });
    const b = applyTextEdits(text, buildPositionEdit(text, 'd1', 'on_deck', 8, 9));
    expect(positionOf(b, 'on_deck')).toEqual({ x: 8, y: 9, z: 5 });
    expect(positionOf(b, 'in_room')).toEqual({ x: 1, y: 1 });
  });

  it('patches only the changed coordinate when one value is unchanged', () => {
    const edits = buildPositionEdit(POI_FLOW, 'd1', 'p1', 4, 3);
    expect(edits).toHaveLength(1);
    expect(edits[0].text).toBe('3');
  });

  it('rounds to 4 decimals and writes negative zero as 0', () => {
    const text = poiLine('{x: 4, y: 1}');
    const out = applyTextEdits(text, buildPositionEdit(text, 'd1', 'p1', 1.23456789, -0));
    expect(positionOf(out)).toEqual({ x: 1.2346, y: 0 });
    expect(out).not.toContain('-0');
  });

  it('writes a value that would round to exponent form as plain 0 (1e-7 rounds to 0)', () => {
    const out = applyTextEdits(POI_FLOW, buildPositionEdit(POI_FLOW, 'd1', 'p1', 1e-7, 1));
    expect(positionOf(out)).toEqual({ x: 0, y: 1 });
    expect(out).not.toMatch(/e-/i);
  });

  it('orders the two edits last-in-file first and they never overlap', () => {
    const edits = buildPositionEdit(POI_FLOW, 'd1', 'p1', 40, 10);
    expect(edits.map((e) => e.text)).toEqual(['10', '40']);
    expect(noOverlap(edits)).toBe(true);
  });

  it('leaves an id that exists only in another deck untouched', () => {
    const text = `decks:
- id: d1
  poi:
  - {id: shared, position: {x: 1, y: 1}}
- id: d2
  poi:
  - {id: only_d2, position: {x: 3, y: 3}}
`;
    expect(buildPositionEdit(text, 'd1', 'only_d2', 5, 5)).toEqual([]);
    const out = applyTextEdits(text, buildPositionEdit(text, 'd2', 'only_d2', 5, 5));
    expect(out).toBe(text.replace('{x: 3, y: 3}', '{x: 5, y: 5}'));
  });
});
