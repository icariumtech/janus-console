/**
 * degradeLadder — the one-way quality ladder for the phone budget (Phase 39, D-13). Pure and headless.
 */
import { describe, it, expect } from 'vitest';
import {
  DEGRADE_WINDOW_MS,
  IDLE_GAP_MS,
  SLOW_FRAME_MS,
  bloomForStage,
  createLadder,
  dprForStage,
  stepLadder,
  type LadderState,
} from '../degradeLadder';

/** Feed `totalMs` of frames of `frameMs` each. */
function feed(state: LadderState, frameMs: number, totalMs: number): LadderState {
  let s = state;
  for (let elapsed = 0; elapsed < totalMs; elapsed += frameMs) s = stepLadder(s, frameMs);
  return s;
}

describe('constants', () => {
  it('uses a 33 ms slow frame, a 3 s window and a 250 ms idle gap', () => {
    expect(SLOW_FRAME_MS).toBe(33);
    expect(DEGRADE_WINDOW_MS).toBe(3000);
    expect(IDLE_GAP_MS).toBe(250);
  });
});

describe('stage mapping', () => {
  it('starts at full', () => {
    expect(createLadder().stage).toBe('full');
  });

  it('drops DPR to 1 from the first degrade onward', () => {
    expect(dprForStage('full', 1.5)).toBe(1.5);
    expect(dprForStage('dpr1', 1.5)).toBe(1);
    expect(dprForStage('bloomOff', 1.5)).toBe(1);
  });

  it('never raises DPR above the base, even a base below 1', () => {
    expect(dprForStage('dpr1', 0.75)).toBe(0.75);
  });

  it('keeps bloom until the second stage', () => {
    expect(bloomForStage('full')).toBe(true);
    expect(bloomForStage('dpr1')).toBe(true);
    expect(bloomForStage('bloomOff')).toBe(false);
  });
});

describe('stepLadder', () => {
  it('steps full to dpr1 to bloomOff on sustained slow windows, then holds the floor', () => {
    let s = createLadder();
    s = feed(s, 40, 3000);
    expect(s.stage).toBe('dpr1');
    s = feed(s, 40, 3000);
    expect(s.stage).toBe('bloomOff');
    s = feed(s, 40, 3000);
    expect(s.stage).toBe('bloomOff');
  });

  it('moves at most one stage per window', () => {
    // 9 s of very slow frames is three windows: full to dpr1 to bloomOff, then the floor.
    const s = feed(createLadder(), 100, 9000);
    expect(s.stage).toBe('bloomOff');
    const one = feed(createLadder(), 100, 3000);
    expect(one.stage).toBe('dpr1');
  });

  it('never moves on fast frames', () => {
    const s = feed(createLadder(), 16, 30_000);
    expect(s.stage).toBe('full');
  });

  it('never goes back up after a slow window followed by fast frames', () => {
    let s = feed(createLadder(), 40, 3000);
    expect(s.stage).toBe('dpr1');
    s = feed(s, 16, 30_000);
    expect(s.stage).toBe('dpr1');
    // Fast frames may leave a part-filled window, so allow two windows of slow frames to land one full one.
    s = feed(s, 40, 6000);
    expect(s.stage).toBe('bloomOff');
    s = feed(s, 8, 30_000);
    expect(s.stage).toBe('bloomOff');
  });

  it('ignores idle gaps between demanded frames: a user who pauses never degrades', () => {
    let s = createLadder();
    for (let i = 0; i < 100; i += 1) s = stepLadder(s, 10_000);
    expect(s.stage).toBe('full');
    expect(s.windowMs).toBe(0);
    expect(s.frames).toBe(0);
    // A gap just above the threshold is ignored; one at the threshold still counts.
    expect(stepLadder(createLadder(), IDLE_GAP_MS + 1).windowMs).toBe(0);
    expect(stepLadder(createLadder(), IDLE_GAP_MS).windowMs).toBe(IDLE_GAP_MS);
  });

  it('does not let an idle gap inside a window count toward it or against it', () => {
    let s = feed(createLadder(), 16, 1500);
    const before = { windowMs: s.windowMs, frames: s.frames };
    s = stepLadder(s, 300);
    expect(s.windowMs).toBe(before.windowMs);
    expect(s.frames).toBe(before.frames);
    s = feed(s, 16, 1500);
    expect(s.stage).toBe('full');
  });

  it('averages over the window: one 200 ms spike among 16 ms frames does not degrade', () => {
    let s = feed(createLadder(), 16, 1500);
    s = stepLadder(s, 200);
    s = feed(s, 16, 1500);
    expect(s.stage).toBe('full');
  });

  it('degrades when the mean is over the line even without a single huge frame', () => {
    // Alternating 30 ms and 40 ms frames average 35 ms, above 33.
    let s = createLadder();
    for (let i = 0; i < 100; i += 1) s = stepLadder(s, i % 2 === 0 ? 30 : 40);
    expect(s.stage).toBe('dpr1');
  });

  it('resets the window after each evaluation, fast or slow', () => {
    const s = feed(createLadder(), 16, 3000);
    expect(s.windowMs).toBe(0);
    expect(s.frames).toBe(0);
    const slow = feed(createLadder(), 40, 3000);
    expect(slow.windowMs).toBe(0);
    expect(slow.frames).toBe(0);
  });

  it('is pure: it returns a new state and never mutates the previous one', () => {
    const s0 = createLadder();
    const snapshot = { ...s0 };
    const s1 = stepLadder(s0, 16);
    expect(s1).not.toBe(s0);
    expect(s0).toEqual(snapshot);
    expect(Object.isFrozen(s0)).toBe(false);
    const frozen = Object.freeze({ ...createLadder() });
    expect(() => stepLadder(frozen, 16)).not.toThrow();
  });

  it.each([Number.NaN, -1, -100, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'ignores an invalid frame delta (%s)',
    (bad) => {
      const s0 = feed(createLadder(), 16, 500);
      const s1 = stepLadder(s0, bad);
      expect(s1).toEqual(s0);
    },
  );

  it('ignores a zero delta (the first demanded frame reports none), so it cannot dilute the mean', () => {
    const s = stepLadder(createLadder(), 0);
    expect(s.windowMs).toBe(0);
    expect(s.frames).toBe(0);
    expect(s.stage).toBe('full');
  });
});
