"""
ship_writeback.py - the host side of an export from Blender: validate, splice the YAML in memory, then replace
the real files in a safe order.

Pure Python (stdlib plus `yaml` through the splicer), no `bpy` import: the whole rule set is tested in git without
Blender (D-04, D-06). Blender's part only extracts raw geometry (`<slug>.geometry.json`) and builds the glb.

Two host steps around Blender (D-09):

    stage   validates everything, computes the new `deckplan.yaml` text in memory and writes only temporary
            files under `<work-dir>/<slug>.stage/` (`stage.json`, and `deckplan.yaml.new` when the text changed).
            Any validation error raises `StageRefused` with every error listed and writes nothing.
    commit  replaces the real files: `deckplan.yaml` first, the Blender master second and the glb last, so a glb is
            never newer than the master it came from.

CLI (exit 0 ok, 1 refused with the errors on stderr, 2 usage or IO):

    python3 tools/blender/ship_writeback.py stage <slug> --geometry FILE [--ship-dir DIR] [--work-dir DIR] [--dry-run]
    python3 tools/blender/ship_writeback.py commit <slug> [--ship-dir DIR] [--work-dir DIR] [--blend-new FILE] [--glb-new FILE]

`geometry.json` (from Blender pass 1): `{format: 1, slug, grid_center, recorded_fingerprint, master_format, errors,
warnings, dropped_doors: [door ids the import skipped], items: [{id, janus_type, object, raw}], unions: {room_id: raw}}`. `raw` is the raw geometry of
`shapes.py`: `{outers, holes}` in grid coordinates for the mesh kinds, `{x, y, xaxis, width}` for a door. Nothing
read from the file is used as a path or written as text: ids go through `janus_ids.parse_id` and only finite
numbers reach the splicer (T-43-17).

`stage.json`: `{format: 1, slug, base_sha256, new_sha256, unchanged, changed: [{id, fields}], renamed:
[{old_ids, new_id}], new_baselines, new_fingerprint, warnings}`. `renamed` lists every room that changed kind
(always to `room:<id>:polygon`) so the master copy can follow; its `changed` entry is keyed by the new id with
`fields` `['shape']`.
"""

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

import deckplan_splice  # noqa: E402
import janus_ids  # noqa: E402
import shapes  # noqa: E402
import ship_validate  # noqa: E402  (also puts the repository root on sys.path for `core`)
from core import ship_fingerprint  # noqa: E402

_REPO_ROOT = os.path.dirname(os.path.dirname(_HERE))

STAGE_FORMAT = 1
MAX_GEOMETRY_BYTES = 64 * 1024 * 1024
MAX_STAGE_JSON_BYTES = 16 * 1024 * 1024
MAX_LINE = 300

YAML_NAME = 'deckplan.yaml'
YAML_NEW_NAME = 'deckplan.yaml.new'
STAGE_JSON_NAME = 'stage.json'

_SHA256 = frozenset('0123456789abcdef')


class StageRefused(ValueError):
    """A refusal with every error listed; nothing was written."""

    def __init__(self, errors):
        self.errors = [errors] if isinstance(errors, str) else [str(e) for e in errors]
        super().__init__('\n'.join(self.errors))


# ---------------------------------------------------------------- small helpers
def _clean(value, limit=MAX_LINE):
    """Text for an error line: control characters replaced, length capped (a value from geometry.json)."""
    text = value if isinstance(value, str) else repr(value)
    text = ''.join(ch if ch.isprintable() else '?' for ch in text)
    return text if len(text) <= limit else text[:limit] + '...'


def _sha256(data):
    return hashlib.sha256(data).hexdigest()


def _is_sha256(value):
    return isinstance(value, str) and len(value) == 64 and all(ch in _SHA256 for ch in value)


