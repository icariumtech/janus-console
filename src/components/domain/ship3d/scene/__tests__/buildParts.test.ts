/**
 * buildParts: the headless parts of the generated ship (Phase 38 plan 11, D-06, GEN-05).
 * three.js without WebGL: geometry and materials are plain objects, so every rule is checked here.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as THREE from 'three';
import type { AuthoredDoor, GridRoom } from '@/types/encounterMap';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { styleFor } from '@/components/domain/hologram/hologramStyle';
import { buildSceneModel, type SceneModel } from '../buildSceneModel';
import { playerSceneInput, type SceneInput } from '../sceneInput';
import { DOOR_H } from '../contract';
import { applyNodeStyles, assembleRoot, buildParts, disposeParts, type GeneratedPart } from '../generate/buildParts';

const GM = { kind: 'gm' } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

function baseAlpha(): SceneInput {
  const data = JSON.parse(readFileSync(resolve(process.cwd(), 'core/tests/fixtures/ship_scene_base_alpha.json'), 'utf8'));
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...data });
}

function room(id: string, x: number, y: number, w: number, h: number): GridRoom {
  return { id, name: id.toUpperCase(), rects: [{ x, y, w, h }] };
}

function door(id: string, rooms: [string, string] | [string], x: number, y: number, angle: number): AuthoredDoor {
  return { id, rooms, position: { x, y, angle }, type: 'standard', status: 'CLOSED' };
}

/** Two decks, a shared hull and a hull pod on the upper deck: every node kind. */
function ship(): SceneInput {
  return {
    decks: [
      {
        id: 'low',
        level: 1,
        rotation: undefined,
        rooms: [room('bridge', 0, 0, 4, 4), room('vault', 4, 1, 4, 2)],
        doors: [door('door_a', ['bridge', 'vault'], 4, 1.5, 90)],
      },
      { id: 'high', level: 2, rotation: undefined, rooms: [room('galley', 0, 0, 4, 4)], doors: [door('door_c', ['galley'], 1.5, 4, 0)] },
    ],
    levels: [1, 2],
    sharedHull: { polygon: [[-1, -1], [9, -1], [9, 5], [-1, 5]] },
    hullDecks: [
      { id: 'low', level: 1, rotation: undefined, hull: undefined },
      { id: 'high', level: 2, rotation: undefined, hull: { polygon: [[10, 0], [12, 0], [12, 2], [10, 2]] } },
    ],
    settings: { gridCenter: [6, 2], deckSpacing: undefined, accents: {} },
    faultFlags: { rotation: false, door: false },
    roomVisibility: {},
  };
}

const kinds = (parts: GeneratedPart[]) => parts.map((p) => p.kind);

function allGeometries(parts: GeneratedPart[]): THREE.BufferGeometry[] {
  return parts.flatMap((p) => [p.mesh.geometry, ...(p.outline ? [p.outline.geometry] : [])]);
}

function allMaterials(parts: GeneratedPart[]): THREE.Material[] {
  return parts.flatMap((p) => [...p.surfaces.map((s) => s.material), ...(p.edgeMaterial ? [p.edgeMaterial] : [])]);
}

function partOf(parts: GeneratedPart[], id: string): GeneratedPart {
  const found = parts.find((p) => p.id === id);
  if (!found) throw new Error(`no part ${id}`);
  return found;
}

