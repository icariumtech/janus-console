"""
test_ship_sh.py - the `ship.sh` command surface and the Node converter (plan 43-13).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_ship_sh.py" -v
(NOT `python manage.py test`). The usage tests need no tools and run everywhere. The tests that run the converter
need Node plus its installed packages (the Vite SSR loader of deckplan_to_json.mjs) and skip with "node not installed" or
"node_modules not installed"; JANUS_REQUIRE_NODE=1 (CI sets it) runs them instead. The import and check cases also need
Blender and skip with "Blender not installed". Each builds a ship in a temporary directory from the committed YAML fixtures; nothing is
written under `data/`. The wrapper puts --python-exit-code 1 and --disable-autoexec on every Blender call (D-09,
T-43-18, T-43-42) and returns Blender's own status, never a pipe's (T-43-43).
"""

import hashlib
import json
import os
import shutil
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
import scene_fixture  # noqa: E402
from node_gate import NODE, requires_node  # noqa: E402

FIXTURES = os.path.join(_HERE, 'fixtures')
TWO_DECK = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
MODEL_TWO_DECK = os.path.join(FIXTURES, 'model_two_deck.yaml')
ROT90 = os.path.join(FIXTURES, 'deckplan_rot90.yaml')
SHIP_SH = os.path.join(_BLENDER_DIR, 'ship.sh')
TO_JSON = os.path.join(_BLENDER_DIR, 'deckplan_to_json.mjs')
CRONUS = os.path.join(_REPO_ROOT, 'data', 'ships', 'cronus')

# A small ship the real converter accepts: the doors of the committed fixtures sit off their walls, which the real
# door normalizer drops (see the parity test), so the wrapper tests use this one. The rooms touch along x = 8.
WRAPPER_SHIP = """\
name: Wrapper Ship
facility_type: ship
total_decks: 1
hull:
  polygon: [[0, 0], [20, 0], [20, 12], [0, 12]]
decks:
- id: deck_a
  name: Deck A
  level: 1
  rooms:
  - id: bridge
    name: BRIDGE
    rects:
    - {x: 2, y: 2, w: 6, h: 4}
  - id: hall
    name: HALL
    type: corridor
    rects:
    - {x: 8, y: 2, w: 8, h: 2}
  doors:
  - {id: bridge_door, rooms: [bridge, hall], type: standard, status: CLOSED, width: 2, position: {x: 8, y: 3, angle: 90}}
"""
SECOND_DECK = """\
- id: deck_b
  name: Deck B
  level: 2
  rotation: 90
  rooms:
  - id: cabin
    name: CABIN
    rects:
    - {x: 2, y: 2, w: 4, h: 4}
"""

BAD_SLUGS = {'traversal': '../x', 'space': 'A b', 'empty': '', 'too long': 'a' * 65}


def read_text(path):
    with open(path, encoding='utf-8') as fh:
        return fh.read()


def tree_hashes(root):
    """{relative path: sha256} of every file under root."""
    found = {}
    for here, _, names in os.walk(root):
        for name in names:
            path = os.path.join(here, name)
            with open(path, 'rb') as fh:
                found[os.path.relpath(path, root)] = hashlib.sha256(fh.read()).hexdigest()
    return found


def run_sh(*args, blender=None, timeout=900, path_prefix=None):
    env = dict(os.environ, BLENDER=blender or bh.BLENDER)
    if path_prefix:
        env['PATH'] = path_prefix + os.pathsep + env.get('PATH', '')
    p = subprocess.run(['bash', SHIP_SH, *args], capture_output=True, text=True, errors='replace', env=env,
                       timeout=timeout)
    return SimpleNamespace(returncode=p.returncode, output=(p.stdout or '') + (p.stderr or ''))


def fake_blender(case, body):
    """A stand-in for the Blender binary: a shell script that records its arguments and then runs `body`."""
    root = tempfile.mkdtemp(prefix='janus-shsh-fake-')
    case.addCleanup(shutil.rmtree, root, True)
    path = os.path.join(root, 'fake_blender')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('#!/bin/sh\necho "$@" >> "$0.args"\n' + body)
    os.chmod(path, os.stat(path).st_mode | stat.S_IXUSR)
    return path


