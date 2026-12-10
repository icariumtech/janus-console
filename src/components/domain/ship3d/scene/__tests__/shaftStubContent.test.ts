/**
 * shaftStubContent — the shaft columns (fill and edges) in at most two draw calls: translucent glass columns in the kind
 * colour, reaching up above the deck or down below it (Phase 40 plan 04, redesigned on UAT; VIEW-06, D-11, D-15).
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SHAFT_KIND_COLOUR } from '@/components/domain/encounter/renderer/mapColors';
import { gridToWorld, ROOM_T, type Centre } from '../contract';
import { countDrawCalls } from '../drawBudget';
import type { ShaftStub } from '../shaftStubs';
import { applyFade } from '../fadeMaterials';
import { buildShaftStubContent, STUB_REACH } from '../shaftStubContent';

const CENTRE: Centre = { cx: 2, cy: 3 };

function stub(over: Partial<ShaftStub> = {}): ShaftStub {
  return {
    id: 'S1|up',
    shaft: 'S1',
    kind: 'ladder',
    direction: 'up',
    x: 6,
    y: 9,
    roomId: 'r',
    size: { w: 1, h: 1 },
    targetDeckId: 'deck_b',
    label: 'DECK B',
    title: 'Jump to Deck B',
    dim: 1,
    ...over,
  };
}

function tagged(group: THREE.Group, kind: string): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  group.traverse((o) => {
    if (o.userData?.janus_overlay === kind) out.push(o);
  });
  return out;
}

const fillOf = (group: THREE.Group) => tagged(group, 'shaft-stub-fill')[0] as THREE.InstancedMesh | undefined;
const edgesOf = (group: THREE.Group) => tagged(group, 'shaft-stub-edges')[0] as THREE.LineSegments | undefined;

/** The world-space box of instance `i` of the fill. */
function columnBox(fill: THREE.InstancedMesh, i = 0): THREE.Box3 {
  const matrix = new THREE.Matrix4();
  fill.getMatrixAt(i, matrix);
  fill.geometry.computeBoundingBox();
  return fill.geometry.boundingBox!.clone().applyMatrix4(matrix);
}

function many(n: number): ShaftStub[] {
  return Array.from({ length: n }, (_, i) =>
    stub({
      id: `S${i}|${i % 2 ? 'up' : 'down'}`,
      shaft: `S${i}`,
      kind: i % 3 ? 'ladder' : 'elevator',
      direction: i % 2 ? 'up' : 'down',
      x: i,
      y: i * 2,
      dim: i % 3 === 0 ? 0.22 : 1,
    }),
  );
}

describe('empty set', () => {
  it('gives an empty group and zero draw calls', () => {
    const content = buildShaftStubContent({ stubs: [], centre: CENTRE, floorY: 0 });
    expect(content.group.children).toHaveLength(0);
    expect(content.drawCalls).toBe(0);
    expect(countDrawCalls(content.group)).toBe(0);
  });
});

describe('draw calls', () => {
  it('gives one InstancedMesh and one LineSegments for a stub, and no marker object', () => {
    const { group, drawCalls } = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0 });
    expect(fillOf(group)).toBeInstanceOf(THREE.InstancedMesh);
    expect(fillOf(group)!.count).toBe(1);
    expect(edgesOf(group)).toBeInstanceOf(THREE.LineSegments);
    expect(tagged(group, 'shaft-stub-markers')).toHaveLength(0);
    expect(drawCalls).toBe(countDrawCalls(group));
    expect(drawCalls).toBe(2);
  });

  it('keeps fifty mixed stubs within 2 draw calls, up and down together in one fill', () => {
    const { group, drawCalls } = buildShaftStubContent({ stubs: many(50), centre: CENTRE, floorY: 0 });
    expect(drawCalls).toBe(2);
    expect(countDrawCalls(group)).toBe(2);
    expect(fillOf(group)!.count).toBe(50);
  });

  it('is never pickable', () => {
    const { group } = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0 });
    const [wx, wz] = gridToWorld(6, 9, CENTRE);
    const ray = new THREE.Raycaster(new THREE.Vector3(wx, 5, wz), new THREE.Vector3(0, -1, 0));
    group.updateMatrixWorld(true);
    expect(ray.intersectObject(group, true)).toEqual([]);
  });
});