def _read_deckplan(ship_dir):
    """(text, sha256 of the file bytes). The bytes are decoded without newline translation so a CRLF file survives."""
    path = Path(ship_dir) / YAML_NAME
    if path.stat().st_size > deckplan_splice.MAX_TEXT_BYTES:
        raise StageRefused(f'{YAML_NAME} is larger than {deckplan_splice.MAX_TEXT_BYTES} bytes')
    data = path.read_bytes()
    try:
        return data.decode('utf-8'), _sha256(data)
    except UnicodeDecodeError as exc:
        raise StageRefused(f'{YAML_NAME} is not valid UTF-8 ({exc.reason})') from exc


def _deck_spacing(ship_dir):
    """The `deck_spacing` of `model.yaml` (None when the file or the key is absent), read as the fingerprint reads it."""
    path = Path(ship_dir) / 'model.yaml'
    if not path.exists():
        return None
    if path.stat().st_size > ship_fingerprint.MAX_YAML_BYTES:
        raise StageRefused(f'model.yaml is larger than {ship_fingerprint.MAX_YAML_BYTES} bytes')
    data = yaml.safe_load(path.read_text(encoding='utf-8'))
    return data.get('deck_spacing') if isinstance(data, dict) else None


def _fingerprint_of_text(ship_dir, text):
    return ship_fingerprint.geometry_fingerprint(yaml.safe_load(text), _deck_spacing(ship_dir))


def _stage_dir(work_dir, slug):
    return Path(work_dir) / f'{slug}.stage'


# ---------------------------------------------------------------- geometry.json structure
def _check_geometry(geometry, expected_slug):
    """The structural checks that make the rest meaningful; StageRefused at once when the file cannot be read."""
    if not isinstance(geometry, dict):
        raise StageRefused('geometry: not a JSON object')
    if geometry.get('format') != 1 or isinstance(geometry.get('format'), bool):
        raise StageRefused(f'geometry: unsupported format {_clean(geometry.get("format"))}; this tool reads format 1')
    slug = geometry.get('slug')
    if not ship_validate.slug_ok(slug):
        raise StageRefused(f'geometry: {_clean(slug)} is not a valid ship slug '
                           '(lowercase letters, digits, _ and -)')
    if expected_slug is not None and slug != expected_slug:
        raise StageRefused(f'geometry is for ship {slug!r}, not {expected_slug!r}')
    if not isinstance(geometry.get('items'), list):
        raise StageRefused('geometry: items is not a list')
    for key in ('errors', 'warnings', 'dropped_doors'):
        if not isinstance(geometry.get(key, []), list):
            raise StageRefused(f'geometry: {key} is not a list')
    if not all(isinstance(jid, str) for jid in geometry.get('dropped_doors', [])):
        raise StageRefused('geometry: dropped_doors holds something that is not an id')
    if not isinstance(geometry.get('unions', {}), dict):
        raise StageRefused('geometry: unions is not an object')
    return slug


def _geometry_items(geometry):
    """({janus_id: entry}, identity entries, errors) for the geometry items.

    The first of a repeated id is kept (the repeat is reported by `identity_errors`). An entry that is not an
    object is an error; an entry with no usable id still goes to the identity check, which reports a missing id on
    an owned type.
    """
    found, entries, errors = {}, [], []
    for index, entry in enumerate(geometry['items']):
        if not isinstance(entry, dict):
            errors.append(f'items[{index}]: not an object; export again')
            continue
        jid = entry.get('id') if isinstance(entry.get('id'), str) else None
        name = _clean(entry.get('object')) if isinstance(entry.get('object'), str) else f'items[{index}]'
        janus_type = entry.get('janus_type') if isinstance(entry.get('janus_type'), str) else ''
        entries.append((name, janus_type, jid))
        if jid is not None:
            found.setdefault(jid, entry)
    entries.sort(key=lambda e: (e[2] or '', e[0]))
    return found, entries, errors