def fake_node(case, body):
    """A directory holding a stand-in `node` (put it first on PATH with `path_prefix`). The script remembers the value
    after `--out` in `$out`, then runs `body`."""
    root = tempfile.mkdtemp(prefix='janus-shsh-node-')
    case.addCleanup(shutil.rmtree, root, True)
    path = os.path.join(root, 'node')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('#!/bin/sh\nout=""\nwhile [ "$#" -gt 0 ]; do\n  if [ "$1" = "--out" ]; then out="$2"; fi\n  shift\ndone\n'
                 + body)
    os.chmod(path, os.stat(path).st_mode | stat.S_IXUSR)
    return root


class ShipDir:
    """A temporary ship directory holding the two host-owned YAML files of a fixture ship."""

    def __init__(self, case, text=WRAPPER_SHIP, model=MODEL_TWO_DECK, slug='fx', mutate=None):
        self.slug = slug
        self.root = tempfile.mkdtemp(prefix='janus-shsh-')
        case.addCleanup(shutil.rmtree, self.root, True)
        self.ship_dir = os.path.join(self.root, slug)
        os.makedirs(self.ship_dir)
        if mutate:
            text = mutate(text)
        with open(os.path.join(self.ship_dir, 'deckplan.yaml'), 'w', encoding='utf-8') as fh:
            fh.write(text)
        if model:
            shutil.copy(model, os.path.join(self.ship_dir, 'model.yaml'))
        self.work = os.path.join(self.root, 'work')
        self.master = os.path.join(self.ship_dir, 'ship.blend')

    def sh(self, command, *extra, blender=None, path_prefix=None):
        return run_sh(command, self.slug, '--ship-dir', self.ship_dir, '--work-dir', self.work, *extra,
                      blender=blender, path_prefix=path_prefix)


class UsageTest(unittest.TestCase):
    """The command surface and the argument discipline need no tools."""

    def test_an_unknown_command_exits_2(self):
        out = run_sh('frobnicate', 'fx')
        self.assertEqual(out.returncode, 2, out.output)
        self.assertIn('usage', out.output)

    def test_no_command_exits_2(self):
        self.assertEqual(run_sh().returncode, 2)

    def test_build_is_retired_with_a_message_and_exits_2(self):
        out = run_sh('build', 'cronus')
        self.assertEqual(out.returncode, 2, out.output)
        self.assertIn('retired', out.output)
        self.assertIn('import', out.output)
        self.assertIn('export', out.output)

    def test_a_bad_slug_exits_2_for_import_check_and_export_before_anything_runs(self):
        for command in ('import', 'check', 'export'):
            for label, slug in BAD_SLUGS.items():
                with self.subTest(command=command, slug=label):
                    fake = fake_blender(self, 'exit 0\n')
                    out = run_sh(command, slug, blender=fake)
                    self.assertEqual(out.returncode, 2, out.output)
                    self.assertFalse(os.path.exists(fake + '.args'), 'Blender ran for a refused slug')

    def test_a_missing_slug_exits_2(self):
        for command in ('import', 'check', 'export'):
            with self.subTest(command=command):
                self.assertEqual(run_sh(command).returncode, 2)

    def test_export_with_no_master_exits_2_and_says_to_import(self):
        ship = ShipDir(self)
        fake = fake_blender(self, 'exit 0\n')
        out = ship.sh('export', blender=fake)
        self.assertEqual(out.returncode, 2, out.output)
        self.assertIn('ship.sh import', out.output)
        self.assertFalse(os.path.exists(fake + '.args'))

    def test_an_unknown_option_exits_2_for_every_command(self):
        for command in ('import', 'check', 'export'):
            with self.subTest(command=command):
                ship = ShipDir(self)
                fake = fake_blender(self, 'exit 0\n')
                out = ship.sh(command, '--bogus', blender=fake)
                self.assertEqual(out.returncode, 2, out.output)
                self.assertFalse(os.path.exists(fake + '.args'))

    def test_dry_run_belongs_to_import_only(self):
        ship = ShipDir(self)
        for command in ('check', 'export'):
            with self.subTest(command=command):
                self.assertEqual(ship.sh(command, '--dry-run').returncode, 2)

    def test_a_missing_ship_directory_exits_2(self):
        out = run_sh('import', 'fx', '--ship-dir', os.path.join(tempfile.gettempdir(), 'janus-no-such-ship-dir'))
        self.assertEqual(out.returncode, 2, out.output)

    def test_an_option_without_its_value_exits_2(self):
        for flag in ('--ship-dir', '--work-dir'):
            with self.subTest(flag=flag):
                self.assertEqual(run_sh('import', 'fx', flag).returncode, 2)


