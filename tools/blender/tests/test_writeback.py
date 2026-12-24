"""
test_writeback.py - stdlib unittest coverage for tools/blender/ship_writeback.py.

Every test works on a temporary copy of the committed fixtures; nothing under data/ or
tools/blender/tests/fixtures is touched, and no Blender is needed.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_writeback.py" -v
(NOT `python manage.py test` - tools/ is not a Django app.)
"""

import contextlib
import copy
import difflib
import io
import json
import math
import os
import shutil
import sys
import tempfile
import unittest

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import deckplan_splice as sp
import shapes
import ship_writeback as wb
from core import ship_fingerprint

FIXTURES = os.path.join(_HERE, 'fixtures')
DECKPLAN = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
MODEL = os.path.join(FIXTURES, 'model_two_deck.yaml')
RESHAPE = os.path.join(FIXTURES, 'deckplan_reshape.yaml')
SLUG = 'x'


def read_text(path):
    with open(path, encoding='utf-8', newline='') as handle:
        return handle.read()


def read_bytes(path):
    with open(path, 'rb') as handle:
        return handle.read()


def write_text(path, text):
    with open(path, 'w', encoding='utf-8', newline='') as handle:
        handle.write(text)


def tree_bytes(directory):
    """{relative path: bytes} for every file below a directory (empty dict for an empty directory)."""
    out = {}
    for base, _dirs, names in os.walk(directory):
        for name in names:
            path = os.path.join(base, name)
            out[os.path.relpath(path, directory)] = read_bytes(path)
    return out


# ---------------------------------------------------------------- building geometry
def janus_type_for(jid):
    head = jid.split(':', 1)[0]
    return {'room': 'room', 'door': 'door', 'hull': 'hull_plate'}[head]


def door_raw(values):
    angle = math.radians(values.get('angle', 0) or 0)
    return {'x': values['x'], 'y': values['y'], 'xaxis': [math.cos(angle), math.sin(angle)],
            'width': values.get('width', 1) if values.get('width') is not None else 1}


def raw_for(kind, values):
    if kind == 'door':
        return door_raw(values)
    loops = shapes.loops_for(kind, values)
    return {'outers': [[list(p) for p in loop] for loop in loops['outers']],
            'holes': [[list(p) for p in loop] for loop in loops['holes']]}


def build_geometry(ship_dir, slug=SLUG):
    """The geometry.json of the unedited scene: every owned id except decks, raw built from the YAML values."""
    text = read_text(os.path.join(ship_dir, 'deckplan.yaml'))
    geometry = {
        'format': 1, 'slug': slug, 'grid_center': [0, 0], 'master_format': 1,
        'recorded_fingerprint': ship_fingerprint.fingerprint_ship_dir(ship_dir),
        'errors': [], 'warnings': [], 'items': [], 'unions': {},
    }
    for jid, item in sp.owned_items(text).items():
        if item['kind'] == 'deck':
            continue
        geometry['items'].append({'id': jid, 'janus_type': janus_type_for(jid),
                                  'object': jid.replace(':', '_'), 'raw': raw_for(item['kind'], item['values'])})
    return geometry


def find_item(geometry, jid):
    return next(item for item in geometry['items'] if item['id'] == jid)


def shift_raw(raw, dx, dy):
    if 'outers' in raw:
        for key in ('outers', 'holes'):
            raw[key] = [[[x + dx, y + dy] for x, y in loop] for loop in raw[key]]
    else:
        raw['x'] += dx
        raw['y'] += dy


def shift_item(geometry, jid, dx, dy):
    shift_raw(find_item(geometry, jid)['raw'], dx, dy)


def map_points(raw, fn, key='outers'):
    raw[key] = [[list(fn(x, y)) for x, y in loop] for loop in raw[key]]


def make_ship(root, deckplan=DECKPLAN, model=MODEL, name='ship'):
    ship = os.path.join(root, name)
    os.makedirs(ship)
    shutil.copyfile(deckplan, os.path.join(ship, 'deckplan.yaml'))
    if model:
        shutil.copyfile(model, os.path.join(ship, 'model.yaml'))
    return ship


def write_geometry(root, geometry, name='geometry.json'):
    path = os.path.join(root, name)
    with open(path, 'w', encoding='utf-8') as handle:
        json.dump(geometry, handle)
    return path