describe('buildParts', () => {
  it('builds one part per node of every kind', () => {
    const model = buildSceneModel(ship(), GM);
    const parts = buildParts(model);
    expect(parts).toHaveLength(model.nodes.length);
    expect(new Set(kinds(parts))).toEqual(new Set(['room', 'door', 'deck_floor', 'hull']));
  });

  it('gives rooms and corridors a slab and an outline, doors and plates a slab only, hulls both', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    for (const p of parts) {
      if (p.kind === 'room' || p.kind === 'hull') expect(p.outline).not.toBeNull();
      else expect(p.outline).toBeNull();
    }
  });

  it('draws every node: each part userData has a janus_type styleFor knows, and every position is finite', () => {
    for (const input of [baseAlpha(), ship()]) {
      const parts = buildParts(buildSceneModel(input, GM));
      expect(parts.length).toBeGreaterThan(0);
      for (const p of parts) {
        expect(styleFor(p.extras)).not.toBeNull();
        expect(p.mesh.userData.janus_type).toBe(p.extras.janus_type);
        for (const geometry of allGeometries([p])) {
          const position = geometry.getAttribute('position');
          expect(position.count).toBeGreaterThan(0);
          expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it('places a door bar DOOR_H / 2 above its floor, with the rotation from the placement', () => {
    const model = buildSceneModel(ship(), GM);
    const parts = buildParts(model);
    for (const node of model.nodes) {
      if (node.kind !== 'door') continue;
      const part = partOf(parts, node.id);
      expect(part.mesh.position.y).toBeCloseTo(node.floorY + DOOR_H / 2);
      expect(Number.isFinite(part.mesh.rotation.y)).toBe(true);
    }
    const upper = model.nodes.find((n) => n.kind === 'door' && n.id === 'door_c');
    expect(upper?.floorY).toBeGreaterThan(0);
  });

  it('gives a hull a two-material mesh with the faint cap first and the wall second (D-06)', () => {
    const parts = buildParts(buildSceneModel(ship(), GM)).filter((p) => p.kind === 'hull');
    expect(parts.length).toBe(2);
    for (const hull of parts) {
      expect(Array.isArray(hull.mesh.material)).toBe(true);
      expect(hull.surfaces.map((s) => s.extras.janus_type)).toEqual(['hull_cap', 'hull']);
      expect(hull.mesh.material).toEqual(hull.surfaces.map((s) => s.material));
    }
  });

  it('builds a base_alpha ship of rooms, doors and a plate', () => {
    const parts = buildParts(buildSceneModel(baseAlpha(), GM));
    expect(parts.filter((p) => p.kind === 'room').length).toBe(5);
    expect(parts.filter((p) => p.kind === 'door').length).toBe(5);
    expect(parts.filter((p) => p.kind === 'deck_floor').length).toBe(1);
  });

  it('assembles every mesh and outline under one root with a finite box', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    const { root, box } = assembleRoot(parts);
    let meshes = 0;
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    expect(meshes).toBe(parts.length);
    expect(box.isEmpty()).toBe(false);
    expect([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite)).toBe(true);
  });

  it('returns no parts for a model with no centre', () => {
    const input = ship();
    input.settings = { ...input.settings, gridCenter: null };
    expect(buildParts(buildSceneModel(input, GM))).toEqual([]);
  });
});

describe('applyNodeStyles', () => {
  const isGM = true;

  it('sets the surface opacity to fill and the edge colour to colour times edge for a revealed room', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    applyNodeStyles(parts, { roomVisibility: {}, doorStatus: {}, currentDeckId: 'low', isGM });
    const bridge = partOf(parts, 'bridge');
    const style = styleFor(bridge.extras)!;
    expect(bridge.mesh.visible).toBe(true);
    expect(bridge.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(style.fill);
    const expected = new THREE.Color(style.color).multiplyScalar(style.edge);
    expect(bridge.edgeMaterial!.color.r).toBeCloseTo(expected.r);
    expect(bridge.edgeMaterial!.color.g).toBeCloseTo(expected.g);
    expect(bridge.edgeMaterial!.color.b).toBeCloseTo(expected.b);
  });

  it('hides a hidden room and its door from a player but dims it to 0.22 for the GM', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    const hidden = { vault: false };
    applyNodeStyles(parts, { roomVisibility: hidden, doorStatus: {}, currentDeckId: 'low', isGM: false });
    expect(partOf(parts, 'vault').mesh.visible).toBe(false);
    expect(partOf(parts, 'vault').outline!.visible).toBe(false);
    expect(partOf(parts, 'door_a').mesh.visible).toBe(true); // bridge is still revealed

    applyNodeStyles(parts, { roomVisibility: hidden, doorStatus: {}, currentDeckId: 'low', isGM: true });
    const vault = partOf(parts, 'vault');
    expect(vault.mesh.visible).toBe(true);
    expect(vault.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(styleFor(vault.extras)!.fill * 0.22);
  });

  it('hides a door whose rooms are all hidden from a player and dims it for the GM', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    const hidden = { bridge: false, vault: false };
    applyNodeStyles(parts, { roomVisibility: hidden, doorStatus: {}, currentDeckId: 'low', isGM: false });
    expect(partOf(parts, 'door_a').mesh.visible).toBe(false);
    applyNodeStyles(parts, { roomVisibility: hidden, doorStatus: {}, currentDeckId: 'low', isGM: true });
    const bar = partOf(parts, 'door_a');
    expect(bar.mesh.visible).toBe(true);
    expect(bar.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(styleFor(bar.extras)!.fill * 0.22);
  });

  it('dims every deck but the current one to 0.3, and a hidden room on another deck to 0.22 times 0.3', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    applyNodeStyles(parts, { roomVisibility: { galley: false }, doorStatus: {}, currentDeckId: 'low', isGM });
    const bridge = partOf(parts, 'bridge');
    const galley = partOf(parts, 'galley');
    expect(bridge.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(styleFor(bridge.extras)!.fill);
    expect(galley.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(styleFor(galley.extras)!.fill * 0.22 * 0.3);
    const upperPlate = parts.find((p) => p.kind === 'deck_floor' && p.extras.deck_id === 'high')!;
    expect(upperPlate.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(styleFor(upperPlate.extras)!.fill * 0.3);
  });

  it('emphasises nothing when no current deck is given', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    applyNodeStyles(parts, { roomVisibility: {}, doorStatus: {}, currentDeckId: '', isGM });
    const galley = partOf(parts, 'galley');
    expect(galley.surfaces[0].material.uniforms.uOpacity.value).toBeCloseTo(styleFor(galley.extras)!.fill);
  });

  it('colours a locked door the hazard colour, in place, with no geometry replaced', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    const bar = partOf(parts, 'door_a');
    applyNodeStyles(parts, { roomVisibility: {}, doorStatus: {}, currentDeckId: 'low', isGM });
    const before = { geometry: bar.mesh.geometry, material: bar.surfaces[0].material, mesh: bar.mesh };
    const idsBefore = allGeometries(parts);
    const calmColour = bar.surfaces[0].material.uniforms.uColor.value.getHex();
    expect(calmColour).not.toBe(new THREE.Color(COLORS.hazard).getHex());

    applyNodeStyles(parts, { roomVisibility: {}, doorStatus: { door_a: 'LOCKED' }, currentDeckId: 'low', isGM });
    expect(bar.surfaces[0].material.uniforms.uColor.value.getHex()).toBe(new THREE.Color(COLORS.hazard).getHex());
    expect(bar.mesh.geometry).toBe(before.geometry);
    expect(bar.surfaces[0].material).toBe(before.material);
    expect(bar.mesh).toBe(before.mesh);
    expect(allGeometries(parts)).toEqual(idsBefore);
    allGeometries(parts).forEach((g, i) => expect(g).toBe(idsBefore[i]));

    applyNodeStyles(parts, { roomVisibility: {}, doorStatus: { door_a: 'CLOSED' }, currentDeckId: 'low', isGM });
    expect(bar.surfaces[0].material.uniforms.uColor.value.getHex()).toBe(calmColour);
  });

  it('draws deck plates in the hull fill colour, hull walls at fill 0.05 and caps at 0.02 with no cap lines', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    applyNodeStyles(parts, { roomVisibility: {}, doorStatus: {}, currentDeckId: '', isGM });
    const plate = parts.find((p) => p.kind === 'deck_floor')!;
    expect(plate.surfaces[0].material.uniforms.uColor.value.getHex()).toBe(new THREE.Color(COLORS.hullFill).getHex());
    const hull = parts.find((p) => p.kind === 'hull')!;
    const [cap, wall] = hull.surfaces;
    expect(cap.material.uniforms.uOpacity.value).toBeCloseTo(0.02);
    expect(wall.material.uniforms.uOpacity.value).toBeCloseTo(0.05);
    // The only line set is the wall outline, at edge strength 1.4 of the hull colour.
    expect(hull.outline).not.toBeNull();
    const expected = new THREE.Color(COLORS.teal).multiplyScalar(1.4);
    expect(hull.edgeMaterial!.color.r).toBeCloseTo(expected.r);
  });
});

describe('accents and rebuilds', () => {
  it('an accents-only change builds parts with the new accent colour', () => {
    const withAccent = (accents: Record<string, string>) => {
      const input = ship();
      input.settings = { gridCenter: [6, 2], deckSpacing: undefined, accents };
      return buildParts(buildSceneModel(input, GM));
    };
    const plain = partOf(withAccent({}), 'bridge');
    const hazard = partOf(withAccent({ bridge: 'hazard' }), 'bridge');
    expect(hazard.extras.accent).not.toBe(plain.extras.accent);
    expect(hazard.surfaces[0].material.uniforms.uColor.value.getHexString()).not.toBe(
      plain.surfaces[0].material.uniforms.uColor.value.getHexString(),
    );
  });
});

describe('disposeParts', () => {
  it('disposes every geometry and material exactly once', () => {
    const parts = buildParts(buildSceneModel(ship(), GM));
    const geometries = [...new Set(allGeometries(parts))];
    const materials = [...new Set(allMaterials(parts))];
    expect(geometries.length).toBeGreaterThan(0);
    expect(materials.length).toBeGreaterThan(0);
    const spies = [...geometries, ...materials].map((o) => vi.spyOn(o, 'dispose'));
    disposeParts(parts);
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('model identity', () => {
  it('builds equal geometry for the same payload delivered as new objects (the key is content)', () => {
    const a: SceneModel = buildSceneModel(ship(), GM);
    const b: SceneModel = buildSceneModel(JSON.parse(JSON.stringify(ship())), GM);
    expect(a).not.toBe(b);
    expect(a.key).toBe(b.key);
  });
});
