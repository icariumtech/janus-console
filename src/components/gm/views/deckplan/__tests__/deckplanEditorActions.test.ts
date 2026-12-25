/**
 * deckplanEditorActions: the pure plans that turn a cell or a position into TextEdits
 * (Phase 42 plan 05, D-02, D-03, D-07, B8, A12, T-42-05, T-42-12).
 */
import { describe, it, expect } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { buildAddPoiEdit, buildPositionEdit } from '../deckplanYamlEdits';
import { planDoorMove, planPoiAdd, planPoiMove } from '../deckplanEditorActions';
import { applyTextEdits } from './applyTextEdits';

const DECK_YAML = `# vessel file
name: Edit Vessel   # name comment
decks:
- id: d1   # deck one
  name: Deck One
  rotation: 90   # as cronus
  rooms:
  - id: r1
    name: Room One   # first room
    rects: [{x: 3, y: 0, w: 4, h: 3}]
    poi:
    - {id: p1, name: Beacon, type: marker, icon: marker, position: {x: 4, y: 1}}   # beacon
    - {id: p_centred, name: Centred, type: marker, icon: marker}   # no position key
  - id: r2
    name: Room Two
    rects: [{x: 8, y: 0, w: 4, h: 3}]
    poi:
    - {id: p2, name: Other, type: marker, icon: marker, position: {x: 9, y: 1}}   # other
  poi:
  - {id: p_deck, name: Loose, type: marker, icon: marker, position: {x: 20, y: 20}}   # deck level
`;

interface PlainPoi {
  id: string;
  position?: { x: number; y: number };
  name?: string;
  label?: string;
  type?: string;
  icon?: string;
}
interface PlainDeck {
  rooms: { id: string; poi?: PlainPoi[] }[];
  poi?: PlainPoi[];
}
const deckOf = (text: string): PlainDeck => (parseYaml(text) as { decks: PlainDeck[] }).decks[0];
const roomPoi = (text: string, roomId: string): PlainPoi[] =>
  deckOf(text).rooms.find((r) => r.id === roomId)?.poi ?? [];

describe('planPoiMove: D-03 same-room and no-room drops are the position-only edit', () => {
  it('deep-equals buildPositionEdit(...) for a same-room drop', () => {
    const plan = planPoiMove(DECK_YAML, 'd1', 'p1', { x: 6, y: 1 });
    const direct = buildPositionEdit(DECK_YAML, 'd1', 'p1', 6, 1);
    expect(direct.length).toBeGreaterThan(0);
    expect(plan).toEqual(direct);
  });

  it('deep-equals buildPositionEdit(...) for a drop in no room', () => {
    const plan = planPoiMove(DECK_YAML, 'd1', 'p1', { x: 15, y: 10 });
    expect(plan).toEqual(buildPositionEdit(DECK_YAML, 'd1', 'p1', 15, 10));
  });

  it('writes the integer cell and changes only the position of that POI (A12)', () => {
    const plan = planPoiMove(DECK_YAML, 'd1', 'p1', { x: 6, y: 1 })!;
    const out = applyTextEdits(DECK_YAML, plan);
    expect(roomPoi(out, 'r1').find((p) => p.id === 'p1')?.position).toEqual({ x: 6, y: 1 });
    const before = DECK_YAML.split('\n');
    const after = out.split('\n');
    expect(after).toHaveLength(before.length);
    const changed = after.map((l, i) => (l === before[i] ? -1 : i)).filter((i) => i >= 0);
    expect(changed).toHaveLength(1);
    expect(after[changed[0]]).toContain('# beacon');
  });
});

