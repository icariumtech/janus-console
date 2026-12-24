"""
hull_profile.py - the pure hull-containment solver for a ship's `hull_profile` (D-07, GEN-03).

Pure Python, no `bpy` import, and `yaml` is imported only inside `check_ship_dir`, so the module loads under
plain `python3` and under Blender's Python (which has no PyYAML). The check that gates a first import is the
check a test can run without Blender (D-04, D-06).

A `hull_profile` is a first-import starter: side-view stations `[y, z_bottom, z_top]` with an optional fourth
value that forces the half width. The solver derives each unforced station's half width from the room floors
(an 8-sided chamfered section, the same arithmetic the prototype `hull_from_profile.py` used) and REFUSES
everything else: an authored z range or a forced width that is too small is reported with the value that would
fit, never changed. A silent grow would hide a bad profile (the cronus profile was hiding one).

Everything is in deckplan grid coordinates (1 unit = 1 m, y runs bow to stern, z is metres above the lowest
deck floor); there is no Blender axis flip here.

    python3 tools/blender/hull_profile.py check <slug> [--ship-dir DIR]
        exit 0  the profile fits (or the ship has none)
        exit 1  the hull is too small; the error lines are on stderr
        exit 2  bad input (missing file, bad slug, malformed data)
"""

import argparse
import fnmatch
import math
import os
import re
import sys
from typing import NamedTuple

_HERE = os.path.dirname(os.path.abspath(__file__))
_REPO_ROOT = os.path.dirname(os.path.dirname(_HERE))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import shapes  # noqa: E402

ROOM_CLEAR = 2.6        # headroom above a floor the hull must clear
SAMPLE = 0.5            # containment check spacing along the ship
ROOM_T = 0.12           # room floor slab thickness above the deck z (the importer's constant)
DEFAULT_SPACING = 3.2   # floor-to-floor, metres
DEFAULT_CHAMFER = 0.3
DEFAULT_MARGIN = 1.0
EPS = 1e-6
WIDTH_STEP = 0.1        # the prototype's growth step for a derived half width
MAX_WIDTH_STEPS = 2000  # bound on the width search (a 200 m ceiling), so the loop always terminates

MAX_STATIONS = 200      # T-43-03: bounds on every number that drives a loop
MAX_Y_RANGE = 10000.0
MAX_FILE_BYTES = 256 * 1024  # T-43-09
MAX_ENGINES = 64
MAX_COORD = 10000.0     # an engine position or size beyond this is a typo, not a ship
NAME_PATTERN = re.compile(r'[A-Za-z0-9_-]{1,64}')   # T-43-08: becomes a Blender object and glb node name
DEFAULT_ENGINE_Z = 0.9
DEFAULT_RING_TUBE = 0.6


class ProfileError(ValueError):
    """The deckplan or model data is malformed, or a rule on it is broken."""


class HullTooSmall(ProfileError):
    """The profile cannot contain the room floors; `.errors` lists every shortfall, sorted by y."""

    def __init__(self, errors):
        self.errors = list(errors)
        super().__init__('\n'.join(self.errors))


class Floor(NamedTuple):
    z_top: float
    edges: list      # [((x0, y0), (x1, y1)), ...] outline edges in grid coordinates
    deck: str
    room: str


class Need(NamedTuple):
    """What the hull must contain at one y: the half width, lowest z and highest z, and who asks for each."""
    half_width: float
    z_bottom: float
    z_top: float
    width_src: tuple    # (deck id, room id)
    bottom_src: tuple
    top_src: tuple


class ProfileResult(NamedTuple):
    keys: list          # [[y, half_width, z_bottom, z_top, width_forced], ...] sorted by y
    xc: float           # grid x of the hull centreline
    chamfer: float
    margin: float


