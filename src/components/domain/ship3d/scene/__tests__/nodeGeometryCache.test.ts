/**
 * nodeGeometryCache — per-node geometry is built once per geometry key and reused across rebuilds
 * (Phase 39 plan 07, D-12). The cache owns what it hands out; callers never dispose it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BufferGeometry } from 'three';
import type { SceneDoorNode, SceneRoomNode } from '../buildSceneModel';
import { doorBarPlacement } from '../generate/doors';
import { createNodeGeometryCache } from '../nodeGeometryCache';

const centre = { cx: 10, cy: 10 };
const HEIGHT = 1.6;

function room(id: string, rect = { x: 0, y: 0, w: 4, h: 3 }, accent?: string): SceneRoomNode {
  return {
    kind: 'room',
    id,
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'room', room_id: id, deck_id: 'd1', ...(accent ? { accent } : {}) },
    geometry: { rects: [rect] },
  };
}

function door(id: string, status: SceneDoorNode['status'] = 'CLOSED'): SceneDoorNode {
  return {
    kind: 'door',
    id,
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'door', door_id: id, rooms: 'a,b', door_type: 'standard', deck_id: 'd1' },
    x: 4,
    y: 1.5,
    angle: 90,
    width: 1,
    status,
  };
}

function touchAll(cache: ReturnType<typeof createNodeGeometryCache>, node: SceneRoomNode): BufferGeometry[] {
  const g = cache.get(node, centre, HEIGHT);
  return [g.slab, g.outline, g.wallBaked, g.wallLocal].filter((x): x is BufferGeometry => x !== null);
}

afterEach(() => vi.restoreAllMocks());

describe('createNodeGeometryCache', () => {
  it('returns the same slab object on a second get', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(room('r1'), centre, HEIGHT);
    const b = cache.get(room('r1'), centre, HEIGHT);
    expect(a.slab).not.toBeNull();
    expect(b.slab).toBe(a.slab);
  });

  it('returns the same outline, baked wall and local wall objects on a second get', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(room('r1'), centre, HEIGHT);
    const b = cache.get(room('r1'), centre, HEIGHT);
    expect(a.outline).not.toBeNull();
    expect(a.wallBaked).not.toBeNull();
    expect(a.wallLocal).not.toBeNull();
    expect(b.outline).toBe(a.outline);
    expect(b.wallBaked).toBe(a.wallBaked);
    expect(b.wallLocal).toBe(a.wallLocal);
  });

  it('keeps two rooms with the same shape but different ids as separate entries', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(room('r1'), centre, HEIGHT);
    const b = cache.get(room('r2'), centre, HEIGHT);
    expect(b.slab).not.toBe(a.slab);
  });

  it('builds a new entry when the accent changes', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(room('r1'), centre, HEIGHT);
    const b = cache.get(room('r1', undefined, 'amber'), centre, HEIGHT);
    expect(b.slab).not.toBe(a.slab);
  });

  it('builds a new entry when the rect changes', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(room('r1'), centre, HEIGHT);
    const b = cache.get(room('r1', { x: 0, y: 0, w: 5, h: 3 }), centre, HEIGHT);
    expect(b.slab).not.toBe(a.slab);
  });

  it('builds a new entry when the centre changes', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(room('r1'), centre, HEIGHT);
    const b = cache.get(room('r1'), { cx: 11, cy: 10 }, HEIGHT);
    expect(b.slab).not.toBe(a.slab);
  });

  it('applies the door bar placement so the vertex centroid sits at the door world position', () => {
    const cache = createNodeGeometryCache();
    const node = door('d1');
    const bar = cache.get(node, centre, HEIGHT).bar;
    expect(bar).not.toBeNull();
    const position = bar!.getAttribute('position');
    const sum = [0, 0, 0];
    for (let i = 0; i < position.count; i += 1) {
      sum[0] += position.getX(i);
      sum[1] += position.getY(i);
      sum[2] += position.getZ(i);
    }
    const placement = doorBarPlacement(node, centre)!;
    expect(sum[0] / position.count).toBeCloseTo(placement.position[0], 6);
    expect(sum[1] / position.count).toBeCloseTo(placement.position[1], 6);
    expect(sum[2] / position.count).toBeCloseTo(placement.position[2], 6);
  });

  it('does not key the door entry on its status', () => {
    const cache = createNodeGeometryCache();
    const a = cache.get(door('d1', 'CLOSED'), centre, HEIGHT).bar;
    const b = cache.get(door('d1', 'SEALED'), centre, HEIGHT).bar;
    expect(a).not.toBeNull();
    expect(b).toBe(a);
  });

  it('prune disposes only entries that are not in the live set', () => {
    const cache = createNodeGeometryCache();
    const keep = room('keep');
    const drop = room('drop');
    const kept = touchAll(cache, keep);
    const dropped = touchAll(cache, drop);
    const keptSpies = kept.map((g) => vi.spyOn(g, 'dispose'));
    const droppedSpies = dropped.map((g) => vi.spyOn(g, 'dispose'));
    cache.prune(new Set([cache.keyOf(keep, centre, HEIGHT)]));
    for (const spy of keptSpies) expect(spy).toHaveBeenCalledTimes(0);
    for (const spy of droppedSpies) expect(spy).toHaveBeenCalledTimes(1);
  });

  it('builds a fresh slab after its entry was pruned', () => {
    const cache = createNodeGeometryCache();
    const node = room('r1');
    const first = cache.get(node, centre, HEIGHT).slab;
    cache.prune(new Set());
    const second = cache.get(node, centre, HEIGHT).slab;
    expect(second).not.toBe(first);
  });

  it('dispose releases every held geometry exactly once and empties the cache', () => {
    const cache = createNodeGeometryCache();
    const geometries = [...touchAll(cache, room('r1')), ...touchAll(cache, room('r2'))];
    const bar = cache.get(door('d1'), centre, HEIGHT).bar!;
    const spies = [...geometries, bar].map((g) => vi.spyOn(g, 'dispose'));
    cache.dispose();
    cache.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    const again = cache.get(room('r1'), centre, HEIGHT).slab;
    expect(again).not.toBe(geometries[0]);
  });

  it('gives null fields (not a throw) for a room with no usable shape', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cache = createNodeGeometryCache();
    const empty: SceneRoomNode = { ...room('r1'), geometry: {} };
    const g = cache.get(empty, centre, HEIGHT);
    expect(g.slab).toBeNull();
    expect(g.wallBaked).toBeNull();
  });

  it('gives a null bar for a door with a non-positive width', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cache = createNodeGeometryCache();
    const g = cache.get({ ...door('d1'), width: 0 }, centre, HEIGHT);
    expect(g.bar).toBeNull();
  });
});
