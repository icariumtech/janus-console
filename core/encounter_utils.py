"""
Shared encounter-map utilities used by both the encounter API view and
the SSE payload builder.
"""
import copy

# Phase 35: how many decks either side of the active deck are sent as ghosts (D-01).
ADJACENT_DECK_RADIUS = 2

# Allowlist of room keys that may reach a player on a ghost deck (D-08).
# No doors, poi, details, vents, names or descriptions: a ghost is geometry only.
GHOST_ROOM_KEYS = ('id', 'rects', 'circle', 'polygon', 'holes')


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
            top_poi.append({
                'id': poi_id,
                'type': entry.get('type', 'item'),
                'room': room['id'],
                'position': pos,
                'name': entry.get('label') or entry.get('name') or entry.get('icon', 'POI'),
                'icon': entry.get('icon', ''),
                'status': entry.get('status'),
                'description': entry.get('description'),
            })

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


def ghost_room(room: dict) -> dict:
    """
    Build a NEW ghost room dict by copying only the allowlisted keys (D-08).

    Never `dict(room)` or `{**room}`: an unknown authored key must not be
    forwarded to players.
    """
    return {key: copy.deepcopy(room[key]) for key in GHOST_ROOM_KEYS if key in room}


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
    (D-06, D-18) so hidden geometry never leaves it via this channel.
    """
    ghosts = []
    for deck in select_adjacent_decks(decks, active_deck_id, radius):
        ghost = {
            'id': deck['id'],
            'name': deck.get('name', deck['id']),
            'level': deck.get('level', 1),
            'rotation': deck.get('rotation', 0),
            'unit_size': deck.get('unit_size', 40),
            'rooms': [
                ghost_room(room)
                for room in deck.get('rooms') or []
                if not is_room_hidden(visibility, room.get('id'))
            ],
        }
        if deck.get('hull'):
            ghost['hull'] = copy.deepcopy(deck['hull'])
        ghosts.append(ghost)
    return ghosts
