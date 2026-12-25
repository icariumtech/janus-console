/**
 * fadeMaterials — fade every material under an object, multiplying its own base opacity (Phase 40, D-09,
 * RESEARCH Pitfall 3). Real three.js objects, no WebGL.
 */
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { applyFade } from '../fadeMaterials';

const geo = () => new THREE.BufferGeometry();

function shader(uOpacity: number, withUniform = true): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: withUniform ? { uOpacity: { value: uOpacity }, uColor: { value: new THREE.Color('#7ab8b8') } } : { uColor: { value: new THREE.Color('#7ab8b8') } },
    transparent: true,
  });
}

describe('applyFade', () => {
  it('leaves the hull shell alone: a deck switch never fades it', () => {
    const wall = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 });
    const hull = new THREE.Mesh(geo(), wall);
    hull.userData = { janus_type: 'hull' };
    const room = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 });
    const root = new THREE.Group();
    root.add(hull, new THREE.Mesh(geo(), room));

    applyFade(root, 0);
    expect(wall.opacity).toBe(0.4);
    expect(room.opacity).toBe(0);
  });

  it('multiplies a MeshBasicMaterial base opacity (the 0.22 ghost dim survives) and restores it exactly at 1', () => {
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo(), material));

    applyFade(root, 0.5);
    expect(material.opacity).toBeCloseTo(0.11, 9);
    applyFade(root, 0.25);
    expect(material.opacity).toBeCloseTo(0.055, 9); // multiplies the base, not the previous faded value
    applyFade(root, 1);
    expect(material.opacity).toBe(0.22);
  });

  it('multiplies a ShaderMaterial uOpacity uniform and returns to the base at 1', () => {
    const material = shader(0.4);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo(), material));

    applyFade(root, 0.5);
    expect(material.uniforms.uOpacity.value).toBeCloseTo(0.2, 9);
    applyFade(root, 1);
    expect(material.uniforms.uOpacity.value).toBe(0.4);
  });

  it('fades Line and Points materials through opacity, setting transparent below 1 and restoring the original flag at 1', () => {
    const line = new THREE.LineBasicMaterial({ opacity: 1, transparent: false });
    const points = new THREE.PointsMaterial({ opacity: 0.8, transparent: false });
    const root = new THREE.Group();
    root.add(new THREE.LineSegments(geo(), line));
    root.add(new THREE.Points(geo(), points));

    applyFade(root, 0.5);
    expect(line.opacity).toBeCloseTo(0.5, 9);
    expect(points.opacity).toBeCloseTo(0.4, 9);
    expect(line.transparent).toBe(true);
    expect(points.transparent).toBe(true);

    applyFade(root, 1);
    expect(line.opacity).toBe(1);
    expect(points.opacity).toBe(0.8);
    expect(line.transparent).toBe(false);
    expect(points.transparent).toBe(false);
  });

  it('fades a material shared by two meshes once, not squared', () => {
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo(), material));
    root.add(new THREE.Mesh(geo(), material));

    applyFade(root, 0.5);
    expect(material.opacity).toBeCloseTo(0.5, 9);
  });

  it('fades a material array', () => {
    const a = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1 });
    const b = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo(), [a, b]));

    applyFade(root, 0.5);
    expect(a.opacity).toBeCloseTo(0.5, 9);
    expect(b.opacity).toBeCloseTo(0.25, 9);
  });

  it('fades a mesh with a fresh material added after the first call from its own base, leaving earlier ones alone', () => {
    const first = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo(), first));
    applyFade(root, 0.5);

    const fresh = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22 });
    root.add(new THREE.Mesh(geo(), fresh));
    applyFade(root, 0.5);

    expect(fresh.opacity).toBeCloseTo(0.11, 9);
    expect(first.opacity).toBeCloseTo(0.5, 9);
  });

  it('leaves a ShaderMaterial with no uOpacity uniform unchanged without throwing', () => {
    const material = shader(0, false);
    const before = { opacity: material.opacity, transparent: material.transparent };
    const root = new THREE.Group();
    root.add(new THREE.Points(geo(), material));

    expect(() => applyFade(root, 0.5)).not.toThrow();
    expect(material.opacity).toBe(before.opacity);
    expect(material.transparent).toBe(before.transparent);
    expect(material.uniforms.uOpacity).toBeUndefined();
  });

  it('clamps the factor to 0..1 and treats a non-finite factor as 1', () => {
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo(), material));

    applyFade(root, -3);
    expect(material.opacity).toBe(0);
    applyFade(root, 7);
    expect(material.opacity).toBe(0.6);
    applyFade(root, 0.5);
    applyFade(root, Number.NaN);
    expect(material.opacity).toBe(0.6);
    applyFade(root, 0.5);
    applyFade(root, Number.POSITIVE_INFINITY);
    expect(material.opacity).toBe(0.6);
  });

  it('reaches materials on nested children', () => {
    const material = new THREE.LineBasicMaterial({ opacity: 1, transparent: true });
    const root = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(new THREE.LineSegments(geo(), material));
    root.add(inner);

    applyFade(root, 0.5);
    expect(material.opacity).toBeCloseTo(0.5, 9);
  });
});