def char_opcodes(old, new):
    matcher = difflib.SequenceMatcher(None, old, new, autojunk=False)
    return [op for op in matcher.get_opcodes() if op[0] != 'equal']


class WorkTestCase(unittest.TestCase):
    """A temp root holding a ship directory, a work directory and the geometry for the unedited scene."""

    deckplan = DECKPLAN
    model = MODEL

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = self._tmp.name
        self.ship = make_ship(self.root, self.deckplan, self.model)
        self.work = os.path.join(self.root, 'work')
        os.makedirs(self.work)
        self.deckplan_path = os.path.join(self.ship, 'deckplan.yaml')
        self.original = read_bytes(self.deckplan_path)

    def stage(self, geometry, **kwargs):
        return wb.stage(self.ship, geometry, self.work, **kwargs)

    def stage_dir(self, slug=SLUG):
        return os.path.join(self.work, f'{slug}.stage')


# ================================================================ task 1: the tracer
class UneditedSceneTests(WorkTestCase):
    def test_staging_an_unedited_scene_is_a_noop(self):
        before = tree_bytes(self.ship)
        result = self.stage(build_geometry(self.ship))
        self.assertTrue(result['unchanged'])
        self.assertEqual(result['changed'], [])
        self.assertEqual(result['renamed'], [])
        self.assertEqual(result['base_sha256'], result['new_sha256'])
        self.assertEqual(tree_bytes(self.ship), before)
        self.assertEqual([n for n in os.listdir(self.ship) if n.endswith('.stage')], [])

    def test_a_noop_stage_writes_stage_json_but_no_new_yaml(self):
        self.stage(build_geometry(self.ship))
        self.assertTrue(os.path.isfile(os.path.join(self.stage_dir(), 'stage.json')))
        self.assertFalse(os.path.exists(os.path.join(self.stage_dir(), 'deckplan.yaml.new')))

    def test_a_noop_stage_json_reads_back(self):
        result = self.stage(build_geometry(self.ship))
        with open(os.path.join(self.stage_dir(), 'stage.json'), encoding='utf-8') as handle:
            on_disk = json.load(handle)
        self.assertEqual(on_disk['format'], 1)
        self.assertEqual(on_disk['slug'], SLUG)
        self.assertEqual(on_disk['unchanged'], True)
        self.assertEqual(on_disk['new_fingerprint'], result['new_fingerprint'])
        self.assertEqual(on_disk['new_fingerprint'], ship_fingerprint.fingerprint_ship_dir(self.ship))

    def test_new_baselines_hold_every_item_with_its_yaml_values(self):
        result = self.stage(build_geometry(self.ship))
        owned = sp.owned_items(read_text(self.deckplan_path))
        self.assertEqual(set(result['new_baselines']), set(owned))
        self.assertEqual(result['new_baselines']['room:hall:rect:0'], owned['room:hall:rect:0']['values'])


class OneRectMoveTests(WorkTestCase):
    MOVED = 'room:hall:rect:0'

    def moved_geometry(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, self.MOVED, 1, 0)
        return geometry

    def test_a_moved_rect_stages_exactly_one_span(self):
        result = self.stage(self.moved_geometry())
        self.assertFalse(result['unchanged'])
        new_text = read_text(os.path.join(self.stage_dir(), 'deckplan.yaml.new'))
        ops = char_opcodes(self.original.decode('utf-8'), new_text)
        self.assertEqual([op[0] for op in ops], ['replace'])

    def test_changed_lists_the_item_and_the_field(self):
        result = self.stage(self.moved_geometry())
        self.assertEqual(result['changed'], [{'id': self.MOVED, 'fields': ['x']}])
        self.assertEqual(result['renamed'], [])

    def test_new_baselines_hold_the_new_values_and_the_old_ones_for_the_rest(self):
        old = sp.owned_items(self.original.decode('utf-8'))
        result = self.stage(self.moved_geometry())
        self.assertEqual(result['new_baselines'][self.MOVED]['x'], old[self.MOVED]['values']['x'] + 1)
        for jid, item in old.items():
            if jid != self.MOVED:
                self.assertEqual(result['new_baselines'][jid], item['values'], jid)

    def test_new_fingerprint_differs_and_describes_the_staged_text(self):
        geometry = self.moved_geometry()
        result = self.stage(geometry)
        self.assertNotEqual(result['new_fingerprint'], geometry['recorded_fingerprint'])
        write_text(self.deckplan_path, read_text(os.path.join(self.stage_dir(), 'deckplan.yaml.new')))
        self.assertEqual(result['new_fingerprint'], ship_fingerprint.fingerprint_ship_dir(self.ship))

    def test_stage_never_touches_the_ship_directory(self):
        before = tree_bytes(self.ship)
        self.stage(self.moved_geometry())
        self.assertEqual(tree_bytes(self.ship), before)

    def test_stage_json_hashes_match_the_files(self):
        import hashlib
        result = self.stage(self.moved_geometry())
        self.assertEqual(result['base_sha256'], hashlib.sha256(self.original).hexdigest())
        new_bytes = read_bytes(os.path.join(self.stage_dir(), 'deckplan.yaml.new'))
        self.assertEqual(result['new_sha256'], hashlib.sha256(new_bytes).hexdigest())


