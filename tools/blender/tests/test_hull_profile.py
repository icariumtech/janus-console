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


def circle_room(room_id='dome', cx=15, cy=15, r=5):
    return {'id': room_id, 'circle': {'cx': cx, 'cy': cy, 'r': r}}


def polygon_room(room_id='wedge', polygon=((10, 0), (20, 0), (20, 30), (10, 30)), **extra):
    room = {'id': room_id, 'polygon': [list(p) for p in polygon]}
    room.update(extra)
    return room


def y_start(line):
    """The first y number in an error line (`y 4.000` or `y 4.000 to 6.400`)."""
    import re
    return float(re.search(r'\by (-?\d+\.\d+)', line).group(1))


class FloorTests(unittest.TestCase):
    def test_rect_circle_chamfered_rect_and_polygon_each_give_a_floor(self):
        plan = {'decks': [deck(rooms=[
            rect_room('plain'),
            rect_room('cut', chamfer=2),
            circle_room('dome'),
            polygon_room('wedge', holes=[[[12, 5], [14, 5], [14, 7]]]),
        ])]}
        floors = hp.floors_from_deckplan(plan)
        by_room = {f.room: f for f in floors}
        self.assertEqual(sorted(by_room), ['cut', 'dome', 'plain', 'wedge'])
        self.assertEqual(len(by_room['plain'].edges), 4)
        self.assertEqual(len(by_room['cut'].edges), 8)
        self.assertEqual(len(by_room['dome'].edges), 48)
        self.assertEqual(len(by_room['wedge'].edges), 4)   # holes are not read
        for f in floors:
            self.assertEqual(f.deck, 'deck_a')
            self.assertAlmostEqual(f.z_top, 0.12)

    def test_ignore_rooms_pattern_contributes_nothing(self):
        plan = {'decks': [deck(rooms=[rect_room('engine_pod_1'), rect_room('engine_pod_2'), rect_room('hold')])]}
        floors = hp.floors_from_deckplan(plan, ignore_rooms=['engine_pod_*'])
        self.assertEqual([f.room for f in floors], ['hold'])

    def test_room_with_no_shape_is_skipped(self):
        plan = {'decks': [deck(rooms=[{'id': 'ghost'}, rect_room('hold')])]}
        self.assertEqual([f.room for f in hp.floors_from_deckplan(plan)], ['hold'])

    def test_two_decks_with_spacing_3_5_put_the_upper_floor_top_at_3_62(self):
        plan = {'decks': [deck('deck_low', 1, [rect_room('low')]), deck('deck_high', 2, [rect_room('high')])]}
        tops = {f.deck: f.z_top for f in hp.floors_from_deckplan(plan, 3.5)}
        self.assertAlmostEqual(tops['deck_low'], 0.12)
        self.assertAlmostEqual(tops['deck_high'], 3.62)

    def test_a_deck_with_no_level_is_level_0(self):
        plan = {'decks': [{'id': 'flat', 'rooms': [rect_room('hold')]}, deck('up', 1, [rect_room('top')])]}
        tops = {f.deck: f.z_top for f in hp.floors_from_deckplan(plan, 3.2)}
        self.assertAlmostEqual(tops['flat'], 0.12)
        self.assertAlmostEqual(tops['up'], 3.32)

    def test_model_deck_spacing_drives_the_requirement(self):
        plan = {'decks': [deck('deck_low', 1, [rect_room('low')]), deck('deck_high', 2, [rect_room('high')])]}
        model = model_with([[0, -1, 6], [30, -1, 6]])
        model['deck_spacing'] = 3.5
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(plan, model)
        self.assertIn('6.220', '\n'.join(ctx.exception.errors))
        model['deck_spacing'] = 3.2   # spacing 3.2 would only need 5.92, so a 6.0 profile fits
        hp.solve_profile(plan, model)

    def test_circle_room_need_is_its_radius_plus_margin(self):
        plan = {'decks': [deck(rooms=[circle_room()])]}
        floors = hp.floors_from_deckplan(plan)
        need = hp.need_at(floors, 15.0, 1.0, hp.ROOM_CLEAR, 15.0)
        self.assertAlmostEqual(need[0], 6.0, places=6)
        self.assertAlmostEqual(need[1], 0.12 - 1.0)
        self.assertAlmostEqual(need[2], 0.12 + 2.6)
        self.assertIsNone(hp.need_at(floors, 40.0, 1.0, hp.ROOM_CLEAR, 15.0))


