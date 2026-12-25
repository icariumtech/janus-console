import { describe, it, expect } from 'vitest';
import { TAP_MAX_MOVE_PX, TAP_MAX_MS, createTapGuard } from '../statusMapGesture';

// Phase 41 plan 06 (UI-SPEC gesture contract, T-41-21): a pointer that moves under 10 CSS px and under 300 ms is a
// tap; anything else is a gesture and the click that follows it is suppressed once.

const at = (id: number, x: number, y: number, t: number) => ({ id, x, y, t });

describe('tap guard thresholds', () => {
  it('exports the contract numbers', () => {
    expect(TAP_MAX_MOVE_PX).toBe(10);
    expect(TAP_MAX_MS).toBe(300);
  });
});

describe('createTapGuard classification', () => {
  it('classifies 9 px in 299 ms as a tap and leaves the flag clear', () => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    g.move(at(1, 109, 100, 100));
    expect(g.up(at(1, 109, 100, 299))).toBe('tap');
    expect(g.consumeClick(300)).toBe(false);
  });

  it.each([
    ['right', 110, 100],
    ['left', 90, 100],
    ['down', 100, 110],
    ['up', 100, 90],
  ])('classifies a 10 px move %s as a gesture and consumes the click exactly once', (_name, x, y) => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    g.move(at(1, x, y, 50));
    expect(g.up(at(1, x, y, 100))).toBe('gesture');
    expect(g.consumeClick(101)).toBe(true);
    expect(g.consumeClick(102)).toBe(false);
  });

  it('classifies a move that returns to the start as a gesture (the path counts, not the end point)', () => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    g.move(at(1, 120, 100, 50));
    g.move(at(1, 100, 100, 100));
    expect(g.up(at(1, 100, 100, 120))).toBe('gesture');
  });

  it('classifies a press of 300 ms or more with no movement as a gesture', () => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    expect(g.up(at(1, 100, 100, 300))).toBe('gesture');
    expect(g.consumeClick(301)).toBe(true);
  });

  it('marks the whole sequence a gesture when a second pointer goes down', () => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    g.down(at(2, 200, 100, 20));
    expect(g.up(at(1, 100, 100, 100))).toBe('gesture');
    expect(g.consumeClick(101)).toBe(true);
  });

  it('cancel clears the active pointer without setting the flag', () => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    g.move(at(1, 200, 100, 50));
    g.cancel();
    expect(g.up(at(1, 200, 100, 100))).toBeNull();
    expect(g.consumeClick(101)).toBe(false);
  });
});

describe('createTapGuard one-shot suppression (T-41-21)', () => {
  function gestureEndingAt(g: ReturnType<typeof createTapGuard>, t: number) {
    g.down(at(1, 0, 0, t - 100));
    g.move(at(1, 50, 0, t - 50));
    g.up(at(1, 50, 0, t));
  }

  it('returns false when no gesture ended before it', () => {
    expect(createTapGuard().consumeClick(10)).toBe(false);
  });

  it('is cleared by the next pointer down', () => {
    const g = createTapGuard();
    gestureEndingAt(g, 100);
    g.down(at(2, 5, 5, 150));
    expect(g.consumeClick(160)).toBe(false);
  });

  it('is cleared by age: a gesture that ended more than 500 ms ago does not swallow a click', () => {
    const g = createTapGuard();
    gestureEndingAt(g, 100);
    expect(g.consumeClick(601)).toBe(false);
    // and the stale flag is gone, not merely skipped
    expect(g.consumeClick(602)).toBe(false);
  });

  it('still swallows a click that arrives right at the age limit', () => {
    const g = createTapGuard();
    gestureEndingAt(g, 100);
    expect(g.consumeClick(600)).toBe(true);
  });

  it('lets a tap after a drag through', () => {
    const g = createTapGuard();
    gestureEndingAt(g, 100);
    expect(g.consumeClick(110)).toBe(true);
    g.down(at(3, 10, 10, 1000));
    expect(g.up(at(3, 10, 10, 1050))).toBe('tap');
    expect(g.consumeClick(1051)).toBe(false);
  });
});

describe('createTapGuard pointer identity', () => {
  it('ignores move and up for a pointer that is not the active one', () => {
    const g = createTapGuard();
    g.down(at(1, 100, 100, 0));
    g.move(at(9, 300, 300, 10));
    expect(g.up(at(9, 300, 300, 20))).toBeNull();
    // the active pointer is untouched and still a tap
    expect(g.up(at(1, 100, 100, 50))).toBe('tap');
  });

  it('ignores move and up with no active pointer', () => {
    const g = createTapGuard();
    g.move(at(1, 100, 100, 0));
    expect(g.up(at(1, 100, 100, 10))).toBeNull();
    expect(g.consumeClick(20)).toBe(false);
  });
});