class CommitYamlTests(WorkTestCase):
    def test_commit_replaces_the_yaml_with_the_staged_text(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        self.stage(geometry)
        staged = read_bytes(os.path.join(self.stage_dir(), 'deckplan.yaml.new'))
        wb.commit(self.ship, self.work, slug=SLUG)
        self.assertEqual(read_bytes(self.deckplan_path), staged)
        self.assertNotEqual(staged, self.original)

    def test_a_second_stage_with_the_geometry_shifted_back_restores_the_original_bytes(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        self.stage(geometry)
        wb.commit(self.ship, self.work, slug=SLUG)
        back = build_geometry(self.ship)
        shift_item(back, 'room:hall:rect:0', -1, 0)
        result = self.stage(back)
        self.assertFalse(result['unchanged'])
        wb.commit(self.ship, self.work, slug=SLUG)
        self.assertEqual(read_bytes(self.deckplan_path), self.original)

    def test_a_noop_stage_commit_leaves_the_yaml_bytes_alone(self):
        self.stage(build_geometry(self.ship))
        wb.commit(self.ship, self.work, slug=SLUG)
        self.assertEqual(read_bytes(self.deckplan_path), self.original)


class CliTests(WorkTestCase):
    def run_main(self, argv):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = wb.main(argv)
        return code, out.getvalue(), err.getvalue()

    def stage_argv(self, geometry_path, *extra):
        return ['stage', SLUG, '--geometry', geometry_path, '--ship-dir', self.ship, '--work-dir', self.work, *extra]

    def test_stage_of_an_unedited_scene_exits_zero_and_says_unchanged(self):
        path = write_geometry(self.root, build_geometry(self.ship))
        code, out, _ = self.run_main(self.stage_argv(path))
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), 'unchanged')

    def test_stage_of_an_edited_scene_says_how_many_items_changed(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        code, out, _ = self.run_main(self.stage_argv(write_geometry(self.root, geometry)))
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), 'changed 1 items')

    def test_dry_run_writes_no_stage_files(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        code, out, _ = self.run_main(self.stage_argv(write_geometry(self.root, geometry), '--dry-run'))
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), 'changed 1 items')
        self.assertEqual(os.listdir(self.work), [])

    def test_commit_exits_zero_and_replaces_the_yaml(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        self.run_main(self.stage_argv(write_geometry(self.root, geometry)))
        code, _, err = self.run_main(['commit', SLUG, '--ship-dir', self.ship, '--work-dir', self.work])
        self.assertEqual(code, 0, err)
        self.assertNotEqual(read_bytes(self.deckplan_path), self.original)
        self.assertIn('x: 6', read_text(self.deckplan_path))

    def test_a_bad_slug_is_a_usage_error(self):
        path = write_geometry(self.root, build_geometry(self.ship))
        code, _, err = self.run_main(['stage', '../evil', '--geometry', path, '--ship-dir', self.ship,
                                      '--work-dir', self.work])
        self.assertEqual(code, 2)
        self.assertIn('slug', err)

    def test_a_missing_geometry_file_is_an_io_error(self):
        code, _, err = self.run_main(self.stage_argv(os.path.join(self.root, 'nope.json')))
        self.assertEqual(code, 2)
        self.assertTrue(err.strip())

    def test_unreadable_geometry_json_is_an_io_error(self):
        path = os.path.join(self.root, 'bad.json')
        write_text(path, '{not json')
        code, _, _ = self.run_main(self.stage_argv(path))
        self.assertEqual(code, 2)


if __name__ == '__main__':
    unittest.main()