class DerivationTests(unittest.TestCase):
    def test_each_station_takes_the_width_of_its_own_half_span(self):
        plan = {'decks': [deck(rooms=[rect_room('narrow', x=10, y=0, w=10, h=10),
                                      rect_room('wide', x=5, y=20, w=20, h=10)])]}
        result = hp.solve_profile(plan, model_with([[0, -1, 5], [15, -1, 5], [30, -1, 5]]))
        self.assertEqual(result.xc, 15.0)
        self.assertAlmostEqual(result.keys[0][1], 6.8, places=6)
        self.assertGreater(result.keys[2][1], 11.0)
        self.assertGreater(result.keys[1][1], 11.0)   # its half-span 7.5..22.5 reaches the wide room

    def test_station_with_no_floor_tapers_from_the_nearest_floored_one(self):
        plan = one_deck_plan()
        result = hp.solve_profile(plan, model_with([[-20, 0, 3], [0, -1, 5], [30, -1, 5]]))
        # nearest floored station is y=0 at 6.8 over a 6 m height; this one is 3 m tall: half of 6.8
        self.assertAlmostEqual(result.keys[0][1], 3.4, places=6)

    def test_taper_never_goes_below_one_metre(self):
        result = hp.solve_profile(one_deck_plan(), model_with([[-20, 0, 0.5], [0, -1, 5], [30, -1, 5]]))
        self.assertEqual(result.keys[0][1], 1.0)

    def test_no_floors_at_all_gives_every_station_width_1(self):
        result = hp.solve_profile({'decks': []}, model_with([[0, 0, 3], [10, 0, 3], [20, 1, 2]]))
        self.assertEqual([k[1] for k in result.keys], [1.0, 1.0, 1.0])
        self.assertEqual(result.xc, 0.0)

    def test_ignored_rooms_do_not_widen_the_hull(self):
        plan = {'decks': [deck(rooms=[rect_room('hold'), rect_room('engine_pod_1', x=-40, w=5)])]}
        with_pod = hp.solve_profile(plan, model_with([[0, -1, 5], [30, -1, 5]]))
        ignored = hp.solve_profile(plan, model_with([[0, -1, 5], [30, -1, 5]], ignore_rooms=['engine_pod_*']))
        self.assertGreater(with_pod.keys[0][1], ignored.keys[0][1])
        self.assertAlmostEqual(ignored.keys[0][1], 6.8, places=6)
        self.assertEqual(ignored.xc, 15.0)


def wide_middle_plan():
    """A narrow hold the whole way plus a wide slab at y 13..14.5, right next to the first station."""
    return {'decks': [deck(rooms=[rect_room('hold', x=12, y=0, w=6, h=30),
                                  rect_room('wide', x=0, y=13, w=30, h=1.5)])]}


