"""
deckplan_splice.py - write Blender geometry back into deckplan.yaml without touching anything else.

Pure Python (stdlib plus `yaml`), no `bpy` import: it loads under plain `python3`, so the splice is tested in
git on any machine (D-04). A `yaml.dump` would drop every comment and reorder keys, so this module never
serialises YAML. It finds the exact character span of each owned value with the YAML composer and replaces
only those spans in the original text (D-03). Unedited text is returned as the same string, so a second export
makes no diff.

What it can touch (the allowlist, D-01): `rooms[].rects`, `polygon`, `circle`, `holes`, `doors[].position`
and `width`, and the hull `polygon`, `polygons` and `holes` loops. Every other key is unreachable: edits are
keyed by `janus_id`, and the id table holds only owned nodes. Replacement text is built only from numbers
rendered by `shapes.format_number` plus brackets, commas, dashes and comments copied from the original text,
so no text from a Blender object reaches the file (T-43-10). The result is re-parsed and compared before it is
returned.

    owned_items(text)        -> {janus_id: {kind, deck_id, values}} in file order
    owned_rooms(text)        -> {room:<id>: {deck_id, kind, shape_keys}} in file order
    apply_edits(text, edits, conversions=None) -> new text; edits maps janus_id to a `shapes.Shape`;
                                conversions maps room:<id> to a polygon Shape for a rects or circle room

A reshape can also insert one allowlisted key the file lacks (`chamfer`, a door `width` or `angle`, a
`holes` list) and add or remove whole hole loops. Comments inside replaced text are re-emitted as
comment-only lines next to the new text, and the verification pass fails when one of them is missing.
"""

import argparse
import difflib
import json
import math
import os
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import janus_ids  # noqa: E402
import shapes  # noqa: E402
import ship_validate  # noqa: E402  (also puts the repository root on sys.path for `core`)
from core import deck_rotation, ship_fingerprint  # noqa: E402
from core.ship_scene import grid_center_for  # noqa: E402

_REPO_ROOT = os.path.dirname(os.path.dirname(_HERE))

MAX_TEXT_BYTES = 2_000_000
MAX_MODEL_BYTES = 262144
DEFAULT_DECK_SPACING = 3.2
SNAPSHOT_FORMAT = 1

_STR_TAG = 'tag:yaml.org,2002:str'
_NUMBER_TAGS = ('tag:yaml.org,2002:int', 'tag:yaml.org,2002:float')
_MERGE_TAG = 'tag:yaml.org,2002:merge'

_LOOP_KINDS = ('polygon', 'hull_polygon')
_SHAPE_GROUP = ('rects', 'circle', 'polygon', 'holes')   # the keys that together describe one room outline
_INSERTABLE_KEYS = ('chamfer', 'width', 'angle')   # the only keys a reshape may add to a mapping (D-01, D-03)
_RECT_FIELDS = ('x', 'y', 'w', 'h', 'chamfer')
_CIRCLE_FIELDS = ('cx', 'cy', 'r')


class SpliceError(ValueError):
    """An edit or a file the splicer cannot handle safely; the message says what and why."""


class MissingKeyError(SpliceError):
    """An edit needs a key the file has no place for (chamfer, width and angle are inserted; anything else is not)."""

    def __init__(self, janus_id, key):
        self.janus_id = janus_id
        self.key = key
        super().__init__(f"{janus_id}: the file has no '{key}' key to write; the key has to be inserted first")


# ---------------------------------------------------------------- parsing
def _check_tree(node, seen):
    """Refuse an alias (a node reached twice) and a merge key (`<<`) anywhere in the tree (A4d)."""
    if id(node) in seen:
        raise SpliceError('the file uses a YAML alias; aliases are not supported, write the values out')
    seen.add(id(node))
    if isinstance(node, yaml.MappingNode):
        for key, value in node.value:
            if getattr(key, 'tag', None) == _MERGE_TAG:
                raise SpliceError("the file uses a YAML merge key ('<<'); merge keys are not supported")
            _check_tree(key, seen)
            _check_tree(value, seen)
    elif isinstance(node, yaml.SequenceNode):
        for child in node.value:
            _check_tree(child, seen)


def parse_text(text):
    """The composed root node and the plain data of one YAML document; SpliceError otherwise (T-43-11)."""
    if not isinstance(text, str):
        raise SpliceError('the deckplan text is not a string')
    if len(text.encode('utf-8')) > MAX_TEXT_BYTES:
        raise SpliceError(f'the file is larger than {MAX_TEXT_BYTES} bytes')
    try:
        for event in yaml.parse(text, Loader=yaml.SafeLoader):
            if isinstance(event, yaml.AliasEvent) or getattr(event, 'anchor', None):
                raise SpliceError('the file uses a YAML anchor or alias; they are not supported, write the values out')
        root = yaml.compose(text, Loader=yaml.SafeLoader)
        data = yaml.safe_load(text)
    except yaml.YAMLError as exc:
        raise SpliceError(f'the file is not valid YAML: {exc}') from exc
    if not isinstance(root, yaml.MappingNode):
        raise SpliceError('the deckplan is not a YAML mapping')
    _check_tree(root, set())
    return root, data


# ---------------------------------------------------------------- reading the node tree
def _is_number_node(node):
    return isinstance(node, yaml.ScalarNode) and node.tag in _NUMBER_TAGS


class _Reader:
    """Turns scalar nodes into Python numbers with the SafeLoader constructors (never a full load)."""

    def __init__(self):
        self._loader = yaml.SafeLoader('')

    def number(self, node, what):
        if not _is_number_node(node):
            raise SpliceError(f'{what} is not a number')
        value = self._loader.construct_object(node, deep=True)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise SpliceError(f'{what} is not a finite number')
        return value

    def text(self, node):
        if isinstance(node, yaml.ScalarNode) and node.tag == _STR_TAG:
            return node.value
        return None


def _pairs(node, what):
    """key text -> value node for a mapping node (only plain string keys); duplicates raise."""
    if not isinstance(node, yaml.MappingNode):
        raise SpliceError(f'{what} is not a mapping')
    out = {}
    for key, value in node.value:
        if isinstance(key, yaml.ScalarNode) and key.tag == _STR_TAG:
            if key.value in out:
                raise SpliceError(f"{what} has the key '{key.value}' twice")
            out[key.value] = value
    return out


def _truthy_seq(node):
    return isinstance(node, yaml.SequenceNode) and len(node.value) > 0


def _truthy_map(node):
    return isinstance(node, yaml.MappingNode) and len(node.value) > 0


class _Vertex:
    __slots__ = ('node', 'xn', 'yn', 'x', 'y')

    def __init__(self, node, xn, yn, x, y):
        self.node, self.xn, self.yn, self.x, self.y = node, xn, yn, x, y


class _Loop:
    """One loop of [x, y] vertices: its sequence node and its vertices."""

    __slots__ = ('node', 'verts')

    def __init__(self, node, verts):
        self.node, self.verts = node, verts

    def points(self):
        return [[v.x, v.y] for v in self.verts]