# ---------------------------------------------------------------- input checks
def _num(value, label):
    """A finite real number (a bool is not one), or ProfileError."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ProfileError(f'{label} must be a finite number, got {value!r}')
    return float(value)


def _name(value):
    return str(value) if value is not None else ''


def _fmt(value):
    return f'{value:.3f}'


def _range_text(y0, y1):
    return f'y {_fmt(y0)}' if abs(y1 - y0) < EPS else f'y {_fmt(y0)} to {_fmt(y1)}'


# ---------------------------------------------------------------- floors
def _room_loops(room, where):
    """The outline loops of one room: polygon, else circle, else rects (the deckplan_to_json.mjs order)."""
    if room.get('polygon'):
        pts = room['polygon']
        if not isinstance(pts, (list, tuple)) or len(pts) > shapes.MAX_LOOP_POINTS:
            raise ProfileError(f'{where}: polygon must be a list of at most {shapes.MAX_LOOP_POINTS} points')
        loop = []
        for p in pts:
            if not isinstance(p, (list, tuple)) or len(p) != 2:
                raise ProfileError(f'{where}: polygon point {p!r} is not [x, y]')
            loop.append((_num(p[0], f'{where} polygon x'), _num(p[1], f'{where} polygon y')))
        return [shapes.clean_loop(loop)]
    if room.get('circle'):
        c = room['circle']
        if not isinstance(c, dict):
            raise ProfileError(f'{where}: circle must be a mapping with cx, cy, r')
        circle = {k: _num(c.get(k), f'{where} circle {k}') for k in ('cx', 'cy', 'r')}
        return [shapes.circle_loop(circle)]
    if room.get('rects'):
        rects = room['rects']
        if not isinstance(rects, (list, tuple)) or len(rects) > shapes.MAX_LOOP_POINTS:
            raise ProfileError(f'{where}: rects must be a list')
        loops = []
        for r in rects:
            if not isinstance(r, dict):
                raise ProfileError(f'{where}: rect {r!r} is not a mapping')
            rect = {k: _num(r.get(k), f'{where} rect {k}') for k in ('x', 'y', 'w', 'h')}
            rect['chamfer'] = _num(r.get('chamfer') or 0, f'{where} rect chamfer')
            loops.append(shapes.rect_loop(rect))
        return loops
    return []


def floors_from_deckplan(deckplan, deck_spacing=DEFAULT_SPACING, ignore_rooms=()):
    """One `Floor` per room: its floor-slab top z and its outline edges, in grid coordinates.

    Deck z is `(level - lowest level) * deck_spacing` (a deck with no level is level 0) and the slab top is
    that plus ROOM_T. A room whose id matches an `ignore_rooms` fnmatch pattern contributes nothing. Hole
    edges lie inside the outer outline and cannot move any crossing extreme, so holes are not read.
    """
    if not isinstance(deckplan, dict) or not isinstance(deckplan.get('decks'), (list, tuple)):
        raise ProfileError('deckplan must be a mapping with a decks list')
    spacing = _num(deck_spacing, 'deck_spacing')
    if spacing <= 0:
        raise ProfileError('deck_spacing must be greater than zero')
    decks = deckplan['decks']
    levels = []
    for d in decks:
        if not isinstance(d, dict):
            raise ProfileError(f'deck {d!r} is not a mapping')
        levels.append(_num(d.get('level', 0), f'deck {d.get("id")} level'))
    lowest = min(levels) if levels else 0.0
    floors = []
    for d, level in zip(decks, levels):
        deck_id = _name(d.get('id'))
        z_top = (level - lowest) * spacing + ROOM_T
        rooms = d.get('rooms') or []
        if not isinstance(rooms, (list, tuple)):
            raise ProfileError(f'deck {deck_id}: rooms must be a list')
        for room in rooms:
            if not isinstance(room, dict):
                raise ProfileError(f'deck {deck_id}: room {room!r} is not a mapping')
            room_id = _name(room.get('id'))
            if any(fnmatch.fnmatch(room_id, str(pat)) for pat in ignore_rooms):
                continue
            edges = []
            for loop in _room_loops(room, f'deck {deck_id} room {room_id}'):
                n = len(loop)
                if n >= 2:
                    edges.extend((loop[i], loop[(i + 1) % n]) for i in range(n))
            if edges:
                floors.append(Floor(z_top, edges, deck_id, room_id))
    return floors


# ---------------------------------------------------------------- containment math (the prototype's, in grid y)
def need_detail(floors, y, margin, room_clear, xc):
    """The `Need` at grid `y`, or None when no floor crosses it."""
    width, wsrc = None, None
    zlo, lsrc = None, None
    zhi, hsrc = None, None
    for f in floors:
        hit = False
        for (ax, ay), (bx, by) in f.edges:
            if (ay - y) * (by - y) <= 0 and abs(ay - by) > 1e-9:
                x = ax + (bx - ax) * ((y - ay) / (by - ay))
                dx = abs(x - xc)
                if width is None or dx > width:
                    width, wsrc = dx, (f.deck, f.room)
                hit = True
        if hit:
            if zlo is None or f.z_top < zlo:
                zlo, lsrc = f.z_top, (f.deck, f.room)
            if zhi is None or f.z_top > zhi:
                zhi, hsrc = f.z_top, (f.deck, f.room)
    if width is None:
        return None
    return Need(width + margin, zlo - margin, zhi + room_clear, wsrc, lsrc, hsrc)


def need_at(floors, y, margin, room_clear, xc):
    """(half width, z_bottom, z_top) the hull needs at grid `y`, or None if no floor crosses it."""
    n = need_detail(floors, y, margin, room_clear, xc)
    return None if n is None else (n.half_width, n.z_bottom, n.z_top)


def fits(a, zb, zt, need, chamfer):
    """Does a chamfered box (half width a, z zb..zt) contain the floors' bounding corners?"""
    hw, nb, nt = need[:3]
    if hw > a + EPS or nb < zb - EPS or nt > zt + EPS:
        return False
    b = (zt - zb) / 2
    zc = (zt + zb) / 2
    c = chamfer * min(a, b)
    return all(hw + abs(z - zc) <= a + b - c + EPS for z in (nb, nt))


