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
import unittest.mock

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
    plan_text = None                      # replaces the deckplan file when set (a text variant of a fixture)

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = self._tmp.name
        self.ship = make_ship(self.root, self.deckplan, self.model)
        if self.plan_text is not None:
            write_text(os.path.join(self.ship, 'deckplan.yaml'), self.plan_text)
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


# ================================================================ task 2: reshapes and refusals
def comments_lost(old, new):
    from collections import Counter
    return Counter(sp.comments(old)) - Counter(sp.comments(new))


def room_block(text, room_id):
    """The text lines of one room mapping in the reshape fixture layout."""
    lines = text.splitlines()
    start = next(i for i, line in enumerate(lines) if line == f'  - id: {room_id}')
    end = start + 1
    while end < len(lines) and not lines[end].startswith(('  - id: ', '  doors:')):
        end += 1
    return lines[start:end]


class ReshapeWriteBackTests(WorkTestCase):
    """A reshape is written back, never refused (D-01): the kind with new numbers, or a polygon room."""

    deckplan = RESHAPE
    model = None

    def staged(self, geometry):
        result = self.stage(geometry)
        self.assertFalse(result['unchanged'])
        new_text = read_text(os.path.join(self.stage_dir(), 'deckplan.yaml.new'))
        old_text = self.original.decode('utf-8')
        yaml.safe_load(new_text)                                     # the staged text re-parses
        self.assertEqual(comments_lost(old_text, new_text), {})      # every old comment is still there
        return result, new_text

    def assert_converted(self, result, new_text, room_id, old_ids):
        self.assertEqual(result['renamed'], [{'old_ids': old_ids, 'new_id': f'room:{room_id}:polygon'}])
        self.assertIn(f'room:{room_id}:polygon', result['new_baselines'])
        for old in old_ids:
            self.assertNotIn(old, result['new_baselines'])
        block = room_block(new_text, room_id)
        self.assertTrue(any(line.strip() == 'polygon:' for line in block), block)
        self.assertFalse(any(line.strip() in ('rects:', 'circle:') or line.strip().startswith('circle:')
                             for line in block), block)
        self.assertEqual(result['changed'][0]['fields'], ['shape'])

    def test_a_chamfered_rect_given_a_non_uniform_scale_becomes_a_polygon_room(self):
        geometry = build_geometry(self.ship)
        map_points(find_item(geometry, 'room:plate:rect:0')['raw'], lambda x, y: (30 + (x - 30) * 1.5, y))
        result, new_text = self.staged(geometry)
        self.assert_converted(result, new_text, 'plate', ['room:plate:rect:0'])
        self.assertIn('status: SEALED', new_text)

    def test_a_circle_given_an_elliptical_outline_becomes_a_polygon_room(self):
        geometry = build_geometry(self.ship)
        map_points(find_item(geometry, 'room:ring:circle')['raw'], lambda x, y: (40 + (x - 40) * 1.5, y))
        result, new_text = self.staged(geometry)
        self.assert_converted(result, new_text, 'ring', ['room:ring:circle'])
        self.assertNotIn('circle:', '\n'.join(room_block(new_text, 'ring')))

    def test_a_rect_with_one_vertex_moved_becomes_a_polygon_room(self):
        geometry = build_geometry(self.ship)
        outer = find_item(geometry, 'room:lab:rect:0')['raw']['outers'][0]
        outer[2] = [30, 28]
        result, new_text = self.staged(geometry)
        self.assert_converted(result, new_text, 'lab', ['room:lab:rect:0'])
        self.assertIn('Chemistry lab. Do not change.', new_text)

    def test_a_rect_given_a_hole_becomes_a_polygon_room_with_holes(self):
        geometry = build_geometry(self.ship)
        raw = find_item(geometry, 'room:lab:rect:0')['raw']
        raw['holes'] = [[[24, 27], [26, 27], [26, 29], [24, 29]]]
        result, new_text = self.staged(geometry)
        self.assert_converted(result, new_text, 'lab', ['room:lab:rect:0'])
        self.assertEqual(len(result['new_baselines']['room:lab:polygon']['holes']), 1)

    def test_a_multi_rect_room_with_a_reshaped_piece_converts_the_whole_room_from_the_union(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'room:hall:rect:0')['raw']['outers'][0][3] = [5, 9]
        geometry['unions']['hall'] = {'outers': [[[5, 6], [15, 6], [15, 15], [5, 15], [5, 13], [13, 13],
                                                  [13, 8], [5, 9]]], 'holes': []}
        result, new_text = self.staged(geometry)
        self.assert_converted(result, new_text, 'hall', ['room:hall:rect:0', 'room:hall:rect:1', 'room:hall:rect:2'])
        self.assertEqual(result['new_baselines']['room:hall:polygon']['polygon'][0], [5, 6])

    def test_a_chamfered_rect_scaled_uniformly_stays_a_rect_with_the_scaled_chamfer(self):
        geometry = build_geometry(self.ship)
        map_points(find_item(geometry, 'room:plate:rect:0')['raw'],
                   lambda x, y: (30 + (x - 30) * 1.5, 20 + (y - 20) * 1.5))
        result, new_text = self.staged(geometry)
        self.assertEqual(result['renamed'], [])
        self.assertEqual(result['changed'], [{'id': 'room:plate:rect:0', 'fields': ['w', 'h', 'chamfer']}])
        self.assertEqual(result['new_baselines']['room:plate:rect:0'],
                         {'x': 30, 'y': 20, 'w': 9, 'h': 6, 'chamfer': 1.5})

    def test_a_plain_rect_given_chamfered_corners_inserts_a_chamfer_key(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'room:plain:rect:0')['raw'] = raw_for('rect', {'x': 40, 'y': 20, 'w': 3, 'h': 3, 'chamfer': 1})
        result, new_text = self.staged(geometry)
        self.assertEqual(result['renamed'], [])
        self.assertEqual(result['changed'], [{'id': 'room:plain:rect:0', 'fields': ['chamfer']}])
        self.assertIn('chamfer: 1', new_text)

    def test_a_door_with_a_new_width_inserts_a_width_key_when_the_file_lacks_it(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'door:plain_door')['raw']['width'] = 1.5
        result, new_text = self.staged(geometry)
        self.assertEqual(result['changed'], [{'id': 'door:plain_door', 'fields': ['width']}])
        self.assertIn('width: 1.5', new_text)
        self.assertEqual(result['new_baselines']['door:plain_door']['width'], 1.5)

    def test_a_multi_rect_room_whose_pieces_stay_rects_writes_per_piece_edits(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:2', 0, 1)
        result, new_text = self.staged(geometry)
        self.assertEqual(result['renamed'], [])
        self.assertEqual(result['changed'], [{'id': 'room:hall:rect:2', 'fields': ['y']}])
        self.assertIn('room:hall:rect:0', result['new_baselines'])

    def test_a_reshaped_piece_without_a_union_outline_is_refused(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'room:hall:rect:0')['raw']['outers'][0][3] = [5, 9]
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        self.assertIn('room:hall: reshaped piece needs the union outline; export again', caught.exception.errors)

    def test_a_second_stage_after_a_conversion_commit_is_a_noop(self):
        geometry = build_geometry(self.ship)
        outer = find_item(geometry, 'room:lab:rect:0')['raw']['outers'][0]
        outer[2] = [30, 28]
        self.stage(geometry)
        wb.commit(self.ship, self.work, slug=SLUG)
        again = self.stage(build_geometry(self.ship))
        self.assertTrue(again['unchanged'])
        self.assertEqual(again['changed'], [])


class ShapeRefusalTests(WorkTestCase):
    """The only shape refusals: a room is one connected outline (plan 01 messages, prefixed with the janus_id)."""

    deckplan = RESHAPE
    model = None

    def refused(self, geometry):
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        return caught.exception.errors

    def test_a_polygon_room_with_two_outer_loops_is_refused_with_its_id_first(self):
        geometry = build_geometry(self.ship)
        raw = find_item(geometry, 'room:cabin:polygon')['raw']
        raw['outers'].append([[10, 5], [12, 5], [12, 7], [10, 7]])
        errors = self.refused(geometry)
        self.assertEqual(len(errors), 1)
        self.assertTrue(errors[0].startswith('room:cabin:polygon: '), errors[0])
        self.assertIn('separate outer outlines', errors[0])

    def test_an_object_with_no_floor_face_is_refused(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'room:cabin:polygon')['raw']['outers'] = []
        errors = self.refused(geometry)
        self.assertTrue(errors[0].startswith('room:cabin:polygon: '), errors[0])
        self.assertIn('no floor face', errors[0])

    def test_a_hull_outline_carrying_a_hole_loop_is_refused(self):
        self.stage_plan_with_hull()
        geometry = build_geometry(self.ship)
        find_item(geometry, 'hull:shared:0')['raw']['holes'] = [[[2, 2], [4, 2], [4, 4], [2, 4]]]
        errors = self.refused(geometry)
        self.assertTrue(errors[0].startswith('hull:shared:0: '), errors[0])
        self.assertIn('hole', errors[0])

    def stage_plan_with_hull(self):
        text = self.original.decode('utf-8').replace(
            'decks:\n', 'hull:\n  polygon: [[0, 0], [50, 0], [50, 40], [0, 40]]\ndecks:\n', 1)
        write_text(self.deckplan_path, text)

    def test_all_shape_errors_are_collected(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'room:cabin:polygon')['raw']['outers'] = []
        find_item(geometry, 'room:slab:polygon')['raw']['outers'] = []
        errors = self.refused(geometry)
        self.assertEqual([e.split(':')[1] for e in errors], ['cabin', 'slab'])


class FingerprintConflictTests(WorkTestCase):
    def test_a_geometry_change_in_the_yaml_since_the_master_was_written_is_refused_first(self):
        geometry = build_geometry(self.ship)
        write_text(self.deckplan_path, self.original.decode('utf-8').replace('x: 5\n', 'x: 6\n', 1))
        shift_item(geometry, 'room:store:polygon', 1, 0)        # a further error, to prove the order
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        first = caught.exception.errors[0]
        self.assertTrue(first.startswith('deckplan.yaml changed since the master was written'), first)
        self.assertIn('ship.sh import x', first)

    def test_a_description_only_edit_does_not_trigger_the_guard(self):
        geometry = build_geometry(self.ship)
        text = self.original.decode('utf-8').replace('Command deck. Do not change.', 'A rewritten description.')
        write_text(self.deckplan_path, text)
        result = self.stage(geometry)
        self.assertTrue(result['unchanged'])

    def test_a_name_only_edit_does_not_trigger_the_guard(self):
        geometry = build_geometry(self.ship)
        write_text(self.deckplan_path, self.original.decode('utf-8').replace('name: BRIDGE', 'name: COMMAND'))
        self.assertTrue(self.stage(geometry)['unchanged'])

    def test_a_null_recorded_fingerprint_is_refused(self):
        geometry = build_geometry(self.ship)
        geometry['recorded_fingerprint'] = None
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        self.assertTrue(caught.exception.errors[0].startswith('deckplan.yaml changed since the master was written'))
        self.assertIn('ship.sh import x', caught.exception.errors[0])

    def test_a_deck_spacing_change_counts_as_a_geometry_change(self):
        geometry = build_geometry(self.ship)
        write_text(os.path.join(self.ship, 'model.yaml'), 'deck_spacing: 4.5\n')
        with self.assertRaises(wb.StageRefused):
            self.stage(geometry)


class MissingAndExtraTests(WorkTestCase):
    def refused(self, geometry):
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        return caught.exception.errors

    def test_an_item_with_no_geometry_is_missing_in_the_scene(self):
        geometry = build_geometry(self.ship)
        geometry['items'] = [i for i in geometry['items'] if i['id'] != 'room:hall:rect:0']
        self.assertEqual(self.refused(geometry), [
            'room:hall:rect:0: missing in the scene; rooms and doors are removed in deckplan.yaml'])

    def test_a_door_deleted_in_blender_is_missing_in_the_scene(self):
        geometry = build_geometry(self.ship)
        geometry['items'] = [i for i in geometry['items'] if i['id'] != 'door:lab_door']
        self.assertEqual(self.refused(geometry), [
            'door:lab_door: missing in the scene; rooms and doors are removed in deckplan.yaml'])

    def test_a_door_the_import_skipped_is_not_missing_in_the_scene(self):
        # The app drops a door it cannot draw (Phase 37), so the import never built it and the master records it.
        geometry = build_geometry(self.ship)
        geometry['items'] = [i for i in geometry['items'] if i['id'] != 'door:lab_door']
        geometry['dropped_doors'] = ['door:lab_door']
        record = self.stage(geometry)
        self.assertTrue(record['unchanged'])

    def test_a_skipped_door_does_not_hide_another_missing_door_or_a_missing_room(self):
        geometry = build_geometry(self.ship)
        geometry['items'] = [i for i in geometry['items'] if i['id'] not in ('door:lab_door', 'room:hall:rect:0')]
        geometry['dropped_doors'] = ['door:lab_door']
        self.assertEqual(self.refused(geometry), [
            'room:hall:rect:0: missing in the scene; rooms and doors are removed in deckplan.yaml'])

    def test_the_skipped_list_only_excuses_doors(self):
        geometry = build_geometry(self.ship)
        geometry['items'] = [i for i in geometry['items'] if i['id'] != 'room:hall:rect:0']
        geometry['dropped_doors'] = ['room:hall:rect:0']
        self.assertEqual(self.refused(geometry), [
            'room:hall:rect:0: missing in the scene; rooms and doors are removed in deckplan.yaml'])

    def test_a_malformed_skipped_list_is_refused(self):
        for bad in ('door:lab_door', {'door:lab_door': 1}, [1, 2]):
            with self.subTest(bad=bad):
                geometry = build_geometry(self.ship)
                geometry['dropped_doors'] = bad
                self.assertTrue(self.refused(geometry))

    def test_a_geometry_item_with_an_owned_prefix_and_no_yaml_item_is_extra(self):
        geometry = build_geometry(self.ship)
        geometry['items'].append({'id': 'room:ghost:rect:0', 'janus_type': 'room', 'object': 'Ghost',
                                  'raw': raw_for('rect', {'x': 0, 'y': 0, 'w': 1, 'h': 1, 'chamfer': 0})})
        geometry['items'].append({'id': 'door:ghost_door', 'janus_type': 'door', 'object': 'GhostDoor',
                                  'raw': door_raw({'x': 1, 'y': 1, 'angle': 0})})
        self.assertEqual(self.refused(geometry), [
            'door:ghost_door: not in deckplan.yaml; rooms and doors are added in deckplan.yaml',
            'room:ghost:rect:0: not in deckplan.yaml; rooms and doors are added in deckplan.yaml',
        ])

    def test_a_duplicate_id_names_both_objects(self):
        geometry = build_geometry(self.ship)
        twin = copy.deepcopy(find_item(geometry, 'room:hall:rect:0'))
        twin['object'] = 'HallCopy'
        find_item(geometry, 'room:hall:rect:0')['object'] = 'HallOriginal'
        geometry['items'].append(twin)
        errors = self.refused(geometry)
        self.assertEqual(len(errors), 1)
        self.assertIn('HallOriginal', errors[0])
        self.assertIn('HallCopy', errors[0])

    def test_an_item_with_a_wrong_type_for_its_id_is_refused(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'door:lab_door')['janus_type'] = 'room'
        errors = self.refused(geometry)
        self.assertEqual(len(errors), 1)
        self.assertIn('door_lab_door', errors[0])

    def test_an_unrecognised_id_is_refused(self):
        geometry = build_geometry(self.ship)
        geometry['items'].append({'id': 'room:x:wat', 'janus_type': 'room', 'object': 'Odd', 'raw': {}})
        errors = self.refused(geometry)
        self.assertTrue(any('room:x:wat' in e and 'not a recognised' in e for e in errors), errors)

    def test_deck_and_prop_items_are_neither_missing_nor_extra(self):
        geometry = build_geometry(self.ship)
        geometry['items'].append({'id': 'deck:deck_a', 'janus_type': 'deck', 'object': 'Deck A', 'raw': {}})
        geometry['items'].append({'id': 'prop:crate', 'janus_type': 'prop', 'object': 'Crate', 'raw': {}})
        self.assertTrue(self.stage(geometry)['unchanged'])


DOOR_PLAN = """name: Door Ship
facility_type: ship
total_decks: 1
decks:
- id: d
  name: D
  level: 1
  rooms:
  - id: a
    name: A
    rects:
    - {x: 0, y: 0, w: 10, h: 6}
  - id: b
    name: B
    rects:
    - {x: 10, y: 0, w: 10, h: 6}
  doors:
  - {id: ab, rooms: [a, b], type: standard, status: CLOSED, position: {x: 10, y: 3, angle: 90}}
"""


class DoorWallTests(WorkTestCase):
    model = None
    plan_text = DOOR_PLAN

    def refused(self, geometry):
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        return caught.exception.errors

    def test_a_door_moved_off_its_wall_names_the_door_and_its_two_rooms(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'door:ab', 5, 0)
        errors = self.refused(geometry)
        self.assertEqual(len(errors), 1)
        self.assertIn('door ab', errors[0])
        self.assertIn('rooms a and b', errors[0])

    def test_a_rect_move_that_takes_a_shared_wall_away_from_a_door_is_refused_the_same_way(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:b:rect:0', 2, 0)
        errors = self.refused(geometry)
        self.assertEqual(len(errors), 1)
        self.assertIn('door ab', errors[0])
        self.assertIn('rooms a and b', errors[0])

    def test_a_move_that_keeps_the_door_on_a_shared_wall_is_written(self):
        geometry = build_geometry(self.ship)
        find_item(geometry, 'room:b:rect:0')['raw'] = raw_for('rect', {'x': 10, 'y': 0, 'w': 10, 'h': 8, 'chamfer': 0})
        result = self.stage(geometry)
        self.assertEqual(result['changed'], [{'id': 'room:b:rect:0', 'fields': ['h']}])

    def test_a_door_that_was_off_its_wall_before_the_edit_is_not_newly_reported(self):
        text = DOOR_PLAN.replace('x: 10, y: 3', 'x: 15, y: 3')
        write_text(self.deckplan_path, text)
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'door:ab', 1, 0)
        result = self.stage(geometry)
        self.assertEqual(result['changed'], [{'id': 'door:ab', 'fields': ['x']}])


class RotationAndStructureTests(WorkTestCase):
    def refused(self, geometry):
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        return caught.exception.errors

    def test_a_deck_rotation_mix_is_refused_with_each_deck_named(self):
        text = self.original.decode('utf-8').replace('rotation: 0\n', 'rotation: 90\n', 1)
        write_text(self.deckplan_path, text)
        errors = self.refused(build_geometry(self.ship))
        self.assertEqual(errors[0], 'Mixed deck rotation: every deck must share one rotation.')
        self.assertIn('deck_a: rotation 90', errors)
        self.assertIn('deck_b: rotation 0', errors)

    def test_a_door_structure_error_is_refused(self):
        text = self.original.decode('utf-8').replace('status: LOCKED', 'status: AJAR')
        write_text(self.deckplan_path, text)
        errors = self.refused(build_geometry(self.ship))
        self.assertEqual(len(errors), 1)
        self.assertIn('lab_door', errors[0])
        self.assertIn('AJAR', errors[0])

    def test_every_blender_side_error_line_is_preserved(self):
        geometry = build_geometry(self.ship)
        geometry['errors'] = ['deck deck_a: the empty was moved in XY', 'Cube.001: has no janus_type']
        errors = self.refused(geometry)
        self.assertEqual(errors[:2], geometry['errors'])

    def test_a_malformed_geometry_file_is_refused(self):
        for bad in ({'format': 2, 'slug': SLUG, 'items': []}, {'format': 1, 'slug': '../x', 'items': []},
                    {'format': 1, 'slug': SLUG, 'items': 'no'}, [], {'format': 1, 'slug': 'other', 'items': []}):
            with self.assertRaises(wb.StageRefused, msg=repr(bad)):
                self.stage(bad, expected_slug=SLUG)


class CollectAndWriteNothingTests(WorkTestCase):
    def refused(self, geometry):
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(geometry)
        return caught.exception.errors

    def multi_error_geometry(self):
        geometry = build_geometry(self.ship)
        geometry['items'] = [i for i in geometry['items'] if i['id'] not in ('room:lab:polygon', 'door:lab_door')]
        geometry['items'].append({'id': 'door:ghost', 'janus_type': 'door', 'object': 'G', 'raw': door_raw({'x': 1, 'y': 1})})
        geometry['errors'] = ['blender said no']
        return geometry

    def test_every_error_is_collected_into_one_refusal(self):
        errors = self.refused(self.multi_error_geometry())
        self.assertEqual(len(errors), 4)
        self.assertEqual(errors[0], 'blender said no')

    def test_the_errors_come_in_a_stable_order_whatever_the_item_order(self):
        geometry = self.multi_error_geometry()
        first = self.refused(geometry)
        geometry['items'].reverse()
        self.assertEqual(self.refused(geometry), first)

    def test_missing_ids_are_sorted(self):
        errors = self.refused(self.multi_error_geometry())
        missing = [e.split(':')[0] + ':' + e.split(':')[1] for e in errors if 'missing in the scene' in e]
        self.assertEqual(missing, ['door:lab_door', 'room:lab'])

    def test_after_a_refusal_the_work_dir_is_empty_and_the_yaml_bytes_are_unchanged(self):
        before = tree_bytes(self.ship)
        self.refused(self.multi_error_geometry())
        self.assertEqual(os.listdir(self.work), [])
        self.assertEqual(tree_bytes(self.ship), before)

    def test_a_dry_run_of_an_edit_writes_nothing_either(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        result = self.stage(geometry, dry_run=True)
        self.assertFalse(result['unchanged'])
        self.assertEqual(os.listdir(self.work), [])

    def test_warnings_pass_into_stage_json(self):
        geometry = build_geometry(self.ship)
        geometry['warnings'] = ['Cube.003: no janus_type, left out of the export']
        self.stage(geometry)
        with open(os.path.join(self.stage_dir(), 'stage.json'), encoding='utf-8') as handle:
            self.assertEqual(json.load(handle)['warnings'], ['Cube.003: no janus_type, left out of the export'])


class RefusalCliTests(WorkTestCase):
    def run_main(self, argv):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = wb.main(argv)
        return code, out.getvalue(), err.getvalue()

    def argv(self, geometry):
        path = write_geometry(self.root, geometry)
        return ['stage', SLUG, '--geometry', path, '--ship-dir', self.ship, '--work-dir', self.work]

    def test_a_refusal_exits_one_with_each_error_on_its_own_stderr_line(self):
        geometry = build_geometry(self.ship)
        geometry['errors'] = ['first problem', 'second problem']
        code, out, err = self.run_main(self.argv(geometry))
        self.assertEqual(code, 1)
        self.assertEqual(out, '')
        lines = err.splitlines()
        self.assertIn('error: first problem', lines)
        self.assertIn('error: second problem', lines)
        self.assertEqual(os.listdir(self.work), [])

    def test_warnings_print_on_stderr_without_changing_the_exit_code(self):
        geometry = build_geometry(self.ship)
        geometry['warnings'] = ['Cube.003 left out']
        code, out, err = self.run_main(self.argv(geometry))
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), 'unchanged')
        self.assertIn('warning: Cube.003 left out', err.splitlines())

    def test_a_geometry_for_another_ship_is_refused(self):
        code, _, err = self.run_main(self.argv(build_geometry(self.ship, slug='other')))
        self.assertEqual(code, 1)
        self.assertIn('other', err)