class _Item:
    __slots__ = ('id', 'kind', 'deck_id', 'values', 'nodes')

    def __init__(self, jid, kind, deck_id, values, nodes):
        self.id, self.kind, self.deck_id, self.values, self.nodes = jid, kind, deck_id, values, nodes


class _Room:
    """One room mapping: its node, its kind (rects, circle or polygon) and every string-keyed pair in file order."""

    __slots__ = ('id', 'deck_id', 'kind', 'node', 'pairs')

    def __init__(self, room_id, deck_id, kind, node, pairs):
        self.id, self.deck_id, self.kind, self.node, self.pairs = room_id, deck_id, kind, node, pairs

    @property
    def key(self):
        return f'room:{self.id}'

    def pair(self, name):
        """(key node, value node) of the pair called `name`, or None."""
        for pair_name, key, value in self.pairs:
            if pair_name == name:
                return key, value
        return None

    def shape_keys(self):
        return [name for name, _, _ in self.pairs if name in _SHAPE_GROUP]


def _read_loop(reader, node, what):
    if not isinstance(node, yaml.SequenceNode):
        raise SpliceError(f'{what} is not a list of [x, y] points')
    verts = []
    for index, vertex in enumerate(node.value):
        if not isinstance(vertex, yaml.SequenceNode) or len(vertex.value) != 2:
            raise SpliceError(f'{what}: point {index} is not an [x, y] pair')
        xn, yn = vertex.value
        verts.append(_Vertex(vertex, xn, yn, reader.number(xn, f'{what}: point {index} x'),
                             reader.number(yn, f'{what}: point {index} y')))
    return _Loop(node, verts)


def _read_loops(reader, node, what):
    if not isinstance(node, yaml.SequenceNode):
        raise SpliceError(f'{what} is not a list of loops')
    return [_read_loop(reader, child, f'{what}[{i}]') for i, child in enumerate(node.value)]


class _Collector:
    def __init__(self):
        self.reader = _Reader()
        self.items = {}
        self.rooms = {}
        self.room_ids = set()
        self.door_ids = set()
        self.deck_ids = set()

    def add(self, jid, kind, deck_id, values, nodes):
        if jid in self.items:
            raise SpliceError(f'the id {jid} appears twice; every owned object needs its own id')
        self.items[jid] = _Item(jid, kind, deck_id, values, nodes)

    def _name(self, node, what):
        value = self.reader.text(node)
        if value is None:
            raise SpliceError(f'{what} needs a text id')
        return value

    def _make_id(self, build, *args):
        try:
            return build(*args)
        except janus_ids.IdError as exc:
            raise SpliceError(str(exc)) from exc

    # -- hull
    def hull(self, node, deck_id):
        what = 'the shared hull' if deck_id is None else f'the hull of deck {deck_id}'
        pairs = _pairs(node, what)
        outlines = []
        if _truthy_seq(pairs.get('polygon')):
            outlines.append(_read_loop(self.reader, pairs['polygon'], f'{what} polygon'))
        if _truthy_seq(pairs.get('polygons')):
            outlines.extend(_read_loops(self.reader, pairs['polygons'], f'{what} polygons'))
        for index, loop in enumerate(outlines):
            self._add_hull_loop(janus_ids.hull_polygon_id, deck_id, index, loop)
        if _truthy_seq(pairs.get('holes')):
            for index, loop in enumerate(_read_loops(self.reader, pairs['holes'], f'{what} holes')):
                self._add_hull_loop(janus_ids.hull_hole_id, deck_id, index, loop)

    def _add_hull_loop(self, build, deck_id, index, loop):
        jid = self._make_id(build, deck_id, index)
        self.add(jid, 'hull_polygon', deck_id, {'polygon': loop.points()}, {'loop': loop})

    # -- rooms
    def room(self, node, deck_id):
        pairs = _pairs(node, f'a room of deck {deck_id}')
        polygon, circle, rects = pairs.get('polygon'), pairs.get('circle'), pairs.get('rects')
        if not (_truthy_seq(polygon) or _truthy_map(circle) or _truthy_seq(rects)):
            return
        room_id = self._name(pairs.get('id'), f'a room of deck {deck_id}')
        if room_id in self.room_ids:
            raise SpliceError(f"the room id '{room_id}' appears twice; every room needs its own id")
        self.room_ids.add(room_id)
        what = f'room {room_id}'
        kind = 'polygon' if _truthy_seq(polygon) else 'circle' if _truthy_map(circle) else 'rects'
        room = _Room(room_id, deck_id, kind, node, [(key.value, key, value) for key, value in node.value
                                                    if isinstance(key, yaml.ScalarNode) and key.tag == _STR_TAG])
        self.rooms[room.key] = room
        if _truthy_seq(polygon):
            jid = self._make_id(janus_ids.room_polygon_id, room_id)
            loop = _read_loop(self.reader, polygon, f'{what} polygon')
            holes = []
            if _truthy_seq(pairs.get('holes')):
                holes = _read_loops(self.reader, pairs['holes'], f'{what} holes')
            values = {'polygon': loop.points(), 'holes': [h.points() for h in holes]}
            self.add(jid, 'polygon', deck_id, values, {'polygon': loop, 'holes': holes, 'room': room})
        elif _truthy_map(circle):
            jid = self._make_id(janus_ids.room_circle_id, room_id)
            cpairs = _pairs(circle, f'{what} circle')
            values = {f: self._field(cpairs, f, f'{what} circle') for f in _CIRCLE_FIELDS}
            self.add(jid, 'circle', deck_id, values, {'pairs': cpairs, 'mapping': circle})
        else:
            for index, rect in enumerate(rects.value):
                jid = self._make_id(janus_ids.room_rect_id, room_id, index)
                rpairs = _pairs(rect, f'{what} rect {index}')
                values = {f: self._field(rpairs, f, f'{what} rect {index}') for f in _RECT_FIELDS[:4]}
                values['chamfer'] = self._field(rpairs, 'chamfer', f'{what} rect {index}', default=0)
                self.add(jid, 'rect', deck_id, values, {'pairs': rpairs, 'mapping': rect})

    def _field(self, pairs, key, what, default=None):
        node = pairs.get(key)
        if node is None:
            if default is not None:
                return default
            raise SpliceError(f"{what} has no '{key}'")
        return self.reader.number(node, f"{what} '{key}'")

    # -- doors
    def door(self, node, deck_id):
        pairs = _pairs(node, f'a door of deck {deck_id}')
        door_id = self._name(pairs.get('id'), f'a door of deck {deck_id}')
        if door_id in self.door_ids:
            raise SpliceError(f"the door id '{door_id}' appears twice; every door needs its own id")
        self.door_ids.add(door_id)
        what = f'door {door_id}'
        if 'position' not in pairs:
            raise SpliceError(f"{what} has no 'position' mapping")
        ppairs = _pairs(pairs['position'], f'{what} position')
        jid = self._make_id(janus_ids.door_id, door_id)
        values = {
            'x': self._field(ppairs, 'x', f'{what} position'),
            'y': self._field(ppairs, 'y', f'{what} position'),
            'angle': self._field(ppairs, 'angle', f'{what} position', default=0),
            'width': self._field(pairs, 'width', what, default=1),
        }
        self.add(jid, 'door', deck_id, values, {'door': pairs, 'position': ppairs, 'door_node': node,
                                                'position_node': pairs['position']})

    # -- decks
    def deck(self, node):
        pairs = _pairs(node, 'a deck')
        deck_id = self._name(pairs.get('id'), 'a deck')
        if deck_id in self.deck_ids:
            raise SpliceError(f"the deck id '{deck_id}' appears twice; every deck needs its own id")
        self.deck_ids.add(deck_id)
        level = self._field(pairs, 'level', f'deck {deck_id}', default=0)
        self.add(self._make_id(janus_ids.deck_id, deck_id), 'deck', deck_id, {'level': level}, {})
        for key, value in node.value:
            name = key.value if isinstance(key, yaml.ScalarNode) else None
            if name == 'hull' and isinstance(value, yaml.MappingNode):
                self.hull(value, deck_id)
            elif name == 'rooms' and isinstance(value, yaml.SequenceNode):
                for room in value.value:
                    self.room(room, deck_id)
            elif name == 'doors' and isinstance(value, yaml.SequenceNode):
                for door in value.value:
                    self.door(door, deck_id)

    def run(self, root):
        for key, value in root.value:
            name = key.value if isinstance(key, yaml.ScalarNode) else None
            if name == 'hull' and isinstance(value, yaml.MappingNode):
                self.hull(value, None)
            elif name == 'decks' and isinstance(value, yaml.SequenceNode):
                for deck in value.value:
                    self.deck(deck)
        return self.items