class PanelTests(unittest.TestCase):
    def test_flat_panel_widens_both_unforced_stations_together(self):
        plan = wide_middle_plan()
        result = hp.solve_profile(plan, model_with([[0, -1, 5], [30, -1, 5]]))
        floors = hp.floors_from_deckplan(plan)
        k0, k1 = result.keys
        # the second station's own half-span only needs the narrow hold (4.8), so the panel pushed it out
        self.assertGreater(k1[1], 4.8 + 1e-6)
        for i in range(61):
            y = i * 0.5
            n = hp.need_at(floors, y, result.margin, hp.ROOM_CLEAR, result.xc)
            if n is None:
                continue
            t = y / 30
            a, zb, zt = (k0[j] + (k1[j] - k0[j]) * t for j in (1, 2, 3))
            self.assertTrue(hp.fits(a, zb, zt, n, result.chamfer), f'y={y}')

    def test_flat_panel_with_a_forced_station_is_refused(self):
        plan = wide_middle_plan()
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(plan, model_with([[0, -1, 5], [30, -1, 5, 4.8]]))
        text = '\n'.join(ctx.exception.errors)
        self.assertIn('deck_a', text)
        self.assertIn('wide', text)
        self.assertIn('between stations', text)
        self.assertIn('forced', text)
        self.assertIn('half width', text)

    def test_panel_that_cannot_hold_a_floor_in_z_is_refused(self):
        # an upper room at y 3..4.9 needs z_top 5.92; station 0 has 6 and station 1 only 2.8, so the
        # flat panel between them drops below the need although each station's own half-span is fine
        plan = {'decks': [deck('deck_low', 0, [rect_room('hold')]),
                          deck('deck_high', 1, [rect_room('upper', y=3, h=1.9)])]}
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(plan, model_with([[0, -1, 6], [10, -1, 2.8], [30, -1, 6]]))
        lines = ctx.exception.errors
        self.assertEqual(len(lines), 1, lines)
        for word in ('deck_high', 'upper', 'z_top', 'between stations', 'must reach'):
            self.assertIn(word, lines[0])


class ForcedWidthTests(unittest.TestCase):
    def test_forced_width_that_is_wide_enough_passes_unchanged(self):
        result = hp.solve_profile(one_deck_plan(), model_with([[0, -1, 5, 7.0], [30, -1, 5, 7.0]]))
        self.assertEqual([k[1] for k in result.keys], [7.0, 7.0])
        self.assertEqual([k[4] for k in result.keys], [True, True])

    def test_forced_width_too_narrow_names_the_station_and_the_width_that_fits(self):
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(one_deck_plan(), model_with([[0, -1, 5, 3.0], [30, -1, 5, 7.0]]))
        lines = ctx.exception.errors
        self.assertEqual(len(lines), 1, lines)
        self.assertIn('station y 0.000', lines[0])
        self.assertIn('6.800', lines[0])
        self.assertIn('forced', lines[0])
        self.assertIn('deck_a', lines[0])
        self.assertIn('hold', lines[0])

    def test_forced_width_must_be_a_positive_number(self):
        for bad in (0, -2, math.nan, 'wide'):
            with self.assertRaises(hp.ProfileError):
                hp.solve_profile(one_deck_plan(), model_with([[0, -1, 5, bad], [30, -1, 5]]))

    def test_a_station_has_at_most_four_values(self):
        with self.assertRaises(hp.ProfileError):
            hp.solve_profile(one_deck_plan(), model_with([[0, -1, 5, 7, 8], [30, -1, 5]]))