# ---------------------------------------------------------------- shapes to edits
_YAML_OWNED_KINDS = frozenset({'room_rect', 'room_polygon', 'room_circle', 'door', 'hull_polygon', 'hull_hole'})


def _parse(jid):
    try:
        return janus_ids.parse_id(jid)
    except janus_ids.IdError:
        return None


def _skipped_doors(geometry):
    """The door ids the import skipped because the app does not draw them (never built, so never in the scene)."""
    skipped = set()
    for jid in geometry.get('dropped_doors', []):
        parsed = _parse(jid)
        if parsed is not None and parsed.kind == 'door':
            skipped.add(jid)
    return skipped


def _id_errors(geo, yaml_items, skipped=frozenset()):
    """(unrecognised ids, missing in the scene, not in the YAML), each sorted by id.

    A door in `skipped` was never built in the master (the app drops it, Phase 37), so it is not missing."""
    unknown, extra = [], []
    for jid in sorted(geo):
        parsed = _parse(jid)
        if parsed is None:
            unknown.append(f'{_clean(jid)}: not a recognised janus_id; export again from an unmodified master')
        elif parsed.kind in _YAML_OWNED_KINDS and jid not in yaml_items:
            extra.append(f'{jid}: not in deckplan.yaml; rooms and doors are added in deckplan.yaml')
    missing = [f'{jid}: missing in the scene; rooms and doors are removed in deckplan.yaml'
               for jid in sorted(yaml_items) if jid not in geo and jid not in skipped]
    return unknown, missing, extra


def _room_key(jid):
    parsed = janus_ids.parse_id(jid)
    return f'room:{parsed.parts[0]}'


class _Plan:
    """The edit set built from the geometry: edits, conversions and the lists stage.json reports."""

    def __init__(self):
        self.edits = {}
        self.conversions = {}
        self.renamed = []
        self.changed_by_id = {}
        self.errors = []


def _shape_of(jid, item, entry, errors):
    try:
        return shapes.values_from_raw(item['kind'], item['values'], entry.get('raw'))
    except shapes.ShapeError as exc:
        errors.append(f'{jid}: {_clean(str(exc), 600)}')
    except (TypeError, ValueError, KeyError, IndexError, AttributeError):
        errors.append(f'{jid}: the geometry is malformed; export again')
    return None


def _plan_edits(yaml_items, geo, unions):
    plan = _Plan()
    rect_pieces = {}                  # room key -> [(jid, Shape)] in index order
    rect_expected = {}                # room key -> [jid, ...] every rect id of that room in the YAML
    for jid, item in yaml_items.items():
        if item['kind'] == 'rect':
            rect_expected.setdefault(_room_key(jid), []).append(jid)
    for jid, item in yaml_items.items():
        entry = geo.get(jid)
        if entry is None:
            continue
        shape = _shape_of(jid, item, entry, plan.errors)
        if shape is None:
            continue
        kind = item['kind']
        if kind == 'rect':
            rect_pieces.setdefault(_room_key(jid), []).append((jid, shape))
        elif kind == 'circle':
            if shape.kind == 'polygon':
                _convert(plan, _room_key(jid), [jid], shape)
            elif not shapes.same_shape(kind, item['values'], shape):
                _edit(plan, jid, kind, item['values'], shape)
        elif not shapes.same_shape(kind, item['values'], shape):
            _edit(plan, jid, kind, item['values'], shape)
    for room_key, expected in rect_expected.items():
        pieces = rect_pieces.get(room_key, [])
        if len(pieces) != len(expected):
            continue                  # a missing piece or an unreadable one is already an error
        _plan_rect_room(plan, yaml_items, room_key, pieces, unions)
    return plan


def _edit(plan, jid, kind, baseline, shape):
    plan.edits[jid] = shape
    plan.changed_by_id[jid] = shapes.shape_fields(kind, baseline, shape)