def grow(a, zb, zt, need, chamfer):
    """Smallest growth (width first, then height) that makes the section fit; the prototype's own step."""
    hw, nb, nt = need[:3]
    a, zb, zt = max(a, hw), min(zb, nb), max(zt, nt)
    for _ in range(MAX_WIDTH_STEPS):
        if fits(a, zb, zt, need, chamfer):
            break
        a += WIDTH_STEP
    return a, zb, zt


def _samples(y0, y1):
    """Grid y values from y0 to y1 inclusive at SAMPLE spacing; the end is always included."""
    count = int((y1 - y0) / SAMPLE + 1e-9)
    for i in range(count + 1):
        yield y0 + i * SAMPLE
    if y0 + count * SAMPLE < y1 - 1e-9:
        yield y1


# ---------------------------------------------------------------- the solver
def _profile_settings(model):
    if not isinstance(model, dict) or not isinstance(model.get('hull_profile'), dict):
        raise ProfileError('model has no hull_profile')
    prof = model['hull_profile']
    chamfer = _num(prof.get('chamfer', DEFAULT_CHAMFER), 'hull_profile chamfer')
    margin = _num(prof.get('margin', DEFAULT_MARGIN), 'hull_profile margin')
    if not 0 <= chamfer < 1:
        raise ProfileError('hull_profile chamfer must be at least 0 and below 1')
    if not 0 <= margin <= 100:
        raise ProfileError('hull_profile margin must be between 0 and 100')
    ignore = prof.get('ignore_rooms') or []
    if not isinstance(ignore, (list, tuple)) or not all(isinstance(p, str) for p in ignore):
        raise ProfileError('hull_profile ignore_rooms must be a list of patterns')
    return prof, chamfer, margin, list(ignore)


def _stations(prof):
    """Validated, sorted stations as [y, zb, zt, forced_width_or_None]."""
    raw = prof.get('stations')
    if not isinstance(raw, (list, tuple)):
        raise ProfileError('hull_profile stations must be a list of [y, z_bottom, z_top]')
    if len(raw) > MAX_STATIONS:
        raise ProfileError(f'hull_profile has {len(raw)} stations, more than the {MAX_STATIONS} allowed')
    out = []
    for i, s in enumerate(raw):
        if not isinstance(s, (list, tuple)) or len(s) not in (3, 4):
            raise ProfileError(f'hull_profile station {i} must be [y, z_bottom, z_top]')
        y, zb, zt = (_num(v, f'hull_profile station {i}') for v in s[:3])
        forced = None
        if len(s) == 4:
            forced = _num(s[3], f'hull_profile station {i} forced width')
            if forced <= 0:
                raise ProfileError(f'hull_profile station {i}: a forced half width must be greater than zero')
        out.append([y, zb, zt, forced])
    if len(out) < 2:
        raise ProfileError('hull_profile needs at least two stations')
    out.sort(key=lambda s: s[0])
    if out[-1][0] - out[0][0] > MAX_Y_RANGE:
        raise ProfileError(f'hull_profile stations span more than {MAX_Y_RANGE:g} m of y')
    for a, b in zip(out, out[1:]):
        if b[0] - a[0] < EPS:
            raise ProfileError(f'hull_profile has two stations at y {_fmt(a[0])}')
    for s in out:
        if s[2] <= s[1]:
            raise ProfileError(f'hull_profile station y {_fmt(s[0])}: z_top must be above z_bottom')
    return out


