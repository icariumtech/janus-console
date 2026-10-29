/**
 * GhostDeckLayer - an inert, faded neighbouring deck drawn behind the active
 * deck under the iso projection (Phase 35).
 *
 * Draws the merged hull, room floors and room walls ONLY (D-03, D-04): no
 * doors, POIs, tokens, labels, vents, details or text. The root group is
 * pointer-events none, aria-hidden, carries no handlers, has no focusable
 * element and no DOM id anywhere beneath it (D-15).
 *
 * Visibility (D-06, D-18): a player gets a ghost room iff `isRoomVisible(id)`
 * (missing key counts as visible, the active deck's predicate). The GM sees
 * hidden rooms dimmed to 0.25, the same value RoomsLayer uses (D-07).
 *
 * Defensive (UI error row): malformed rooms are skipped and reported once with
 * console.error; nothing else about the stack is affected.
 *
 * Tracer stub: the offset (`transform`) and `opacity` arrive as React props on
 * the root. Plan 35-08 moves ownership of both to GSAP without changing the
 * layer structure.
 */
import { memo, useEffect, useMemo } from 'react';
import type { GhostDeck, GhostRoom, GridRect, HullDef } from '../../../../types/encounterMap';
import { makeMapView } from '../geometry/mapView';
import {
  buildProjection,
  type RotationOffset,
  type ViewProjection,
} from '../geometry/viewOrientation';
import { hullPathD, mergeHulls } from '../hull/hullNormalizer';
import { COLORS, WALL_THICKNESS } from './mapColors';

interface GhostDeckLayerProps {
  deck: GhostDeck;
  /** The shared manifest hull, passed by reference so mergeHulls can dedupe it. */
  manifestHull?: HullDef;
  projection: ViewProjection;
  rotationOffset: RotationOffset;
  /** Vertical offset of this layer in SVG pixels (negative = higher on screen). */
  offsetY: number;
  opacity: number;
  isGM: boolean;
  /** The renderer's room-visibility predicate (same one the active deck uses). */
  isRoomVisible: (roomId: string) => boolean;
}

/** Same dim the active deck gives a GM-hidden room (RoomsLayer `roomOpacity`). */
const GM_HIDDEN_ROOM_OPACITY = 0.25;

/** True when a room can be drawn: an object with a string id and some shape. */
function isDrawableRoom(room: unknown): room is GhostRoom {
  if (!room || typeof room !== 'object') return false;
  const r = room as Partial<GhostRoom>;
  if (typeof r.id !== 'string') return false;
  const hasRects = Array.isArray(r.rects) && r.rects.length > 0;
  const hasCircle = !!r.circle && typeof r.circle === 'object';
  const hasPolygon = Array.isArray(r.polygon) && r.polygon.length > 0;
  return hasRects || hasCircle || hasPolygon;
}

/** Keep drawable rooms; report how many entries were dropped (or that `rooms` is not a list). */
function sanitiseRooms(rooms: unknown): { rooms: GhostRoom[]; dropped: number | 'rooms-not-a-list' | null } {
  if (!Array.isArray(rooms)) return { rooms: [], dropped: 'rooms-not-a-list' };
  const kept = rooms.filter(isDrawableRoom);
  return { rooms: kept, dropped: kept.length === rooms.length ? null : rooms.length - kept.length };
}

