"""
Encounter state mutations — domain-level operations on in-memory encounter state.

Each function applies one atomic encounter state change and broadcasts the
updated payload to all SSE clients. Views delegate here instead of repeating
the get → copy → mutate → sync_state pattern inline.
"""

from core.active_view_store import get_state
from core.door_contract import DOOR_STATUSES
from core.encounter_view import PROJECTIONS, ROTATION_DELTAS, ROTATION_OFFSETS


def _sync(*args, **kwargs) -> dict:
    from core.views.active_view import sync_state
    return sync_state(**kwargs)


def _sync_fn(fn) -> dict:
    """Atomic read-modify-write variant of `_sync` (see active_view.sync_state_fn)."""
    from core.views.active_view import sync_state_fn
    return sync_state_fn(fn)


# ---------------------------------------------------------------------------
# Level / deck
# ---------------------------------------------------------------------------

def switch_level(level: int, deck_id: str) -> dict:
    return _sync(encounter_level=level, encounter_deck_id=deck_id)


# ---------------------------------------------------------------------------
# Room visibility
# ---------------------------------------------------------------------------

def toggle_room(room_id: str, visible: bool | None = None) -> tuple[bool, dict]:
    """Toggle or set a single room's visibility. Returns (new_visible, new_state)."""
    current = get_state()
    visibility = dict(current.get('encounter_room_visibility') or {})
    new_visible = (not visibility.get(room_id, True)) if visible is None else bool(visible)
    visibility[room_id] = new_visible
    new_state = _sync(encounter_room_visibility=visibility)
    return new_visible, new_state


def set_room_visibility(visibility: dict) -> dict:
    # A posted map carries no location key, so its owner is unknown: clear the owner in the
    # same write that replaces the map and the ship-deck rule fails closed (WR-01, T-36-20).
    return _sync(encounter_room_visibility=visibility, encounter_visibility_owner_slug='')


# ---------------------------------------------------------------------------
# Doors
# ---------------------------------------------------------------------------

# The one status list lives in core/door_contract.py (Phase 37 D-05, D-07); the name stays for importers.
VALID_DOOR_STATUSES = DOOR_STATUSES


def set_door_status(connection_id: str, door_status: str) -> dict:
    """Set a door's runtime status. Raises ValueError for unrecognized statuses."""
    if door_status not in VALID_DOOR_STATUSES:
        raise ValueError(
            f"Invalid door_status '{door_status}'. Must be one of: {', '.join(sorted(VALID_DOOR_STATUSES))}"
        )
    current = get_state()
    door_states = dict(current.get('encounter_door_status') or {})
    door_states[connection_id] = door_status
    return _sync(encounter_door_status=door_states)


# ---------------------------------------------------------------------------
# Vent visibility
# ---------------------------------------------------------------------------

def set_vents_visible(visible: bool) -> dict:
    """Show or hide all vents for players."""
    return _sync(encounter_vents_visible=bool(visible))


def set_hologram(enabled: bool) -> dict:
    """Show the location's 3D hologram (True) or the 2D map (False). Raises ValueError for non-bools."""
    if not isinstance(enabled, bool):
        raise ValueError(f"Invalid hologram flag {enabled!r}. Must be true or false.")
    return _sync(encounter_hologram=enabled)


# ---------------------------------------------------------------------------
# View orientation (Phase 34)
# ---------------------------------------------------------------------------

def rotate_view(delta: int) -> dict:
    """Rotate the shared encounter view one 90-degree step.

    The new offset is computed from current server state inside the store
    lock (one critical section with the write), never taken from the client,
    so a double click or two GM clients each apply exactly one step. A stored
    offset outside ROTATION_OFFSETS is treated as 0. Raises ValueError for any delta outside ROTATION_DELTAS; only a
    real int qualifies (bool and 90.0 compare equal to ints but are rejected).
    """
    if isinstance(delta, bool) or not isinstance(delta, int) or delta not in ROTATION_DELTAS:
        raise ValueError(f"Invalid rotation delta {delta!r}. Must be 90 or -90.")

    def _step(state: dict) -> dict:
        current = state.get('encounter_rotation_offset', 0)
        if isinstance(current, bool) or not isinstance(current, int) or current not in ROTATION_OFFSETS:
            current = 0
        return {'encounter_rotation_offset': (current + delta) % 360}

    return _sync_fn(_step)