def _collect_all(text):
    """(items by janus_id, rooms by `room:<id>`), both with their composed nodes."""
    root, data = parse_text(text)
    collector = _Collector()
    return collector.run(root), collector.rooms


def _collect(text):
    return _collect_all(text)[0]


def owned_rooms(text):
    """{`room:<id>`: {deck_id, kind, shape_keys}} for every room that has a shape, in file order.

    `kind` is `rects`, `circle` or `polygon` (the app prefers polygon, then circle, then rects);
    `shape_keys` lists the shape-group keys (`rects`, `circle`, `polygon`, `holes`) the room carries.
    """
    return {key: {'deck_id': room.deck_id, 'kind': room.kind, 'shape_keys': room.shape_keys()}
            for key, room in _collect_all(text)[1].items()}


def owned_items(text):
    """{janus_id: {kind, deck_id, values}} for every owned node, in file order (no node references)."""
    out = {}
    for jid, item in _collect(text).items():
        values = {k: ([list(p) for p in v] if k == 'polygon' else
                      [[list(p) for p in loop] for loop in v] if k == 'holes' else v)
                  for k, v in item.values.items()}
        out[jid] = {'kind': item.kind, 'deck_id': item.deck_id, 'values': values}
    return out


# ---------------------------------------------------------------- comments
def _line_comment(line):
    """The `#...` comment that ends `line` (outside a quoted scalar), or None."""
    quote = None
    prev = ''
    i = 0
    while i < len(line):
        ch = line[i]
        if quote:
            if quote == '"' and ch == '\\':
                i += 2
                continue
            if ch == quote:
                if quote == "'" and line[i + 1:i + 2] == "'":
                    i += 2
                    continue
                quote = None
                prev = ch
        elif ch in '\'"' and (prev == '' or prev in '-:,[{?'):
            quote = ch
            prev = ch
        elif ch == '#' and (i == 0 or line[i - 1] in ' \t'):
            return line[i:]
        elif not ch.isspace():
            prev = ch
        i += 1
    return None


def comments(text):
    """Every `#...` comment of the text, one string per line that has one, in order."""
    out = []
    for line in text.split('\n'):
        comment = _line_comment(line.rstrip('\r'))
        if comment is not None:
            out.append(comment)
    return out


# ---------------------------------------------------------------- planning replacements
def _replace_number(jid, key, node, value):
    """One replacement (start, end, text) for an int or float scalar node; anything else is refused."""
    if not _is_number_node(node):
        raise SpliceError(f"{jid}: the '{key}' value in the file is not a plain number, so it cannot be replaced")
    return (node.start_mark.index, node.end_mark.index, shapes.format_number(value))


def _finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _check_scalars(jid, values, required, optional=()):
    for field in required:
        if field not in values:
            raise SpliceError(f"{jid}: the new values have no '{field}'")
    for field in tuple(required) + tuple(optional):
        if field in values and not _finite(values[field]):
            raise SpliceError(f"{jid}: the new value of '{field}' is not a finite number ({values[field]!r})")


def _check_loop(jid, loop, what):
    if not isinstance(loop, (list, tuple)) or len(loop) < 3:
        raise SpliceError(f'{jid}: {what} needs at least 3 points')
    for point in loop:
        if not isinstance(point, (list, tuple)) or len(point) != 2 or not all(_finite(c) for c in point):
            raise SpliceError(f'{jid}: {what} has a point that is not a finite [x, y] pair')


def _check_values(jid, kind, values):
    if not isinstance(values, dict):
        raise SpliceError(f'{jid}: the new values are not a mapping')
    if kind == 'rect':
        _check_scalars(jid, values, ('x', 'y', 'w', 'h'), ('chamfer',))
    elif kind == 'circle':
        _check_scalars(jid, values, _CIRCLE_FIELDS)
    elif kind == 'door':
        _check_scalars(jid, values, ('x', 'y', 'angle'), ('width',))
    elif kind in _LOOP_KINDS:
        _check_loop(jid, values.get('polygon'), 'the outline')
        if kind == 'polygon':
            holes = values.get('holes') or []
            if not isinstance(holes, (list, tuple)):
                raise SpliceError(f'{jid}: the holes are not a list of loops')
            for index, hole in enumerate(holes):
                _check_loop(jid, hole, f'hole {index}')
    else:
        raise SpliceError(f'{jid}: {kind} is not an editable kind')


def _insert_pair(jid, mapping, key, value, text):
    """One span that adds `key: value` as the last pair of `mapping` (A29); the file's own style is kept.

    A flow mapping gets `, key: value` after its last value (or `key: value` inside an empty `{}`); a block
    mapping gets one new line at its key column after the line that holds its last value, so that line's
    trailing comment stays where it is.
    """
    if key not in _INSERTABLE_KEYS:
        raise SpliceError(f"{jid}: '{key}' is not a key a reshape may add (only {', '.join(_INSERTABLE_KEYS)})")
    if not isinstance(mapping, yaml.MappingNode):
        raise MissingKeyError(jid, key)
    pair = f'{key}: {shapes.format_number(value)}'
    if mapping.flow_style:
        if not mapping.value:
            at = mapping.start_mark.index + 1
            return [(at, at, pair)]
        at = _value_end(mapping.value[-1][1])
        return [(at, at, f', {pair}')]
    last_key, last_value = mapping.value[-1]
    at, before, after = _line_after(text, _pair_end(text, last_key, last_value))
    return [(at, at, f'{before}{" " * mapping.value[0][0].start_mark.column}{pair}{after}')]


