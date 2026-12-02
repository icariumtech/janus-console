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
