"""
Deck rotation rule (Phase 38): the ONE Python definition of a valid and a mixed deck rotation.
Importable without Django (stdlib only).

The whole ship rotates as one (D-01), so every deck of a deckplan must carry the same `rotation`, and
that value must be exactly 0, 90, 180 or 270 (D-12). An omitted (or null) rotation reads 0 and takes part
in the comparison. `rotation_fault_kind` reports at most one fault for a deckplan:

- `invalid` a deck rotation is not exactly 0, 90, 180 or 270 (45, -90, 360, 90.5, a string, a list, a
            boolean, NaN and infinity are all invalid; an integral float such as 90.0 equals 90)
- `mixed`   every rotation is valid but they are not all equal; `invalid` wins when both apply

Every function is pure, never mutates its input and never raises on malformed authored data.

The wire form (`wire_rotation`, `with_wire_rotation`) is the one place a non-finite rotation is spelled:
the string 'NaN', 'Infinity' or '-Infinity' on every payload and listing. A string is invalid by
`normalized_rotation`, so the fault survives the trip; the loader never repairs the authored value (D-12, D-13).

The golden file `core/tests/fixtures/deck_rotation_vectors.json` pins `rotation_fault_kind` for this
module and for the TypeScript mirror (plan 38-05).
"""
import logging
import math

logger = logging.getLogger(__name__)

VALID_ROTATIONS = (0, 90, 180, 270)


def normalized_rotation(value):
    """
    The deck rotation as an int from VALID_ROTATIONS, or None when `value` is not a valid rotation.

    An absent or null value reads 0. A bool is rejected on purpose: False == 0 and True == 1 in Python,
    and `False` must not pass as a rotation of 0.
    """
    if value is None:
        return 0
    if isinstance(value, bool):
        return None
    if isinstance(value, float):
        if not value.is_integer():  # also rejects NaN and both infinities
            return None
        value = int(value)
    if isinstance(value, int) and value in VALID_ROTATIONS:
        return value
    return None


def _decks_only(decks) -> list:
    """The mapping entries of a decks list; [] when `decks` is not a list."""
    if not isinstance(decks, list):
        return []
    return [deck for deck in decks if isinstance(deck, dict)]


def rotation_fault_kind(decks):
    """None for a clean deckplan, else 'invalid' or 'mixed' (see the module docstring)."""
    rotations = [normalized_rotation(deck.get('rotation')) for deck in _decks_only(decks)]
    if any(rotation is None for rotation in rotations):
        return 'invalid'
    if len(set(rotations)) > 1:
        return 'mixed'
    return None


def rotation_summary(decks) -> list:
    """`[(deck_id, raw_rotation)]` in file order for logs and tests; an absent rotation is 0, a missing id ''."""
    summary = []
    for deck in _decks_only(decks):
        raw = deck.get('rotation')
        deck_id = deck.get('id')
        summary.append(('' if deck_id is None else deck_id, 0 if raw is None else raw))
    return summary


# Keys of faults already logged, so a deckplan reloaded on every poll does not flood the log. Cleared
# whole when it reaches `_WARNED_MAX` (the same bounded dedupe as door_contract).
_WARNED = set()
_WARNED_MAX = 2000


def _plain(value) -> str:
    """`value` as text with CR and LF replaced by spaces, so authored text cannot forge log lines."""
    return str(value).replace('\r', ' ').replace('\n', ' ')


def log_rotation_issue(source, version, kind, summary) -> None:
    """
    One WARNING per (source, file version, kind); never raises.

    `source` names the file and `version` changes when the file does, so an unchanged file warns once
    however often the deckplan is reloaded. The text names the deck ids and raw values for the operator
    (the flag that reaches a browser stays a bare boolean). Values travel as logging arguments.
    """
    try:
        key = (repr(source), repr(version), repr(kind))
        if key in _WARNED:
            return
        if len(_WARNED) >= _WARNED_MAX:
            _WARNED.clear()
        _WARNED.add(key)
        entries = summary if isinstance(summary, list) else []
        decks = ', '.join(
            f'{_plain(entry[0])}: {_plain(entry[1])}' for entry in entries if isinstance(entry, tuple) and len(entry) == 2
        )
        logger.warning('deckplan %s: %s deck rotation (%s)', _plain(source), _plain(kind), decks)
    except Exception:  # diagnostics must never stop a load
        logger.debug('deck rotation issue could not be logged', exc_info=True)


def reset_rotation_warnings() -> None:
    """Forget every logged fault (tests)."""
    _WARNED.clear()


# --- Wire form (Phase 38 gap closure, WR-02) --------------------------------------------------------------

# Deepest container level `_has_non_finite` and `wire_rotation` descend, so a self-referencing authored list
# can never raise RecursionError.
_WIRE_MAX_DEPTH = 8

_WIRE_SPELLING = {'nan': 'NaN', 'inf': 'Infinity', '-inf': '-Infinity'}


def _wire_spelling(value: float) -> str:
    """The JavaScript spelling of a non-finite float."""
    if math.isnan(value):
        return _WIRE_SPELLING['nan']
    return _WIRE_SPELLING['inf'] if value > 0 else _WIRE_SPELLING['-inf']


def _has_non_finite(value, depth=0) -> bool:
    """True for a non-finite float, or a list, tuple or dict holding one down to `_WIRE_MAX_DEPTH` levels."""
    if isinstance(value, float):
        return not math.isfinite(value)
    if depth >= _WIRE_MAX_DEPTH:
        return False
    if isinstance(value, (list, tuple)):
        return any(_has_non_finite(item, depth + 1) for item in value)
    if isinstance(value, dict):
        return any(_has_non_finite(item, depth + 1) for item in value.values())
    return False


def _wired(value, depth=0):
    if isinstance(value, float):
        return value if math.isfinite(value) else _wire_spelling(value)
    if depth >= _WIRE_MAX_DEPTH:
        return value
    if isinstance(value, (list, tuple)):
        return [_wired(item, depth + 1) for item in value]
    if isinstance(value, dict):
        return {key: _wired(item, depth + 1) for key, item in value.items()}
    return value


def wire_rotation(value):
    """
    The JSON-safe wire form of an authored deck rotation.

    JSON cannot carry NaN or infinity (a browser `JSON.parse` throws on the bare token and `useSSE` drops
    the whole event), so each non-finite float travels as the string 'NaN', 'Infinity' or '-Infinity'.
    A string is never a valid rotation (`normalized_rotation`), so every client still refuses the
    deckplan, and the GM line reads '<deck id>: rotation NaN'. Null or 0 would read as a valid 0 and hide
    the fault, so neither is used. Returns `value` itself when nothing in it is non-finite and never
    mutates its argument; the loader never repairs the authored value (D-12, D-13).
    """
    if not _has_non_finite(value):
        return value
    return _wired(value)


def with_wire_rotation(deck):
    """
    `deck` with its `rotation` in wire form: the same object when there is nothing to change (or `deck`
    is not a dict), otherwise a copy that differs only in `rotation`. Never mutates a shared loader dict.
    """
    if not isinstance(deck, dict) or not _has_non_finite(deck.get('rotation')):
        return deck
    return {**deck, 'rotation': wire_rotation(deck['rotation'])}