class SourceContractTest(unittest.TestCase):
    def test_every_blender_call_goes_through_the_one_runner(self):
        text = read_text(SHIP_SH)
        code = '\n'.join(line for line in text.splitlines() if not line.lstrip().startswith('#'))
        self.assertEqual(code.count('--disable-autoexec'), 1, 'one runner function carries the flag')
        self.assertEqual(code.count('--python-exit-code 1'), 1)
        self.assertEqual(code.count('"$BLENDER"'), 1, 'Blender is started in one place only')
        self.assertIn('set -euo pipefail', text)

    def test_no_pipe_status_is_relied_on(self):
        self.assertNotIn('PIPESTATUS', read_text(SHIP_SH))

    def test_the_old_build_command_is_named_as_retired(self):
        self.assertIn('retired', read_text(SHIP_SH))

    def test_the_node_converter_validates_the_slug_before_building_a_path(self):
        text = read_text(TO_JSON)
        self.assertIn('a-z0-9', text)
        self.assertLess(text.index('a-z0-9'), text.index("resolve(REPO, 'data/ships', slug"))


NODE_FAILS = 'echo "Error: ENOSPC: no space left on device, open \'$out\'" >&2\nexit 1\n'
NODE_SUCCEEDS = 'echo "$out"\necho "fx: 1 deck"\nexit 0\n'


class HostStepOutputTest(unittest.TestCase):
    """A failing host step never loses its error to the terminal filter (review WR-02, D-09). Needs bash, PyYAML and
    the real splice snapshot step, but neither Node nor Blender: a stand-in `node` stands for the converter."""

    def fail_import(self, ship=None):
        ship = ship or ShipDir(self)
        blender = fake_blender(self, 'exit 0\n')
        out = ship.sh('import', blender=blender, path_prefix=fake_node(self, NODE_FAILS))
        return ship, blender, out

    def test_a_failing_step_shows_its_error_with_the_run_directory_as_a_marker(self):
        ship, blender, out = self.fail_import()
        self.assertEqual(out.returncode, 1, out.output)
        self.assertIn('ENOSPC: no space left on device', out.output)
        self.assertIn('<run>/fx.json', out.output)
        self.assertNotIn('.fx.run.', out.output)
        self.assertFalse(os.path.exists(blender + '.args'), 'Blender started after a failed host step')

    def test_a_failing_step_points_to_the_log_and_the_log_keeps_the_real_path(self):
        ship, _, out = self.fail_import()
        lines = [ln for ln in out.output.splitlines() if ln.startswith('ship.sh: a step failed (exit 1)')]
        self.assertEqual(len(lines), 1, out.output)
        self.assertTrue(lines[0].endswith('fx.log'), lines[0])
        log = read_text(os.path.join(ship.work, 'fx.log'))
        self.assertIn('ENOSPC: no space left on device', log)
        self.assertIn('.fx.run.', log)

    def test_a_succeeding_step_still_hides_a_line_that_only_names_a_temporary_file(self):
        ship = ShipDir(self)
        blender = fake_blender(self, 'exit 1\n')
        out = ship.sh('import', '--dry-run', blender=blender, path_prefix=fake_node(self, NODE_SUCCEEDS))
        self.assertEqual(out.returncode, 1, out.output)
        self.assertIn('fx: 1 deck', out.output)
        self.assertNotIn('.fx.run.', out.output)
        self.assertNotIn('a step failed', out.output)

    def test_a_work_dir_with_pattern_characters_is_replaced_literally(self):
        ship = ShipDir(self)
        ship.work = os.path.join(ship.root, 'w & x #1')
        _, _, out = self.fail_import(ship)
        self.assertEqual(out.returncode, 1, out.output)
        self.assertIn('<run>/fx.json', out.output)
        self.assertNotIn('.fx.run.', out.output)


