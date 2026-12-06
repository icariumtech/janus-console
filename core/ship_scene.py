"""Scene-contract helpers for the 3D ship view (Phase 38).

Pure functions (stdlib, `yaml` and the fog predicate only, no Django import), so the same rules can be
tested without a database.

`compute_grid_center` is the single ship centre every viewer shares (D-10). The server computes it once
per location over every room outline and every hull vertex, hidden rooms included, and sends only two
numbers (T-38-01: the extent of hidden rooms is accepted under AR-35-01, an id never rides along). It
mirrors the bounds formula in `tools/blender/deckplan_to_json.mjs` (rect corners, circle extents, room
polygon vertices, shared and per-deck hull polygon vertices; hull `holes` never extend it).
"""
import logging
import math
from pathlib import Path
from typing import Any, Iterator, Optional

import yaml

from core.encounter_utils import is_room_hidden

logger = logging.getLogger(__name__)


def _finite(value: Any) -> Optional[float]:
    """The value as a float when it is a finite int or float (not bool), else None."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value) if math.isfinite(value) else None


def _points(raw: Any) -> Iterator[tuple]:
    """Finite (x, y) pairs of a polygon vertex list; anything that is not a pair of numbers is skipped."""
    if not isinstance(raw, (list, tuple)):
        return
    for point in raw:
        if not isinstance(point, (list, tuple)) or len(point) < 2:
            continue
        x, y = _finite(point[0]), _finite(point[1])
        if x is not None and y is not None:
            yield x, y


def _hull_points(hull: Any) -> Iterator[tuple]:
    """Vertices of the `polygon` and `polygons` keys of a hull; `holes` are deliberately skipped."""
    if not isinstance(hull, dict):
        return
    yield from _points(hull.get('polygon'))
    polygons = hull.get('polygons')
    if isinstance(polygons, (list, tuple)):
        for polygon in polygons:
            yield from _points(polygon)


def _room_points(room: Any) -> Iterator[tuple]:
    """Extent points of one room: rect corners, circle extents and polygon vertices."""
    if not isinstance(room, dict):
        return
    yield from _points(room.get('polygon'))
    circle = room.get('circle')
    if isinstance(circle, dict):
        cx, cy, r = _finite(circle.get('cx')), _finite(circle.get('cy')), _finite(circle.get('r'))
        if cx is not None and cy is not None and r is not None:
            yield cx - r, cy - r
            yield cx + r, cy + r
    rects = room.get('rects')
    if isinstance(rects, (list, tuple)):
        for rect in rects:
            if not isinstance(rect, dict):
                continue
            x, y, w, h = (_finite(rect.get(key)) for key in ('x', 'y', 'w', 'h'))
            if None in (x, y, w, h):
                continue
            yield x, y
            yield x + w, y + h


def compute_grid_center(decks: Any, shared_hull: Any) -> Optional[list]:
    """The midpoint `[cx, cy]` of the min and max grid coordinate over the whole location, or None.

    Walks every room of every deck plus the shared hull and each deck hull. Non-numeric, boolean and
    non-finite coordinates are skipped; None means nothing finite remained (never an error, T-38-04).
    """
    xs: list = []
    ys: list = []

    def take(points: Iterator[tuple]) -> None:
        for x, y in points:
            xs.append(x)
            ys.append(y)

    take(_hull_points(shared_hull))
    for deck in decks if isinstance(decks, (list, tuple)) else []:
        if not isinstance(deck, dict):
            continue
        take(_hull_points(deck.get('hull')))
        rooms = deck.get('rooms')
        for room in rooms if isinstance(rooms, (list, tuple)) else []:
            take(_room_points(room))
    if not xs:
        return None
    center = [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2]
    return center if all(math.isfinite(v) for v in center) else None


def grid_center_for(deckplan: Any) -> Optional[list]:
    """`compute_grid_center` over a loaded deckplan; None for a missing, empty or malformed one."""
    try:
        if not isinstance(deckplan, dict):
            return None
        return compute_grid_center(deckplan.get('decks'), deckplan.get('hull'))
    except (KeyError, TypeError, AttributeError, ValueError, OverflowError, ArithmeticError):
        logger.debug('grid_center skipped for a malformed deckplan', exc_info=True)
        return None


MAX_MODEL_YAML_BYTES = 262144
MAX_ACCENTS = 2000
MAX_SPACING_TEXT = 64
ACCENT_VALUES = ('room', 'corridor', 'amber', 'hazard')


def _spacing(value: Any) -> Any:
    """`deck_spacing` as a JSON-safe scalar the browser validates itself, or None to omit it.

    Finite ints and floats, bools and short strings pass through raw; None, lists, mappings, NaN and
    the infinities are dropped so no non-finite number can reach the SSE JSON (T-38-09).
    """
    if isinstance(value, bool) or isinstance(value, int):
        return value
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, str) and len(value) <= MAX_SPACING_TEXT:
        return value
    return None


def _accents(raw: Any) -> dict:
    """The valid `room_id: accent` entries (non-empty string key, one of ACCENT_VALUES), first 2000."""
    accents: dict = {}
    if not isinstance(raw, dict):
        return accents
    for room_id, accent in raw.items():
        if isinstance(room_id, str) and room_id and isinstance(accent, str) and accent in ACCENT_VALUES:
            accents[room_id] = accent
            if len(accents) >= MAX_ACCENTS:
                break
    return accents


def read_model_settings(data_dir: Any, location_dir: Any) -> dict:
    """The app-read fields of `<location_dir>/model.yaml`: `deck_spacing` (optional) and `accents`.

    Reads only a regular file whose resolved path lies inside the data directory (symlinks and a
    location directory outside it are refused, T-38-07), no larger than 256 KB (T-38-10), through
    `yaml.safe_load` only. A missing file (or an empty one) gives the defaults silently; any other
    problem logs one WARNING and gives the defaults, so a bad model.yaml never blocks the location.
    Blender-only fields (hull_profile, nacelles, engines, hull_rings, room_height) are never returned (D-04).
    """
    defaults: dict = {'accents': {}}
    candidate = Path(location_dir) / 'model.yaml'
    try:
        if not candidate.exists() and not candidate.is_symlink():
            return defaults
        path = candidate.resolve()
        if not path.is_relative_to(Path(data_dir).resolve()) or not path.is_file():
            logger.warning('Ignoring model.yaml in %s: not a regular file inside the data directory', location_dir)
            return defaults
        if path.stat().st_size > MAX_MODEL_YAML_BYTES:
            logger.warning('Ignoring model.yaml in %s: larger than %d bytes', location_dir, MAX_MODEL_YAML_BYTES)
            return defaults
        with open(path, 'rb') as handle:
            raw = handle.read(MAX_MODEL_YAML_BYTES + 1)
        if len(raw) > MAX_MODEL_YAML_BYTES:
            logger.warning('Ignoring model.yaml in %s: larger than %d bytes', location_dir, MAX_MODEL_YAML_BYTES)
            return defaults
        data = yaml.safe_load(raw.decode('utf-8'))
    except (OSError, yaml.YAMLError, ValueError, TypeError, UnicodeDecodeError, RecursionError) as exc:
        logger.warning('Ignoring unreadable model.yaml in %s: %s', location_dir, exc.__class__.__name__)
        return defaults
    if data is None:
        return defaults
    if not isinstance(data, dict):
        logger.warning('Ignoring model.yaml in %s: top level is not a mapping', location_dir)
        return defaults
    settings: dict = {}
    spacing = _spacing(data.get('deck_spacing'))
    if spacing is not None:
        settings['deck_spacing'] = spacing
    settings['accents'] = _accents(data.get('accents'))
    return settings


def filter_accents_for_player(accents: Any, visibility: Any) -> dict:
    """The accents of rooms a player may see: every room `is_room_hidden` reports hidden is removed (T-38-08)."""
    if not isinstance(accents, dict):
        return {}
    fog = visibility if isinstance(visibility, dict) else {}
    return {room_id: accent for room_id, accent in accents.items() if not is_room_hidden(fog, room_id)}


def model_settings_for_player(deckplan: Any, data_dir: Any, location_dir: Any, visibility: Any) -> dict:
    """The `model_settings` block for a player: whole-location centre plus viewer-filtered accents (D-10, D-11)."""
    settings = read_model_settings(data_dir, location_dir)
    return {
        'grid_center': grid_center_for(deckplan),
        **settings,
        'accents': filter_accents_for_player(settings['accents'], visibility),
    }


def model_settings_for_gm(deckplan: Any, data_dir: Any, location_dir: Any) -> dict:
    """The same block with every accent, for the GM-only all-decks listing (D-11, T-38-11, behind a GM login)."""
    return {'grid_center': grid_center_for(deckplan), **read_model_settings(data_dir, location_dir)}