class _Errors:
    """Shortfalls keyed so each failing thing (a side of a station, a panel) shows once, with its worst case."""

    def __init__(self):
        self.items = {}

    def add(self, key, kind, y, deficit, **fields):
        cur = self.items.get(key)
        if cur is None:
            cur = self.items[key] = {'kind': kind, 'y0': y, 'y1': y, 'deficit': -math.inf}
        cur['y0'], cur['y1'] = min(cur['y0'], y), max(cur['y1'], y)
        if deficit > cur['deficit']:
            cur.update(fields, deficit=deficit)

    def lines(self):
        out = sorted((cur['y0'], _render(cur)) for cur in self.items.values())
        return [text for _, text in out]


def _render(cur):
    """One error line. It states what the hull must reach; the profile or the deck is edited, never the tool."""
    where = f'deck {cur["src"][0]} room {cur["src"][1]}'
    at = _range_text(cur['y0'], cur['y1'])
    short = f'(short by {_fmt(cur["deficit"])})'
    kind = cur['kind']
    if kind == 'z_station':
        return (f'{where}: hull {cur["side"]} at {at} must reach {_fmt(cur["required"])}, '
                f'profile has {_fmt(cur["have"])} {short}')
    if kind == 'z_panel':
        return (f'{where}: hull {cur["side"]} between stations y {_fmt(cur["ya"])} and y {_fmt(cur["yb"])} '
                f'at {at} must reach {_fmt(cur["required"])}, the panel has {_fmt(cur["have"])} {short}')
    if kind == 'width_station':
        return (f'{where}: hull station y {_fmt(cur["ys"])} has a forced half width of {_fmt(cur["have"])}; '
                f'at {at} it needs half width {_fmt(cur["required"])} {short}')
    if kind == 'width_panel':
        forced = '; a station has a forced width' if cur['forced'] else ''
        return (f'{where}: hull panel between stations y {_fmt(cur["ya"])} and y {_fmt(cur["yb"])} '
                f'at {at} needs half width {_fmt(cur["required"])}, the panel has {_fmt(cur["have"])} {short}{forced}')
    return (f'{where}: floor reaches y {_fmt(cur["floor_y"])}, {cur["which"]} station is at y {_fmt(cur["station_y"])} '
            f'{short}')


def _interp(k0, k1, y):
    """Half width, z_bottom and z_top of the flat panel between two stations at grid y."""
    t = (y - k0[0]) / (k1[0] - k0[0])
    return (k0[j] + (k1[j] - k0[j]) * t for j in (1, 2, 3))


