"""
janus_ids.py - stable text identity for every Blender object the pipeline owns.

Pure Python, stdlib only, no `bpy` import: it loads under plain `python3`, so the
rules are tested in git on any machine (no Blender).

A `janus_id` is built only from YAML ids and an index, never from a Blender object
name (names change on rename and gain `.001` on duplicate). Re-import and write-back
match objects by this id.

    deck:<deck>                       a deck collection
    room:<room>:rect:<i>              piece i of a rect room (a multi-rect room is one object per rect)
    room:<room>:polygon               a polygon room (outline plus holes)
    room:<room>:circle                a circle room
    door:<door>                       a door
    hull:shared:<i>                   shared hull outline i
    hull:deck:<deck>:<i>              per-deck hull outline i
    hull:shared:hole:<j>              shared hull hole j
    hull:deck:<deck>:hole:<j>         per-deck hull hole j
    prop:<name>                       a prop

A name part may not contain a colon (it would make the id ambiguous and let an
authored id forge another object's identity), so the constructors raise `IdError`.
The literals `shared`, `deck` and `hole` are fixed segments in fixed positions, so a
deck or room that happens to be called `shared` or `hole` cannot collide.
"""

from collections import namedtuple

# Custom-property names written on every owned Blender object.
PROP_ID = 'janus_id'
PROP_TYPE = 'janus_type'
PROP_BASELINE = 'janus_baseline'
PROP_FINGERPRINT = 'janus_geometry_fingerprint'
PROP_DROPPED_DOORS = 'janus_dropped_doors'   # root property: JSON list of the door ids the import skipped

ParsedId = namedtuple('ParsedId', ['kind', 'parts'])


class IdError(ValueError):
    """A janus_id or one of its name parts is malformed."""


def _name(value, what):
    if not isinstance(value, str) or not value:
        raise IdError(f'{what} must be a non-empty string, got {value!r}')
    if ':' in value:
        raise IdError(f'{what} {value!r} contains a colon; rename it in the YAML (a colon would make the janus_id ambiguous)')
    return value


def _index(value, what):
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise IdError(f'{what} must be a non-negative integer, got {value!r}')
    return value


def deck_id(deck):
    return f'deck:{_name(deck, "deck id")}'


def room_rect_id(room, index):
    return f'room:{_name(room, "room id")}:rect:{_index(index, "rect index")}'


def room_polygon_id(room):
    return f'room:{_name(room, "room id")}:polygon'


def room_circle_id(room):
    return f'room:{_name(room, "room id")}:circle'


def door_id(door):
    return f'door:{_name(door, "door id")}'


def hull_polygon_id(deck, index):
    """Hull outline `index`; `deck=None` means the shared hull."""
    i = _index(index, 'hull outline index')
    if deck is None:
        return f'hull:shared:{i}'
    return f'hull:deck:{_name(deck, "deck id")}:{i}'


def hull_hole_id(deck, index):
    """Hull hole loop `index`; `deck=None` means the shared hull."""
    j = _index(index, 'hull hole index')
    if deck is None:
        return f'hull:shared:hole:{j}'
    return f'hull:deck:{_name(deck, "deck id")}:hole:{j}'


def prop_id(name):
    return f'prop:{_name(name, "prop name")}'


def _parse_index(text, original):
    if not text.isascii() or not text.isdigit() or str(int(text)) != text:
        raise IdError(f'janus_id {original!r} has a bad index {text!r}')
    return int(text)


def parse_id(text):
    """Invert the constructors: returns ParsedId(kind, parts).

    kind is one of deck, room_rect, room_polygon, room_circle, door, hull_polygon,
    hull_hole, prop. parts is a tuple: the name parts, then the integer index.
    A hull's deck part is None for the shared hull.
    """
    if not isinstance(text, str) or not text:
        raise IdError(f'janus_id must be a non-empty string, got {text!r}')
    seg = text.split(':')
    if any(not s for s in seg):
        raise IdError(f'janus_id {text!r} has an empty segment')
    head, n = seg[0], len(seg)
    if head == 'deck' and n == 2:
        return ParsedId('deck', (seg[1],))
    if head == 'door' and n == 2:
        return ParsedId('door', (seg[1],))
    if head == 'prop' and n == 2:
        return ParsedId('prop', (seg[1],))
    if head == 'room':
        if n == 3 and seg[2] == 'polygon':
            return ParsedId('room_polygon', (seg[1],))
        if n == 3 and seg[2] == 'circle':
            return ParsedId('room_circle', (seg[1],))
        if n == 4 and seg[2] == 'rect':
            return ParsedId('room_rect', (seg[1], _parse_index(seg[3], text)))
    if head == 'hull':
        if n == 3 and seg[1] == 'shared':
            return ParsedId('hull_polygon', (None, _parse_index(seg[2], text)))
        if n == 4 and seg[1] == 'shared' and seg[2] == 'hole':
            return ParsedId('hull_hole', (None, _parse_index(seg[3], text)))
        if n == 4 and seg[1] == 'deck':
            return ParsedId('hull_polygon', (seg[2], _parse_index(seg[3], text)))
        if n == 5 and seg[1] == 'deck' and seg[3] == 'hole':
            return ParsedId('hull_hole', (seg[2], _parse_index(seg[4], text)))
    raise IdError(f'janus_id {text!r} is not a recognised identity')
