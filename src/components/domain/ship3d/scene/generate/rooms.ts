/**
 * rooms — slab and outline geometry for rect-composed rooms (Phase 38 tracer; plan 07 extends both functions
 * to polygon, hole and circle rooms without changing their signatures).
 *
 * Space: world X = x - cx, world Z = y - cy, Y is height (contract.ts). A slab stands on the deck floor
 * (`node.floorY`) and is `ROOM_T` thick, the same as the Blender room slab.
 */
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three';
import type { GridRect } from '@/types/encounterMap';
import { roomChamferedPolygon, roomWallEdges } from '@/components/domain/encounter/geometry/roomGeometry';
import { ROOM_T, type Centre } from '../contract';
import type { SceneRoomNode } from '../buildSceneModel';

/** Shoelace area: positive for counter-clockwise points in the plane they are given in. */
function signedArea(points: { x: number; y: number }[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * One extruded shape per rect. Shape local y is the negated world Z, so that rotating the geometry about X by
 * -90 degrees maps grid y to world Z and the extrusion to world Y. Points are wound counter-clockwise so face
 * normals point outward.
 */
function rectShape(rect: GridRect, centre: Centre): Shape {
  const points = roomChamferedPolygon(rect).map((p) => ({ x: p.x - centre.cx, y: centre.cy - p.y }));
  if (signedArea(points) < 0) points.reverse();
  const shape = new Shape();
  points.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, p.y) : shape.lineTo(p.x, p.y)));
  shape.closePath();
  return shape;
}

/** The slab of a rect-composed room, in world space. A room with no rects gives an empty geometry. */
export function roomSlabGeometry(node: SceneRoomNode, centre: Centre): BufferGeometry {
  const rects = node.geometry.rects ?? [];
  if (rects.length === 0) return new BufferGeometry();
  const geometry = new ExtrudeGeometry(
    rects.map((rect) => rectShape(rect, centre)),
    { depth: ROOM_T, bevelEnabled: false, steps: 1 },
  );
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, node.floorY, 0);
  return geometry;
}

interface GridSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/** Join unit edges that continue each other along one grid line into single segments. */
function mergeCollinear(edges: ReturnType<typeof roomWallEdges>): GridSegment[] {
  const horizontal = new Map<number, [number, number][]>();
  const vertical = new Map<number, [number, number][]>();
  for (const { from, to } of edges) {
    if (from.gy === to.gy) {
      const spans = horizontal.get(from.gy) ?? [];
      spans.push([Math.min(from.gx, to.gx), Math.max(from.gx, to.gx)]);
      horizontal.set(from.gy, spans);
    } else {
      const spans = vertical.get(from.gx) ?? [];
      spans.push([Math.min(from.gy, to.gy), Math.max(from.gy, to.gy)]);
      vertical.set(from.gx, spans);
    }
  }
  const joined = (spans: [number, number][]): [number, number][] => {
    const sorted = [...spans].sort((p, q) => p[0] - q[0]);
    const out: [number, number][] = [];
    for (const [start, end] of sorted) {
      const last = out[out.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else out.push([start, end]);
    }
    return out;
  };
  const segments: GridSegment[] = [];
  for (const [gy, spans] of horizontal) {
    for (const [start, end] of joined(spans)) segments.push({ ax: start, ay: gy, bx: end, by: gy });
  }
  for (const [gx, spans] of vertical) {
    for (const [start, end] of joined(spans)) segments.push({ ax: gx, ay: start, bx: gx, by: end });
  }
  return segments;
}

/** Edges of one chamfered rect's own polygon (a chamfer cut is an outline edge the cell walk cannot see). */
function chamferedEdges(rect: GridRect): GridSegment[] {
  const points = roomChamferedPolygon(rect);
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
  });
}

/**
 * Explicit line-segment pairs on the slab top (Y = floorY + ROOM_T), for `LineSegments`. Built from the room's
 * exterior wall edges, so an edge shared by two touching rects has no segment. Never an `EdgesGeometry`: its
 * crease threshold drops facet edges of curved rooms (research pitfall 4).
 */
export function roomOutlineSegments(node: SceneRoomNode, centre: Centre): BufferGeometry {
  const rects = node.geometry.rects ?? [];
  const plain = rects.filter((r) => !(r.chamfer && r.chamfer > 0));
  const cut = rects.filter((r) => r.chamfer && r.chamfer > 0);
  const segments = [...mergeCollinear(roomWallEdges(plain)), ...cut.flatMap(chamferedEdges)];
  const y = node.floorY + ROOM_T;
  const positions: number[] = [];
  for (const s of segments) {
    positions.push(s.ax - centre.cx, y, s.ay - centre.cy, s.bx - centre.cx, y, s.by - centre.cy);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}