def _convert(plan, room_key, old_ids, shape):
    new_id = f'{room_key}:polygon'
    plan.conversions[room_key] = shape
    plan.renamed.append({'old_ids': list(old_ids), 'new_id': new_id})
    plan.changed_by_id[old_ids[0]] = ['shape']       # reported under the new id; see stage()


def _plan_rect_room(plan, yaml_items, room_key, pieces, unions):
    ids = [jid for jid, _ in pieces]
    room_id = room_key.split(':', 1)[1]
    pieces_shapes = [shape for _, shape in pieces]
    if len(pieces) == 1 and pieces_shapes[0].kind == 'polygon':
        _convert(plan, room_key, ids, pieces_shapes[0])
        return
    if all(shape.kind == 'rect' for shape in pieces_shapes):
        for jid, shape in pieces:
            baseline = yaml_items[jid]['values']
            if not shapes.same_shape('rect', baseline, shape):
                _edit(plan, jid, 'rect', baseline, shape)
        return
    if unions.get(room_id) is None:
        plan.errors.append(f'{room_key}: reshaped piece needs the union outline; export again')
        return
    baseline_rects = [yaml_items[jid]['values'] for jid in ids]
    try:
        result = shapes.room_shape_from_pieces(baseline_rects, pieces_shapes, unions.get(room_id))
    except shapes.ShapeError as exc:
        plan.errors.append(f'{room_key}: {_clean(str(exc), 600)}')
        return
    except (TypeError, ValueError, KeyError, IndexError, AttributeError):
        plan.errors.append(f'{room_key}: the union outline is malformed; export again')
        return
    _convert(plan, room_key, ids, shapes.Shape('polygon', result.values))


# ---------------------------------------------------------------- the conflict guard
def _fingerprint_conflict(ship_dir, recorded, slug):
    """The refusal line when the YAML geometry is not the geometry the master was written from, else None (D-05)."""
    current = ship_fingerprint.fingerprint_ship_dir(ship_dir)
    if recorded == current:
        return None
    detail = '' if recorded is not None else ' (the master records no geometry fingerprint)'
    return (f'deckplan.yaml changed since the master was written{detail}; run `ship.sh import {slug}` to rebuild '
            'the master from the YAML (edits not yet exported from Blender are lost), then redo the edit')