class RefusalShapeTests(unittest.TestCase):
    def test_one_string_per_failing_station_sorted_by_y(self):
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(one_deck_plan(), model_with([[30, -1, 1], [0, -1, 1], [15, -1, 1]]))
        lines = ctx.exception.errors
        self.assertEqual(len(lines), 3, lines)
        starts = [y_start(line) for line in lines]
        self.assertEqual(starts, sorted(starts))
        self.assertEqual(starts[0], 0.0)

    def test_all_failures_are_collected_not_just_the_first(self):
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(one_deck_plan(), model_with([[0, 0, 1, 3.0], [15, 0, 1], [30, -1, 5, 3.0]]))
        text = '\n'.join(ctx.exception.errors)
        self.assertIn('z_top', text)
        self.assertIn('z_bottom', text)
        self.assertIn('forced', text)

    def test_authored_z_is_never_changed(self):
        result = hp.solve_profile(one_deck_plan(), model_with([[0, -1.5, 6], [30, -2, 7]]))
        self.assertEqual([(k[2], k[3]) for k in result.keys], [(-1.5, 6), (-2, 7)])

    def test_hull_that_ends_before_the_floors_is_refused(self):
        with self.assertRaises(hp.HullTooSmall) as ctx:
            hp.solve_profile(one_deck_plan(), model_with([[5, -1, 5], [25, -1, 5]]))
        lines = ctx.exception.errors
        self.assertEqual(len(lines), 2, lines)
        self.assertIn('first station', lines[0])
        self.assertIn('5.000', lines[0])
        self.assertIn('last station', lines[1])
        self.assertIn('hold', lines[0])

    def test_error_text_states_the_requirement_not_a_repair(self):
        for stations in ([[0, -1, 5], [30, -1, 5, 4.8]], [[0, 0, 1], [30, 0, 1]], [[5, -1, 5], [25, -1, 5]]):
            plan = wide_middle_plan()
            with self.assertRaises(hp.HullTooSmall) as ctx:
                hp.solve_profile(plan, model_with(stations))
            for line in ctx.exception.errors:
                self.assertNotIn('grow', line.lower())
                self.assertNotIn('fix', line.lower())


class SettingsTests(unittest.TestCase):
    def solve(self, **profile):
        return hp.solve_profile(one_deck_plan(), model_with([[0, -3, 8], [30, -3, 8]], **profile))

    def test_chamfer_and_margin_are_validated(self):
        for bad in ({'chamfer': -0.1}, {'chamfer': 1}, {'margin': -1}, {'margin': 1000}, {'margin': math.nan}):
            with self.assertRaises(hp.ProfileError):
                self.solve(**bad)

    def test_ignore_rooms_must_be_a_list_of_patterns(self):
        with self.assertRaises(hp.ProfileError):
            self.solve(ignore_rooms='engine_pod_*')
        with self.assertRaises(hp.ProfileError):
            self.solve(ignore_rooms=[3])

    def test_margin_changes_the_derived_width(self):
        wide = self.solve(margin=2.0)
        narrow = self.solve(margin=1.0)
        self.assertGreater(wide.keys[0][1], narrow.keys[0][1])
        self.assertEqual(wide.margin, 2.0)


def cylinder(**over):
    eng = {'name': 'port', 'kind': 'cylinder', 'x': 1, 'y': 2, 'radius': 1.5, 'length': 6}
    eng.update(over)
    return eng


def pod(**over):
    eng = {'name': 'fore_port', 'kind': 'pod', 'x': 4, 'y0': 44, 'y1': 81.5, 'z': -2.3, 'r': 6}
    eng.update(over)
    return eng


