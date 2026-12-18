/**
 * editorPick (Phase 42 plan 04, D-04, D-11, A15): the pure pick rules of the 3D deckplan editor.
 */
import { describe, it, expect } from 'vitest';
import {
  EDITOR_PROXY_HALF_PX,
  labelProxyTargets,
  pickEditorTarget,
  type EditorPickTarget,
} from '../editorPick';
import { PICK_RADIUS_PX } from '../../camera/gestures';

const door = (id: string, x: number, y: number): EditorPickTarget => ({ kind: 'door', id, x, y });
const poi = (id: string, x: number, y: number): EditorPickTarget => ({ kind: 'poi', id, x, y });
const room = (id: string, x: number, y: number, halfW = 40, halfH = 22): EditorPickTarget => ({
  kind: 'room',
  id,
  x,
  y,
  halfW,
  halfH,
});

describe('pickEditorTarget priority (D-04, D-11)', () => {
  it('a door beats a POI beats a room when all three contain the pointer', () => {
    const all = [room('r', 100, 100), poi('p', 100, 100), door('d', 100, 100)];
    expect(pickEditorTarget(all, { x: 100, y: 100 })).toMatchObject({ kind: 'door', id: 'd' });
    expect(pickEditorTarget(all.filter((t) => t.kind !== 'door'), { x: 100, y: 100 })).toMatchObject({
      kind: 'poi',
      id: 'p',
    });
    expect(pickEditorTarget([room('r', 100, 100)], { x: 100, y: 100 })).toMatchObject({ kind: 'room', id: 'r' });
  });

  it('inside one kind the nearest anchor wins and an exact tie goes to the earlier entry', () => {
    const near = pickEditorTarget([poi('far', 110, 100), poi('near', 103, 100)], { x: 100, y: 100 });
    expect(near?.id).toBe('near');
    const tie = pickEditorTarget([poi('first', 90, 100), poi('second', 110, 100)], { x: 100, y: 100 });
    expect(tie?.id).toBe('first');
  });

  it('the proxy is a 44 px square: 22 px hits, 23 px misses, on either axis', () => {
    expect(EDITOR_PROXY_HALF_PX).toBe(22);
    expect(EDITOR_PROXY_HALF_PX).toBe(PICK_RADIUS_PX);
    const d = [door('d', 100, 100)];
    expect(pickEditorTarget(d, { x: 122, y: 100 })?.id).toBe('d');
    expect(pickEditorTarget(d, { x: 123, y: 100 })).toBeNull();
    expect(pickEditorTarget(d, { x: 100, y: 78 })?.id).toBe('d');
    expect(pickEditorTarget(d, { x: 100, y: 77 })).toBeNull();
    // A square, not a circle: the corner at (22, 22) is inside.
    expect(pickEditorTarget(d, { x: 122, y: 122 })?.id).toBe('d');
  });

  it('a room target uses its own halfW and halfH', () => {
    const r = [room('wide', 100, 100, 60, 30)];
    expect(pickEditorTarget(r, { x: 160, y: 130 })?.id).toBe('wide');
    expect(pickEditorTarget(r, { x: 161, y: 100 })).toBeNull();
    expect(pickEditorTarget(r, { x: 100, y: 131 })).toBeNull();
  });

  it('ignores a non-finite target or pointer and returns null with no hit', () => {
    expect(pickEditorTarget([door('d', Number.NaN, 100)], { x: 100, y: 100 })).toBeNull();
    expect(pickEditorTarget([door('d', 100, 100)], { x: Number.NaN, y: 100 })).toBeNull();
    expect(pickEditorTarget([door('d', Number.POSITIVE_INFINITY, 100), poi('p', 100, 100)], { x: 100, y: 100 })?.id).toBe('p');
    expect(pickEditorTarget([], { x: 0, y: 0 })).toBeNull();
    expect(pickEditorTarget([door('d', 500, 500)], { x: 0, y: 0 })).toBeNull();
  });
});

describe('labelProxyTargets (A15: a culled label is not pickable)', () => {
  const canvas = { width: 400, height: 400 };
  const box = (id: string, x: number, y: number) => ({ id, x, y, width: 80, height: 16 });

  it('two overlapping labels yield one proxy; the culled one is unpickable', () => {
    const targets = labelProxyTargets([box('A', 100, 100), box('B', 100, 104)], canvas);
    expect(targets.map((t) => t.id)).toEqual(['A']);
    // A pointer at B's anchor lies inside A's box and resolves to room A, never B.
    expect(pickEditorTarget(targets, { x: 100, y: 104 })).toMatchObject({ kind: 'room', id: 'A' });
  });

  it('once the boxes no longer overlap both are targets and B is pickable', () => {
    const targets = labelProxyTargets([box('A', 100, 100), box('B', 100, 200)], canvas);
    expect(targets.map((t) => t.id).sort()).toEqual(['A', 'B']);
    expect(pickEditorTarget(targets, { x: 100, y: 200 })).toMatchObject({ kind: 'room', id: 'B' });
  });

  it('a proxy is the label box wide and at least 44 px tall', () => {
    const [t] = labelProxyTargets([box('A', 100, 100)], canvas);
    expect(t).toMatchObject({ kind: 'room', id: 'A', x: 100, y: 100, halfW: 40, halfH: EDITOR_PROXY_HALF_PX });
    const [tall] = labelProxyTargets([{ id: 'T', x: 100, y: 100, width: 80, height: 80 }], canvas);
    expect(tall.halfH).toBe(40);
  });

  it('a label off the canvas is dropped and does not cull a label on it', () => {
    const targets = labelProxyTargets([box('off', 100, -2), box('on', 100, 5)], canvas);
    expect(targets.map((t) => t.id)).toEqual(['on']);
    expect(labelProxyTargets([box('right', 401, 100)], canvas)).toEqual([]);
  });
});
