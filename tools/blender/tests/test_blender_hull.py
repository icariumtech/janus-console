"""
test_blender_hull.py - the profile hull and the engines of a first import (plan 43-08).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_blender_hull.py" -v
(NOT `python manage.py test`). The Blender-run cases skip cleanly when Blender is absent ("Blender not
installed"); each builds its .blend on the fly from the committed YAML fixtures (or a temporary copy of a
committed ship's two data files) in a temporary directory, so no binary is committed and nothing under
data/ is written (D-06). Every Blender call goes through blender_harness (D-09, T-43-18).
"""

import hashlib
import os
import re
import shutil
import sys
import tempfile
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_HERE, _BLENDER_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import hull_profile  # noqa: E402
import test_blender_import as tbi  # noqa: E402  (helpers only: ShipRun, imported)

FIXTURES = os.path.join(_HERE, 'fixtures')
TWO_DECK = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
PROFILE = os.path.join(FIXTURES, 'model_profile.yaml')
PROFILE_SMALL = os.path.join(FIXTURES, 'model_profile_small.yaml')
HULL_SOURCE = os.path.join(_BLENDER_DIR, 'hull_from_profile.py')
REFUSAL_EXIT = 3  # holo_lib.REFUSAL_EXIT
STATIONS = 3      # the stations of model_profile.yaml
SECTION = 8       # corners of the chamfered section
FIXTURE_ROOMS = ('store', 'cabin', 'lab', 'bridge', 'hall', 'dome')
DEFICIT = re.compile(r'short by \d+\.\d{3}\)')

ShipRun, imported = tbi.ShipRun, tbi.imported


def _read(path):
    with open(path, encoding='utf-8') as fh:
        return fh.read()


def _sha(path):
    with open(path, 'rb') as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def _ship_dir(case, deckplan, model):
    root = tempfile.mkdtemp(prefix='janus-hull-')
    case.addCleanup(shutil.rmtree, root, True)
    shutil.copy(deckplan, os.path.join(root, 'deckplan.yaml'))
    shutil.copy(model, os.path.join(root, 'model.yaml'))
    return root


class FixturePureCheckTest(unittest.TestCase):
    """The two model fixtures pass the pure check in the right direction (no Blender)."""

    def test_the_profile_fixture_fits(self):
        status = hull_profile.check_ship_dir(_ship_dir(self, TWO_DECK, PROFILE))
        self.assertEqual(status, 'hull profile fits, 2 engines')

    def test_the_small_fixture_is_refused_naming_a_fixture_room(self):
        with self.assertRaises(hull_profile.HullTooSmall) as ctx:
            hull_profile.check_ship_dir(_ship_dir(self, TWO_DECK, PROFILE_SMALL))
        self.assertTrue(any('store' in line or 'cabin' in line for line in ctx.exception.errors))


class SourceContractTest(unittest.TestCase):
    """The hull builder is a library: bpy at module top, no scene wipe, no save (no Blender)."""

    def test_the_builder_imports_bpy_at_module_top(self):
        self.assertRegex(_read(HULL_SOURCE), r'(?m)^import bpy')

    def test_the_builder_never_saves_or_wipes_the_scene(self):
        text = _read(HULL_SOURCE)
        self.assertNotIn('save_mainfile', text)
        self.assertNotIn('read_factory_settings', text)


@bh.requires_blender
class ProfileHullTest(unittest.TestCase):
    def setUp(self):
        _, self.scene = imported(self, TWO_DECK, model=PROFILE)

    def test_the_hull_is_the_profile_loft_with_one_section_per_station(self):
        hull = self.scene.by_name['Hull']
        self.assertEqual(hull['props']['janus_type'], 'hull')
        self.assertEqual(hull['props']['edge_style'], 'none')
        self.assertEqual(hull['parent'], 'Ship_fx')
        self.assertEqual(len(hull['verts']), STATIONS * SECTION)
        self.assertNotIn('janus_id', hull['props'])
        self.assertNotIn('janus_baseline', hull['props'])

    def test_the_hull_wraps_the_floors_end_to_end(self):
        zs = [v[2] for v in self.scene.by_name['Hull']['verts']]
        self.assertLessEqual(min(zs), -0.88)
        self.assertGreaterEqual(max(zs), 6.22)

    def test_the_hull_has_an_edges_only_outline(self):
        lines = self.scene.by_name['Hull_Lines']
        self.assertEqual(lines['props']['janus_type'], 'outline')
        self.assertEqual(lines['props']['outline_of'], 'Hull')
        self.assertNotIn('janus_id', lines['props'])

    def test_the_default_lofted_hull_is_not_built(self):
        stray = [o['name'] for o in self.scene.objects
                 if o['props'].get('janus_type') == 'hull' and o['name'] != 'Hull']
        self.assertEqual(stray, [])


@bh.requires_blender
class SmallProfileRefusalTest(unittest.TestCase):
    def assert_refused_with_nothing_saved(self, extra):
        run = ShipRun(self, TWO_DECK, model=PROFILE_SMALL)
        out = run.run_import(extra=extra)
        self.assertEqual(out.returncode, REFUSAL_EXIT, out.output[-2000:])
        errors = bh.ship_errors(out.output)
        self.assertTrue(errors, out.output[-2000:])
        self.assertTrue(any(any(room in e for room in FIXTURE_ROOMS) and DEFICIT.search(e) for e in errors), errors)
        self.assertFalse(os.path.exists(run.master), 'a refused import must save nothing')
        self.assertIsNone(bh.ship_result(out.output))

    def test_a_real_import_of_a_too_small_profile_is_refused(self):
        self.assert_refused_with_nothing_saved(())

    def test_a_dry_run_of_a_too_small_profile_is_refused_too(self):
        self.assert_refused_with_nothing_saved(['--dry-run'])


if __name__ == '__main__':
    unittest.main()