def _plan_pairs(item, values, text):
    spans = []
    pairs = item.nodes['pairs']
    for field in shapes.changed_fields(item.kind, item.values, values):
        node = pairs.get(field)
        if node is None:
            if item.kind == 'rect' and field == 'chamfer':
                spans.extend(_insert_pair(item.id, item.nodes['mapping'], field, values[field], text))
                continue
            raise MissingKeyError(item.id, field)
        spans.append(_replace_number(item.id, field, node, values[field]))
    return spans


def _plan_door(item, values, text):
    spans = []
    for field in shapes.changed_fields('door', item.values, values):
        pairs = item.nodes['door'] if field == 'width' else item.nodes['position']
        node = pairs.get(field)
        if node is None:
            mapping = item.nodes['door_node'] if field == 'width' else item.nodes['position_node']
            spans.extend(_insert_pair(item.id, mapping, field, values[field], text))
            continue
        spans.append(_replace_number(item.id, field, node, values[field]))
    return spans


# -- loops: vertex lists spliced item by item (A4b)
def _pair_text(point):
    return f'[{shapes.format_number(point[0])}, {shapes.format_number(point[1])}]'


def _eol(text, index):
    """(content end, next line start, newline text) of the line holding `index`."""
    j = text.find('\n', index)
    if j < 0:
        return len(text), len(text), '\n'
    if j > index and text[j - 1] == '\r':
        return j - 1, j + 1, '\r\n'
    return j, j + 1, '\n'


def _runs(indexes):
    """Consecutive runs [a, b) of a sorted list of vertex indexes."""
    runs = []
    for i in indexes:
        if runs and runs[-1][1] == i:
            runs[-1][1] = i + 1
        else:
            runs.append([i, i + 1])
    return runs


def _align(old, new):
    """(replaced {old index: new point}, deleted {old index}, inserts {old index: [points]}).

    An insert at index p goes before old vertex p, that is after vertex p - 1 (before the first for p = 0).
    """
    replaced, deleted, inserts = {}, set(), {}
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if tag == 'equal':
            continue
        if tag == 'insert':
            inserts[i1] = new[j1:j2]
        elif tag == 'delete':
            deleted.update(range(i1, i2))
        else:
            paired = min(i2 - i1, j2 - j1)
            for t in range(paired):
                replaced[i1 + t] = new[j1 + t]
            if i2 - i1 > paired:
                deleted.update(range(i1 + paired, i2))
            elif j2 - j1 > paired:
                inserts[i1 + paired] = new[j1 + paired:j2]
    return replaced, deleted, inserts


def _vertex_spans(jid, vertex, point):
    spans = []
    if shapes.quantise(vertex.x) != shapes.quantise(point[0]):
        spans.append(_replace_number(jid, 'x', vertex.xn, point[0]))
    if shapes.quantise(vertex.y) != shapes.quantise(point[1]):
        spans.append(_replace_number(jid, 'y', vertex.yn, point[1]))
    return spans


def _check_plain(jid, loop, text):
    """A vertex count change needs plain numbers written as one-line [x, y] pairs."""
    for vertex in loop.verts:
        if vertex.xn.style is not None or vertex.yn.style is not None:
            raise SpliceError(f'{jid}: a point is written as a quoted number, so adding or removing points '
                              'cannot be done safely; change the point count in the file by hand')
        node = vertex.node
        if not node.flow_style or '\n' in text[node.start_mark.index:node.end_mark.index]:
            raise SpliceError(f'{jid}: a point is written over several lines (a block-style vertex), so adding or '
                              'removing points cannot be done safely; change the point count in the file by hand')


def _comment_lines(span, newline):
    """Each comment found in `span` as a comment-only line at the indentation of the line it was on."""
    out = []
    for line in span.split('\n'):
        line = line.rstrip('\r')
        comment = _line_comment(line)
        if comment is not None:
            out.append(re.match(r'[ \t]*', line).group(0) + comment + newline)
    return ''.join(out)


def _flow_rewrite(jid, loop, new, text):
    """A flow loop that holds a comment is rewritten whole; its comments follow as comment-only lines."""
    node = loop.node
    start, end = node.start_mark.index, node.end_mark.index
    line_start = text.rfind('\n', 0, start) + 1
    indent = re.match(r'[ \t]*', text[line_start:]).group(0)
    content_end, _, newline = _eol(text, end)
    if not re.fullmatch(r'\s*(#.*)?', text[end:content_end]):
        raise SpliceError(f'{jid}: the points share their line with other content and hold a comment, so adding or '
                          'removing points cannot keep the comment; change the point count in the file by hand')
    spans = [(start, end, '[' + ', '.join(_pair_text(p) for p in new) + ']')]
    kept = [indent + c + newline for c in comments(text[start:end])]
    if kept:
        spans.append((content_end, content_end, newline + ''.join(kept).rstrip('\r\n')))
    return spans


def _flow_changes(nodes, deleted, inserts, render):
    """Spans that delete and insert items of a flow list: `nodes` are the old item nodes, `render` writes an item."""
    n = len(nodes)
    spans = []
    for a, b in _runs(sorted(deleted)):
        if b < n:
            spans.append((nodes[a].start_mark.index, nodes[b].start_mark.index, ''))
        else:
            spans.append((nodes[a - 1].end_mark.index, nodes[b - 1].end_mark.index, ''))
    for p, items in inserts.items():
        body = ', '.join(render(q) for q in items)
        if p < n:
            at = nodes[p].start_mark.index
            spans.append((at, at, body + ', '))
        else:
            at = nodes[n - 1].end_mark.index
            spans.append((at, at, ', ' + body))
    return spans


def _block_lines(jid, loop, text):
    """Per vertex (line start, content end, next line start, newline, owns its line)."""
    info = []
    for index, vertex in enumerate(loop.verts):
        start = vertex.node.start_mark.index
        line_start = text.rfind('\n', 0, start) + 1
        prefix = text[line_start:start]
        content_end, next_start, newline = _eol(text, vertex.node.end_mark.index)
        own = prefix.count('-') == 1
        if not re.fullmatch(r'[ \t]*(-[ \t]+)+', prefix) or (index > 0 and not own) or \
                not re.fullmatch(r'\s*(#.*)?', text[vertex.node.end_mark.index:content_end]):
            raise SpliceError(f'{jid}: point {index} shares its line with other content, so adding or removing '
                              'points cannot be done safely; change the point count in the file by hand')
        info.append((line_start, content_end, next_start, newline, own))
    return info