# ---------------------------------------------------------------- stage
def stage(ship_dir, geometry, work_dir, dry_run=False, expected_slug=None):
    """Validate `geometry` against `deckplan.yaml`, compute the new text in memory and write the stage files.

    Returns the stage record (the same dict `stage.json` holds). Raises `StageRefused` with every error and writes
    nothing when anything is wrong. `dry_run` computes everything and writes nothing at all.
    """
    slug = _check_geometry(geometry, expected_slug)
    text, base_sha = _read_deckplan(ship_dir)
    all_items = deckplan_splice.owned_items(text)
    data = deckplan_splice.parse_text(text)[1]
    decks = data.get('decks') if isinstance(data, dict) and isinstance(data.get('decks'), list) else []
    yaml_items = {jid: item for jid, item in all_items.items() if item['kind'] != 'deck'}
    geo, identity_entries, item_errors = _geometry_items(geometry)
    unions = geometry.get('unions', {})

    # The checks run in this order and all of them run: the lines are listed in the same order every time.
    conflict = _fingerprint_conflict(ship_dir, geometry.get('recorded_fingerprint'), slug)
    blender_errors = [_clean(line, 600) for line in geometry.get('errors', [])]
    rules = ship_validate.rotation_errors(decks) + ship_validate.door_structure_errors(decks)
    identity = ship_validate.identity_errors(identity_entries)
    unknown, missing, extra = _id_errors(geo, yaml_items, _skipped_doors(geometry))
    plan = _plan_edits(yaml_items, geo, unions)
    shape_errors = sorted(plan.errors)

    new_text = text
    splice_errors, regressions = [], []
    if not plan.errors:
        try:
            new_text = deckplan_splice.apply_edits(text, plan.edits, plan.conversions)
        except deckplan_splice.SpliceError as exc:
            splice_errors.append(f'{YAML_NAME}: {_clean(str(exc), 600)}')
        else:
            if new_text != text:
                after = yaml.safe_load(new_text)
                regressions = sorted(ship_validate.door_wall_regressions(
                    decks, after.get('decks') if isinstance(after, dict) else None))
    errors = ([conflict] if conflict else []) + blender_errors + item_errors + rules + identity + unknown + missing \
        + extra + shape_errors + splice_errors + regressions
    if errors:
        raise StageRefused([_clean(line, 600) for line in errors])
    unchanged = new_text == text
    new_bytes = new_text.encode('utf-8')
    changed = [{'id': jid, 'fields': plan.changed_by_id[jid]} for jid in yaml_items if jid in plan.changed_by_id]
    for entry in plan.renamed:
        for position, item in enumerate(changed):
            if item['id'] == entry['old_ids'][0]:
                changed[position] = {'id': entry['new_id'], 'fields': ['shape']}
    record = {
        'format': STAGE_FORMAT,
        'slug': slug,
        'base_sha256': base_sha,
        'new_sha256': _sha256(new_bytes),
        'unchanged': unchanged,
        'changed': changed,
        'renamed': plan.renamed,
        'new_baselines': {jid: item['values'] for jid, item in deckplan_splice.owned_items(new_text).items()},
        'new_fingerprint': _fingerprint_of_text(ship_dir, new_text),
        'warnings': [_clean(w) for w in geometry.get('warnings', [])],
    }
    if not dry_run:
        _write_stage(Path(work_dir), slug, record, None if unchanged else new_text)
    return record


def _write_stage(work_dir, slug, record, new_text):
    directory = _stage_dir(work_dir, slug)
    directory.mkdir(parents=True, exist_ok=True)
    stale_json = directory / STAGE_JSON_NAME
    if stale_json.exists():
        stale_json.unlink()
    new_path = directory / YAML_NEW_NAME
    if new_text is None:
        if new_path.exists():
            new_path.unlink()
    else:
        deckplan_splice.write_atomic(new_path, new_text)
    deckplan_splice.write_atomic(stale_json, json.dumps(record, indent=2, allow_nan=False) + '\n')


# ---------------------------------------------------------------- commit
MASTER_NAME = 'ship.blend'
BACKUP_NAME = 'ship.blend1'
GLB_NAME = 'model.glb'
TEMP_SUFFIX = '.tmp43'


def _read_stage_record(directory, slug):
    path = directory / STAGE_JSON_NAME
    if not path.is_file():
        raise StageRefused(f'no staged export found for {slug}; run stage first')
    try:
        if path.stat().st_size > MAX_STAGE_JSON_BYTES:
            raise StageRefused('stage.json is too large; run stage again')
        record = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError) as exc:
        if isinstance(exc, StageRefused):
            raise
        raise StageRefused('stage.json cannot be read; run stage again') from exc
    if (not isinstance(record, dict) or record.get('format') != STAGE_FORMAT or record.get('slug') != slug
            or not _is_sha256(record.get('base_sha256')) or not _is_sha256(record.get('new_sha256'))
            or not isinstance(record.get('unchanged'), bool)):
        raise StageRefused('stage.json is not a stage record this tool wrote; run stage again')
    return record


def _umask():
    mask = os.umask(0)
    os.umask(mask)
    return mask


def _temp_sibling(directory, name, write, mode_of):
    """A fsynced temp file in `directory` holding what `write(handle)` writes; returns its path.

    The mode is that of `mode_of` when that file exists, else 0644 minus the umask. The temp file is removed
    when anything fails, so a failure leaves nothing behind.
    """
    fd, tmp = tempfile.mkstemp(dir=directory, prefix=f'{name}.', suffix=TEMP_SUFFIX)
    try:
        with os.fdopen(fd, 'wb') as handle:
            write(handle)
            handle.flush()
            os.fsync(handle.fileno())
        try:
            mode = os.stat(mode_of).st_mode & 0o7777
        except OSError:
            mode = 0o644 & ~_umask()
        os.chmod(tmp, mode)
    except BaseException:
        _remove(tmp)
        raise
    return tmp


