"""
ship_validate.py - the rule checks that decide whether an export is safe and whether a glb leaks.

Pure Python, no `bpy` import: it loads under plain `python3` and under Blender's Python, so each rule is
tested in git on any machine (D-06). Nothing here writes a file.

The structural rules are imported from the server, never re-typed (D-08, A6): `core.deck_rotation` decides
whether the deck rotations are valid and uniform, `core.door_contract` whether the doors are well formed and
`core.door_geometry` whether a door still lies on its wall. Phase 46 must package `core/` for a GM machine.

The public glb is served without login, so its extras are a player-visible surface (T-43-05). The allowlists
below are the only keys that may reach it; `extras_violations` walks a parsed glb JSON chunk and reports
every other key on a node and any extras at all on a mesh, material, scene or the other glTF collections.
"""

import json
import math
import os
import re
import struct
import sys

_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
try:
    import core.deck_rotation  # noqa: F401
except ImportError:  # run from a folder that does not have the repo root on sys.path
    sys.path.insert(0, _REPO_ROOT)

from core import deck_rotation, door_contract, door_geometry  # noqa: E402

SLUG_PATTERN = re.compile(r'[a-z0-9][a-z0-9_-]{0,63}')

# janus_type values that reach the public glb. `ship` is the root, `prop` a prop, the rest the hull family (A12).
HULL_FAMILY_TYPES = frozenset({'hull', 'engine', 'engine_glow', 'outline'})
EXPORT_TYPES = HULL_FAMILY_TYPES | frozenset({'prop', 'ship'})
# janus_type values the pipeline owns for write-back and re-import; they never reach the glb.
OWNED_TYPES = frozenset({'room', 'corridor', 'door', 'hull_plate', 'deck'})

# The ship root keeps these extras and no `decks` list (A8).
ROOT_EXTRAS = ('janus_type', 'janus_format', 'slug', 'grid_center', 'rotation', 'janus_geometry_fingerprint')

_ALLOWED = {
    'ship': frozenset(ROOT_EXTRAS),
    'hull': frozenset({'janus_type', 'edge_style', 'edge_angle'}),
    'engine': frozenset({'janus_type', 'edge_style', 'edge_angle'}),
    'engine_glow': frozenset({'janus_type'}),
    'outline': frozenset({'janus_type', 'outline_of'}),
    'prop': frozenset({'janus_type', 'janus_id', 'edge_style', 'edge_angle'}),
}

# janus_id prefix -> the janus_type values that may carry it.
_ID_PREFIX_TYPES = {
    'room': ('room', 'corridor'),
    'door': ('door',),
    'hull': ('hull_plate',),
    'deck': ('deck',),
    'prop': ('prop',),
}

_ID_PREFIX_TYPES_ALL = frozenset(t for types in _ID_PREFIX_TYPES.values() for t in types)

_GLB_MAGIC = b'glTF'
_GLB_JSON_CHUNK = 0x4E4F534A
_MAX_JSON_BYTES = 64 * 1024 * 1024
_ROTATION_TOLERANCE = 1e-4
_VALID_ROTATIONS = deck_rotation.VALID_ROTATIONS
_FINGERPRINT = re.compile(r'[0-9a-f]{64}')

# glTF collections other than nodes, with the singular label used in messages.
_EXTRAS_COLLECTIONS = (
    ('scenes', 'scene'), ('meshes', 'mesh'), ('materials', 'material'), ('accessors', 'accessor'),
    ('images', 'image'), ('textures', 'texture'), ('cameras', 'camera'), ('animations', 'animation'),
    ('skins', 'skin'), ('samplers', 'sampler'), ('buffers', 'buffer'), ('bufferViews', 'bufferView'),
)


class GlbError(ValueError):
    """A glb file is not a readable glTF binary."""


def slug_ok(value):
    """True only for a safe ship slug (T-43-04): a lowercase letter or digit first, then letters, digits, `_` or `-`."""
    return isinstance(value, str) and SLUG_PATTERN.fullmatch(value) is not None


# --- extras allowlist ---------------------------------------------------------------------------------


