/**
 * tokenDrop: cell snap and drop verdict for the 3D token drag and placement
 * (Phase 40 plan 03, D-01, D-03, D-16, D-20, T-40-09, T-40-10).
 */
import { describe, expect, it } from 'vitest';
import type { GridRoom, RoomVisibilityState, TokenData, TokenState } from '@/types/encounterMap';
import { cellCentreWorld, cellFromGround, resolveDrop, type DropInput } from '../tokenDrop';

const CENTRE = { cx: 1, cy: 1 };

const ROOMS: GridRoom[] = [
  { id: 'a', name: 'A', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'b', name: 'B', rects: [{ x: 10, y: 0, w: 4, h: 4 }] },
];

const token = (x: number, y: number, over: Partial<TokenData> = {}): TokenData => ({
  type: 'npc',
  x,
  y,
  name: 'T',
  status: [],
  image_url: '',
  room_id: 'a',
  ...over,
});

/** Ground point at the centre of grid cell (x, y) under CENTRE. */
const centreOf = (x: number, y: number) => ({ x: x + 0.5 - CENTRE.cx, z: y + 0.5 - CENTRE.cy });

function input(over: Partial<DropInput> = {}): DropInput {
  return {
    ground: centreOf(2, 2),
    centre: CENTRE,
    rooms: ROOMS,
    tokens: {} as TokenState,
    roomVisibility: {} as RoomVisibilityState,
    viewer: 'gm',
    ...over,
  };
}

describe('cellFromGround', () => {
  it('floors the ground point plus the centre to integer cells (inverse of gridToWorld)', () => {
    expect(cellFromGround({ x: 2.4, z: 3.9 }, CENTRE)).toEqual({ x: 3, y: 4 });
  });

  it('floors a negative world coordinate downwards', () => {
    expect(cellFromGround({ x: -1.2, z: -0.1 }, { cx: 0, cy: 0 })).toEqual({ x: -2, y: -1 });
  });

  it('resolves a point on the exact edge between two cells to the higher index', () => {
    expect(cellFromGround({ x: 2, z: 1 }, CENTRE)).toEqual({ x: 3, y: 2 });
  });

  it('returns null for non-finite input and never throws', () => {
    expect(cellFromGround({ x: NaN, z: 0 }, CENTRE)).toBeNull();
    expect(cellFromGround({ x: 0, z: Infinity }, CENTRE)).toBeNull();
    expect(cellFromGround({ x: 0, z: 0 }, { cx: NaN, cy: 0 })).toBeNull();
  });
});

describe('cellCentreWorld', () => {
  it('is the cell centre (+0.5) minus the ship centre', () => {
    expect(cellCentreWorld({ x: 3, y: 4 }, CENTRE)).toEqual({ x: 3 + 0.5 - 1, z: 4 + 0.5 - 1 });
  });

  it('round-trips with cellFromGround', () => {
    const cell = { x: -3, y: 7 };
    expect(cellFromGround(cellCentreWorld(cell, CENTRE), CENTRE)).toEqual(cell);
  });
});

describe('resolveDrop', () => {
  it('commits a ground point inside a room with that room id and the snapped cell', () => {
    expect(resolveDrop(input())).toEqual({ verdict: 'commit', cell: { x: 2, y: 2 }, roomId: 'a' });
  });

  it('refuses a ground point outside every room with no-room and carries the cell', () => {
    expect(resolveDrop(input({ ground: centreOf(7, 2) }))).toEqual({
      verdict: 'refuse',
      reason: 'no-room',
      cell: { x: 7, y: 2 },
    });
  });

  it('refuses with no-ground when there is no ground point', () => {
    expect(resolveDrop(input({ ground: null }))).toEqual({ verdict: 'refuse', reason: 'no-ground' });
    expect(resolveDrop(input({ ground: { x: NaN, z: 0 } }))).toEqual({ verdict: 'refuse', reason: 'no-ground' });
  });

  it('refuses a cell held by another token, for the GM and for a player (D-20)', () => {
    const tokens: TokenState = { other: token(2, 2) };
    for (const viewer of ['gm', 'player'] as const) {
      expect(resolveDrop(input({ tokens, movingId: 'mine', viewer }))).toEqual({
        verdict: 'refuse',
        reason: 'occupied',
        cell: { x: 2, y: 2 },
      });
    }
  });

  it("does not count the moving token's own cell as occupied", () => {
    const tokens: TokenState = { mine: token(2, 2) };
    expect(resolveDrop(input({ tokens, movingId: 'mine' })).verdict).toBe('commit');
  });

  it('commits for the GM and refuses a player with hidden-room when the room is hidden (D-03, D-16)', () => {
    const roomVisibility: RoomVisibilityState = { a: false };
    expect(resolveDrop(input({ roomVisibility, viewer: 'gm' }))).toEqual({
      verdict: 'commit',
      cell: { x: 2, y: 2 },
      roomId: 'a',
    });
    expect(resolveDrop(input({ roomVisibility, viewer: 'player' }))).toEqual({
      verdict: 'refuse',
      reason: 'hidden-room',
      cell: { x: 2, y: 2 },
    });
  });

  it('lets a player drop into a revealed room and into a room with no visibility entry', () => {
    expect(resolveDrop(input({ roomVisibility: { a: true }, viewer: 'player' })).verdict).toBe('commit');
    expect(resolveDrop(input({ roomVisibility: { z: false }, viewer: 'player' })).verdict).toBe('commit');
  });

  it('orders the verdicts no-ground, occupied, no-room, hidden-room', () => {
    // An occupied cell outside every room reports occupied, not no-room.
    const outside: TokenState = { other: token(7, 2) };
    expect(resolveDrop(input({ ground: centreOf(7, 2), tokens: outside })).verdict).toBe('refuse');
    expect(resolveDrop(input({ ground: centreOf(7, 2), tokens: outside }))).toMatchObject({ reason: 'occupied' });
    // An occupied cell in a hidden room reports occupied, not hidden-room.
    const inHidden: TokenState = { other: token(2, 2) };
    expect(
      resolveDrop(input({ tokens: inHidden, roomVisibility: { a: false }, viewer: 'player' })),
    ).toMatchObject({ reason: 'occupied' });
    // No ground wins over everything.
    expect(resolveDrop(input({ ground: null, tokens: inHidden }))).toMatchObject({ reason: 'no-ground' });
  });

  it('with no movingId (a placement) every token blocks its cell', () => {
    const tokens: TokenState = { first: token(2, 2), second: token(3, 3) };
    expect(resolveDrop(input({ tokens }))).toMatchObject({ reason: 'occupied' });
    expect(resolveDrop(input({ tokens, ground: centreOf(3, 3) }))).toMatchObject({ reason: 'occupied' });
    expect(resolveDrop(input({ tokens, ground: centreOf(1, 1) })).verdict).toBe('commit');
  });

  it('tests the room at the cell centre, not the cell corner', () => {
    // Cell x=4 spans 4..5, outside room a (0..4) at its centre 4.5 even though the corner 4 is on the edge.
    expect(resolveDrop(input({ ground: centreOf(4, 1) }))).toMatchObject({ verdict: 'refuse', reason: 'no-room' });
    expect(resolveDrop(input({ ground: centreOf(3, 1) })).verdict).toBe('commit');
  });
});
