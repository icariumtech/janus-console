"""
scene_fixture.py - the Python mirror of the normalised ship JSON that deckplan_to_json.mjs writes.

The Blender importer reads two host-written files: `<slug>.json` (the normalised ship: bounds, hull,
decks, overrides, warnings; written by Node in production) and `<slug>.owned.json` (the snapshot from
deckplan_splice.py). The Blender tests have no Node, so this module builds the same JSON from a fixture
ship directory with PyYAML (the same keys as the .mjs), plus a `door_errors` list the importer refuses on.
Test infrastructure only; no bpy.
"""

import json
import math
import os
import sys

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import deckplan_splice  # noqa: E402
import ship_validate  # noqa: E402


def _normalise_hull(hull):
    """The NormalizedHull of hullNormalizer.ts: polygon first, then polygons; None when nothing survives."""
    if not isinstance(hull, dict):
        return None
    polygons = []
    if hull.get('polygon'):
        polygons.append(hull['polygon'])
    polygons.extend(hull.get('polygons') or [])
    holes = list(hull.get('holes') or [])
    if not polygons and not holes:
        return None
    return {'polygons': polygons, 'holes': holes}


def _room(raw, deck_id, warnings):
    room = {'id': raw['id'], 'name': raw.get('name', ''), 'type': raw.get('type', 'room')}
    if raw.get('polygon'):
        room.update(shape='polygon', polygon=raw['polygon'], holes=raw.get('holes') or [])
    elif raw.get('circle'):
        room.update(shape='circle', circle=raw['circle'])
    elif raw.get('rects'):
        room['shape'] = 'rects'
        room['rects'] = [{'x': r['x'], 'y': r['y'], 'w': r['w'], 'h': r['h'], 'chamfer': r.get('chamfer', 0)}
                         for r in raw['rects']]
    else:
        warnings.append(f"{deck_id}/{raw['id']}: no shape (rects|polygon|circle), skipped")
        return None
    return room


def _door(raw):
    pos = raw.get('position') or {}
    return {'id': raw['id'], 'x': pos.get('x', 0), 'y': pos.get('y', 0), 'angle': pos.get('angle', 0),
            'width': raw.get('width', 1), 'rooms': [r for r in (raw.get('rooms') or []) if r],
            'type': raw.get('type', 'standard'), 'status': raw.get('status', 'CLOSED')}


# ---------------------------------------------------------------- door placement (normalizeDoorsLenient)
# A port of the geometry rule of src/components/domain/encounter/doors/doorNormalizer.ts that the real converter
# applies: a door that does not lie on a wall its rooms share is dropped, and of two overlapping doors the later
# one is dropped. `build_scene_json(..., place_doors=True)` applies it; the default keeps every authored door so
# the importer tests can use fixtures whose doors do not sit on their walls. test_ship_sh.py proves the port equals
# the Node output on the fixtures and on a real ship (D-06).

_EPS = 1e-6


class _DoorRefused(Exception):
    """The Python name of DoorNormalizationError: the door cannot be placed."""


def _seg_len(s):
    return math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1])


def _seg_dir(s):
    dx, dy = s[1][0] - s[0][0], s[1][1] - s[0][1]
    length = math.hypot(dx, dy)
    if length < _EPS:
        return (0.0, 0.0)
    return (dx / length, dy / length)


def _is_collinear(p, s):
    cross = (s[1][0] - s[0][0]) * (p[1] - s[0][1]) - (s[1][1] - s[0][1]) * (p[0] - s[0][0])
    return abs(cross) < _EPS * max(1.0, _seg_len(s))


def _project(p, s):
    """(t clamped to [0, 1], perpendicular distance) of point p on segment s."""
    dx, dy = s[1][0] - s[0][0], s[1][1] - s[0][1]
    len2 = dx * dx + dy * dy
    if len2 < _EPS * _EPS:
        return 0.0, math.hypot(p[0] - s[0][0], p[1] - s[0][1])
    t = max(0.0, min(1.0, ((p[0] - s[0][0]) * dx + (p[1] - s[0][1]) * dy) / len2))
    q = (s[0][0] + dx * t, s[0][1] + dy * t)
    return t, math.hypot(p[0] - q[0], p[1] - q[1])


def _segment_overlap(a, b):
    if not _is_collinear(b[0], a) or not _is_collinear(b[1], a):
        return None
    d = _seg_dir(a)
    if d[0] == 0 and d[1] == 0:
        return None
    length = _seg_len(a)
    t0 = (b[0][0] - a[0][0]) * d[0] + (b[0][1] - a[0][1]) * d[1]
    t1 = (b[1][0] - a[0][0]) * d[0] + (b[1][1] - a[0][1]) * d[1]
    start, end = max(0.0, min(t0, t1)), min(length, max(t0, t1))
    if end - start < _EPS:
        return None
    return ((a[0][0] + d[0] * start, a[0][1] + d[1] * start), (a[0][0] + d[0] * end, a[0][1] + d[1] * end))


