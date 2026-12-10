/**
 * tokenFade (Phase 40 plan 06 task 2, D-08, D-13): a per-token alpha tween that takes time as a parameter.
 * A first-seen token snaps to its target (no fade on first paint), a changed target eases over 400 ms on the
 * shared cubic curve, and reduced motion cuts.
 */
import { describe, expect, it } from 'vitest';
import { createTokenFade } from '../tokenFade';

const T0 = 10_000;
const targets = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe('createTokenFade: first sight (D-13)', () => {
  it('gives an unseen id its target at once and does not animate', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1, b: 0 }), T0, false);
    const { alphas, animating } = fade.sample(T0);
    expect(alphas.get('a')).toBe(1);
    expect(alphas.get('b')).toBe(0);
    expect(animating).toBe(false);
  });

  it('gives a token that appears later its target at once while others keep fading', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1 }), T0, false);
    fade.retarget(targets({ a: 0, c: 1 }), T0, false);
    const { alphas, animating } = fade.sample(T0 + 100);
    expect(alphas.get('c')).toBe(1);
    expect(alphas.get('a')!).toBeLessThan(1);
    expect(animating).toBe(true);
  });
});

describe('createTokenFade: the 400 ms cubic fade (D-08)', () => {
  it('fades out 1 to 0 as 1, 0.5, 0 at 0, 200 and 400 ms', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1 }), T0, false);
    fade.retarget(targets({ a: 0 }), T0, false);
    expect(fade.sample(T0).alphas.get('a')).toBeCloseTo(1, 6);
    expect(fade.sample(T0).animating).toBe(true);
    expect(fade.sample(T0 + 200).alphas.get('a')).toBeCloseTo(0.5, 6);
    expect(fade.sample(T0 + 200).animating).toBe(true);
    const end = fade.sample(T0 + 400);
    expect(end.alphas.get('a')).toBeCloseTo(0, 6);
    expect(end.animating).toBe(false);
  });

  it('fades in 0 to 1 the same way', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 0 }), T0, false);
    fade.retarget(targets({ a: 1 }), T0, false);
    expect(fade.sample(T0 + 200).alphas.get('a')).toBeCloseTo(0.5, 6);
    expect(fade.sample(T0 + 500).alphas.get('a')).toBe(1);
  });

  it('retargeting with unchanged targets does not restart a running fade', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1 }), T0, false);
    fade.retarget(targets({ a: 0 }), T0, false);
    fade.retarget(targets({ a: 0 }), T0 + 200, false);
    expect(fade.sample(T0 + 400).alphas.get('a')).toBeCloseTo(0, 6);
  });

  it('starts a mid-fade retarget from the current alpha, not from the old target', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1 }), T0, false);
    fade.retarget(targets({ a: 0 }), T0, false);
    fade.retarget(targets({ a: 1 }), T0 + 200, false); // current alpha is 0.5
    expect(fade.sample(T0 + 200).alphas.get('a')).toBeCloseTo(0.5, 6);
    expect(fade.sample(T0 + 400).alphas.get('a')).toBeCloseTo(0.75, 6);
    expect(fade.sample(T0 + 600).alphas.get('a')).toBe(1);
  });

  it('fades between two partial values (the GM dim)', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1 }), T0, false);
    fade.retarget(targets({ a: 0.22 }), T0, false);
    expect(fade.sample(T0 + 400).alphas.get('a')).toBeCloseTo(0.22, 6);
  });
});

describe('createTokenFade: reduced motion and dropped ids', () => {
  it('snaps to the target under reduced motion', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1 }), T0, true);
    fade.retarget(targets({ a: 0 }), T0, true);
    const { alphas, animating } = fade.sample(T0);
    expect(alphas.get('a')).toBe(0);
    expect(animating).toBe(false);
  });

  it('drops an id that is no longer a target', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: 1, b: 1 }), T0, false);
    fade.retarget(targets({ a: 1 }), T0 + 10, false);
    expect([...fade.sample(T0 + 10).alphas.keys()]).toEqual(['a']);
  });

  it('treats a non-finite target as visible and clamps to 0..1', () => {
    const fade = createTokenFade();
    fade.retarget(targets({ a: Number.NaN, b: 4, c: -2 }), T0, false);
    const { alphas } = fade.sample(T0);
    expect(alphas.get('a')).toBe(1);
    expect(alphas.get('b')).toBe(1);
    expect(alphas.get('c')).toBe(0);
  });
});