@requires_node
class NodeConverterOptionsTest(unittest.TestCase):
    def convert(self, *args):
        p = subprocess.run([NODE, TO_JSON, *args], capture_output=True, text=True, errors='replace', timeout=300,
                           env=dict(os.environ, VITE_CJS_IGNORE_WARNING='1'))
        return SimpleNamespace(returncode=p.returncode, output=(p.stdout or '') + (p.stderr or ''))

    def test_a_bad_slug_is_a_usage_error(self):
        for label, slug in BAD_SLUGS.items():
            with self.subTest(slug=label):
                out = self.convert(slug)
                self.assertEqual(out.returncode, 2, out.output)

    def test_ship_dir_and_out_read_any_directory_and_write_any_file(self):
        ship = ShipDir(self)
        target = os.path.join(ship.root, 'elsewhere', 'scene.json')
        out = self.convert('fx', '--ship-dir', ship.ship_dir, '--out', target)
        self.assertEqual(out.returncode, 0, out.output)
        scene = json.loads(read_text(target))
        self.assertEqual(scene['slug'], 'fx')
        self.assertEqual([d['id'] for d in scene['decks']], [d['id'] for d in scene_fixture.build_scene_json(
            ship.ship_dir)['decks']])
        self.assertEqual(scene['overrides'], scene_fixture.build_scene_json(ship.ship_dir)['overrides'])

    def test_the_slug_call_with_no_options_still_writes_the_default_output(self):
        slug = 'zz-no-such-ship'
        out = self.convert(slug)
        self.assertEqual(out.returncode, 1, out.output)
        self.assertIn('no deckplan', out.output)

    def test_an_option_without_its_value_is_a_usage_error(self):
        for flag in ('--ship-dir', '--out'):
            with self.subTest(flag=flag):
                self.assertEqual(self.convert('fx', flag).returncode, 2)


