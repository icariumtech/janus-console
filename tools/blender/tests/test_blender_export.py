"""
test_blender_export.py - `ship.sh export`: extract, stage, glb and commit around a ship master (plan 43-09).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_blender_export.py" -v
(NOT `python manage.py test`). The Blender-run cases skip cleanly when Blender is absent ("Blender not
installed"). Each builds a master from a committed YAML fixture in a temporary ship directory with the importer,
edits the master with a short script run through blender_harness, and exports it with the real `ship.sh`. No test
writes under `data/`. Every Blender call (the harness and the wrapper) carries --python-exit-code 1 and
--disable-autoexec (D-09, T-43-18, T-43-25).
"""

import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from types import SimpleNamespace

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_HERE, _BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import ship_validate  # noqa: E402
from core import ship_fingerprint  # noqa: E402
from test_blender_import import ShipRun, imported  # noqa: E402
from test_blender_reimport import edit_master  # noqa: E402

FIXTURES = os.path.join(_HERE, 'fixtures')
TWO_DECK = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
MODEL_TWO_DECK = os.path.join(FIXTURES, 'model_two_deck.yaml')
SHIP_SH = os.path.join(_BLENDER_DIR, 'ship.sh')
EXPORT_SCRIPT = os.path.join(_BLENDER_DIR, 'export_ship.py')
REFUSAL_EXIT = 3  # holo_lib.REFUSAL_EXIT; test_blender_exit_codes pins it to the spike document

# A prop with a custom property on the object, its mesh, its material and the scene (the leak canary, T-43-23).
ADD_PROP = r'''
import bmesh
me = bpy.data.meshes.new('Chair_Mesh')
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=0.5)
bm.to_mesh(me)
bm.free()
mat = bpy.data.materials.new('Chair_Mat')
me.materials.append(mat)
chair = bpy.data.objects.new('Prop_Chair_1', me)
bpy.data.collections['SHIP_fx_Props'].objects.link(chair)
chair.location = (1.0, 2.0, 0.5)
chair['janus_type'] = 'prop'
chair['janus_id'] = 'prop:Chair_1'
for carrier in (chair, me, mat, scn):
    carrier['gm_secret'] = 'only-the-gm'
'''


class SharedCase(unittest.TestCase):
    """A TestCase instance a class-level fixture can hand to helpers that need assertEqual and addCleanup."""

    def runTest(self):
        pass


def read_bytes(path):
    if not os.path.isfile(path):
        return None
    with open(path, 'rb') as fh:
        return fh.read()


def ship_files(run):
    """The three files an export may replace, as bytes (None when absent)."""
    return {name: read_bytes(os.path.join(run.ship_dir, name)) for name in ('deckplan.yaml', 'ship.blend', 'model.glb')}


def run_export(run, work=None, extra=(), env=None):
    """`ship.sh export` on the run's temporary ship directory."""
    work = work or os.path.join(run.root, 'xwork')
    environment = dict(os.environ, BLENDER=bh.BLENDER)
    environment.update(env or {})
    p = subprocess.run(['bash', SHIP_SH, 'export', run.slug, '--ship-dir', run.ship_dir, '--work-dir', work, *extra],
                       capture_output=True, text=True, errors='replace', timeout=900, env=environment)
    return SimpleNamespace(returncode=p.returncode, output=(p.stdout or '') + (p.stderr or ''))


def export_ok(case, run, **kw):
    out = run_export(run, **kw)
    case.assertEqual(out.returncode, 0, out.output[-3000:])
    return out


def export_refused(case, run, *needles):
    """The export fails, names every needle, and leaves the YAML, the master and the glb as they were."""
    before = ship_files(run)
    out = run_export(run)
    case.assertNotEqual(out.returncode, 0, out.output[-3000:])
    for needle in needles:
        case.assertIn(needle, out.output)
    case.assertEqual(ship_files(run), before, 'a refused export wrote something')
    return out


def glb_json(run):
    return ship_validate.read_glb_json(os.path.join(run.ship_dir, 'model.glb'))


