"""
Ladder and elevator shafts in the stacked deck view (Phase 36).

A shaft is an optional author-chosen id (`shaft: main_ladder`) on a ladder or
elevator POI (D-01, D-02). POIs on different decks of one location that share the
id are drawn as one column in the iso stack. This module is the ONLY place that
decides which shaft stops reach a player (D-13):

- `attach_ghost_shaft_pois` adds, to every neighbour (ghost) deck, the stops of that
  deck as allowlisted `{shaft, icon, position}` dicts. Stops are assembled by one helper
  from `GHOST_POI_KEYS`, never by copying an authored POI, so no label, description,
  status or room can leak (same rule as `ghost_room`).
- D-13 amendment (user-approved 2026-11-24): the player view matches the GM view. When AT
  LEAST ONE stop of a shaft sits in a revealed room, the WHOLE shaft is sent, the stops in
  hidden rooms included, as geometry only. A shaft with no revealed stop sends nothing and
  its hidden stops change no byte of the response. `shaft_view` is that view; validity
  (`validate_shafts`) is judged over it, so a bad hidden stop invalidates a revealed shaft
  exactly as it does for the GM. A stop in a room id that collides across decks (D-22) is
  still dropped: on a ghost deck always, on the active deck when its room is hidden.
- `hidden_active_shaft_stops` is the active deck's share of that rule (wire for the active
  deck, user-approved 2026-11-28): the hidden-room ends of drawn shafts as `{shaft, icon,
  position}`, sent in `location_data.map.hidden_shaft_stops` and never in `current_deck`.
- `withhold_hidden_shaft_pois` removes shaft-bearing POIs of hidden rooms from the
  ACTIVE deck, so a hidden stop is absent from `location_data.map.current_deck` altogether
  (that withholding is NOT relaxed; only the geometry travels, in `hidden_shaft_stops`).
- `withhold_player_deck_fog` is the one fog composition (shaft stops, every POI of a hidden room,
  vents unless revealed) for a player deck; the active deck and the ship-deck fields both call it.
- `withhold_ship_deck_fog` applies it to the ship-deck fields (`ship_deck_data`, `ship_deck_all_decks`),
  which ride in every payload whatever the view type, per request and without touching the
  cached ship deck (T-36-20, Phase 39 G-1). BRIDGE ship maps draw no shafts (Phase 35 D-21),
  so a hidden end has nothing to draw there.

Ship-deck owner rule (a user amendment under D-13, user-approved 2026-11-22). The room
visibility map is ONE flat dict keyed by room id with no location key; `api_switch_view`
replaces it with every room id of the newly selected ENCOUNTER location set to False; the
campaign ship can itself be that location; and 14 room ids are shared between repo
deckplans (bridge and corridor_3 among them). Reading the map by id alone would hide the
Morrigan's own stops during an encounter elsewhere. So the map applies to the ship-deck
fields only when it belongs to the ship (`visibility_owner_slug` equals the ship slug) or
when its owner cannot be established (fail closed). The owner is the location whose rooms the
map holds, recorded in `encounter_visibility_owner_slug` whenever the map is replaced; a
location with no deckplan changes neither the map nor its owner. Accepted consequences, both
user-approved: (1) Morrigan shaft stops on room ids shared with another location are sent
to players in the ship-deck fields during encounters at that other location; (2) while the
GM keeps a ship room hidden during an encounter on the ship, a shaft POI in that room is
absent from the BRIDGE ship map data until the room is revealed. `location_data.map`
keeps the literal rule with no owner exception.

Every POI of a hidden room is withheld on the active deck (Phase 39 D-R4,
`withhold_hidden_room_pois`) and on the ship-deck fields (Phase 39 G-1, same owner rule), shaft
stops through the shaft filter here and every other POI through its room-level sibling in
`core.encounter_utils`. While the map provably belongs to another location the ship-deck fields
keep the ship's POIs (user-approved accepted risk T-39-38, extending AR-36-03).

Vents on the ship-deck fields follow `encounter_vents_visible` alone, exactly like the active deck
(Phase 39 D-R1, D-10, T-39-35, user decision 2026-12-07): `withhold_player_deck_fog` is the one
composition both paths call, and the owner rule never gates vents.

`validate_shafts` is the canonical rule set (D-01 to D-04, D-15): it groups the stops of
one location by their explicit `shaft` id, decides the kind from the icon alone, checks
pairwise grid alignment, orders stops by deck level (pass-through is valid) and reports
nine issue codes. It applies no fog: GM-facing callers pass the whole location, the
player wire passes `shaft_view`. With the optional authored `shafts:` block it also gives every
drawable shaft its `size` and reports an unusable size or an entry with no stops (D-23). The golden file
`core/tests/fixtures/shaft_vectors.json` pins it for this module and the TypeScript mirror.

Every function is pure (no framework imports, so a bare interpreter can import this
module), never mutates its input (the loader hands out cached dicts) and never raises on
malformed authored data.
"""
import logging
import math

from core.encounter_utils import (
    ADJACENT_DECK_RADIUS, _valid_decks, colliding_room_ids, is_room_hidden, normalize_deck_poi,
    select_adjacent_decks, withhold_hidden_room_pois, withhold_hidden_vents,
)

logger = logging.getLogger(__name__)

# Exact icon names that make a POI a shaft stop (D-02). Membership is exact: no prefix match.
LADDER_ICONS = ('ladder', 'ladder top', 'ladder bottom')
ELEVATOR_ICONS = ('elevator', 'elevator to top', 'elevator to bottom')

