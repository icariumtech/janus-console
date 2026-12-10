/**
 * rotationTween — the 0.5 s eased shortest-path ship yaw (Phase 39, D-03). Pure: every time is a parameter.
 */
import { describe, it, expect } from 'vitest';
import {
  ROTATE_DURATION_MS,
  createYawTween,
  easeInOutCubic,
  normalizeDeg,
  retargetYawTween,
  sampleYawTween,
  shortestDeltaDeg,
} from '../rotationTween';

describe('shortestDeltaDeg', () => {
  it.each([
    [0, 90, 90],
    [90, 0, -90],
    [270, 0, 90],
    [0, 270, -90],
    [0, 180, 180],
    [180, 0, 180],
    [45, 45, 0],
  ])('from %i to %i is %i', (from, to, expected) => {
    expect(shortestDeltaDeg(from, to)).toBe(expected);
  });

  it('is always within -180 (exclusive) to 180 (inclusive), including unwrapped inputs', () => {
    for (let from = -720; from <= 720; from += 45) {
      for (let to = -720; to <= 720; to += 90) {
        const d = shortestDeltaDeg(from, to);
        expect(d).toBeGreaterThan(-180);
        expect(d).toBeLessThanOrEqual(180);
      }
    }
  });
});

describe('yaw tween', () => {
  it('turns 0 to 90 over 500 ms with a symmetric ease (exactly 45 at the midpoint)', () => {
    expect(ROTATE_DURATION_MS).toBe(500);
    const t = retargetYawTween(createYawTween(0), 1000, 90);
    expect(sampleYawTween(t, 1000)).toEqual({ deg: 0, done: false });
    expect(sampleYawTween(t, 1250).deg).toBeCloseTo(45, 9);
    const early = sampleYawTween(t, 1100).deg;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(18); // ease in: slower than linear at the start
    expect(sampleYawTween(t, 1500)).toEqual({ deg: 90, done: true });
    expect(sampleYawTween(t, 9000)).toEqual({ deg: 90, done: true });
  });

  it('is at rest straight after createYawTween', () => {
    expect(sampleYawTween(createYawTween(180), 12345)).toEqual({ deg: 180, done: true });
  });

  it('turns 270 to 0 by +90 and ends at the unwrapped 360, never spinning back', () => {
    const t = retargetYawTween(createYawTween(270), 0, 0);
    expect(t.toDeg).toBe(360);
    for (let ms = 0; ms <= 600; ms += 25) {
      expect(sampleYawTween(t, ms).deg).toBeGreaterThanOrEqual(270);
    }
    expect(sampleYawTween(t, 500)).toEqual({ deg: 360, done: true });
  });

  it('turns 0 to 270 by -90, ending at -90 (the shortest way round)', () => {
    const t = retargetYawTween(createYawTween(0), 0, 270);
    expect(t.toDeg).toBe(-90);
    for (let ms = 0; ms <= 600; ms += 25) {
      expect(sampleYawTween(t, ms).deg).toBeLessThanOrEqual(0);
    }
  });

  it('accumulates repeated presses by 90 each instead of unwinding', () => {
    let t = createYawTween(0);
    t = retargetYawTween(t, 0, 90);
    t = retargetYawTween(t, 100, 180);
    t = retargetYawTween(t, 200, 270);
    t = retargetYawTween(t, 300, 0);
    expect(t.toDeg).toBe(360);
    expect(sampleYawTween(t, 10_000).deg).toBe(360);
  });

  it('restarts mid-flight from the sampled angle with no jump', () => {
    const first = retargetYawTween(createYawTween(0), 0, 90);
    const before = sampleYawTween(first, 250).deg;
    expect(before).toBeCloseTo(45, 9);
    const second = retargetYawTween(first, 250, 270);
    expect(sampleYawTween(second, 250).deg).toBeCloseTo(before, 9);
    expect(second.fromDeg).toBeCloseTo(before, 9);
    expect(sampleYawTween(second, 250 + ROTATE_DURATION_MS).done).toBe(true);
  });

  it('keeps the running tween when the same offset is announced again (SSE echo)', () => {
    const first = retargetYawTween(createYawTween(0), 0, 90);
    const echoed = retargetYawTween(first, 200, 90);
    expect(echoed).toEqual(first);
  });

  it('snaps to the target under reduced motion', () => {
    const t = retargetYawTween(createYawTween(0), 1000, 90, true);
    expect(sampleYawTween(t, 1000)).toEqual({ deg: 90, done: true });
    const mid = retargetYawTween(retargetYawTween(createYawTween(0), 0, 90), 250, 180, true);
    expect(sampleYawTween(mid, 250)).toEqual({ deg: 180, done: true });
  });

  it('does not mutate the tween it was given', () => {
    const base = createYawTween(0);
    const copy = { ...base };
    retargetYawTween(base, 100, 90);
    expect(base).toEqual(copy);
  });
});

describe('easeInOutCubic', () => {
  it('is exported and gives 0 at 0, exactly 0.5 at 0.5 and 1 at 1 (shared with the deck crossfade)', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });
});

describe('normalizeDeg', () => {
  it.each([
    [360, 0],
    [0, 0],
    [450, 90],
    [-90, 270],
    [-360, 0],
    [270, 270],
  ])('maps unwrapped %i back to the wire offset %i', (deg, expected) => {
    expect(normalizeDeg(deg)).toBe(expected);
  });

  it('maps every settled tween target back to a wire offset', () => {
    let t = createYawTween(0);
    for (const offset of [90, 180, 270, 0, 270, 0, 90]) {
      t = retargetYawTween(t, 0, offset);
      expect(normalizeDeg(t.toDeg)).toBe(offset);
    }
  });
});