@requires_node
@bh.requires_blender
class ImportCheckTest(unittest.TestCase):
    """`ship.sh import` builds and merges a master; `check` previews either without writing under the ship dir."""

    def test_the_first_import_builds_the_master(self):
        ship = ShipDir(self)
        out = ship.sh('import')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertTrue(os.path.isfile(ship.master), out.output[-2000:])
        self.assertFalse(os.path.exists(ship.master + '1'))

    def test_a_second_import_merges_and_keeps_a_backup(self):
        ship = ShipDir(self)
        self.assertEqual(ship.sh('import').returncode, 0)
        out = ship.sh('import')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertTrue(os.path.isfile(ship.master + '1'), 'the re-import keeps ship.blend1')
        self.assertIn('reimport', out.output)

    def test_import_dry_run_writes_nothing_under_the_ship_dir(self):
        ship = ShipDir(self)
        before = tree_hashes(ship.ship_dir)
        out = ship.sh('import', '--dry-run')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertEqual(tree_hashes(ship.ship_dir), before)
        self.assertFalse(os.path.exists(ship.master))

    def test_check_before_any_import_previews_and_writes_nothing(self):
        ship = ShipDir(self)
        before = tree_hashes(ship.ship_dir)
        out = ship.sh('check')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertIn('check ok fx', out.output)
        self.assertEqual(tree_hashes(ship.ship_dir), before)

    def test_check_after_an_import_leaves_every_file_byte_identical(self):
        ship = ShipDir(self)
        self.assertEqual(ship.sh('import').returncode, 0)
        before = tree_hashes(ship.ship_dir)
        out = ship.sh('check')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertIn('check ok fx', out.output)
        self.assertEqual(tree_hashes(ship.ship_dir), before)

    def test_check_after_a_comment_only_yaml_edit_still_passes(self):
        ship = ShipDir(self)
        self.assertEqual(ship.sh('import').returncode, 0)
        path = os.path.join(ship.ship_dir, 'deckplan.yaml')
        with open(path, 'a', encoding='utf-8') as fh:
            fh.write('# a comment changes no geometry\n')
        before = tree_hashes(ship.ship_dir)
        out = ship.sh('check')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertEqual(tree_hashes(ship.ship_dir), before)

    def test_check_after_a_geometry_edit_previews_the_merge_and_says_the_export_side_waits(self):
        ship = ShipDir(self)
        self.assertEqual(ship.sh('import').returncode, 0)
        path = os.path.join(ship.ship_dir, 'deckplan.yaml')
        with open(path, encoding='utf-8') as fh:
            text = fh.read()
        with open(path, 'w', encoding='utf-8') as fh:
            fh.write(text.replace('{x: 8, y: 2, w: 8, h: 2}', '{x: 8, y: 2, w: 7, h: 2}'))
        before = tree_hashes(ship.ship_dir)
        out = ship.sh('check')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertIn('updated: room:hall:rect:0', out.output)
        self.assertIn('export side was not checked', out.output)
        self.assertIn('check ok fx', out.output)
        self.assertEqual(tree_hashes(ship.ship_dir), before)
        # the import then brings the master up to date and the next check covers the export side as well
        self.assertEqual(ship.sh('import').returncode, 0)
        again = ship.sh('check')
        self.assertEqual(again.returncode, 0, again.output[-3000:])
        self.assertNotIn('export side was not checked', again.output)

    def test_mixed_deck_rotations_make_import_fail_and_create_no_master(self):
        ship = ShipDir(self, mutate=lambda t: t + SECOND_DECK)
        out = ship.sh('import')
        self.assertNotEqual(out.returncode, 0, out.output[-3000:])
        self.assertFalse(os.path.exists(ship.master))
        self.assertNotEqual(ship.sh('check').returncode, 0)
        self.assertFalse(os.path.exists(ship.master))

    def test_a_failing_blender_is_the_wrappers_non_zero_exit(self):
        ship = ShipDir(self)
        fake = fake_blender(self, 'echo "Error: boom"\nexit 5\n')
        out = ship.sh('import', blender=fake)
        self.assertEqual(out.returncode, 5, out.output[-3000:])
        self.assertIn('boom', out.output)
        self.assertFalse(os.path.exists(ship.master))

    def test_every_blender_call_carries_the_exit_and_autoexec_flags(self):
        ship = ShipDir(self)
        fake = fake_blender(self, 'exit 5\n')
        ship.sh('import', blender=fake)
        args = read_text(fake + '.args')
        self.assertIn('--background', args)
        self.assertIn('--disable-autoexec', args)
        self.assertLess(args.index('--python-exit-code 1'), args.index('--python '))

    def test_the_first_import_starts_from_factory_settings_and_a_reimport_opens_the_master(self):
        ship = ShipDir(self)
        fake = fake_blender(self, 'exit 5\n')
        ship.sh('import', blender=fake)
        self.assertIn('--factory-startup', read_text(fake + '.args'))
        with open(ship.master, 'wb') as fh:
            fh.write(b'x')
        os.remove(fake + '.args')
        ship.sh('import', blender=fake)
        args = read_text(fake + '.args')
        self.assertNotIn('--factory-startup', args)
        self.assertIn('ship.blend', args)

    def test_a_failing_blender_fails_check_too(self):
        ship = ShipDir(self)
        fake = fake_blender(self, 'exit 5\n')
        self.assertEqual(ship.sh('check', blender=fake).returncode, 5)

    def test_the_run_leaves_no_temp_files_beside_the_log(self):
        ship = ShipDir(self)
        self.assertEqual(ship.sh('import').returncode, 0)
        self.assertEqual(sorted(os.listdir(ship.work)), ['fx.log'])

    def test_an_import_then_an_export_round_trips_with_no_yaml_change(self):
        ship = ShipDir(self)
        yaml_before = read_text(os.path.join(ship.ship_dir, 'deckplan.yaml'))
        self.assertEqual(ship.sh('import').returncode, 0)
        out = ship.sh('export')
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        self.assertEqual(read_text(os.path.join(ship.ship_dir, 'deckplan.yaml')), yaml_before)


