"""
test_upsert_plan.py - the pure merge policy of a re-import (plan 43-12, task 2). No Blender needed.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_upsert_plan.py" -v
(NOT `python manage.py test`).
"""

import os
import sys
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
for _p in (_HERE, _BLENDER_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import shapes  # noqa: E402
import upsert_plan  # noqa: E402

RECT = {'x': 2, 'y': 2, 'w': 6, 'h': 4, 'chamfer': 0}
MOVED = {'x': 5, 'y': 2, 'w': 6, 'h': 4, 'chamfer': 0}
CIRCLE = {'cx': 6, 'cy': 12, 'r': 2.5}
SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]]
OTHER_SQUARE = [[0, 0], [12, 0], [12, 10], [0, 10]]
DOOR = {'x': 4, 'y': 7, 'angle': 0, 'width': 2}


def y_item(kind, values):
    return {'kind': kind, 'values': values}


def s_item(kind, values, baseline='same'):
    """A scene object that reads back as `values`; the baseline defaults to the same values."""
    return {'kind': kind, 'shape': shapes.Shape(kind, values),
            'baseline': values if baseline == 'same' else baseline, 'error': None}


def plan(yaml_items, scene_items):
    return upsert_plan.plan_upsert(yaml_items, scene_items)


class RoomsAndDoorsTest(unittest.TestCase):
    def test_an_id_only_in_the_yaml_is_created_and_one_only_in_the_scene_is_removed(self):
        result = plan({'room:new:rect:0': y_item('rect', RECT)}, {'room:old:rect:0': s_item('rect', RECT)})
        self.assertEqual(result.create, ['room:new:rect:0'])
        self.assertEqual(result.remove, ['room:old:rect:0'])
        self.assertEqual(result.update + result.keep, [])

    def test_an_unmoved_object_is_kept(self):
        result = plan({'room:a:rect:0': y_item('rect', RECT)}, {'room:a:rect:0': s_item('rect', RECT)})
        self.assertEqual(result.keep, ['room:a:rect:0'])
        self.assertEqual(result.create + result.update + result.remove + result.overwritten, [])

    def test_a_yaml_only_change_is_an_update_and_not_reported_as_overwritten(self):
        result = plan({'room:a:rect:0': y_item('rect', MOVED)},
                      {'room:a:rect:0': s_item('rect', RECT, baseline=RECT)})
        self.assertEqual(result.update, ['room:a:rect:0'])
        self.assertEqual(result.overwritten, [])

    def test_a_hand_moved_room_is_an_update_reported_with_its_id_and_fields(self):
        result = plan({'room:a:rect:0': y_item('rect', RECT)},
                      {'room:a:rect:0': s_item('rect', MOVED, baseline=RECT)})
        self.assertEqual(result.update, ['room:a:rect:0'])
        self.assertEqual(result.overwritten, [{'id': 'room:a:rect:0', 'fields': ['x'], 'from': MOVED, 'to': RECT}])

    def test_a_hand_move_that_equals_the_yaml_is_kept(self):
        result = plan({'room:a:rect:0': y_item('rect', MOVED)},
                      {'room:a:rect:0': s_item('rect', MOVED, baseline=RECT)})
        self.assertEqual(result.keep, ['room:a:rect:0'])
        self.assertEqual(result.overwritten, [])

    def test_a_hand_reshaped_circle_is_reported_as_shape(self):
        polygon = {'polygon': SQUARE, 'holes': []}
        scene = {'kind': 'circle', 'shape': shapes.Shape('polygon', polygon), 'baseline': CIRCLE, 'error': None}
        result = plan({'room:dome:circle': y_item('circle', CIRCLE)}, {'room:dome:circle': scene})
        self.assertEqual(result.update, ['room:dome:circle'])
        self.assertEqual(len(result.overwritten), 1)
        self.assertEqual(result.overwritten[0]['fields'], ['shape'])
        self.assertEqual(result.overwritten[0]['from'], polygon)
        self.assertEqual(result.overwritten[0]['to'], CIRCLE)

    def test_a_moved_and_resized_door_lists_every_changed_field(self):
        moved = {'x': 5, 'y': 7, 'angle': 0, 'width': 3}
        result = plan({'door:d': y_item('door', DOOR)}, {'door:d': s_item('door', moved, baseline=DOOR)})
        self.assertEqual(result.overwritten[0]['fields'], ['x', 'width'])

    def test_an_object_without_a_baseline_counts_as_hand_moved(self):
        result = plan({'room:a:rect:0': y_item('rect', RECT)},
                      {'room:a:rect:0': s_item('rect', MOVED, baseline=None)})
        self.assertEqual(result.update, ['room:a:rect:0'])
        self.assertEqual([o['id'] for o in result.overwritten], ['room:a:rect:0'])
        self.assertEqual(result.overwritten[0]['fields'], ['x'])

    def test_an_unreadable_object_is_updated_with_a_warning_naming_it(self):
        broken = {'kind': 'rect', 'shape': None, 'baseline': RECT, 'error': 'no upward-facing faces'}
        result = plan({'room:a:rect:0': y_item('rect', RECT)}, {'room:a:rect:0': broken})
        self.assertEqual(result.update, ['room:a:rect:0'])
        self.assertEqual(len(result.warnings), 1)
        self.assertIn('room:a:rect:0', result.warnings[0])
        self.assertIn('no upward-facing faces', result.warnings[0])

    def test_decks_are_created_updated_kept_and_removed_by_level(self):
        yaml_items = {'deck:a': y_item('deck', {'level': 1}), 'deck:b': y_item('deck', {'level': 3}),
                      'deck:n': y_item('deck', {'level': 4})}
        scene = {'deck:a': s_item('deck', {'level': 1}), 'deck:b': s_item('deck', {'level': 2}),
                 'deck:gone': s_item('deck', {'level': 9})}
        result = plan(yaml_items, scene)
        self.assertEqual((result.create, result.update, result.keep, result.remove),
                         (['deck:n'], ['deck:b'], ['deck:a'], ['deck:gone']))
        self.assertEqual(result.overwritten, [])