def solve_profile(deckplan, model):
    """Derive each unforced station's half width from the floors, or raise `HullTooSmall`.

    Returns a `ProfileResult`. Nothing authored is changed: a z range, a forced width or the flat panel
    between two stations that cannot contain the floors is reported with the value that would fit. Only a
    derived half width is ever widened (stages 1 to 3, the prototype's own arithmetic); a final pass then
    re-checks every 0.5 m of the ship against the finished keys.
    """
    prof, chamfer, margin, ignore = _profile_settings(model)
    floors = floors_from_deckplan(deckplan, model.get('deck_spacing', DEFAULT_SPACING), ignore)
    xs = [p[0] for f in floors for e in f.edges for p in e]
    xc = (min(xs) + max(xs)) / 2 if xs else 0.0
    st = _stations(prof)

    cache = {}

    def need(y):
        key = round(y, 9)
        if key not in cache:
            cache[key] = need_detail(floors, y, margin, ROOM_CLEAR, xc)
        return cache[key]

    errors = _Errors()
    count = len(st)
    keys = [[s[0], s[3] if s[3] is not None else 0.0, s[1], s[2], s[3] is not None] for s in st]
    floored = [False] * count
    bad = set()   # stations that already carry an error: panels touching them are not re-checked

    # 1. each station must wrap the floors in its own half-spans
    for i, k in enumerate(keys):
        y0 = (keys[i - 1][0] + k[0]) / 2 if i else k[0]
        y1 = (k[0] + keys[i + 1][0]) / 2 if i + 1 < count else k[0]
        for y in _samples(y0, y1):
            n = need(y)
            if n is None:
                continue
            floored[i] = True
            short_z = False
            if n.z_top > k[3] + EPS:
                errors.add((i, 'z_top'), 'z_station', y, n.z_top - k[3], side='z_top', required=n.z_top,
                           have=k[3], src=n.top_src)
                short_z = True
            if n.z_bottom < k[2] - EPS:
                errors.add((i, 'z_bottom'), 'z_station', y, k[2] - n.z_bottom, side='z_bottom',
                           required=n.z_bottom, have=k[2], src=n.bottom_src)
                short_z = True
            if short_z:
                bad.add(i)
            elif not k[4]:
                k[1] = grow(k[1], k[2], k[3], n, chamfer)[0]
            elif not fits(k[1], k[2], k[3], n, chamfer):
                required = grow(k[1], k[2], k[3], n, chamfer)[0]
                errors.add((i, 'width'), 'width_station', y, required - k[1], ys=k[0], required=required,
                           have=k[1], src=n.width_src)
                bad.add(i)

    # 2. unforced stations with no floor in reach (bow tip, stern) taper from the nearest floored one by height
    anchors = [k for k, f in zip(keys, floored) if f and k[1] > 0]
    for k, f in zip(keys, floored):
        if k[4] or (f and k[1] > 0):
            continue
        if not anchors:
            k[1] = 1.0
            continue
        near = min(anchors, key=lambda a: abs(a[0] - k[0]))
        k[1] = max(1.0, near[1] * min(1.0, (k[3] - k[2]) / max(near[3] - near[2], 1e-6)))

    # 3. flat panels interpolate linearly between stations; where both ends are derived, push them out
    #    together until every sample in between contains its floors
    for _ in range(30):
        changed = False
        for i in range(count - 1):
            k0, k1 = keys[i], keys[i + 1]
            if i in bad or i + 1 in bad or k0[4] or k1[4]:
                continue
            for y in _samples(k0[0], k1[0]):
                n = need(y)
                if n is None:
                    continue
                a, zb, zt = _interp(k0, k1, y)
                if n.z_bottom < zb - EPS or n.z_top > zt + EPS or fits(a, zb, zt, n, chamfer):
                    continue
                delta = grow(a, zb, zt, n, chamfer)[0] - a
                k0[1] += delta
                k1[1] += delta
                changed = True
        if not changed:
            break

    # 4. the finished keys must contain every sample; anything stage 3 could not reach is an error
    for i in range(count - 1):
        k0, k1 = keys[i], keys[i + 1]
        if i in bad or i + 1 in bad:
            continue
        for y in _samples(k0[0], k1[0]):
            n = need(y)
            if n is None:
                continue
            a, zb, zt = _interp(k0, k1, y)
            ends = {'ya': k0[0], 'yb': k1[0]}
            short_z = False
            if n.z_top > zt + EPS:
                errors.add((i, 'panel', 'z_top'), 'z_panel', y, n.z_top - zt, side='z_top', required=n.z_top,
                           have=zt, src=n.top_src, **ends)
                short_z = True
            if n.z_bottom < zb - EPS:
                errors.add((i, 'panel', 'z_bottom'), 'z_panel', y, zb - n.z_bottom, side='z_bottom',
                           required=n.z_bottom, have=zb, src=n.bottom_src, **ends)
                short_z = True
            if not short_z and not fits(a, zb, zt, n, chamfer):
                required = grow(a, zb, zt, n, chamfer)[0]
                errors.add((i, 'panel', 'width'), 'width_panel', y, required - a, required=required, have=a,
                           src=n.width_src, forced=k0[4] or k1[4], **ends)

    # 5. the hull must span the floors end to end
    if floors:
        low = min(((p[1], f) for f in floors for e in f.edges for p in e), key=lambda t: t[0])
        high = max(((p[1], f) for f in floors for e in f.edges for p in e), key=lambda t: t[0])
        if low[0] < keys[0][0] - EPS:
            errors.add(('extent', 'first'), 'extent', low[0], keys[0][0] - low[0], which='the first',
                       floor_y=low[0], station_y=keys[0][0], src=(low[1].deck, low[1].room))
        if high[0] > keys[-1][0] + EPS:
            errors.add(('extent', 'last'), 'extent', high[0], high[0] - keys[-1][0], which='the last',
                       floor_y=high[0], station_y=keys[-1][0], src=(high[1].deck, high[1].room))

    lines = errors.lines()
    if lines:
        raise HullTooSmall(lines)
    return ProfileResult(keys, xc, chamfer, margin)


