import { describe, it, expect } from 'vitest';
import { applyTokenMove, revertTokenMove } from '../tokenMoveState';
import type { TokenState } from '@/types/encounterMap';

const tokens = (): TokenState => ({
  a: { type: 'player', x: 1, y: 2, name: 'A', status: [], image_url: '', room_id: 'r1' },
  b: { type: 'npc', x: 5, y: 6, name: 'B', status: ['dead'], image_url: '', room_id: 'r2' },
});

describe('applyTokenMove', () => {
  it('moves one token to the new cell and room and leaves the others untouched', () => {
    const before = tokens();
    const after = applyTokenMove(before, 'a', 7, 8, 'r9');
    expect(after).not.toBe(before);
    expect(after.a).toEqual({ ...before.a, x: 7, y: 8, room_id: 'r9' });
    expect(after.b).toBe(before.b);
    // The input map is never mutated.
    expect(before.a.x).toBe(1);
  });

  it('returns the same map for an unknown id', () => {
    const before = tokens();
    expect(applyTokenMove(before, 'nope', 1, 1, 'r1')).toBe(before);
  });
});

describe('revertTokenMove', () => {
  it('puts the previous cell and room back', () => {
    const before = tokens();
    const moved = applyTokenMove(before, 'a', 7, 8, 'r9');
    const back = revertTokenMove(moved, 'a', { x: 1, y: 2, room_id: 'r1' });
    expect(back.a).toEqual(before.a);
    expect(back.b).toBe(before.b);
  });

  it('returns the same map for an undefined previous or an unknown id', () => {
    const before = tokens();
    expect(revertTokenMove(before, 'a', undefined)).toBe(before);
    expect(revertTokenMove(before, 'nope', { x: 0, y: 0, room_id: 'r1' })).toBe(before);
  });
});
