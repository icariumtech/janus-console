/**
 * shaftStubContent — the stub columns, edges and markers in at most three draw calls (Phase 40 plan 04; VIEW-06, D-11, D-15).
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { gridToWorld, ROOM_T, type Centre } from '../contract';
import { countDrawCalls } from '../drawBudget';
import type { ShaftStub } from '../shaftStubs';
import { applyFade } from '../fadeMaterials';
import { buildShaftStubContent, SHAFT_STUB_COLOUR, STUB_HEIGHT } from '../shaftStubContent';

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
const markersOf = (group: THREE.Group) => tagged(group, 'shaft-stub-markers')[0] as THREE.Points | undefined;

function many(n: number): ShaftStub[] {
  return Array.from({ length: n }, (_, i) =>
    stub({ id: `S${i}|${i % 2 ? 'up' : 'down'}`, shaft: `S${i}`, direction: i % 2 ? 'up' : 'down', x: i, y: i * 2, dim: i % 3 === 0 ? 0.22 : 1 }),
  );
}

describe('empty set (Test 1)', () => {
  it('gives an empty group and zero draw calls', () => {
    const content = buildShaftStubContent({ stubs: [], centre: CENTRE, floorY: 0 });
    expect(content.group.children).toHaveLength(0);
    expect(content.drawCalls).toBe(0);
    expect(countDrawCalls(content.group)).toBe(0);
  });
});

describe('one up stub (Test 2)', () => {
  it('gives an InstancedMesh of one instance, a LineSegments and a Points within 3 calls', () => {
    const { group, drawCalls } = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0 });
    const fill = fillOf(group)!;
    expect(fill).toBeInstanceOf(THREE.InstancedMesh);
    expect(fill.count).toBe(1);
    expect(edgesOf(group)).toBeInstanceOf(THREE.LineSegments);
    expect(markersOf(group)).toBeInstanceOf(THREE.Points);
    expect(drawCalls).toBe(countDrawCalls(group));
    expect(drawCalls).toBeLessThanOrEqual(3);
  });

  it('is never pickable and carries no amber', () => {
    const { group } = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0 });
    const [wx, wz] = gridToWorld(6, 9, CENTRE);
    const ray = new THREE.Raycaster(new THREE.Vector3(wx, 5, wz), new THREE.Vector3(0, -1, 0));
    group.updateMatrixWorld(true);
    expect(ray.intersectObject(group, true)).toEqual([]);
    const amber = new THREE.Color(COLORS.amber).getHexString();
    const edge = edgesOf(group)!.geometry.getAttribute('color');
    const first = new THREE.Color(edge.getX(0), edge.getY(0), edge.getZ(0));
    expect(first.getHexString()).not.toBe(amber);
    expect(first.getHexString()).toBe(new THREE.Color(SHAFT_STUB_COLOUR).getHexString());
    expect(SHAFT_STUB_COLOUR).toBe('#7ab8b8');
  });
});

describe('many stubs (Test 3)', () => {
  it('keeps fifty mixed stubs within 3 draw calls', () => {
    const { group, drawCalls } = buildShaftStubContent({ stubs: many(50), centre: CENTRE, floorY: 0 });
    expect(drawCalls).toBeLessThanOrEqual(3);
    expect(countDrawCalls(group)).toBeLessThanOrEqual(3);
    expect(fillOf(group)!.count).toBe(25);
    expect(markersOf(group)!.geometry.getAttribute('position').count).toBe(50);
  });

  it('adds only the objects a set needs: down-only has no fill, up-only has plain edges', () => {
    const down = buildShaftStubContent({ stubs: [stub({ direction: 'down' })], centre: CENTRE, floorY: 0 });
    expect(fillOf(down.group)).toBeUndefined();
    expect(down.drawCalls).toBe(2);
  });
});

describe('column geometry (Test 4)', () => {
  it('puts an up column on the slab top, 0.8 high and covering its size around the stop', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ size: { w: 2, h: 3 } })], centre: CENTRE, floorY: 1 });
    const fill = fillOf(group)!;
    const matrix = new THREE.Matrix4();
    fill.getMatrixAt(0, matrix);
    fill.geometry.computeBoundingBox();
    const box = fill.geometry.boundingBox!.clone().applyMatrix4(matrix);
    const [wx, wz] = gridToWorld(6, 9, CENTRE);
    expect(STUB_HEIGHT).toBe(0.8);
    expect(box.min.y).toBeCloseTo(1 + ROOM_T, 5);
    expect(box.max.y - box.min.y).toBeCloseTo(0.8, 5);
    expect(box.max.x - box.min.x).toBeCloseTo(2, 5);
    expect(box.max.z - box.min.z).toBeCloseTo(3, 5);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(wx, 5);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(wz, 5);
    expect((fill.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(0.6, 5);
    const colour = new THREE.Color();
    fill.getColorAt(0, colour);
    expect(colour.getHexString()).toBe(new THREE.Color(COLORS.hullFill).getHexString());
  });

  it('draws a plain 12-edge box for an up stub', () => {
    const { group } = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0 });
    expect(edgesOf(group)!.geometry.getAttribute('position').count).toBe(24);
  });

  it('draws a down stub as dashed edges with no fill instance', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ direction: 'down' })], centre: CENTRE, floorY: 0 });
    expect(fillOf(group)).toBeUndefined();
    const position = edgesOf(group)!.geometry.getAttribute('position');
    expect(position.count).toBeGreaterThan(24);
    expect(position.count % 2).toBe(0);
    let longest = 0;
    for (let i = 0; i < position.count; i += 2) {
      const a = new THREE.Vector3().fromBufferAttribute(position, i);
      const b = new THREE.Vector3().fromBufferAttribute(position, i + 1);
      longest = Math.max(longest, a.distanceTo(b));
    }
    expect(longest).toBeLessThan(0.25);
    const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
    expect(box.min.y).toBeCloseTo(ROOM_T, 5);
    expect(box.max.y).toBeCloseTo(ROOM_T + 0.8, 5);
  });

  it('places one marker per stub at the column top, flagged up or down', () => {
    const { group } = buildShaftStubContent({ stubs: [stub(), stub({ id: 'S1|down', direction: 'down', x: 8 })], centre: CENTRE, floorY: 0 });
    const markers = markersOf(group)!;
    const position = markers.geometry.getAttribute('position');
    const dir = markers.geometry.getAttribute('aDir');
    expect(position.count).toBe(2);
    expect([dir.getX(0), dir.getX(1)]).toEqual([1, -1]);
    expect(position.getY(0)).toBeGreaterThanOrEqual(ROOM_T + 0.8);
    expect(position.getY(0)).toBeLessThan(ROOM_T + 1);
    expect(position.getX(0)).toBeCloseTo(6 - CENTRE.cx, 5);
    const material = markers.material as THREE.ShaderMaterial;
    expect(material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(material.uniforms.uSize.value).toBe(16);
  });

  it('re-sizes the markers for a device pixel ratio and restores it', () => {
    const content = buildShaftStubContent({ stubs: [stub()], centre: CENTRE, floorY: 0, dpr: 2 });
    const material = markersOf(content.group)!.material as THREE.ShaderMaterial;
    expect(material.uniforms.uSize.value).toBe(32);
    content.setDpr(3);
    expect(material.uniforms.uSize.value).toBe(48);
    content.setDpr(Number.NaN);
    expect(material.uniforms.uSize.value).toBe(16);
  });
});

describe('deck crossfade (plan 12, D-09)', () => {
  it('fades the whole stub group with applyFade: the marker carries a uOpacity uniform and the ghost dim stays in the vertex data', () => {
    const { group } = buildShaftStubContent({ stubs: [stub({ dim: 0.22 })], centre: CENTRE, floorY: 0 });
    const marker = markersOf(group)!.material as THREE.ShaderMaterial;
    const fill = fillOf(group)!.material as THREE.MeshBasicMaterial;
    expect(marker.uniforms.uOpacity.value).toBe(1);
    expect(marker.fragmentShader).toContain('vDim * uOpacity');
    applyFade(group, 0.5);
    expect(marker.uniforms.uOpacity.value).toBeCloseTo(0.5, 9);
    expect(fill.opacity).toBeCloseTo(0.3, 9);
    applyFade(group, 1);
    expect(marker.uniforms.uOpacity.value).toBe(1);
    expect(fill.opacity).toBe(0.6);
  });
});

describe('ghost dim (Test 5)', () => {
  it('draws a dimmed stub at 0.22 and a normal stub at 1', () => {
    const stubs = [stub({ dim: 0.22 }), stub({ id: 'S2|up', shaft: 'S2', x: 9, dim: 1 })];
    const { group } = buildShaftStubContent({ stubs, centre: CENTRE, floorY: 0 });
    const base = new THREE.Color(COLORS.hullFill);
    const c = new THREE.Color();
    const fill = fillOf(group)!;
    fill.getColorAt(0, c);
    expect(c.r).toBeCloseTo(base.r * 0.22, 5);
    fill.getColorAt(1, c);
    expect(c.r).toBeCloseTo(base.r, 5);
    const edgeColour = edgesOf(group)!.geometry.getAttribute('color');
    const bright = new THREE.Color(SHAFT_STUB_COLOUR);
    expect(edgeColour.getX(0)).toBeCloseTo(bright.r * 0.22, 5);
    expect(edgeColour.getX(edgeColour.count - 1)).toBeCloseTo(bright.r, 5);
    const dim = markersOf(group)!.geometry.getAttribute('aDim');
    expect([dim.getX(0), dim.getX(1)]).toEqual([0.22, 1].map(Math.fround));
  });
});

describe('dispose (Test 6)', () => {
  it('frees every geometry and material it created and is safe to call twice', () => {
    const content = buildShaftStubContent({ stubs: many(6), centre: CENTRE, floorY: 0 });
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    content.group.traverse((o) => {
      const drawable = o as THREE.Mesh;
      if (drawable.geometry) geometries.push(drawable.geometry);
      if (drawable.material) materials.push(drawable.material as THREE.Material);
    });
    expect(geometries.length).toBe(3);
    expect(materials.length).toBe(3);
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
    expect(drawCalls).toBeLessThanOrEqual(3);
  });
});
