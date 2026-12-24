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
        if len(s) == 4:
            raise ProfileError(f'hull_profile station {i}: a forced width is not supported yet')
        out.append([y, zb, zt, None])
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
    """Error lines keyed so each failing side of each station appears once, with its worst shortfall."""

    def __init__(self):
        self.items = {}

    def z_short(self, key, y, side, deficit, required, have, src, label):
        cur = self.items.get(key)
        if cur is None:
            cur = self.items[key] = {'y0': y, 'y1': y, 'deficit': -1.0}
        cur['y0'], cur['y1'] = min(cur['y0'], y), max(cur['y1'], y)
        if deficit > cur['deficit']:
            cur.update(deficit=deficit, required=required, have=have, src=src, side=side, label=label)

    def lines(self):
        out = []
        for cur in self.items.values():
            deck, room = cur['src']
            out.append((cur['y0'], (
                f'deck {deck} room {room}: hull {cur["side"]} {cur["label"]}{_range_text(cur["y0"], cur["y1"])} '
                f'must reach {_fmt(cur["required"])}, profile has {_fmt(cur["have"])} '
                f'(short by {_fmt(cur["deficit"])})')))
        out.sort()
        return [text for _, text in out]


def solve_profile(deckplan, model):
    """Derive each station's half width from the floors, or raise `HullTooSmall`.

    Returns a `ProfileResult`. Authored z values are never changed: a station whose z range cannot hold a
    floor in its half-spans is reported with the z that would fit.
    """
    prof, chamfer, margin, ignore = _profile_settings(model)
    spacing = model.get('deck_spacing', DEFAULT_SPACING)
    floors = floors_from_deckplan(deckplan, spacing, ignore)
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
    keys = [[s[0], 0.0, s[1], s[2], s[3] is not None] for s in st]

    # 1. each unforced station takes the half width its own half-spans need
    for i, k in enumerate(keys):
        y0 = (keys[i - 1][0] + k[0]) / 2 if i else k[0]
        y1 = (k[0] + keys[i + 1][0]) / 2 if i + 1 < len(keys) else k[0]
        for y in _samples(y0, y1):
            n = need(y)
            if n is None:
                continue
            short_z = False
            if n.z_top > k[3] + EPS:
                errors.z_short((i, 'z_top'), y, 'z_top', n.z_top - k[3], n.z_top, k[3], n.top_src, 'at ')
                short_z = True
            if n.z_bottom < k[2] - EPS:
                errors.z_short((i, 'z_bottom'), y, 'z_bottom', k[2] - n.z_bottom, n.z_bottom, k[2],
                               n.bottom_src, 'at ')
                short_z = True
            if not short_z:
                k[1] = grow(k[1], k[2], k[3], n, chamfer)[0]

    # stations with no floor in their half-spans keep the minimum width until the taper stage
    for k in keys:
        if k[1] <= 0:
            k[1] = 1.0

    lines = errors.lines()
    if lines:
        raise HullTooSmall(lines)
    return ProfileResult(keys, xc, chamfer, margin)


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
    if model.get('hull_profile') is None:
        return 'no hull_profile'
    solve_profile(deckplan, model)
    return 'hull profile fits'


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
