"""
test_real_ships.py - the authoring pipeline on the four committed ships (plan 43-10).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_real_ships.py" -v
(NOT `python manage.py test`). `RealDeckplanSpliceTests` is pure (stdlib plus PyYAML): it runs in CI and
everywhere, never skipped. `RealShipPipelineTests` needs Blender and Node and skips cleanly with
"Blender not installed", "node not installed" or "node_modules not installed" (JANUS_REQUIRE_NODE=1 runs the Node
part instead of skipping; CI sets it); each case copies a ship's `deckplan.yaml` (and `model.yaml`
when it has one) into a temporary ship directory and runs the real `ship.sh import`, `check` and `export` on
the copy, so no test writes under `data/` and the committed `model.glb` files stay as they are.

The fixtures prove each rule; this file proves the same rules on cronus, somnus, demeter and patrol_gunboat as
authored, so a YAML style the fixtures missed shows up here (BLND-01, BLND-02, BLND-05, GEN-03).
"""

import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from types import SimpleNamespace

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_HERE, _BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import deckplan_splice  # noqa: E402
from node_gate import requires_node  # noqa: E402
import shapes  # noqa: E402
import ship_validate  # noqa: E402
from core import ship_fingerprint  # noqa: E402

SHIPS = ('cronus', 'somnus', 'demeter', 'patrol_gunboat')
SHIPS_DIR = os.path.join(_REPO_ROOT, 'data', 'ships')
SHIP_SH = os.path.join(_BLENDER_DIR, 'ship.sh')
SHIFT = 0.25
STEP_TIMEOUT = 900


def committed(slug, name='deckplan.yaml'):
    return os.path.join(SHIPS_DIR, slug, name)


def read_text(path):
    with open(path, encoding='utf-8') as fh:
        return fh.read()


def read_bytes(path):
    with open(path, 'rb') as fh:
        return fh.read()


def tree_hashes(root):
    """{relative path: sha256} of every file under root."""
    found = {}
    for here, _, names in os.walk(root):
        for name in names:
            path = os.path.join(here, name)
            found[os.path.relpath(path, root)] = hashlib.sha256(read_bytes(path)).hexdigest()
    return found


# ---------------------------------------------------------------- the pure splice tests
def shifted(kind, values, delta):
    """`values` of an owned item with every coordinate that identifies its place moved by `delta`."""
    out = {k: ([list(p) for p in v] if k == 'polygon' else
               [[list(p) for p in loop] for loop in v] if k == 'holes' else v) for k, v in values.items()}
    if kind == 'rect':
        out['x'], out['y'] = values['x'] + delta, values['y'] + delta
    elif kind == 'circle':
        out['cx'], out['cy'] = values['cx'] + delta, values['cy'] + delta
    elif kind == 'door':
        out['x'] = values['x'] + delta
    else:
        out['polygon'] = [[x + delta, y + delta] for x, y in values['polygon']]
        if values.get('holes'):
            out['holes'] = [[[x + delta, y + delta] for x, y in loop] for loop in values['holes']]
    return out


def number_mask(line):
    return re.sub(r'-?\d+(?:\.\d+)?', 'N', line)


def bounding_polygon(rects):
    x0 = min(r['x'] for r in rects)
    y0 = min(r['y'] for r in rects)
    x1 = max(r['x'] + r['w'] for r in rects)
    y1 = max(r['y'] + r['h'] for r in rects)
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def room_conversions(text):
    """{room key: polygon Shape} for every rects or circle room: its own outline, or for a multi-rect room the
    bounding box of its pieces (the splicer only needs a valid polygon to rewrite the shape group)."""
    items = deckplan_splice.owned_items(text)
    out = {}
    for key, room in deckplan_splice.owned_rooms(text).items():
        if room['kind'] == 'polygon':
            continue
        if room['kind'] == 'circle':
            loop = shapes.circle_loop(items[f'{key}:circle']['values'])
        else:
            pieces = [item['values'] for jid, item in items.items()
                      if item['kind'] == 'rect' and jid.startswith(f'{key}:rect:')]
            loop = shapes.rect_loop(pieces[0]) if len(pieces) == 1 else bounding_polygon(pieces)
        out[key] = shapes.Shape('polygon', {'polygon': [[x, y] for x, y in loop], 'holes': []})
    return out