describe('planPoiMove: a same-room drop patches only the x and y scalars (WR-02)', () => {
  const FLOW_Z = DECK_YAML.replace(
    'position: {x: 4, y: 1}}   # beacon',
    'position: {x: 4, y: 1, z: 7}}   # beacon',
  );
  const BLOCK_Z = DECK_YAML.replace(
    '    - {id: p1, name: Beacon, type: marker, icon: marker, position: {x: 4, y: 1}}   # beacon',
    ['    - id: p1', '      name: Beacon   # beacon', '      position:', '        x: 4', '        y: 1   # row', '        z: 7'].join('\n'),
  );
  const changedLines = (before: string, after: string): number[] => {
    const b = before.split('\n');
    const a = after.split('\n');
    return a.map((l, i) => (l === b[i] ? -1 : i)).filter((i) => i >= 0);
  };

  it('keeps the z key and every other line of a flow position', () => {
    expect(FLOW_Z).not.toBe(DECK_YAML);
    const plan = planPoiMove(FLOW_Z, 'd1', 'p1', { x: 6, y: 2 })!;
    expect(plan).not.toBeNull();
    const out = applyTextEdits(FLOW_Z, plan);
    expect(roomPoi(out, 'r1').find((p) => p.id === 'p1')?.position).toEqual({ x: 6, y: 2, z: 7 });
    expect(out.split('\n')).toHaveLength(FLOW_Z.split('\n').length);
    const changed = changedLines(FLOW_Z, out);
    expect(changed).toHaveLength(1);
    expect(out.split('\n')[changed[0]]).toContain('# beacon');
  });

  it('keeps a block position as block with its z key and comments', () => {
    expect(BLOCK_Z).not.toBe(DECK_YAML);
    const plan = planPoiMove(BLOCK_Z, 'd1', 'p1', { x: 6, y: 2 })!;
    expect(plan).not.toBeNull();
    const out = applyTextEdits(BLOCK_Z, plan);
    expect(roomPoi(out, 'r1').find((p) => p.id === 'p1')?.position).toEqual({ x: 6, y: 2, z: 7 });
    expect(out).toContain('      position:\n        x: 6\n        y: 2   # row\n        z: 7');
    expect(changedLines(BLOCK_Z, out)).toHaveLength(2);
  });

  it('is null for a drop at the POI own cell (nothing to patch)', () => {
    expect(planPoiMove(DECK_YAML, 'd1', 'p1', { x: 4, y: 1 })).toBeNull();
  });
});

describe('planPoiMove: a cross-room drop is the delete-and-add pair', () => {
  it('returns two edits and leaves the POI in the new room list with the new position', () => {
    const plan = planPoiMove(DECK_YAML, 'd1', 'p1', { x: 9, y: 2 })!;
    expect(plan).toHaveLength(2);
    const out = applyTextEdits(DECK_YAML, plan);
    expect(roomPoi(out, 'r1').map((p) => p.id)).not.toContain('p1');
    const moved = roomPoi(out, 'r2').find((p) => p.id === 'p1');
    expect(moved?.position).toEqual({ x: 9, y: 2 });
    // The POI's own source text moves, so its authored keys survive: `name` is not renamed to `label`.
    expect(moved?.name).toBe('Beacon');
    expect(moved?.label).toBeUndefined();
    expect(moved?.type).toBe('marker');
    expect(moved?.icon).toBe('marker');
    expect(roomPoi(out, 'r2').find((p) => p.id === 'p2')?.position).toEqual({ x: 9, y: 1 });
  });

  it('moves a deck-level POI into the room it lands in', () => {
    const plan = planPoiMove(DECK_YAML, 'd1', 'p_deck', { x: 4, y: 1 })!;
    expect(plan).toHaveLength(2);
    const out = applyTextEdits(DECK_YAML, plan);
    expect(roomPoi(out, 'r1').find((p) => p.id === 'p_deck')?.position).toEqual({ x: 4, y: 1 });
    expect(deckOf(out).poi?.map((p) => p.id) ?? []).not.toContain('p_deck');
  });
});

describe('planPoiMove: refusals give no plan', () => {
  it('is null for an unknown POI and an unknown deck', () => {
    expect(planPoiMove(DECK_YAML, 'd1', 'nope', { x: 6, y: 1 })).toBeNull();
    expect(planPoiMove(DECK_YAML, 'nope', 'p1', { x: 6, y: 1 })).toBeNull();
  });

  it('is null for an unparseable buffer', () => {
    expect(planPoiMove('decks: [unclosed\n  - {', 'd1', 'p1', { x: 6, y: 1 })).toBeNull();
    expect(planPoiMove('', 'd1', 'p1', { x: 6, y: 1 })).toBeNull();
  });

  it('is null for a POI with no position key, even when the drop lands in another room (B8)', () => {
    expect(planPoiMove(DECK_YAML, 'd1', 'p_centred', { x: 5, y: 1 })).toBeNull();
    expect(planPoiMove(DECK_YAML, 'd1', 'p_centred', { x: 9, y: 2 })).toBeNull();
  });

  it('is null for a non-finite cell and never throws', () => {
    expect(planPoiMove(DECK_YAML, 'd1', 'p1', { x: Number.NaN, y: 1 })).toBeNull();
    expect(planPoiMove(DECK_YAML, 'd1', 'p1', { x: 1, y: Number.POSITIVE_INFINITY })).toBeNull();
  });
});

