/**
 * gestures: tap vs drag, nearest-anchor picking and the two-finger twist tracker
 * (Phase 39 plan 06, D-04, D-09, D-12, UI-SPEC "Tap versus drag").
 * Pure maths in CSS px, no DOM and no three.js.
 */
import { describe, expect, it } from 'vitest';
import {
  PICK_RADIUS_PX,
  TAP_MAX_MOVE_PX,
  TAP_MAX_MS,
  TWIST_DEADBAND_RAD,
  createTwistTracker,
  isTap,
  pickNearest,
  updateTwist,
  type TwistTracker,
} from '../gestures';

const deg = (d: number) => (d * Math.PI) / 180;

/** Two pointers 100 px apart whose connecting vector points at `angleDeg` (screen y down). */
function pairAt(angleDeg: number, cx = 200, cy = 200, half = 50) {
  const a = deg(angleDeg);
  return [
    { x: cx - Math.cos(a) * half, y: cy - Math.sin(a) * half },
    { x: cx + Math.cos(a) * half, y: cy + Math.sin(a) * half },
  ];
}

/** Feed a sequence of pair angles through the reducer, returning the last result. */
function feed(angles: number[], start: TwistTracker = createTwistTracker()) {
  let tracker = start;
  let last = { tracker, active: false, deltaRad: 0 };
  for (const a of angles) {
    last = updateTwist(tracker, pairAt(a));
    tracker = last.tracker;
  }
  return last;
}

describe('gesture constants', () => {
  it('match the UI-SPEC numbers', () => {
    expect(TAP_MAX_MOVE_PX).toBe(10);
    expect(TAP_MAX_MS).toBe(300);
    expect(PICK_RADIUS_PX).toBe(22);
    expect(TWIST_DEADBAND_RAD).toBeCloseTo(deg(6), 10);
  });
});

describe('isTap', () => {
  it('treats a 5 px move in 200 ms as a tap', () => {
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 14, y: 13, t: 200 })).toBe(true);
  });

  it('accepts exactly 10 px and rejects 10.5 px', () => {
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 10, y: 0, t: 100 })).toBe(true);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 10.5, y: 0, t: 100 })).toBe(false);
  });

  it('accepts 299 ms and rejects 300 ms or more', () => {
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 0, y: 0, t: 299 })).toBe(true);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 0, y: 0, t: 300 })).toBe(false);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 0, y: 0, t: 900 })).toBe(false);
  });

  it('rejects a negative or NaN interval and non-finite coordinates', () => {
    expect(isTap({ x: 0, y: 0, t: 500 }, { x: 0, y: 0, t: 400 })).toBe(false);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 0, y: 0, t: NaN })).toBe(false);
    expect(isTap({ x: NaN, y: 0, t: 0 }, { x: 0, y: 0, t: 100 })).toBe(false);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: Infinity, y: 0, t: 100 })).toBe(false);
  });
});

describe('pickNearest', () => {
  const targets = [
    { id: 'far', x: 300, y: 300 },
    { id: 'near', x: 105, y: 100 },
    { id: 'mid', x: 120, y: 100 },
  ];

  it('returns the closest target within the radius', () => {
    expect(pickNearest(targets, { x: 100, y: 100 })?.id).toBe('near');
  });

  it('returns null when the nearest is 23 px away and picks at 22 px', () => {
    expect(pickNearest([{ id: 'a', x: 123, y: 100 }], { x: 100, y: 100 })).toBeNull();
    expect(pickNearest([{ id: 'a', x: 122, y: 100 }], { x: 100, y: 100 })?.id).toBe('a');
  });

  it('breaks an exact tie by array order', () => {
    const tied = [
      { id: 'first', x: 90, y: 100 },
      { id: 'second', x: 110, y: 100 },
    ];
    expect(pickNearest(tied, { x: 100, y: 100 })?.id).toBe('first');
  });

  it('ignores targets with a non-finite coordinate', () => {
    const bad = [
      { id: 'nan', x: NaN, y: 100 },
      { id: 'inf', x: 100, y: Infinity },
      { id: 'ok', x: 110, y: 100 },
    ];
    expect(pickNearest(bad, { x: 100, y: 100 })?.id).toBe('ok');
    expect(pickNearest(bad, { x: NaN, y: 100 })).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(pickNearest([], { x: 0, y: 0 })).toBeNull();
  });

  it('honours a custom radius', () => {
    const one = [{ id: 'a', x: 140, y: 100 }];
    expect(pickNearest(one, { x: 100, y: 100 })).toBeNull();
    expect(pickNearest(one, { x: 100, y: 100 }, 40)?.id).toBe('a');
    expect(pickNearest(one, { x: 100, y: 100 }, 10)).toBeNull();
  });

  it('prefers a target exactly at the pointer over a nearer-id target farther away', () => {
    const list = [
      { id: 'a', x: 110, y: 100 },
      { id: 'z', x: 100, y: 100 },
    ];
    expect(pickNearest(list, { x: 100, y: 100 })?.id).toBe('z');
  });

  it('preserves the caller target type', () => {
    const typed = [{ id: 'door-1', x: 0, y: 0, kind: 'door' as const }];
    expect(pickNearest(typed, { x: 1, y: 1 })?.kind).toBe('door');
  });
});