def set_projection(projection: str) -> dict:
    """Set the shared encounter projection. Raises ValueError for any value outside PROJECTIONS."""
    if not (isinstance(projection, str) and projection in PROJECTIONS):
        raise ValueError(
            f"Invalid projection {projection!r}. Must be one of: {', '.join(PROJECTIONS)}"
        )
    return _sync(encounter_projection=projection)


# ---------------------------------------------------------------------------
# Player camera pose (Phase 41: the GM Player View card mirrors the terminal's zoom, pan and orbit)
# ---------------------------------------------------------------------------

_POSE_MAX_ABS = 1e6


def _finite_number(value) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and value == value
        and abs(value) <= _POSE_MAX_ABS
    )


def _triple(value):
    if isinstance(value, list) and len(value) == 3 and all(_finite_number(v) for v in value):
        return [float(v) for v in value]
    return None


def _pose_wire_matches(pose: dict, state: dict) -> bool:
    """True when a stored pose was made against the live view: location, projection and rotation.

    The deck is not part of it: a deck switch keeps the player's camera (Phase 40 D-19), so the pose still describes
    what the players see. (The terminal's own saved pose does key on the deck; that is local to the terminal.)
    """
    return (
        pose.get('slug') == state.get('location_slug', '')
        and pose.get('projection') == state.get('encounter_projection')
        and pose.get('rotation_offset') == state.get('encounter_rotation_offset')
    )


def visible_player_pose(state: dict):
    """The player pose for the wire: `{position, target, zoom, view_height}`, or None when absent or stale."""
    pose = state.get('encounter_player_pose')
    if not isinstance(pose, dict) or not _pose_wire_matches(pose, state):
        return None
    return {key: pose[key] for key in ('position', 'target', 'zoom', 'view_height')}


def set_player_pose(pose) -> tuple[bool, dict]:
    """Store (or clear, with None) the player terminal's camera pose. Returns (applied, state).

    Raises ValueError for a malformed pose. A well-formed pose made against a view that is no longer live (another
    location, projection or rotation) is dropped: applied is False and nothing changes or broadcasts.
    """
    if pose is None:
        current = get_state()
        if current.get('encounter_player_pose') is None:
            return True, current  # already clear: no write, no broadcast
        return True, _sync(encounter_player_pose=None)
    if not isinstance(pose, dict):
        raise ValueError('pose must be an object or null')
    position, target = _triple(pose.get('position')), _triple(pose.get('target'))
    zoom, view_height = pose.get('zoom'), pose.get('view_height')
    projection, rotation = pose.get('projection'), pose.get('rotation_offset')
    slug, deck_id = pose.get('slug'), pose.get('deck_id', '')
    if position is None or target is None:
        raise ValueError('position and target must be three finite numbers')
    if not _finite_number(zoom) or zoom <= 0 or not _finite_number(view_height) or view_height <= 0:
        raise ValueError('zoom and view_height must be positive finite numbers')
    if not (isinstance(projection, str) and projection in PROJECTIONS):
        raise ValueError('invalid projection')
    if isinstance(rotation, bool) or not isinstance(rotation, int) or rotation not in ROTATION_OFFSETS:
        raise ValueError('invalid rotation_offset')
    if not isinstance(slug, str) or not slug or len(slug) > 200 or not isinstance(deck_id, str) or len(deck_id) > 200:
        raise ValueError('invalid slug or deck_id')
    clean = {
        'slug': slug,
        'deck_id': deck_id,
        'projection': projection,
        'rotation_offset': rotation,
        'position': position,
        'target': target,
        'zoom': float(zoom),
        'view_height': float(view_height),
    }

    # The endpoint is public, so a pose that changes nothing must cost nothing: a stale pose, or one already stored
    # (the terminal reports twice per gesture), neither writes the state file nor wakes every SSE client.
    current = get_state()
    if not _pose_wire_matches(clean, current):
        return False, current
    if current.get('encounter_player_pose') == clean:
        return True, current

    def _store(state: dict) -> dict:
        return {'encounter_player_pose': clean} if _pose_wire_matches(clean, state) else {}

    new_state = _sync_fn(_store)
    return new_state.get('encounter_player_pose') == clean, new_state


# ---------------------------------------------------------------------------
# Tokens
# ---------------------------------------------------------------------------

