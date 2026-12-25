"""
Pure guard rules for the encounter token endpoints (Phase 40, D-16, D-20).

The server cannot read a player's mind, so the caller role is the Django
session plus the staff flag. A logged-in staff user is the GM; an anonymous
request, or a logged-in account without the staff flag, is a player display.
The server never loads deck geometry here: a drop is judged by the live room
visibility map only.
"""
from core.encounter_utils import is_room_hidden


def is_gm_request(request) -> bool:
    """The single definition of the GM role: authenticated AND `is_staff`.

    Bare authentication is not enough. A player who logs in with an account the
    GM created for them carries a valid session but no staff flag (T-40-45).
    A request without a `user` attribute counts as anonymous.
    """
    user = getattr(request, 'user', None)
    return bool(
        getattr(user, 'is_authenticated', False) and getattr(user, 'is_staff', False)
    )


def player_move_refusal(token, room_id, visibility):
    """Return a refusal message for a non-GM move, or None when it is allowed.

    Allowed only for a `player` token dropped into a named room the visibility
    map does not mark hidden.
    """
    if not isinstance(token, dict) or token.get('type') != 'player':
        return 'Players may move only player tokens'
    if not isinstance(room_id, str) or not room_id:
        return 'A room is required'
    if not isinstance(visibility, dict):
        visibility = {}
    if is_room_hidden(visibility, room_id):
        return 'Room is not revealed'
    return None


def cell_occupied(tokens, x, y, exclude_id=None) -> bool:
    """True when a token other than `exclude_id` holds the exact integer cell (x, y)."""
    for token_id, token in (tokens or {}).items():
        if token_id == exclude_id or not isinstance(token, dict):
            continue
        if token.get('x') == x and token.get('y') == y:
            return True
    return False