describe('updateTwist', () => {
  it('stays inactive with a zero delta inside the dead band (5 degrees)', () => {
    const r = feed([0, 5]);
    expect(r.active).toBe(false);
    expect(r.deltaRad).toBe(0);
  });

  it('activates beyond the dead band applying only the part past it, positive clockwise', () => {
    const r = feed([0, 5, 12]);
    expect(r.active).toBe(true);
    // 12 degrees total, 6 degrees of dead band: 6 degrees applied on the crossing frame.
    expect(r.deltaRad).toBeCloseTo(deg(6), 6);
  });

  it('applies the full per-frame delta once active', () => {
    const r = feed([0, 12, 20]);
    expect(r.active).toBe(true);
    expect(r.deltaRad).toBeCloseTo(deg(8), 6);
  });

  it('reports a negative delta for an anticlockwise twist', () => {
    const r = feed([0, -5, -12]);
    expect(r.active).toBe(true);
    expect(r.deltaRad).toBeCloseTo(-deg(6), 6);
  });

  it('wraps across the plus-minus 180 degree seam', () => {
    const r = feed([179, -179]);
    expect(r.tracker.accumulatedRad).toBeCloseTo(deg(2), 6);
    const back = feed([-179, 179]);
    expect(back.tracker.accumulatedRad).toBeCloseTo(-deg(2), 6);
    const through = feed([179, -179, -171]);
    expect(through.active).toBe(true);
    expect(through.deltaRad).toBeCloseTo(deg(4), 6);
  });

  it('never activates on a pure pinch (distance change, no rotation)', () => {
    let tracker = createTwistTracker();
    for (const half of [50, 70, 90, 30, 10]) {
      const r = updateTwist(tracker, pairAt(30, 200, 200, half));
      tracker = r.tracker;
      expect(r.active).toBe(false);
      expect(r.deltaRad).toBe(0);
    }
    expect(tracker.accumulatedRad).toBeCloseTo(0, 6);
  });

  it('never activates on a two-finger slide (translation, no rotation)', () => {
    let tracker = createTwistTracker();
    for (let i = 0; i < 6; i++) {
      const r = updateTwist(tracker, pairAt(45, 200 + i * 20, 200 - i * 10));
      tracker = r.tracker;
      expect(r.active).toBe(false);
    }
  });
});

describe('createTwistTracker', () => {
  it('returns independent trackers', () => {
    const a = createTwistTracker();
    const b = createTwistTracker();
    expect(a).not.toBe(b);
    const stepped = feed([0, 20], a);
    expect(stepped.active).toBe(true);
    expect(b.accumulatedRad).toBe(0);
    expect(b.active).toBe(false);
    expect(a.accumulatedRad).toBe(0);
  });

  it('resets and reports inactive with fewer than 2 pointers', () => {
    const active = feed([0, 20]);
    expect(active.active).toBe(true);
    const one = updateTwist(active.tracker, [{ x: 1, y: 1 }]);
    expect(one.active).toBe(false);
    expect(one.deltaRad).toBe(0);
    expect(one.tracker.accumulatedRad).toBe(0);
    const none = updateTwist(active.tracker, []);
    expect(none.active).toBe(false);
    // The next two-pointer frame starts a fresh twist from its own angle.
    const again = updateTwist(one.tracker, pairAt(90));
    expect(again.active).toBe(false);
    expect(again.deltaRad).toBe(0);
  });

  it('resets on more than two pointers and on non-finite pointers without throwing', () => {
    const active = feed([0, 20]);
    const three = updateTwist(active.tracker, [...pairAt(0), { x: 5, y: 5 }]);
    expect(three.active).toBe(false);
    expect(three.deltaRad).toBe(0);
    const nan = updateTwist(active.tracker, [{ x: NaN, y: 0 }, { x: 1, y: 1 }]);
    expect(nan.active).toBe(false);
    expect(nan.deltaRad).toBe(0);
  });

  it('does not mutate the tracker it was given', () => {
    const t0 = createTwistTracker();
    const snapshot = { ...t0 };
    updateTwist(t0, pairAt(10));
    expect(t0).toEqual(snapshot);
  });
});