class HullTest(unittest.TestCase):
    def hull(self, polygon):
        return {'polygon': polygon}

    def test_a_hull_id_only_in_the_yaml_is_created(self):
        result = plan({'hull:shared:0': y_item('hull_polygon', self.hull(SQUARE))}, {})
        self.assertEqual(result.create, ['hull:shared:0'])

    def test_a_hull_id_only_in_the_scene_is_kept_with_a_warning(self):
        result = plan({}, {'hull:shared:0': s_item('hull_polygon', self.hull(SQUARE))})
        self.assertEqual(result.keep, ['hull:shared:0'])
        self.assertEqual(result.remove, [])
        self.assertEqual(len(result.warnings), 1)
        self.assertIn('hull:shared:0', result.warnings[0])
        self.assertIn('no polygon in deckplan.yaml', result.warnings[0])
        self.assertIn('export refuses', result.warnings[0])

    def test_an_unchanged_hull_is_kept_without_a_conflict(self):
        result = plan({'hull:shared:0': y_item('hull_polygon', self.hull(SQUARE))},
                      {'hull:shared:0': s_item('hull_polygon', self.hull(SQUARE))})
        self.assertEqual(result.keep, ['hull:shared:0'])
        self.assertEqual(result.hull_conflicts, [])

    def test_a_yaml_hull_edit_that_the_scene_does_not_have_is_a_conflict_and_nothing_else(self):
        old, new = self.hull(SQUARE), self.hull(OTHER_SQUARE)
        result = plan({'hull:shared:0': y_item('hull_polygon', new)},
                      {'hull:shared:0': s_item('hull_polygon', old, baseline=old)})
        self.assertEqual(result.keep, ['hull:shared:0'])
        self.assertEqual(result.hull_conflicts,
                         [{'id': 'hull:shared:0', 'fields': ['polygon'], 'scene': old, 'yaml': new}])
        for name in ('create', 'update', 'remove', 'overwritten'):
            self.assertEqual(getattr(result, name), [], name)

    def test_a_blender_only_hull_edit_is_kept_and_is_not_a_conflict(self):
        # the YAML still equals the import baseline: Blender's shape wins and the next export writes it down
        old, edited = self.hull(SQUARE), self.hull(OTHER_SQUARE)
        result = plan({'hull:shared:0': y_item('hull_polygon', old)},
                      {'hull:shared:0': s_item('hull_polygon', edited, baseline=old)})
        self.assertEqual(result.keep, ['hull:shared:0'])
        self.assertEqual(result.hull_conflicts, [])
        self.assertEqual(result.overwritten + result.update + result.remove, [])

    def test_both_sides_edited_differently_is_a_conflict(self):
        base, scene, yaml = self.hull(SQUARE), self.hull(OTHER_SQUARE), self.hull([[0, 0], [11, 0], [11, 10], [0, 10]])
        result = plan({'hull:shared:0': y_item('hull_polygon', yaml)},
                      {'hull:shared:0': s_item('hull_polygon', scene, baseline=base)})
        self.assertEqual([c['id'] for c in result.hull_conflicts], ['hull:shared:0'])

    def test_a_hull_without_a_baseline_that_differs_is_a_conflict(self):
        result = plan({'hull:deck:a:hole:0': y_item('hull_polygon', self.hull(SQUARE))},
                      {'hull:deck:a:hole:0': s_item('hull_polygon', self.hull(OTHER_SQUARE), baseline=None)})
        self.assertEqual([c['id'] for c in result.hull_conflicts], ['hull:deck:a:hole:0'])

    def test_an_unreadable_hull_object_is_kept_with_a_warning(self):
        broken = {'kind': 'hull_polygon', 'shape': None, 'baseline': self.hull(SQUARE), 'error': 'not flat'}
        result = plan({'hull:shared:0': y_item('hull_polygon', self.hull(SQUARE))}, {'hull:shared:0': broken})
        self.assertEqual(result.keep, ['hull:shared:0'])
        self.assertEqual(result.hull_conflicts, [])
        self.assertIn('not flat', result.warnings[0])


class OwnershipAndOrderTest(unittest.TestCase):
    def test_ids_that_are_not_owned_never_appear(self):
        scene = {'prop:crate': s_item('rect', RECT), 'engine:port': s_item('rect', RECT)}
        result = plan({}, scene)
        for name in upsert_plan.UpsertPlan._fields:
            self.assertEqual(getattr(result, name), [], name)

    def test_every_list_is_sorted_by_id(self):
        yaml_items = {f'room:{n}:rect:0': y_item('rect', RECT) for n in 'dbca'}
        scene = {f'room:{n}:rect:0': s_item('rect', MOVED, baseline=RECT) for n in 'cab'}
        scene.update({f'door:{n}': s_item('door', DOOR) for n in 'zy'})
        result = plan(yaml_items, scene)
        self.assertEqual(result.create, ['room:d:rect:0'])
        self.assertEqual(result.update, ['room:a:rect:0', 'room:b:rect:0', 'room:c:rect:0'])
        self.assertEqual([o['id'] for o in result.overwritten], result.update)
        self.assertEqual(result.remove, ['door:y', 'door:z'])


if __name__ == '__main__':
    unittest.main()
