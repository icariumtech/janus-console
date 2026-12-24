"""
shapes.py - the pure forward and inverse rules between YAML geometry values and the
loops Blender draws.

Pure Python, stdlib only, no `bpy` import: loads under plain `python3`, so the rules are
tested in git on any machine.

Forward (values -> loops): `loops_for(kind, values)`.
Inverse (raw geometry -> values): `values_from_raw(kind, baseline, raw)` returns a `Shape`.

Value shapes (one dict per owned item):
    rect          {x, y, w, h, chamfer}            chamfer is 0 when absent
    polygon       {polygon: [[x, y], ...], holes: [[[x, y], ...], ...]}
    circle        {cx, cy, r}
    hull_polygon  {polygon: [[x, y], ...]}
    door          {x, y, angle, width}             grid units, degrees in the grid convention

Raw geometry: for the mesh kinds `{outers: [loop, ...], holes: [loop, ...]}` with each loop
a list of [x, y] in grid coordinates (the ship's unrotated frame).
"""

import copy
import math
from typing import NamedTuple

CIRCLE_SEGS = 48
DECIMALS = 3
LOOP_TOL = 1e-3
MAX_LOOP_POINTS = 10000

SHAPE_KINDS = ('rect', 'polygon', 'circle', 'hull_polygon', 'door')


class ShapeError(ValueError):
    """Geometry that cannot be one room outline; the message says what to do."""


class Shape(NamedTuple):
    kind: str
    values: dict


class RoomShape(NamedTuple):
    kind: str          # 'rects' (values: one rect dict per piece) or 'polygon' (values: one polygon dict)
    values: object


# ---------------------------------------------------------------- numbers
def quantise(value):
    """Round to 3 decimals; never returns a negative zero."""
    r = round(float(value), DECIMALS)
    return 0.0 if r == 0 else r


def format_number(value):
    """Render a quantised number without trailing zeros (24, 24.5, 24.125)."""
    q = quantise(value)
    if q == int(q):
        return str(int(q))
    return f'{q:.{DECIMALS}f}'.rstrip('0').rstrip('.')


# ---------------------------------------------------------------- loops
def clean_loop(pts):
    """Drop a repeated closing vertex and consecutive duplicates."""
    out = []
    for p in pts:
        p = (float(p[0]), float(p[1]))
        if not out or (abs(out[-1][0] - p[0]) > 1e-9 or abs(out[-1][1] - p[1]) > 1e-9):
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-9 and abs(out[0][1] - out[-1][1]) < 1e-9:
        out.pop()
    return out


def rect_loop(r):
    x, y, w, h = r['x'], r['y'], r['w'], r['h']
    c = min(r.get('chamfer', 0) or 0, w / 2, h / 2)
    if c <= 0:
        return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    return [(x + c, y), (x + w - c, y), (x + w, y + c), (x + w, y + h - c),
            (x + w - c, y + h), (x + c, y + h), (x, y + h - c), (x, y + c)]


def circle_loop(c):
    return [(c['cx'] + c['r'] * math.cos(2 * math.pi * i / CIRCLE_SEGS),
             c['cy'] + c['r'] * math.sin(2 * math.pi * i / CIRCLE_SEGS)) for i in range(CIRCLE_SEGS)]


def _checked_loop(loop):
    """Validate one raw loop and return it as a cleaned list of float (x, y) tuples (T-43-01)."""
    try:
        n = len(loop)
    except TypeError:
        raise ShapeError('an outline is not a list of points; re-export the object from Blender') from None
    if n > MAX_LOOP_POINTS:
        raise ShapeError(f'an outline has {n} points, more than the {MAX_LOOP_POINTS} allowed; '
                         'simplify or decimate it in Blender')
    pts = []
    for p in loop:
        try:
            x, y = float(p[0]), float(p[1])
        except (TypeError, ValueError, IndexError):
            raise ShapeError('an outline has a point that is not an [x, y] pair; re-export the object from Blender') from None
        if not (math.isfinite(x) and math.isfinite(y)):
            raise ShapeError('an outline has a non-finite coordinate (nan or inf); '
                             'check for a zero scale or an unapplied modifier and fix the vertex')
        pts.append((x, y))
    pts = clean_loop(pts)
    if len(pts) < 3:
        raise ShapeError(f'an outline has {len(pts)} distinct points; a room outline needs at least 3, '
                         'so restore the floor face')
    return pts


