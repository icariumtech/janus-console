/**
 * shapes — room outlines for every footprint kind, and the one extrusion recipe all generators share
 * (Phase 38 plan 07).
 *
 * An outline is `{outer, holes}` in grid coordinates (x right, y down), outer ring counter-clockwise and hole
 * rings clockwise (`normaliseWinding`). Authored numbers are untrusted (T-38-05): a shape with a missing,
 * non-finite, non-positive or absurdly large number is skipped with one `console.warn` naming the room, and
 * its siblings still build. Nothing here throws.
 */
import { ExtrudeGeometry, Path, Shape, Vector2 } from 'three';
import type { GridRect } from '@/types/encounterMap';
import { roomChamferedPolygon } from '@/components/domain/encounter/geometry/roomGeometry';
import { CIRCLE_SEGMENTS, type Centre } from '../contract';
import type { SceneRoomGeometry } from '../buildSceneModel';
import { normaliseWinding, signedArea, type Pt } from '../windingNormalise';
import { consoleLog, type SceneLog } from '../sceneLog';

export type { Pt };

export interface Outline {
  outer: Pt[];
  holes: Pt[][];
}

/** No ship is anywhere near this many grid cells across; larger authored numbers are typos or hostile. */
const MAX_EXTENT = 10_000;
/** A ring thinner than this has no area to fill (collinear or repeated points). */
const MIN_AREA = 1e-9;

function usable(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_EXTENT;
}

/**
 * The tessellated circle: `segments` points starting at angle 0 and walking counter-clockwise in grid space,
 * the same loop as deckplan_to_blend.py `circle_loop` (48 segments, 0.285% under pi r squared).
 */
export function circlePolygon(cx: number, cy: number, r: number, segments: number = CIRCLE_SEGMENTS): Pt[] {
  const points: Pt[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (2 * Math.PI * i) / segments;
    points.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
  }
  return points;
}

/** A ring from authored `[x, y]` pairs, or null when it has fewer than 3 usable vertices or no area. */
export function ringFromPairs(raw: unknown): Pt[] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const points: Pt[] = [];
  for (const vertex of raw) {
    if (!Array.isArray(vertex) || vertex.length !== 2 || !usable(vertex[0]) || !usable(vertex[1])) return null;
    points.push({ x: vertex[0], y: vertex[1] });
  }
  return Math.abs(signedArea(points)) < MIN_AREA ? null : points;
}

function validRect(rect: GridRect): boolean {
  return (
    usable(rect?.x) &&
    usable(rect.y) &&
    usable(rect.w) &&
    usable(rect.h) &&
    rect.w > 0 &&
    rect.h > 0 &&
    (rect.chamfer === undefined || usable(rect.chamfer))
  );
}

export interface RoomShapeParts {
  /** The rects that passed validation (the outline walk uses them directly). */
  rects: GridRect[];
  /** One outline per valid rect, chamfered when the rect carries a positive chamfer. */
  rectOutlines: Outline[];
  /** The polygon room (with its holes) and the circle, when valid. */
  otherOutlines: Outline[];
}

/** Split a room's footprint into rects and the other kinds, validating each and warning once per bad shape. */
export function roomShapeParts(room: { id: string; geometry: SceneRoomGeometry }, log: SceneLog = consoleLog): RoomShapeParts {
  const { geometry, id } = room;
  const skip = (reason: string) => log.warn(`ship3d: skipped a shape of room ${id}: ${reason}`);
  const rects: GridRect[] = [];
  const rectOutlines: Outline[] = [];
  const otherOutlines: Outline[] = [];
  const hasRects = Array.isArray(geometry.rects) && geometry.rects.length > 0;

  if (hasRects) {
    for (const rect of geometry.rects!) {
      if (!validRect(rect)) {
        skip('a rect with a missing, non-finite, non-positive or oversized number');
        continue;
      }
      rects.push(rect);
      rectOutlines.push({ outer: normaliseWinding(roomChamferedPolygon(rect), 'ccw'), holes: [] });
    }
  }

  if (geometry.polygon !== undefined) {
    const outer = ringFromPairs(geometry.polygon);
    if (!outer) {
      skip('a polygon with fewer than 3 finite vertices or no area');
    } else {
      const holes: Pt[][] = [];
      for (const rawHole of geometry.holes ?? []) {
        const hole = ringFromPairs(rawHole);
        if (hole) holes.push(normaliseWinding(hole, 'cw'));
        else skip('a hole with fewer than 3 finite vertices or no area');
      }
      otherOutlines.push({ outer: normaliseWinding(outer, 'ccw'), holes });
    }
  }

  if (geometry.circle !== undefined) {
    const c = geometry.circle;
    if (!c || !usable(c.cx) || !usable(c.cy) || !usable(c.r) || c.r <= 0) {
      skip('a circle with a non-finite or non-positive radius or centre');
    } else {
      otherOutlines.push({ outer: normaliseWinding(circlePolygon(c.cx, c.cy, c.r), 'ccw'), holes: [] });
    }
  }

  if (!hasRects && geometry.polygon === undefined && geometry.circle === undefined) {
    skip('the room has no rects, polygon or circle');
  }
  return { rects, rectOutlines, otherOutlines };
}

/** Every outline of a room: its rects, then its polygon and circle. Empty when nothing is valid. */
export function roomOutlines(room: { id: string; geometry: SceneRoomGeometry }, log: SceneLog = consoleLog): Outline[] {
  const parts = roomShapeParts(room, log);
  return [...parts.rectOutlines, ...parts.otherOutlines];
}

/** Grid ring to shape-space points: y negated about the centre, wound the way three expects. */
function shapePoints(ring: Pt[], centre: Centre, direction: 'ccw' | 'cw'): Vector2[] {
  const flipped = ring.map((p) => ({ x: p.x - centre.cx, y: centre.cy - p.y }));
  return normaliseWinding(flipped, direction).map((p) => new Vector2(p.x, p.y));
}

/**
 * One `ExtrudeGeometry` over all outlines, standing on `baseY` and `depth` tall. Shape local y is the negated
 * world Z, so the -90 degree turn about X maps grid y to world Z and the extrusion to world Y. Geometry groups
 * are the ones three produces: material index 0 for the caps, 1 for the walls.
 */
export function extrudeOutlines(outlines: Outline[], centre: Centre, depth: number, baseY: number): ExtrudeGeometry {
  const shapes = outlines.map((outline) => {
    const shape = new Shape(shapePoints(outline.outer, centre, 'ccw'));
    for (const hole of outline.holes) shape.holes.push(new Path(shapePoints(hole, centre, 'cw')));
    return shape;
  });
  const geometry = new ExtrudeGeometry(shapes, { depth, bevelEnabled: false, steps: 1 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, baseY, 0);
  return geometry;
}

/** Positions for explicit line segments around each ring, all at height `y` in world space. */
export function ringSegmentPositions(rings: Pt[][], y: number, centre: Centre): number[] {
  const positions: number[] = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      positions.push(a.x - centre.cx, y, a.y - centre.cy, b.x - centre.cx, y, b.y - centre.cy);
    }
  }
  return positions;
}