def first_difference(a, b, path='$'):
    """The path of the first difference between two JSON structures, or None when they are equal.

    Floats compare with abs(a - b) < 1e-6; an int and a float of the same value are equal; bool never equals a
    number; dict keys must match exactly; list order matters.
    """
    if isinstance(a, bool) or isinstance(b, bool):
        return None if (type(a) is type(b) and a == b) else f'{path}: {a!r} != {b!r}'
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return None if abs(a - b) < 1e-6 else f'{path}: {a!r} != {b!r}'
    if isinstance(a, dict) and isinstance(b, dict):
        for key in sorted(set(a) | set(b)):
            if key not in a:
                return f'{path}.{key}: missing on the left (right has {b[key]!r})'
            if key not in b:
                return f'{path}.{key}: missing on the right (left has {a[key]!r})'
            found = first_difference(a[key], b[key], f'{path}.{key}')
            if found:
                return found
        return None
    if isinstance(a, list) and isinstance(b, list):
        for index, (x, y) in enumerate(zip(a, b)):
            found = first_difference(x, y, f'{path}[{index}]')
            if found:
                return found
        if len(a) != len(b):
            return f'{path}: length {len(a)} != {len(b)}'
        return None
    return None if a == b else f'{path}: {a!r} != {b!r}'


class FirstDifferenceTest(unittest.TestCase):
    def test_equal_structures_have_no_difference(self):
        self.assertIsNone(first_difference({'a': [1, 2.0, {'b': 'x'}]}, {'a': [1.0, 2, {'b': 'x'}]}))

    def test_a_float_within_a_millionth_is_equal(self):
        self.assertIsNone(first_difference({'a': 1.0}, {'a': 1.0 + 1e-9}))
        self.assertEqual(first_difference({'a': 1.0}, {'a': 1.001}), "$.a: 1.0 != 1.001")

    def test_the_message_names_the_first_differing_key_path(self):
        left = {'decks': [{'id': 'a', 'doors': [{'x': 1}]}, {'id': 'b'}]}
        right = {'decks': [{'id': 'a', 'doors': [{'x': 2}]}, {'id': 'c'}]}
        self.assertEqual(first_difference(left, right), '$.decks[0].doors[0].x: 1 != 2')

    def test_missing_keys_and_lengths_are_named(self):
        self.assertIn('$.k: missing on the right', first_difference({'k': 1}, {}))
        self.assertIn('$.k: length 1 != 2', first_difference({'k': [1]}, {'k': [1, 2]}))

    def test_a_bool_is_not_a_number(self):
        self.assertIsNotNone(first_difference({'k': True}, {'k': 1}))


PARITY_KEYS = ('hull', 'decks', 'overrides', 'bounds')


