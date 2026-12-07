"""
Shared encounter-map utilities used by both the encounter API view and
the SSE payload builder.
"""
import copy
import logging
import math

from core.wire_json import wire_non_finite

logger = logging.getLogger(__name__)

# Phase 35: how many decks either side of the active deck are sent as ghosts (D-01).
ADJACENT_DECK_RADIUS = 2

# Allowlists of keys that may reach a player on a ghost deck (D-08), applied at
# every nesting depth. No doors, poi, details, vents, names or descriptions: a
# ghost is geometry only, and an unknown authored key is never forwarded.
GHOST_ROOM_KEYS = ('id', 'rects', 'circle', 'polygon', 'holes')
GHOST_RECT_KEYS = ('x', 'y', 'w', 'h', 'chamfer')
GHOST_CIRCLE_KEYS = ('cx', 'cy', 'r')
GHOST_HULL_KEYS = ('polygon', 'polygons', 'holes')

# G-35-1: the COMPLETE list of keys a deck-hull entry may carry to a player. No
# room, door, POI, detail, vent, name or description is ever read from a deck.
DECK_HULL_ENTRY_KEYS = ('id', 'level', 'unit_size', 'rotation', 'hull')


def normalize_deck_poi(deck: dict) -> dict:
    """
    Flatten room-level POI entries into the top-level `poi` list.

    Room-level format (supported):
      rooms:
        - id: airlock
          poi:
            - icon: airlock
              label: "Tender Dock"
              type: item          # optional, default 'item'
              position: {x, y}   # optional, default room center
              shaft: <id>        # optional, ladder/elevator stops sharing an id form one shaft (Phase 36)

    Full top-level format still works unchanged.
    Generated IDs use pattern: {room_id}_poi_{index}
    """
    if not deck or not isinstance(deck.get('rooms'), list):
        return deck

    top_poi = list(deck.get('poi') or [])
    existing_ids = {p.get('id') for p in top_poi if p.get('id')}

    for room in deck['rooms']:
        room_poi = room.get('poi')
        if not room_poi:
            continue

        # Compute room center from rects (fallback to circle center or 0,0)
        rects = room.get('rects') or []
        if rects:
            cx = sum(r['x'] + r['w'] / 2 for r in rects) / len(rects)
            cy = sum(r['y'] + r['h'] / 2 for r in rects) / len(rects)
        elif room.get('circle'):
            cx, cy = room['circle']['cx'], room['circle']['cy']
        elif room.get('polygon'):
            pts = room['polygon']
            cx = sum(p[0] for p in pts) / len(pts)
            cy = sum(p[1] for p in pts) / len(pts)
        else:
            cx, cy = 0, 0

        for idx, entry in enumerate(room_poi):
            # Skip if this looks like a fully-specified top-level POI already merged
            if entry.get('room') and entry.get('id') in existing_ids:
                continue
            poi_id = entry.get('id') or f"{room['id']}_poi_{idx}"
            pos = entry.get('position') or {'x': cx, 'y': cy}
            flat = {
                'id': poi_id,
                'type': entry.get('type', 'item'),
                'room': room['id'],
                'position': pos,
                'name': entry.get('label') or entry.get('name') or entry.get('icon', 'POI'),
                'icon': entry.get('icon', ''),
                'status': entry.get('status'),
                'description': entry.get('description'),
            }
            # Phase 36 D-01: carried only when authored, so every other POI keeps its exact shape.
            if entry.get('shaft') is not None:
                flat['shaft'] = entry['shaft']
            top_poi.append(flat)

    deck = dict(deck)
    deck['poi'] = top_poi
    return deck


def is_room_hidden(visibility: dict, room_id) -> bool:
    """
    True only when the room's visibility is explicitly False (D-18).

    Mirrors the client predicate `roomVisibility[id] !== false`: a missing key
    or True stays visible, so a fresh campaign with an empty visibility map
    shows ghosts fully rather than empty.
    """
    return visibility.get(room_id) is False


def _in_hidden_room(visibility: dict, room_id) -> bool:
    """Hidden only for a string room id the map explicitly sets False (an unhashable id never reaches `.get`)."""
    return isinstance(room_id, str) and is_room_hidden(visibility, room_id)


