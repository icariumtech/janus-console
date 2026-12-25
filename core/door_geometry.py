"""
Django-free port of the relational (``along``) door geometry.

This is a faithful, line-for-line port of
``src/components/domain/encounter/doors/doorNormalizer.ts`` (Phase 21), kept in
snake_case so reviewers can diff the two. It exists so the Phase 37 converter
can turn each ``along`` door into a fixed position without Node (the app image
holds no Node). The TypeScript behavior that decides results is preserved:

- the longest merged shared run wins, ties resolved by a stable sort
  (encounter order);
- rect rooms count unit edges, and an edge seen exactly once is exterior;
- the exterior polyline is built by the same greedy walk, in dict insertion
  order (the JavaScript ``Map`` order);
- circles are 64-gons;
- negative zero is formatted as positive zero in the merge-group key.

Stdlib only: no Django import, so ``tools/svg_to_map.py`` can import it too.
"""
import math
from typing import NamedTuple, Optional, Sequence

EPS = 1e-6


class Seg(NamedTuple):
    """A line segment from point ``a`` to point ``b`` (each an ``(x, y)`` tuple)."""
    a: tuple
    b: tuple


class DoorGeometryError(ValueError):
    """An along door could not be resolved; the message names the door."""


class ResolvedAlong(NamedTuple):
    """Result of :func:`resolve_along`: door centre, angle and the wall it lies on."""
    x: float
    y: float
    angle: float
    wall: tuple


class ProjectResult(NamedTuple):
    t: float
    perp_dist: float


# -----------------------------------------------------------------------------
# Geometry primitives (doorNormalizer.ts lines 53-159)
# -----------------------------------------------------------------------------

def _distance(a, b):
    """``distance`` — Euclidean distance between two points."""
    return math.hypot(b[0] - a[0], b[1] - a[1])


def seg_length(s: Seg) -> float:
    """``segmentLength``."""
    return _distance(s.a, s.b)


def seg_dir(s: Seg) -> tuple:
    """``segDir`` — unit direction vector, or the zero vector under EPS."""
    dx = s.b[0] - s.a[0]
    dy = s.b[1] - s.a[1]
    length = math.hypot(dx, dy)
    if length < EPS:
        return (0.0, 0.0)
    return (dx / length, dy / length)


def normal_angle_deg(s: Seg) -> float:
    """``normalAngleDeg`` — 0 for a horizontal edge, 90 for a vertical edge,
    otherwise the edge angle plus 90 normalised into (-180, 180]."""
    dx = s.b[0] - s.a[0]
    dy = s.b[1] - s.a[1]
    if abs(dy) < EPS:
        return 0
    if abs(dx) < EPS:
        return 90
    edge_angle = math.atan2(dy, dx) * 180 / math.pi
    n = edge_angle + 90
    while n > 180:
        n -= 360
    while n <= -180:
        n += 360
    return n


def point_along(s: Seg, t: float) -> tuple:
    """``pointAlong`` — linear interpolation of fraction ``t`` along ``s``."""
    return (
        s.a[0] + (s.b[0] - s.a[0]) * t,
        s.a[1] + (s.b[1] - s.a[1]) * t,
    )


def cross3(a, b, c) -> float:
    """``cross3`` — cross product (b - a) x (c - a)."""
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def is_collinear(p, s: Seg) -> bool:
    """``isCollinear`` — is ``p`` collinear with ``s`` within epsilon."""
    return abs(cross3(s.a, s.b, p)) < EPS * max(1, seg_length(s))


def project_onto_seg(p, s: Seg) -> ProjectResult:
    """``projectOntoSeg`` — parameter ``t`` clamped to [0, 1] and the perpendicular
    distance from ``p`` to the clamped projection."""
    dx = s.b[0] - s.a[0]
    dy = s.b[1] - s.a[1]
    len2 = dx * dx + dy * dy
    if len2 < EPS * EPS:
        return ProjectResult(0, _distance(p, s.a))
    t_raw = ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / len2
    t = max(0, min(1, t_raw))
    proj = point_along(s, t)
    return ProjectResult(t, _distance(p, proj))


def segment_overlap(a: Seg, b: Seg) -> Optional[Seg]:
    """``segmentOverlap`` — the overlapping sub-segment of two collinear segments,
    in the orientation of ``a``, or None."""
    if not is_collinear(b.a, a) or not is_collinear(b.b, a):
        return None
    d = seg_dir(a)
    if d[0] == 0 and d[1] == 0:
        return None
    length = seg_length(a)
    t_a0 = 0
    t_a1 = length
    t_b0 = (b.a[0] - a.a[0]) * d[0] + (b.a[1] - a.a[1]) * d[1]
    t_b1 = (b.b[0] - a.a[0]) * d[0] + (b.b[1] - a.a[1]) * d[1]
    t_bmin = min(t_b0, t_b1)
    t_bmax = max(t_b0, t_b1)
    t_start = max(t_a0, t_bmin)
    t_end = min(t_a1, t_bmax)
    if t_end - t_start < EPS:
        return None
    return Seg(
        (a.a[0] + d[0] * t_start, a.a[1] + d[1] * t_start),
        (a.a[0] + d[0] * t_end, a.a[1] + d[1] * t_end),
    )


