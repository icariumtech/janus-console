"""
test_hull_profile.py - stdlib unittest coverage for tools/blender/hull_profile.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_hull_profile.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import contextlib
import io
import math
import os
import subprocess
import sys
import tempfile
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import hull_profile as hp


def deck(deck_id='deck_a', level=0, rooms=()):
    return {'id': deck_id, 'level': level, 'rooms': list(rooms)}


def rect_room(room_id='hold', x=10, y=0, w=10, h=30, chamfer=0, **extra):
    room = {'id': room_id, 'type': 'room', 'rects': [{'x': x, 'y': y, 'w': w, 'h': h, 'chamfer': chamfer}]}
    room.update(extra)
    return room


def one_deck_plan():
    """One deck at level 0 with a rect room x 10..20, y 0..30 (centre x 15, half width 5)."""
    return {'decks': [deck(rooms=[rect_room()])]}


def model_with(stations, **profile):
    prof = {'stations': stations}
    prof.update(profile)
    return {'hull_profile': prof}


def run_main(argv):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = hp.main(argv)
    return code, out.getvalue(), err.getvalue()


class ImportTests(unittest.TestCase):
    def test_imports_without_bpy_or_yaml(self):
        code = ("import sys; sys.modules['yaml'] = None; sys.modules['bpy'] = None; "
                f"sys.path.insert(0, {_BLENDER_DIR!r}); sys.path.insert(1, {_REPO_ROOT!r}); import hull_profile")
        proc = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)


class TracerFitTests(unittest.TestCase):
    def test_fitting_profile_derives_width(self):
        result = hp.solve_profile(one_deck_plan(), model_with([[0, -1, 5], [30, -1, 5]]))
        self.assertEqual(len(result.keys), 2)
        for y, half_width, zb, zt, forced in result.keys:
            self.assertGreaterEqual(half_width, 6)
            self.assertFalse(forced)
        self.assertEqual([k[0] for k in result.keys], [0, 30])
        self.assertEqual(result.xc, 15.0)
        self.assertEqual(result.chamfer, 0.3)
        self.assertEqual(result.margin, 1.0)

    def test_derived_width_follows_prototype_step_arithmetic(self):
        # need 5 + margin 1 = 6; the chamfered section only contains the floor corners at 6.78,
        # and the prototype grows in 0.1 steps, so the first width that fits is 6.8.
        result = hp.solve_profile(one_deck_plan(), model_with([[0, -1, 5], [30, -1, 5]]))
        self.assertAlmostEqual(result.keys[0][1], 6.8, places=6)

    def test_stations_are_sorted_by_y(self):
        result = hp.solve_profile(one_deck_plan(), model_with([[30, -1, 5], [0, -1, 5]]))
        self.assertEqual([k[0] for k in result.keys], [0, 30])


class TracerRefusalTests(unittest.TestCase):
    def solve_small(self):
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(one_deck_plan(), model_with([[0, 0, 1], [30, 0, 1]]))
        return ctx.exception

    def test_too_small_names_deck_room_side_and_deficit(self):
        exc = self.solve_small()
        top = [e for e in exc.errors if 'z_top' in e]
        self.assertTrue(top, exc.errors)
        for line in top:
            self.assertIn('deck_a', line)
            self.assertIn('hold', line)
            self.assertIn('1.720', line)
        bottom = [e for e in exc.errors if 'z_bottom' in e]
        self.assertTrue(bottom, exc.errors)
        for line in bottom:
            self.assertIn('0.880', line)
            self.assertIn('-0.880', line)

    def test_one_line_per_failing_side_per_station(self):
        exc = self.solve_small()
        self.assertEqual(len(exc.errors), 4)
        self.assertEqual(len([e for e in exc.errors if 'z_top' in e]), 2)
        self.assertEqual(len([e for e in exc.errors if 'z_bottom' in e]), 2)

    def test_error_text_states_the_requirement_not_a_repair(self):
        for line in self.solve_small().errors:
            self.assertIn('must reach', line)
            self.assertNotIn('grow', line.lower())
            self.assertNotIn('fix', line.lower())

    def test_message_joins_the_error_lines(self):
        exc = self.solve_small()
        self.assertEqual(str(exc), '\n'.join(exc.errors))

    def test_floor_top_follows_deck_level_and_spacing(self):
        # a deck at level 1 above a deck at level 0, spacing 3.2: floor top 3.32, so z_top must reach 5.92
        plan = {'decks': [deck('deck_low', 0, [rect_room('low')]), deck('deck_high', 1, [rect_room('high')])]}
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(plan, model_with([[0, -1, 5], [30, -1, 5]]))
        joined = '\n'.join(ctx.exception.errors)
        self.assertIn('deck_high', joined)
        self.assertIn('5.920', joined)


class TracerGuardTests(unittest.TestCase):
    def solve(self, stations, **profile):
        return hp.solve_profile(one_deck_plan(), model_with(stations, **profile))

    def test_non_finite_station_value_is_refused(self):
        for bad in (math.nan, math.inf, -math.inf):
            with self.assertRaises(hp.ProfileError):
                self.solve([[0, -1, 5], [bad, -1, 5]])

    def test_too_many_stations_is_refused(self):
        with self.assertRaises(hp.ProfileError):
            self.solve([[float(i), -1, 5] for i in range(201)])

    def test_huge_y_range_is_refused(self):
        with self.assertRaises(hp.ProfileError):
            self.solve([[0, -1, 5], [10001, -1, 5]])

    def test_needs_two_stations_with_distinct_y(self):
        with self.assertRaises(hp.ProfileError):
            self.solve([[0, -1, 5]])
        with self.assertRaises(hp.ProfileError):
            self.solve([[0, -1, 5], [0, -1, 5]])

    def test_a_station_must_be_a_list_of_numbers(self):
        for bad in ([0, -1], 'abc', [0, 'a', 5], [0, True, 5], None):
            with self.assertRaises(hp.ProfileError):
                self.solve([[0, -1, 5], bad])

    def test_missing_hull_profile_is_refused(self):
        with self.assertRaises(hp.ProfileError):
            hp.solve_profile(one_deck_plan(), {})

    def test_non_finite_deckplan_number_is_refused(self):
        plan = {'decks': [deck(rooms=[rect_room(x=math.nan)])]}
        with self.assertRaises(hp.ProfileError):
            hp.solve_profile(plan, model_with([[0, -1, 5], [30, -1, 5]]))


class TracerCliTests(unittest.TestCase):
    def write_ship(self, directory, stations, deckplan=True):
        import yaml
        if deckplan:
            with open(os.path.join(directory, 'deckplan.yaml'), 'w', encoding='utf-8') as f:
                yaml.safe_dump(one_deck_plan(), f)
        with open(os.path.join(directory, 'model.yaml'), 'w', encoding='utf-8') as f:
            yaml.safe_dump(model_with(stations), f)

    def test_check_fitting_ship_exits_0_and_prints_ok(self):
        with tempfile.TemporaryDirectory() as d:
            self.write_ship(d, [[0, -1, 5], [30, -1, 5]])
            code, out, err = run_main(['check', 'x', '--ship-dir', d])
        self.assertEqual(code, 0, err)
        self.assertTrue(out.startswith('OK'), out)

    def test_check_too_small_exits_1_with_errors_on_stderr(self):
        with tempfile.TemporaryDirectory() as d:
            self.write_ship(d, [[0, 0, 1], [30, 0, 1]])
            code, out, err = run_main(['check', 'x', '--ship-dir', d])
        self.assertEqual(code, 1)
        self.assertIn('1.720', err)
        self.assertNotIn('OK', out)

    def test_check_missing_deckplan_exits_2(self):
        with tempfile.TemporaryDirectory() as d:
            self.write_ship(d, [[0, -1, 5], [30, -1, 5]], deckplan=False)
            code, out, err = run_main(['check', 'x', '--ship-dir', d])
        self.assertEqual(code, 2)
        self.assertIn('deckplan.yaml', err)

    def test_check_refuses_an_unsafe_slug(self):
        code, out, err = run_main(['check', '../etc'])
        self.assertEqual(code, 2)

    def test_check_refuses_an_oversized_file(self):
        with tempfile.TemporaryDirectory() as d:
            self.write_ship(d, [[0, -1, 5], [30, -1, 5]])
            with open(os.path.join(d, 'deckplan.yaml'), 'w', encoding='utf-8') as f:
                f.write('# ' + 'x' * (hp.MAX_FILE_BYTES + 10) + '\n')
            code, out, err = run_main(['check', 'x', '--ship-dir', d])
        self.assertEqual(code, 2)

    def test_check_refuses_a_non_mapping_file(self):
        with tempfile.TemporaryDirectory() as d:
            self.write_ship(d, [[0, -1, 5], [30, -1, 5]])
            with open(os.path.join(d, 'model.yaml'), 'w', encoding='utf-8') as f:
                f.write('- just\n- a list\n')
            code, out, err = run_main(['check', 'x', '--ship-dir', d])
        self.assertEqual(code, 2)


if __name__ == '__main__':
    unittest.main()
