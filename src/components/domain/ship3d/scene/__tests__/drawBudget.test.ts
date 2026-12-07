/**
 * drawBudget — the phone draw-call budget as a measured unit test on the real largest decks
 * (Phase 39 plan 07, D-12, VIEW-08). The room and door share only; overlays are added by plan 10.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import { buildEncounterContent, type EncounterContent } from '../buildEncounterContent';
import { buildSceneModel, type SceneModel } from '../buildSceneModel';
import { narrowToActiveDeck } from '../activeDeck';
import { countContentDrawCalls, countDrawCalls, DRAW_CALL_BUDGET } from '../drawBudget';
import { createNodeGeometryCache } from '../nodeGeometryCache';
import { gmSceneInput } from '../sceneInput';
import { deckById, largestDeckByRooms, loadShip } from './helpers/deckplanFixture';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Floor under which a builder that draws nothing could not pass (a floor, a wall, an outline and a door at least). */
const FLOOR = 6;

function modelFor(slug: string, pick: (decks: ReturnType<typeof loadShip>['decks']) => string, viewer: 'gm' | 'player'): SceneModel {
  const { listing, decks } = loadShip(slug);
  const deckId = pick(decks);
  const input = narrowToActiveDeck(gmSceneInput(listing), deckId);
  return buildSceneModel(input, { kind: viewer }, { quiet: true });
}

const demeterDeckA = (decks: ReturnType<typeof loadShip>['decks']) => deckById(decks, 'deck_a').id;
const cronusLargest = (decks: ReturnType<typeof loadShip>['decks']) => largestDeckByRooms(decks).id;

function measure(model: SceneModel, viewer: 'gm' | 'player', animatingCount = 0): { content: EncounterContent; calls: number } {
  const rooms = model.nodes.filter((n) => n.kind === 'room');
  const animating = new Map<string, { anim: RevealAnim; progress: number }>();
  for (const room of rooms.slice(0, animatingCount)) animating.set(room.id, { anim: 'revealing', progress: 0.5 });
  const content = buildEncounterContent(model, { viewer, cache: createNodeGeometryCache(), animating });
  return { content, calls: countContentDrawCalls(content) };
}

describe('countDrawCalls', () => {
  const holo = () => new THREE.MeshBasicMaterial();
  const box = () => new THREE.BoxGeometry(1, 1, 1);

  it('counts an empty group as 0', () => {
    expect(countDrawCalls(new THREE.Group())).toBe(0);
  });

  it('counts one mesh with one material as 1', () => {
    expect(countDrawCalls(new THREE.Mesh(box(), holo()))).toBe(1);
  });

  it('counts a mesh with a two-material array and two groups as 2', () => {
    const geometry = box();
    geometry.clearGroups();
    geometry.addGroup(0, 18, 0);
    geometry.addGroup(18, 18, 1);
    expect(countDrawCalls(new THREE.Mesh(geometry, [holo(), holo()]))).toBe(2);
  });

  it('counts a material array with no groups as its length', () => {
    const geometry = box();
    geometry.clearGroups();
    expect(countDrawCalls(new THREE.Mesh(geometry, [holo(), holo(), holo()]))).toBe(3);
  });

  it('ignores an invisible object and a child of an invisible parent', () => {
    const hidden = new THREE.Mesh(box(), holo());
    hidden.visible = false;
    const parent = new THREE.Group();
    parent.visible = false;
    parent.add(new THREE.Mesh(box(), holo()));
    expect(countDrawCalls(hidden)).toBe(0);
    expect(countDrawCalls(parent)).toBe(0);
  });

  it('ignores an object whose geometry has no positions', () => {
    expect(countDrawCalls(new THREE.Mesh(new THREE.BufferGeometry(), holo()))).toBe(0);
  });

  it('counts LineSegments, Points and InstancedMesh as 1 each', () => {
    const line = new THREE.LineSegments(box(), new THREE.LineBasicMaterial());
    const points = new THREE.Points(box(), new THREE.PointsMaterial());
    const instanced = new THREE.InstancedMesh(box(), holo(), 4);
    expect(countDrawCalls(line)).toBe(1);
    expect(countDrawCalls(points)).toBe(1);
    expect(countDrawCalls(instanced)).toBe(1);
  });

  it('traverses nested groups and arrays of roots', () => {
    const inner = new THREE.Group();
    inner.add(new THREE.Mesh(box(), holo()), new THREE.Mesh(box(), holo()));
    const outer = new THREE.Group();
    outer.add(inner);
    expect(countDrawCalls(outer)).toBe(2);
    expect(countDrawCalls([outer, new THREE.Mesh(box(), holo())])).toBe(3);
  });
});