describe('column geometry', () => {
  it('puts an up column on the slab top, STUB_REACH high, covering its size around the stop', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ size: { w: 2, h: 3 } })], centre: CENTRE, floorY: 1 });
    const box = columnBox(fillOf(group)!);
    const [wx, wz] = gridToWorld(6, 9, CENTRE);
    expect(STUB_REACH).toBe(1.6);
    expect(box.min.y).toBeCloseTo(1 + ROOM_T, 5);
    expect(box.max.y).toBeCloseTo(1 + ROOM_T + STUB_REACH, 5);
    expect(box.max.x - box.min.x).toBeCloseTo(2, 5);
    expect(box.max.z - box.min.z).toBeCloseTo(3, 5);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(wx, 5);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(wz, 5);
  });

  it('runs a down column from the slab top DOWN below the deck, as a solid column rather than a dashed box', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ direction: 'down' })], centre: CENTRE, floorY: 1 });
    const box = columnBox(fillOf(group)!);
    expect(box.max.y).toBeCloseTo(1 + ROOM_T, 5);
    expect(box.min.y).toBeCloseTo(1 + ROOM_T - STUB_REACH, 5);
    // The edges are the 12 plain edges of the box, never cut into dashes.
    expect(edgesOf(group)!.geometry.getAttribute('position').count).toBe(24);
    const edgeBox = new THREE.Box3().setFromBufferAttribute(edgesOf(group)!.geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(edgeBox.max.y).toBeCloseTo(1 + ROOM_T, 5);
    expect(edgeBox.min.y).toBeCloseTo(1 + ROOM_T - STUB_REACH, 5);
  });

  it('draws the columns translucent, without depth test (they are seen through the slab), faded toward the far end', () => {
    const { group } = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0 });
    const fill = fillOf(group)!;
    const material = fill.material as THREE.MeshBasicMaterial;
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBeCloseTo(0.35, 5);
    expect(material.depthTest).toBe(false);
    expect(material.vertexColors).toBe(true);
    const colour = fill.geometry.getAttribute('color');
    const position = fill.geometry.getAttribute('position');
    let nearLevel = 0;
    let farLevel = 1;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 0) nearLevel = Math.max(nearLevel, colour.getX(i));
      else farLevel = Math.min(farLevel, colour.getX(i));
    }
    expect(nearLevel).toBe(1);
    expect(farLevel).toBeLessThan(0.2);
  });

  it('fades the edges of a down column toward the bottom end', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ direction: 'down' })], centre: CENTRE, floorY: 0 });
    const position = edgesOf(group)!.geometry.getAttribute('position');
    const colour = edgesOf(group)!.geometry.getAttribute('color');
    let top = 0;
    let bottom = 1;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > ROOM_T - 1e-6) top = Math.max(top, colour.getX(i));
      else bottom = Math.min(bottom, colour.getX(i));
    }
    expect(top).toBeGreaterThan(bottom);
    expect(bottom).toBeLessThan(0.7 * top);
  });
});

