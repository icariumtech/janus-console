"""
test_janus_ids.py - stdlib unittest coverage for tools/blender/janus_ids.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_janus_ids.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import os
import sys
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import importlib


class _Lazy:
    """Resolve the module on first attribute use so a missing module fails inside a test."""

    def __init__(self, name):
        self._name = name

    def __getattr__(self, attr):
        return getattr(importlib.import_module(self._name), attr)


janus_ids = _Lazy('janus_ids')


class ConstructorTests(unittest.TestCase):
    def test_deck_id(self):
        self.assertEqual(janus_ids.deck_id('deck_a'), 'deck:deck_a')

    def test_room_rect_id(self):
        self.assertEqual(janus_ids.room_rect_id('muthur', 0), 'room:muthur:rect:0')

    def test_room_polygon_id(self):
        self.assertEqual(janus_ids.room_polygon_id('x'), 'room:x:polygon')

    def test_room_circle_id(self):
        self.assertEqual(janus_ids.room_circle_id('x'), 'room:x:circle')

    def test_door_id(self):
        self.assertEqual(janus_ids.door_id('muthur_door_0'), 'door:muthur_door_0')

    def test_hull_polygon_id_shared(self):
        self.assertEqual(janus_ids.hull_polygon_id(None, 2), 'hull:shared:2')

    def test_hull_polygon_id_deck(self):
        self.assertEqual(janus_ids.hull_polygon_id('deck_a', 0), 'hull:deck:deck_a:0')

    def test_hull_hole_id_shared(self):
        self.assertEqual(janus_ids.hull_hole_id(None, 1), 'hull:shared:hole:1')

    def test_hull_hole_id_deck(self):
        self.assertEqual(janus_ids.hull_hole_id('deck_a', 0), 'hull:deck:deck_a:hole:0')

    def test_prop_id(self):
        self.assertEqual(janus_ids.prop_id('Chair_1'), 'prop:Chair_1')

    def test_property_names(self):
        self.assertEqual(janus_ids.PROP_ID, 'janus_id')
        self.assertEqual(janus_ids.PROP_TYPE, 'janus_type')
        self.assertEqual(janus_ids.PROP_BASELINE, 'janus_baseline')
        self.assertEqual(janus_ids.PROP_FINGERPRINT, 'janus_geometry_fingerprint')


class ParseTests(unittest.TestCase):
    def test_parse_inverts_every_constructor(self):
        cases = [
            (janus_ids.deck_id('deck_a'), 'deck', ('deck_a',)),
            (janus_ids.room_rect_id('muthur', 3), 'room_rect', ('muthur', 3)),
            (janus_ids.room_polygon_id('x'), 'room_polygon', ('x',)),
            (janus_ids.room_circle_id('x'), 'room_circle', ('x',)),
            (janus_ids.door_id('d0'), 'door', ('d0',)),
            (janus_ids.hull_polygon_id(None, 2), 'hull_polygon', (None, 2)),
            (janus_ids.hull_polygon_id('deck_a', 0), 'hull_polygon', ('deck_a', 0)),
            (janus_ids.hull_hole_id(None, 1), 'hull_hole', (None, 1)),
            (janus_ids.hull_hole_id('deck_a', 0), 'hull_hole', ('deck_a', 0)),
            (janus_ids.prop_id('Chair_1'), 'prop', ('Chair_1',)),
        ]
        for text, kind, parts in cases:
            with self.subTest(text=text):
                self.assertEqual(tuple(janus_ids.parse_id(text)), (kind, parts))

    def test_deck_named_shared_does_not_collide(self):
        self.assertNotEqual(janus_ids.hull_polygon_id('shared', 0),
                            janus_ids.hull_polygon_id(None, 0))
        self.assertEqual(tuple(janus_ids.parse_id(janus_ids.hull_polygon_id('shared', 0))),
                         ('hull_polygon', ('shared', 0)))

    def test_deck_named_hole_does_not_collide(self):
        a = janus_ids.hull_polygon_id('hole', 0)
        b = janus_ids.hull_hole_id('x', 0)
        self.assertNotEqual(a, b)
        self.assertEqual(tuple(janus_ids.parse_id(a)), ('hull_polygon', ('hole', 0)))
        self.assertEqual(tuple(janus_ids.parse_id(janus_ids.hull_hole_id('hole', 0))),
                         ('hull_hole', ('hole', 0)))

    def test_unknown_or_malformed_ids_raise(self):
        for bad in ('', 'nonsense', 'room:x', 'room:x:rect:-1', 'room:x:rect:a',
                    'hull:shared', 'door:', 'deck:a:b', 5, None):
            with self.subTest(bad=bad):
                with self.assertRaises(janus_ids.IdError):
                    janus_ids.parse_id(bad)


class RefusalTests(unittest.TestCase):
    def test_colon_in_a_part_raises_and_names_the_value(self):
        with self.assertRaises(janus_ids.IdError) as cm:
            janus_ids.room_rect_id('a:b', 0)
        self.assertIn('a:b', str(cm.exception))

    def test_every_constructor_rejects_a_colon(self):
        calls = [
            lambda: janus_ids.deck_id('a:b'),
            lambda: janus_ids.room_polygon_id('a:b'),
            lambda: janus_ids.room_circle_id('a:b'),
            lambda: janus_ids.door_id('a:b'),
            lambda: janus_ids.hull_polygon_id('a:b', 0),
            lambda: janus_ids.hull_hole_id('a:b', 0),
            lambda: janus_ids.prop_id('a:b'),
        ]
        for call in calls:
            with self.assertRaises(janus_ids.IdError):
                call()

    def test_empty_and_non_string_parts_raise(self):
        for bad in ('', None, 5, ['x']):
            with self.subTest(bad=bad):
                with self.assertRaises(janus_ids.IdError):
                    janus_ids.deck_id(bad)
                with self.assertRaises(janus_ids.IdError):
                    janus_ids.door_id(bad)

    def test_bad_index_raises(self):
        for bad in (-1, 1.5, '0', None, True):
            with self.subTest(bad=bad):
                with self.assertRaises(janus_ids.IdError):
                    janus_ids.room_rect_id('x', bad)
                with self.assertRaises(janus_ids.IdError):
                    janus_ids.hull_polygon_id(None, bad)


if __name__ == '__main__':
    unittest.main()
