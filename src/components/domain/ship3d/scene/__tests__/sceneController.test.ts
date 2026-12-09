/**
 * sceneController — partition, retention, content swap, transient progress (Phase 39 plan 09, task 1).
 * Headless: three.js only, time passed in. Hidden rooms must hold no vertex once their fade is over (T-39-19).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import type { RoomAnimEntry } from '@/components/domain/encounter/animation/useRoomRevealAnimations';
import type { SceneDoorNode, SceneModel, SceneNode, SceneRoomNode } from '../buildSceneModel';
import { createNodeGeometryCache } from '../nodeGeometryCache';
import { wallHeightFor } from '../generate/walls';
import {
  createSceneController,
  type SceneController,
  type SceneControllerInputs,
} from '../sceneController';

const CENTRE = { cx: 0, cy: 0 };
const WALL_HEIGHT = wallHeightFor(3.2);

afterEach(() => vi.restoreAllMocks());

function room(id: string, x: number, opts: { revealed?: boolean } = {}): SceneRoomNode {
  return {
    kind: 'room',
    id,
    floorY: 0,
    revealed: opts.revealed ?? true,
    userData: { janus_type: 'room', room_id: id, deck_id: 'd1' },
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

function plates(): SceneNode[] {
  const outline = { outer: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 6 }, { x: 0, y: 6 }], holes: [] };
  return [
    { kind: 'deck_floor', id: 'deck_floor:d1', floorY: 0, revealed: true, userData: { janus_type: 'deck_floor', deck_id: 'd1' }, outlines: [outline] },
  ];
}

function modelOf(nodes: SceneNode[], key = 'k'): SceneModel {
  return { rotationDeg: 0, centre: CENTRE, deckSpacing: 3.2, lowestLevel: 0, stackHeight: 3.2, nodes, fault: null, key };
}

function entry(anim: RevealAnim, delayMs: number): RoomAnimEntry {
  return { anim, delayMs };
}

function inputs(model: SceneModel, over: Partial<SceneControllerInputs> = {}): SceneControllerInputs {
  return { model, viewer: 'player', entries: new Map(), reducedMotion: false, ...over };
}

/** Vertices anywhere under the controller group (settled root, transient rooms and plates) in the X band. */
function verticesInBand(controller: SceneController, x0: number, x1: number): number {
  let hits = 0;
  controller.group.traverse((object) => {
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

const VAULT_BAND: [number, number] = [20, 23];

function wallScale(controller: SceneController, id: string): number | undefined {
  return controller.content()?.transient.get(id)?.walls.scale.y;
}

function trackDisposals(): { geometries: Map<unknown, number>; materials: Map<unknown, number> } {
  const geometries = new Map<unknown, number>();
  const materials = new Map<unknown, number>();
  const geometryDispose = THREE.BufferGeometry.prototype.dispose;
  const materialDispose = THREE.Material.prototype.dispose;
  vi.spyOn(THREE.BufferGeometry.prototype, 'dispose').mockImplementation(function (this: THREE.BufferGeometry) {
    geometries.set(this, (geometries.get(this) ?? 0) + 1);
    return geometryDispose.call(this);
  });
  vi.spyOn(THREE.Material.prototype, 'dispose').mockImplementation(function (this: THREE.Material) {
    materials.set(this, (materials.get(this) ?? 0) + 1);
    return materialDispose.call(this);
  });
  return { geometries, materials };
}

describe('sceneController', () => {
  it('Test 1: swaps content once and keeps it while inputs are unchanged', () => {
    const disposals = trackDisposals();
    const controller = createSceneController();
    const model = modelOf([room('a', 0), room('b', 10)]);
    controller.setInputs(inputs(model));
    const first = controller.tick(0);
    expect(first.contentChanged).toBe(true);
    const root = controller.content()!.root;
    expect(controller.group.children).toContain(root);
    const disposedBefore = disposals.geometries.size;

    expect(controller.tick(16).contentChanged).toBe(false);
    // A fresh model object with the same content (a poll) is not a rebuild either.
    controller.setInputs(inputs(modelOf([room('a', 0), room('b', 10)])));
    expect(controller.tick(32).contentChanged).toBe(false);
    expect(controller.content()!.root).toBe(root);
    expect(disposals.geometries.size).toBe(disposedBefore);
    controller.dispose();
  });

  it('Test 2: a revealed room waits, rises on the stagger, then settles, in exactly three rebuilds', () => {
    const controller = createSceneController();
    const model = modelOf([room('a', 0), room('vault', 20)]);
    const entries = new Map([['vault', entry('revealing', 125)]]);
    controller.setInputs(inputs(model, { entries }));
    let rebuilds = 0;
    const tick = (ms: number) => {
      const result = controller.tick(ms);
      if (result.contentChanged) rebuilds += 1;
      return result;
    };

    tick(1000);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBe(0);
    tick(1100);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBe(0);
    expect(controller.content()!.transient.size).toBe(0);

    tick(1200);
    const mid = wallScale(controller, 'vault');
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(controller.content()!.transient.get('vault')!.slab.visible).toBe(true);

    tick(1500);
    expect(wallScale(controller, 'vault')).toBeGreaterThanOrEqual(0.99);

    tick(1600);
    expect(controller.content()!.transient.size).toBe(0);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBeGreaterThan(0);

    // The hook removes the entry after its buffer: nothing changes.
    controller.setInputs(inputs(model));
    tick(1700);
    expect(controller.content()!.transient.size).toBe(0);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBeGreaterThan(0);
    expect(rebuilds).toBe(3);
    controller.dispose();
  });

  it('Test 3: a hidden room falls from full height and holds no vertex once its entry is over (T-39-19)', () => {
    const controller = createSceneController();
    controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20)], 'with')));
    controller.tick(0);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBeGreaterThan(0);

    controller.setInputs(inputs(modelOf([room('a', 0)], 'without'), { entries: new Map([['vault', entry('hiding', 0)]]) }));
    controller.tick(1000);
    // Pending: still drawn at full height in the settled merge.
    expect(verticesInBand(controller, ...VAULT_BAND)).toBeGreaterThan(0);
    expect(controller.content()!.transient.size).toBe(0);

    controller.tick(1100);
    const early = wallScale(controller, 'vault');
    expect(early).toBeLessThan(1);
    expect(early).toBeGreaterThan(0);
    expect(controller.drawnRoomIds().has('vault')).toBe(true);
    controller.tick(1300);
    expect(wallScale(controller, 'vault')!).toBeLessThan(early!);

    // The entry is still present for its buffer, but the fade is over: nothing of the room remains.
    controller.tick(1450);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBe(0);
    expect(controller.content()!.transient.size).toBe(0);
    expect(controller.drawnRoomIds().has('vault')).toBe(false);

    controller.setInputs(inputs(modelOf([room('a', 0)], 'without')));
    controller.tick(1600);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBe(0);
    controller.dispose();
  });

  it('Test 4: a pending hide stays at full height in the settled merge until its delay passes', () => {
    const controller = createSceneController();
    controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20)], 'with')));
    controller.tick(0);
    controller.setInputs(inputs(modelOf([room('a', 0)], 'without'), { entries: new Map([['vault', entry('hiding', 200)]]) }));

    controller.tick(1000);
    controller.tick(1150);
    expect(controller.content()!.transient.size).toBe(0);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBeGreaterThan(0);
    controller.tick(1200);
    expect(controller.content()!.transient.size).toBe(0);

    controller.tick(1300);
    expect(controller.content()!.transient.has('vault')).toBe(true);
    expect(wallScale(controller, 'vault')).toBeLessThan(1);
    controller.dispose();
  });

  it('Test 5: the GM never animates or retains, draws hidden rooms as ghosts and every room is drawn', () => {
    const controller = createSceneController();
    const model = modelOf([room('a', 0), room('vault', 20, { revealed: false })], 'gm');
    const entries = new Map([
      ['a', entry('hiding', 0)],
      ['vault', entry('revealing', 0)],
    ]);
    controller.setInputs(inputs(model, { viewer: 'gm', entries }));
    for (const ms of [1000, 1100, 1300]) {
      const result = controller.tick(ms);
      expect(controller.content()!.transient.size).toBe(0);
      expect(result.animating).toBe(false);
    }
    const ghosts = controller.content()!.root.children.filter((c) => c.userData.ghost === true);
    expect(ghosts.length).toBeGreaterThan(0);
    expect([...controller.drawnRoomIds()].sort()).toEqual(['a', 'vault']);

    // A room that disappears from the GM's model is not retained for a fade.
    controller.setInputs(inputs(modelOf([room('vault', 20, { revealed: false })], 'gm2'), { viewer: 'gm', entries }));
    controller.tick(1400);
    expect(verticesInBand(controller, 0, 3)).toBe(0);
    expect(controller.content()!.transient.size).toBe(0);
    controller.dispose();
  });

  it('Test 6: reduced motion swaps content at once, with no transient and no retention', () => {
    const controller = createSceneController();
    controller.setInputs(inputs(modelOf([room('a', 0)], 'one'), { reducedMotion: true }));
    controller.tick(0);
    controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20)], 'two'), { reducedMotion: true }));
    expect(controller.tick(10).contentChanged).toBe(true);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBeGreaterThan(0);
    expect(controller.content()!.transient.size).toBe(0);

    // Even when entries are supplied, and a hide drops the room immediately.
    controller.setInputs(
      inputs(modelOf([room('a', 0)], 'three'), { reducedMotion: true, entries: new Map([['vault', entry('hiding', 0)]]) }),
    );
    const result = controller.tick(20);
    expect(result.animating).toBe(false);
    expect(verticesInBand(controller, ...VAULT_BAND)).toBe(0);
    expect(controller.content()!.transient.size).toBe(0);
    controller.dispose();
  });

  it('Test 7: a door status change rebuilds the buckets but reuses every cached room geometry', () => {
    const cache = createNodeGeometryCache();
    const controller = createSceneController({ cache });
    const roomA = room('a', 0);
    const nodes = [roomA, room('b', 10), door('d1', 3)];
    controller.setInputs(inputs(modelOf(nodes)));
    controller.tick(0);
    const slabBefore = cache.get(roomA, CENTRE, WALL_HEIGHT).slab!;
    const slabBucketBefore = controller.content()!.root.children.find((c) => c.userData.janus_bucket === 'room_slab');
    const disposeSlab = vi.spyOn(slabBefore, 'dispose');

    controller.setInputs(inputs(modelOf(nodes), { doorStatus: { d1: 'LOCKED' } }));
    expect(controller.tick(10).contentChanged).toBe(true);
    expect(cache.get(roomA, CENTRE, WALL_HEIGHT).slab).toBe(slabBefore);
    expect(disposeSlab).not.toHaveBeenCalled();
    const slabBucketAfter = controller.content()!.root.children.find((c) => c.userData.janus_bucket === 'room_slab');
    expect(slabBucketAfter).toBeDefined();
    expect(slabBucketAfter).not.toBe(slabBucketBefore);
    expect(controller.doors()[0].status).toBe('LOCKED');
    controller.dispose();
  });

  it('Test 8: replaced content is disposed once; dispose is idempotent and later inputs are ignored', () => {
    const disposals = trackDisposals();
    const controller = createSceneController();
    const nodes = [room('a', 0), room('b', 10), door('d1', 3)];
    controller.setInputs(inputs(modelOf(nodes)));
    controller.tick(0);
    const firstRoot = controller.content()!.root;
    controller.setInputs(inputs(modelOf(nodes), { doorStatus: { d1: 'OPEN' } }));
    controller.tick(10);
    expect(controller.content()!.root).not.toBe(firstRoot);
    // The old merged geometry and materials went exactly once.
    expect(disposals.geometries.size).toBeGreaterThan(0);
    expect(Math.max(...disposals.geometries.values())).toBe(1);
    expect(Math.max(...disposals.materials.values())).toBe(1);

    controller.dispose();
    controller.dispose();
    expect(controller.isDisposed()).toBe(true);
    expect(Math.max(...disposals.geometries.values())).toBe(1);
    expect(Math.max(...disposals.materials.values())).toBe(1);
    expect(controller.group.children).toHaveLength(0);

    controller.setInputs(inputs(modelOf([room('z', 0)], 'late')));
    expect(controller.tick(20).contentChanged).toBe(false);
    expect(controller.content()).toBeNull();
    expect(controller.group.children).toHaveLength(0);
  });

  it('Test 9: tick reports animating while an entry runs and false once settled', () => {
    const controller = createSceneController();
    controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20)]), { entries: new Map([['vault', entry('revealing', 100)]]) }));
    expect(controller.tick(1000).animating).toBe(true);
    expect(controller.tick(1300).animating).toBe(true);
    expect(controller.tick(1520).animating).toBe(false);
    controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20)])));
    expect(controller.tick(1600).animating).toBe(false);
    controller.dispose();
  });

  it('Test 10: the drawn set is settled plus transient plus pending hide, without pending reveals', () => {
    const controller = createSceneController();
    controller.setInputs(inputs(modelOf([room('a', 0), room('h', 10)], 'before')));
    controller.tick(0);
    expect([...controller.drawnRoomIds()].sort()).toEqual(['a', 'h']);

    controller.setInputs(
      inputs(modelOf([room('a', 0), room('vault', 20)], 'after'), {
        entries: new Map([
          ['vault', entry('revealing', 500)],
          ['h', entry('hiding', 200)],
        ]),
      }),
    );
    controller.tick(1000);
    expect([...controller.drawnRoomIds()].sort()).toEqual(['a', 'h']);
    controller.tick(1300);
    expect([...controller.drawnRoomIds()].sort()).toEqual(['a', 'h']);
    controller.tick(1550);
    expect([...controller.drawnRoomIds()].sort()).toEqual(['a', 'h', 'vault']);
    controller.tick(1700);
    expect([...controller.drawnRoomIds()].sort()).toEqual(['a', 'vault']);
    expect(controller.tick(1700).drawnRoomIds).toBe(controller.drawnRoomIds());
    controller.dispose();
  });

  it('Test 11: doors follow the drawn content and subscribers hear only real changes', () => {
    const controller = createSceneController();
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    const nodes = [room('a', 0), room('b', 10), door('d1', 3)];
    controller.setInputs(inputs(modelOf(nodes)));
    controller.tick(0);
    expect(controller.doors()).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);

    controller.tick(10);
    expect(listener).toHaveBeenCalledTimes(1);
    // A rebuild (new geometry key) with the same drawn set and the same anchors is silent.
    controller.setInputs(inputs(modelOf(nodes, 'k2')));
    expect(controller.tick(20).contentChanged).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    controller.setInputs(inputs(modelOf([...nodes, room('far', 30)], 'k3')));
    expect(controller.tick(30).contentChanged).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2); // the drawn set gained a room

    controller.setInputs(inputs(modelOf([...nodes, room('far', 30)], 'k3'), { doorStatus: { d1: 'LOCKED' } }));
    controller.tick(40);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(controller.doors()[0].status).toBe('LOCKED');

    // The door's room is hidden: the door goes with it.
    controller.setInputs(inputs(modelOf([room('a', 0)], 'k4')));
    controller.tick(50);
    expect(controller.doors()).toHaveLength(0);
    expect(listener).toHaveBeenCalledTimes(4);

    unsubscribe();
    controller.setInputs(inputs(modelOf([room('a', 0), room('b', 10)], 'k5')));
    controller.tick(60);
    expect(listener).toHaveBeenCalledTimes(4);
    controller.dispose();
  });

  it('Test 12: the cache is pruned to the live nodes after each rebuild', () => {
    const cache = createNodeGeometryCache();
    const prune = vi.spyOn(cache, 'prune');
    const controller = createSceneController({ cache });
    const a = room('a', 0);
    const vault = room('vault', 20);
    controller.setInputs(inputs(modelOf([a, vault], 'with')));
    controller.tick(0);
    const keyA = cache.keyOf(a, CENTRE, WALL_HEIGHT);
    const keyVault = cache.keyOf(vault, CENTRE, WALL_HEIGHT);
    expect(prune).toHaveBeenCalledTimes(1);
    expect(prune.mock.calls[0][0].has(keyA) && prune.mock.calls[0][0].has(keyVault)).toBe(true);

    controller.setInputs(inputs(modelOf([a], 'without')));
    controller.tick(10);
    const live = prune.mock.calls[1][0];
    expect(live.has(keyA)).toBe(true);
    expect(live.has(keyVault)).toBe(false);
    controller.dispose();
  });

  it('Test 13: the group mounts the settled root, the transient rooms and the plate parts', () => {
    const controller = createSceneController();
    const model = modelOf([...plates(), room('a', 0), room('vault', 20)]);
    controller.setInputs(inputs(model, { entries: new Map([['vault', entry('revealing', 0)]]) }));
    controller.tick(1000);
    controller.tick(1100);
    const content = controller.content()!;
    const transient = content.transient.get('vault')!;
    const reachable = new Set<THREE.Object3D>();
    controller.group.traverse((o) => reachable.add(o));
    expect(reachable.has(content.root)).toBe(true);
    expect(reachable.has(transient.group)).toBe(true);
    expect(content.plateParts.length).toBeGreaterThan(0);
    for (const part of content.plateParts) expect(reachable.has(part.mesh)).toBe(true);
    controller.dispose();
  });

  describe('retained doors (plan 39-18, G-39-6, T-39-48)', () => {
    const withDoor = () => modelOf([room('a', 0), room('vault', 20), door('dv', 21, 'CLOSED', 'vault')], 'with');
    const without = () => modelOf([room('a', 0)], 'without');
    const doorBuckets = (controller: SceneController) => {
      let count = 0;
      controller.content()?.root.traverse((o) => {
        if (o.userData?.janus_bucket === 'door') count += 1;
      });
      return count;
    };

    it('Test G: the door of a hiding room stays through the pending delay and the fall and goes with the floor', () => {
      const controller = createSceneController();
      const listener = vi.fn();
      controller.subscribe(listener);
      controller.setInputs(inputs(withDoor()));
      controller.tick(0);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      const heard = listener.mock.calls.length;

      let rebuilds = 0;
      const tick = (ms: number) => {
        const result = controller.tick(ms);
        if (result.contentChanged) rebuilds += 1;
        return result;
      };
      controller.setInputs(inputs(without(), { entries: new Map([['vault', entry('hiding', 0)]]) }));
      tick(1000);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      expect(doorBuckets(controller)).toBe(1);
      tick(1100);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      expect(doorBuckets(controller)).toBe(1);
      rebuilds = 0;
      tick(1300);
      tick(1350);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      expect(rebuilds).toBe(0);

      tick(1450);
      expect(rebuilds).toBe(1);
      expect(controller.drawnRoomIds().has('vault')).toBe(false);
      expect(controller.doors()).toEqual([]);
      expect(doorBuckets(controller)).toBe(0);
      // One notification for the end of the fall (drawn set and door anchors change together); the hide itself is silent.
      expect(listener.mock.calls.length - heard).toBe(1);
      controller.setInputs(inputs(without()));
      tick(1600);
      expect(controller.doors()).toEqual([]);
      controller.dispose();
    });

    it('Test G: the GM and reduced motion drop the door at once', () => {
      for (const over of [{ viewer: 'gm' as const }, { reducedMotion: true }]) {
        const controller = createSceneController();
        controller.setInputs(inputs(withDoor(), over));
        controller.tick(0);
        expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
        controller.setInputs(inputs(without(), { ...over, entries: new Map([['vault', entry('hiding', 0)]]) }));
        controller.tick(1000);
        expect(controller.doors()).toEqual([]);
        expect(doorBuckets(controller)).toBe(0);
        controller.dispose();
      }
    });

    it('Test H: a door shared with a room that stays revealed remains in the model and is reported once', () => {
      const controller = createSceneController();
      const shared = door('dv', 21, 'CLOSED', 'a,vault');
      controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20), shared], 'with')));
      controller.tick(0);
      // The player model keeps the door for the revealed room a (it lists only that room).
      const stays = { ...shared, userData: { ...shared.userData, rooms: 'a' } };
      controller.setInputs(inputs(modelOf([room('a', 0), stays], 'without'), { entries: new Map([['vault', entry('hiding', 0)]]) }));
      controller.tick(1000);
      controller.tick(1100);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      expect(doorBuckets(controller)).toBe(1);
      controller.tick(1450);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      controller.dispose();
    });

    it('Test H: a door between two rooms hiding with different delays stays until the later fall is over', () => {
      const controller = createSceneController();
      const between = door('dv', 26, 'CLOSED', 'vault,lab');
      controller.setInputs(inputs(modelOf([room('a', 0), room('vault', 20), room('lab', 30), between], 'with')));
      controller.tick(0);
      controller.setInputs(
        inputs(modelOf([room('a', 0)], 'without'), {
          entries: new Map([
            ['vault', entry('hiding', 0)],
            ['lab', entry('hiding', 125)],
          ]),
        }),
      );
      controller.tick(1000);
      controller.tick(1100);
      controller.tick(1450); // vault is over, lab (delay 125) is still falling
      expect(controller.drawnRoomIds().has('vault')).toBe(false);
      expect(controller.drawnRoomIds().has('lab')).toBe(true);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      expect(doorBuckets(controller)).toBe(1);
      controller.tick(1500);
      expect(controller.doors().map((d) => d.id)).toEqual(['dv']);
      controller.tick(1550);
      expect(controller.drawnRoomIds().has('lab')).toBe(false);
      expect(controller.doors()).toEqual([]);
      expect(doorBuckets(controller)).toBe(0);
      controller.dispose();
    });

    it('Test I: a door that was never drawn is never retained, and nothing of a retained door outlives the fall', () => {
      const controller = createSceneController();
      // The vault and its door were hidden before the first model: nothing to remember.
      controller.setInputs(inputs(without(), { entries: new Map([['vault', entry('hiding', 0)]]) }));
      controller.tick(1000);
      controller.tick(1100);
      expect(controller.doors()).toEqual([]);
      expect(doorBuckets(controller)).toBe(0);
      controller.dispose();

      const second = createSceneController();
      second.setInputs(inputs(withDoor()));
      second.tick(0);
      second.setInputs(inputs(without(), { entries: new Map([['vault', entry('hiding', 0)]]) }));
      second.tick(1000);
      second.tick(1100);
      expect(verticesInBand(second, 20.5, 21.5)).toBeGreaterThan(0);
      second.tick(1450);
      expect(verticesInBand(second, ...VAULT_BAND)).toBe(0);
      expect(second.doors()).toEqual([]);
      second.dispose();
    });

    it('Test I: dispose with a retained door in the content releases every geometry and material once', () => {
      const disposals = trackDisposals();
      const controller = createSceneController();
      controller.setInputs(inputs(withDoor()));
      controller.tick(0);
      controller.setInputs(inputs(without(), { entries: new Map([['vault', entry('hiding', 0)]]) }));
      controller.tick(1000);
      controller.tick(1100);
      expect(controller.doors()).toHaveLength(1);
      controller.dispose();
      expect(disposals.geometries.size).toBeGreaterThan(0);
      expect(Math.max(...disposals.geometries.values())).toBe(1);
      expect(Math.max(...disposals.materials.values())).toBe(1);
    });

    it('Test I: only the doors of rooms that are retained now are offered (a door whose fall ended is not)', () => {
      const cache = createNodeGeometryCache();
      const prune = vi.spyOn(cache, 'prune');
      const controller = createSceneController({ cache });
      const d1 = door('d1', 21, 'CLOSED', 'v1');
      const d2 = door('d2', 31, 'CLOSED', 'v2');
      controller.setInputs(inputs(modelOf([room('a', 0), room('v1', 20), room('v2', 30), d1, d2], 'all')));
      controller.tick(0);
      controller.setInputs(inputs(modelOf([room('a', 0), room('v2', 30), d2], 'no-v1'), { entries: new Map([['v1', entry('hiding', 0)]]) }));
      controller.tick(1000);
      controller.tick(1450); // the v1 fall is over; d1 is still remembered (v1 is in the grace window)
      expect(controller.doors().map((d) => d.id)).toEqual(['d2']);

      controller.setInputs(inputs(modelOf([room('a', 0)], 'no-v2'), { entries: new Map([['v2', entry('hiding', 0)]]) }));
      controller.tick(1500);
      controller.tick(1600);
      expect(controller.doors().map((d) => d.id)).toEqual(['d2']);
      const live = prune.mock.calls[prune.mock.calls.length - 1][0];
      expect(live.has(cache.keyOf(d2, CENTRE, WALL_HEIGHT))).toBe(true);
      expect(live.has(cache.keyOf(d1, CENTRE, WALL_HEIGHT))).toBe(false);
      controller.dispose();
    });
  });
});