# The COMPLETE list of keys a player may receive on a ghost stop (D-13). No room, id,
# label, name, status or description: the client needs only where to draw the cap.
GHOST_POI_KEYS = ('shaft', 'icon', 'position')


def _coord(value):
    """`value` when it is a finite int or float (a bool, NaN, infinity and a huge int are not), else None."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        return value if math.isfinite(value) else None
    except OverflowError:
        return None


def shaft_kind(icon):
    """'ladder', 'elevator' or None by exact icon membership; a non-string gives None."""
    if not isinstance(icon, str):
        return None
    if icon in LADDER_ICONS:
        return 'ladder'
    if icon in ELEVATOR_ICONS:
        return 'elevator'
    return None


def _is_shaft_poi(entry) -> bool:
    return isinstance(entry, dict) and entry.get('shaft') is not None


def _is_hidden_room(visibility: dict, room_id) -> bool:
    """Hidden only for a string room id the map explicitly sets False (an unhashable id never reaches `.get`)."""
    return isinstance(room_id, str) and is_room_hidden(visibility, room_id)


def _allowlisted_stop(shaft, icon, x, y) -> dict:
    """
    The ONE place a stop that reaches a player is assembled (D-13, review IN-02).

    Returns a NEW dict holding exactly the keys of `GHOST_POI_KEYS`, built by iterating the
    constant, so the documented allowlist and the wire cannot drift apart: a key added to the
    constant without a value here fails loudly instead of silently shipping an authored field.
    `position` is a NEW `{x, y}` dict.
    """
    values = {'shaft': shaft, 'icon': icon, 'position': {'x': x, 'y': y}}
    return {key: values[key] for key in GHOST_POI_KEYS}


def ghost_shaft_pois(deck, visibility: dict, collisions, allowed=None, hidden_kept=None) -> list:
    """
    The allowlisted shaft stops of ONE authored deck, as NEW dicts (D-13).

    An entry is kept only when it is a dict, its `shaft` is a non-empty string, its icon
    is a ladder or elevator icon, its `position` is a dict with finite numeric x and y, and
    its `room` (when present) is a string that is not in `collisions` (D-22). A stop in a
    hidden room is kept only when its shaft id is in `hidden_kept` (the shafts that have a
    revealed stop, D-13 amendment); None keeps no hidden stop. Each stop is assembled by
    `_allowlisted_stop`, with `position` rebuilt from x and y, so a stop never carries a room.
    When `allowed` is a set of shaft ids, a stop whose shaft is not in it is dropped (the
    drawable-shafts gate of `attach_ghost_shaft_pois`); None keeps every shaft.
    """
    stops = []
    for entry in (normalize_deck_poi(deck) or {}).get('poi') or []:
        if not isinstance(entry, dict):
            continue
        shaft = entry.get('shaft')
        if not isinstance(shaft, str) or not shaft or (allowed is not None and shaft not in allowed):
            continue
        if shaft_kind(entry.get('icon')) is None or not isinstance(entry.get('position'), dict):
            continue
        # D-13: rebuild `position` from exactly the finite numbers x and y, so extra authored
        # keys never reach a player, and drop a stop whose coordinates are not usable.
        x, y = _coord(entry['position'].get('x')), _coord(entry['position'].get('y'))
        if x is None or y is None:
            continue
        room = entry.get('room')
        if room is not None:
            if not isinstance(room, str) or room in collisions:
                continue
            if is_room_hidden(visibility, room) and shaft not in (hidden_kept or ()):
                continue
        stops.append(_allowlisted_stop(shaft, entry['icon'], x, y))
    return stops


def attach_ghost_shaft_pois(ghosts: list, decks, visibility: dict, active_deck_id: str = '') -> list:
    """
    A NEW list of NEW ghost dicts, each with a `poi` key when its deck has shaft stops.

    `ghosts` are the dicts `build_adjacent_decks` built; the authored deck behind each is
    found by id in `decks`. Only shafts that are drawable in the player view are sent (D-13
    amendment, T-36-19): `validate_shafts` runs over `shaft_view`, so a shaft with at least one
    revealed stop is judged over ALL its stops, hidden ones included, as the GM sees it, and a
    shaft with no revealed stop sends nothing. The hidden stops of a drawable shaft ride as
    geometry only (`GHOST_POI_KEYS`). The collision set is computed once over the whole deck
    list (D-22). One malformed neighbour is logged once at WARNING and skipped, so it never
    removes another neighbour's data. `poi` is added only when the resulting list is non-empty.
    """
    collisions = colliding_room_ids(decks)
    allowed = set(validate_shafts(shaft_view(decks, active_deck_id, visibility))['shafts'])
    authored = {d['id']: d for d in decks if isinstance(d, dict) and isinstance(d.get('id'), str)} \
        if isinstance(decks, list) else {}
    result = []
    for ghost in ghosts:
        entry = dict(ghost)
        deck = authored.get(ghost.get('id'))
        if deck is not None:
            try:
                stops = ghost_shaft_pois(deck, visibility, collisions, allowed=allowed, hidden_kept=allowed)
            except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
                _warn_once(('wire', 'deck', repr(ghost.get('id'))),
                           'shaft stops omitted for deck %r: %s', ghost.get('id'), exc)
                stops = []
            if stops:
                entry['poi'] = stops
        result.append(entry)
    return result


def withhold_hidden_shaft_pois(deck, visibility: dict):
    """
    `deck` without its shaft-bearing POIs that sit in a hidden room (D-13, T-36-18).

    Removes every dict POI with a non-None `shaft` whose `room` is hidden from the
    flattened `poi` list, and from the `poi` list of each hidden room. Returns the input
    unchanged when `deck` is not a dict or `visibility` is not a non-empty dict;
    otherwise a NEW shallow copy in which only the touched lists and rooms are new
    objects. A `room` or `id` that is not a string is never treated as hidden. POIs
    without `shaft` are never touched here: `withhold_hidden_room_pois` in
    `core.encounter_utils` removes the remaining POIs of a hidden room (Phase 39 D-R4).
    """
    if not isinstance(deck, dict) or not isinstance(visibility, dict) or not visibility:
        return deck
    result = dict(deck)
    if isinstance(deck.get('poi'), list):
        result['poi'] = [
            entry for entry in deck['poi']
            if not (_is_shaft_poi(entry) and _is_hidden_room(visibility, entry.get('room')))
        ]
    if isinstance(deck.get('rooms'), list):
        rooms = []
        for room in deck['rooms']:
            if isinstance(room, dict) and isinstance(room.get('poi'), list) and _is_hidden_room(visibility, room.get('id')):
                room = {**room, 'poi': [entry for entry in room['poi'] if not _is_shaft_poi(entry)]}
            rooms.append(room)
        result['rooms'] = rooms
    return result


def visibility_owner_slug(state) -> str:
    """
    The location whose rooms the flat room visibility map holds, or '' when unknown.

    Read from the explicit internal key `encounter_visibility_owner_slug`, which every write
    that replaces the map keeps in step (the view switch names the new location; the
    room-visibility POST clears it). Where the GM is looking (the active ENCOUNTER location,
    `encounter_view_location_slug`) is NOT the owner: a location with no deckplan changes
    where the GM looks and leaves the map, and its owner, alone (WR-01). A missing, empty
    or non-string value is an unknown owner.
    """
    if not isinstance(state, dict):
        return ''
    owner = state.get('encounter_visibility_owner_slug')
    return owner if isinstance(owner, str) and owner else ''


def ship_deck_visibility(state, ship_slug, visibility) -> dict:
    """
    The visibility map to apply to the ship-deck fields (owner rule, T-36-20).

    Empty when `visibility` is not a non-empty dict, and empty when the map is KNOWN to
    belong to another location (owner and ship slug both known and different): the ship
    has no fog state of its own then. Otherwise `visibility` itself, so an unknown owner
    or an unknown ship slug fails closed.
    """
    if not isinstance(visibility, dict) or not visibility:
        return {}
    owner = visibility_owner_slug(state)
    if isinstance(ship_slug, str) and ship_slug and owner and owner != ship_slug:
        return {}
    return visibility


def _map_ship_deck(ship_deck, transform):
    """
    A NEW shallow copy of `ship_deck` with `transform` applied to `ship_deck_data.current_deck` and to every
    deck of `ship_deck_all_decks`; the input unchanged when it is not a dict, and a non-dict data or
    all-decks entry, or data with no `current_deck`, left as it is. Never mutates its input.
    """
    if not isinstance(ship_deck, dict):
        return ship_deck
    result = dict(ship_deck)
    data = ship_deck.get('ship_deck_data')
    if isinstance(data, dict) and 'current_deck' in data:
        result['ship_deck_data'] = {**data, 'current_deck': transform(data['current_deck'])}
    all_decks = ship_deck.get('ship_deck_all_decks')
    if isinstance(all_decks, dict):
        result['ship_deck_all_decks'] = {key: transform(deck) for key, deck in all_decks.items()}
    return result


def withhold_player_deck_fog(deck, visibility: dict, vents_visible):
    """
    `deck` as a player may receive it: the ONE fog composition shared by every player deck path (Phase 39).

    The chain the active deck has used since plan 39-02, in the same order: shaft POIs of hidden rooms
    (`withhold_hidden_shaft_pois`, T-36-18), then every POI of hidden rooms (`withhold_hidden_room_pois`,
    D-R4, T-39-03), then `vents` unless `vents_visible is True` (`withhold_hidden_vents`, D-R1, T-39-04).
    Copy-on-write: the input is never mutated, and a non-dict deck or a malformed map is returned as is.
    """
    return withhold_hidden_vents(
        withhold_hidden_room_pois(withhold_hidden_shaft_pois(deck, visibility), visibility), vents_visible)


def withhold_ship_deck_fog(ship_deck, visibility: dict, vents_visible):
    """
    The cached ship-deck mapping with the player fog applied to both fields (Phase 39 G-1, D-R4, T-39-34, T-39-35).

    Maps `withhold_player_deck_fog` over `ship_deck_data.current_deck` and every deck of `ship_deck_all_decks`.
    `visibility` is the owner-ruled map the caller computed (`ship_deck_visibility`), so it governs shaft stops
    and POIs; `vents_visible` is the raw `encounter_vents_visible` state value, so the ship-deck fields decide
    vents exactly like the active deck, with no owner dependency (D-R1, D-10). There is no early return on an
    empty map: the vents argument is independent of it. Returns `ship_deck` unchanged when it is not a dict;
    never mutates its input (the cache keeps the unfiltered deck) and never raises.
    """
    return _map_ship_deck(ship_deck, lambda deck: withhold_player_deck_fog(deck, visibility, vents_visible))


# --- Phase 36 plan 02 (D-01 to D-04, D-15): the canonical rule set ---------------------------------

# D-03: every pair of positioned stops of one shaft must be within this many grid cells
# (Euclidean, inclusive). The one constant tuned in UAT.
SHAFT_ALIGN_TOLERANCE_CELLS = 1.0

# Planner-chosen cap per dimension, in grid cells (inclusive), so a hostile `shafts:` block cannot ask
# for a huge footprint (T-36-32). Mirrored in TypeScript as `SHAFT_SIZE_MAX_CELLS`. Defined here, ahead
# of the log templates that name it.
SHAFT_SIZE_MAX_CELLS = 20

# The size of a shaft with no usable entry. Never handed out: callers always get a new dict.
DEFAULT_SHAFT_SIZE = {'w': 1, 'h': 1}

# D-15: the nine issue codes in canonical order. The last three extend D-15; the last two (D-23) judge the
# optional `shafts:` block and carry `decks: []`.
ISSUE_ORDER = (
    'misaligned', 'icon-not-ladder-or-elevator', 'mixed-kinds', 'single-stop',
    'duplicate-stop-on-deck', 'invalid-shaft-id', 'unresolved-position',
    'invalid-shaft-size', 'shaft-entry-without-stops',
)

# Exceptions `normalize_deck_poi` can raise on malformed authored geometry or POI lists.
_NORMALISE_ERRORS = (
    KeyError, TypeError, AttributeError, ValueError, IndexError, OverflowError, ZeroDivisionError,
)


def _level(deck):
    """The deck level when it is a finite number (bool excluded), else 0."""
    level = _coord(deck.get('level'))
    return 0 if level is None else level


def _stop_position(entry):
    """`(x, y)` for a usable position (a mapping with finite numeric x and y), else `(None, None)`."""
    position = entry.get('position')
    if isinstance(position, dict):
        x, y = _coord(position.get('x')), _coord(position.get('y'))
        if x is not None and y is not None:
            return x, y
    return None, None


def _collect_stops(decks):
    """
    `(stops_by_shaft, issues)` over the decks in input order.

    A deck that is not a dict with a string id is skipped, and so is a deck whose POIs cannot
    be normalised. Each stop is `{shaft, deck, level, icon, kind, x, y, room}`; x and y are
    both None when the position is unusable. Per-POI issues (invalid id, wrong icon) are
    returned alongside.
    """
    stops_by_shaft, issues = {}, []
    for deck in decks if isinstance(decks, list) else []:
        if not isinstance(deck, dict) or not isinstance(deck.get('id'), str):
            continue
        try:
            entries = (normalize_deck_poi(deck) or {}).get('poi')
        except _NORMALISE_ERRORS:
            continue
        if not isinstance(entries, list):
            continue
        for entry in entries:
            if not isinstance(entry, dict) or entry.get('shaft') is None:
                continue
            shaft = entry['shaft']
            if not isinstance(shaft, str) or not shaft:
                issues.append({'code': 'invalid-shaft-id', 'shaft': None, 'decks': [deck['id']]})
                continue
            kind = shaft_kind(entry.get('icon'))
            if kind is None:
                icon = entry.get('icon')
                issues.append({'code': 'icon-not-ladder-or-elevator', 'shaft': shaft, 'decks': [deck['id']],
                               'icon': icon if isinstance(icon, str) else ''})
                continue
            x, y = _stop_position(entry)
            room = entry.get('room')
            stops_by_shaft.setdefault(shaft, []).append({
                'shaft': shaft, 'deck': deck['id'], 'level': _level(deck), 'icon': entry['icon'],
                'kind': kind, 'x': x, 'y': y, 'room': room if isinstance(room, str) else None,
            })
    return stops_by_shaft, issues


def _distinct_decks(stops):
    """The distinct deck ids of `stops` in the order given."""
    return list(dict.fromkeys(stop['deck'] for stop in stops))


def _is_misaligned(stops):
    """True when any two stops are farther apart than the tolerance (inclusive, Euclidean)."""
    for i, first in enumerate(stops):
        for second in stops[i + 1:]:
            # Float arithmetic (T-36-10): a finite int pair whose difference exceeds the float range
            # becomes infinite (misaligned), like the TypeScript mirror, instead of raising OverflowError.
            dx = float(first['x']) - float(second['x'])
            dy = float(first['y']) - float(second['y'])
            if math.hypot(dx, dy) > SHAFT_ALIGN_TOLERANCE_CELLS:
                return True
    return False


def _shaft_issues(shaft_id, stops):
    """The issues of one shaft; `stops` are already in level order. Empty means drawable."""
    issues = []
    decks = _distinct_decks(stops)
    positioned = all(stop['x'] is not None for stop in stops)
    for deck_id in _distinct_decks([s for s in stops if s['x'] is None]):
        issues.append({'code': 'unresolved-position', 'shaft': shaft_id, 'decks': [deck_id]})
    if len({stop['kind'] for stop in stops}) > 1:
        issues.append({'code': 'mixed-kinds', 'shaft': shaft_id, 'decks': decks})
    counts = {}
    for stop in stops:
        counts[stop['deck']] = counts.get(stop['deck'], 0) + 1
    for deck_id in decks:
        if counts[deck_id] > 1:
            issues.append({'code': 'duplicate-stop-on-deck', 'shaft': shaft_id, 'decks': [deck_id]})
    if len(stops) == 1:
        issues.append({'code': 'single-stop', 'shaft': shaft_id, 'decks': decks})
    if positioned and _is_misaligned(stops):
        issues.append({'code': 'misaligned', 'shaft': shaft_id, 'decks': decks})
    return issues


def _issue_sort_key(issue):
    shaft = issue['shaft']
    return (shaft is not None, shaft or '', ISSUE_ORDER.index(issue['code']), issue['decks'])


def _size_issue(shaft):
    return {'code': 'invalid-shaft-size', 'shaft': shaft, 'decks': []}


def _block_issues(shafts, stops_by_shaft) -> list:
    """
    The issues of an authored `shafts:` block (D-23), judged against the collected stops; never raises.

    A block that is not a mapping is one `invalid-shaft-size` with no shaft. In a mapping, a key that is
    not a non-empty string is one with no shaft; an entry that is not a mapping or whose `size` is not
    usable (`normalize_shaft_size`) is one for its id; an id with no ladder or elevator stop is
    `shaft-entry-without-stops`. The two checks on a valid id are independent, so one id can get both.
    """
    if not isinstance(shafts, dict):
        return [_size_issue(None)]
    issues = []
    for shaft_id, entry in shafts.items():
        if not isinstance(shaft_id, str) or not shaft_id:
            issues.append(_size_issue(None))
            continue
        if not isinstance(entry, dict) or normalize_shaft_size(entry.get('size')) is None:
            issues.append(_size_issue(shaft_id))
        if shaft_id not in stops_by_shaft:
            issues.append({'code': 'shaft-entry-without-stops', 'shaft': shaft_id, 'decks': []})
    return issues


def validate_shafts(decks, shafts=None) -> dict:
    """
    `{'issues': [...], 'shafts': {shaft_id: {'kind', 'stops', 'size'}}}` for one list of authored decks.

    Pure and fog-free (D-01): callers choose which decks and stops to pass. Stops of one
    shaft id are the dict POIs, flattened through `normalize_deck_poi` (which supplies the
    room-centre fallback for a falsy room-level position), whose icon is a ladder or
    elevator icon (D-02). They are ordered by deck `level`, never list order, and a level
    with no stop is simply passed through (D-04). A shaft is drawable only when none of
    these hold: a stop with no usable position, mixed kinds, two stops on one deck, a single
    stop in total, or two stops farther apart than `SHAFT_ALIGN_TOLERANCE_CELLS` (D-03).
    Every drawable shaft carries `size`, a NEW `{w, h}`: its usable entry in `shafts`, else 1 by 1
    (`DEFAULT_SHAFT_SIZE`), with or without a block (D-23). `shafts` is the authored `shafts:` block;
    None means no block and adds no issue, anything else is judged by `_block_issues` (an unusable
    size never stops a shaft being drawn). Issues sort by shaft id (None first), canonical code order,
    then deck ids; identical issues are listed once. Never raises and never mutates its input.
    """
    stops_by_shaft, issues = _collect_stops(decks)
    sizes = normalize_shaft_sizes(shafts)
    shaft_reports = {}
    for shaft_id, stops in stops_by_shaft.items():
        stops = sorted(stops, key=lambda stop: stop['level'])  # stable: ties keep input order
        found = _shaft_issues(shaft_id, stops)
        if found:
            issues.extend(found)
        else:
            shaft_reports[shaft_id] = {
                'kind': stops[0]['kind'], 'stops': stops, 'size': dict(sizes.get(shaft_id, DEFAULT_SHAFT_SIZE)),
            }
    if shafts is not None:
        issues.extend(_block_issues(shafts, stops_by_shaft))
    unique = {}
    for issue in issues:
        unique.setdefault((issue['code'], issue['shaft'], tuple(issue['decks']), issue.get('icon')), issue)
    return {'issues': sorted(unique.values(), key=_issue_sort_key), 'shafts': shaft_reports}


# --- Phase 36 plan 02, D-15 item 2: the server log -----------------------------------------------------

# One template per issue code, filled from a mapping of source, shaft, decks, icon and code.
# Every authored value (shaft id, deck ids, icon) is formatted with percent-r, so a crafted id
# cannot start a new log line (T-36-03).
ISSUE_LOG_MESSAGES = {
    'misaligned': 'deckplan %(source)s: shaft %(shaft)r has stops more than 1 cell apart on decks %(decks)r; '
                  'shaft not drawn',
    'icon-not-ladder-or-elevator': 'deckplan %(source)s: shaft %(shaft)r on decks %(decks)r uses icon %(icon)r; '
                                   'only ladder and elevator icons take a shaft id, so it is ignored',
    'mixed-kinds': 'deckplan %(source)s: shaft %(shaft)r mixes ladder and elevator icons on decks %(decks)r; '
                   'shaft not drawn',
    'single-stop': 'deckplan %(source)s: shaft %(shaft)r has a single stop on decks %(decks)r; shaft not drawn',
    'duplicate-stop-on-deck': 'deckplan %(source)s: shaft %(shaft)r has two stops on one deck %(decks)r; '
                              'shaft not drawn',
    'invalid-shaft-id': 'deckplan %(source)s: a shaft id on decks %(decks)r is not a non-empty string; '
                        'it is ignored',
    'unresolved-position': 'deckplan %(source)s: shaft %(shaft)r has a stop with no usable position on decks '
                           '%(decks)r; shaft not drawn',
    'invalid-shaft-size': 'deckplan %(source)s: shafts entry %(shaft)r has no usable size (w and h must be numbers '
                          f'above 0 and at most {SHAFT_SIZE_MAX_CELLS} cells, and the block a mapping of non-empty '
                          'shaft ids); the shaft is drawn 1 by 1',
    'shaft-entry-without-stops': 'deckplan %(source)s: shafts entry %(shaft)r matches no ladder or elevator stop; '
                                 'the entry is ignored',
}
_FALLBACK_LOG_MESSAGE = 'deckplan %(source)s: shaft %(shaft)r has issue %(code)r on decks %(decks)r'

# Keys of issues already logged, so the payload being rebuilt on every poll and state change
# does not flood the log (T-36-04). Cleared whole when it reaches `_WARNED_MAX`.
_WARNED = set()
_WARNED_MAX = 2000


def _warn_once(key, template, *args) -> None:
    """Log a WARNING unless `key` was already logged; the same bounded dedupe set as `log_shaft_issues`."""
    if key in _WARNED:
        return
    if len(_WARNED) >= _WARNED_MAX:
        _WARNED.clear()
    _WARNED.add(key)
    logger.warning(template, *args)


def log_shaft_issues(source, version, issues) -> None:
    """
    One WARNING per distinct issue per file version; never raises.

    `source` names the file (the loader passes a plain path string) and `version` changes when
    the file does, so an unchanged file warns once however often the payload is rebuilt. The
    dedupe key is `(source, version, code, shaft, decks)` held as reprs, so a malformed issue
    cannot make it unhashable. Values travel as logging arguments, never an f-string.
    """
    if not isinstance(issues, list):
        return
    plain_source = str(source).replace('\r', ' ').replace('\n', ' ')
    for issue in issues:
        if not isinstance(issue, dict):
            continue
        code, shaft = issue.get('code'), issue.get('shaft')
        decks = issue.get('decks') if isinstance(issue.get('decks'), list) else []
        key = (repr(source), repr(version), repr(code), repr(shaft), repr(decks))
        _warn_once(
            key, ISSUE_LOG_MESSAGES.get(code, _FALLBACK_LOG_MESSAGE),
            {'source': plain_source, 'shaft': shaft, 'decks': decks, 'icon': issue.get('icon'), 'code': code},
        )


def reset_shaft_warnings() -> None:
    """Forget every logged issue (tests)."""
    _WARNED.clear()


# --- Phase 36 plan 03 (D-07, D-13, D-16): revealed-stops gate, continuations, GM feed ---------------------

def _without_shaft_pois(entries, withheld):
    """`entries` unchanged (same list) when nothing is dropped, else a NEW list without the withheld shaft POIs."""
    kept = [entry for entry in entries if not (_is_shaft_poi(entry) and withheld(entry))]
    return entries if len(kept) == len(entries) else kept


def _filtered_decks(decks, active_deck_id, visibility, kept_shafts):
    """
    `decks` as a NEW list without the shaft POIs the player view withholds; shared by the two views.

    A dict POI with a non-None `shaft` is dropped from a deck's `poi` list, and from the `poi`
    list of its room, when its room (a string id) is colliding on a deck other than the active
    one (D-22), or is hidden (visibility explicitly False) and either collides or has a shaft
    id outside `kept_shafts`. A hidden stop of a shaft in `kept_shafts` is kept. Unchanged decks,
    rooms and entries stay the same objects, a deck that is not valid is passed through, and the
    input is never mutated.
    """
    if not isinstance(decks, list):
        return []
    visibility = visibility if isinstance(visibility, dict) else {}
    collisions = colliding_room_ids(decks)
    result = []
    for deck in decks:
        if not (isinstance(deck, dict) and isinstance(deck.get('id'), str) and isinstance(deck.get('rooms'), list)):
            result.append(deck)
            continue
        on_ghost = deck['id'] != active_deck_id

        def withheld(room_id, shaft):
            if not isinstance(room_id, str):
                return False
            colliding = room_id in collisions
            if on_ghost and colliding:
                return True
            if is_room_hidden(visibility, room_id):
                return colliding or not (isinstance(shaft, str) and shaft in kept_shafts)
            return False

        changed = {}
        if isinstance(deck.get('poi'), list):
            kept = _without_shaft_pois(deck['poi'], lambda entry: withheld(entry.get('room'), entry.get('shaft')))
            if kept is not deck['poi']:
                changed['poi'] = kept
        rooms = []
        rooms_changed = False
        for room in deck['rooms']:
            if isinstance(room, dict) and isinstance(room.get('poi'), list):
                kept = _without_shaft_pois(
                    room['poi'], lambda entry, room_id=room.get('id'): withheld(room_id, entry.get('shaft')))
                if kept is not room['poi']:
                    room = {**room, 'poi': kept}
                    rooms_changed = True
            rooms.append(room)
        if rooms_changed:
            changed['rooms'] = rooms
        result.append({**deck, **changed} if changed else deck)
    return result


def revealed_decks(decks, active_deck_id, visibility):
    """
    The STRICT revealed view of the location, as a NEW list (D-13, T-36-19).

    Every dict POI with a non-None `shaft` is dropped from a deck's `poi` list when its `room`
    is hidden (visibility explicitly False) or, on a deck other than the active one, is a room
    id that collides across decks (D-22), and from the `poi` list of every room that is hidden or
    colliding on such a deck. Anything else is never touched: unchanged decks, rooms and entries
    stay the same objects, a deck that is not valid is passed through, and the input is never
    mutated. It finds which shafts have a revealed stop (`revealed_shaft_ids`); the view a player
    is judged on is the wider `shaft_view`.
    """
    return _filtered_decks(decks, active_deck_id, visibility, frozenset())


def revealed_shaft_ids(decks, active_deck_id, visibility) -> set:
    """
    The shaft ids that have at least one REVEALED stop (D-13 amendment); never raises.

    A stop counts when it is a valid stop (`validate_shafts` stop collection: string id, ladder
    or elevator icon) outside a hidden room and, on a ghost deck, outside a colliding room id.
    A stop with no room, or a room that is not a string, counts as revealed; a colliding stop on
    the active deck counts (D-22 keeps it) unless its room is hidden. Malformed input gives an
    empty set.
    """
    try:
        return set(_collect_stops(revealed_decks(decks, active_deck_id, visibility))[0])
    except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
        _warn_once(('wire', 'revealed-ids'), 'revealed shaft ids omitted: %s', exc)
        return set()


def shaft_view(decks, active_deck_id, visibility):
    """
    The PLAYER view of the location, as a NEW list (D-13 amendment 2026-11-24, T-36-19).

    Matches the GM view for every shaft that has at least one revealed stop (`revealed_shaft_ids`):
    all its stops stay, hidden-room ones included, so `validate_shafts` over this view judges the
    whole shaft the way the GM sees it. A hidden-room shaft POI of any other shaft (including a
    non-string `shaft` value) is dropped, so it can change no byte a player receives. A ghost-deck
    stop in a colliding room id, and a hidden stop in a colliding room on the active deck, are
    dropped whatever their shaft (D-22). Unchanged decks, rooms and entries stay the same
    objects, a deck that is not valid is passed through, non-list input gives `[]`, and the input
    is never mutated.
    """
    return _filtered_decks(decks, active_deck_id, visibility, revealed_shaft_ids(decks, active_deck_id, visibility))


def shaft_continuations(decks, active_deck_id, visibility, radius=ADJACENT_DECK_RADIUS) -> list:
    """
    The D-07 continuation list: `[{'shaft', 'direction'}]` sorted by shaft id then direction.

    The window is the active deck plus its `select_adjacent_decks` neighbours (the same ghost
    window, `radius` decks each side in level order). A shaft is listed when at least two of its
    stops lie on decks inside the window and one lies beyond an edge of it: `up` above the top,
    `down` below the bottom. Stops come from `validate_shafts` over `shaft_view` (the player view,
    D-13 amendment): a shaft with at least one revealed stop counts with ALL its stops, hidden ones
    included, and a shaft with none never appears, so the list reveals only that a revealed shaft
    continues. Colliding stops count as absent (D-22). An unknown active deck, or any malformed
    input, gives `[]`; never raises.
    """
    try:
        valid = _valid_decks(decks)
        ordered = sorted(valid, key=lambda deck: deck.get('level', 0))  # the order select_adjacent_decks uses
        index = {}
        for position, deck in enumerate(ordered):
            index.setdefault(deck['id'], position)
        if active_deck_id not in index:
            return []
        window = [index[active_deck_id]] + [
            index[deck['id']] for deck in select_adjacent_decks(valid, active_deck_id, radius)]
        low, high = min(window), max(window)
        entries = []
        for shaft_id, shaft in validate_shafts(shaft_view(decks, active_deck_id, visibility))['shafts'].items():
            positions = [index[stop['deck']] for stop in shaft['stops'] if stop['deck'] in index]
            if sum(1 for p in positions if low <= p <= high) < 2:
                continue
            if any(p > high for p in positions):
                entries.append((shaft_id, 'up'))
            if any(p < low for p in positions):
                entries.append((shaft_id, 'down'))
        return [{'shaft': shaft_id, 'direction': direction} for shaft_id, direction in sorted(entries)]
    except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
        _warn_once(('wire', 'continuations'), 'shaft continuations omitted: %s', exc)
        return []


def hidden_active_shaft_stops(decks, active_deck_id, visibility) -> list:
    """
    The active deck's hidden-room ends of the shafts a player sees drawn, as geometry only (D-13).

    Wire for the active deck (user-approved 2026-11-28): `current_deck` keeps withholding every
    shaft POI of a hidden room, so those ends travel in `location_data.map.hidden_shaft_stops`
    instead. Runs `validate_shafts` over `shaft_view`, and for each drawable shaft returns its stop
    on the active deck when that stop's room is explicitly hidden and is not a colliding room id
    (D-22). Each entry is a NEW dict assembled by `_allowlisted_stop` (`{shaft, icon, position}`),
    never a copy of an authored POI; sorted by shaft id. Malformed input gives `[]`; never raises.
    """
    try:
        visibility = visibility if isinstance(visibility, dict) else {}
        collisions = colliding_room_ids(decks)
        shafts = validate_shafts(shaft_view(decks, active_deck_id, visibility))['shafts']
        return [
            _allowlisted_stop(shaft_id, stop['icon'], stop['x'], stop['y'])
            for shaft_id, shaft in sorted(shafts.items())
            for stop in shaft['stops']
            if stop['deck'] == active_deck_id and _is_hidden_room(visibility, stop['room'])
            and stop['room'] not in collisions
        ]
    except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
        _warn_once(('wire', 'hidden-active'), 'hidden active-deck shaft stops omitted: %s', exc)
        return []


def all_deck_shaft_pois(decks) -> dict:
    """
    `{deck_id: [stop]}` for the GM all-decks listing (D-16): every drawable stop, with its room.

    Fog-free by design: the GM sees every stop, hidden rooms included, so nothing here reads the
    visibility map. A stop in a room id that collides across decks (D-22) and every stop of a shaft
    `validate_shafts` calls invalid are left out. Each stop is built key by key as
    `{shaft, icon, position: {x, y}}`, plus `room` only when the stop has one; authored extras never
    appear. A deck's stops are ordered by shaft id. Every valid deck (a dict with a string id) has an
    entry, empty when it holds no stop. Never raises. `room` exists only on this listing, never on the
    player wire (T-36-07). The listing requires a GM login.
    """
    try:
        collisions = colliding_room_ids(decks)
        result = {
            deck['id']: [] for deck in (decks if isinstance(decks, list) else [])
            if isinstance(deck, dict) and isinstance(deck.get('id'), str)
        }
        for shaft_id, shaft in sorted(validate_shafts(decks)['shafts'].items()):
            for stop in shaft['stops']:
                if stop['room'] in collisions:
                    continue
                entry = {'shaft': shaft_id, 'icon': stop['icon'], 'position': {'x': stop['x'], 'y': stop['y']}}
                if stop['room'] is not None:
                    entry['room'] = stop['room']
                result[stop['deck']].append(entry)
        return result
    except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
        _warn_once(('wire', 'all-decks'), 'all-decks shaft stops omitted: %s', exc)
        return {}


# --- Phase 36 plan 14, D-23: shaft sizes ----------------------------------------------------------------


def normalize_shaft_size(raw):
    """
    A NEW `{'w', 'h'}` when `raw` is a mapping whose `w` and `h` are both usable, else None.

    Usable means a finite, non-boolean number greater than 0 and at most `SHAFT_SIZE_MAX_CELLS`
    (`_coord` rejects a bool, NaN, infinity and an int too large for a float). Extra keys are
    ignored; the returned dict holds only `w` and `h`. Never raises.
    """
    if not isinstance(raw, dict):
        return None
    w, h = _coord(raw.get('w')), _coord(raw.get('h'))
    if w is None or h is None:
        return None
    if not (0 < w <= SHAFT_SIZE_MAX_CELLS and 0 < h <= SHAFT_SIZE_MAX_CELLS):
        return None
    return {'w': w, 'h': h}


def normalize_shaft_sizes(block) -> dict:
    """
    `{shaft_id: {'w', 'h'}}` for the usable entries of an authored `shafts:` block, as NEW dicts.

    A block that is not a mapping gives `{}`. An entry is skipped unless its key is a non-empty string,
    the entry is a mapping and its `size` passes `normalize_shaft_size`; nothing is raised for the rest.
    """
    if not isinstance(block, dict):
        return {}
    sizes = {}
    for shaft_id, entry in block.items():
        if not isinstance(shaft_id, str) or not shaft_id or not isinstance(entry, dict):
            continue
        size = normalize_shaft_size(entry.get('size'))
        if size is not None:
            sizes[shaft_id] = size
    return sizes


def _sized_shafts(drawable, sizes) -> dict:
    """`{id: {'w', 'h'}}` for each drawable id with a usable size that is not the 1 by 1 default, as NEW dicts."""
    return {
        shaft_id: dict(sizes[shaft_id]) for shaft_id in sorted(drawable)
        if shaft_id in sizes and sizes[shaft_id] != DEFAULT_SHAFT_SIZE
    }


def player_shaft_sizes(decks, active_deck_id, visibility, shafts, radius=ADJACENT_DECK_RADIUS) -> dict:
    """
    `{shaft_id: {'w', 'h'}}` for the shafts a player is shown, for `location_data.map.shaft_sizes` (D-23).

    A shaft is listed when it is drawable in the player view (`validate_shafts` over `shaft_view`, D-13
    amendment), has a stop on a deck of the sent window (the active deck plus its `select_adjacent_decks`
    neighbours) and has a usable entry in `shafts` that is not 1 by 1. So a size never names a shaft the
    player is not already shown (T-36-34). Malformed input gives `{}`; never raises.
    """
    try:
        sizes = normalize_shaft_sizes(shafts)
        if not sizes:
            return {}
        valid = _valid_decks(decks)
        if not any(deck['id'] == active_deck_id for deck in valid):
            return {}
        window = {active_deck_id} | {deck['id'] for deck in select_adjacent_decks(valid, active_deck_id, radius)}
        drawable = {
            shaft_id
            for shaft_id, shaft in validate_shafts(shaft_view(decks, active_deck_id, visibility))['shafts'].items()
            if any(stop['deck'] in window for stop in shaft['stops'])
        }
        return _sized_shafts(drawable, sizes)
    except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
        _warn_once(('wire', 'shaft-sizes'), 'shaft sizes omitted: %s', exc)
        return {}


def all_deck_shaft_sizes(decks, shafts) -> dict:
    """
    `{shaft_id: {'w', 'h'}}` for the GM all-decks listing: every drawable shaft with a usable, non-1-by-1 size (D-23).

    Fog-free like `all_deck_shaft_pois`: the drawable shafts are those of `validate_shafts(decks)` over every
    deck, so an invalid shaft, an entry with no stops and an unusable size are all left out. Never raises.
    """
    try:
        sizes = normalize_shaft_sizes(shafts)
        if not sizes:
            return {}
        return _sized_shafts(validate_shafts(decks)['shafts'], sizes)
    except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
        _warn_once(('wire', 'all-decks-sizes'), 'all-decks shaft sizes omitted: %s', exc)
        return {}
