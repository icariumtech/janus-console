"""
Door contract (Phase 37): the ONE Python definition of the door-status list and the structural
door rules. Importable without Django (stdlib only).

Every door is fixed in place by an authored `position: {x, y, angle}` (D-01) and carries a
ship-unique `id` (D-03, D-04). `structural_errors` reports exactly five faults, per door:

- `along`            relational placement (an `along` key); the server never converts it (D-06)
- `missing-position` no `along` and no `position` mapping with numeric x, y and angle
- `missing-id`       id absent, None, blank, or not a string
- `duplicate-id`     an id already used by an earlier door on ANY deck of the deckplan
- `unknown-status`   a `status` key whose value is not exactly one of DOOR_STATUSES

Ids compare by exact code-point equality: no case folding, no Unicode normalisation. Status
matching is exact and case-sensitive; an absent `status` key is accepted, a null one is not.
Every function is pure, never mutates its input and never raises on malformed authored data.

The golden file `core/tests/fixtures/door_structure_vectors.json` pins `structural_errors` for this
module and for the TypeScript mirror (plan 37-08).
"""
import logging
from typing import NamedTuple

logger = logging.getLogger(__name__)

# ONE source line on purpose: the parity tests regex it, and every other surface (encounter_state,
# mapedit, MCP docs, schema doc, the Blender exporter) is pinned to this set (D-05, D-07).
DOOR_STATUSES = frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})

ISSUE_CODES = ('along', 'missing-position', 'missing-id', 'duplicate-id', 'unknown-status')

_POSITION_KEYS = ('x', 'y', 'angle')


class DoorIssue(NamedTuple):
    code: str
    label: str
    deck_id: object
    message: str


def _valid_id(value) -> bool:
    return isinstance(value, str) and value.strip() != ''


def door_label(door, deck_id, index) -> str:
    """Name a door for a message: its id, else its rooms as `[a, b]`, else `#<index> on deck <deck id>`."""
    if isinstance(door, dict):
        if _valid_id(door.get('id')):
            return door['id']
        rooms = door.get('rooms')
        if isinstance(rooms, list) and rooms:
            return '[' + ', '.join(str(room) for room in rooms) + ']'
    return f'#{index} on deck {deck_id}'


def _is_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _has_position(door) -> bool:
    position = door.get('position')
    return isinstance(position, dict) and all(_is_number(position.get(key)) for key in _POSITION_KEYS)


def structural_errors(decks) -> list:
    """
    The structural faults of every door of `decks` (a parsed deckplan `decks` list), as DoorIssue.

    Order is deck order, then door order, then rule order (along or position, id, status). Anything
    that is not a list of mapping decks holding lists of mapping doors is skipped silently.
    """
    issues = []
    if not isinstance(decks, list):
        return issues
    seen_ids = {}  # id -> deck id of the first door that used it, across ALL decks of this call
    for deck in decks:
        if not isinstance(deck, dict):
            continue
        doors = deck.get('doors')
        if not isinstance(doors, list):
            continue
        deck_id = deck.get('id')
        for index, door in enumerate(doors):
            if not isinstance(door, dict):
                continue
            label = door_label(door, deck_id, index)

            def report(code, text, _label=label, _deck_id=deck_id):
                issues.append(DoorIssue(code, _label, _deck_id, f'door {_label} (deck {_deck_id}): {text}'))

            if 'along' in door:
                report('along', "uses relational placement ('along'); give it a fixed 'position' {x, y, angle}")
            elif not _has_position(door):
                report('missing-position', "has no 'position' {x, y, angle} with numeric x, y and angle")

            door_id = door.get('id')
            if not _valid_id(door_id):
                report('missing-id', "has no usable 'id' (it must be a non-blank string)")
            elif door_id in seen_ids:
                report('duplicate-id', f"id {door_id!r} is already used by a door on deck {seen_ids[door_id]}")
            else:
                seen_ids[door_id] = deck_id

            if 'status' in door:
                status = door['status']
                if not isinstance(status, str) or status not in DOOR_STATUSES:
                    report('unknown-status', f"status {status!r} must be one of {', '.join(sorted(DOOR_STATUSES))}")
    return issues


def check_deckplan_data(data) -> list:
    """`structural_errors` of a parsed deckplan.yaml root of any type; [] unless it is a mapping with a decks list."""
    if not isinstance(data, dict):
        return []
    decks = data.get('decks')
    return structural_errors(decks) if isinstance(decks, list) else []


class DoorStructureError(ValueError):
    """Raised by a writer that refuses a deckplan; `.issues` holds the DoorIssue list."""

    def __init__(self, issues=()):
        self.issues = list(issues)
        super().__init__('; '.join(str(getattr(issue, 'message', issue)) for issue in self.issues))


# Keys of issues already logged, so a payload rebuilt on every poll does not flood the log.
# Cleared whole when it reaches `_WARNED_MAX` (the same bounded dedupe as encounter_shafts).
_WARNED = set()
_WARNED_MAX = 2000


def _plain(value) -> str:
    """`value` as text with CR and LF replaced by spaces, so authored text cannot forge log lines (T-37-01)."""
    return str(value).replace('\r', ' ').replace('\n', ' ')


def log_door_issues(source, version, issues) -> None:
    """
    One WARNING per distinct issue per file version; never raises.

    `source` names the file and `version` changes when the file does, so an unchanged file warns
    once however often the deckplan is reloaded. Values travel as logging arguments, never an f-string.
    """
    if not isinstance(issues, list):
        return
    for issue in issues:
        try:
            if not isinstance(issue, DoorIssue):
                continue
            key = (repr(source), repr(version), repr(issue.code), repr(issue.label))
            if key in _WARNED:
                continue
            if len(_WARNED) >= _WARNED_MAX:
                _WARNED.clear()
            _WARNED.add(key)
            logger.warning('deckplan %s: %s', _plain(source), _plain(issue.message))
        except Exception:  # diagnostics must never stop a load
            logger.debug('door issue could not be logged', exc_info=True)


def reset_door_warnings() -> None:
    """Forget every logged issue (tests)."""
    _WARNED.clear()
