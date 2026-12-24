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
    """True when every field agrees after quantisation."""
    if kind not in _SCALAR_FIELDS:
        raise ShapeError(f'same_values does not support kind {kind!r}')
    return all(_field(kind, a, f) == _field(kind, b, f) for f in _SCALAR_FIELDS[kind])


# ---------------------------------------------------------------- forward
def loops_for(kind, values):
    """Forward direction: YAML values -> {outers: [loop], holes: [loop]}."""
    if kind == 'rect':
        return {'outers': [rect_loop(values)], 'holes': []}
    raise ShapeError(f'loops_for does not support kind {kind!r} yet')


# ---------------------------------------------------------------- inverse
def _rect_values(x0, y0, x1, y1, chamfer=0):
    return {'x': quantise(x0), 'y': quantise(y0), 'w': quantise(x1 - x0),
            'h': quantise(y1 - y0), 'chamfer': quantise(chamfer)}


def _is_plain_box(loop, box):
    x0, y0, x1, y1 = box
    if len(loop) != 4 or x1 - x0 <= LOOP_TOL or y1 - y0 <= LOOP_TOL:
        return False
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return all(any(_near(p, c) for p in loop) for c in corners)


def _rect_from_raw(baseline, raw):
    outers = raw.get('outers') or []
    holes = raw.get('holes') or []
    if len(outers) != 1:
        raise ShapeError('not yet supported')
    loop = _checked_loop(outers[0])
    for hole in holes:
        _checked_loop(hole)
    box = _bbox(loop)
    if not holes and _is_plain_box(loop, box):
        return Shape('rect', _rect_values(*box))
    raise ShapeError('not yet supported')


def values_from_raw(kind, baseline, raw):
    """Inverse direction: raw geometry -> Shape(kind, values)."""
    if kind == 'rect':
        return _rect_from_raw(baseline, raw)
    raise ShapeError(f'values_from_raw does not support kind {kind!r} yet')