# ---------------------------------------------------------------- engines
# One `engines:` list for every engine (D-08). Field names and defaults are the prototype builders': a
# `cylinder` is deckplan_to_blend.py's engine, a `pod` is hull_from_profile.py's nacelle.
_ENGINE_FIELDS = {
    'cylinder': {'required': ('name', 'x', 'y', 'radius', 'length'), 'optional': ('z', 'nozzle_y')},
    'pod': {'required': ('name', 'x', 'y0', 'y1', 'z', 'r'), 'optional': ('ring',)},
}
_POSITIVE = frozenset({'radius', 'length', 'r'})
_NACELLES_ADVICE = ('model.yaml has a legacy nacelles: key; move each entry into engines: and add kind: pod '
                    '(name, x, y0, y1, z, r and ring keep their meaning), then remove nacelles:')


def _engine_number(value, label, positive=False):
    v = _num(value, label)
    if abs(v) > MAX_COORD:
        raise ProfileError(f'{label} must be within {MAX_COORD:g} m, got {value!r}')
    if positive and v <= 0:
        raise ProfileError(f'{label} must be greater than zero, got {value!r}')
    return v


def _parse_ring(ring, label):
    if not isinstance(ring, dict):
        raise ProfileError(f'{label} ring must be a mapping with y, r and optional tube')
    unknown = sorted(str(k) for k in ring if k not in ('y', 'r', 'tube'))
    if unknown:
        raise ProfileError(f'{label} ring has unknown field {unknown[0]!r}; the fields are y, r and tube')
    for field in ('y', 'r'):
        if field not in ring:
            raise ProfileError(f'{label} ring is missing {field}')
    return {'y': _engine_number(ring['y'], f'{label} ring y'),
            'r': _engine_number(ring['r'], f'{label} ring r', positive=True),
            'tube': _engine_number(ring.get('tube', DEFAULT_RING_TUBE), f'{label} ring tube', positive=True)}


def _parse_engine(raw, index):
    name = raw.get('name') if isinstance(raw, dict) else None
    label = f'engine {name}' if isinstance(name, str) and name else f'engine {index}'
    if not isinstance(raw, dict):
        raise ProfileError(f'{label} must be a mapping')
    kind = raw.get('kind')
    if kind is None:
        raise ProfileError(f'{label} has no kind; set kind: cylinder or kind: pod')
    if kind not in _ENGINE_FIELDS:
        raise ProfileError(f'{label} has kind {kind!r}; the kinds are cylinder and pod')
    spec = _ENGINE_FIELDS[kind]
    allowed = set(spec['required']) | set(spec['optional']) | {'kind'}
    unknown = sorted(str(k) for k in raw if k not in allowed)
    if unknown:
        raise ProfileError(f'{label} ({kind}) has unknown field {unknown[0]!r}; '
                           f'its fields are {", ".join(spec["required"] + spec["optional"])}')
    for field in spec['required']:
        if raw.get(field) is None:
            raise ProfileError(f'{label} ({kind}) is missing {field}')
    if not isinstance(name, str) or NAME_PATTERN.fullmatch(name) is None:
        raise ProfileError(f'{label} name must be 1 to 64 letters, digits, _ or -, got {name!r}')
    out = {'kind': kind, 'name': name}
    for field in spec['required'][1:]:
        out[field] = _engine_number(raw[field], f'{label} {field}', positive=field in _POSITIVE)
    if kind == 'cylinder':
        out['z'] = _engine_number(raw.get('z', DEFAULT_ENGINE_Z), f'{label} z')
        if raw.get('nozzle_y') is not None:
            out['nozzle_y'] = _engine_number(raw['nozzle_y'], f'{label} nozzle_y')
    else:
        if abs(out['y1'] - out['y0']) < EPS:
            raise ProfileError(f'{label} y0 and y1 must differ')
        if raw.get('ring') is not None:
            out['ring'] = _parse_ring(raw['ring'], label)
    return out