def _block_changes(jid, loop, deleted, inserts, text):
    verts, n = loop.verts, len(loop.verts)
    info = _block_lines(jid, loop, text)
    indent = ' ' * loop.node.start_mark.column
    spans = []
    for a, b in _runs(sorted(deleted)):
        newline = info[a][3]
        if a == 0 and not info[0][4]:
            # the first point shares its line with the parent's dash (`- - [x, y]`): keep that prefix
            start, end = info[0][0], verts[b].node.start_mark.index
            prefix = text[start:verts[0].node.start_mark.index]
            spans.append((start, end, _comment_lines(text[start:end], newline) + prefix))
        else:
            start, end = info[a][0], info[b - 1][2]
            spans.append((start, end, _comment_lines(text[start:end], newline)))
    for p, points in inserts.items():
        if p == 0:
            at = verts[0].node.start_mark.index
            newline = info[0][3]
            spans.append((at, at, ''.join(f'{_pair_text(q)}{newline}{indent}- ' for q in points)))
        else:
            at = info[p - 1][1]
            newline = info[p - 1][3]
            spans.append((at, at, ''.join(f'{newline}{indent}- {_pair_text(q)}' for q in points)))
    return spans


def _plan_loop(jid, loop, new_points, text):
    """Replacements that turn the vertices of `loop` into `new_points`."""
    old = [(shapes.quantise(v.x), shapes.quantise(v.y)) for v in loop.verts]
    new = [(shapes.quantise(p[0]), shapes.quantise(p[1])) for p in new_points]
    if old == new:
        return []
    if len(old) == len(new):
        spans = []
        for vertex, point in zip(loop.verts, new):
            spans.extend(_vertex_spans(jid, vertex, point))
        return spans
    _check_plain(jid, loop, text)
    replaced, deleted, inserts = _align(old, new)
    if loop.node.flow_style and '#' in text[loop.node.start_mark.index:loop.node.end_mark.index]:
        return _flow_rewrite(jid, loop, new, text)
    spans = []
    for index, point in replaced.items():
        spans.extend(_vertex_spans(jid, loop.verts[index], point))
    if loop.node.flow_style:
        spans.extend(_flow_changes([v.node for v in loop.verts], deleted, inserts, _pair_text))
    else:
        spans.extend(_block_changes(jid, loop, deleted, inserts, text))
    return spans


def _plan_polygon(item, values, text):
    spans = []
    changed = shapes.changed_fields('polygon', item.values, values)
    if 'polygon' in changed:
        spans.extend(_plan_loop(item.id, item.nodes['polygon'], values['polygon'], text))
    if 'holes' in changed:
        spans.extend(_plan_holes(item, values.get('holes') or [], text))
    return spans


# -- pairs, lines and comments (conversions, key insertion, hole lists)
def _value_end(node):
    """The offset just after the last character of a value (a block collection's own end mark runs past it)."""
    if isinstance(node, yaml.ScalarNode) or node.flow_style:
        return node.end_mark.index
    if isinstance(node, yaml.SequenceNode):
        return _value_end(node.value[-1]) if node.value else node.end_mark.index
    return _value_end(node.value[-1][1]) if node.value else node.end_mark.index


def _pair_end(text, key, value):
    """The offset just after a pair's value; an empty value (`holes:`) ends at the colon."""
    if isinstance(value, yaml.ScalarNode) and value.start_mark.index == value.end_mark.index:
        colon = text.find(':', key.end_mark.index)
        return colon + 1 if colon >= 0 else key.end_mark.index
    return _value_end(value)


def _newline_style(text):
    return '\r\n' if '\r\n' in text else '\n'


def _tail_ok(text, index):
    """(content end, next line start, newline) of the line holding `index`; the rest of it must be blank or a comment."""
    content_end, next_start, newline = _eol(text, index)
    if next_start == content_end == len(text):
        newline = _newline_style(text)
    if not re.fullmatch(r'[ \t]*(#.*)?', text[index:content_end]):
        raise SpliceError('the value shares its line with other content, so it cannot be rewritten safely; '
                          'move the other content to its own line in the file')
    return content_end, next_start, newline


def _line_after(text, index):
    """(insert offset, text before, text after) that put a new line directly after the line holding `index`."""
    content_end, next_start, newline = _tail_ok(text, index)
    if next_start >= len(text) and not text.endswith('\n'):
        return len(text), newline, ''
    return next_start, '', newline


def _line_start(text, index):
    return text.rfind('\n', 0, index) + 1


def _pair_lines(jid, text, key, value):
    """(line start, key start, value end, content end, next line start, newline) of a pair that owns its lines."""
    key_start = key.start_mark.index
    line_start = _line_start(text, key_start)
    if text[line_start:key_start].strip(' \t') != '':
        raise SpliceError(f"{jid}: the key '{key.value}' shares its line with another key or a dash, so it cannot "
                          'be rewritten safely; put it on its own line in the file')
    value_end = _pair_end(text, key, value)
    content_end, next_start, newline = _tail_ok(text, value_end)
    return line_start, key_start, value_end, content_end, next_start, newline


def _span_comments(jid, span):
    """The comments of a span that holds only numbers, punctuation and comments; a quote outside a comment is refused."""
    out = []
    for line in span.split('\n'):
        line = line.rstrip('\r')
        comment = _line_comment(line)
        code = line[:len(line) - len(comment)] if comment is not None else line
        if "'" in code or '"' in code:
            raise SpliceError(f'{jid}: the shape in the file holds a quoted value, so it cannot be replaced safely; '
                              'write the numbers without quotes first')
        if comment is not None:
            out.append(comment)
    return out


def _comment_block(comments, column, newline):
    """The comments as comment-only lines at `column`, each led by a newline."""
    return ''.join(f'{newline}{" " * column}{c}' for c in comments)


def _group_text(key_name, key_col, item_col, points, newline):
    """`polygon:` plus one `- [x, y]` line per vertex; the first line carries no indent (it starts mid-line)."""
    lines = [f'{key_name}:'] + [f'{" " * item_col}- {_pair_text(p)}' for p in points]
    return newline.join(lines)


def _holes_text(key_col, item_col, holes, newline, first_indent=True):
    """`holes:` plus one `- - [x, y]` line and continuation lines per hole."""
    lines = [f'{" " * key_col if first_indent else ""}holes:']
    for hole in holes:
        lines.append(f'{" " * item_col}- - {_pair_text(hole[0])}')
        lines.extend(f'{" " * (item_col + 2)}- {_pair_text(p)}' for p in hole[1:])
    return newline.join(lines)


def _item_column(key, value):
    """Where the sequence dashes of a pair sit: the old first item's column, else the key's column."""
    if isinstance(value, yaml.SequenceNode) and not value.flow_style and value.value:
        return value.start_mark.column
    return key.start_mark.column