# ================================================================ task 3: commit ordering
OLD_MASTER = b'old master bytes'
OLD_GLB = b'old glb bytes'
NEW_MASTER = b'new master bytes'
NEW_GLB = b'new glb bytes'


def leftovers(*directories):
    """Every *.tmp43 temp file below the directories."""
    found = []
    for directory in directories:
        for base, _dirs, names in os.walk(directory):
            found.extend(os.path.join(base, n) for n in names if n.endswith('.tmp43'))
    return found


class RecordingReplace:
    """Wraps os.replace: records the destination of each call and can fail for chosen destination names."""

    def __init__(self, fail_for=()):
        self.fail_for = set(fail_for)
        self.destinations = []
        self._real = os.replace

    def __call__(self, src, dst, *args, **kwargs):
        name = os.path.basename(os.fspath(dst))
        if name in self.fail_for:
            raise OSError(f'simulated failure replacing {name}')
        self.destinations.append(name)
        return self._real(src, dst, *args, **kwargs)


class CommitTestCase(WorkTestCase):
    def setUp(self):
        super().setUp()
        self.master = os.path.join(self.ship, 'ship.blend')
        self.glb = os.path.join(self.ship, 'model.glb')
        write_bytes(self.master, OLD_MASTER)
        write_bytes(self.glb, OLD_GLB)
        self.blend_new = os.path.join(self.root, 'new.blend')
        self.glb_new = os.path.join(self.root, 'new.glb')
        write_bytes(self.blend_new, NEW_MASTER)
        write_bytes(self.glb_new, NEW_GLB)

    def stage_move(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        self.stage(geometry)

    def commit(self, **kwargs):
        kwargs.setdefault('slug', SLUG)
        return wb.commit(self.ship, self.work, **kwargs)

    def ship_state(self):
        return tree_bytes(self.ship)


def write_bytes(path, data):
    with open(path, 'wb') as handle:
        handle.write(data)


class CommitOrderTests(CommitTestCase):
    def test_the_files_are_replaced_in_the_order_yaml_master_glb(self):
        self.stage_move()
        recorder = RecordingReplace()
        with unittest.mock.patch('os.replace', recorder):
            self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(recorder.destinations, ['deckplan.yaml', 'ship.blend1', 'ship.blend', 'model.glb'])

    def test_every_file_ends_up_with_the_new_bytes_and_the_old_master_is_kept_as_a_backup(self):
        self.stage_move()
        staged = read_bytes(os.path.join(self.stage_dir(), 'deckplan.yaml.new'))
        self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(read_bytes(self.deckplan_path), staged)
        self.assertEqual(read_bytes(self.master), NEW_MASTER)
        self.assertEqual(read_bytes(self.glb), NEW_GLB)
        self.assertEqual(read_bytes(os.path.join(self.ship, 'ship.blend1')), OLD_MASTER)

    def test_the_first_export_has_no_master_to_back_up(self):
        os.remove(self.master)
        self.stage_move()
        recorder = RecordingReplace()
        with unittest.mock.patch('os.replace', recorder):
            self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(recorder.destinations, ['deckplan.yaml', 'ship.blend', 'model.glb'])
        self.assertFalse(os.path.exists(os.path.join(self.ship, 'ship.blend1')))

    def test_an_unchanged_yaml_still_replaces_the_master_and_the_glb(self):
        self.stage(build_geometry(self.ship))
        recorder = RecordingReplace()
        with unittest.mock.patch('os.replace', recorder):
            self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(recorder.destinations, ['ship.blend1', 'ship.blend', 'model.glb'])
        self.assertEqual(read_bytes(self.deckplan_path), self.original)
        self.assertEqual(read_bytes(self.glb), NEW_GLB)

    def test_a_yaml_only_commit_leaves_the_master_and_glb_alone(self):
        self.stage_move()
        self.commit()
        self.assertNotEqual(read_bytes(self.deckplan_path), self.original)
        self.assertEqual(read_bytes(self.master), OLD_MASTER)
        self.assertEqual(read_bytes(self.glb), OLD_GLB)

    def test_every_replace_stays_inside_the_ship_directory_with_fixed_names(self):
        self.stage_move()
        seen = []
        real = os.replace

        def spy(src, dst, *args, **kwargs):
            seen.append((os.path.dirname(os.path.abspath(src)), os.path.abspath(dst)))
            return real(src, dst, *args, **kwargs)

        with unittest.mock.patch('os.replace', spy):
            self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        for src_dir, dst in seen:
            self.assertEqual(src_dir, os.path.abspath(self.ship))
            self.assertEqual(os.path.dirname(dst), os.path.abspath(self.ship))
            self.assertIn(os.path.basename(dst), ('deckplan.yaml', 'ship.blend', 'ship.blend1', 'model.glb'))

    def test_the_new_master_keeps_the_permissions_of_the_old_one(self):
        os.chmod(self.master, 0o640)
        self.stage_move()
        self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(os.stat(self.master).st_mode & 0o777, 0o640)

    def test_the_source_files_are_left_in_place(self):
        self.stage_move()
        self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(read_bytes(self.blend_new), NEW_MASTER)
        self.assertEqual(read_bytes(self.glb_new), NEW_GLB)


class CommitFailureTests(CommitTestCase):
    def test_a_master_failure_after_the_yaml_leaves_the_glb_alone_and_says_what_was_replaced(self):
        self.stage_move()
        recorder = RecordingReplace(fail_for=['ship.blend'])
        with unittest.mock.patch('os.replace', recorder):
            with self.assertRaises(wb.StageRefused) as caught:
                self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        text = '\n'.join(caught.exception.errors)
        self.assertEqual(read_bytes(self.glb), OLD_GLB)
        self.assertEqual(read_bytes(self.master), OLD_MASTER)
        self.assertNotEqual(read_bytes(self.deckplan_path), self.original)
        self.assertIn('replaced: deckplan.yaml', text)
        self.assertIn('not replaced: ship.blend, model.glb', text)
        self.assertNotIn('model.glb', recorder.destinations)

    def test_the_stale_master_state_is_refused_by_the_next_stage(self):
        old_geometry = build_geometry(self.ship)
        shift_item(old_geometry, 'room:hall:rect:0', 1, 0)
        self.stage(old_geometry)
        with unittest.mock.patch('os.replace', RecordingReplace(fail_for=['ship.blend'])):
            with self.assertRaises(wb.StageRefused):
                self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        # The master still records the old fingerprint, so another export from it must be refused.
        with self.assertRaises(wb.StageRefused) as caught:
            self.stage(old_geometry)
        self.assertTrue(caught.exception.errors[0].startswith('deckplan.yaml changed since the master was written'))

    def test_a_glb_failure_leaves_the_new_master_and_the_old_glb(self):
        self.stage_move()
        with unittest.mock.patch('os.replace', RecordingReplace(fail_for=['model.glb'])):
            with self.assertRaises(wb.StageRefused) as caught:
                self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        text = '\n'.join(caught.exception.errors)
        self.assertEqual(read_bytes(self.master), NEW_MASTER)
        self.assertEqual(read_bytes(self.glb), OLD_GLB)
        self.assertIn('replaced: deckplan.yaml, ship.blend', text)
        self.assertIn('not replaced: model.glb', text)

    def test_a_yaml_failure_replaces_nothing(self):
        self.stage_move()
        with unittest.mock.patch('os.replace', RecordingReplace(fail_for=['deckplan.yaml'])):
            with self.assertRaises(wb.StageRefused) as caught:
                self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertIn('nothing was replaced', '\n'.join(caught.exception.errors))
        self.assertEqual(read_bytes(self.deckplan_path), self.original)
        self.assertEqual(read_bytes(self.master), OLD_MASTER)
        self.assertEqual(read_bytes(self.glb), OLD_GLB)

    def test_no_tmp43_file_remains_after_a_success_or_a_failure(self):
        self.stage_move()
        with unittest.mock.patch('os.replace', RecordingReplace(fail_for=['ship.blend'])):
            with self.assertRaises(wb.StageRefused):
                self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(leftovers(self.ship, self.work), [])
        self.stage(build_geometry(self.ship))
        self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(leftovers(self.ship, self.work), [])


class CommitPreconditionTests(CommitTestCase):
    def refused(self, **kwargs):
        recorder = RecordingReplace()
        with unittest.mock.patch('os.replace', recorder):
            with self.assertRaises(wb.StageRefused) as caught:
                self.commit(**kwargs)
        self.assertEqual(recorder.destinations, [])
        return caught.exception.errors

    def test_a_changed_yaml_between_stage_and_commit_replaces_nothing(self):
        self.stage_move()
        write_text(self.deckplan_path, self.original.decode('utf-8') + '# someone edited this\n')
        edited = read_bytes(self.deckplan_path)
        errors = self.refused(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertIn('deckplan.yaml changed after staging; run export again', errors)
        self.assertEqual(read_bytes(self.deckplan_path), edited)
        self.assertEqual(read_bytes(self.master), OLD_MASTER)
        self.assertEqual(read_bytes(self.glb), OLD_GLB)

    def test_a_missing_glb_source_is_refused_before_anything_is_replaced(self):
        self.stage_move()
        before = self.ship_state()
        errors = self.refused(blend_new=self.blend_new, glb_new=os.path.join(self.root, 'missing.glb'))
        self.assertTrue(any('missing.glb' in e for e in errors), errors)
        self.assertEqual(self.ship_state(), before)

    def test_a_source_that_is_not_a_regular_file_is_refused(self):
        self.stage_move()
        directory = os.path.join(self.root, 'a_directory')
        os.makedirs(directory)
        self.refused(blend_new=directory)
        self.refused(glb_new=directory)

    def test_a_second_commit_with_no_stage_directory_raises_and_changes_nothing(self):
        self.stage_move()
        self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertFalse(os.path.exists(self.stage_dir()))
        before = self.ship_state()
        errors = self.refused(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertTrue(any('no staged export' in e for e in errors), errors)
        self.assertEqual(self.ship_state(), before)

    def test_the_stage_directory_is_removed_after_a_successful_commit(self):
        self.stage_move()
        self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertEqual(os.listdir(self.work), [])

    def test_the_stage_directory_is_kept_when_the_commit_fails(self):
        self.stage_move()
        with unittest.mock.patch('os.replace', RecordingReplace(fail_for=['ship.blend'])):
            with self.assertRaises(wb.StageRefused):
                self.commit(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertTrue(os.path.isdir(self.stage_dir()))

    def test_a_staged_yaml_that_no_longer_matches_stage_json_is_refused(self):
        self.stage_move()
        path = os.path.join(self.stage_dir(), 'deckplan.yaml.new')
        write_text(path, read_text(path) + '# tampered\n')
        errors = self.refused(blend_new=self.blend_new, glb_new=self.glb_new)
        self.assertTrue(any('does not match stage.json' in e for e in errors), errors)
        self.assertEqual(read_bytes(self.deckplan_path), self.original)

    def test_a_stage_json_that_is_not_a_stage_record_is_refused(self):
        self.stage_move()
        write_text(os.path.join(self.stage_dir(), 'stage.json'), '{"format": 1}')
        self.refused()

    def test_a_bad_slug_is_refused_before_any_path_is_built(self):
        with self.assertRaises(wb.StageRefused):
            wb.commit(self.ship, self.work, slug='../escape')


class CommitCliTests(CommitTestCase):
    def run_main(self, argv):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = wb.main(argv)
        return code, out.getvalue(), err.getvalue()

    def stage_cli(self):
        geometry = build_geometry(self.ship)
        shift_item(geometry, 'room:hall:rect:0', 1, 0)
        path = write_geometry(self.root, geometry)
        code, _, _ = self.run_main(['stage', SLUG, '--geometry', path, '--ship-dir', self.ship, '--work-dir', self.work])
        self.assertEqual(code, 0)

    def commit_argv(self, *extra):
        return ['commit', SLUG, '--ship-dir', self.ship, '--work-dir', self.work, *extra]

    def test_the_commit_command_replaces_all_three_files(self):
        self.stage_cli()
        code, _, err = self.run_main(self.commit_argv('--blend-new', self.blend_new, '--glb-new', self.glb_new))
        self.assertEqual(code, 0, err)
        self.assertEqual(read_bytes(self.master), NEW_MASTER)
        self.assertEqual(read_bytes(self.glb), NEW_GLB)
        self.assertIn('x: 6', read_text(self.deckplan_path))

    def test_a_missing_source_exits_one_with_the_error_on_stderr(self):
        self.stage_cli()
        code, _, err = self.run_main(self.commit_argv('--glb-new', os.path.join(self.root, 'missing.glb')))
        self.assertEqual(code, 1)
        self.assertIn('missing.glb', err)
        self.assertEqual(read_bytes(self.deckplan_path), self.original)

    def test_a_commit_with_no_stage_exits_one(self):
        code, _, err = self.run_main(self.commit_argv())
        self.assertEqual(code, 1)
        self.assertIn('no staged export', err)

    def test_a_failure_after_the_yaml_exits_one_and_lists_the_states(self):
        self.stage_cli()
        with unittest.mock.patch('os.replace', RecordingReplace(fail_for=['model.glb'])):
            code, _, err = self.run_main(self.commit_argv('--blend-new', self.blend_new, '--glb-new', self.glb_new))
        self.assertEqual(code, 1)
        self.assertIn('replaced: deckplan.yaml, ship.blend', err)
        self.assertIn('not replaced: model.glb', err)


if __name__ == '__main__':
    unittest.main()