GEOMETRY_KEYS = ('rects', 'circle', 'polygon', 'holes')


def without_owned_geometry(data):
    """The parsed deckplan with every owned geometry key removed (what the splicer must never touch is left)."""
    data = yaml.safe_load(yaml.safe_dump(data))
    data.pop('hull', None)
    for deck in data.get('decks') or []:
        deck.pop('hull', None)
        for room in deck.get('rooms') or []:
            for key in GEOMETRY_KEYS:
                room.pop(key, None)
        for door in deck.get('doors') or []:
            door.pop('position', None)
            door.pop('width', None)
    return data


class RealDeckplanSpliceTests(unittest.TestCase):
    """The splicer against the four real files: no Blender, no Node (BLND-02, D-03, D-04, D-06)."""

    @classmethod
    def setUpClass(cls):
        cls.texts = {slug: read_text(committed(slug)) for slug in SHIPS}

    def test_every_owned_id_is_unique_and_every_room_and_door_has_one(self):
        for slug, text in self.texts.items():
            with self.subTest(ship=slug):
                items = deckplan_splice.owned_items(text)
                ids = list(items)
                self.assertEqual(len(ids), len(set(ids)))
                data = yaml.safe_load(text)
                for deck in data['decks']:
                    self.assertIn(f'deck:{deck["id"]}', items)
                    for room in deck['rooms']:
                        self.assertTrue([j for j in ids if j.startswith(f'room:{room["id"]}:')],
                                        f'room {room["id"]} has no owned id')
                    for door in deck.get('doors') or []:
                        self.assertIn(f'door:{door["id"]}', items)

    def test_a_no_edit_splice_is_identical(self):
        for slug, text in self.texts.items():
            with self.subTest(ship=slug):
                self.assertIs(deckplan_splice.apply_edits(text, {}), text)
                same = {jid: shapes.Shape(item['kind'], item['values'])
                        for jid, item in deckplan_splice.owned_items(text).items() if item['kind'] != 'deck'}
                self.assertEqual(deckplan_splice.apply_edits(text, same), text)

    def test_shifting_every_owned_value_rereads_exactly_and_changes_only_owned_spans(self):
        for slug, text in self.texts.items():
            with self.subTest(ship=slug):
                old = deckplan_splice.owned_items(text)
                edits = {jid: shapes.Shape(item['kind'], shifted(item['kind'], item['values'], SHIFT))
                         for jid, item in old.items() if item['kind'] != 'deck'}
                new_text = deckplan_splice.apply_edits(text, edits)
                self.assertNotEqual(new_text, text)
                new = deckplan_splice.owned_items(new_text)
                self.assertEqual(list(new), list(old))
                for jid, edit in edits.items():
                    self.assertTrue(shapes.same_values(edit.kind, new[jid]['values'], edit.values), jid)
                self.assertEqual(without_owned_geometry(yaml.safe_load(new_text)),
                                 without_owned_geometry(yaml.safe_load(text)))
                old_lines, new_lines = text.splitlines(), new_text.splitlines()
                self.assertEqual(len(new_lines), len(old_lines))
                for before, after in zip(old_lines, new_lines):
                    if before != after:
                        self.assertEqual(number_mask(after), number_mask(before),
                                         'a line changed by more than its numbers')
                self.assertFalse(Counter(deckplan_splice.comments(text)) - Counter(deckplan_splice.comments(new_text)))

    def test_demeter_keeps_all_106_comment_lines_through_a_whole_ship_edit(self):
        text = self.texts['demeter']
        self.assertEqual(len(deckplan_splice.comments(text)), 106)
        edits = {jid: shapes.Shape(item['kind'], shifted(item['kind'], item['values'], SHIFT))
                 for jid, item in deckplan_splice.owned_items(text).items() if item['kind'] != 'deck'}
        new_text = deckplan_splice.apply_edits(text, edits)
        self.assertEqual(Counter(deckplan_splice.comments(new_text)), Counter(deckplan_splice.comments(text)))

    def test_converting_every_rect_and_circle_room_to_a_polygon_keeps_every_comment(self):
        converted_somewhere = 0
        for slug, text in self.texts.items():
            with self.subTest(ship=slug):
                conversions = room_conversions(text)
                new_text = deckplan_splice.apply_edits(text, {}, conversions)
                if not conversions:
                    self.assertIs(new_text, text)       # all polygon rooms already: nothing to convert
                    continue
                converted_somewhere += 1
                yaml.safe_load(new_text)                # re-parses
                rooms = deckplan_splice.owned_rooms(new_text)
                for key in conversions:
                    self.assertEqual(rooms[key]['kind'], 'polygon', key)
                self.assertEqual(without_owned_geometry(yaml.safe_load(new_text)),
                                 without_owned_geometry(yaml.safe_load(text)))
                self.assertFalse(Counter(deckplan_splice.comments(text)) - Counter(deckplan_splice.comments(new_text)))
        self.assertGreaterEqual(converted_somewhere, 1, 'no real ship has a rects or circle room to convert')

    def test_every_snapshot_has_a_fingerprint_and_a_grid_centre(self):
        for slug in SHIPS:
            with self.subTest(ship=slug):
                snap = deckplan_splice.snapshot(os.path.join(SHIPS_DIR, slug), slug)
                self.assertTrue(snap['fingerprint'])
                self.assertIsNotNone(snap['grid_center'])
                self.assertEqual(snap['rotation_errors'], [])
                self.assertEqual(snap['fingerprint'],
                                 ship_fingerprint.fingerprint_ship_dir(os.path.join(SHIPS_DIR, slug)))

    def test_no_committed_deckplan_uses_a_yaml_anchor_or_alias(self):
        for slug, text in self.texts.items():
            with self.subTest(ship=slug):
                self.assertIsNone(re.search(r'(?m)^[^#\n]*[\s\[{,:-][&*][A-Za-z0-9_]+', text),
                                  'the splicer refuses anchors and aliases; write the values out')