describe('planPoiAdd: D-02', () => {
  const OPTS = { id: 'poi_new', name: 'New POI', type: 'marker', icon: 'marker' };

  it('equals buildAddPoiEdit with the marker stub opts', () => {
    const plan = planPoiAdd(DECK_YAML, 'd1', { x: 5, y: 2 }, 'poi_new');
    const direct = buildAddPoiEdit(DECK_YAML, 'd1', 5, 2, OPTS);
    expect(direct).not.toBeNull();
    expect(plan).toEqual(direct);
  });

  it('adds the POI to the room whose floor holds the cell, at the integer cell', () => {
    const plan = planPoiAdd(DECK_YAML, 'd1', { x: 9, y: 2 }, 'poi_new')!;
    const out = applyTextEdits(DECK_YAML, [plan]);
    const added = roomPoi(out, 'r2').find((p) => p.id === 'poi_new');
    expect(added).toMatchObject({ position: { x: 9, y: 2 }, label: 'New POI', type: 'marker', icon: 'marker' });
  });

  it('is null for an unknown deck, an unparseable buffer and a non-finite cell', () => {
    expect(planPoiAdd(DECK_YAML, 'nope', { x: 5, y: 2 }, 'poi_new')).toBeNull();
    expect(planPoiAdd('decks: [unclosed\n  - {', 'd1', { x: 5, y: 2 }, 'poi_new')).toBeNull();
    expect(planPoiAdd(DECK_YAML, 'd1', { x: Number.NaN, y: 2 }, 'poi_new')).toBeNull();
  });
});

describe('planDoorMove: D-07', () => {
  const DOOR_YAML = `# door vessel
decks:
- id: d1   # deck one
  rotation: 90   # rotated
  rooms:
  - {id: a, name: A, rects: [{x: 0, y: 0, w: 6, h: 6}]}
  - {id: b, name: B, rects: [{x: 6, y: 0, w: 6, h: 6}]}
  doors:   # doors list
  - {id: door_flow, rooms: [a, b], position: {x: 6, y: 3, angle: 90}, width: 1, type: standard, status: closed}   # flow door
  - id: door_along   # along door
    rooms: [a, b]
    along: {room: a, side: east}
    type: standard
    status: closed
`;
  const doorOf = (text: string, id: string) =>
    (parseYaml(text) as { decks: { doors: { id: string; position?: unknown }[] }[] }).decks[0].doors.find((d) => d.id === id);

  it('writes only the changed scalar and keeps the angle, every other line byte-identical', () => {
    const plan = planDoorMove(DOOR_YAML, 'd1', 'door_flow', { x: 6, y: 3.5 })!;
    expect(plan).not.toBeNull();
    const out = applyTextEdits(DOOR_YAML, plan);
    expect(doorOf(out, 'door_flow')?.position).toEqual({ x: 6, y: 3.5, angle: 90 });
    const before = DOOR_YAML.split('\n');
    const after = out.split('\n');
    expect(after).toHaveLength(before.length);
    const changed = after.map((l, i) => (l === before[i] ? -1 : i)).filter((i) => i >= 0);
    expect(changed).toHaveLength(1);
    expect(after[changed[0]]).toContain('# flow door');
    expect(after[changed[0]]).toContain('angle: 90');
  });

  it('is null for an along door, an unknown door or deck and an unparseable buffer', () => {
    expect(planDoorMove(DOOR_YAML, 'd1', 'door_along', { x: 6, y: 3.5 })).toBeNull();
    expect(planDoorMove(DOOR_YAML, 'd1', 'nope', { x: 6, y: 3.5 })).toBeNull();
    expect(planDoorMove(DOOR_YAML, 'nope', 'door_flow', { x: 6, y: 3.5 })).toBeNull();
    expect(planDoorMove('decks: [unclosed\n  - {', 'd1', 'door_flow', { x: 6, y: 3.5 })).toBeNull();
  });

  it('is null for a drop at the door current position and for a non-finite position', () => {
    expect(planDoorMove(DOOR_YAML, 'd1', 'door_flow', { x: 6, y: 3 })).toBeNull();
    expect(planDoorMove(DOOR_YAML, 'd1', 'door_flow', { x: Number.NaN, y: 3.5 })).toBeNull();
  });
});