describe('kind colour', () => {
  it('draws a ladder amber and an elevator teal, the 2D shaft colours', () => {
    const stubs = [stub({ kind: 'ladder' }), stub({ id: 'E1|up', shaft: 'E1', kind: 'elevator', x: 9 })];
    const { group } = buildShaftStubContent({ stubs, centre: CENTRE, floorY: 0 });
    const fill = fillOf(group)!;
    const c = new THREE.Color();
    fill.getColorAt(0, c);
    expect(c.getHexString()).toBe(new THREE.Color(SHAFT_KIND_COLOUR.ladder).getHexString());
    fill.getColorAt(1, c);
    expect(c.getHexString()).toBe(new THREE.Color(SHAFT_KIND_COLOUR.elevator).getHexString());
    expect(SHAFT_KIND_COLOUR.ladder).not.toBe(SHAFT_KIND_COLOUR.elevator);
    const edge = edgesOf(group)!.geometry.getAttribute('color');
    // The first vertex of an up column's first edge sits on the slab, at full level.
    expect(new THREE.Color(edge.getX(0), edge.getY(0), edge.getZ(0)).getHexString()).toBe(new THREE.Color(SHAFT_KIND_COLOUR.ladder).getHexString());
  });
});

describe('deck crossfade (plan 12, D-09)', () => {
  it('fades the whole stub group with applyFade through the material opacity and restores it', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ dim: 0.22 })], centre: CENTRE, floorY: 0 });
    const fill = fillOf(group)!.material as THREE.MeshBasicMaterial;
    const edges = edgesOf(group)!.material as THREE.LineBasicMaterial;
    applyFade(group, 0.5);
    expect(fill.opacity).toBeCloseTo(0.175, 9);
    expect(edges.opacity).toBeCloseTo(0.5, 9);
    applyFade(group, 1);
    expect(fill.opacity).toBe(0.35);
    expect(edges.opacity).toBe(1);
  });
});

describe('ghost dim', () => {
  it('draws a dimmed stub at 0.22 and a normal stub at 1', () => {
    const stubs = [stub({ dim: 0.22 }), stub({ id: 'S2|up', shaft: 'S2', x: 9, dim: 1 })];
    const { group } = buildShaftStubContent({ stubs, centre: CENTRE, floorY: 0 });
    const base = new THREE.Color(SHAFT_KIND_COLOUR.ladder);
    const c = new THREE.Color();
    const fill = fillOf(group)!;
    fill.getColorAt(0, c);
    expect(c.r).toBeCloseTo(base.r * 0.22, 5);
    fill.getColorAt(1, c);
    expect(c.r).toBeCloseTo(base.r, 5);
    const edgeColour = edgesOf(group)!.geometry.getAttribute('color');
    expect(edgeColour.getX(0)).toBeCloseTo(base.r * 0.22, 5);
    // Each column has 24 edge vertices, 12 of them at the slab end; the second column starts after the first.
    expect(edgeColour.getX(24)).toBeCloseTo(base.r, 5);
  });
});

describe('dispose', () => {
  it('frees every geometry and material it created and is safe to call twice', () => {
    const content = buildShaftStubContent({ stubs: many(6), centre: CENTRE, floorY: 0 });
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    content.group.traverse((o) => {
      const drawable = o as THREE.Mesh;
      if (drawable.geometry) geometries.push(drawable.geometry);
      if (drawable.material) materials.push(drawable.material as THREE.Material);
    });
    expect(geometries.length).toBe(2);
    expect(materials.length).toBe(2);
    const geometrySpies = geometries.map((g) => vi.spyOn(g, 'dispose'));
    const materialSpies = materials.map((m) => vi.spyOn(m, 'dispose'));
    content.dispose();
    for (const spy of [...geometrySpies, ...materialSpies]) expect(spy).toHaveBeenCalledTimes(1);
    expect(content.group.children).toHaveLength(0);
    expect(() => content.dispose()).not.toThrow();
  });
});

describe('robustness', () => {
  it('skips a stub with a non-finite position or size instead of throwing', () => {
    const stubs = [stub({ x: Number.NaN }), stub({ id: 'S2|up', shaft: 'S2', size: { w: Number.POSITIVE_INFINITY, h: 1 } }), stub({ id: 'S3|up', shaft: 'S3', x: 1 })];
    const { group, drawCalls } = buildShaftStubContent({ stubs, centre: CENTRE, floorY: 0 });
    expect(fillOf(group)!.count).toBe(1);
    expect(drawCalls).toBeLessThanOrEqual(2);
  });
});