# ---------------------------------------------------------------- the gated pipeline tests
class ShipCopy:
    """A temporary ship directory holding a copy of one committed ship's YAML, and the three commands."""

    def __init__(self, case, slug):
        self.slug = slug
        self.root = tempfile.mkdtemp(prefix=f'janus-real-{slug}-')
        case.addCleanup(shutil.rmtree, self.root, True)
        self.ship_dir = os.path.join(self.root, slug)
        os.makedirs(self.ship_dir)
        for name in ('deckplan.yaml', 'model.yaml'):
            if os.path.isfile(committed(slug, name)):
                shutil.copy(committed(slug, name), self.ship_dir)
        self.work = os.path.join(self.root, 'work')

    def path(self, name):
        return os.path.join(self.ship_dir, name)

    def files(self):
        return sorted(os.listdir(self.ship_dir))

    def sh(self, command):
        env = dict(os.environ, BLENDER=bh.BLENDER)
        p = subprocess.run(['bash', SHIP_SH, command, self.slug, '--ship-dir', self.ship_dir,
                            '--work-dir', self.work], capture_output=True, text=True, errors='replace',
                           timeout=STEP_TIMEOUT, env=env)
        return SimpleNamespace(returncode=p.returncode, output=(p.stdout or '') + (p.stderr or ''))


def glb_json(copy):
    return ship_validate.read_glb_json(copy.path('model.glb'))


def ship_node(js):
    return next(n for n in js['nodes'] if (n.get('extras') or {}).get('janus_type') == 'ship')


