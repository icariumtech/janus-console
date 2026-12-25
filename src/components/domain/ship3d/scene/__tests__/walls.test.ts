/**
 * Phase 39 plan 03, task 1: room walls are side-only quads extruded from the room outline segments, proved
 * against an analytic area oracle (perimeter times height), headless (no WebGL).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BufferGeometry } from 'three';
import { CIRCLE_SEGMENTS, ROOM_T } from '../contract';
import type { SceneRoomGeometry, SceneRoomNode } from '../buildSceneModel';
import { roomOutlineSegments } from '../generate/rooms';
import { WALL_HEIGHT_DEFAULT, roomWallGeometry, wallBaseY, wallHeightFor } from '../generate/walls';

const CENTRE = { cx: 0, cy: 0 };

afterEach(() => {
  vi.restoreAllMocks();
});

function node(id: string, geometry: SceneRoomGeometry, floorY = 0): SceneRoomNode {
  return { kind: 'room', id, floorY, revealed: true, userData: { janus_type: 'room', deck_id: 'd', room_id: id }, geometry };
}

/** Total surface area of every triangle, in 3D. */
function totalArea(geometry: BufferGeometry): number {
  const pos = geometry.getAttribute('position');
  let total = 0;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const ux = pos.getX(i + 1) - pos.getX(i), uy = pos.getY(i + 1) - pos.getY(i), uz = pos.getZ(i + 1) - pos.getZ(i);
    const vx = pos.getX(i + 2) - pos.getX(i), vy = pos.getY(i + 2) - pos.getY(i), vz = pos.getZ(i + 2) - pos.getZ(i);
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    total += Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
  }
  return total;
}

/** Sum of the lengths of every outline segment (the perimeter the walls stand on). */
function outlineLength(room: SceneRoomNode): number {
  const pos = roomOutlineSegments(room, CENTRE).getAttribute('position');
  let total = 0;
  for (let i = 0; i < pos.count; i += 2) {
    total += Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getZ(i + 1) - pos.getZ(i));
  }
  return total;
}

const H = 1.6;
const SQUARE_10: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const HOLE_2: [number, number][] = [[4, 4], [6, 4], [6, 6], [4, 6]];

describe('rect room walls', () => {
  it('gives 4 quads (24 non-indexed vertices) whose area is perimeter 10 times the height', () => {
    const geometry = roomWallGeometry(node('r', { rects: [{ x: 0, y: 0, w: 3, h: 2 }] }), CENTRE, { height: H });
    expect(geometry.getAttribute('position').count).toBe(24);
    expect(geometry.index).toBeNull();
    expect(totalArea(geometry)).toBeCloseTo(10 * H, 5);
  });
});

describe('L-shaped room walls', () => {
  it('walls only the exterior edge: no wall on the edge two touching rects share', () => {
    const room = node('l', { rects: [{ x: 0, y: 0, w: 4, h: 2 }, { x: 0, y: 2, w: 2, h: 2 }] });
    const geometry = roomWallGeometry(room, CENTRE, { height: H });
    // the L's perimeter is 16; with the shared 2-cell edge walled it would be 20
    expect(totalArea(geometry)).toBeCloseTo(16 * H, 5);
  });
});

describe('polygon room with a hole', () => {
  it('walls the outer ring and the hole ring', () => {
    const geometry = roomWallGeometry(node('p', { polygon: SQUARE_10, holes: [HOLE_2] }), CENTRE, { height: H });
    expect(geometry.getAttribute('position').count).toBe(8 * 6);
    expect(totalArea(geometry)).toBeCloseTo((40 + 8) * H, 5);
  });
});

describe('circle room', () => {
  it('gives 48 quads within 0.3% of the 48-gon perimeter times the height', () => {
    const room = node('c', { circle: { cx: 5, cy: 5, r: 3 } });
    const geometry = roomWallGeometry(room, CENTRE, { height: H });
    expect(CIRCLE_SEGMENTS).toBe(48);
    expect(geometry.getAttribute('position').count).toBe(48 * 6);
    const polygonPerimeter = 48 * 2 * 3 * Math.sin(Math.PI / 48);
    expect(Math.abs(totalArea(geometry) - polygonPerimeter * H) / (polygonPerimeter * H)).toBeLessThanOrEqual(0.003);
  });
});

describe('chamfered rect room', () => {
  it('gets one quad per ring edge of the chamfered outline', () => {
    const room = node('ch', { rects: [{ x: 0, y: 0, w: 8, h: 6, chamfer: 1 }] });
    const geometry = roomWallGeometry(room, CENTRE, { height: H });
    expect(geometry.getAttribute('position').count).toBe(8 * 6);
    expect(totalArea(geometry)).toBeCloseTo(outlineLength(room) * H, 4);
  });
});

