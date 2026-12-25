# terminal/active_view_store.py
import copy
import json
import os
import sys
import tempfile
import threading
from pathlib import Path

from core.encounter_view import PROJECTIONS, ROTATION_OFFSETS

_lock = threading.Lock()

_DEFAULT_STATE: dict = {
    'view_type': 'STANDBY',
    'location_slug': '',
    'view_slug': '',
    'bridge_tab': '',
    'bridge_map_mode': 'galaxy',
    'bridge_label': '',
    'overlay_location_slug': '',
    'overlay_terminal_slug': '',
    'overlay_doc_slug': '',
    'janus_mode': 'DISPLAY',
    'janus_location_path': '',
    'janus_dialog_open': False,
    'janus_active_channel': 'story',
    'encounter_level': 1,
    'encounter_deck_id': '',
    'encounter_room_visibility': {},
    # Phase 21 plan 21-04: door id format is canonical `Door.id`, derived by
    # `doorNormalizer` from the authored YAML's explicit `id:` field. The
    # YAML migration preserved the legacy `${room.id}_door_${index}` form so
    # any pre-21-04 in-memory entries continue to resolve without explicit
    # migration.
    'encounter_door_status': {},
    'encounter_vents_visible': False,
    'encounter_projection': 'top-down',
    'encounter_rotation_offset': 0,
    # 3D hologram instead of the 2D map, for locations with a `model:` (GM toggle).
    'encounter_hologram': False,
    # The player terminal's own camera pose (zoom, pan, orbit), reported by the terminal so the GM Player View card can
    # mirror it. None, or a dict validated by `encounter_state.set_player_pose`. Emitted on the wire only while its
    # wire values still match the live view (`encounter_state.visible_player_pose`).
    'encounter_player_pose': None,
    # Slug of the encounter location whose authored default view was last
    # applied. Internal only (not in the SSE payload): BRIDGE/STANDBY switches
    # clear location_slug, so it cannot detect a return to the same location
    # and the GM's live view would be reset on every return (D-16).
    'encounter_view_location_slug': '',
    # Slug of the location whose room ids the flat `encounter_room_visibility` map
    # currently holds. Internal only (not in the SSE payload); empty means unknown,
    # and an unknown owner makes the ship-deck fields apply the map (fail closed).
    'encounter_visibility_owner_slug': '',
    'encounter_tokens_by_location': {},
    'encounter_active_portraits': [],
}

# State persists to disk so it survives gunicorn worker recycles
# (max_requests in docker/gunicorn.conf.py) and container restarts.
_BASE_DIR = Path(__file__).resolve().parent.parent
_STATE_PATH = Path(os.environ.get('JANUS_STATE_PATH', _BASE_DIR / 'var' / 'active_view.json'))


def normalize_view_fields(state: dict) -> dict:
    """Coerce the persisted view-orientation fields to their closed enums.

    Applied at the disk-load boundary so hand-edited or older-build values
    (a non-multiple of 90, a non-int, an unknown projection) can never reach
    `rotate_view` or the SSE payload. Invalid values fall back to the defaults.
    Mutates and returns `state`.
    """
    projection = state.get('encounter_projection')
    if not (isinstance(projection, str) and projection in PROJECTIONS):
        state['encounter_projection'] = _DEFAULT_STATE['encounter_projection']
    offset = state.get('encounter_rotation_offset')
    if not (isinstance(offset, int) and not isinstance(offset, bool) and offset in ROTATION_OFFSETS):
        state['encounter_rotation_offset'] = _DEFAULT_STATE['encounter_rotation_offset']
    if not isinstance(state.get('encounter_hologram'), bool):
        state['encounter_hologram'] = _DEFAULT_STATE['encounter_hologram']
    return state


def _load_from_disk() -> dict:
    state = copy.deepcopy(_DEFAULT_STATE)
    try:
        with _STATE_PATH.open('r', encoding='utf-8') as f:
            stored = json.load(f)
        if isinstance(stored, dict):
            # Merge stored values over defaults so newly-added keys still get
            # their default when the on-disk file predates them.
            for key in _DEFAULT_STATE:
                if key in stored:
                    state[key] = stored[key]
    except FileNotFoundError:
        pass
    except (OSError, ValueError) as exc:
        print(f'active_view_store: failed to load {_STATE_PATH}: {exc}', file=sys.stderr)
    return normalize_view_fields(state)


def _write_to_disk(state: dict) -> None:
    try:
        _STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
        # Atomic write: tmp file in the same dir, then rename.
        fd, tmp_path = tempfile.mkstemp(
            prefix='.active_view.', suffix='.json', dir=str(_STATE_PATH.parent)
        )
        try:
            with os.fdopen(fd, 'w', encoding='utf-8') as f:
                json.dump(state, f, default=str)
            os.replace(tmp_path, _STATE_PATH)
        except Exception:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            raise
    except OSError as exc:
        print(f'active_view_store: failed to persist {_STATE_PATH}: {exc}', file=sys.stderr)


_state: dict = _load_from_disk()


def get_state() -> dict:
    with _lock:
        return copy.deepcopy(_state)


def update_state(**kwargs) -> dict:
    with _lock:
        _state.update(kwargs)
        snapshot = dict(_state)
        _write_to_disk(snapshot)
        return snapshot


def update_state_fn(fn) -> dict:
    """Atomic read-modify-write: apply `fn(current_state) -> updates` under the lock.

    `fn` receives a deep copy of the current state and returns a dict of
    updates. Use this when the new value depends on the current one, so the
    read and the write form a single critical section (no lost updates).
    Exceptions from `fn` propagate and leave the state untouched.
    """
    with _lock:
        updates = fn(copy.deepcopy(_state))
        _state.update(updates)
        snapshot = dict(_state)
        _write_to_disk(snapshot)
        return snapshot
