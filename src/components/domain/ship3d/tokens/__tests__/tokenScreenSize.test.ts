/**
 * tokenScreenSize: the on-screen diameter of a token disc, for the initial-letter rule (Phase 40 plan 10, D-06).
 * Real three.js cameras, math only: no WebGL.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { projectToScreen } from '../../ui/ScenePicker';
import { INITIAL_MIN_DISC_PX, shouldShowInitial } from '../tokenGlyphs';
import { discScreenDiameterPx } from '../tokenScreenSize';

const SIZE = { width: 800, height: 600 };
const RADIUS = 0.45;

/** Top-down orthographic camera showing 40 CSS px per world unit, times `zoom`. */
function topDown(zoom = 1): THREE.OrthographicCamera {
  const cam = new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100);
  cam.zoom = zoom;
  cam.position.set(0, 20, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

function perspective(position: [number, number, number]): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(50, SIZE.width / SIZE.height, 0.1, 200);
  cam.position.set(...position);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

const origin = () => new THREE.Vector3(0, 0, 0);

describe('discScreenDiameterPx: orthographic', () => {
  it('is 36 px for a 0.45 radius disc at 40 px per cell, and doubles with the zoom', () => {
    expect(discScreenDiameterPx(origin(), RADIUS, topDown(1), SIZE)).toBeCloseTo(36, 6);
    expect(discScreenDiameterPx(origin(), RADIUS, topDown(2), SIZE)).toBeCloseTo(72, 6);
  });

  it('does not depend on where the disc is on screen', () => {
    expect(discScreenDiameterPx(new THREE.Vector3(3, 0, -2), RADIUS, topDown(1), SIZE)).toBeCloseTo(36, 6);
  });
});

describe('discScreenDiameterPx: perspective', () => {
  it('shrinks as the camera moves away and grows as it comes nearer', () => {
    const near = discScreenDiameterPx(origin(), RADIUS, perspective([0, 8, 0.5]), SIZE);
    const far = discScreenDiameterPx(origin(), RADIUS, perspective([0, 24, 0.5]), SIZE);
    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    expect(near as number).toBeGreaterThan(far as number);
    expect(far as number).toBeGreaterThan(0);
  });

  it('is null for a disc behind the camera', () => {
    const cam = perspective([0, 8, 0.5]);
    expect(discScreenDiameterPx(new THREE.Vector3(0, 30, 0), RADIUS, cam, SIZE)).toBeNull();
  });

  it('is null for non-finite input', () => {
    const cam = topDown();
    expect(discScreenDiameterPx(new THREE.Vector3(Number.NaN, 0, 0), RADIUS, cam, SIZE)).toBeNull();
    expect(discScreenDiameterPx(origin(), Number.NaN, cam, SIZE)).toBeNull();
    expect(discScreenDiameterPx(origin(), RADIUS, cam, { width: Number.NaN, height: 600 })).toBeNull();
  });

  it('is null when the disc is far outside the view', () => {
    expect(discScreenDiameterPx(new THREE.Vector3(500, 0, 0), RADIUS, topDown(), SIZE)).toBeNull();
  });
});

describe('discScreenDiameterPx: the initial-letter threshold', () => {
  it('a disc under 24 px reports no initial and one at 24 px or more does', () => {
    const small = discScreenDiameterPx(origin(), 0.29, topDown(), SIZE) as number;
    const big = discScreenDiameterPx(origin(), 0.31, topDown(), SIZE) as number;
    expect(small).toBeLessThan(INITIAL_MIN_DISC_PX);
    expect(big).toBeGreaterThanOrEqual(INITIAL_MIN_DISC_PX);
    expect(shouldShowInitial(small)).toBe(false);
    expect(shouldShowInitial(big)).toBe(true);
  });
});

describe('discScreenDiameterPx: foreshortening', () => {
  it('an almost edge-on disc still reports its long axis, never zero', () => {
    const cam = perspective([0, 0.02, 10]);
    const d = discScreenDiameterPx(origin(), RADIUS, cam, SIZE) as number;
    const left = projectToScreen(new THREE.Vector3(-RADIUS, 0, 0), cam, SIZE)!;
    const right = projectToScreen(new THREE.Vector3(RADIUS, 0, 0), cam, SIZE)!;
    expect(d).toBeGreaterThan(0);
    expect(d).toBeCloseTo(Math.hypot(right.x - left.x, right.y - left.y), 3);
  });
});