def _bbox(loop):
    xs = [p[0] for p in loop]
    ys = [p[1] for p in loop]
    return min(xs), min(ys), max(xs), max(ys)


def _near(a, b, tol=LOOP_TOL):
    return abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol


# ---------------------------------------------------------------- loop comparison and alignment
_COLLINEAR_EPS = 1e-6


def _signed_area(loop):
    n = len(loop)
    return sum(loop[i - 1][0] * loop[i][1] - loop[i][0] * loop[i - 1][1] for i in range(n)) / 2


def _simplify(loop):
    """Drop points whose cross product with their neighbours is below 1e-6 (collinear points)."""
    n = len(loop)
    out = []
    for i in range(n):
        a, b, c = loop[i - 1], loop[i], loop[(i + 1) % n]
        if abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > _COLLINEAR_EPS:
            out.append(b)
    return out


def loops_equivalent(a, b, tol=LOOP_TOL):
    """Cyclic equality of two loops up to start vertex, direction and collinear points."""
    a = _simplify(clean_loop(a))
    b = _simplify(clean_loop(b))
    if len(a) != len(b):
        return False
    n = len(a)
    if n == 0:
        return True
    for j in range(n):
        if not _near(a[0], b[j], tol):
            continue
        for step in (1, -1):
            if all(_near(a[i], b[(j + step * i) % n], tol) for i in range(n)):
                return True
    return False


def align_loop(loop, baseline_loop):
    """Match the baseline's orientation and start vertex, then quantise.

    Flips the loop when its signed area sign differs from the baseline's, then rotates so
    the vertex nearest `baseline_loop[0]` comes first. Returns a list of [x, y] lists.
    """
    pts = clean_loop(loop)
    base = clean_loop(baseline_loop)
    if base and (_signed_area(pts) < 0) != (_signed_area(base) < 0):
        pts = list(reversed(pts))
    if base:
        ref = base[0]
        k = min(range(len(pts)), key=lambda i: (pts[i][0] - ref[0]) ** 2 + (pts[i][1] - ref[1]) ** 2)
        pts = pts[k:] + pts[:k]
    return [[quantise(x), quantise(y)] for x, y in pts]


def _centroid(loop):
    return (sum(p[0] for p in loop) / len(loop), sum(p[1] for p in loop) / len(loop))


def _match_loops(refs, news):
    """One-to-one match by nearest centroid. Returns {ref index: new index}."""
    rc = [_centroid(r) for r in refs]
    nc = [_centroid(n) for n in news]
    cand = sorted(((rc[i][0] - nc[j][0]) ** 2 + (rc[i][1] - nc[j][1]) ** 2, i, j)
                  for i in range(len(refs)) for j in range(len(news)))
    used_r, used_n, pairs = set(), set(), {}
    for _, i, j in cand:
        if i in used_r or j in used_n:
            continue
        used_r.add(i)
        used_n.add(j)
        pairs[i] = j
    return pairs


def _holes_equivalent(a, b):
    a = [clean_loop(h) for h in (a or [])]
    b = [clean_loop(h) for h in (b or [])]
    if len(a) != len(b):
        return False
    pairs = _match_loops(a, b)
    return all(loops_equivalent(a[i], b[j]) for i, j in pairs.items())


# ---------------------------------------------------------------- comparing values
_SCALAR_FIELDS = {
    'rect': ('x', 'y', 'w', 'h', 'chamfer'),
    'circle': ('cx', 'cy', 'r'),
    'door': ('x', 'y', 'angle', 'width'),
}


