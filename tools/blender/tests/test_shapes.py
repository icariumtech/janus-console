"""
test_shapes.py - stdlib unittest coverage for tools/blender/shapes.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_shapes.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import math
import os
import sys
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import shapes

RECT = {'x': 2.0, 'y': 3.0, 'w': 4.0, 'h': 5.0, 'chamfer': 0}


def raw_of(loop, holes=()):
    return {'outers': [loop], 'holes': list(holes)}


def rotated(loop, k):
    return loop[k:] + loop[:k]


def moved(loop, dx, dy):
    return [(x + dx, y + dy) for x, y in loop]


class QuantiseTests(unittest.TestCase):
    def test_rounds_to_three_decimals(self):
        self.assertEqual(shapes.quantise(24.0004), 24.0)
        self.assertEqual(shapes.quantise(1.23456), 1.235)

    def test_never_negative_zero(self):
        self.assertEqual(math.copysign(1.0, shapes.quantise(-0.0004)), 1.0)
        self.assertEqual(math.copysign(1.0, shapes.quantise(-0.0)), 1.0)

    def test_format_number_has_no_trailing_zeros(self):
        self.assertEqual(shapes.format_number(24), '24')
        self.assertEqual(shapes.format_number(24.5), '24.5')
        self.assertEqual(shapes.format_number(24.125), '24.125')
        self.assertEqual(shapes.format_number(24.0004), '24')

    def test_format_number_has_no_negative_zero(self):
        self.assertEqual(shapes.format_number(-0.0004), '0')


class RectLoopTests(unittest.TestCase):
    def test_plain_rect_gives_four_grid_points(self):
        self.assertEqual(shapes.rect_loop(RECT), [(2, 3), (6, 3), (6, 8), (2, 8)])

    def test_missing_chamfer_key_is_plain(self):
        r = {'x': 0, 'y': 0, 'w': 2, 'h': 2}
        self.assertEqual(len(shapes.rect_loop(r)), 4)

    def test_circle_segments_unchanged(self):
        self.assertEqual(shapes.CIRCLE_SEGS, 48)

    def test_clean_loop_drops_closing_and_duplicate_points(self):
        loop = [(0, 0), (0, 0), (1, 0), (1, 1), (0, 0)]
        self.assertEqual(shapes.clean_loop(loop), [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0)])

    def test_loops_for_rect_is_the_rect_loop(self):
        raw = shapes.loops_for('rect', RECT)
        self.assertEqual(raw['outers'], [shapes.rect_loop(RECT)])
        self.assertEqual(raw['holes'], [])


class PlainRectRoundTripTests(unittest.TestCase):
    def test_unchanged_loop_comes_back_equal(self):
        loop = shapes.rect_loop(RECT)
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertTrue(shapes.same_values('rect', result.values, RECT))

    def test_any_start_vertex(self):
        loop = shapes.rect_loop(RECT)
        for k in range(4):
            with self.subTest(start=k):
                result = shapes.values_from_raw('rect', RECT, raw_of(rotated(loop, k)))
                self.assertEqual(result.kind, 'rect')
                self.assertTrue(shapes.same_values('rect', result.values, RECT))

    def test_reversed_loop(self):
        loop = list(reversed(shapes.rect_loop(RECT)))
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertTrue(shapes.same_values('rect', result.values, RECT))

    def test_rotated_start_and_reversed(self):
        loop = rotated(list(reversed(shapes.rect_loop(RECT))), 2)
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertTrue(shapes.same_values('rect', result.values, RECT))

    def test_moved_rect_keeps_size(self):
        loop = moved(shapes.rect_loop(RECT), 1, 2)
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertEqual(result.values['x'], 3.0)
        self.assertEqual(result.values['y'], 5.0)
        self.assertEqual(result.values['w'], 4.0)
        self.assertEqual(result.values['h'], 5.0)

    def test_resized_rect(self):
        loop = shapes.rect_loop({'x': 1, 'y': 1, 'w': 10, 'h': 7, 'chamfer': 0})
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertEqual((result.values['x'], result.values['y'],
                          result.values['w'], result.values['h']), (1.0, 1.0, 10.0, 7.0))
        self.assertEqual(result.values['chamfer'], 0)

    def test_noisy_loop_within_tolerance_is_quantised(self):
        loop = [(2.0004, 3.0), (6.0, 3.0004), (6.0, 8.0), (2.0, 8.0004)]
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertTrue(shapes.same_values('rect', result.values, RECT))

    def test_forward_then_inverse_returns_the_same_shape(self):
        result = shapes.values_from_raw('rect', RECT, shapes.loops_for('rect', RECT))
        self.assertEqual(result.kind, 'rect')
        self.assertTrue(shapes.same_values('rect', result.values, RECT))


class SameValuesTests(unittest.TestCase):
    def test_equal_after_quantisation(self):
        self.assertTrue(shapes.same_values('rect', RECT, dict(RECT, x=2.0004)))

    def test_any_field_difference_is_a_change(self):
        for field in ('x', 'y', 'w', 'h', 'chamfer'):
            with self.subTest(field=field):
                self.assertFalse(shapes.same_values('rect', RECT, dict(RECT, **{field: RECT[field] + 0.01})))

    def test_missing_chamfer_equals_zero(self):
        base = {'x': 2.0, 'y': 3.0, 'w': 4.0, 'h': 5.0}
        self.assertTrue(shapes.same_values('rect', base, RECT))


class LoopGuardTests(unittest.TestCase):
    def test_non_finite_coordinate_is_refused(self):
        loop = [(0, 0), (4, 0), (float('nan'), 3), (0, 3)]
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('rect', RECT, raw_of(loop))
        loop = [(0, 0), (4, 0), (float('inf'), 3), (0, 3)]
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('rect', RECT, raw_of(loop))

    def test_fewer_than_three_points_is_refused(self):
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('rect', RECT, raw_of([(0, 0), (4, 0)]))

    def test_more_than_ten_thousand_points_is_refused(self):
        loop = [(math.cos(i / 10001.0 * 2 * math.pi) * 50, math.sin(i / 10001.0 * 2 * math.pi) * 50)
                for i in range(10001)]
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('rect', RECT, raw_of(loop))

    def test_refusal_says_what_to_do(self):
        with self.assertRaises(shapes.ShapeError) as cm:
            shapes.values_from_raw('rect', RECT, raw_of([(0, 0), (4, 0)]))
        self.assertGreater(len(str(cm.exception)), 20)


CHAMFERED = {'x': 2.0, 'y': 3.0, 'w': 8.0, 'h': 6.0, 'chamfer': 1.0}
CIRCLE = {'cx': 10.0, 'cy': 20.0, 'r': 3.0}
SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]]
POLY = {'polygon': [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]], 'holes': []}
POLY_HOLES = {
    'polygon': [[0, 0], [20, 0], [20, 20], [0, 20]],
    'holes': [[[2, 2], [4, 2], [4, 4], [2, 4]], [[10, 10], [12, 10], [12, 12], [10, 12]]],
}
HULL = {'polygon': [[0, 0], [10, 0], [10, 6], [0, 6]]}


def scaled(loop, sx, sy):
    return [(x * sx, y * sy) for x, y in loop]


def as_lists(loop):
    return [[x, y] for x, y in loop]


class ChamferedRectTests(unittest.TestCase):
    def test_unchanged_returns_the_baseline_values(self):
        result = shapes.values_from_raw('rect', CHAMFERED, raw_of(shapes.rect_loop(CHAMFERED)))
        self.assertEqual(result, shapes.Shape('rect', CHAMFERED))

    def test_unchanged_in_another_start_and_direction(self):
        loop = rotated(list(reversed(shapes.rect_loop(CHAMFERED))), 3)
        result = shapes.values_from_raw('rect', CHAMFERED, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertTrue(shapes.same_values('rect', result.values, CHAMFERED))

    def test_uniform_scale_stays_a_rect_with_the_scaled_chamfer(self):
        loop = scaled(shapes.rect_loop(CHAMFERED), 2, 2)
        result = shapes.values_from_raw('rect', CHAMFERED, raw_of(loop))
        self.assertEqual(result.kind, 'rect')
        self.assertEqual(result.values, {'x': 4.0, 'y': 6.0, 'w': 16.0, 'h': 12.0, 'chamfer': 2.0})

    def test_larger_chamfer_stays_a_rect(self):
        bigger = dict(CHAMFERED, chamfer=2.0)
        result = shapes.values_from_raw('rect', CHAMFERED, raw_of(shapes.rect_loop(bigger)))
        self.assertEqual(result.kind, 'rect')
        self.assertEqual(result.values['chamfer'], 2.0)

    def test_plain_rect_given_chamfered_corners_stays_a_rect(self):
        chamfered = dict(RECT, chamfer=1.5)
        result = shapes.values_from_raw('rect', RECT, raw_of(shapes.rect_loop(chamfered)))
        self.assertEqual(result.kind, 'rect')
        self.assertEqual(result.values['chamfer'], 1.5)
        self.assertEqual(result.values['w'], 4.0)

    def test_non_uniform_scale_becomes_a_polygon_with_eight_vertices(self):
        loop = scaled(shapes.rect_loop(CHAMFERED), 2, 1)
        result = shapes.values_from_raw('rect', CHAMFERED, raw_of(loop))
        self.assertEqual(result.kind, 'polygon')
        self.assertEqual(len(result.values['polygon']), 8)
        self.assertEqual(result.values['holes'], [])

    def test_moved_single_vertex_becomes_a_polygon(self):
        loop = [(2, 3), (6, 3), (7, 9), (2, 8)]
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.kind, 'polygon')
        self.assertEqual(result.values['polygon'], [[2, 3], [6, 3], [7, 9], [2, 8]])

    def test_polygon_takes_the_orientation_and_start_of_the_old_outline(self):
        loop = rotated(list(reversed([(2, 3), (6, 3), (7, 9), (2, 8)])), 1)
        result = shapes.values_from_raw('rect', RECT, raw_of(loop))
        self.assertEqual(result.values['polygon'], [[2, 3], [6, 3], [7, 9], [2, 8]])

    def test_rect_given_a_hole_becomes_a_polygon_with_one_hole(self):
        hole = [(5, 6), (5, 4), (3, 4), (3, 6)]
        result = shapes.values_from_raw('rect', RECT, raw_of(shapes.rect_loop(RECT), [hole]))
        self.assertEqual(result.kind, 'polygon')
        self.assertEqual(result.values['polygon'], [[2, 3], [6, 3], [6, 8], [2, 8]])
        self.assertEqual(result.values['holes'], [[[3, 4], [5, 4], [5, 6], [3, 6]]])

    def test_triangle_becomes_a_polygon(self):
        result = shapes.values_from_raw('rect', RECT, raw_of([(2, 3), (6, 3), (2, 8)]))
        self.assertEqual(result.kind, 'polygon')
        self.assertEqual(len(result.values['polygon']), 3)


class CircleTests(unittest.TestCase):
    def test_unchanged_returns_the_baseline(self):
        result = shapes.values_from_raw('circle', CIRCLE, raw_of(shapes.circle_loop(CIRCLE)))
        self.assertEqual(result, shapes.Shape('circle', CIRCLE))

    def test_translate_gives_exact_centre(self):
        loop = moved(shapes.circle_loop(CIRCLE), 1, -2)
        result = shapes.values_from_raw('circle', CIRCLE, raw_of(loop))
        self.assertEqual(result, shapes.Shape('circle', {'cx': 11.0, 'cy': 18.0, 'r': 3.0}))

    def test_uniform_scale_gives_exact_radius(self):
        loop = scaled(shapes.circle_loop(CIRCLE), 2, 2)
        result = shapes.values_from_raw('circle', CIRCLE, raw_of(loop))
        self.assertEqual(result, shapes.Shape('circle', {'cx': 20.0, 'cy': 40.0, 'r': 6.0}))

    def test_non_uniform_scale_becomes_a_polygon_with_48_vertices(self):
        loop = scaled(shapes.circle_loop(CIRCLE), 2, 1)
        result = shapes.values_from_raw('circle', CIRCLE, raw_of(loop))
        self.assertEqual(result.kind, 'polygon')
        self.assertEqual(len(result.values['polygon']), 48)

    def test_moved_vertex_becomes_a_polygon(self):
        loop = shapes.circle_loop(CIRCLE)
        loop[5] = (loop[5][0] + 0.5, loop[5][1])
        result = shapes.values_from_raw('circle', CIRCLE, raw_of(loop))
        self.assertEqual(result.kind, 'polygon')


class LoopHelperTests(unittest.TestCase):
    def test_equivalent_ignores_start_direction_and_collinear_points(self):
        a = [(0, 0), (5, 0), (10, 0), (10, 10), (0, 10)]
        b = [(10, 10), (10, 0), (0, 0), (0, 10)]
        self.assertTrue(shapes.loops_equivalent(a, b, shapes.LOOP_TOL))
        self.assertTrue(shapes.loops_equivalent(a, rotated(a, 2), shapes.LOOP_TOL))

    def test_different_loops_are_not_equivalent(self):
        a = [(0, 0), (10, 0), (10, 10), (0, 10)]
        b = [(0, 0), (10, 0), (10, 11), (0, 10)]
        self.assertFalse(shapes.loops_equivalent(a, b, shapes.LOOP_TOL))
        self.assertFalse(shapes.loops_equivalent(a, a[:3], shapes.LOOP_TOL))

    def test_align_loop_flips_and_rotates_to_the_baseline(self):
        base = [(0, 0), (10, 0), (10, 10), (0, 10)]
        got = shapes.align_loop(rotated(list(reversed(base)), 2), base)
        self.assertEqual(got, [[0, 0], [10, 0], [10, 10], [0, 10]])

    def test_align_loop_quantises(self):
        base = [(0, 0), (10, 0), (10, 10), (0, 10)]
        got = shapes.align_loop([(0.0004, 0), (10, 0), (10.0004, 10), (0, 10)], base)
        self.assertEqual(got, [[0, 0], [10, 0], [10, 10], [0, 10]])


class PolygonRoomTests(unittest.TestCase):
    def test_unchanged_loop_without_the_collinear_vertex_returns_the_baseline(self):
        loop = [(0, 0), (10, 0), (10, 10), (0, 10)]
        result = shapes.values_from_raw('polygon', POLY, raw_of(loop))
        self.assertEqual(result, shapes.Shape('polygon', POLY))
        self.assertTrue(shapes.same_values('polygon', result.values, POLY))

    def test_unchanged_loop_in_another_start_and_direction(self):
        loop = rotated(list(reversed([(0, 0), (10, 0), (10, 10), (0, 10)])), 2)
        result = shapes.values_from_raw('polygon', POLY, raw_of(loop))
        self.assertEqual(result.values, POLY)

    def test_moved_vertex_is_aligned_to_the_baseline(self):
        loop = rotated(list(reversed([(0, 0), (10, 0), (12, 11), (0, 10)])), 1)
        result = shapes.values_from_raw('polygon', {'polygon': SQUARE, 'holes': []}, raw_of(loop))
        self.assertEqual(result.kind, 'polygon')
        self.assertEqual(result.values['polygon'], [[0, 0], [10, 0], [12, 11], [0, 10]])

    def test_added_vertex_changes_the_list_length(self):
        loop = [(0, 0), (10, 0), (12, 5), (10, 10), (0, 10)]
        result = shapes.values_from_raw('polygon', {'polygon': SQUARE, 'holes': []}, raw_of(loop))
        self.assertEqual(len(result.values['polygon']), 5)

    def test_polygon_stays_a_polygon_when_drawn_as_a_rectangle(self):
        loop = shapes.rect_loop({'x': 0, 'y': 0, 'w': 10, 'h': 10, 'chamfer': 0})
        result = shapes.values_from_raw('polygon', {'polygon': [[0, 0], [10, 0], [12, 12], [0, 10]], 'holes': []},
                                        raw_of(loop))
        self.assertEqual(result.kind, 'polygon')

    def test_unchanged_holes_return_the_baseline(self):
        raw = shapes.loops_for('polygon', POLY_HOLES)
        result = shapes.values_from_raw('polygon', POLY_HOLES, raw)
        self.assertEqual(result, shapes.Shape('polygon', POLY_HOLES))

    def test_moved_hole_keeps_the_baseline_order_and_start(self):
        raw = shapes.loops_for('polygon', POLY_HOLES)
        h1 = rotated(list(reversed([(10, 10), (12, 10), (12, 12), (10, 12)])), 1)
        h0 = [(3, 2), (5, 2), (5, 4), (3, 4)]
        raw = {'outers': raw['outers'], 'holes': [h1, h0]}
        result = shapes.values_from_raw('polygon', POLY_HOLES, raw)
        self.assertEqual(result.values['polygon'], POLY_HOLES['polygon'])
        self.assertEqual(result.values['holes'], [[[3, 2], [5, 2], [5, 4], [3, 4]],
                                                  [[10, 10], [12, 10], [12, 12], [10, 12]]])

    def test_added_hole_is_appended(self):
        raw = shapes.loops_for('polygon', POLY_HOLES)
        extra = [(15, 16), (15, 15), (17, 15), (17, 16)]
        raw = {'outers': raw['outers'], 'holes': raw['holes'] + [extra]}
        result = shapes.values_from_raw('polygon', POLY_HOLES, raw)
        self.assertEqual(len(result.values['holes']), 3)
        self.assertEqual(result.values['holes'][:2], POLY_HOLES['holes'])
        self.assertEqual(result.values['holes'][2], [[15, 15], [17, 15], [17, 16], [15, 16]])

    def test_removed_hole_is_dropped(self):
        raw = shapes.loops_for('polygon', POLY_HOLES)
        raw = {'outers': raw['outers'], 'holes': [raw['holes'][1]]}
        result = shapes.values_from_raw('polygon', POLY_HOLES, raw)
        self.assertEqual(result.values['holes'], [POLY_HOLES['holes'][1]])

    def test_hole_only_change_keeps_the_baseline_outline(self):
        raw = shapes.loops_for('polygon', POLY_HOLES)
        raw = {'outers': [rotated(raw['outers'][0], 2)], 'holes': [[(2, 2), (6, 2), (6, 4), (2, 4)], raw['holes'][1]]}
        result = shapes.values_from_raw('polygon', POLY_HOLES, raw)
        self.assertEqual(result.values['polygon'], POLY_HOLES['polygon'])
        self.assertEqual(result.values['holes'][0], [[2, 2], [6, 2], [6, 4], [2, 4]])

    def test_zero_outer_loops_say_the_floor_face_is_missing(self):
        with self.assertRaises(shapes.ShapeError) as cm:
            shapes.values_from_raw('polygon', POLY, {'outers': [], 'holes': []})
        self.assertIn('floor', str(cm.exception))

    def test_two_outer_loops_say_to_add_a_room_in_the_yaml(self):
        two = {'outers': [[(0, 0), (4, 0), (4, 4), (0, 4)], [(10, 0), (14, 0), (14, 4), (10, 4)]], 'holes': []}
        for kind, base in (('polygon', POLY), ('rect', RECT), ('circle', CIRCLE)):
            with self.subTest(kind=kind):
                with self.assertRaises(shapes.ShapeError) as cm:
                    shapes.values_from_raw(kind, base, two)
                self.assertIn('deckplan.yaml', str(cm.exception))

    def test_loop_guards_apply_to_polygons_and_holes(self):
        good = [(0, 0), (10, 0), (10, 10), (0, 10)]
        bad_loops = [[(0, 0), (1, 0)], [(0, 0), (1, 0), (float('nan'), 1)],
                     [(i, i % 7) for i in range(10001)]]
        for bad in bad_loops:
            with self.subTest(n=len(bad)):
                with self.assertRaises(shapes.ShapeError):
                    shapes.values_from_raw('polygon', POLY, raw_of(bad))
                with self.assertRaises(shapes.ShapeError):
                    shapes.values_from_raw('polygon', POLY, raw_of(good, [bad]))


class HullPolygonTests(unittest.TestCase):
    def test_unchanged_returns_the_baseline(self):
        result = shapes.values_from_raw('hull_polygon', HULL, shapes.loops_for('hull_polygon', HULL))
        self.assertEqual(result, shapes.Shape('hull_polygon', HULL))

    def test_moved_vertex_is_aligned_and_keeps_the_kind(self):
        loop = rotated(list(reversed([(0, 0), (10, 0), (12, 6), (0, 6)])), 2)
        result = shapes.values_from_raw('hull_polygon', HULL, raw_of(loop))
        self.assertEqual(result.kind, 'hull_polygon')
        self.assertEqual(result.values, {'polygon': [[0, 0], [10, 0], [12, 6], [0, 6]]})

    def test_a_hole_loop_is_refused_with_an_instruction(self):
        hole = [(2, 2), (4, 2), (4, 4), (2, 4)]
        with self.assertRaises(shapes.ShapeError) as cm:
            shapes.values_from_raw('hull_polygon', HULL, raw_of(shapes.rect_loop({'x': 0, 'y': 0, 'w': 10, 'h': 6}), [hole]))
        self.assertIn('hole', str(cm.exception))


class RoundTripPropertyTests(unittest.TestCase):
    SAMPLES = [
        ('rect', {'x': 0.0, 'y': 0.0, 'w': 1.0, 'h': 1.0, 'chamfer': 0}),
        ('rect', {'x': 12.5, 'y': -3.25, 'w': 7.125, 'h': 2.0, 'chamfer': 0}),
        ('rect', {'x': 2.0, 'y': 3.0, 'w': 8.0, 'h': 6.0, 'chamfer': 1.0}),
        ('rect', {'x': 2.0, 'y': 3.0, 'w': 8.0, 'h': 6.0}),
        ('circle', {'cx': 10.0, 'cy': 20.0, 'r': 3.0}),
        ('circle', {'cx': -4.5, 'cy': 0.0, 'r': 0.75}),
        ('polygon', POLY),
        ('polygon', POLY_HOLES),
        ('polygon', {'polygon': [[0, 0], [8, 0], [8, 3], [4, 3], [4, 8], [0, 8]], 'holes': []}),
        ('hull_polygon', HULL),
        ('hull_polygon', {'polygon': [[0, 0], [4, 0], [6, 3], [4, 6], [0, 6]]}),
    ]

    def test_every_kind_round_trips_to_the_same_values(self):
        for kind, values in self.SAMPLES:
            with self.subTest(kind=kind, values=values):
                result = shapes.values_from_raw(kind, values, shapes.loops_for(kind, values))
                self.assertEqual(result, shapes.Shape(kind, values))
                self.assertTrue(shapes.same_values(kind, result.values, values))


DOOR = {'x': 10.0, 'y': 4.0, 'angle': 90.0, 'width': 1.5}


def door_raw(x, y, angle_deg, width):
    a = math.radians(angle_deg)
    return {'x': x, 'y': y, 'xaxis': [math.cos(a), math.sin(a)], 'width': width}


class DoorTests(unittest.TestCase):
    def test_unmoved_door_returns_the_baseline(self):
        result = shapes.values_from_raw('door', DOOR, door_raw(10, 4, 90, 1.5))
        self.assertEqual(result, shapes.Shape('door', DOOR))

    def test_moved_door_changes_only_x(self):
        result = shapes.values_from_raw('door', DOOR, door_raw(11, 4, 90, 1.5))
        self.assertEqual(result, shapes.Shape('door', {'x': 11.0, 'y': 4.0, 'angle': 90.0, 'width': 1.5}))

    def test_angle_is_read_from_the_grid_x_axis(self):
        raw = {'x': 0, 'y': 0, 'xaxis': [1, 1], 'width': 1}
        result = shapes.values_from_raw('door', {'x': 0, 'y': 0, 'angle': 0, 'width': 1}, raw)
        self.assertEqual(result.values['angle'], 45.0)

    def test_angle_360_against_computed_0_is_no_change(self):
        base = {'x': 1.0, 'y': 2.0, 'angle': 360, 'width': 1}
        result = shapes.values_from_raw('door', base, door_raw(1, 2, 0, 1))
        self.assertTrue(shapes.same_values('door', result.values, base))

    def test_angle_minus_90_against_computed_270_is_no_change(self):
        base = {'x': 1.0, 'y': 2.0, 'angle': -90, 'width': 1}
        result = shapes.values_from_raw('door', base, door_raw(1, 2, -90, 1))
        self.assertTrue(shapes.same_values('door', result.values, base))
        self.assertEqual(result.values, base)

    def test_zero_and_one_eighty_are_different(self):
        self.assertFalse(shapes.same_values('door', {'x': 0, 'y': 0, 'angle': 0, 'width': 1},
                                            {'x': 0, 'y': 0, 'angle': 180, 'width': 1}))

    def test_a_tiny_negative_angle_normalises_to_zero(self):
        base = {'x': 0.0, 'y': 0.0, 'angle': 10.0, 'width': 1}
        raw = {'x': 0, 'y': 0, 'xaxis': [1, -1e-8], 'width': 1}
        result = shapes.values_from_raw('door', base, raw)
        self.assertEqual(result.values['angle'], 0.0)

    def test_new_width_is_returned_quantised(self):
        result = shapes.values_from_raw('door', DOOR, door_raw(10, 4, 90, 2.2504))
        self.assertEqual(result.kind, 'door')
        self.assertEqual(result.values['width'], 2.25)

    def test_missing_width_key_against_width_one_is_no_change(self):
        base = {'x': 10.0, 'y': 4.0, 'angle': 90.0}
        result = shapes.values_from_raw('door', base, door_raw(10, 4, 90, 1))
        self.assertTrue(shapes.same_values('door', result.values, base))

    def test_zero_length_axis_is_refused(self):
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('door', DOOR, {'x': 10, 'y': 4, 'xaxis': [0, 0], 'width': 1})

    def test_non_finite_door_values_are_refused(self):
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('door', DOOR, {'x': float('nan'), 'y': 4, 'xaxis': [1, 0], 'width': 1})
        with self.assertRaises(shapes.ShapeError):
            shapes.values_from_raw('door', DOOR, {'x': 1, 'y': 4, 'xaxis': [1, 0], 'width': float('inf')})

    def test_a_door_has_no_outline_loop(self):
        with self.assertRaises(shapes.ShapeError) as cm:
            shapes.loops_for('door', DOOR)
        self.assertIn('no outline', str(cm.exception))

    def test_round_trip(self):
        for angle in (0, 45, 90, 180, 270, 359):
            base = {'x': 3.5, 'y': -1.25, 'angle': float(angle), 'width': 1.0}
            with self.subTest(angle=angle):
                result = shapes.values_from_raw('door', base, door_raw(3.5, -1.25, angle, 1.0))
                self.assertTrue(shapes.same_values('door', result.values, base))


class ChangedFieldsTests(unittest.TestCase):
    def test_moved_door(self):
        self.assertEqual(shapes.changed_fields('door', DOOR, dict(DOOR, x=11.0, y=5.0)), ['x', 'y'])

    def test_rect_moved_and_widened(self):
        self.assertEqual(shapes.changed_fields('rect', RECT, dict(RECT, x=3.0, w=6.0)), ['x', 'w'])

    def test_rect_chamfer_only(self):
        self.assertEqual(shapes.changed_fields('rect', RECT, dict(RECT, chamfer=1.0)), ['chamfer'])

    def test_circle_radius_only(self):
        self.assertEqual(shapes.changed_fields('circle', CIRCLE, dict(CIRCLE, r=4.0)), ['r'])

    def test_reshaped_polygon(self):
        new = {'polygon': [[0, 0], [10, 0], [12, 10], [0, 10]], 'holes': []}
        self.assertEqual(shapes.changed_fields('polygon', {'polygon': SQUARE, 'holes': []}, new), ['polygon'])

    def test_changed_holes_only(self):
        new = dict(POLY_HOLES, holes=[POLY_HOLES['holes'][0]])
        self.assertEqual(shapes.changed_fields('polygon', POLY_HOLES, new), ['holes'])

    def test_collinear_only_difference_is_not_a_change(self):
        plain = {'polygon': [[0, 0], [10, 0], [10, 10], [0, 10]], 'holes': []}
        self.assertEqual(shapes.changed_fields('polygon', POLY, plain), [])

    def test_hull_polygon(self):
        new = {'polygon': [[0, 0], [10, 0], [10, 7], [0, 6]]}
        self.assertEqual(shapes.changed_fields('hull_polygon', HULL, new), ['polygon'])
        self.assertEqual(shapes.changed_fields('hull_polygon', HULL, HULL), [])

    def test_no_change_is_an_empty_list(self):
        self.assertEqual(shapes.changed_fields('rect', RECT, dict(RECT)), [])

    def test_shape_fields_reports_a_kind_change_as_shape(self):
        poly = shapes.Shape('polygon', {'polygon': [[2, 3], [6, 3], [7, 9], [2, 8]], 'holes': []})
        self.assertEqual(shapes.shape_fields('rect', RECT, poly), ['shape'])

    def test_shape_fields_lists_changed_fields_for_the_same_kind(self):
        self.assertEqual(shapes.shape_fields('rect', RECT, shapes.Shape('rect', dict(RECT, x=3.0))), ['x'])

    def test_same_shape(self):
        self.assertTrue(shapes.same_shape('rect', RECT, shapes.Shape('rect', dict(RECT))))
        self.assertFalse(shapes.same_shape('rect', RECT, shapes.Shape('rect', dict(RECT, y=9.0))))
        poly = shapes.Shape('polygon', {'polygon': [[2, 3], [6, 3], [6, 8], [2, 8]], 'holes': []})
        self.assertFalse(shapes.same_shape('rect', RECT, poly))


class RoomPiecesTests(unittest.TestCase):
    BASE = [{'x': 0.0, 'y': 0.0, 'w': 10.0, 'h': 5.0}, {'x': 0.0, 'y': 5.0, 'w': 5.0, 'h': 5.0}]

    def pieces_of(self, rects):
        return [shapes.values_from_raw('rect', b, raw_of(shapes.rect_loop(r))) for b, r in zip(self.BASE, rects)]

    def test_unchanged_pieces_return_the_baseline_rects(self):
        room = shapes.room_shape_from_pieces(self.BASE, self.pieces_of(self.BASE))
        self.assertEqual(room, shapes.RoomShape('rects', self.BASE))

    def test_every_piece_still_a_rect_stays_rects(self):
        moved_rects = [dict(self.BASE[0], x=1.0), dict(self.BASE[1], w=6.0)]
        room = shapes.room_shape_from_pieces(self.BASE, self.pieces_of(moved_rects))
        self.assertEqual(room.kind, 'rects')
        self.assertEqual(room.values[0]['x'], 1.0)
        self.assertEqual(room.values[1]['w'], 6.0)

    def test_a_piece_that_became_a_polygon_gives_the_union_outline(self):
        pieces = [shapes.Shape('polygon', {'polygon': [[0, 0], [10, 0], [12, 5], [0, 5]], 'holes': []}),
                  shapes.Shape('rect', self.BASE[1])]
        union = rotated(list(reversed([(0, 0), (10, 0), (12, 5), (5, 5), (5, 10), (0, 10)])), 2)
        room = shapes.room_shape_from_pieces(self.BASE, pieces, raw_of(union))
        self.assertEqual(room.kind, 'polygon')
        self.assertEqual(room.values['polygon'], [[0, 0], [10, 0], [12, 5], [5, 5], [5, 10], [0, 10]])
        self.assertEqual(room.values['holes'], [])

    def test_a_polygon_piece_without_a_union_is_an_error_naming_the_union(self):
        pieces = [shapes.Shape('polygon', {'polygon': [[0, 0], [10, 0], [12, 5], [0, 5]], 'holes': []}),
                  shapes.Shape('rect', self.BASE[1])]
        with self.assertRaises(shapes.ShapeError) as cm:
            shapes.room_shape_from_pieces(self.BASE, pieces)
        self.assertIn('union', str(cm.exception))

    def test_no_pieces_is_an_error(self):
        with self.assertRaises(shapes.ShapeError):
            shapes.room_shape_from_pieces(self.BASE, [])

    def test_union_with_two_outlines_is_refused(self):
        pieces = [shapes.Shape('polygon', {'polygon': [[0, 0], [4, 0], [4, 4]], 'holes': []})]
        two = {'outers': [[(0, 0), (4, 0), (4, 4)], [(9, 9), (12, 9), (12, 12)]], 'holes': []}
        with self.assertRaises(shapes.ShapeError):
            shapes.room_shape_from_pieces(self.BASE[:1], pieces, two)


if __name__ == '__main__':
    unittest.main()
