/**
 * yawDriver — the ship turns through the shortest eased path (Phase 39 plan 09, task 2, D-03).
 * The authored deck rotation and the wire offset meet only here, as an addition (D-R2, Pitfall 1).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shipRootRotationY } from '../../scene/contract';
import { createYawDriver } from '../yawDriver';

const AUTHORED = 15;

/** The unwrapped offset in degrees that a group's rotation.y encodes, given the authored part. */
function offsetOf(group: THREE.Group, authoredDeg: number): number {
  return (-group.rotation.y * 180) / Math.PI - authoredDeg;
}

describe('yawDriver', () => {
  it('Test 1: rests on the authored rotation plus the initial offset with no tween', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 0 });
    const result = driver.apply(group, 0);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED), 12);
    expect(result.animating).toBe(false);

    const turned = new THREE.Group();
    const startedAt90 = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 90 });
    expect(startedAt90.apply(turned, 0).animating).toBe(false);
    expect(turned.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED + 90), 12);
  });

  it('Test 2: setOffset turns eased over 0.5 s, midpoint at the half way angle', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 0 });
    driver.setOffset(90, 1000, false);
    expect(driver.apply(group, 1000).animating).toBe(true);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED), 9);
    expect(driver.apply(group, 1250).animating).toBe(true);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED + 45), 9);
    expect(driver.apply(group, 1500).animating).toBe(false);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED + 90), 9);
    expect(driver.apply(group, 1600).animating).toBe(false);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED + 90), 9);
  });

  it('Test 3: 270 to 0 turns +90 through 360 and never spins back through a lower offset', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 270 });
    driver.setOffset(0, 0, false);
    let lowest = Infinity;
    for (let ms = 0; ms <= 600; ms += 25) {
      driver.apply(group, ms);
      lowest = Math.min(lowest, offsetOf(group, AUTHORED));
    }
    expect(lowest).toBeGreaterThanOrEqual(270 - 1e-9);
    expect(offsetOf(group, AUTHORED)).toBeCloseTo(360, 9);
  });

  it('Test 4: a second setOffset during a turn restarts from the sampled angle with no jump', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 0 });
    driver.setOffset(90, 1000, false);
    driver.apply(group, 1200);
    const before = group.rotation.y;
    driver.setOffset(180, 1200, false);
    driver.apply(group, 1200);
    expect(Math.abs(group.rotation.y - before)).toBeLessThan(1e-9);
    driver.apply(group, 1700);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED + 180), 9);
  });

  it('Test 5: reduced motion applies the target at once', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 0 });
    driver.setOffset(270, 1000, true);
    const result = driver.apply(group, 1000);
    expect(result.animating).toBe(false);
    // 0 to 270 is the short way round: -90.
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED - 90), 9);
  });

  it('Test 6: setAuthored changes the authored part with no tween and keeps the wire offset', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 90 });
    driver.apply(group, 0);
    driver.setAuthored(40);
    const result = driver.apply(group, 10);
    expect(result.animating).toBe(false);
    expect(group.rotation.y).toBeCloseTo(shipRootRotationY(40 + 90), 12);
  });

  it('Test 7: an offset outside 0, 90, 180, 270 is ignored', () => {
    const group = new THREE.Group();
    const driver = createYawDriver({ authoredDeg: AUTHORED, offsetDeg: 90 });
    for (const bad of [45, -90, 360, NaN, Infinity, 1e9]) {
      driver.setOffset(bad, 1000, false);
      const result = driver.apply(group, 2000);
      expect(result.animating).toBe(false);
      expect(group.rotation.y).toBeCloseTo(shipRootRotationY(AUTHORED + 90), 12);
      expect(Number.isFinite(group.rotation.y)).toBe(true);
    }
    expect(driver.current()).toBeCloseTo(90, 12);
  });

  it('an invalid initial offset starts at 0, and current() follows the turn', () => {
    const driver = createYawDriver({ authoredDeg: 0, offsetDeg: 33 });
    expect(driver.current()).toBe(0);
    driver.setOffset(90, 0, false);
    const group = new THREE.Group();
    driver.apply(group, 250);
    expect(driver.current()).toBeCloseTo(45, 9);
  });
});