def _field(kind, values, name):
    v = values.get(name)
    if v is None:
        v = 1 if (kind == 'door' and name == 'width') else 0
    return quantise(v)


def same_values(kind, a, b):
    """True when every field agrees after quantisation (polygons: loops_equivalent)."""
    if kind in _SCALAR_FIELDS:
        return all(_field(kind, a, f) == _field(kind, b, f) for f in _SCALAR_FIELDS[kind])
    if kind == 'polygon':
        return (loops_equivalent(a['polygon'], b['polygon'])
                and _holes_equivalent(a.get('holes'), b.get('holes')))
    if kind == 'hull_polygon':
        return loops_equivalent(a['polygon'], b['polygon'])
    raise ShapeError(f'same_values does not support kind {kind!r}')


# ---------------------------------------------------------------- forward
def loops_for(kind, values):
    """Forward direction: YAML values -> {outers: [loop], holes: [loop]}."""
    if kind == 'rect':
        return {'outers': [rect_loop(values)], 'holes': []}
    if kind == 'circle':
        return {'outers': [circle_loop(values)], 'holes': []}
    if kind == 'polygon':
        return {'outers': [clean_loop(values['polygon'])],
                'holes': [clean_loop(h) for h in (values.get('holes') or [])]}
    if kind == 'hull_polygon':
        return {'outers': [clean_loop(values['polygon'])], 'holes': []}
    raise ShapeError(f'loops_for does not support kind {kind!r}')


# ---------------------------------------------------------------- inverse
def _raw_loops(raw):
    """The one outer loop and the hole loops of a raw mesh object, each validated."""
    outers = raw.get('outers') or []
    if not outers:
        raise ShapeError('the object has no floor face, so no outline was found; '
                         'model a flat top face on it, or restore it from the last import')
    if len(outers) > 1:
        raise ShapeError(f'the object has {len(outers)} separate outer outlines; a room is one connected '
                         'outline, so join them in Blender or add the separate area as its own room in deckplan.yaml')
    return _checked_loop(outers[0]), [_checked_loop(h) for h in (raw.get('holes') or [])]


def _orient_new_hole(loop, positive):
    pts = list(loop)
    if (_signed_area(pts) >= 0) != positive:
        pts.reverse()
    k = min(range(len(pts)), key=lambda i: (pts[i][1], pts[i][0]))
    pts = pts[k:] + pts[:k]
    return [[quantise(x), quantise(y)] for x, y in pts]


def polygon_shape(raw, reference_loop, reference_holes=None):
    """A polygon room as drawn, aligned to the old outline so the YAML diff stays small.

    The outer loop and each matched hole keep their old values when still equivalent to
    them; otherwise they take the old orientation and start vertex. Holes are matched to
    the old holes by nearest centroid; a new hole is appended, an unmatched old hole is
    dropped. Returns Shape('polygon', {polygon, holes}).
    """
    outer, holes = _raw_loops(raw)
    ref = clean_loop(reference_loop)
    if loops_equivalent(outer, ref):
        polygon = [[p[0], p[1]] for p in reference_loop]
    else:
        polygon = align_loop(outer, ref)
    ref_raw = list(reference_holes or [])
    ref_holes = [clean_loop(h) for h in ref_raw]
    pairs = _match_loops(ref_holes, holes)
    out_holes = []
    for i in sorted(pairs):
        new = holes[pairs[i]]
        if loops_equivalent(new, ref_holes[i]):
            out_holes.append([[p[0], p[1]] for p in ref_raw[i]])
        else:
            out_holes.append(align_loop(new, ref_holes[i]))
    matched = set(pairs.values())
    positive = _signed_area(polygon) >= 0
    for j, new in enumerate(holes):
        if j not in matched:
            out_holes.append(_orient_new_hole(new, positive))
    return Shape('polygon', {'polygon': polygon, 'holes': out_holes})