def glb_nodes(js):
    return js.get('nodes') or []


def node_types(js):
    return [(n.get('name'), n['extras'].get('janus_type')) for n in glb_nodes(js) if n.get('extras')]


class SourceContractTest(unittest.TestCase):
    def read(self, path):
        with open(path, encoding='utf-8') as fh:
            return fh.read()

    def test_the_wrapper_always_passes_the_exit_flag_and_disables_autoexec(self):
        text = self.read(SHIP_SH)
        self.assertGreaterEqual(text.count('--python-exit-code 1'), 1)
        self.assertGreaterEqual(text.count('--disable-autoexec'), 1)
        self.assertIn('set -euo pipefail', text)

    def test_the_exporter_never_saves_the_master_in_place(self):
        text = self.read(EXPORT_SCRIPT)
        self.assertNotIn('save_mainfile(', text)
        self.assertIn('copy=True', text)


class WrapperExitCodeTest(unittest.TestCase):
    """A failing Blender is the wrapper's non-zero exit, never swallowed by a pipe (T-43-26)."""

    def make_ship(self, blender_body):
        root = tempfile.mkdtemp(prefix='janus-shsh-')
        self.addCleanup(subprocess.run, ['rm', '-rf', root])
        ship = os.path.join(root, 'fx')
        os.makedirs(ship)
        for name in ('deckplan.yaml', 'ship.blend'):
            with open(os.path.join(ship, name), 'w', encoding='utf-8') as fh:
                fh.write('x\n')
        fake = os.path.join(root, 'fake_blender')
        with open(fake, 'w', encoding='utf-8') as fh:
            fh.write('#!/bin/sh\n' + blender_body)
        os.chmod(fake, os.stat(fake).st_mode | stat.S_IXUSR)
        return root, ship, fake

    def run_sh(self, ship, work, fake, *args):
        return subprocess.run(['bash', SHIP_SH, 'export', 'fx', '--ship-dir', ship, '--work-dir', work, *args],
                              capture_output=True, text=True, env=dict(os.environ, BLENDER=fake), timeout=60)

    def test_a_failing_blender_fails_the_export_with_its_status(self):
        root, ship, fake = self.make_ship('echo "Error: boom"\nexit 7\n')
        out = self.run_sh(ship, os.path.join(root, 'w'), fake)
        self.assertEqual(out.returncode, 7, out.stdout + out.stderr)
        self.assertIn('boom', out.stdout + out.stderr)

    def test_the_exit_flag_and_autoexec_flag_are_on_the_command_line(self):
        root, ship, fake = self.make_ship('echo "$@" > "$0.args"\nexit 9\n')
        self.run_sh(ship, os.path.join(root, 'w'), fake)
        with open(fake + '.args', encoding='utf-8') as fh:
            args = fh.read()
        self.assertIn('--background', args)
        self.assertLess(args.index('--python-exit-code 1'), args.index('--python '))
        self.assertIn('--disable-autoexec', args)

    def test_a_bad_slug_or_option_is_a_usage_error_before_anything_runs(self):
        root, ship, fake = self.make_ship('touch "$0.ran"\nexit 0\n')
        bad = subprocess.run(['bash', SHIP_SH, 'export', '../evil', '--ship-dir', ship], capture_output=True, text=True,
                             env=dict(os.environ, BLENDER=fake), timeout=60)
        self.assertEqual(bad.returncode, 2, bad.stdout + bad.stderr)
        odd = self.run_sh(ship, os.path.join(root, 'w'), fake, '--bogus')
        self.assertEqual(odd.returncode, 2, odd.stdout + odd.stderr)
        self.assertFalse(os.path.exists(fake + '.ran'))

    def test_a_missing_master_is_a_usage_error_that_says_to_import_first(self):
        root, ship, fake = self.make_ship('exit 0\n')
        os.remove(os.path.join(ship, 'ship.blend'))
        out = self.run_sh(ship, os.path.join(root, 'w'), fake)
        self.assertEqual(out.returncode, 2, out.stdout + out.stderr)
        self.assertIn('ship.sh import', out.stdout + out.stderr)