@requires_node
class NodeParityTest(unittest.TestCase):
    """The Python scene fixture the Blender tests build their input from equals the Node converter (D-06)."""

    def node_scene(self, slug, ship_dir):
        out = os.path.join(os.path.dirname(ship_dir), f'{slug}.node.json')
        p = subprocess.run([NODE, TO_JSON, slug, '--ship-dir', ship_dir, '--out', out], capture_output=True,
                           text=True, errors='replace', timeout=300, env=dict(os.environ, VITE_CJS_IGNORE_WARNING='1'))
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        return json.loads(read_text(out)), p.stdout + p.stderr

    def ship_copy(self, slug, deckplan, model=None):
        root = tempfile.mkdtemp(prefix='janus-parity-')
        self.addCleanup(shutil.rmtree, root, True)
        ship_dir = os.path.join(root, slug)
        os.makedirs(ship_dir)
        shutil.copy(deckplan, os.path.join(ship_dir, 'deckplan.yaml'))
        if model:
            shutil.copy(model, os.path.join(ship_dir, 'model.yaml'))
        return ship_dir

    def assert_parity(self, slug, deckplan, model=None):
        ship_dir = self.ship_copy(slug, deckplan, model)
        node, _ = self.node_scene(slug, ship_dir)
        mirror = scene_fixture.build_scene_json(ship_dir, place_doors=True)
        for key in PARITY_KEYS:
            found = first_difference(mirror.get(key), node.get(key), f'$.{key}')
            self.assertIsNone(found, f'{slug}: the Python scene fixture differs from the Node converter at {found}')
        return mirror, node

    def test_the_two_deck_fixture_matches_node(self):
        mirror, node = self.assert_parity('fx', TWO_DECK, MODEL_TWO_DECK)
        self.assertEqual(len(node['decks']), 2)

    def test_the_rotation_90_fixture_matches_node(self):
        mirror, node = self.assert_parity('fx', ROT90)
        self.assertEqual(node['decks'][0]['rotation'], 90)

    def test_a_real_ship_with_profile_and_pods_matches_node(self):
        mirror, node = self.assert_parity('cronus', os.path.join(CRONUS, 'deckplan.yaml'),
                                          os.path.join(CRONUS, 'model.yaml'))
        self.assertTrue(node['overrides'])
        self.assertGreater(sum(len(d['doors']) for d in node['decks']), 20)

    def test_overlapping_exterior_and_unplaceable_doors_are_dropped_as_node_drops_them(self):
        text = WRAPPER_SHIP + (
            "  - {id: twin_door, rooms: [bridge, hall], type: standard, status: CLOSED, width: 1, position: {x: 8, y: 3, angle: 90}}\n"
            "  - {id: outer_door, rooms: [bridge], type: airlock, status: LOCKED, position: {x: 2, y: 4, angle: 90}}\n"
            "  - {id: far_door, rooms: [bridge, hall], position: {x: 8, y: 5, angle: 90}}\n"
            "  - {id: ghost_door, rooms: [bridge, nowhere], position: {x: 8, y: 3, angle: 90}}\n"
            "  - {id: wide_door, rooms: [bridge, hall], width: 9, position: {x: 8, y: 3, angle: 90}}\n")
        root = tempfile.mkdtemp(prefix='janus-parity-')
        self.addCleanup(shutil.rmtree, root, True)
        path = os.path.join(root, 'plan.yaml')
        with open(path, 'w', encoding='utf-8') as fh:
            fh.write(text)
        mirror, node = self.assert_parity('fx', path)
        self.assertEqual([d['id'] for d in node['decks'][0]['doors']], ['bridge_door', 'outer_door'])

    def test_the_default_mirror_keeps_every_door_the_real_converter_would_drop(self):
        """The committed fixtures put doors off their walls on purpose-built ground for the importer tests; the
        default mirror keeps them all, `place_doors=True` is the real normalizer's answer."""
        ship_dir = self.ship_copy('fx', TWO_DECK, MODEL_TWO_DECK)
        node, output = self.node_scene('fx', ship_dir)
        kept = sum(len(d['doors']) for d in node['decks'])
        default = sum(len(d['doors']) for d in scene_fixture.build_scene_json(ship_dir)['decks'])
        self.assertEqual(kept, 0, output)
        self.assertEqual(default, 3)
        self.assertEqual(sum(len(d['doors']) for d in scene_fixture.build_scene_json(ship_dir, place_doors=True)['decks']),
                         kept)

    def test_the_default_mirror_equals_node_when_every_door_places(self):
        ship_dir = self.ship_copy('cronus', os.path.join(CRONUS, 'deckplan.yaml'), os.path.join(CRONUS, 'model.yaml'))
        node, _ = self.node_scene('cronus', ship_dir)
        mirror = scene_fixture.build_scene_json(ship_dir)
        for key in PARITY_KEYS:
            found = first_difference(mirror.get(key), node.get(key), f'$.{key}')
            self.assertIsNone(found, f'cronus: the default mirror differs from Node at {found}')

    def test_a_parity_run_writes_nothing_under_data(self):
        status = subprocess.run(['git', 'status', '--short', 'data'], cwd=_REPO_ROOT, capture_output=True, text=True)
        self.assertEqual(status.stdout, '', 'git status --short data must print nothing')