class EnginesTests(unittest.TestCase):
    def parse(self, *engines):
        return hp.parse_engines({'engines': list(engines)})

    def test_no_engines_key_is_an_empty_list(self):
        self.assertEqual(hp.parse_engines({}), [])
        self.assertEqual(hp.parse_engines({'engines': None}), [])

    def test_cylinder_is_normalised_with_default_z_and_no_nozzle(self):
        (eng,) = self.parse(cylinder())
        self.assertEqual(eng, {'kind': 'cylinder', 'name': 'port', 'x': 1.0, 'y': 2.0, 'z': 0.9,
                               'radius': 1.5, 'length': 6.0})
        self.assertNotIn('nozzle_y', eng)

    def test_cylinder_keeps_authored_z_and_nozzle(self):
        (eng,) = self.parse(cylinder(z=2, nozzle_y=-3.4))
        self.assertEqual(eng['z'], 2.0)
        self.assertEqual(eng['nozzle_y'], -3.4)

    def test_pod_without_ring(self):
        (eng,) = self.parse(pod())
        self.assertEqual(eng, {'kind': 'pod', 'name': 'fore_port', 'x': 4.0, 'y0': 44.0, 'y1': 81.5,
                               'z': -2.3, 'r': 6.0})

    def test_pod_ring_defaults_tube_to_0_6(self):
        (eng,) = self.parse(pod(ring={'y': 54, 'r': 9}))
        self.assertEqual(eng['ring'], {'y': 54.0, 'r': 9.0, 'tube': 0.6})
        (eng,) = self.parse(pod(ring={'y': 54, 'r': 9, 'tube': 0.7}))
        self.assertEqual(eng['ring']['tube'], 0.7)

    def test_order_and_mixed_kinds_are_kept(self):
        engines = self.parse(cylinder(name='a'), pod(name='b'), cylinder(name='c'))
        self.assertEqual([e['name'] for e in engines], ['a', 'b', 'c'])
        self.assertEqual([e['kind'] for e in engines], ['cylinder', 'pod', 'cylinder'])

    def test_missing_or_unknown_kind_is_refused_and_names_the_engine(self):
        bad = cylinder()
        del bad['kind']
        with self.assertRaises(hp.ProfileError) as ctx:
            self.parse(bad)
        self.assertIn('port', str(ctx.exception))
        self.assertIn('kind', str(ctx.exception))
        with self.assertRaises(hp.ProfileError) as ctx:
            self.parse(cylinder(kind='rocket'))
        self.assertIn('rocket', str(ctx.exception))

    def test_unnamed_engine_is_named_by_list_position(self):
        with self.assertRaises(hp.ProfileError) as ctx:
            self.parse(cylinder(name='ok'), {'kind': 'cylinder', 'x': 1, 'y': 2, 'radius': 1, 'length': 3})
        self.assertIn('engine 1', str(ctx.exception))

    def test_missing_required_field_is_refused_and_names_the_field(self):
        for field in ('name', 'x', 'y', 'radius', 'length'):
            bad = cylinder()
            del bad[field]
            with self.assertRaises(hp.ProfileError) as ctx:
                self.parse(bad)
            self.assertIn(field, str(ctx.exception))
        for field in ('name', 'x', 'y0', 'y1', 'z', 'r'):
            bad = pod()
            del bad[field]
            with self.assertRaises(hp.ProfileError) as ctx:
                self.parse(bad)
            self.assertIn(field, str(ctx.exception))

    def test_ring_needs_y_and_r(self):
        for ring in ({'r': 9}, {'y': 54}, 'round', {'y': 54, 'r': 9, 'tube': 0}):
            with self.assertRaises(hp.ProfileError):
                self.parse(pod(ring=ring))

    def test_non_finite_and_non_positive_numbers_are_refused(self):
        cases = [cylinder(x=math.nan), cylinder(y=math.inf), cylinder(radius=0), cylinder(radius=-1),
                 cylinder(length=0), cylinder(nozzle_y=math.nan), cylinder(x='7'), cylinder(x=True),
                 pod(r=0), pod(r=-2), pod(y0=math.nan), pod(y1=44), pod(ring={'y': 5, 'r': 0}),
                 cylinder(x=1e9)]
        for eng in cases:
            with self.assertRaises(hp.ProfileError, msg=repr(eng)):
                self.parse(eng)

    def test_unknown_field_is_refused(self):
        with self.assertRaises(hp.ProfileError) as ctx:
            self.parse(cylinder(nozle_y=3))
        self.assertIn('nozle_y', str(ctx.exception))
        with self.assertRaises(hp.ProfileError):
            self.parse(pod(radius=3))   # a cylinder field on a pod

    def test_names_are_limited_to_safe_characters_and_64_long(self):
        for name in ('a b', 'a/b', 'a.b', '', 'x' * 65, 7, None, 'caf\u00e9'):
            with self.assertRaises(hp.ProfileError, msg=repr(name)):
                self.parse(cylinder(name=name))
        for name in ('x' * 64, 'A_b-9'):
            self.parse(cylinder(name=name))

    def test_duplicate_names_are_refused(self):
        with self.assertRaises(hp.ProfileError) as ctx:
            self.parse(cylinder(name='same'), pod(name='same'))
        self.assertIn('same', str(ctx.exception))

    def test_engines_must_be_a_list_of_mappings_and_not_too_many(self):
        for bad in ({'engines': 'port'}, {'engines': {'name': 'port'}}, {'engines': ['port']}):
            with self.assertRaises(hp.ProfileError):
                hp.parse_engines(bad)
        with self.assertRaises(hp.ProfileError):
            self.parse(*[cylinder(name=f'e{i}') for i in range(hp.MAX_ENGINES + 1)])

    def test_legacy_nacelles_key_is_refused_with_migration_advice(self):
        with self.assertRaises(hp.ProfileError) as ctx:
            hp.parse_engines({'nacelles': [{'name': 'fore_port', 'x': 4, 'y0': 44, 'y1': 81.5, 'z': -2.3, 'r': 6}]})
        text = str(ctx.exception)
        self.assertIn('nacelles', text)
        self.assertIn('engines', text)
        self.assertIn('kind: pod', text)
        with self.assertRaises(hp.ProfileError):
            hp.parse_engines({'nacelles': []})
        with self.assertRaises(hp.ProfileError):
            hp.parse_engines({'engines': [cylinder()], 'nacelles': None})