def _is_deck_keyed(loc_bucket: dict) -> bool:
    """True if loc_bucket is already {deck_id: {token_id: token_data}}."""
    return all(isinstance(v, dict) and 'type' not in v for v in loc_bucket.values())


def get_tokens_for_location(slug: str, deck_id: str) -> dict:
    """Read-only lookup of tokens for a location/deck.

    Handles back-compat with the old flat `{slug: {token_id: ...}}` shape
    by treating a pre-existing flat bucket as belonging to `deck_id`.
    """
    current = get_state()
    loc_bucket = dict((current.get('encounter_tokens_by_location') or {}).get(slug) or {})
    if loc_bucket and not _is_deck_keyed(loc_bucket):
        loc_bucket = {deck_id: loc_bucket}
    return dict(loc_bucket.get(deck_id) or {})


def _get_tokens(slug: str, deck_id: str) -> tuple[dict, dict]:
    """Return (tokens_by_loc, tokens) for the current location + deck.

    Handles back-compat with the old flat `{slug: {token_id: ...}}` shape
    by treating a pre-existing flat bucket as belonging to `deck_id`.
    """
    current = get_state()
    tokens_by_loc = dict(current.get('encounter_tokens_by_location') or {})
    loc_bucket = dict(tokens_by_loc.get(slug) or {})
    if loc_bucket and not _is_deck_keyed(loc_bucket):
        loc_bucket = {deck_id: loc_bucket}
    tokens_by_loc[slug] = loc_bucket
    tokens = dict(loc_bucket.get(deck_id) or {})
    return tokens_by_loc, tokens


def place_token(slug: str, deck_id: str, token_id: str, token_data: dict) -> dict:
    """Store a new token. Returns the updated tokens dict for this location/deck."""
    tokens_by_loc, tokens = _get_tokens(slug, deck_id)
    tokens[token_id] = token_data
    tokens_by_loc[slug][deck_id] = tokens
    _sync(encounter_tokens_by_location=tokens_by_loc)
    return tokens


def move_token(slug: str, deck_id: str, token_id: str, x: int, y: int, room_id: str) -> dict:
    """Move an existing token. Raises KeyError if token not found."""
    tokens_by_loc, tokens = _get_tokens(slug, deck_id)
    if token_id not in tokens:
        raise KeyError(token_id)
    tokens[token_id] = {**tokens[token_id], 'x': x, 'y': y, 'room_id': room_id}
    tokens_by_loc[slug][deck_id] = tokens
    _sync(encounter_tokens_by_location=tokens_by_loc)
    return tokens


def remove_token(slug: str, deck_id: str, token_id: str) -> dict:
    """Remove a token. Raises KeyError if token not found."""
    tokens_by_loc, tokens = _get_tokens(slug, deck_id)
    if token_id not in tokens:
        raise KeyError(token_id)
    del tokens[token_id]
    tokens_by_loc[slug][deck_id] = tokens
    _sync(encounter_tokens_by_location=tokens_by_loc)
    return tokens


def update_token_status(slug: str, deck_id: str, token_id: str, status: list) -> dict:
    """Update a token's status list. Raises KeyError if token not found."""
    tokens_by_loc, tokens = _get_tokens(slug, deck_id)
    if token_id not in tokens:
        raise KeyError(token_id)
    tokens[token_id] = {**tokens[token_id], 'status': status}
    tokens_by_loc[slug][deck_id] = tokens
    _sync(encounter_tokens_by_location=tokens_by_loc)
    return tokens


def clear_tokens(slug: str, deck_id: str) -> dict:
    """Remove all tokens for this location/deck. Returns empty dict."""
    tokens_by_loc, _ = _get_tokens(slug, deck_id)
    tokens_by_loc[slug][deck_id] = {}
    _sync(encounter_tokens_by_location=tokens_by_loc)
    return {}


# ---------------------------------------------------------------------------
# Portraits
# ---------------------------------------------------------------------------

def toggle_portrait(npc_id: str) -> list:
    """Add or remove an NPC portrait from the active portrait overlay."""
    current = get_state()
    portraits = list(current.get('encounter_active_portraits') or [])
    if npc_id in portraits:
        portraits.remove(npc_id)
    else:
        portraits.append(npc_id)
    _sync(encounter_active_portraits=portraits)
    return portraits