def withhold_hidden_room_pois(deck, visibility):
    """
    `deck` without any POI that sits in a hidden room (Phase 39 D-R4, T-39-03).

    Removes every dict entry of the flattened `poi` list whose string `room` is
    hidden (name, status, description, icon and position go with it), and
    empties the raw room-level `poi` list of every hidden room, which
    `normalize_deck_poi` leaves in place. Returns the input unchanged when
    `deck` is not a dict or `visibility` is not a non-empty dict; otherwise a NEW
    shallow copy in which only the touched lists and rooms are new objects. A
    POI that is not a dict, or whose `room` is not a string, is kept.
    """
    if not isinstance(deck, dict) or not isinstance(visibility, dict) or not visibility:
        return deck
    result = dict(deck)
    if isinstance(deck.get('poi'), list):
        result['poi'] = [
            entry for entry in deck['poi']
            if not (isinstance(entry, dict) and _in_hidden_room(visibility, entry.get('room')))
        ]
    if isinstance(deck.get('rooms'), list):
        result['rooms'] = [
            {**room, 'poi': []}
            if isinstance(room, dict) and isinstance(room.get('poi'), list) and _in_hidden_room(visibility, room.get('id'))
            else room
            for room in deck['rooms']
        ]
    return result


def withhold_hidden_vents(deck, vents_visible):
    """
    `deck` without its `vents` unless the GM has revealed them (Phase 39 D-R1, T-39-04).

    Vents are one GM-toggled layer for the whole deck: only `vents_visible is True`
    lets the authored list through. Returns the input unchanged when `deck` is not
    a dict (or when vents are revealed), otherwise a NEW shallow copy without the key.
    """
    if not isinstance(deck, dict) or vents_visible is True:
        return deck
    return {key: value for key, value in deck.items() if key != 'vents'}


def _valid_decks(decks) -> list:
    """Keep, in input order, only the decks that are dicts with a string id and a list of rooms."""
    if not isinstance(decks, list):
        return []
    return [
        d for d in decks
        if isinstance(d, dict) and isinstance(d.get('id'), str) and isinstance(d.get('rooms'), list)
    ]


def _authored_room_ids(deck) -> set:
    """
    The set of string room ids authored on ONE deck.

    Empty for a deck that is not a dict or whose rooms are not a list; non-dict
    or id-less room entries are ignored; a repeat inside the deck counts once.
    """
    if not isinstance(deck, dict) or not isinstance(deck.get('rooms'), list):
        return set()
    return {
        room['id'] for room in deck['rooms']
        if isinstance(room, dict) and isinstance(room.get('id'), str)
    }


def colliding_room_ids(decks) -> set:
    """
    Room ids that occur on more than one deck of the WHOLE `decks` list (D-22).

    User-approved interim safeguard and a deliberate exception to D-18's
    exact-match rule: the reveal map is one flat room-id map, so a shared id
    would let a reveal on one deck show a different room on another. D-19
    renames the repo data; the live data directory is renamed by hand, so until
    then `build_adjacent_decks` drops these ids from every ghost deck. The 35-06
    GM path applies the identical rule (`collidingRoomIds`) so GM and player
    ghosts match. A repeat inside a single deck is not a collision. Never raises.
    """
    if not isinstance(decks, list):
        return set()
    seen = set()
    collisions = set()
    for deck in decks:
        ids = _authored_room_ids(deck)
        collisions |= seen & ids
        seen |= ids
    return collisions


def select_adjacent_decks(decks: list, active_deck_id: str, radius: int = ADJACENT_DECK_RADIUS) -> list:
    """
    Pick up to `radius` decks below and `radius` above the active deck (D-01).

    Selection is index-based over the deckplan sorted by level ascending, so
    gaps in level numbers still give neighbours. The active deck is never its
    own neighbour; an unknown active id gives none.
    """
    ordered = sorted(decks, key=lambda d: d.get('level', 0))
    active_index = next((i for i, d in enumerate(ordered) if d.get('id') == active_deck_id), None)
    if active_index is None:
        return []
    below = ordered[max(0, active_index - radius):active_index]
    above = ordered[active_index + 1:active_index + 1 + radius]
    return below + above


def ghost_hull(hull) -> dict | None:
    """Copy only the allowlisted hull keys that hold lists; None when nothing survives."""
    if not isinstance(hull, dict):
        return None
    result = {
        key: copy.deepcopy(hull[key])
        for key in GHOST_HULL_KEYS
        if isinstance(hull.get(key), list)
    }
    return result or None


def ghost_room(room) -> dict | None:
    """
    Build a NEW ghost room dict by copying only allowlisted keys, key by key (D-08).

    Never `dict(room)` or `{**room}`: an unknown authored key must not be
    forwarded to players, at any nesting depth. Returns None for a room that is
    not a dict or has no string id.
    """
    if not isinstance(room, dict) or not isinstance(room.get('id'), str):
        return None
    ghost = {'id': room['id']}
    if isinstance(room.get('rects'), list):
        ghost['rects'] = [
            {key: copy.deepcopy(rect[key]) for key in GHOST_RECT_KEYS if key in rect}
            for rect in room['rects'] if isinstance(rect, dict)
        ]
    if isinstance(room.get('circle'), dict):
        circle = room['circle']
        ghost['circle'] = {key: copy.deepcopy(circle[key]) for key in GHOST_CIRCLE_KEYS if key in circle}
    for key in ('polygon', 'holes'):
        if isinstance(room.get(key), list):
            ghost[key] = copy.deepcopy(room[key])
    return ghost