def _rect_boundary(rects):
    """Unit edges that appear on exactly one cell of one rect (the wall-segment algorithm)."""
    counts = {}
    for r in rects or []:
        cx = r['x']
        while cx < r['x'] + r['w']:
            for key in (('H', cx, r['y']), ('H', cx, r['y'] + r['h'])):
                counts[key] = counts.get(key, 0) + 1
            cx += 1
        cy = r['y']
        while cy < r['y'] + r['h']:
            for key in (('V', r['x'], cy), ('V', r['x'] + r['w'], cy)):
                counts[key] = counts.get(key, 0) + 1
            cy += 1
    segs = []
    for (orient, gx, gy), n in counts.items():
        if n != 1:
            continue
        gx, gy = int(gx), int(gy)   # parseInt truncates, as the TypeScript does
        segs.append(((gx, gy), (gx + 1, gy)) if orient == 'H' else ((gx, gy), (gx, gy + 1)))
    return segs


def _polygon_boundary(polygon):
    return [((polygon[i][0], polygon[i][1]), (polygon[(i + 1) % len(polygon)][0], polygon[(i + 1) % len(polygon)][1]))
            for i in range(len(polygon))]


def _circle_boundary(circle):
    n = 64
    pts = [(circle['cx'] + circle['r'] * math.cos(i / n * math.pi * 2),
            circle['cy'] + circle['r'] * math.sin(i / n * math.pi * 2)) for i in range(n + 1)]
    return [(pts[i], pts[i + 1]) for i in range(n)]


def _room_boundary(room):
    if room.get('polygon'):
        segs = _polygon_boundary(room['polygon'])
        for hole in room.get('holes') or []:
            segs += _polygon_boundary(hole)
        return segs
    if room.get('circle'):
        return _circle_boundary(room['circle'])
    return _rect_boundary(room.get('rects'))


def _merge_collinear(segs):
    groups = {}
    for s in segs:
        d = _seg_dir(s)
        if d[0] < -_EPS or (abs(d[0]) < _EPS and d[1] < -_EPS):
            d = (-d[0], -d[1])
        nx, ny = -d[1], d[0]
        offset = nx * s[0][0] + ny * s[0][1]
        # `+ 0.0` turns a negative zero into zero, as JavaScript's toFixed does
        key = (f'{d[0] + 0.0:.8f}', f'{d[1] + 0.0:.8f}', f'{offset + 0.0:.8f}')
        groups.setdefault(key, []).append(s)
    out = []
    for group in groups.values():
        d = _seg_dir(group[0])
        origin = group[0][0]
        intervals = []
        for s in group:
            ta = (s[0][0] - origin[0]) * d[0] + (s[0][1] - origin[1]) * d[1]
            tb = (s[1][0] - origin[0]) * d[0] + (s[1][1] - origin[1]) * d[1]
            intervals.append([min(ta, tb), max(ta, tb)])
        intervals.sort(key=lambda iv: iv[0])
        merged = []
        for iv in intervals:
            if not merged or iv[0] - merged[-1][1] > _EPS:
                merged.append([iv[0], iv[1]])
            else:
                merged[-1][1] = max(merged[-1][1], iv[1])
        for t0, t1 in merged:
            out.append(((origin[0] + d[0] * t0, origin[1] + d[1] * t0), (origin[0] + d[0] * t1, origin[1] + d[1] * t1)))
    return out


def _shared_edges(room_a, room_b):
    overlaps = []
    for sa in _room_boundary(room_a):
        for sb in _room_boundary(room_b):
            ov = _segment_overlap(sa, sb)
            if ov and _seg_len(ov) > _EPS:
                overlaps.append(ov)
    return _merge_collinear(overlaps) if overlaps else []


def _exterior_polyline(room):
    if room.get('polygon'):
        pts = [(p[0], p[1]) for p in room['polygon']]
        return pts + [pts[0]]
    if room.get('circle'):
        segs = _circle_boundary(room['circle'])
        return [segs[0][0]] + [s[1] for s in segs]
    segs = _rect_boundary(room.get('rects'))
    if not segs:
        return []
    used = [False] * len(segs)
    pts = [segs[0][0], segs[0][1]]
    used[0] = True
    progress = True
    while progress:
        progress = False
        tail = pts[-1]
        for i, s in enumerate(segs):
            if used[i]:
                continue
            if abs(s[0][0] - tail[0]) < _EPS and abs(s[0][1] - tail[1]) < _EPS:
                pts.append(s[1])
            elif abs(s[1][0] - tail[0]) < _EPS and abs(s[1][1] - tail[1]) < _EPS:
                pts.append(s[0])
            else:
                continue
            used[i] = True
            progress = True
            break
    return pts