# -----------------------------------------------------------------------------
# Boundary segment extraction per room shape (doorNormalizer.ts lines 165-252)
# -----------------------------------------------------------------------------

def rect_room_boundary(rects) -> list:
    """``rectRoomBoundary`` — exterior unit-length edges of a rect-only room.

    A unit edge seen exactly once across all rects is exterior. The counts dict
    iterates in insertion order, matching the JavaScript ``Map`` order the
    greedy exterior walk and the stable longest-run sort depend on.
    """
    counts = {}
    for r in rects or []:
        x, y, w, h = r['x'], r['y'], r['w'], r['h']
        cx = x
        while cx < x + w:
            for key in (('H', cx, y), ('H', cx, y + h)):
                counts[key] = counts.get(key, 0) + 1
            cx += 1
        cy = y
        while cy < y + h:
            for key in (('V', x, cy), ('V', x + w, cy)):
                counts[key] = counts.get(key, 0) + 1
            cy += 1
    segs = []
    for (orient, kx, ky), n in counts.items():
        if n != 1:
            continue
        # The TypeScript round-trips the key through a string and parseInt.
        gx = int(kx)
        gy = int(ky)
        if orient == 'H':
            segs.append(Seg((gx, gy), (gx + 1, gy)))
        else:
            segs.append(Seg((gx, gy), (gx, gy + 1)))
    return segs


def polygon_room_boundary(polygon) -> list:
    """``polygonRoomBoundary`` — each edge of the vertex loop is a segment."""
    segs = []
    n = len(polygon)
    for i in range(n):
        x1, y1 = polygon[i]
        x2, y2 = polygon[(i + 1) % n]
        segs.append(Seg((x1, y1), (x2, y2)))
    return segs


def circle_room_boundary(circle) -> list:
    """``circleRoomBoundary`` — a circle is approximated as a 64-gon."""
    n = 64
    cx, cy, r = circle['cx'], circle['cy'], circle['r']
    segs = []
    for i in range(n):
        a1 = (i / n) * math.pi * 2
        a2 = ((i + 1) / n) * math.pi * 2
        segs.append(Seg(
            (cx + r * math.cos(a1), cy + r * math.sin(a1)),
            (cx + r * math.cos(a2), cy + r * math.sin(a2)),
        ))
    return segs


def room_boundary(room) -> list:
    """``roomBoundary`` — dispatch by room shape in the TypeScript order: polygon
    (outer edges then hole edges), then circle, then rects. A room that has a
    polygon never falls through to its rects."""
    polygon = room.get('polygon')
    if polygon and len(polygon) > 0:
        outer = polygon_room_boundary(polygon)
        holes = []
        for hole in room.get('holes') or []:
            holes.extend(polygon_room_boundary(hole))
        return outer + holes
    if room.get('circle'):
        return circle_room_boundary(room['circle'])
    return rect_room_boundary(room.get('rects') or [])


# -----------------------------------------------------------------------------
# Shared-edge resolution (doorNormalizer.ts lines 258-347)
# -----------------------------------------------------------------------------

def _fmt8(value: float) -> str:
    # JavaScript toFixed(8) prints negative zero as 0.00000000; Python prints
    # -0.00000000. Adding 0.0 turns -0.0 into 0.0 without touching other values.
    return f"{value + 0.0:.8f}"


def merge_collinear_adjacent(segs: Sequence[Seg]) -> list:
    """``mergeCollinearAdjacent`` — join collinear segments that share an endpoint
    within epsilon, returning the maximal connected runs."""
    groups = {}
    for s in segs:
        dx, dy = seg_dir(s)
        if dx < -EPS or (abs(dx) < EPS and dy < -EPS):
            ndx, ndy = -dx, -dy
        else:
            ndx, ndy = dx, dy
        nx = -ndy
        ny = ndx
        offset = nx * s.a[0] + ny * s.a[1]
        key = f"{_fmt8(ndx)}|{_fmt8(ndy)}|{_fmt8(offset)}"
        groups.setdefault(key, []).append(s)
    out = []
    for group in groups.values():
        if not group:
            continue
        dx, dy = seg_dir(group[0])
        origin = group[0].a
        intervals = []
        for s in group:
            t_a = (s.a[0] - origin[0]) * dx + (s.a[1] - origin[1]) * dy
            t_b = (s.b[0] - origin[0]) * dx + (s.b[1] - origin[1]) * dy
            intervals.append([min(t_a, t_b), max(t_a, t_b)])
        intervals.sort(key=lambda iv: iv[0])
        merged = []
        for iv in intervals:
            if not merged or iv[0] - merged[-1][1] > EPS:
                merged.append([iv[0], iv[1]])
            else:
                merged[-1][1] = max(merged[-1][1], iv[1])
        for t0, t1 in merged:
            out.append(Seg(
                (origin[0] + dx * t0, origin[1] + dy * t0),
                (origin[0] + dx * t1, origin[1] + dy * t1),
            ))
    return out