def allowed_extras(janus_type):
    """The extras keys a node of this `janus_type` may carry in the public glb; empty for any other type."""
    return _ALLOWED.get(janus_type, frozenset()) if isinstance(janus_type, str) else frozenset()


def strip_to_allowlist(janus_type, extras):
    """`extras` reduced to the keys allowed for `janus_type`; an empty dict for an unknown type."""
    if not isinstance(extras, dict):
        return {}
    allowed = allowed_extras(janus_type)
    return {key: value for key, value in extras.items() if key in allowed}


# --- glb reading --------------------------------------------------------------------------------------


def read_glb_json(source):
    """The parsed JSON chunk of a glb given as bytes or a file path; GlbError when it is not a valid glb."""
    if isinstance(source, (bytes, bytearray)):
        data = bytes(source)
        return _parse_glb(data[:20], data[20:], len(data))
    try:
        with open(source, 'rb') as handle:
            size = os.fstat(handle.fileno()).st_size
            head = handle.read(20)
            body_length = struct.unpack('<I', head[12:16])[0] if len(head) >= 20 else 0
            rest = handle.read(min(max(body_length, 0), _MAX_JSON_BYTES + 1))
    except OSError as exc:
        raise GlbError(f'cannot read glb: {exc.__class__.__name__}') from exc
    return _parse_glb(head, rest, size)


def _parse_glb(head, rest, total_size):
    if len(head) < 20:
        raise GlbError('glb is shorter than its header')
    magic, version, declared = struct.unpack('<4sII', head[:12])
    if magic != _GLB_MAGIC:
        raise GlbError('not a glb: wrong magic')
    if version != 2:
        raise GlbError(f'unsupported glb version {version}')
    if declared != total_size:
        raise GlbError(f'glb length mismatch: header says {declared} bytes, file has {total_size}')
    chunk_length, chunk_type = struct.unpack('<II', head[12:20])
    if chunk_type != _GLB_JSON_CHUNK:
        raise GlbError('first glb chunk is not JSON')
    if chunk_length > _MAX_JSON_BYTES or 20 + chunk_length > total_size:
        raise GlbError('glb JSON chunk is truncated or too large')
    try:
        parsed = json.loads(rest[:chunk_length].decode('utf-8'))
    except (UnicodeDecodeError, ValueError) as exc:
        raise GlbError('glb JSON chunk is not valid JSON') from exc
    if not isinstance(parsed, dict):
        raise GlbError('glb JSON chunk is not an object')
    return parsed


# --- root rotation ------------------------------------------------------------------------------------


def _clean(value):
    value = round(value, 9)
    return 0.0 if value == 0 else value


def root_rotation_quaternion(degrees):
    """The glTF quaternion [x, y, z, w] of a rotation about the vertical axis by minus `degrees`.

    The sign mirrors `shipRootRotationY` in src/components/domain/ship3d/scene/contract.ts, which returns
    `-degrees` in radians (Phase 38 D-01); a parity test pins the TypeScript text.
    """
    half = math.radians(-degrees) / 2
    return [0.0, _clean(math.sin(half)), 0.0, _clean(math.cos(half))]


def _fmt_number(value):
    value = float(value)
    return str(int(value)) if value == int(value) else repr(round(value, 4))


def _fmt_quaternion(values):
    return '[' + ', '.join(_fmt_number(v) for v in values) + ']'


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _quaternions_match(actual, expected):
    """True when two quaternions are the same rotation within tolerance (q and -q are equal)."""
    same = max(abs(a - b) for a, b in zip(actual, expected))
    flipped = max(abs(a + b) for a, b in zip(actual, expected))
    return min(same, flipped) <= _ROTATION_TOLERANCE