def _polyline_length(pts):
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))


def _on_polyline(p, pts):
    for i in range(len(pts) - 1):
        t, perp = _project(p, (pts[i], pts[i + 1]))
        if perp < _EPS * 100 and -_EPS <= t <= 1 + _EPS:
            return True
    return False


def _normalize_door(authored, rooms):
    """The placed door dict of normalizeDoor, or `_DoorRefused` (what the real converter drops with a warning)."""
    if 'along' in authored:
        raise _DoorRefused('uses along')
    ident = authored.get('id')
    if not isinstance(ident, str) or ident.strip() == '':
        raise _DoorRefused('no usable id')
    ids = authored.get('rooms') or []
    exterior = len(ids) == 1
    room_a = next((r for r in rooms if ids and r['id'] == ids[0]), None)
    if room_a is None:
        raise _DoorRefused('unknown room')
    room_b = None
    if not exterior:
        room_b = next((r for r in rooms if len(ids) > 1 and r['id'] == ids[1]), None)
        if room_b is None:
            raise _DoorRefused('unknown room')
    width = authored.get('width', 1)
    if width is None:
        width = 1
    if width <= 0:
        raise _DoorRefused('width')
    position = authored.get('position')
    if not isinstance(position, dict):
        raise _DoorRefused('no position')
    x, y, angle = position.get('x'), position.get('y'), position.get('angle')
    center = (x, y)
    if room_b is None:
        polyline = _exterior_polyline(room_a)
        if not _on_polyline(center, polyline):
            raise _DoorRefused('off the exterior boundary')
        if width > _polyline_length(polyline):
            raise _DoorRefused('wider than the perimeter')
    else:
        runs = _shared_edges(room_a, room_b)
        if not runs:
            raise _DoorRefused('share no boundary')
        best = None
        for run in runs:
            perp = _project(center, run)[1]
            if best is None or perp < best[1]:
                best = (run, perp)
        if best[1] > _EPS * 100:
            raise _DoorRefused('off the shared edge')
        if width > _seg_len(best[0]) + _EPS:
            raise _DoorRefused('wider than the shared edge')
    door = {'id': authored['id'], 'x': x, 'y': y, 'angle': angle, 'width': width,
            'rooms': [r['id'] for r in (room_a, room_b) if r]}
    for key in ('type', 'status'):   # JSON.stringify leaves out what the YAML did not say
        if authored.get(key) is not None:
            door[key] = authored[key]
    return door


def _overlap_entry(authored, door, rooms, index):
    ids = authored.get('rooms') or []
    room_a = next((r for r in rooms if r['id'] == ids[0]), None)
    if room_a is None:
        return None
    width = authored.get('width') if authored.get('width') is not None else 1
    if len(ids) != 2:
        poly = _exterior_polyline(room_a)
        perimeter = _polyline_length(poly)
        best_t, best_perp, acc = 0.0, math.inf, 0.0
        for i in range(len(poly) - 1):
            seg = (poly[i], poly[i + 1])
            seg_len = _seg_len(seg)
            t, perp = _project((door['x'], door['y']), seg)
            if perp < best_perp:
                best_perp = perp
                best_t = (acc + t * seg_len) / max(perimeter, _EPS)
            acc += seg_len
        return (index, best_t, width, perimeter, 'exterior')
    room_b = next((r for r in rooms if r['id'] == ids[1]), None)
    if room_b is None:
        return None
    runs = _shared_edges(room_a, room_b)
    if not runs:
        return None
    best = None
    for run in runs:
        t, perp = _project((door['x'], door['y']), run)
        if best is None or perp < best[2]:
            best = (run, t, perp)
    run, t = best[0], best[1]
    key = f'{run[0][0]:.4f},{run[0][1]:.4f}->{run[1][0]:.4f},{run[1][1]:.4f}'
    return (index, t, width, _seg_len(run), key)


def _overlap_pairs(authored_list, doors, rooms):
    groups = {}
    for i, authored in enumerate(authored_list):
        ids = authored.get('rooms') or []
        a_id = ids[0]
        b_id = ids[1] if len(ids) == 2 else None
        entry = _overlap_entry(authored, doors[i], rooms, i)
        if entry:
            pair = f'{a_id}__exterior' if b_id is None else (f'{a_id}__{b_id}' if a_id < b_id else f'{b_id}__{a_id}')
            groups.setdefault(pair, []).append(entry)
    pairs = []
    for pair, entries in groups.items():
        by_run = {}
        for entry in entries:
            by_run.setdefault(f'{pair}::{entry[4]}', []).append(entry)
        for run_entries in by_run.values():
            run_entries.sort(key=lambda e: e[1] * e[3])
            for i in range(1, len(run_entries)):
                prev, curr = run_entries[i - 1], run_entries[i]
                if prev[1] * prev[3] + prev[2] / 2 > curr[1] * curr[3] - curr[2] / 2 + _EPS:
                    pairs.append((prev[0], curr[0]))
    return pairs