def _check_droppable(room):
    """A rect or circle may only be dropped when it holds nothing but its shape numbers."""
    for name, allowed in (('rects', _RECT_FIELDS), ('circle', _CIRCLE_FIELDS)):
        pair = room.pair(name)
        if pair is None:
            continue
        value = pair[1]
        pieces = value.value if isinstance(value, yaml.SequenceNode) else [value]
        for piece in pieces:
            if isinstance(piece, yaml.MappingNode):
                extra = [k.value for k, _ in piece.value if isinstance(k, yaml.ScalarNode) and k.value not in allowed]
                if extra:
                    raise SpliceError(f"room {room.id}: the {name} entry has the key '{extra[0]}', which a polygon "
                                      'cannot carry; move it out of the shape first')


def _plan_conversion(room, shape, text):
    """Replace the shape group of a rects or circle room by `polygon:` (and `holes:`) at the same place."""
    if room.node.flow_style:
        raise SpliceError(f'{room.key}: the room is written as one flow mapping; write it as a block mapping before '
                          'changing its shape')
    group = [pair for pair in room.pairs if pair[0] in _SHAPE_GROUP]
    if not group:
        raise SpliceError(f'{room.key}: the room has no shape key to replace')
    _check_droppable(room)
    values = shape.values
    _, first_key, first_value = group[0]
    line_start, key_start, value_end, content_end, next_start, newline = _pair_lines(room.key, text, first_key, first_value)
    key_col = first_key.start_mark.column
    item_col = _item_column(first_key, first_value)
    new_text = _group_text('polygon', key_col, item_col, values['polygon'], newline)
    holes = values.get('holes') or []
    if holes:
        new_text += newline + _holes_text(key_col, item_col, holes, newline)
    comments = _span_comments(room.key, text[key_start:value_end])
    spans = [(key_start, value_end, new_text)]
    for _, key, value in group[1:]:
        ls, _ks, _ve, _ce, ns, _nl = _pair_lines(room.key, text, key, value)
        comments.extend(_span_comments(room.key, text[ls:ns]))
        spans.append((ls, ns, ''))
    if comments:
        spans.append((content_end, content_end, _comment_block(comments, key_col, newline)))
    return spans



# -- hole lists: whole loops added to or removed from a polygon room (A29)
def _rendered_loop(points):
    return '[' + ', '.join(_pair_text(p) for p in points) + ']'


def _loop_item_lines(jid, loop, text):
    """(line start, next line start, line prefix, newline) of a hole loop that is one item of a block list."""
    start = loop.node.start_mark.index
    line_start = _line_start(text, start)
    prefix = text[line_start:start]
    if not re.fullmatch(r'[ \t]*-[ \t]+', prefix):
        raise SpliceError(f'{jid}: a hole shares its line with other content, so adding or removing a hole loop '
                          'cannot be done safely; edit the hole list in the file by hand')
    _, next_start, newline = _tail_ok(text, _value_end(loop.node))
    return line_start, next_start, prefix, newline


def _hole_item_lines(reference, prefix, points):
    """The lines of one new hole item in the style of `reference`, led by its list prefix (`    - `)."""
    if reference.node.flow_style:
        return [prefix + _rendered_loop(points)]
    column = ' ' * len(prefix)
    return [prefix + '- ' + _pair_text(points[0])] + [column + '- ' + _pair_text(p) for p in points[1:]]


def _align_loops(old, new):
    """(replaced {old index: new loop}, deleted {old index}, inserts {old index: [loops]}) by loop equivalence.

    Loops that are equivalent (same outline whatever the start vertex) are kept; the loops between two kept
    ones are paired by position, and the surplus on either side is deleted or inserted.
    """
    n, m = len(old), len(new)
    table = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            if shapes.loops_equivalent(old[i], new[j]):
                table[i][j] = table[i + 1][j + 1] + 1
            else:
                table[i][j] = max(table[i + 1][j], table[i][j + 1])
    anchors = []
    i = j = 0
    while i < n and j < m:
        if shapes.loops_equivalent(old[i], new[j]):
            anchors.append((i, j))
            i, j = i + 1, j + 1
        elif table[i + 1][j] >= table[i][j + 1]:
            i += 1
        else:
            j += 1
    anchors.append((n, m))
    replaced, deleted, inserts = {}, set(), {}
    prev_i = prev_j = 0
    for ai, aj in anchors:
        old_gap, new_gap = list(range(prev_i, ai)), list(range(prev_j, aj))
        paired = min(len(old_gap), len(new_gap))
        for t in range(paired):
            replaced[old_gap[t]] = new[new_gap[t]]
        deleted.update(old_gap[paired:])
        if len(new_gap) > paired:
            inserts[ai] = [new[k] for k in new_gap[paired:]]
        prev_i, prev_j = ai + 1, aj + 1
    return replaced, deleted, inserts


def _plan_hole_list(item, holes_node, old, new, text):
    """Both lists are non-empty and differ in length: align them and splice the loops item by item."""
    replaced, deleted, inserts = _align_loops([loop.points() for loop in old], new)
    spans = []
    for index, points in replaced.items():
        spans.extend(_plan_loop(item.id, old[index], points, text))
    if holes_node.flow_style:
        if '#' in text[holes_node.start_mark.index:holes_node.end_mark.index]:
            raise SpliceError(f'{item.id}: the holes are a flow list that holds a comment, so adding or removing a '
                              'hole loop cannot keep the comment; edit the hole list in the file by hand')
        spans.extend(_flow_changes([loop.node for loop in old], deleted, inserts, _rendered_loop))
        return spans
    lines = [_loop_item_lines(item.id, loop, text) for loop in old]
    for a, b in _runs(sorted(deleted)):
        start, end = lines[a][0], lines[b - 1][1]
        spans.append((start, end, _comment_lines(text[start:end], lines[a][3])))
    n = len(old)
    for p, loops in inserts.items():
        reference = old[p] if p < n else old[n - 1]
        _, _, prefix, newline = lines[min(p, n - 1)]
        rows = [row for points in loops for row in _hole_item_lines(reference, prefix, points)]
        if p < n:
            at = lines[p][0]
            spans.append((at, at, ''.join(row + newline for row in rows)))
        else:
            at, before, after = _line_after(text, _value_end(old[n - 1].node))
            spans.append((at, at, before + newline.join(rows) + after))
    return spans


def _remove_holes_pair(item, room, text):
    """Every hole was removed: delete the `holes` pair, keeping its comments as comment-only lines."""
    pair = room.pair('holes')
    if pair is None:
        raise SpliceError(f'{item.id}: the holes to remove were not found in the file')
    line_start, _ks, _ve, _ce, next_start, newline = _pair_lines(item.id, text, *pair)
    return [(line_start, next_start, _comment_lines(text[line_start:next_start], newline))]