describe('placement', () => {
  const room = node('r', { rects: [{ x: 0, y: 0, w: 3, h: 2 }] }, 6.4);

  function yRange(geometry: BufferGeometry): [number, number] {
    const pos = geometry.getAttribute('position');
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      lo = Math.min(lo, pos.getY(i));
      hi = Math.max(hi, pos.getY(i));
    }
    return [lo, hi];
  }

  it('puts every vertex Y in [0, height] when local', () => {
    const [lo, hi] = yRange(roomWallGeometry(room, CENTRE, { height: H, local: true }));
    expect(lo).toBeCloseTo(0, 6);
    expect(hi).toBeCloseTo(H, 6);
  });

  it('bakes the world Y from the slab top by default, and wallBaseY is floorY + ROOM_T', () => {
    expect(wallBaseY(room)).toBeCloseTo(6.4 + ROOM_T, 9);
    const [lo, hi] = yRange(roomWallGeometry(room, CENTRE, { height: H }));
    expect(lo).toBeCloseTo(wallBaseY(room), 5);
    expect(hi).toBeCloseTo(wallBaseY(room) + H, 5);
  });

  it('defaults the height to WALL_HEIGHT_DEFAULT', () => {
    const [lo, hi] = yRange(roomWallGeometry(room, CENTRE, { local: true }));
    expect(hi - lo).toBeCloseTo(WALL_HEIGHT_DEFAULT, 6);
  });

  it('subtracts the ship centre from X and Z', () => {
    const pos = roomWallGeometry(room, { cx: 10, cy: 20 }, { local: true }).getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      expect(pos.getX(i)).toBeGreaterThanOrEqual(-10 - 1e-6);
      expect(pos.getX(i)).toBeLessThanOrEqual(-7 + 1e-6);
      expect(pos.getZ(i)).toBeGreaterThanOrEqual(-20 - 1e-6);
      expect(pos.getZ(i)).toBeLessThanOrEqual(-18 + 1e-6);
    }
  });
});

describe('normals', () => {
  it('are horizontal unit vectors, and the geometry carries only position and normal', () => {
    const geometry = roomWallGeometry(node('r', { rects: [{ x: 0, y: 0, w: 3, h: 2 }] }), CENTRE);
    expect(Object.keys(geometry.attributes).sort()).toEqual(['normal', 'position']);
    const n = geometry.getAttribute('normal');
    expect(n.count).toBe(geometry.getAttribute('position').count);
    for (let i = 0; i < n.count; i++) {
      expect(Math.abs(n.getY(i))).toBeLessThan(1e-6);
      expect(Math.hypot(n.getX(i), n.getZ(i))).toBeCloseTo(1, 5);
    }
  });

  it('point away from the room, and agree with the triangle winding', () => {
    const geometry = roomWallGeometry(node('r', { rects: [{ x: 0, y: 0, w: 3, h: 2 }] }), CENTRE, { height: H });
    const pos = geometry.getAttribute('position');
    const nrm = geometry.getAttribute('normal');
    const roomCx = 1.5;
    const roomCz = 1;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const mx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const mz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      expect(nrm.getX(i) * (mx - roomCx) + nrm.getZ(i) * (mz - roomCz)).toBeGreaterThan(0);
      const ux = pos.getX(i + 1) - pos.getX(i), uy = pos.getY(i + 1) - pos.getY(i), uz = pos.getZ(i + 1) - pos.getZ(i);
      const vx = pos.getX(i + 2) - pos.getX(i), vy = pos.getY(i + 2) - pos.getY(i), vz = pos.getZ(i + 2) - pos.getZ(i);
      const fx = uy * vz - uz * vy;
      const fz = ux * vy - uy * vx;
      expect(fx * nrm.getX(i) + fz * nrm.getZ(i)).toBeGreaterThan(0);
    }
  });

  it('point outward from a hole ring too (into the hole, away from the solid)', () => {
    const geometry = roomWallGeometry(node('p', { polygon: SQUARE_10, holes: [HOLE_2] }), CENTRE, { height: H });
    const pos = geometry.getAttribute('position');
    const nrm = geometry.getAttribute('normal');
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const mx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const mz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const onHole = mx > 3.5 && mx < 6.5 && mz > 3.5 && mz < 6.5;
      const centreDot = nrm.getX(i) * (mx - 5) + nrm.getZ(i) * (mz - 5);
      // the outer ring faces away from the room centre; the hole ring faces toward it (out of the solid)
      if (onHole) expect(centreDot).toBeLessThan(0);
      else expect(centreDot).toBeGreaterThan(0);
    }
  });
});

describe('untrusted input', () => {
  it('returns an empty geometry after one warning naming the room, and a valid sibling still builds', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = roomWallGeometry(node('bad-room', { rects: [{ x: Number.NaN, y: 0, w: 3, h: 2 }] }), CENTRE);
    expect(bad.getAttribute('position')?.count ?? 0).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('bad-room');
    const good = roomWallGeometry(node('good', { rects: [{ x: 0, y: 0, w: 3, h: 2 }] }), CENTRE);
    expect(good.getAttribute('position').count).toBe(24);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not throw for a room with no shape at all', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => roomWallGeometry(node('empty', {}), CENTRE)).not.toThrow();
  });
});

describe('wallHeightFor', () => {
  it('is the default or half the deck spacing, whichever is smaller', () => {
    expect(wallHeightFor(3.2)).toBeCloseTo(1.6, 9);
    expect(wallHeightFor(2)).toBeCloseTo(1, 9);
    expect(wallHeightFor(10)).toBe(WALL_HEIGHT_DEFAULT);
  });

  it('falls back to the default for a non-finite or non-positive spacing', () => {
    expect(wallHeightFor(Number.NaN)).toBe(WALL_HEIGHT_DEFAULT);
    expect(wallHeightFor(0)).toBe(WALL_HEIGHT_DEFAULT);
    expect(wallHeightFor(-3)).toBe(WALL_HEIGHT_DEFAULT);
    expect(wallHeightFor(Infinity)).toBe(WALL_HEIGHT_DEFAULT);
  });
});
