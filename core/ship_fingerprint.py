"""Canonical geometry fingerprint of a ship deckplan (Phase 43, BLND-02).

Pure functions (stdlib plus `yaml` only, no Django import), so the same rules can be tested without a
database and read by the Blender host tooling.

`geometry_fingerprint` is the stamp the Blender export writes into the glb (`janus_geometry_fingerprint`) and
the server recomputes from the live YAML: a model whose stamp differs from the YAML is stale. It hashes
geometry only (deck ids, levels, rotation, room shapes, doors, hulls and the model `deck_spacing`), so a room
rename, a description edit, a POI move or a door status change never marks a model stale (A11, D-03).

Serialisation (ARCHITECTURE section 7): every number is a fixed 3-decimal string (`format(v, '.3f')`, `-0`
turned into `0`), keys are sorted and the JSON is compact, so Python and a JavaScript mirror agree on the
digest. The golden file `core/tests/fixtures/ship_fingerprint_vectors.json` pins the form; changing it is a
contract change for every stamped glb.

Nothing here raises on malformed authored data except `fingerprint_ship_dir`, which raises `FingerprintError`
for an unreadable file. YAML is only ever read with `yaml.safe_load` and never written (T-43-07).
"""
import hashlib
import json
import math
from pathlib import Path
from typing import Any, Optional

import yaml

from core.deck_rotation import normalized_rotation

MAX_YAML_BYTES = 262144  # 256 KB, T-43-07
DEFAULT_DOOR_WIDTH = 1  # the app default when a door carries no width


class FingerprintError(ValueError):
    """A ship directory file could not be read as a YAML mapping."""


def _num(value: Any) -> Optional[str]:
    """The value as a fixed 3-decimal string, or None for anything that is not a finite number.

    A bool is not a number. A rounding result of negative zero (`-0.0`, `-0.0004`) reads `0.000`.
    """
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        if not math.isfinite(value):
            return None
        text = format(float(value), '.3f')
    except (OverflowError, ValueError):
        return None
    return '0.000' if text == '-0.000' else text


def _ident(value: Any) -> Optional[str]:
    """An id as text: a string stays, a number is formatted, anything else is None."""
    if isinstance(value, str):
        return value
    return _num(value)


def _mappings(raw: Any) -> list:
    """The mapping entries of a list; [] when `raw` is not a list."""
    return [item for item in raw if isinstance(item, dict)] if isinstance(raw, list) else []


def _points(raw: Any) -> Optional[list]:
    """A polygon as `[[x, y], ...]` number strings; None when `raw` is not a list. Non-pairs are skipped."""
    if not isinstance(raw, (list, tuple)):
        return None
    points = []
    for point in raw:
        if isinstance(point, (list, tuple)) and len(point) >= 2:
            points.append([_num(point[0]), _num(point[1])])
    return points


def _polygons(raw: Any) -> Optional[list]:
    """A list of polygons (hull `polygons`, room or hull `holes`); None when `raw` is not a list."""
    if not isinstance(raw, (list, tuple)):
        return None
    return [points for points in (_points(item) for item in raw) if points is not None]


def _hull(raw: Any) -> Optional[dict]:
    """The hull's `polygon`, `polygons` and `holes`; None when there is no hull mapping."""
    if not isinstance(raw, dict):
        return None
    return {
        'polygon': _points(raw.get('polygon')),
        'polygons': _polygons(raw.get('polygons')),
        'holes': _polygons(raw.get('holes')),
    }


def _room(room: dict) -> dict:
    """One room. A polygon beats a circle beats rects, the same priority as deckplan_to_json.mjs."""
    out: dict = {'id': _ident(room.get('id'))}
    circle = room.get('circle')
    if room.get('polygon'):
        out['shape'] = 'polygon'
        out['polygon'] = _points(room.get('polygon'))
        out['holes'] = _polygons(room.get('holes'))
    elif circle:
        out['shape'] = 'circle'
        circle = circle if isinstance(circle, dict) else {}
        out['circle'] = {'cx': _num(circle.get('cx')), 'cy': _num(circle.get('cy')), 'r': _num(circle.get('r'))}
    elif room.get('rects'):
        out['shape'] = 'rects'
        out['rects'] = [
            {
                'x': _num(rect.get('x')),
                'y': _num(rect.get('y')),
                'w': _num(rect.get('w')),
                'h': _num(rect.get('h')),
                'chamfer': _num(rect.get('chamfer', 0)),
            }
            for rect in _mappings(room.get('rects'))
        ]
    else:
        out['shape'] = 'none'
    return out


def _door(door: dict) -> dict:
    """One door: id, position, width (1 when absent), rooms in authored order and type."""
    position = door.get('position') if isinstance(door.get('position'), dict) else {}
    rooms = door.get('rooms')
    door_type = door.get('type')
    return {
        'id': _ident(door.get('id')),
        'x': _num(position.get('x')),
        'y': _num(position.get('y')),
        'angle': _num(position.get('angle')),
        'width': _num(door.get('width', DEFAULT_DOOR_WIDTH)),
        'rooms': [_ident(room) for room in rooms] if isinstance(rooms, list) else [],
        'type': door_type if isinstance(door_type, str) else None,
    }


def _deck(deck: dict) -> dict:
    rotation = normalized_rotation(deck.get('rotation'))
    return {
        'id': _ident(deck.get('id')),
        'level': _num(deck.get('level')),
        'rotation': 'invalid' if rotation is None else _num(rotation),
        'hull': _hull(deck.get('hull')),
        'rooms': [_room(room) for room in _mappings(deck.get('rooms'))],
        'doors': [_door(door) for door in _mappings(deck.get('doors'))],
    }


def canonical_geometry(deckplan: Any, deck_spacing: Any = None) -> dict:
    """The geometry subset of a deckplan as a plain dict with every number a fixed 3-decimal string."""
    plan = deckplan if isinstance(deckplan, dict) else {}
    return {
        'deck_spacing': _num(deck_spacing),
        'hull': _hull(plan.get('hull')),
        'decks': [_deck(deck) for deck in _mappings(plan.get('decks'))],
    }


def geometry_fingerprint(deckplan: Any, deck_spacing: Any = None) -> str:
    """SHA-256 hex digest of the canonical geometry JSON (sorted keys, compact separators)."""
    text = json.dumps(canonical_geometry(deckplan, deck_spacing), sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def _load_mapping(path: Path) -> dict:
    """A YAML mapping read with `safe_load`; FingerprintError for a missing, oversized or non-mapping file."""
    try:
        if path.stat().st_size > MAX_YAML_BYTES:
            raise FingerprintError(f'{path.name}: larger than {MAX_YAML_BYTES} bytes')
        data = yaml.safe_load(path.read_text(encoding='utf-8'))
    except FingerprintError:
        raise
    except (OSError, UnicodeDecodeError, yaml.YAMLError) as exc:
        raise FingerprintError(f'{path.name}: cannot be read ({type(exc).__name__})') from exc
    if data is None:
        return {}
    if not isinstance(data, dict):
        raise FingerprintError(f'{path.name}: not a mapping')
    return data


def fingerprint_ship_dir(ship_dir: Any) -> str:
    """The fingerprint of `deckplan.yaml` plus the optional `model.yaml` `deck_spacing` in a ship directory."""
    directory = Path(ship_dir)
    deckplan = _load_mapping(directory / 'deckplan.yaml')
    model_path = directory / 'model.yaml'
    model = _load_mapping(model_path) if model_path.exists() else {}
    return geometry_fingerprint(deckplan, model.get('deck_spacing'))
