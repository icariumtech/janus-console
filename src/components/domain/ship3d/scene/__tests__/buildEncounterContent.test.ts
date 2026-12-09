/**
 * buildEncounterContent — merged settled buckets, transient rooms, plate and hull parts, door anchors
 * (Phase 39 plan 07, D-06, D-12). Headless, three.js only. Fog is enforced before any geometry exists (T-39-15).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { HIDDEN_ROOM_DIM } from '@/components/domain/hologram/hologramStyle';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import type { SceneDoorNode, SceneModel, SceneNode, SceneRoomNode } from '../buildSceneModel';
import { buildEncounterContent, type EncounterContent } from '../buildEncounterContent';
import { DOOR_H, gridToWorld } from '../contract';
import { createNodeGeometryCache, type NodeGeometryCache } from '../nodeGeometryCache';

const CENTRE = { cx: 0, cy: 0 };

afterEach(() => vi.restoreAllMocks());

function room(id: string, x: number, opts: { accent?: string; revealed?: boolean; deck?: string; floorY?: number } = {}): SceneRoomNode {
  return {
    kind: 'room',
    id,
    floorY: opts.floorY ?? 0,
    revealed: opts.revealed ?? true,
    userData: { janus_type: 'room', room_id: id, deck_id: opts.deck ?? 'd1', ...(opts.accent ? { accent: opts.accent } : {}) },
    geometry: { rects: [{ x, y: 0, w: 3, h: 2 }] },
  };
}

function door(id: string, x: number, status: SceneDoorNode['status'] = 'CLOSED', rooms = 'a,b'): SceneDoorNode {
  return {
    kind: 'door',
    id,
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'door', door_id: id, rooms, door_type: 'standard', deck_id: 'd1' },
    x,
    y: 1,
    angle: 90,
    width: 1,
    status,
  };
}

function modelOf(nodes: SceneNode[]): SceneModel {
  return { rotationDeg: 0, centre: CENTRE, deckSpacing: 3.2, lowestLevel: 0, stackHeight: 3.2, nodes, fault: null, key: 'k' };
}

function plateAndHull(): SceneNode[] {
  const outline = { outer: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 6 }, { x: 0, y: 6 }], holes: [] };
  return [
    { kind: 'deck_floor', id: 'deck_floor:d1', floorY: 0, revealed: true, userData: { janus_type: 'deck_floor', deck_id: 'd1' }, outlines: [outline] },
    { kind: 'hull', id: 'hull:d1', floorY: 0, revealed: true, userData: { janus_type: 'hull', deck_id: 'd1' }, outlines: [outline], y0: 0, y1: 3.2 },
  ];
}

function build(
  nodes: SceneNode[],
  options: Partial<Parameters<typeof buildEncounterContent>[1]> = {},
  cache: NodeGeometryCache = createNodeGeometryCache(),
): EncounterContent {
  return buildEncounterContent(modelOf(nodes), { viewer: 'player', cache, ...options });
}

type Bucketed = THREE.Object3D & { userData: { janus_bucket?: string; ghost?: boolean } };

function bucketsOf(content: EncounterContent, name: string): Bucketed[] {
  return content.root.children.filter((c) => (c as Bucketed).userData.janus_bucket === name) as Bucketed[];
}

function opacityOf(object: THREE.Object3D): number {
  const material = (object as THREE.Mesh).material as THREE.ShaderMaterial;
  return material.uniforms.uOpacity.value as number;
}

/** Count vertices of the settled root that fall in the grid box [x0, x1] (any z), world X = grid x with centre 0. */
function verticesInBand(root: THREE.Object3D, x0: number, x1: number): number {
  let hits = 0;
  root.traverse((object) => {
    const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    const position = geometry?.getAttribute('position');
    if (!position) return;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      if (x >= x0 && x <= x1) hits += 1;
    }
  });
  return hits;
}

const revealing = (progress: number) => ({ anim: 'revealing' as RevealAnim, progress });
const hiding = (progress: number) => ({ anim: 'hiding' as RevealAnim, progress });

