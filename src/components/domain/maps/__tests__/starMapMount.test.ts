import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  applyWhenMounted,
  shouldMountGalaxyMap,
  shouldMountOrbitMap,
  shouldMountSystemMap,
} from '../starMapMount';
import type { MapViewMode, TransitionState } from '@/stores/sceneStore';

// Phase 41 plan 03 (D-01, D-02): only the active star-map mode keeps a canvas. A map whose transition is not idle
// stays mounted so its fade can finish, then it unmounts. Failures print on one line (comma-joined) on purpose.

const MODES: MapViewMode[] = ['galaxy', 'system', 'orbit'];
const STATES: TransitionState[] = ['idle', 'transitioning-in', 'transitioning-out'];

describe('shouldMountGalaxyMap', () => {
  it('mounts in galaxy mode at any transition state', () => {
    expect(STATES.map((s) => shouldMountGalaxyMap('galaxy', s)).join(',')).toBe('true,true,true');
  });
  it('mounts in system or orbit mode only while its transition is not idle', () => {
    for (const mode of ['system', 'orbit'] as const) {
      expect(STATES.map((s) => shouldMountGalaxyMap(mode, s)).join(',')).toBe('false,true,true');
    }
  });
});

describe('shouldMountSystemMap', () => {
  it('mounts in system mode at any transition state', () => {
    expect(STATES.map((s) => shouldMountSystemMap('system', s)).join(',')).toBe('true,true,true');
  });
  it('mounts in galaxy or orbit mode only while its transition is not idle', () => {
    for (const mode of ['galaxy', 'orbit'] as const) {
      expect(STATES.map((s) => shouldMountSystemMap(mode, s)).join(',')).toBe('false,true,true');
    }
  });
});

describe('shouldMountOrbitMap', () => {
  it('mounts in orbit mode at any transition state', () => {
    expect(STATES.map((s) => shouldMountOrbitMap('orbit', s)).join(',')).toBe('true,true,true');
  });
  it('mounts in galaxy or system mode only while its transition is not idle', () => {
    for (const mode of ['galaxy', 'system'] as const) {
      expect(STATES.map((s) => shouldMountOrbitMap(mode, s)).join(',')).toBe('false,true,true');
    }
  });
});

describe('at most two star maps mount at once in the real flows', () => {
  // Each flow step is (mode, galaxy, system, orbit transition). Forward flows keep the outgoing map non-idle for
  // the fade, back flows the same; no flow has three maps non-idle at once.
  const FLOW_STEPS: [MapViewMode, TransitionState, TransitionState, TransitionState][] = [
    ['galaxy', 'idle', 'idle', 'idle'],
    ['galaxy', 'transitioning-out', 'idle', 'idle'],
    ['system', 'transitioning-out', 'transitioning-in', 'idle'],
    ['system', 'idle', 'idle', 'idle'],
    ['system', 'idle', 'transitioning-out', 'idle'],
    ['orbit', 'idle', 'transitioning-out', 'transitioning-in'],
    ['orbit', 'idle', 'idle', 'idle'],
    ['orbit', 'idle', 'idle', 'transitioning-out'],
    ['system', 'idle', 'transitioning-in', 'transitioning-out'],
    ['system', 'transitioning-in', 'transitioning-out', 'idle'],
    ['galaxy', 'transitioning-in', 'transitioning-out', 'idle'],
  ];
  it.each(FLOW_STEPS.map((s, i) => [i, ...s] as const))('step %i: %s %s %s %s', (_i, mode, g, s, o) => {
    const count = [shouldMountGalaxyMap(mode, g), shouldMountSystemMap(mode, s), shouldMountOrbitMap(mode, o)].filter(Boolean).length;
    expect(count <= 2).toBe(true);
  });

  it('exactly one map mounts for every mode when every transition is idle', () => {
    for (const mode of MODES) {
      const mounted = [
        shouldMountGalaxyMap(mode, 'idle'),
        shouldMountSystemMap(mode, 'idle'),
        shouldMountOrbitMap(mode, 'idle'),
      ].filter(Boolean).length;
      expect(`${mode}:${mounted}`).toBe(`${mode}:1`);
    }
  });
});

describe('applyWhenMounted', () => {
  // A hand-driven frame scheduler and clock.
  function harness() {
    let time = 0;
    let nextId = 1;
    const queue = new Map<number, () => void>();
    return {
      options: {
        now: () => time,
        requestFrame: (cb: () => void) => {
          const id = nextId++;
          queue.set(id, cb);
          return id;
        },
        cancelFrame: (id: number) => {
          queue.delete(id);
        },
      },
      /** Advances the clock by `ms` and runs the frames queued so far (not ones they queue). */
      frame(ms = 16) {
        time += ms;
        const run = [...queue.values()];
        queue.clear();
        run.forEach((cb) => cb());
      },
      pending: () => queue.size,
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not call the function synchronously, only on the next frame', () => {
    const h = harness();
    const fn = vi.fn(() => true);
    applyWhenMounted(fn, h.options);
    expect(fn).toHaveBeenCalledTimes(0);
    h.frame();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('stops as soon as the function returns true', () => {
    const h = harness();
    const fn = vi.fn(() => true);
    applyWhenMounted(fn, h.options);
    h.frame();
    expect(h.pending()).toBe(0);
    h.frame();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('keeps calling once per frame while the function returns false, then stops on true', () => {
    const h = harness();
    const results = [false, false, false, true];
    const fn = vi.fn(() => results.shift() ?? true);
    applyWhenMounted(fn, h.options);
    for (let i = 0; i < 10; i++) h.frame();
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('gives up after the timeout (default 1500 ms) without throwing', () => {
    const h = harness();
    const fn = vi.fn(() => false);
    applyWhenMounted(fn, h.options);
    for (let i = 0; i < 200; i++) h.frame(16);
    // 1500 ms at 16 ms per frame is about 94 frames; it must stop well before 200.
    expect(fn.mock.calls.length > 50 && fn.mock.calls.length < 120).toBe(true);
    expect(h.pending()).toBe(0);
  });

  it('honours a custom timeout', () => {
    const h = harness();
    const fn = vi.fn(() => false);
    applyWhenMounted(fn, { ...h.options, timeoutMs: 100 });
    for (let i = 0; i < 50; i++) h.frame(50);
    expect(fn.mock.calls.length >= 1 && fn.mock.calls.length <= 3).toBe(true);
    expect(h.pending()).toBe(0);
  });

  it('stops further calls once the returned cancel function runs', () => {
    const h = harness();
    const fn = vi.fn(() => false);
    const cancel = applyWhenMounted(fn, h.options);
    h.frame();
    h.frame();
    cancel();
    h.frame();
    h.frame();
    expect(fn).toHaveBeenCalledTimes(2);
    expect(h.pending()).toBe(0);
  });

  it('cancelling before the first frame means the function is never called', () => {
    const h = harness();
    const fn = vi.fn(() => true);
    const cancel = applyWhenMounted(fn, h.options);
    cancel();
    h.frame();
    expect(fn).toHaveBeenCalledTimes(0);
  });

  it('catches a throwing function, logs once and stops the loop', () => {
    const h = harness();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fn = vi.fn(() => {
      throw new Error('scene gone');
    });
    expect(() => {
      applyWhenMounted(fn, h.options);
      for (let i = 0; i < 5; i++) h.frame();
    }).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(h.pending()).toBe(0);
  });
});
