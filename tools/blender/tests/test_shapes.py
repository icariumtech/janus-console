"""
test_shapes.py - stdlib unittest coverage for tools/blender/shapes.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_shapes.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import importlib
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


class _Lazy:
    """Resolve the module on first attribute use so a missing module fails inside a test."""

    def __init__(self, name):
        self._name = name

    def __getattr__(self, attr):
        return getattr(importlib.import_module(self._name), attr)


shapes = _Lazy('shapes')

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


if __name__ == '__main__':
    unittest.main()