@bh.requires_blender
class TracerExportTest(unittest.TestCase):
    """A freshly imported master with a prop exports end to end: extract, stage, glb, commit, read-back."""

    @classmethod
    def setUpClass(cls):
        cls.case = SharedCase()
        run, _ = imported(cls.case, TWO_DECK, model=MODEL_TWO_DECK)
        edit_master(run, ADD_PROP)
        cls.run_ = run
        cls.before = ship_files(run)
        cls.out = run_export(run)

    @classmethod
    def tearDownClass(cls):
        cls.case.doCleanups()

    def test_the_export_exits_zero_and_leaves_the_yaml_alone(self):
        self.assertEqual(self.out.returncode, 0, self.out.output[-3000:])
        self.assertEqual(ship_files(self.run_)['deckplan.yaml'], self.before['deckplan.yaml'])

    def test_the_master_is_replaced_with_a_backup_and_the_glb_exists(self):
        self.assertEqual(self.out.returncode, 0, self.out.output[-3000:])
        self.assertTrue(os.path.isfile(os.path.join(self.run_.ship_dir, 'model.glb')))
        self.assertTrue(os.path.isfile(os.path.join(self.run_.ship_dir, 'ship.blend1')))
        self.assertNotEqual(ship_files(self.run_)['ship.blend'], self.before['ship.blend'])

    def test_the_glb_passes_the_allowlist_and_holds_only_the_hull_family_and_props(self):
        self.assertEqual(self.out.returncode, 0, self.out.output[-3000:])
        js = glb_json(self.run_)
        self.assertEqual(ship_validate.extras_violations(js), [])
        types = {t for _, t in node_types(js)}
        self.assertLessEqual(types, {'ship', 'hull', 'engine', 'engine_glow', 'outline', 'prop'})
        for forbidden in ('room', 'corridor', 'door', 'deck', 'hull_plate', 'deck_floor'):
            self.assertNotIn(forbidden, types)
        self.assertIn('ship', types)
        self.assertIn('hull', types)
        self.assertIn('prop', types)

    def test_the_prop_node_carries_only_allowlisted_keys_and_nothing_secret_reaches_the_glb(self):
        self.assertEqual(self.out.returncode, 0, self.out.output[-3000:])
        js = glb_json(self.run_)
        props = [n for n in glb_nodes(js) if n.get('extras', {}).get('janus_type') == 'prop']
        self.assertEqual(len(props), 1)
        self.assertLessEqual(set(props[0]['extras']), ship_validate.allowed_extras('prop'))
        self.assertEqual(props[0]['extras']['janus_id'], 'prop:Chair_1')
        self.assertNotIn('gm_secret', json.dumps(js))
        self.assertNotIn('only-the-gm', json.dumps(js))

    def test_the_root_carries_the_fingerprint_of_the_yaml_written_in_the_same_export(self):
        self.assertEqual(self.out.returncode, 0, self.out.output[-3000:])
        js = glb_json(self.run_)
        roots = [n for n in glb_nodes(js) if n.get('extras', {}).get('janus_type') == 'ship']
        self.assertEqual(len(roots), 1)
        self.assertEqual(roots[0]['extras']['janus_geometry_fingerprint'],
                         ship_fingerprint.fingerprint_ship_dir(self.run_.ship_dir))
        self.assertEqual(roots[0]['extras']['rotation'], 0)
        self.assertEqual(roots[0]['extras']['slug'], 'fx')

    def test_the_replaced_master_keeps_the_gm_data_the_glb_dropped(self):
        self.assertEqual(self.out.returncode, 0, self.out.output[-3000:])
        scene = ShipRun.inspect(self.run_)
        chair = scene.by_name['Prop_Chair_1']
        self.assertEqual(chair['props'].get('gm_secret'), 'only-the-gm')
        self.assertIn('room:bridge:rect:0', scene.by_id)


if __name__ == '__main__':
    unittest.main()