def _remove(path):
    try:
        os.unlink(path)
    except OSError:
        pass


def _copy_writer(source):
    def write(handle):
        with open(source, 'rb') as src:
            shutil.copyfileobj(src, handle)
    return write


def _source_errors(blend_new, glb_new):
    errors = []
    for label, path in (('--blend-new', blend_new), ('--glb-new', glb_new)):
        if path is not None and not os.path.isfile(path):
            errors.append(f'{label}: {_clean(os.fspath(path))} does not exist or is not a regular file')
    return errors


def commit(ship_dir, work_dir, blend_new=None, glb_new=None, slug=None):
    """Replace `deckplan.yaml` (when the stage holds a new text), then the master, then the glb.

    Every input is checked before the first replace, so a bad input never leaves a partial state: the stage record,
    the base sha256 of `deckplan.yaml` (it must still be what was staged against), the staged text and the source
    files. Each file is then copied to a `.tmp43` sibling in the ship directory and moved into place with
    `os.replace`, in the fixed order YAML, master (the old master is first kept as `ship.blend1`), glb, so a glb is
    never newer than the master it came from. A failure after the first replace raises `StageRefused` stating which
    files were replaced; the master is then older than `deckplan.yaml`, which the next stage refuses by fingerprint.
    On success the stage directory is removed. `slug` defaults to the name of `ship_dir`.
    """
    ship = Path(ship_dir)
    slug = slug if slug is not None else ship.name
    if not ship_validate.slug_ok(slug):
        raise StageRefused(f'{_clean(slug)} is not a valid ship slug (lowercase letters, digits, _ and -)')
    directory = _stage_dir(work_dir, slug)
    record = _read_stage_record(directory, slug)
    yaml_path = ship / YAML_NAME
    if _sha256(yaml_path.read_bytes()) != record['base_sha256']:
        raise StageRefused(f'{YAML_NAME} changed after staging; run export again')
    staged = None
    if not record['unchanged']:
        staged = (directory / YAML_NEW_NAME).read_bytes()
        if _sha256(staged) != record['new_sha256']:
            raise StageRefused(f'the staged {YAML_NEW_NAME} does not match stage.json; run export again')
    errors = _source_errors(blend_new, glb_new)
    if errors:
        raise StageRefused(errors)

    master = ship / MASTER_NAME
    steps = []                                  # (destination name, temp path) in replace order
    try:
        if staged is not None:
            steps.append((YAML_NAME, _temp_sibling(ship, YAML_NAME, lambda h: h.write(staged), yaml_path)))
        if blend_new is not None:
            if master.is_file():
                steps.append((BACKUP_NAME, _temp_sibling(ship, BACKUP_NAME, _copy_writer(master), master)))
            steps.append((MASTER_NAME, _temp_sibling(ship, MASTER_NAME, _copy_writer(blend_new), master)))
        if glb_new is not None:
            steps.append((GLB_NAME, _temp_sibling(ship, GLB_NAME, _copy_writer(glb_new), ship / GLB_NAME)))
    except BaseException:
        for _, tmp in steps:
            _remove(tmp)
        raise
    _replace_in_order(ship, steps, slug)
    shutil.rmtree(directory, ignore_errors=True)
    return record