describe('merge count (Test 1)', () => {
  it('draws five rooms and five doors of one style as four meshes', () => {
    const rooms = [0, 4, 8, 12, 16].map((x, i) => room(`r${i}`, x));
    const doors = [3.5, 7.5, 11.5, 15.5, 19.5].map((x, i) => door(`d${i}`, x));
    const content = build([...rooms, ...doors]);
    expect(content.root.children.length).toBe(4);
    expect(bucketsOf(content, 'room_slab').length).toBe(1);
    expect(bucketsOf(content, 'room_outline').length).toBe(1);
    expect(bucketsOf(content, 'room_wall').length).toBe(1);
    expect(bucketsOf(content, 'door').length).toBe(1);
  });

  it('keeps the same four meshes with fifty rooms', () => {
    const rooms = Array.from({ length: 50 }, (_, i) => room(`r${i}`, i * 4));
    const content = build(rooms);
    expect(content.root.children.length).toBe(3);
    expect(content.stats.rooms).toBe(50);
  });

  it('is an empty root for a model with no centre', () => {
    const content = buildEncounterContent({ ...modelOf([room('a', 0)]), centre: null }, { viewer: 'player', cache: createNodeGeometryCache() });
    expect(content.root.children.length).toBe(0);
    expect(content.doors.length).toBe(0);
  });
});