def _root_errors(index, node, extras):
    """The value and rotation checks of the ship root node."""
    errors = []
    label = f'ship root node {index}'
    rotation = extras.get('rotation')
    valid_rotation = _is_number(rotation) and float(rotation).is_integer() and int(rotation) in _VALID_ROTATIONS
    if not valid_rotation:
        errors.append(f'{label}: rotation extra {rotation!r} must be 0, 90, 180 or 270')
    center = extras.get('grid_center')
    if not (isinstance(center, (list, tuple)) and len(center) == 2 and all(_is_number(v) for v in center)):
        errors.append(f'{label}: grid_center extra must be a list of two numbers')
    fingerprint = extras.get('janus_geometry_fingerprint')
    if not (isinstance(fingerprint, str) and _FINGERPRINT.fullmatch(fingerprint)):
        errors.append(f'{label}: janus_geometry_fingerprint extra must be 64 lowercase hex characters')
    if not slug_ok(extras.get('slug')):
        errors.append(f'{label}: slug extra {extras.get("slug")!r} is not a safe slug')
    fmt = extras.get('janus_format')
    if isinstance(fmt, bool) or not isinstance(fmt, int):
        errors.append(f'{label}: janus_format extra must be an integer')
    if valid_rotation:
        expected = root_rotation_quaternion(int(rotation))
        actual = node.get('rotation', [0, 0, 0, 1])
        if not (isinstance(actual, (list, tuple)) and len(actual) == 4 and all(_is_number(v) for v in actual)):
            errors.append(f'{label}: node rotation {actual!r} is not a quaternion [x, y, z, w]')
        elif not _quaternions_match(actual, expected):
            errors.append(
                f'{label}: node rotation {_fmt_quaternion(actual)} does not match the rotation extra {int(rotation)} '
                f'(expected {_fmt_quaternion(expected)}); the ship rotation must be carried exactly once'
            )
    return errors


def extras_violations(glb_json):
    """Every way a parsed glb JSON chunk breaks the public-extras allowlist or the root rotation rule."""
    if not isinstance(glb_json, dict):
        return ['glTF JSON is not an object']
    errors = []
    if glb_json.get('extras'):
        errors.append('glTF top level carries extras')
    asset = glb_json.get('asset')
    if isinstance(asset, dict) and asset.get('extras'):
        errors.append('glTF asset carries extras')
    for key, label in _EXTRAS_COLLECTIONS:
        for index, item in enumerate(glb_json.get(key) if isinstance(glb_json.get(key), list) else []):
            if isinstance(item, dict) and item.get('extras'):
                errors.append(f'{label} {index} carries extras ({_keys(item["extras"])}); only nodes may')
            if key == 'meshes' and isinstance(item, dict):
                for p_index, primitive in enumerate(item.get('primitives') if isinstance(item.get('primitives'), list) else []):
                    if isinstance(primitive, dict) and primitive.get('extras'):
                        errors.append(f'mesh {index} primitive {p_index} carries extras')
    roots = 0
    nodes = glb_json.get('nodes')
    for index, node in enumerate(nodes if isinstance(nodes, list) else []):
        if not isinstance(node, dict) or not node.get('extras'):
            continue
        extras = node['extras']
        name = node.get('name', '')
        label = f'node {index} ({name})'
        if not isinstance(extras, dict):
            errors.append(f'{label}: extras is not an object')
            continue
        janus_type = extras.get('janus_type')
        if janus_type not in EXPORT_TYPES:
            errors.append(f'{label}: janus_type {janus_type!r} must not reach the public glb')
        allowed = allowed_extras(janus_type)
        for key in extras:
            if key not in allowed:
                errors.append(f'{label}: extras key {key!r} is not allowed on a {janus_type!r} node')
        if janus_type == 'ship':
            roots += 1
            errors.extend(_root_errors(index, node, extras))
    if roots != 1:
        errors.append(f'glb must have exactly one ship root node, found {roots}')
    return errors


def _keys(extras):
    return ', '.join(sorted(str(k) for k in extras)) if isinstance(extras, dict) else type(extras).__name__


# --- deckplan rules (reused from the server) ----------------------------------------------------------


def _plain_value(raw):
    return raw if isinstance(raw, str) else json.dumps(raw, separators=(',', ':'))


def rotation_errors(decks):
    """Lines naming each deck and its rotation when the rotations are invalid or mixed; [] when clean."""
    kind = deck_rotation.rotation_fault_kind(decks)
    if kind is None:
        return []
    heading = (
        'Invalid deck rotation: use 0, 90, 180 or 270.' if kind == 'invalid'
        else 'Mixed deck rotation: every deck must share one rotation.'
    )
    lines = [heading]
    for deck_id, raw in deck_rotation.rotation_summary(decks):
        lines.append(f'{deck_id}: rotation {_plain_value(raw)}')
    return lines