def find_all_shared_edges(room_a, room_b) -> list:
    """``findAllSharedEdges`` — every maximal connected shared-edge run."""
    a_boundary = room_boundary(room_a)
    b_boundary = room_boundary(room_b)
    overlaps = []
    for sa in a_boundary:
        for sb in b_boundary:
            ov = segment_overlap(sa, sb)
            if ov is not None and seg_length(ov) > EPS:
                overlaps.append(ov)
    if not overlaps:
        return []
    return merge_collinear_adjacent(overlaps)


def find_shared_edge(room_a, room_b) -> Optional[Seg]:
    """``findSharedEdge`` — the longest shared run, or None. ``sorted`` is stable
    (also with ``reverse=True``), so equal lengths keep encounter order exactly
    as the stable JavaScript sort does."""
    runs = find_all_shared_edges(room_a, room_b)
    if not runs:
        return None
    return sorted(runs, key=seg_length, reverse=True)[0]


# -----------------------------------------------------------------------------
# Exterior polyline (doorNormalizer.ts lines 349-436)
# -----------------------------------------------------------------------------

def _approx_eq(a: float, b: float, eps: float = EPS) -> bool:
    return abs(a - b) < eps


def exterior_polyline(room) -> list:
    """``exteriorPolyline`` — the room's full exterior boundary as a point list.

    Polygon: the vertices plus the first vertex repeated. Circle: the 64-gon
    points. Rects: a greedy walk over the exterior unit edges, starting at the
    first edge and extending the tail by the first unused edge whose start or
    end equals the tail within EPS.
    """
    polygon = room.get('polygon')
    if polygon and len(polygon) > 0:
        pts = [(x, y) for x, y in polygon]
        pts.append(pts[0])
        return pts
    if room.get('circle'):
        segs = circle_room_boundary(room['circle'])
        pts = [segs[0].a]
        for s in segs:
            pts.append(s.b)
        return pts
    segs = rect_room_boundary(room.get('rects') or [])
    if not segs:
        return []
    used = [False] * len(segs)
    pts = [segs[0].a, segs[0].b]
    used[0] = True
    progress = True
    while progress:
        progress = False
        tail = pts[-1]
        for i, s in enumerate(segs):
            if used[i]:
                continue
            if _approx_eq(s.a[0], tail[0]) and _approx_eq(s.a[1], tail[1]):
                pts.append(s.b)
                used[i] = True
                progress = True
                break
            if _approx_eq(s.b[0], tail[0]) and _approx_eq(s.b[1], tail[1]):
                pts.append(s.a)
                used[i] = True
                progress = True
                break
    return pts


def polyline_length(pts) -> float:
    """``polylineLength`` — total arc length of a polyline."""
    total = 0.0
    for i in range(len(pts) - 1):
        total += _distance(pts[i], pts[i + 1])
    return total


def polyline_point_at(pts, t: float):
    """``polylinePointAt`` — walk a polyline by fractional arc length ``t`` in
    [0, 1]; returns ``(point, segment)`` or None when it has no length."""
    if len(pts) < 2:
        return None
    total = 0.0
    lens = []
    for i in range(len(pts) - 1):
        length = _distance(pts[i], pts[i + 1])
        lens.append(length)
        total += length
    if total < EPS:
        return None
    target = t * total
    acc = 0.0
    for i, length in enumerate(lens):
        nxt = acc + length
        if target <= nxt + EPS:
            local = 0 if length < EPS else (target - acc) / length
            seg = Seg(pts[i], pts[i + 1])
            return point_along(seg, local), seg
        acc = nxt
    # Numerical drift past 1.0: clamp to the last segment's end point.
    return pts[-1], Seg(pts[-2], pts[-1])


# -----------------------------------------------------------------------------
# Resolution (doorNormalizer.ts lines 511-556, 647-668)
# -----------------------------------------------------------------------------

def validate_along_fits(label: str, along: float, width: float, edge_len: float) -> None:
    """``validateAlongFits`` — width and ``along`` must fit inside the edge."""
    if width > edge_len + EPS:
        raise DoorGeometryError(
            f"{label}: door width {width} exceeds shared edge length {edge_len}"
        )
    half_frac = width / (2 * edge_len)
    if along < half_frac - EPS or along > 1 - half_frac + EPS:
        raise DoorGeometryError(
            f"{label}: door 'along' value {along} places door off the shared edge "
            f"(edge length {edge_len}, width {width})"
        )