def build_adjacent_decks(
    decks: list,
    active_deck_id: str,
    visibility: dict,
    radius: int = ADJACENT_DECK_RADIUS,
) -> list:
    """
    The ONLY player-facing builder for neighbour-deck (ghost) data.

    Returns new dicts for the neighbours of the active deck in level order:
    id, name, level, rotation, unit_size, rooms and, only when authored, hull.
    A room whose visibility is explicitly False is dropped on the server
    (D-06, D-18) so hidden geometry never leaves it via this channel, and a room
    id that collides across decks is dropped from every ghost (D-22, computed
    over the whole deck list). Malformed decks are skipped; an unexpected error
    is logged at WARNING and yields [] so the player sees the active deck alone.
    """
    try:
        collisions = colliding_room_ids(decks)
        ghosts = []
        for deck in select_adjacent_decks(_valid_decks(decks), active_deck_id, radius):
            rooms = []
            for room in deck['rooms']:
                ghost = ghost_room(room)
                if ghost is None or ghost['id'] in collisions or is_room_hidden(visibility, ghost['id']):
                    continue
                rooms.append(ghost)
            entry = {
                'id': deck['id'],
                'name': deck.get('name', deck['id']),
                'level': deck.get('level', 1),
                'rotation': deck.get('rotation', 0),
                'unit_size': deck.get('unit_size', 40),
                'rooms': rooms,
            }
            hull = ghost_hull(deck.get('hull'))
            if hull:
                entry['hull'] = hull
            ghosts.append(wire_non_finite(entry))
        return ghosts
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        logger.warning('adjacent decks omitted: %s', exc)
        return []


def _finite_number(value, default):
    """`value` when it is a finite int/float (bool excluded), else `default`."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return default
    return value if math.isfinite(value) else default


def build_deck_hulls(decks) -> list:
    """
    The player-facing builder for the full-location hull list (G-35-1).

    One NEW dict per deck of the location, in authored order, whichever deck is
    active: id, level, unit_size, rotation and, only when authored, the
    allowlisted hull outline. It exists so the stack step is identical for every
    active deck, and it amends D-17 for this one additive field: it never reads
    `rooms`, so no hidden-room data can pass through it. A deck without a hull
    still gets an entry (its unit_size and rotation place the shared hull).
    level, unit_size and rotation are coerced to finite numbers, falling back to
    1, 40 and 0, so authored non-numeric data never reaches a player.
    Entries that are not dicts with a string id are skipped. An unexpected error
    is logged at WARNING and yields [] so the payload is still built (T-35-22).
    """
    if not isinstance(decks, list):
        return []
    try:
        entries = []
        for deck in decks:
            if not isinstance(deck, dict) or not isinstance(deck.get('id'), str):
                continue
            entry = {
                'id': deck['id'],
                'level': _finite_number(deck.get('level'), 1),
                'unit_size': _finite_number(deck.get('unit_size'), 40),
                'rotation': _finite_number(deck.get('rotation'), 0),
            }
            hull = ghost_hull(deck.get('hull'))
            if hull:
                entry['hull'] = hull
            entries.append(entry)
        return entries
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        logger.warning('deck hulls omitted: %s', exc)
        return []


def wire_colliding_room_ids(
    decks: list,
    active_deck_id: str,
    visibility: dict,
    radius: int = ADJACENT_DECK_RADIUS,
) -> list:
    """
    The player wire list `location_data.map.colliding_room_ids` (D-22, D-08, D-17).

    Sorted ids that collide across the location's decks AND are authored on a deck
    this payload sends (the active deck plus the emitted neighbours, chosen with
    the same selection `build_adjacent_decks` uses). It reads the AUTHORED rooms,
    not the ghost rooms (those have the colliding ids dropped). It never names an
    id that lives only on out-of-window decks and never names an explicitly hidden
    room (the client predicate `roomVisibility[id] !== false` already hides those).
    The location-wide ghost DROP in `build_adjacent_decks` is unaffected. Lets the
    client filter the transient exiting ghost with the same rule (35-09).
    """
    try:
        valid = _valid_decks(decks)
        sent = [d for d in valid if d['id'] == active_deck_id]
        sent += select_adjacent_decks(valid, active_deck_id, radius)
        on_sent = set()
        for deck in sent:
            on_sent |= _authored_room_ids(deck)
        return sorted(
            room_id for room_id in colliding_room_ids(decks) & on_sent
            if not is_room_hidden(visibility, room_id)
        )
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        logger.warning('colliding room ids omitted: %s', exc)
        return []