describe('demeter deck_a (the largest real deck)', () => {
  it('draws the GM deck, hidden rooms included, within the budget', () => {
    const model = modelFor('demeter', demeterDeckA, 'gm');
    const { content, calls } = measure(model, 'gm');
    const rooms = model.nodes.filter((n) => n.kind === 'room').length;
    expect(content.stats.rooms, `rooms drawn (measured ${calls} draw calls)`).toBe(rooms);
    expect(rooms).toBe(55);
    expect(content.stats.doors).toBe(59);
    expect(calls, `demeter deck_a GM draw calls ${calls}`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
    expect(calls, `demeter deck_a GM draw calls ${calls} (floor)`).toBeGreaterThanOrEqual(FLOOR);
  });

  it('draws the player deck with every room revealed within the budget, no more than the GM', () => {
    const gm = measure(modelFor('demeter', demeterDeckA, 'gm'), 'gm');
    const player = measure(modelFor('demeter', demeterDeckA, 'player'), 'player');
    expect(player.calls, `demeter deck_a player draw calls ${player.calls}`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
    expect(player.calls, `demeter deck_a player draw calls ${player.calls} (floor)`).toBeGreaterThanOrEqual(FLOOR);
    expect(player.calls, `player ${player.calls} vs gm ${gm.calls}`).toBeLessThanOrEqual(gm.calls);
  });

  it('stays within the budget with six rooms animating at once (the stagger maximum)', () => {
    const { content, calls } = measure(modelFor('demeter', demeterDeckA, 'player'), 'player', 6);
    expect(content.transient.size).toBe(6);
    expect(calls, `demeter deck_a with 6 transient rooms ${calls}`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  });
});

describe('cronus (the largest deck)', () => {
  it('draws the GM and the player deck within the budget', () => {
    for (const viewer of ['gm', 'player'] as const) {
      const { calls } = measure(modelFor('cronus', cronusLargest, viewer), viewer);
      expect(calls, `cronus ${viewer} draw calls ${calls}`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
      expect(calls, `cronus ${viewer} draw calls ${calls} (floor)`).toBeGreaterThanOrEqual(FLOOR);
    }
  });
});

describe('dispose on the real deck', () => {
  it('disposes each merged geometry and material exactly once and never the cache geometry', () => {
    const cache = createNodeGeometryCache();
    const model = modelFor('demeter', demeterDeckA, 'gm');
    const content = buildEncounterContent(model, { viewer: 'gm', cache });
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const visit = (object: THREE.Object3D) =>
      object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.geometry) return;
        geometries.add(mesh.geometry);
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(m);
      });
    visit(content.root);
    for (const part of content.plateParts) {
      visit(part.mesh);
      if (part.outline) visit(part.outline);
    }
    expect(geometries.size, 'merged geometries held').toBeGreaterThanOrEqual(FLOOR);
    const room = model.nodes.find((n) => n.kind === 'room')!;
    const cachedSlab = cache.get(room, model.centre!, 1.6).slab;
    const cacheSpy = cachedSlab ? vi.spyOn(cachedSlab, 'dispose') : null;
    const geometrySpies = [...geometries].map((g) => vi.spyOn(g, 'dispose'));
    const materialSpies = [...materials].map((m) => vi.spyOn(m, 'dispose'));
    content.dispose();
    for (const spy of geometrySpies) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of materialSpies) expect(spy).toHaveBeenCalledTimes(1);
    expect(cacheSpy).not.toBeNull();
    expect(cacheSpy).toHaveBeenCalledTimes(0);
    cache.dispose();
    expect(cacheSpy).toHaveBeenCalledTimes(1);
  });
});