describe('buckets (Test 2)', () => {
  it('gives two room buckets for two accents', () => {
    const content = build([room('a', 0), room('b', 4, { accent: 'amber' })]);
    expect(bucketsOf(content, 'room_slab').length).toBe(2);
  });

  it('gives two door buckets for LOCKED and CLOSED, the LOCKED one amber', () => {
    const content = build([door('d1', 1, 'LOCKED'), door('d2', 5, 'CLOSED')]);
    const doors = bucketsOf(content, 'door');
    expect(doors.length).toBe(2);
    const colours = doors.map((d) => ((d as unknown as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uColor.value.getHexString());
    expect(colours).toContain(new THREE.Color(COLORS.amber).getHexString());
  });

  it('takes the door status from options.doorStatus over the node status', () => {
    const content = build([door('d1', 1, 'CLOSED')], { doorStatus: { d1: 'LOCKED' } });
    expect(content.doors[0].status).toBe('LOCKED');
  });
});

describe('fog, player (Test 3, T-39-15)', () => {
  const visible = [room('a', 0), room('b', 10)];
  const hiddenId = 'secret';
  const hiddenBand: [number, number] = [20, 23];

  it('has no vertex inside the footprint of a room that is not in the model', () => {
    const content = build(visible);
    expect(verticesInBand(content.root, 20, 23)).toBe(0);
    expect(verticesInBand(content.root, 0, 3)).toBeGreaterThan(0);
  });

  it('draws a retained hiding room only while it is animating', () => {
    const retained = room(hiddenId, 20);
    const withAnim = build(visible, { retainedRooms: [retained], animating: new Map([[hiddenId, hiding(0.5)]]) });
    expect(withAnim.transient.has(hiddenId)).toBe(true);
    expect(verticesInBand(withAnim.root, hiddenBand[0], hiddenBand[1])).toBe(0);
    const withoutAnim = build(visible, { retainedRooms: [retained] });
    expect(withoutAnim.transient.size).toBe(0);
    expect(verticesInBand(withoutAnim.root, hiddenBand[0], hiddenBand[1])).toBe(0);
  });

  it('never draws a retained room whose hide finished (progress 0)', () => {
    const retained = room(hiddenId, 20);
    const content = build(visible, { retainedRooms: [retained], animating: new Map([[hiddenId, hiding(0)]]) });
    expect(content.transient.size).toBe(0);
    expect(verticesInBand(content.root, hiddenBand[0], hiddenBand[1])).toBe(0);
  });

  it('drops a room flagged hidden even if it reached the model nodes', () => {
    const content = build([...visible, room(hiddenId, 20, { revealed: false })]);
    expect(verticesInBand(content.root, hiddenBand[0], hiddenBand[1])).toBe(0);
    expect(content.stats.rooms).toBe(2);
  });
});

describe('fog, GM (Test 4)', () => {
  it('draws a hidden room as a ghost bucket at fill times HIDDEN_ROOM_DIM', () => {
    const content = build([room('a', 0), room('g', 20, { revealed: false })], { viewer: 'gm' });
    const slabs = bucketsOf(content, 'room_slab');
    expect(slabs.length).toBe(2);
    const ghost = slabs.find((s) => s.userData.ghost === true)!;
    expect(opacityOf(ghost)).toBeCloseTo(0.06 * HIDDEN_ROOM_DIM, 6);
    expect(verticesInBand(content.root, 20, 23)).toBeGreaterThan(0);
  });

  it('never creates a transient room or a retained room for the GM', () => {
    const animating = new Map([['g', revealing(0.5)], ['x', hiding(0.5)]]);
    const content = build([room('a', 0), room('g', 20, { revealed: false })], {
      viewer: 'gm',
      animating,
      retainedRooms: [room('x', 40)],
    });
    expect(content.transient.size).toBe(0);
    expect(verticesInBand(content.root, 40, 43)).toBe(0);
    expect(content.stats.rooms).toBe(2);
  });
});

describe('animation (Test 5)', () => {
  const animating = new Map([
    ['grow', revealing(0.5)],
    ['pending', revealing(0)],
    ['wait', hiding(1)],
  ]);
  const nodes = [room('base', 0), room('grow', 10), room('pending', 20), room('wait', 30)];

  it('moves a mid-animation room out of the settled buckets into one transient room', () => {
    const content = build(nodes, { animating });
    expect(content.transient.size).toBe(1);
    expect(verticesInBand(content.root, 10, 13)).toBe(0);
    const grow = content.transient.get('grow')!;
    expect(grow.anim).toBe('revealing');
    expect(grow.walls.scale.y).toBe(0.5);
  });

  it('draws a pending reveal nowhere', () => {
    const content = build(nodes, { animating });
    expect(content.transient.has('pending')).toBe(false);
    expect(verticesInBand(content.root, 20, 23)).toBe(0);
  });

  it('keeps a pending hide in the settled merge and not transient', () => {
    const content = build(nodes, { animating });
    expect(content.transient.has('wait')).toBe(false);
    expect(verticesInBand(content.root, 30, 33)).toBeGreaterThan(0);
  });

  it('counts the settled and the transient rooms in stats', () => {
    expect(build(nodes, { animating }).stats.rooms).toBe(3);
  });

  it('treats a finished reveal as settled', () => {
    const content = build([room('done', 0)], { animating: new Map([['done', revealing(1)]]) });
    expect(content.transient.size).toBe(0);
    expect(verticesInBand(content.root, 0, 3)).toBeGreaterThan(0);
  });
});

describe('TransientRoom.setProgress (Test 6)', () => {
  it('scales the walls and shows or hides the slab and outline', () => {
    const content = build([room('grow', 10)], { animating: new Map([['grow', revealing(0.5)]]) });
    const t = content.transient.get('grow')!;
    t.setProgress(0);
    expect(t.walls.scale.y).toBe(0.001);
    expect(t.slab.visible).toBe(false);
    expect(t.outline.visible).toBe(false);
    t.setProgress(0.4);
    expect(t.walls.scale.y).toBe(0.4);
    expect(t.slab.visible).toBe(true);
    expect(t.outline.visible).toBe(true);
    t.setProgress(7);
    expect(t.walls.scale.y).toBe(1);
  });

  it('stands the walls on the slab top and holds all three in one group', () => {
    const content = build([room('grow', 10)], { animating: new Map([['grow', revealing(0.5)]]) });
    const t = content.transient.get('grow')!;
    expect(t.walls.position.y).toBeCloseTo(0.12, 6);
    expect(t.group.children.length).toBe(3);
  });
});

describe('door anchors (Test 7)', () => {
  it('reports one anchor per drawn door at its world position', () => {
    const d = door('d1', 4, 'SEALED', 'a,b');
    const content = build([room('a', 0), d]);
    expect(content.doors.length).toBe(1);
    const anchor = content.doors[0];
    const [X, Z] = gridToWorld(d.x, d.y, CENTRE);
    expect(anchor.position[0]).toBeCloseTo(X, 6);
    expect(anchor.position[1]).toBeCloseTo(DOOR_H / 2, 6);
    expect(anchor.position[2]).toBeCloseTo(Z, 6);
    expect(anchor.status).toBe('SEALED');
    expect(anchor.doorType).toBe('standard');
    expect(anchor.roomIds).toEqual(['a', 'b']);
  });

  it('gives an empty list and no door mesh for zero doors', () => {
    const content = build([room('a', 0)]);
    expect(content.doors).toEqual([]);
    expect(bucketsOf(content, 'door').length).toBe(0);
  });

  it('skips a door with an unusable width', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const content = build([{ ...door('d1', 4), width: 0 }]);
    expect(content.doors.length).toBe(0);
    expect(bucketsOf(content, 'door').length).toBe(0);
  });

  it('does not draw a door flagged hidden for a player, and ghosts it for the GM', () => {
    const hiddenDoor: SceneDoorNode = { ...door('d1', 4), revealed: false };
    expect(build([hiddenDoor]).doors.length).toBe(0);
    const gm = build([hiddenDoor], { viewer: 'gm' });
    expect(gm.doors.length).toBe(1);
    expect(opacityOf(bucketsOf(gm, 'door')[0])).toBeCloseTo(0.25 * HIDDEN_ROOM_DIM, 6);
  });
});

describe('retainedDoors (Test F, plan 39-18, T-39-48, D-12)', () => {
  const visible = [room('a', 0)];
  const retainedVault = room('vault', 20);
  const dv = door('dv', 21, 'CLOSED', 'vault');
  const mid = new Map([['vault', hiding(0.5)]]);

  it('draws one bar and one anchor with the live status while a retained room of the door is animating', () => {
    const content = build(visible, {
      retainedRooms: [retainedVault],
      retainedDoors: [dv],
      animating: mid,
      doorStatus: { dv: 'LOCKED' },
    });
    expect(content.doors.map((d) => d.id)).toEqual(['dv']);
    expect(content.doors[0].status).toBe('LOCKED');
    expect(content.doors[0].roomIds).toEqual(['vault']);
    expect(bucketsOf(content, 'door')).toHaveLength(1);
    expect(content.stats.doors).toBe(1);
  });

  it('does not draw the door when the retained room has no animating entry or its progress is 0', () => {
    const noEntry = build(visible, { retainedRooms: [retainedVault], retainedDoors: [dv] });
    expect(noEntry.doors).toEqual([]);
    expect(bucketsOf(noEntry, 'door')).toHaveLength(0);
    const finished = build(visible, {
      retainedRooms: [retainedVault],
      retainedDoors: [dv],
      animating: new Map([['vault', hiding(0)]]),
    });
    expect(finished.doors).toEqual([]);
    expect(bucketsOf(finished, 'door')).toHaveLength(0);
  });

  it('does not draw the door when none of its rooms is a retained room', () => {
    const content = build(visible, {
      retainedRooms: [retainedVault],
      retainedDoors: [door('dx', 4, 'CLOSED', 'a,other')],
      animating: mid,
    });
    expect(content.doors).toEqual([]);
    expect(bucketsOf(content, 'door')).toHaveLength(0);
  });

  it('does not draw the door twice when it is also a door node of the model', () => {
    const content = build([...visible, door('dv', 21, 'CLOSED', 'vault,a')], {
      retainedRooms: [retainedVault],
      retainedDoors: [dv],
      animating: mid,
    });
    expect(content.doors.map((d) => d.id)).toEqual(['dv']);
    expect(content.stats.doors).toBe(1);
  });

  it('never draws a retained door for the GM', () => {
    const content = build(visible, { viewer: 'gm', retainedRooms: [retainedVault], retainedDoors: [dv], animating: mid });
    expect(content.doors).toEqual([]);
    expect(bucketsOf(content, 'door')).toHaveLength(0);
  });

  it('adds no door bucket: the bar merges into the bucket the door style already had (no extra draw call)', () => {
    const base = [...visible, door('d1', 4, 'CLOSED', 'a,b')];
    const without = build(base, { retainedRooms: [retainedVault], animating: mid });
    const withRetained = build(base, { retainedRooms: [retainedVault], retainedDoors: [dv], animating: mid });
    expect(bucketsOf(without, 'door')).toHaveLength(1);
    expect(bucketsOf(withRetained, 'door')).toHaveLength(bucketsOf(without, 'door').length);
    expect(withRetained.doors.map((d) => d.id).sort()).toEqual(['d1', 'dv']);
    expect(withRetained.root.children.length).toBe(without.root.children.length);
  });
});

describe('plates and hull (Test 8)', () => {
  it('turns every deck plate and hull node into a generated part', () => {
    const content = build([room('a', 0), ...plateAndHull()]);
    expect(content.plateParts.map((p) => p.kind).sort()).toEqual(['deck_floor', 'hull']);
  });

  it('keeps plates out of the settled root', () => {
    const content = build([...plateAndHull()]);
    expect(content.root.children.length).toBe(0);
  });

  it('applies the viewer: the GM part is visible and the player part is visible (no fog on plates)', () => {
    const gm = build(plateAndHull(), { viewer: 'gm' });
    const player = build(plateAndHull(), { viewer: 'player' });
    expect(gm.plateParts.every((p) => p.mesh.visible)).toBe(true);
    expect(player.plateParts.every((p) => p.mesh.visible)).toBe(true);
  });

  it('dims a plate on another deck', () => {
    const own = build(plateAndHull(), { currentDeckId: 'd1' });
    const other = build(plateAndHull(), { currentDeckId: 'd2' });
    const plate = (c: EncounterContent) => c.plateParts.find((p) => p.kind === 'deck_floor')!.surfaces[0].material.uniforms.uOpacity.value as number;
    expect(plate(other)).toBeCloseTo(plate(own) * 0.3, 6);
  });
});

describe('door status rebuild (Test 9)', () => {
  it('moves the door to a new bucket without rebuilding any room geometry', () => {
    const cache = createNodeGeometryCache();
    const a = room('a', 0);
    const d = door('d1', 4);
    const nodes = [a, d];
    const first = build(nodes, {}, cache);
    const slabBefore = cache.get(a, CENTRE, 1.6).slab;
    const second = build(nodes, { doorStatus: { d1: 'SEALED' } }, cache);
    expect(cache.get(a, CENTRE, 1.6).slab).toBe(slabBefore);
    const colour = (c: EncounterContent) => ((bucketsOf(c, 'door')[0] as unknown as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uColor.value.getHexString();
    expect(colour(second)).not.toBe(colour(first));
    expect(colour(second)).toBe(new THREE.Color(COLORS.hazard).getHexString());
  });

  it('reuses the cached geometry for the second build (no new room geometry)', () => {
    const cache = createNodeGeometryCache();
    const a = room('a', 0);
    build([a], {}, cache);
    const wall = cache.get(a, CENTRE, 1.6).wallBaked;
    build([a], {}, cache);
    expect(cache.get(a, CENTRE, 1.6).wallBaked).toBe(wall);
  });
});

describe('dispose', () => {
  it('releases every merged geometry and material once and never the cache geometry', () => {
    const cache = createNodeGeometryCache();
    const a = room('a', 0);
    const content = build([a, door('d1', 4), room('t', 10), ...plateAndHull()], { animating: new Map([['t', revealing(0.5)]]) }, cache);
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const collect = (object: THREE.Object3D) =>
      object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.geometry) return;
        geometries.push(mesh.geometry);
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.push(m);
      });
    collect(content.root);
    for (const part of content.plateParts) collect(part.mesh);
    const transientMaterials: THREE.Material[] = [];
    content.transient.get('t')!.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.material) transientMaterials.push(...(Array.isArray(mesh.material) ? mesh.material : [mesh.material]));
    });
    materials.push(...transientMaterials);
    const cached = cache.get(a, CENTRE, 1.6);
    const cachedSlab = cached.slab!;
    const cachedSpy = vi.spyOn(cachedSlab, 'dispose');
    const transientGeometry = content.transient.get('t')!.slab.geometry;
    const transientSpy = vi.spyOn(transientGeometry, 'dispose');
    const spies = [...new Set(geometries)].map((g) => vi.spyOn(g, 'dispose'));
    const materialSpies = [...new Set(materials)].map((m) => vi.spyOn(m, 'dispose'));
    content.dispose();
    content.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of materialSpies) expect(spy).toHaveBeenCalledTimes(1);
    expect(cachedSpy).toHaveBeenCalledTimes(0);
    expect(transientSpy).toHaveBeenCalledTimes(0);
  });
});
