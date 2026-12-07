/**
 * revealState — the 3D reveal/hide motion as pure functions (Phase 39, D-05, D-06).
 *
 * Every timestamp is a parameter, so these tests are deterministic and need no fake timers.
 */
import { describe, it, expect } from 'vitest';
import type { RoomAnimEntry } from '@/components/domain/encounter/animation/useRoomRevealAnimations';
import { DEFAULT_ANIMATION_DURATION_MS } from '@/components/domain/encounter/animation/scheduleReveal';
import {
  REVEAL_DURATION_MS,
  easeOutCubic,
  partitionRooms,
  presentRoomIds,
  retainHidingRooms,
  revealProgress,
} from '../revealState';

const revealing = (delayMs: number): RoomAnimEntry => ({ anim: 'revealing', delayMs });
const hiding = (delayMs: number): RoomAnimEntry => ({ anim: 'hiding', delayMs });

describe('REVEAL_DURATION_MS', () => {
  it('is the 2D cascade duration, one source of truth', () => {
    expect(REVEAL_DURATION_MS).toBe(DEFAULT_ANIMATION_DURATION_MS);
    expect(REVEAL_DURATION_MS).toBe(400);
  });
});

describe('revealProgress', () => {
  it('rises 0 to 1 for a revealing entry after its delay', () => {
    const entry = revealing(150);
    expect(revealProgress(entry, 1000, 1000)).toBe(0);
    expect(revealProgress(entry, 1000, 1149)).toBe(0);
    expect(revealProgress(entry, 1000, 1150)).toBe(0);
    // Halfway through the 400 ms duration is eased, not linear.
    expect(revealProgress(entry, 1000, 1350)).toBeCloseTo(easeOutCubic(0.5), 12);
    expect(revealProgress(entry, 1000, 1350)).toBeGreaterThan(0.5);
    expect(revealProgress(entry, 1000, 1550)).toBe(1);
    expect(revealProgress(entry, 1000, 99999)).toBe(1);
  });

  it('mirrors for a hiding entry: 1 falling to 0', () => {
    const entry = hiding(150);
    expect(revealProgress(entry, 1000, 1000)).toBe(1);
    expect(revealProgress(entry, 1000, 1150)).toBe(1);
    expect(revealProgress(entry, 1000, 1350)).toBeCloseTo(1 - easeOutCubic(0.5), 12);
    expect(revealProgress(entry, 1000, 1550)).toBe(0);
    expect(revealProgress(entry, 1000, 99999)).toBe(0);
  });

  it('stays within 0 to 1 and finite, including for a now before startedAt', () => {
    for (const entry of [revealing(0), revealing(300), hiding(0), hiding(300)]) {
      for (const now of [-5000, 0, 500, 1000, 1200, 1700, 1e9]) {
        const p = revealProgress(entry, 1000, now);
        expect(Number.isFinite(p)).toBe(true);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is exactly the settled end state under reduced motion (1 revealing, 0 hiding)', () => {
    expect(revealProgress(revealing(150), 1000, 1000, true)).toBe(1);
    expect(revealProgress(hiding(150), 1000, 1000, true)).toBe(0);
  });
});

describe('easeOutCubic', () => {
  it('is 0 at 0 and 1 at 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('is monotonic non-decreasing over 11 samples', () => {
    let last = -1;
    for (let i = 0; i <= 10; i += 1) {
      const v = easeOutCubic(i / 10);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });
});

describe('presentRoomIds', () => {
  it('returns the revealed ids plus a hiding room still above 0 progress', () => {
    const entries = new Map<string, RoomAnimEntry>([['b', hiding(0)]]);
    const startedAt = new Map([['b', 1000]]);
    const present = presentRoomIds(['a', 'c'], entries, startedAt, 1200);
    expect([...present].sort()).toEqual(['a', 'b', 'c']);
  });

  it('omits a hiding room once its animation completed', () => {
    const entries = new Map<string, RoomAnimEntry>([['b', hiding(0)]]);
    const startedAt = new Map([['b', 1000]]);
    expect(presentRoomIds(['a'], entries, startedAt, 1400).has('b')).toBe(false);
    expect(presentRoomIds(['a'], entries, startedAt, 5000).has('b')).toBe(false);
  });

  it('counts a hiding room present before its delay elapses (progress is still 1)', () => {
    const entries = new Map<string, RoomAnimEntry>([['b', hiding(200)]]);
    const startedAt = new Map([['b', 1000]]);
    expect(presentRoomIds([], entries, startedAt, 1000).has('b')).toBe(true);
  });

  it('keeps a revealing room present from the first frame (it is in the revealed set)', () => {
    const entries = new Map<string, RoomAnimEntry>([['a', revealing(0)]]);
    const startedAt = new Map([['a', 1000]]);
    const present = presentRoomIds(['a'], entries, startedAt, 1000);
    expect(present.has('a')).toBe(true);
    expect(revealProgress(entries.get('a')!, 1000, 1000)).toBe(0);
  });

  it('never keeps a hiding room that has no start time (no unbounded retention)', () => {
    const entries = new Map<string, RoomAnimEntry>([['b', hiding(0)]]);
    expect(presentRoomIds([], entries, new Map(), 1000).has('b')).toBe(false);
  });

  it('drops hiding rooms under reduced motion', () => {
    const entries = new Map<string, RoomAnimEntry>([['b', hiding(0)]]);
    const startedAt = new Map([['b', 1000]]);
    expect(presentRoomIds([], entries, startedAt, 1100, true).has('b')).toBe(false);
  });
});

describe('retainHidingRooms', () => {
  const node = (id: string, tag = 'x') => ({ id, tag });

  it('adds the previous node of a hiding room that is absent from the current list', () => {
    const current = [node('a'), node('c')];
    const previous = [node('a'), node('b'), node('c')];
    const out = retainHidingRooms(current, previous, new Set(['b']));
    expect(out.map((n) => n.id)).toEqual(['a', 'c', 'b']);
  });

  it('never duplicates a node already present in the current list', () => {
    const current = [node('a', 'now'), node('b', 'now')];
    const previous = [node('a', 'old'), node('b', 'old')];
    const out = retainHidingRooms(current, previous, new Set(['a', 'b']));
    expect(out).toHaveLength(2);
    expect(out.every((n) => n.tag === 'now')).toBe(true);
  });

  it('ignores hiding ids with no previous node (T-39-12: nothing is invented)', () => {
    const out = retainHidingRooms([node('a')], [node('a')], new Set(['ghost']));
    expect(out.map((n) => n.id)).toEqual(['a']);
  });

  it('retains nothing when the hiding set is empty (a finished fade releases the room)', () => {
    const out = retainHidingRooms([node('a')], [node('a'), node('b')], new Set());
    expect(out.map((n) => n.id)).toEqual(['a']);
  });

  it('does not mutate its inputs', () => {
    const current = [node('a')];
    const previous = [node('a'), node('b')];
    retainHidingRooms(current, previous, new Set(['b']));
    expect(current).toHaveLength(1);
    expect(previous).toHaveLength(2);
  });
});

describe('partitionRooms', () => {
  it('puts a room with no entry, or a finished entry, in settled', () => {
    const entries = new Map<string, RoomAnimEntry>([
      ['done', revealing(0)],
      ['live', revealing(0)],
    ]);
    const startedAt = new Map([
      ['done', 0],
      ['live', 1000],
    ]);
    const { settled, animating } = partitionRooms(['plain', 'done', 'live'], entries, startedAt, 1100);
    expect(settled.sort()).toEqual(['done', 'plain']);
    expect(animating).toHaveLength(1);
    expect(animating[0].id).toBe('live');
    expect(animating[0].anim).toBe('revealing');
    expect(animating[0].progress).toBeGreaterThan(0);
    expect(animating[0].progress).toBeLessThan(1);
  });

  it('lists every room in exactly one list', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const entries = new Map<string, RoomAnimEntry>([
      ['a', revealing(0)],
      ['b', hiding(75)],
      ['c', revealing(150)],
    ]);
    const startedAt = new Map([
      ['a', 1000],
      ['b', 1000],
      ['c', 0],
    ]);
    const { settled, animating } = partitionRooms(ids, entries, startedAt, 1100);
    const all = [...settled, ...animating.map((r) => r.id)].sort();
    expect(all).toEqual([...ids].sort());
  });

  it('reports a pending reveal at progress exactly 0 and a pending hide at exactly 1', () => {
    const entries = new Map<string, RoomAnimEntry>([
      ['r', revealing(200)],
      ['h', hiding(200)],
    ]);
    const startedAt = new Map([
      ['r', 1000],
      ['h', 1000],
    ]);
    const { animating } = partitionRooms(['r', 'h'], entries, startedAt, 1000);
    expect(animating.find((a) => a.id === 'r')?.progress).toBe(0);
    expect(animating.find((a) => a.id === 'h')?.progress).toBe(1);
  });

  it('gives all settled for an empty entries map (the GM case)', () => {
    const { settled, animating } = partitionRooms(['a', 'b'], new Map(), new Map(), 1000);
    expect(settled).toEqual(['a', 'b']);
    expect(animating).toEqual([]);
  });

  it('treats an entry with no start time as settled', () => {
    const entries = new Map<string, RoomAnimEntry>([['a', revealing(0)]]);
    const { settled, animating } = partitionRooms(['a'], entries, new Map(), 1000);
    expect(settled).toEqual(['a']);
    expect(animating).toEqual([]);
  });

  it('leaves no animating rooms under reduced motion', () => {
    const entries = new Map<string, RoomAnimEntry>([
      ['a', revealing(0)],
      ['b', hiding(0)],
    ]);
    const startedAt = new Map([
      ['a', 1000],
      ['b', 1000],
    ]);
    const { settled, animating } = partitionRooms(['a', 'b'], entries, startedAt, 1100, true);
    expect(animating).toEqual([]);
    expect(settled.sort()).toEqual(['a', 'b']);
  });
});