def parse_engines(model):
    """The model's `engines:` list as normalised dicts (`kind` cylinder or pod), or `ProfileError`.

    A cylinder gets `z` 0.9 when absent and carries `nozzle_y` only when given; a pod's ring gets `tube`
    0.6 when absent. The legacy `nacelles:` key is refused with migration advice (D-08).
    """
    if not isinstance(model, dict):
        raise ProfileError('model must be a mapping')
    if 'nacelles' in model:
        raise ProfileError(_NACELLES_ADVICE)
    raw = model.get('engines')
    if raw is None:
        return []
    if not isinstance(raw, (list, tuple)):
        raise ProfileError('engines must be a list')
    if len(raw) > MAX_ENGINES:
        raise ProfileError(f'engines has {len(raw)} entries, more than the {MAX_ENGINES} allowed')
    engines, seen = [], set()
    for i, item in enumerate(raw):
        eng = _parse_engine(item, i)
        if eng['name'] in seen:
            raise ProfileError(f'two engines are named {eng["name"]!r}; engine names must be unique')
        seen.add(eng['name'])
        engines.append(eng)
    return engines


# ---------------------------------------------------------------- ship directory and CLI
def _load_yaml_file(path, label):
    try:
        import yaml
    except ImportError:
        raise ProfileError('PyYAML is required to read ship files; install it for the host Python') from None
    if not os.path.isfile(path):
        raise ProfileError(f'{label} not found: {path}')
    if os.path.getsize(path) > MAX_FILE_BYTES:
        raise ProfileError(f'{label} is larger than {MAX_FILE_BYTES // 1024} KB: {path}')
    try:
        with open(path, encoding='utf-8') as f:
            data = yaml.safe_load(f)
    except (OSError, UnicodeDecodeError, yaml.YAMLError) as exc:
        raise ProfileError(f'{label} cannot be read: {exc}') from None
    if not isinstance(data, dict):
        raise ProfileError(f'{label} must be a mapping at the top level: {path}')
    return data


def check_ship_dir(ship_dir):
    """Read `deckplan.yaml` and `model.yaml` from `ship_dir` and check them; returns a status string.

    Raises `HullTooSmall` when the hull cannot contain the floors and `ProfileError` for bad input.
    """
    deckplan = _load_yaml_file(os.path.join(ship_dir, 'deckplan.yaml'), 'deckplan.yaml')
    model_path = os.path.join(ship_dir, 'model.yaml')
    model = _load_yaml_file(model_path, 'model.yaml') if os.path.isfile(model_path) else {}
    engines = parse_engines(model)
    extra = f', {len(engines)} engine{"" if len(engines) == 1 else "s"}' if engines else ''
    if model.get('hull_profile') is None:
        return 'no hull_profile' + extra
    solve_profile(deckplan, model)
    return 'hull profile fits' + extra


def _slug_ok(slug):
    import ship_validate
    return ship_validate.slug_ok(slug)


def main(argv=None):
    parser = argparse.ArgumentParser(prog='hull_profile.py', description='Check a ship hull_profile without Blender.')
    sub = parser.add_subparsers(dest='command', required=True)
    check = sub.add_parser('check', help='check that the hull_profile contains every room floor')
    check.add_argument('slug')
    check.add_argument('--ship-dir', default=None, help='ship folder (default: data/ships/<slug>)')
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        return int(exc.code or 0)
    if not _slug_ok(args.slug):
        print(f'{args.slug!r} is not a safe ship slug (lowercase letters, digits, - and _)', file=sys.stderr)
        return 2
    ship_dir = args.ship_dir or os.path.join(_REPO_ROOT, 'data', 'ships', args.slug)
    try:
        status = check_ship_dir(ship_dir)
    except HullTooSmall as exc:
        for line in exc.errors:
            print(line, file=sys.stderr)
        return 1
    except ProfileError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    print(f'OK {args.slug}: {status}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