@bh.requires_blender
@requires_node
class RealShipPipelineTests(unittest.TestCase):
    """import, check and export on a temporary copy of each committed ship (BLND-01, BLND-02, BLND-05, GEN-03)."""

    def run_ship(self, slug):
        """Import, check and export `slug` in order, each asserted to exit 0; returns (copy, committed hashes)."""
        before = tree_hashes(os.path.join(SHIPS_DIR, slug))
        copy = ShipCopy(self, slug)
        original = read_bytes(copy.path('deckplan.yaml'))

        out = copy.sh('import')
        self.assertEqual(out.returncode, 0, f'{slug} import:\n{out.output[-3000:]}')
        self.assertTrue(os.path.isfile(copy.path('ship.blend')), 'import wrote no master')

        listing = copy.files()
        out = copy.sh('check')
        self.assertEqual(out.returncode, 0, f'{slug} check:\n{out.output[-3000:]}')
        self.assertEqual(copy.files(), listing, 'check wrote into the ship directory')

        out = copy.sh('export')
        self.assertEqual(out.returncode, 0, f'{slug} export:\n{out.output[-3000:]}')
        self.assertEqual(read_bytes(copy.path('deckplan.yaml')), original, 'the first export changed the YAML')
        self.assertTrue(os.path.isfile(copy.path('model.glb')), 'export wrote no glb')
        self.assertEqual(ship_validate.extras_violations(glb_json(copy)), [])
        self.addCleanup(lambda: self.assertEqual(tree_hashes(os.path.join(SHIPS_DIR, slug)), before,
                                                 f'a committed file of {slug} changed'))
        return copy, original

    def assert_stamped(self, copy):
        node = ship_node(glb_json(copy))
        self.assertEqual(node['extras']['janus_geometry_fingerprint'],
                         ship_fingerprint.fingerprint_ship_dir(copy.ship_dir))
        return node

    def assert_second_export_is_quiet(self, copy, original):
        fingerprint = ship_node(glb_json(copy))['extras']['janus_geometry_fingerprint']
        out = copy.sh('export')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertEqual(read_bytes(copy.path('deckplan.yaml')), original, 'the second export changed the YAML')
        self.assertEqual(ship_node(glb_json(copy))['extras']['janus_geometry_fingerprint'], fingerprint)

    def test_somnus_a_rotated_ship_round_trips_with_its_rotation_carried_once_on_the_root(self):
        copy, original = self.run_ship('somnus')
        node = self.assert_stamped(copy)
        self.assertEqual(node['extras']['rotation'], 90)
        expected = ship_validate.root_rotation_quaternion(90)
        for got, want in zip(node['rotation'], expected):
            self.assertAlmostEqual(got, want, delta=1e-4)
        # No child vertex is rotated: only the root node carries a rotation.
        for other in glb_json(copy)['nodes']:
            if other.get('name') != node.get('name'):
                self.assertEqual(list(other.get('rotation', [0, 0, 0, 1])), [0, 0, 0, 1],
                                 f'node {other.get("name")} carries a rotation of its own')
        self.assert_second_export_is_quiet(copy, original)

    def test_cronus_the_profile_hull_and_four_pods_round_trip(self):
        copy, original = self.run_ship('cronus')
        self.assert_stamped(copy)
        js = glb_json(copy)
        names = {n.get('name') for n in js['nodes']}
        pods = [e['name'] for e in yaml.safe_load(read_text(committed('cronus', 'model.yaml')))['engines']]
        self.assertEqual(len(pods), 4)
        for pod in pods:
            self.assertIn(f'Engine_{pod}', names)
        self.assertIn('Hull', names)
        types = {(n.get('extras') or {}).get('janus_type') for n in js['nodes']}
        for forbidden in ('room', 'corridor', 'door', 'deck', 'hull_plate', 'deck_floor'):
            self.assertNotIn(forbidden, types)
        check = subprocess.run([sys.executable, os.path.join(_BLENDER_DIR, 'hull_profile.py'), 'check', 'cronus'],
                               capture_output=True, text=True, errors='replace', timeout=STEP_TIMEOUT)
        self.assertEqual(check.returncode, 0, check.stdout + check.stderr)
        self.assert_second_export_is_quiet(copy, original)

    def test_demeter_with_a_door_the_app_drops_round_trips(self):
        copy, original = self.run_ship('demeter')
        self.assert_stamped(copy)
        self.assert_second_export_is_quiet(copy, original)

    def test_patrol_gunboat_round_trips(self):
        copy, original = self.run_ship('patrol_gunboat')
        self.assert_stamped(copy)
        self.assert_second_export_is_quiet(copy, original)


if __name__ == '__main__':
    unittest.main()
