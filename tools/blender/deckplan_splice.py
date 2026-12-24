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
    apply_edits(text, edits) -> new text; edits maps janus_id to a `shapes.Shape`
"""

import math
import os
import re
import sys
from collections import Counter

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import janus_ids  # noqa: E402
import shapes  # noqa: E402

MAX_TEXT_BYTES = 2_000_000

_STR_TAG = 'tag:yaml.org,2002:str'
_NUMBER_TAGS = ('tag:yaml.org,2002:int', 'tag:yaml.org,2002:float')
_MERGE_TAG = 'tag:yaml.org,2002:merge'

_LOOP_KINDS = ('polygon', 'hull_polygon')
_RECT_FIELDS = ('x', 'y', 'w', 'h', 'chamfer')
_CIRCLE_FIELDS = ('cx', 'cy', 'r')


class SpliceError(ValueError):
    """An edit or a file the splicer cannot handle safely; the message says what and why."""


class MissingKeyError(SpliceError):
    """An edit needs a key the file does not have (a key insertion belongs to plan 14)."""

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
        if _truthy_seq(polygon):
            jid = self._make_id(janus_ids.room_polygon_id, room_id)
            loop = _read_loop(self.reader, polygon, f'{what} polygon')
            holes = []
            if _truthy_seq(pairs.get('holes')):
                holes = _read_loops(self.reader, pairs['holes'], f'{what} holes')
            values = {'polygon': loop.points(), 'holes': [h.points() for h in holes]}
            self.add(jid, 'polygon', deck_id, values, {'polygon': loop, 'holes': holes})
        elif _truthy_map(circle):
            jid = self._make_id(janus_ids.room_circle_id, room_id)
            cpairs = _pairs(circle, f'{what} circle')
            values = {f: self._field(cpairs, f, f'{what} circle') for f in _CIRCLE_FIELDS}
            self.add(jid, 'circle', deck_id, values, {'pairs': cpairs})
        else:
            for index, rect in enumerate(rects.value):
                jid = self._make_id(janus_ids.room_rect_id, room_id, index)
                rpairs = _pairs(rect, f'{what} rect {index}')
                values = {f: self._field(rpairs, f, f'{what} rect {index}') for f in _RECT_FIELDS[:4]}
                values['chamfer'] = self._field(rpairs, 'chamfer', f'{what} rect {index}', default=0)
                self.add(jid, 'rect', deck_id, values, {'pairs': rpairs})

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
        self.add(jid, 'door', deck_id, values, {'door': pairs, 'position': ppairs})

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


def _collect(text):
    root, data = parse_text(text)
    return _Collector().run(root)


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


def _check_values(jid, kind, values):
    if not isinstance(values, dict):
        raise SpliceError(f'{jid}: the new values are not a mapping')
    if kind == 'rect':
        _check_scalars(jid, values, ('x', 'y', 'w', 'h'), ('chamfer',))
    elif kind == 'circle':
        _check_scalars(jid, values, _CIRCLE_FIELDS)
    elif kind == 'door':
        _check_scalars(jid, values, ('x', 'y', 'angle'), ('width',))
    elif kind not in _LOOP_KINDS:
        raise SpliceError(f'{jid}: {kind} is not an editable kind')


def _plan_pairs(item, values, pairs, fields):
    spans = []
    for field in shapes.changed_fields(item.kind, item.values, values):
        node = pairs.get(field)
        if node is None:
            raise MissingKeyError(item.id, field)
        spans.append(_replace_number(item.id, field, node, values[field]))
    return spans


def _plan(item, shape):
    _check_values(item.id, item.kind, shape.values)
    if shapes.same_values(item.kind, item.values, shape.values):
        return []
    if item.kind == 'rect':
        return _plan_pairs(item, shape.values, item.nodes['pairs'], _RECT_FIELDS)
    raise SpliceError(f'{item.id}: editing a {item.kind} is not supported yet')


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


def _verify(old_text, new_text, old_items, intended):
    """Re-parse the result and prove it holds the intended values, nothing else moved, no comment was lost."""
    try:
        new_items = _collect(new_text)
    except SpliceError as exc:
        raise SpliceError(f'the edited text did not pass the check ({exc}); nothing was written') from exc
    if list(new_items) != list(old_items):
        raise SpliceError('the edited text did not pass the check (the owned ids changed); nothing was written')
    for jid, item in new_items.items():
        if jid in intended:
            if not shapes.same_values(item.kind, item.values, intended[jid].values):
                raise SpliceError(f'{jid}: the edited text did not read back as the intended values; nothing was written')
        elif item.values != old_items[jid].values:
            raise SpliceError(f'{jid}: the edit changed a value it was not asked to change; nothing was written')
    if _strip_owned(yaml.safe_load(old_text)) != _strip_owned(yaml.safe_load(new_text)):
        raise SpliceError('the edit changed something outside the owned geometry; nothing was written')
    lost = Counter(comments(old_text)) - Counter(comments(new_text))
    if lost:
        raise SpliceError(f'the edit would remove a comment ({next(iter(lost))!r}); nothing was written')


def apply_edits(text, edits):
    """The text with the edited geometry spliced in; the same string object when nothing differs.

    `edits` maps janus_id to a `shapes.Shape` of the item's own kind. A different kind is a conversion
    (plan 14). An unknown id, a deck, a non-finite or non-numeric value, an alias and a value the text
    cannot express raise SpliceError; a missing key raises MissingKeyError.
    """
    if not isinstance(edits, dict):
        raise SpliceError('edits must be a mapping of janus_id to shape')
    items = _collect(text)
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
                              'a change of kind is not supported here')
        item_spans = _plan(item, shape)
        if item_spans:
            spans.extend(item_spans)
            intended[jid] = shape
    if not spans:
        return text
    new_text = _splice(text, spans)
    _verify(text, new_text, items, intended)
    return new_text