def door_structure_errors(decks):
    """The `core.door_contract` messages for every structurally faulty door."""
    return [issue.message for issue in door_contract.structural_errors(decks)]


def identity_errors(entries):
    """Faults in `(object_name, janus_type, janus_id)` tuples: a missing id on an owned type, a duplicate id,
    and an id whose kind prefix does not fit the type."""
    errors = []
    seen = {}
    for name, janus_type, janus_id in entries:
        has_id = isinstance(janus_id, str) and janus_id.strip() != ''
        if not has_id:
            if janus_type in OWNED_TYPES:
                errors.append(f'{name}: {janus_type} object has no janus_id')
            continue
        if janus_id in seen:
            errors.append(f'{name}: janus_id {janus_id!r} is already used by {seen[janus_id]}')
        else:
            seen[janus_id] = name
        prefix = janus_id.split(':', 1)[0]
        wanted = _ID_PREFIX_TYPES.get(prefix)
        if wanted is not None and janus_type in _ID_PREFIX_TYPES_ALL and janus_type not in wanted:
            errors.append(f'{name}: janus_id {janus_id!r} does not fit a {janus_type} object')
        elif wanted is None and janus_type in _ID_PREFIX_TYPES_ALL:
            errors.append(f'{name}: janus_id {janus_id!r} has an unknown kind prefix')
    return errors



def _wall_distance(deck, door):
    """The distance from a door's position to its wall, or None when the door cannot be resolved.

    The wall is every shared run between the door's two rooms, or the exterior boundary of its one room.
    No shared run at all means the door is far from any wall (infinity).
    """
    try:
        position = door.get('position')
        point = (position['x'], position['y'])
        if not all(_is_number(v) for v in point):
            return None
        rooms = {room.get('id'): room for room in deck.get('rooms', []) if isinstance(room, dict)}
        ids = [r for r in door.get('rooms', []) if r in rooms][:2]
        if not ids or len(ids) != min(2, len(door.get('rooms', []))):
            return None
        if len(ids) == 2:
            wall = door_geometry.find_all_shared_edges(rooms[ids[0]], rooms[ids[1]])
        else:
            pts = door_geometry.exterior_polyline(rooms[ids[0]])
            wall = [door_geometry.Seg(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
        if not wall:
            return math.inf
        return door_geometry.distance_to_wall(point, wall)
    except (KeyError, TypeError, AttributeError, IndexError, ValueError, ArithmeticError):
        return None


def _doors_by_id(decks):
    found = {}
    for deck in decks if isinstance(decks, list) else []:
        if not isinstance(deck, dict) or not isinstance(deck.get('doors'), list):
            continue
        for door in deck['doors']:
            if isinstance(door, dict) and isinstance(door.get('id'), str):
                found.setdefault(door['id'], (deck, door))
    return found


def _door_rooms(door):
    """`rooms a and b` or `room a`: the rooms a door joins, for a message."""
    names = [str(room) for room in door.get('rooms', []) if isinstance(room, str)][:2]
    if len(names) == 2:
        return f'rooms {names[0]} and {names[1]}'
    return f'room {names[0]}' if names else 'no rooms'


def door_wall_regressions(before, after):
    """Messages for each door that lay on its wall in `before` and does not in `after`.

    `before` and `after` are parsed `decks` lists. A door already off its wall before the change, a door that
    is missing from one side and a door whose rooms cannot be resolved are skipped, never raised on.
    """
    errors = []
    old = _doors_by_id(before)
    for door_id, (deck, door) in _doors_by_id(after).items():
        if door_id not in old:
            continue
        was = _wall_distance(*old[door_id])
        now = _wall_distance(deck, door)
        if was is None or now is None:
            continue
        if was <= door_geometry.ON_WALL_TOLERANCE < now:
            errors.append(f'door {door_id} (deck {deck.get("id")}, {_door_rooms(door)}): '
                          'lay on its wall before the change, now off it')
    return errors