def _add_holes_pair(item, room, holes, text):
    """The first hole loops of a polygon room: replace an empty `holes` pair, else add one after `polygon`."""
    polygon_pair = room.pair('polygon')
    existing = room.pair('holes')
    line_start, key_start, value_end, content_end, next_start, newline = _pair_lines(
        item.id, text, *(existing or polygon_pair))
    key = (existing or polygon_pair)[0]
    item_col = _item_column(*polygon_pair)
    if existing:
        comments = _span_comments(item.id, text[key_start:value_end])
        spans = [(key_start, value_end, _holes_text(key.start_mark.column, item_col, holes, newline, False))]
        if comments:
            spans.append((content_end, content_end, _comment_block(comments, key.start_mark.column, newline)))
        return spans
    at, before, after = _line_after(text, value_end)
    return [(at, at, before + _holes_text(key.start_mark.column, item_col, holes, newline) + after)]


def _plan_holes(item, new, text):
    old = item.nodes['holes']
    room = item.nodes['room']
    if len(old) == len(new):
        spans = []
        for loop, points in zip(old, new):
            if not shapes.loops_equivalent(loop.points(), points):
                spans.extend(_plan_loop(item.id, loop, points, text))
        return spans
    if not new:
        return _remove_holes_pair(item, room, text)
    if not old:
        return _add_holes_pair(item, room, new, text)
    return _plan_hole_list(item, room.pair('holes')[1], old, new, text)


def _plan(item, shape, text):
    _check_values(item.id, item.kind, shape.values)
    if shapes.same_values(item.kind, item.values, shape.values):
        return []
    values = shape.values
    if item.kind in ('rect', 'circle'):
        return _plan_pairs(item, values, text)
    if item.kind == 'door':
        return _plan_door(item, values, text)
    if item.kind == 'polygon':
        return _plan_polygon(item, values, text)
    return _plan_loop(item.id, item.nodes['loop'], values['polygon'], text)


def _splice(text, spans):
    """Apply (start, end, replacement) spans cut from the original text; overlapping spans are refused."""
    ordered = sorted(spans, key=lambda s: (s[0], s[1]))
    pieces = []
    cursor = 0
    for start, end, replacement in ordered:
        if start < cursor:
            raise SpliceError('two edits touch the same part of the file; edit them one at a time')
        pieces.append(text[cursor:start])
        pieces.append(replacement)
        cursor = end
    pieces.append(text[cursor:])
    return ''.join(pieces)


# ---------------------------------------------------------------- verification
_OWNED_ROOM_KEYS = ('rects', 'polygon', 'circle', 'holes')
_OWNED_HULL_KEYS = ('polygon', 'polygons', 'holes')


def _strip_hull(hull):
    if isinstance(hull, dict):
        for key in _OWNED_HULL_KEYS:
            hull.pop(key, None)


def _strip_owned(data):
    """The data with every owned geometry path removed, so what is left must be untouched by an edit."""
    if not isinstance(data, dict):
        return data
    _strip_hull(data.get('hull'))
    decks = data.get('decks')
    for deck in decks if isinstance(decks, list) else []:
        if not isinstance(deck, dict):
            continue
        _strip_hull(deck.get('hull'))
        for room in deck.get('rooms') if isinstance(deck.get('rooms'), list) else []:
            if isinstance(room, dict):
                for key in _OWNED_ROOM_KEYS:
                    room.pop(key, None)
        for door in deck.get('doors') if isinstance(deck.get('doors'), list) else []:
            if isinstance(door, dict):
                door.pop('position', None)
                door.pop('width', None)
    return data


def _ordered(data):
    """The data with every mapping as an ordered list of pairs, so a moved key shows as a difference."""
    if isinstance(data, dict):
        return [(key, _ordered(value)) for key, value in data.items()]
    if isinstance(data, list):
        return [_ordered(value) for value in data]
    return data


def _expected_ids(old_items, converted):
    """The ids the edited text must hold: a converted room's old ids collapse into its polygon id at the first."""
    out = []
    emitted = set()
    for jid in old_items:
        parsed = janus_ids.parse_id(jid)
        room_key = f'room:{parsed.parts[0]}' if parsed.kind in ('room_rect', 'room_circle', 'room_polygon') else None
        if room_key in converted:
            if room_key not in emitted:
                emitted.add(room_key)
                out.append(converted[room_key])
        else:
            out.append(jid)
    return out


def _verify(old_text, new_text, old_items, intended, converted=None):
    """Re-parse the result and prove it holds the intended values, nothing else moved, no comment was lost.

    `converted` maps a converted room key to its new polygon id (`room:<id>` -> `room:<id>:polygon`).
    """
    try:
        new_items = _collect(new_text)
    except SpliceError as exc:
        raise SpliceError(f'the edited text did not pass the check ({exc}); nothing was written') from exc
    if list(new_items) != _expected_ids(old_items, converted or {}):
        raise SpliceError('the edited text did not pass the check (the owned ids changed); nothing was written')
    for jid, item in new_items.items():
        if jid in intended:
            if not shapes.same_values(item.kind, item.values, intended[jid].values):
                raise SpliceError(f'{jid}: the edited text did not read back as the intended values; nothing was written')
        elif item.values != old_items[jid].values:
            raise SpliceError(f'{jid}: the edit changed a value it was not asked to change; nothing was written')
    if _ordered(_strip_owned(yaml.safe_load(old_text))) != _ordered(_strip_owned(yaml.safe_load(new_text))):
        raise SpliceError('the edit changed something outside the owned geometry; nothing was written')
    lost = Counter(comments(old_text)) - Counter(comments(new_text))
    if lost:
        raise SpliceError(f'the edit would remove a comment ({next(iter(lost))!r}); nothing was written')


def _quantised_polygon(shape):
    """The polygon values as they are written: every number rounded to the file's three decimals."""
    values = shape.values
    return shapes.Shape('polygon', {
        'polygon': [[shapes.quantise(x), shapes.quantise(y)] for x, y in values['polygon']],
        'holes': [[[shapes.quantise(x), shapes.quantise(y)] for x, y in hole] for hole in (values.get('holes') or [])],
    })


def _plan_conversions(conversions, rooms, edits, text):
    """(spans, intended, converted) for `conversions`: room key -> polygon Shape."""
    if not isinstance(conversions, dict):
        raise SpliceError('conversions must be a mapping of room key to shape')
    spans, intended, converted = [], {}, {}
    for key, shape in conversions.items():
        room = rooms.get(key) if isinstance(key, str) else None
        if room is None:
            raise SpliceError(f'{key!r} is not a room key of this file; a conversion is keyed room:<room id>')
        if getattr(shape, 'kind', None) != 'polygon':
            raise SpliceError(f'{key}: a reshaped room is written as a polygon, not as {getattr(shape, "kind", None)!r}')
        if room.kind == 'polygon':
            raise SpliceError(f'{key}: conversion is for a room that is rects or circle; a polygon room is edited '
                              f'through its own id {key}:polygon')
        _check_values(key, 'polygon', shape.values)
        clash = [jid for jid in edits if jid.startswith(f'{key}:')]
        if clash:
            raise SpliceError(f'{key}: {clash[0]} is edited as well, but a conversion replaces every id of the room')
        spans.extend(_plan_conversion(room, shape, text))
        new_id = f'{key}:polygon'
        intended[new_id] = _quantised_polygon(shape)
        converted[key] = new_id
    return spans, intended, converted


