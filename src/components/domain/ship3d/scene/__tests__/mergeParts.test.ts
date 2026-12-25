/**
 * mergeParts — the geometry merge helper (Phase 39 plan 07, D-12). Merging never touches its sources.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry } from 'three';
import type { SceneRoomNode } from '../buildSceneModel';
import { roomSlabGeometry } from '../generate/rooms';
import { roomWallGeometry } from '../generate/walls';
import { mergeBucket, mergeSegmentPositions } from '../generate/mergeParts';

const centre = { cx: 0, cy: 0 };

function room(id: string, x: number): SceneRoomNode {
  return {
    kind: 'room',
    id,
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'room', room_id: id, deck_id: 'd1' },
    geometry: { rects: [{ x, y: 0, w: 3, h: 2 }] },
  };
}

function count(geometry: { getAttribute(name: string): { count: number } }): number {
  return geometry.getAttribute('position').count;
}

afterEach(() => vi.restoreAllMocks());

describe('mergeBucket', () => {
  it('merges three slabs into one geometry whose position count is the sum, with no groups', () => {
    const slabs = [room('a', 0), room('b', 5), room('c', 10)].map((n) => roomSlabGeometry(n, centre));
    const total = slabs.reduce((sum, g) => sum + count(g), 0);
    const merged = mergeBucket(slabs);
    expect(merged).not.toBeNull();
    expect(count(merged!)).toBe(total);
    expect(merged!.groups.length).toBe(0);
    expect(merged!.index).toBeNull();
  });

  it('merges three indexed door boxes to a non-indexed geometry of the non-indexed sizes', () => {
    const boxes = [new BoxGeometry(1, 0.3, 0.35), new BoxGeometry(2, 0.3, 0.35), new BoxGeometry(1, 0.3, 0.35)];
    const total = boxes.reduce((sum, g) => sum + g.toNonIndexed().getAttribute('position').count, 0);
    const merged = mergeBucket(boxes);
    expect(merged).not.toBeNull();
    expect(merged!.index).toBeNull();
    expect(count(merged!)).toBe(total);
  });

  it('merges walls (position and normal only) with the same attribute set', () => {
    const walls = [room('a', 0), room('b', 5)].map((n) => roomWallGeometry(n, centre, { height: 1.6 }));
    const total = walls.reduce((sum, g) => sum + count(g), 0);
    const merged = mergeBucket(walls);
    expect(merged).not.toBeNull();
    expect(count(merged!)).toBe(total);
    expect(Object.keys(merged!.attributes).sort().join(',')).toBe('normal,position');
  });

  it('returns null for an empty list', () => {
    expect(mergeBucket([])).toBeNull();
  });

  it('returns a new geometry, never the input, for a list of one', () => {
    const slab = roomSlabGeometry(room('a', 0), centre);
    const merged = mergeBucket([slab]);
    expect(merged).not.toBeNull();
    expect(merged).not.toBe(slab);
    expect(count(merged!)).toBe(count(slab));
  });

  it('normalises mismatched attribute sets by dropping the extras instead of failing', () => {
    const slab = roomSlabGeometry(room('a', 0), centre);
    const wall = roomWallGeometry(room('b', 5), centre, { height: 1.6 });
    const total = count(slab) + count(wall);
    const merged = mergeBucket([slab, wall]);
    expect(merged).not.toBeNull();
    expect(count(merged!)).toBe(total);
    expect(merged!.getAttribute('uv')).toBeUndefined();
  });

  it('skips empty geometries and returns null when nothing is left', () => {
    const slab = roomSlabGeometry({ ...room('a', 0), geometry: {} }, centre);
    expect(mergeBucket([slab])).toBeNull();
  });

  it('does not modify or dispose its sources', () => {
    const slabs = [room('a', 0), room('b', 5)].map((n) => roomSlabGeometry(n, centre));
    const before = slabs.map((g) => [count(g), g.groups.length, Object.keys(g.attributes).join(',')]);
    const spies = slabs.map((g) => vi.spyOn(g, 'dispose'));
    mergeBucket(slabs);
    expect(slabs.map((g) => [count(g), g.groups.length, Object.keys(g.attributes).join(',')])).toEqual(before);
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(0);
  });

  it('does not modify an indexed source either', () => {
    const box = new BoxGeometry(1, 1, 1);
    const indexBefore = box.index!.count;
    mergeBucket([box, new BoxGeometry(1, 1, 1)]);
    expect(box.index).not.toBeNull();
    expect(box.index!.count).toBe(indexBefore);
  });
});

describe('mergeSegmentPositions', () => {
  it('concatenates position chunks into one line geometry', () => {
    const merged = mergeSegmentPositions([new Float32Array([0, 0, 0, 1, 0, 0]), [0, 1, 0, 1, 1, 0]]);
    expect(merged).not.toBeNull();
    expect(count(merged!)).toBe(4);
  });

  it('returns null for no chunks or only empty chunks', () => {
    expect(mergeSegmentPositions([])).toBeNull();
    expect(mergeSegmentPositions([[], new Float32Array(0)])).toBeNull();
  });
});
