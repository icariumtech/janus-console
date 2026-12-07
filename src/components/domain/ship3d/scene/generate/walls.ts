/**
 * walls — side-only wall quads for a room (Phase 39 plan 03, D-05).
 *
 * Phase 38 builds rooms as slabs plus outline segments, so there is no wall to grow when a room is revealed.
 * A wall here is the room's outline segments (`roomOutlineSegments`, so walls and the drawn outline always
 * agree, and an edge shared by two touching rects has none) pulled up into quads. No caps: the slab is the
 * floor. Pure geometry: nothing here knows about visibility, fog or the viewer.
 *
 * Space: the same as `rooms.ts`. X and Z are grid minus the ship centre, Y is height.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { ROOM_T, type Centre } from '../contract';
import type { SceneRoomNode } from '../buildSceneModel';
import { roomOutlineSegments } from './rooms';
import { roomOutlines, type Outline, type Pt } from './shapes';
import { quietLog } from '../sceneLog';

/** World units a wall stands above the room slab: a low hologram wall, never reaching the deck above. */
export const WALL_HEIGHT_DEFAULT = 1.6;

/** The wall height for a deck spacing: the default, capped at half the spacing. Bad spacing gives the default. */
export function wallHeightFor(deckSpacing: number): number {
  if (typeof deckSpacing !== 'number' || !Number.isFinite(deckSpacing) || deckSpacing <= 0) return WALL_HEIGHT_DEFAULT;
  return Math.min(WALL_HEIGHT_DEFAULT, deckSpacing / 2);
}

/** World Y the walls of a room stand on: the slab top. */
export function wallBaseY(node: SceneRoomNode): number {
  return node.floorY + ROOM_T;
}

export interface RoomWallOptions {
  /** Wall height in world units; defaults to WALL_HEIGHT_DEFAULT. */
  height?: number;
  /** Vertices run from Y 0 to height, so a mesh placed at `wallBaseY` can scale.y about the floor. */
  local?: boolean;
}

/** Even-odd point-in-ring test, grid space. */
function inRing(x: number, y: number, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function inFootprint(x: number, y: number, outlines: Outline[]): boolean {
  return outlines.some((o) => inRing(x, y, o.outer) && !o.holes.some((h) => inRing(x, y, h)));
}

/** How far off a wall a probe point sits to decide which side is the room (grid cells). */
const PROBE = 1e-4;

/**
 * Wall quads for a room, non-indexed, carrying `position` and `normal` only (no uv, so it merges with other
 * geometries of the same attribute set). Normals face out of the room's footprint and agree with the
 * triangle winding. A room with no valid shape gives an empty geometry; `roomOutlineSegments` already warned.
 */
export function roomWallGeometry(node: SceneRoomNode, centre: Centre, options: RoomWallOptions = {}): BufferGeometry {
  const height = options.height ?? WALL_HEIGHT_DEFAULT;
  const y0 = options.local ? 0 : wallBaseY(node);
  const y1 = y0 + height;
  const segments = roomOutlineSegments(node, centre);
  const source = segments.getAttribute('position');
  const geometry = new BufferGeometry();
  if (!source || source.count === 0 || !Number.isFinite(height)) {
    segments.dispose();
    return geometry;
  }
  // Silent: roomOutlineSegments has already warned once for any bad shape of this room.
  const outlines = roomOutlines(node, quietLog);
  const positions: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i + 1 < source.count; i += 2) {
    const ax = source.getX(i), az = source.getZ(i);
    const bx = source.getX(i + 1), bz = source.getZ(i + 1);
    if (![ax, az, bx, bz].every(Number.isFinite)) continue;
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    if (length === 0) continue;
    // (-dz, dx) is the face normal of the quad when it runs A to B; flip A and B if that points into the room.
    const mx = (ax + bx) / 2 + centre.cx;
    const mz = (az + bz) / 2 + centre.cy;
    const pointsIn = inFootprint(mx - (dz / length) * PROBE, mz + (dx / length) * PROBE, outlines);
    const [sx, sz, ex, ez] = pointsIn ? [bx, bz, ax, az] : [ax, az, bx, bz];
    const nx = (pointsIn ? dz : -dz) / length;
    const nz = (pointsIn ? -dx : dx) / length;
    positions.push(sx, y0, sz, ex, y0, ez, ex, y1, ez, sx, y0, sz, ex, y1, ez, sx, y1, sz);
    for (let v = 0; v < 6; v++) normals.push(nx, 0, nz);
  }
  segments.dispose();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return geometry;
}