class EnginesCliTests(unittest.TestCase):
    def check(self, model, deckplan=True):
        import yaml
        with tempfile.TemporaryDirectory() as d:
            if deckplan:
                with open(os.path.join(d, 'deckplan.yaml'), 'w', encoding='utf-8') as f:
                    yaml.safe_dump(one_deck_plan(), f)
            if model is not None:
                with open(os.path.join(d, 'model.yaml'), 'w', encoding='utf-8') as f:
                    yaml.safe_dump(model, f)
            return run_main(['check', 'x', '--ship-dir', d])

    def test_legacy_nacelles_ship_exits_2_with_migration_advice(self):
        code, out, err = self.check({'nacelles': [pod()]})
        self.assertEqual(code, 2)
        self.assertIn('engines', err)
        self.assertNotIn('OK', out)

    def test_ship_with_neither_engines_nor_profile_exits_0(self):
        code, out, err = self.check({'deck_spacing': 3.5})
        self.assertEqual(code, 0, err)
        self.assertTrue(out.startswith('OK x: no hull_profile'), out)

    def test_ship_with_no_model_file_exits_0(self):
        code, out, err = self.check(None)
        self.assertEqual(code, 0, err)

    def test_ship_with_engines_and_no_profile_exits_0(self):
        code, out, err = self.check({'engines': [cylinder(), pod()]})
        self.assertEqual(code, 0, err)
        self.assertIn('2 engines', out)

    def test_engines_without_kind_exit_2(self):
        bad = cylinder()
        del bad['kind']
        code, out, err = self.check({'engines': [bad]})
        self.assertEqual(code, 2)
        self.assertIn('kind', err)

    def test_engines_are_checked_together_with_a_fitting_profile(self):
        code, out, err = self.check({'engines': [cylinder()], 'hull_profile': {'stations': [[0, -1, 5], [30, -1, 5]]}})
        self.assertEqual(code, 0, err)
        self.assertIn('hull profile fits', out)

    def test_a_directory_with_no_deckplan_exits_2(self):
        code, out, err = self.check({'engines': [cylinder()]}, deckplan=False)
        self.assertEqual(code, 2)

    def test_an_unknown_ship_exits_2(self):
        code, out, err = run_main(['check', 'no_such_ship'])
        self.assertEqual(code, 2)
        self.assertIn('deckplan.yaml', err)


if __name__ == '__main__':
    unittest.main()