def _rect_values(x0, y0, x1, y1, chamfer=0):
    return {'x': quantise(x0), 'y': quantise(y0), 'w': quantise(x1 - x0),
            'h': quantise(y1 - y0), 'chamfer': quantise(chamfer)}


def _is_plain_box(loop, box):
    x0, y0, x1, y1 = box
    if len(loop) != 4 or x1 - x0 <= LOOP_TOL or y1 - y0 <= LOOP_TOL:
        return False
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return all(any(_near(p, c) for p in loop) for c in corners)


def _chamfer_fit(loop, box):
    """The chamfer c when the loop is rect_loop of its bounding box with c, else None."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    if len(_simplify(loop)) != 8 or w <= LOOP_TOL or h <= LOOP_TOL:
        return None
    legs = [p[0] - x0 for p in loop if abs(p[1] - y0) <= LOOP_TOL and p[0] - x0 > LOOP_TOL]
    if not legs:
        return None
    c = min(legs)
    if c > min(w, h) / 2 + LOOP_TOL:
        return None
    c = quantise(c)
    candidate = rect_loop({'x': x0, 'y': y0, 'w': w, 'h': h, 'chamfer': c})
    return c if loops_equivalent(loop, candidate) else None


def _rect_from_raw(baseline, raw):
    outer, holes = _raw_loops(raw)
    ref = rect_loop(baseline)
    if not holes:
        if loops_equivalent(outer, ref):
            return Shape('rect', dict(baseline))
        box = _bbox(outer)
        if _is_plain_box(outer, box):
            return Shape('rect', _rect_values(*box))
        c = _chamfer_fit(outer, box)
        if c is not None:
            return Shape('rect', _rect_values(*box, c))
    return polygon_shape(raw, ref)


def _circle_from_raw(baseline, raw):
    outer, holes = _raw_loops(raw)
    ref = circle_loop(baseline)
    if not holes:
        if loops_equivalent(outer, ref):
            return Shape('circle', dict(baseline))
        x0, y0, x1, y1 = _bbox(outer)
        if abs((x1 - x0) - (y1 - y0)) <= LOOP_TOL and x1 - x0 > LOOP_TOL:
            fit = {'cx': (x0 + x1) / 2, 'cy': (y0 + y1) / 2, 'r': (x1 - x0) / 2}
            if loops_equivalent(outer, circle_loop(fit)):
                return Shape('circle', {k: quantise(v) for k, v in fit.items()})
    return polygon_shape(raw, ref)


def _polygon_from_raw(baseline, raw):
    outer, holes = _raw_loops(raw)
    ref = baseline['polygon']
    ref_holes = baseline.get('holes') or []
    if loops_equivalent(outer, ref) and _holes_equivalent(ref_holes, holes):
        return Shape('polygon', copy.deepcopy(baseline))
    return polygon_shape(raw, ref, ref_holes)


def _hull_from_raw(baseline, raw):
    outer, holes = _raw_loops(raw)
    if holes:
        raise ShapeError('a hull outline has no holes, but this object has a hole loop; remove the hole loop here '
                         '(hull holes are separate objects, edit that one instead)')
    ref = baseline['polygon']
    if loops_equivalent(outer, ref):
        return Shape('hull_polygon', copy.deepcopy(baseline))
    return Shape('hull_polygon', {'polygon': align_loop(outer, ref)})


def values_from_raw(kind, baseline, raw):
    """Inverse direction: raw geometry -> Shape(kind, values).

    A reshape is never refused: the result is the same kind with new numbers, or (for a
    room object that no longer fits its kind) a 'polygon'. Only geometry that cannot be one
    outline raises ShapeError.
    """
    if kind == 'rect':
        return _rect_from_raw(baseline, raw)
    if kind == 'circle':
        return _circle_from_raw(baseline, raw)
    if kind == 'polygon':
        return _polygon_from_raw(baseline, raw)
    if kind == 'hull_polygon':
        return _hull_from_raw(baseline, raw)
    raise ShapeError(f'values_from_raw does not support kind {kind!r} yet')
