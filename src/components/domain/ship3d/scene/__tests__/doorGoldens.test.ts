/**
 * doorGoldens — the door bar against its independent oracles (Phase 38, plan 08).
 *
 * Direction oracle: the 2D `mapView.doorTransform` along-wall vector (cos a, sin a) in grid space.
 * Size and height oracle: deckplan_to_blend.py (scale (width, DOOR_T, DOOR_H), centre at floor + DOOR_H / 2).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Vector3 } from 'three';
import { doorBarPlacement, doorBarGeometry } from '../generate/doors';
import { DOOR_H, DOOR_T } from '../contract';
import type { SceneDoorNode } from '../buildSceneModel';

const CENTRE = { cx: 9.5, cy: 6 };

function door(overrides: Partial<SceneDoorNode> = {}): SceneDoorNode {
  return {
    kind: 'door',
    id: 'd1',
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'door', door_id: 'd1', deck_id: 'main', rooms: 'a,b', door_type: 'standard' },
    x: 14,
    y: 1.5,
    angle: 90,
    width: 1,
    status: 'CLOSED',
    ...overrides,
  } as SceneDoorNode;
}

afterEach(() => vi.restoreAllMocks());

describe('door bar placement', () => {
  it('puts the door at grid (14, 1.5) angle 90 at world [4.5, 0.15, -4.5] with rotationY -pi/2', () => {
    const p = doorBarPlacement(door(), CENTRE)!;
    expect(p.position[0]).toBeCloseTo(4.5, 9);
    expect(p.position[1]).toBeCloseTo(0.15, 9);
    expect(p.position[2]).toBeCloseTo(-4.5, 9);
    expect(p.rotationY).toBeCloseTo(-Math.PI / 2, 9);
    expect(p.size).toEqual([1, 0.3, 0.35]);
  });

  it('sizes the bar width by DOOR_H high by DOOR_T thick', () => {
    expect(DOOR_H).toBe(0.3);
    expect(DOOR_T).toBe(0.35);
    const p = doorBarPlacement(door({ width: 2 }), CENTRE)!;
    expect(p.size).toEqual([2, DOOR_H, DOOR_T]);
  });

  it('builds a BoxGeometry whose bounding box is the bar size', () => {
    const g = doorBarGeometry(door({ width: 1.5 }))!;
    g.computeBoundingBox();
    const size = new Vector3();
    g.boundingBox!.getSize(size);
    expect(size.x).toBeCloseTo(1.5, 6); // Float32 vertex storage
    expect(size.y).toBeCloseTo(0.3, 6);
    expect(size.z).toBeCloseTo(0.35, 6);
  });

  it.each([0, 45, 90])('points the bar long axis along (cos a, 0, sin a) at %i degrees', (angle) => {
    const p = doorBarPlacement(door({ angle }), CENTRE)!;
    // Rotating the local +x axis about Y by rotationY.
    const lx = Math.cos(p.rotationY);
    const lz = -Math.sin(p.rotationY);
    const a = (angle * Math.PI) / 180;
    // The 2D door transform's along-wall vector in grid space is (cos a, sin a); grid y is world +Z.
    expect(lx).toBeCloseTo(Math.cos(a), 9);
    expect(lz).toBeCloseTo(Math.sin(a), 9);
  });

  it('places the centre at floorY plus 0.15 for fractional width, zero and positive floors', () => {
    expect(doorBarPlacement(door({ width: 1.5, floorY: 0 }), CENTRE)!.position[1]).toBeCloseTo(0.15, 9);
    expect(doorBarPlacement(door({ width: 1.5, floorY: 6.4 }), CENTRE)!.position[1]).toBeCloseTo(6.55, 9);
    expect(doorBarPlacement(door({ width: 1.5 }), CENTRE)!.size[0]).toBe(1.5);
  });
});

describe('door bar failing soft', () => {
  it.each([
    ['x', { x: Number.NaN }],
    ['y', { y: Number.POSITIVE_INFINITY }],
    ['angle', { angle: Number.NaN }],
    ['zero width', { width: 0 }],
    ['negative width', { width: -1 }],
    ['non-finite width', { width: Number.POSITIVE_INFINITY }],
  ] as const)('skips a door with a bad %s using exactly one warning', (_name, patch) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(doorBarPlacement(door(patch as Partial<SceneDoorNode>), CENTRE)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('returns no geometry for a bad door and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(doorBarGeometry(door({ width: 0 }))).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not warn for a good door', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    doorBarPlacement(door(), CENTRE);
    expect(warn).not.toHaveBeenCalled();
  });
});
