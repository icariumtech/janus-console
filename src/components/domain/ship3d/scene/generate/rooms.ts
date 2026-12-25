/**
 * rooms — slab and outline geometry for every room footprint (Phase 38: rect, chamfered rect, polygon with
 * holes, circle at CIRCLE_SEGMENTS).
 *
 * Space: world X = x - cx, world Z = y - cy, Y is height (contract.ts). A slab stands on the deck floor
 * (`node.floorY`) and is `ROOM_T` thick, the same as the Blender room slab. Outlines come from `shapes.ts`.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { roomWallEdges } from '@/components/domain/encounter/geometry/roomGeometry';
import { ROOM_T, type Centre } from '../contract';
import type { SceneRoomNode } from '../buildSceneModel';
import { extrudeOutlines, ringSegmentPositions, roomOutlines, roomShapeParts } from './shapes';

/** The slab of a room, in world space: caps are group 0, walls group 1. A room with no valid shape is empty. */
export function roomSlabGeometry(node: SceneRoomNode, centre: Centre): BufferGeometry {
  const outlines = roomOutlines(node);
  if (outlines.length === 0) return new BufferGeometry();
  return extrudeOutlines(outlines, centre, ROOM_T, node.floorY);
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

/**
 * Explicit line-segment pairs on the slab top (Y = floorY + ROOM_T), for `LineSegments`. Rects with no chamfer
 * use the exterior wall edges, so an edge shared by two touching rects has no segment; any chamfer, polygon,
 * hole or circle uses the ring edges of its outline, so every facet of a 48-gon keeps its segment. Never the
 * crease-angle extraction three offers for meshes: its threshold drops the facets of curved rooms (research
 * pitfall 4, D-14 (d)).
 */
export function roomOutlineSegments(node: SceneRoomNode, centre: Centre): BufferGeometry {
  const parts = roomShapeParts(node);
  const y = node.floorY + ROOM_T;
  const positions: number[] = [];
  const anyChamfer = parts.rects.some((r) => r.chamfer !== undefined && r.chamfer > 0);
  if (anyChamfer) {
    positions.push(...ringSegmentPositions(parts.rectOutlines.map((o) => o.outer), y, centre));
  } else {
    for (const s of mergeCollinear(roomWallEdges(parts.rects))) {
      positions.push(s.ax - centre.cx, y, s.ay - centre.cy, s.bx - centre.cx, y, s.by - centre.cy);
    }
  }
  const rings = parts.otherOutlines.flatMap((o) => [o.outer, ...o.holes]);
  positions.push(...ringSegmentPositions(rings, y, centre));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}