def resolve_along(door, rooms_by_id, label: str) -> ResolvedAlong:
    """``resolveBRel`` — resolve an ``along`` door to its centre point and angle.

    ``door`` is the authored mapping (``rooms``, ``along``, optional ``width``),
    ``rooms_by_id`` maps room id to room mapping, ``label`` names the door in
    every error. Raises :class:`DoorGeometryError` instead of skipping silently.
    """
    room_ids = door.get('rooms') or []
    if len(room_ids) not in (1, 2):
        raise DoorGeometryError(f"{label}: door needs one or two rooms, got {room_ids!r}")
    rooms = []
    for room_id in room_ids:
        room = rooms_by_id.get(room_id)
        if room is None:
            raise DoorGeometryError(f"{label}: door references unknown room '{room_id}'")
        rooms.append(room)
    width = door.get('width')
    if width is None:
        width = 1
    if width <= 0:
        raise DoorGeometryError(f"{label}: door width {width} must be > 0")
    along = door.get('along')
    if along is None:
        raise DoorGeometryError(f"{label}: door has no 'along' value")

    if len(rooms) == 1:
        # Exterior: walk the room's full exterior boundary by arc length.
        polyline = exterior_polyline(rooms[0])
        edge_len = polyline_length(polyline)
        if edge_len < EPS:
            raise DoorGeometryError(
                f"{label}: room '{room_ids[0]}' has no exterior boundary"
            )
        validate_along_fits(label, along, width, edge_len)
        at = polyline_point_at(polyline, along)
        if at is None:
            raise DoorGeometryError(
                f"{label}: failed to resolve door position on exterior boundary "
                f"of '{room_ids[0]}'"
            )
        (x, y), seg = at
        wall = tuple(Seg(polyline[i], polyline[i + 1]) for i in range(len(polyline) - 1))
        return ResolvedAlong(x, y, normal_angle_deg(seg), wall)

    shared = find_shared_edge(rooms[0], rooms[1])
    if shared is None:
        raise DoorGeometryError(
            f"{label}: rooms '{room_ids[0]}' and '{room_ids[1]}' share no boundary"
        )
    validate_along_fits(label, along, width, seg_length(shared))
    x, y = point_along(shared, along)
    return ResolvedAlong(x, y, normal_angle_deg(shared), (shared,))


# -----------------------------------------------------------------------------
# D-16 snap (Phase 37 context, as amended 2026-12-02)
# -----------------------------------------------------------------------------

# The on-wall tolerance a position door must satisfy: resolveBPos accepts a door
# whose perpendicular distance to a shared run is at most EPS * 100.
ON_WALL_TOLERANCE = EPS * 100


class SnapResult(NamedTuple):
    """Result of :func:`snap_to_wall`.

    ``decimals`` is the decimal count the returned coordinates were rounded to
    (2 for the quarter-cell snap, 3 to 6 for the fallback, 6 for the guard
    return). A writer formats ``x`` and ``y`` at this precision and the on-wall
    guarantee still holds, because formatting never changes the values.
    """
    x: float
    y: float
    snapped: bool
    decimals: int


def distance_to_wall(point, wall) -> float:
    """Minimum perpendicular distance from ``point`` to any segment of ``wall``,
    with the projection clamped so a point beyond a segment end measures its
    distance to the end point."""
    return min(project_onto_seg(point, s).perp_dist for s in wall)


def snap_to_wall(x: float, y: float, wall) -> SnapResult:
    """Round a door centre to the 0.25 cell when that keeps it on the wall.

    Candidate is ``(round(x * 4) / 4, round(y * 4) / 4)`` (the call
    ``tools/svg_to_map.py`` uses), accepted with ``snapped=True, decimals=2``
    when it lies within 1e-4 of the wall. Otherwise keep the fewest decimals
    from 3 up to 6 that stay within 1e-4 (``snapped=False``). If no count
    qualifies, which needs an input that was itself off the wall, return the
    inputs unchanged with ``decimals=6`` so the caller's verification reports
    the door at its real position.
    """
    qx = round(x * 4) / 4
    qy = round(y * 4) / 4
    if distance_to_wall((qx, qy), wall) <= ON_WALL_TOLERANCE:
        return SnapResult(qx, qy, True, 2)
    for decimals in (3, 4, 5, 6):
        rx = round(x, decimals)
        ry = round(y, decimals)
        if distance_to_wall((rx, ry), wall) <= ON_WALL_TOLERANCE:
            return SnapResult(rx, ry, False, decimals)
    return SnapResult(x, y, False, 6)