def lenient_doors(raw_doors, rooms):
    """normalizeDoorsLenient: the doors the real converter builds, in list order."""
    kept_authored, kept_doors, kept_index = [], [], []
    for index, entry in enumerate(raw_doors):
        try:
            door = _normalize_door(entry, rooms)
        except (_DoorRefused, TypeError, KeyError):
            continue
        kept_authored.append(entry)
        kept_doors.append(door)
        kept_index.append(index)
    while True:
        pairs = _overlap_pairs(kept_authored, kept_doors, rooms)
        if not pairs:
            break
        best = None
        for p, q in pairs:
            earlier, later = (p, q) if kept_index[p] < kept_index[q] else (q, p)
            candidate = (kept_index[later], kept_index[earlier], later)
            if best is None or candidate[:2] < best[:2]:
                best = candidate
        del kept_authored[best[2]], kept_doors[best[2]], kept_index[best[2]]
    return kept_doors


def _deck_doors(deck, placed):
    raw = deck.get('doors') or []
    if placed:
        return lenient_doors(raw, deck.get('rooms') or [])
    return [_door(d) for d in raw]


def build_scene_json(ship_dir, place_doors=False):
    """The normalised ship dict for the fixture ship directory `ship_dir` (deckplan.yaml, optional model.yaml).

    `place_doors=True` also applies the real converter's door rule (see `lenient_doors`): a door
    off its walls is dropped. The default keeps every authored door."""
    with open(os.path.join(ship_dir, 'deckplan.yaml'), encoding='utf-8') as fh:
        plan = yaml.safe_load(fh)
    model_path = os.path.join(ship_dir, 'model.yaml')
    overrides = {}
    if os.path.isfile(model_path):
        with open(model_path, encoding='utf-8') as fh:
            overrides = yaml.safe_load(fh) or {}
    warnings = []
    decks = []
    for deck in sorted(plan['decks'], key=lambda d: d['level']):
        rooms = [r for r in (_room(raw, deck['id'], warnings) for raw in deck.get('rooms') or []) if r]
        decks.append({'id': deck['id'], 'name': deck.get('name'), 'level': deck['level'],
                      'rotation': deck.get('rotation', 0), 'default': bool(deck.get('default')),
                      'hull': _normalise_hull(deck.get('hull')), 'rooms': rooms,
                      'doors': _deck_doors(deck, place_doors)})
    shared = _normalise_hull(plan.get('hull'))
    xs, ys = [], []

    def add(points):
        for x, y in points:
            xs.append(x)
            ys.append(y)

    for hull in [shared] + [d['hull'] for d in decks]:
        for polygon in (hull or {}).get('polygons', []):
            add(polygon)
    for deck in decks:
        for room in deck['rooms']:
            if room['shape'] == 'polygon':
                add(room['polygon'])
            elif room['shape'] == 'circle':
                c = room['circle']
                add([(c['cx'] - c['r'], c['cy'] - c['r']), (c['cx'] + c['r'], c['cy'] + c['r'])])
            else:
                for q in room['rects']:
                    add([(q['x'], q['y']), (q['x'] + q['w'], q['y'] + q['h'])])
    bounds = {'minX': min(xs), 'maxX': max(xs), 'minY': min(ys), 'maxY': max(ys)}
    return {'slug': os.path.basename(os.path.abspath(ship_dir)), 'name': plan.get('name'),
            'bounds': bounds, 'hull': shared, 'decks': decks, 'overrides': overrides, 'warnings': warnings,
            'door_errors': ship_validate.door_structure_errors(plan['decks'])}


def write_inputs(ship_dir, work_dir, slug):
    """Write `<slug>.json` and `<slug>.owned.json` into work_dir; returns (owned_path, json_path)."""
    os.makedirs(work_dir, exist_ok=True)
    json_path = os.path.join(work_dir, f'{slug}.json')
    owned_path = os.path.join(work_dir, f'{slug}.owned.json')
    scene = build_scene_json(ship_dir)
    scene['slug'] = slug
    with open(json_path, 'w', encoding='utf-8') as fh:
        json.dump(scene, fh, indent=1)
    with open(owned_path, 'w', encoding='utf-8') as fh:
        json.dump(deckplan_splice.snapshot(ship_dir, slug), fh, indent=1, allow_nan=False)
    return owned_path, json_path