export const GhostDeckLayer = memo(function GhostDeckLayer({
  deck,
  manifestHull,
  projection,
  rotationOffset,
  offsetY,
  opacity,
  isGM,
  isRoomVisible,
}: GhostDeckLayerProps) {
  const unitSize = deck.unit_size ?? 40;
  const rotation = deck.rotation ?? 0;
  const view = useMemo(
    () => makeMapView(buildProjection(projection, rotationOffset, unitSize, rotation)),
    [projection, rotationOffset, unitSize, rotation],
  );
  const hull = useMemo(() => mergeHulls(manifestHull, deck.hull), [manifestHull, deck.hull]);

  const { rooms, dropped } = useMemo(() => sanitiseRooms(deck.rooms), [deck.rooms]);
  useEffect(() => {
    if (dropped !== null) {
      console.error('[GhostDeckLayer] dropped malformed ghost rooms', { deckId: deck.id, dropped });
    }
  }, [deck.id, dropped]);

  const hullSvg = useMemo(() => {
    if (!hull) return null;
    const projectPoint = (gx: number, gy: number) => view.project({ gx, gy });
    const toPoints = (poly: [number, number][]) =>
      poly
        .map(([x, y]) => {
          const sp = projectPoint(x, y);
          return `${sp.x},${sp.y}`;
        })
        .join(' ');
    return {
      fillPath: hullPathD(hull, projectPoint),
      outlines: hull.polygons.map(toPoints),
      holeOutlines: hull.holes.map(toPoints),
    };
  }, [hull, view]);

  const toSvgPts = (verts: [number, number][]) =>
    verts
      .map(([x, y]) => {
        const sp = view.project({ gx: x, gy: y });
        return `${sp.x},${sp.y}`;
      })
      .join(' ');

  const renderRoom = (room: GhostRoom) => {
    // === Circular room ===
    if (room.circle) {
      const t = view.circleTransform(room.circle.cx, room.circle.cy, room.circle.r);
      const circleTransformAttr = `translate(${t.cx},${t.cy}) matrix(${t.m11},${t.m21},${t.m12},${t.m22},0,0)`;
      return (
        <g>
          <circle cx={0} cy={0} r={1} transform={circleTransformAttr} fill={COLORS.bgRoom} className="encounter-map__ghost-floor" />
          <circle cx={0} cy={0} r={1} transform={circleTransformAttr} fill="none" stroke={COLORS.hullFill} strokeWidth={WALL_THICKNESS} vectorEffect="non-scaling-stroke" className="encounter-map__ghost-wall" />
        </g>
      );
    }

    // === Freeform polygon room ===
    if (room.polygon && room.polygon.length > 0) {
      const outerPts = toSvgPts(room.polygon);
      const holesPts = (room.holes ?? []).map(toSvgPts);
      const hasHoles = holesPts.length > 0;
      const floorPath = hasHoles
        ? `M ${outerPts} Z ` + holesPts.map((hp) => `M ${hp} Z`).join(' ')
        : null;
      return (
        <g>
          {hasHoles ? (
            <path d={floorPath!} fillRule="evenodd" fill={COLORS.bgRoom} className="encounter-map__ghost-floor" />
          ) : (
            <polygon points={outerPts} fill={COLORS.bgRoom} className="encounter-map__ghost-floor" />
          )}
          <polygon points={outerPts} fill="none" stroke={COLORS.hullFill} strokeWidth={WALL_THICKNESS} strokeLinejoin="miter" className="encounter-map__ghost-wall" />
          {holesPts.map((hp, i) => (
            <polygon key={`hole-wall-${i}`} points={hp} fill="none" stroke={COLORS.hullFill} strokeWidth={WALL_THICKNESS} strokeLinejoin="miter" className="encounter-map__ghost-wall" />
          ))}
        </g>
      );
    }

    // === Rect room (plain + chamfered) ===
    const rects: GridRect[] = room.rects ?? [];
    if (rects.length === 0) return null;
    const plainRects = rects.filter((r) => (r.chamfer ?? 0) === 0);
    const chamferedRects = rects.filter((r) => (r.chamfer ?? 0) > 0);
    const walls = view.wallEdges(plainRects);
    const plainRectSvg = plainRects.map((rect) => {
      const tl = view.project({ gx: rect.x, gy: rect.y });
      const br = view.project({ gx: rect.x + rect.w, gy: rect.y + rect.h });
      return {
        x: Math.min(tl.x, br.x),
        y: Math.min(tl.y, br.y),
        w: Math.abs(br.x - tl.x),
        h: Math.abs(br.y - tl.y),
      };
    });
    return (
      <g>
        {plainRectSvg.map((r, i) => (
          <rect key={`floor-p-${i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={COLORS.bgRoom} className="encounter-map__ghost-floor" />
        ))}
        {chamferedRects.map((rect, i) => (
          <polygon key={`floor-c-${i}`} points={view.roomChamferedPolygonPoints(rect)} fill={COLORS.bgRoom} className="encounter-map__ghost-floor" />
        ))}
        {walls.map((wall, i) => (
          <line
            key={`wall-${i}`}
            x1={wall.from.x} y1={wall.from.y}
            x2={wall.to.x} y2={wall.to.y}
            stroke={COLORS.hullFill}
            strokeWidth={WALL_THICKNESS}
            strokeLinecap="square"
            className="encounter-map__ghost-wall"
          />
        ))}
        {chamferedRects.map((rect, i) => (
          <polygon
            key={`wall-c-${i}`}
            points={view.roomChamferedPolygonPoints(rect)}
            fill="none"
            stroke={COLORS.hullFill}
            strokeWidth={WALL_THICKNESS}
            strokeLinejoin="miter"
            className="encounter-map__ghost-wall"
          />
        ))}
      </g>
    );
  };

  return (
    <g
      data-ghost-deck={deck.id}
      pointerEvents="none"
      aria-hidden="true"
      transform={`translate(0 ${offsetY})`}
      opacity={opacity}
    >
      {hullSvg && (
        <g>
          <path d={hullSvg.fillPath} fillRule="evenodd" fill={COLORS.hullFill} className="encounter-map__ghost-hull-fill" />
          {hullSvg.outlines.map((pts, i) => (
            <polygon key={`hull-poly-${i}`} points={pts} fill="none" stroke={COLORS.hullFill} strokeWidth={4} strokeLinejoin="miter" className="encounter-map__ghost-hull-outline" />
          ))}
          {hullSvg.holeOutlines.map((pts, i) => (
            <polygon key={`hull-hole-${i}`} points={pts} fill="none" stroke={COLORS.hullFill} strokeWidth={4} strokeLinejoin="miter" className="encounter-map__ghost-hull-outline" />
          ))}
        </g>
      )}
      {rooms.map((room) => {
        const visible = isRoomVisible(room.id);
        if (!isGM && !visible) return null;
        return (
          <g key={room.id} opacity={isGM && !visible ? GM_HIDDEN_ROOM_OPACITY : undefined}>
            {renderRoom(room)}
          </g>
        );
      })}
    </g>
  );
});
