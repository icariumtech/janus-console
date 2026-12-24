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
import scene_fixture  # noqa: E402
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
FAMILY = ('hull', 'engine', 'engine_glow', 'outline')   # the janus_type values the starter hull side may carry
POD_RING_VERTS = 48 * 10     # the upright torus: 48 segments by 10 tube segments
POD_VERTS = 4 * SECTION      # a pod is a loft of four chamfered sections
CYLINDER_MODEL = """\
deck_spacing: 3.5
engines:
- {name: port, kind: cylinder, x: 5, y: 9, z: 0.9, radius: 1.2, length: 6, nozzle_y: 3}
"""
POD_MODEL = """\
deck_spacing: 3.5
engines:
- {name: wing, kind: pod, x: 3, y0: 4, y1: 12, z: 1, r: 0.8}
"""
OTHER_PROFILE = """\
deck_spacing: 3.5
hull_profile:
  chamfer: 0.2
  margin: 1.5
  stations:
  - [0.0, -2.5, 9.0]
  - [18.0, -2.5, 9.0]
engines:
- {name: wing, kind: pod, x: 9, y0: 6, y1: 14, z: 2, r: 2}
"""
# A hand edit of the master: a sentinel property on the hull and on a pod, saved in place.
SENTINEL_SCRIPT = """\
import bpy
for name in ('Hull', 'Engine_wing'):
    bpy.data.objects[name]['sentinel'] = 'hand edit'
bpy.ops.wm.save_mainfile()
"""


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


@bh.requires_blender
class EnginesTest(unittest.TestCase):
    def test_a_pod_builds_its_loft_outline_and_ring_and_a_cylinder_its_glow_disc(self):
        run, scene = imported(self, TWO_DECK, model=PROFILE)
        cx, cy = run.snapshot()['grid_center']
        wing = scene.by_name['Engine_wing']
        self.assertEqual(wing['props']['janus_type'], 'engine')
        self.assertEqual(wing['props']['edge_style'], 'none')
        self.assertEqual(len(wing['verts']), POD_VERTS)
        self.assertEqual(wing['loc'], [round(3 - cx, 5), round(cy - 7, 5), 1.0])   # x 3, middle of y 2..12, z 1
        self.assertEqual(wing['parent'], 'Ship_fx')
        lines = scene.by_name['Engine_wing_Lines']
        self.assertEqual((lines['props']['janus_type'], lines['props']['outline_of']), ('outline', 'Engine_wing'))
        ring = scene.by_name['Engine_wing_Ring']
        self.assertEqual(ring['props']['janus_type'], 'engine')
        self.assertNotIn('edge_style', ring['props'])
        self.assertEqual(len(ring['verts']), POD_RING_VERTS)
        self.assertNotIn('Engine_wing_Ring_Lines', scene.by_name)
        self.assertEqual(scene.by_name['Engine_port']['props']['janus_type'], 'engine')
        self.assertEqual(scene.by_name['Engine_port_Glow']['props']['janus_type'], 'engine_glow')

    def test_every_hull_side_object_is_in_the_exported_family_with_no_identity(self):
        _, scene = imported(self, TWO_DECK, model=PROFILE)
        built = [o for o in scene.objects if re.match(r'^(Hull|Hull_.+|Engine_.+)$', o['name'])]
        self.assertGreaterEqual(len(built), 7)   # Hull, Hull_Lines, wing, wing_Lines, wing_Ring, port, port_Glow
        for o in built:
            self.assertIn(o['props'].get('janus_type'), FAMILY, o['name'])
            self.assertNotIn('janus_id', o['props'], o['name'])
            self.assertNotIn('janus_baseline', o['props'], o['name'])

    def test_a_pod_without_a_ring_has_no_ring_object_and_works_without_a_profile(self):
        _, scene = imported(self, TWO_DECK, model=POD_MODEL)
        self.assertIn('Engine_wing', scene.by_name)
        self.assertIn('Engine_wing_Lines', scene.by_name)
        self.assertNotIn('Engine_wing_Ring', scene.by_name)
        self.assertIn('Hull_deck_a_0', scene.by_name)   # no hull_profile: the default hull is built

    def test_a_cylinder_engine_without_a_profile_sits_beside_the_default_lofted_hull(self):
        _, scene = imported(self, TWO_DECK, model=CYLINDER_MODEL)
        self.assertEqual(scene.by_name['Engine_port']['props']['janus_type'], 'engine')
        self.assertIn('Engine_port_Glow', scene.by_name)
        self.assertIn('Hull', scene.by_name)
        self.assertIn('Hull_deck_a_0', scene.by_name)
        self.assertNotIn('Hull_Lines', scene.by_name)   # the lofted default hull has no panel outline


@bh.requires_blender
class FirstImportOnlyTest(unittest.TestCase):
    """The profile hull and the pods are built once; a later import never rebuilds them (D-05, D-07, A18)."""

    def test_a_later_import_with_a_different_profile_leaves_the_hand_edited_hull_and_pod(self):
        run, before = imported(self, TWO_DECK, model=PROFILE)
        script = os.path.join(run.root, 'sentinel.py')
        with open(script, 'w', encoding='utf-8') as fh:
            fh.write(SENTINEL_SCRIPT)
        edit = bh.run_blender(script, master=run.master)
        self.assertEqual(edit.returncode, 0, edit.output[-2000:])
        hull_verts = len(before.by_name['Hull']['verts'])
        pod_verts = len(before.by_name['Engine_wing']['verts'])

        with open(os.path.join(run.ship_dir, 'model.yaml'), 'w', encoding='utf-8') as fh:
            fh.write(OTHER_PROFILE)
        scene_fixture.write_inputs(run.ship_dir, run.work, run.slug)
        out = run.run_import()
        self.assertIn(out.returncode, (0, REFUSAL_EXIT), out.output[-2000:])

        after = run.inspect()
        for name, verts in (('Hull', hull_verts), ('Engine_wing', pod_verts)):
            self.assertEqual(after.by_name[name]['props'].get('sentinel'), 'hand edit', name)
            self.assertEqual(len(after.by_name[name]['verts']), verts, name)
        self.assertEqual(after.by_name['Hull']['verts'], before.by_name['Hull']['verts'])


if __name__ == '__main__':
    unittest.main()