def apply_edits(text, edits, conversions=None):
    """The text with the edited geometry spliced in; the same string object when nothing differs.

    `edits` maps janus_id to a `shapes.Shape` of the item's own kind. `conversions` maps a room key
    `room:<id>` to a polygon `shapes.Shape` for a room that is `rects` or `circle`: its shape group is
    replaced by `polygon:` (and `holes:`) in place and the room is then found as `room:<id>:polygon`.
    An unknown id, a deck, a non-finite or non-numeric value, an alias and a value the text cannot
    express raise SpliceError.
    """
    if not isinstance(edits, dict):
        raise SpliceError('edits must be a mapping of janus_id to shape')
    items, rooms = _collect_all(text)
    spans = []
    intended = {}
    for jid, shape in edits.items():
        item = items.get(jid)
        if item is None:
            raise SpliceError(f'{jid} is not an owned id of this file')
        if item.kind == 'deck':
            raise SpliceError(f'{jid}: a deck has nothing Blender may write')
        if getattr(shape, 'kind', None) != item.kind:
            raise SpliceError(f'{jid}: the edit is a {getattr(shape, "kind", None)!r} but the item is a {item.kind!r}; '
                              'a change of kind is a conversion, pass it as `conversions`')
        item_spans = _plan(item, shape, text)
        if item_spans:
            spans.extend(item_spans)
            intended[jid] = shape
    converted = {}
    if conversions:
        more, more_intended, converted = _plan_conversions(conversions, rooms, edits, text)
        spans.extend(more)
        intended.update(more_intended)
    if not spans:
        return text
    new_text = _splice(text, spans)
    _verify(text, new_text, items, intended, converted)
    return new_text


# ---------------------------------------------------------------- atomic write
def write_atomic(path, text):
    """Write `text` to `path` through a temp file in the same directory, fsync, then `os.replace` (T-43-12).

    The target is never half written: a failure removes the temp file and leaves the target as it was.
    An existing file keeps its permission bits.
    """
    path = os.fspath(path)
    directory = os.path.dirname(os.path.abspath(path))
    fd, tmp = tempfile.mkstemp(dir=directory, prefix=os.path.basename(path) + '.', suffix='.tmp43')
    try:
        with os.fdopen(fd, 'wb') as handle:
            handle.write(text.encode('utf-8'))
            handle.flush()
            os.fsync(handle.fileno())
        try:
            mode = os.stat(path).st_mode & 0o7777
        except OSError:
            mode = 0o644 & ~_umask()
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def _umask():
    mask = os.umask(0)
    os.umask(mask)
    return mask


# ---------------------------------------------------------------- snapshot
def _read_yaml_file(path, limit):
    """Text of a file read as UTF-8; SpliceError for a missing, oversized or unreadable file."""
    try:
        if path.stat().st_size > limit:
            raise SpliceError(f'{path.name}: larger than {limit} bytes')
        return path.read_text(encoding='utf-8')
    except SpliceError:
        raise
    except (OSError, UnicodeDecodeError) as exc:
        raise SpliceError(f'{path.name}: cannot be read ({type(exc).__name__})') from exc


def _deck_spacing(directory):
    path = directory / 'model.yaml'
    if not path.exists():
        return DEFAULT_DECK_SPACING
    try:
        data = yaml.safe_load(_read_yaml_file(path, MAX_MODEL_BYTES))
    except yaml.YAMLError as exc:
        raise SpliceError(f'model.yaml: not valid YAML ({exc})') from exc
    value = data.get('deck_spacing') if isinstance(data, dict) else None
    if value is None:
        return DEFAULT_DECK_SPACING
    if not _finite(value):
        raise SpliceError(f'model.yaml: deck_spacing is not a number ({value!r})')
    return value


def snapshot(ship_dir, slug=None):
    """The owned YAML values of a ship keyed by janus_id, plus what the Blender import needs to know.

    `{format, slug, fingerprint, grid_center, rotation, rotation_errors, deck_spacing, items}`. The rotation is
    the common deck rotation as an int (0 when every deck omits it), or None when the decks disagree or one is
    invalid (`rotation_errors` then holds the lines). Reads only; never writes to the ship directory (T-43-11).
    """
    directory = Path(ship_dir)
    text = _read_yaml_file(directory / 'deckplan.yaml', MAX_TEXT_BYTES)
    items = owned_items(text)
    plan = parse_text(text)[1]
    try:
        fingerprint = ship_fingerprint.fingerprint_ship_dir(directory)
    except ship_fingerprint.FingerprintError as exc:
        raise SpliceError(str(exc)) from exc
    decks = plan.get('decks') if isinstance(plan.get('decks'), list) else []
    errors = ship_validate.rotation_errors(decks)
    rotation = None
    if not errors:
        first = next((d for d in decks if isinstance(d, dict)), {})
        rotation = deck_rotation.normalized_rotation(first.get('rotation'))
    return {
        'format': SNAPSHOT_FORMAT,
        'slug': slug if slug is not None else directory.name,
        'fingerprint': fingerprint,
        'grid_center': grid_center_for(plan),
        'rotation': rotation,
        'rotation_errors': errors,
        'deck_spacing': _deck_spacing(directory),
        'items': items,
    }


def main(argv=None):
    """`snapshot <slug> [--ship-dir DIR] [--work-dir DIR]`: write `<work-dir>/<slug>.owned.json`; exit 2 on error."""
    parser = argparse.ArgumentParser(prog='deckplan_splice.py', description='Deckplan geometry splicer tools.')
    commands = parser.add_subparsers(dest='command', required=True)
    snap = commands.add_parser('snapshot', help='write the owned YAML values of a ship as JSON for the Blender import')
    snap.add_argument('slug')
    snap.add_argument('--ship-dir', default=None, help='default: data/ships/<slug> under the repository root')
    snap.add_argument('--work-dir', default=None, help='default: tools/blender/out')
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:  # argparse already printed the usage line; keep exit 2 for any bad command line
        return exc.code if isinstance(exc.code, int) else 2
    if not ship_validate.slug_ok(args.slug):
        print(f'error: {args.slug!r} is not a valid ship slug (lowercase letters, digits, _ and -)', file=sys.stderr)
        return 2
    ship_dir = args.ship_dir or os.path.join(_REPO_ROOT, 'data', 'ships', args.slug)
    work_dir = args.work_dir or os.path.join(_HERE, 'out')
    try:
        payload = json.dumps(snapshot(ship_dir, args.slug), sort_keys=False, indent=2, allow_nan=False) + '\n'
        os.makedirs(work_dir, exist_ok=True)
        write_atomic(os.path.join(work_dir, f'{args.slug}.owned.json'), payload)
    except (SpliceError, OSError, ValueError) as exc:
        print(f'error: {exc}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