def _replace_in_order(ship, steps, slug):
    """`os.replace` each temp into place in order; on a failure remove the unused temps and say what was replaced."""
    wanted = [name for name, _ in steps if name != BACKUP_NAME]
    replaced = []
    for index, (name, tmp) in enumerate(steps):
        try:
            os.replace(tmp, ship / name)
        except OSError as exc:
            for _, leftover in steps[index:]:
                _remove(leftover)
            raise StageRefused(_failure_lines(name, exc, replaced, wanted, slug)) from exc
        if name != BACKUP_NAME:
            replaced.append(name)


def _failure_lines(failed, exc, replaced, wanted, slug):
    lines = [f'commit stopped at {failed}: {_clean(str(exc), 300)}']
    if replaced:
        lines.append(f'replaced: {", ".join(replaced)}')
    else:
        lines.append('nothing was replaced')
    remaining = [name for name in wanted if name not in replaced]
    if remaining:
        lines.append(f'not replaced: {", ".join(remaining)}')
    if YAML_NAME in replaced and remaining:
        lines.append(f'{YAML_NAME} is now newer than the master, so the next export is refused; run '
                     f'`ship.sh import {slug}` to rebuild the master from the YAML, then export again')
    return lines


# ---------------------------------------------------------------- CLI
def _load_json(path, limit):
    size = os.stat(path).st_size
    if size > limit:
        raise ValueError(f'{os.path.basename(path)} is larger than {limit} bytes')

    def refuse(constant):
        raise ValueError(f'{constant} is not allowed in {os.path.basename(path)}')

    with open(path, encoding='utf-8') as handle:
        return json.load(handle, parse_constant=refuse)


def _summary(record):
    return 'unchanged' if record['unchanged'] else f'changed {len(record["changed"])} items'


def main(argv=None):
    parser = argparse.ArgumentParser(prog='ship_writeback.py', description='Write a Blender export back to a ship.')
    commands = parser.add_subparsers(dest='command', required=True)
    stage_cmd = commands.add_parser('stage', help='validate the geometry and stage the new deckplan.yaml')
    stage_cmd.add_argument('slug')
    stage_cmd.add_argument('--geometry', required=True, help='the geometry.json written by Blender')
    stage_cmd.add_argument('--ship-dir', default=None, help='default: data/ships/<slug> under the repository root')
    stage_cmd.add_argument('--work-dir', default=None, help='default: tools/blender/out')
    stage_cmd.add_argument('--dry-run', action='store_true', help='validate and report; write nothing')
    commit_cmd = commands.add_parser('commit', help='replace deckplan.yaml, the master and the glb')
    commit_cmd.add_argument('slug')
    commit_cmd.add_argument('--ship-dir', default=None)
    commit_cmd.add_argument('--work-dir', default=None)
    commit_cmd.add_argument('--blend-new', default=None, help='the new ship.blend written by Blender')
    commit_cmd.add_argument('--glb-new', default=None, help='the new model.glb written by Blender')
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:  # argparse printed the usage line; any bad command line is exit 2
        return exc.code if isinstance(exc.code, int) else 2
    if not ship_validate.slug_ok(args.slug):
        print(f'error: {args.slug!r} is not a valid ship slug (lowercase letters, digits, _ and -)', file=sys.stderr)
        return 2
    ship_dir = args.ship_dir or os.path.join(_REPO_ROOT, 'data', 'ships', args.slug)
    work_dir = args.work_dir or os.path.join(_HERE, 'out')
    try:
        if args.command == 'stage':
            geometry = _load_json(args.geometry, MAX_GEOMETRY_BYTES)
            record = stage(ship_dir, geometry, work_dir, dry_run=args.dry_run, expected_slug=args.slug)
            for line in record['warnings']:
                print(f'warning: {line}', file=sys.stderr)
            print(_summary(record))
        else:
            commit(ship_dir, work_dir, blend_new=args.blend_new, glb_new=args.glb_new, slug=args.slug)
    except StageRefused as exc:
        for line in exc.errors:
            print(f'error: {line}', file=sys.stderr)
        return 1
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f'error: {_clean(str(exc), 600)}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
