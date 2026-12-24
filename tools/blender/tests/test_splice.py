"""
test_splice.py - stdlib unittest coverage for tools/blender/deckplan_splice.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_splice.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import contextlib
import difflib
import io
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import deckplan_splice as sp
import shapes

FIXTURES = os.path.join(_HERE, 'fixtures')
DECKPLAN = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
MODEL = os.path.join(FIXTURES, 'model_two_deck.yaml')


def read(path):
    with open(path, encoding='utf-8', newline='') as handle:
        return handle.read()


FIXTURE_IDS = [
    'hull:shared:0',
    'deck:deck_a',
    'hull:deck:deck_a:0',
    'hull:deck:deck_a:1',
    'hull:deck:deck_a:hole:0',
    'room:bridge:rect:0',
    'room:bridge:rect:1',
    'room:hall:rect:0',
    'room:lab:polygon',
    'room:dome:circle',
    'door:bridge_door',
    'door:lab_door',
    'deck:deck_b',
    'hull:deck:deck_b:0',
    'room:store:polygon',
    'room:cabin:polygon',
    'door:store_door',
]


def rect_edit(items, jid, **changes):
    values = dict(items[jid]['values'])
    values.update(changes)
    return {jid: shapes.Shape('rect', values)}


def opcodes(old, new, by='chars'):
    if by == 'lines':
        a, b = old.splitlines(keepends=True), new.splitlines(keepends=True)
    else:
        a, b = old, new
    return [op for op in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if op[0] != 'equal']


class FixtureTests(unittest.TestCase):
    def test_fixture_parses_and_holds_every_style(self):
        data = yaml.safe_load(read(DECKPLAN))
        self.assertGreaterEqual(len(data['decks']), 2)
        deck_a, deck_b = data['decks']
        self.assertEqual(deck_a['rotation'], 0)
        self.assertNotIn('rotation', deck_b)
        self.assertEqual([deck_a['level'], deck_b['level']], [1, 2])
        self.assertTrue(any('chamfer' in r for room in deck_a['rooms'] for r in room.get('rects', [])))
        self.assertTrue(any('holes' in room for room in deck_a['rooms']))
        self.assertTrue(any('circle' in room for room in deck_a['rooms']))
        self.assertIn('polygons', deck_a['hull'])
        self.assertTrue(any('width' not in door for door in deck_a['doors']))
        self.assertTrue(any('width' in door for door in deck_a['doors']))
        self.assertIn('polygon', data['hull'])
        self.assertTrue(read(DECKPLAN).startswith('#'))

    def test_model_fixture(self):
        data = yaml.safe_load(read(MODEL))
        self.assertEqual(data['deck_spacing'], 3.5)
        self.assertGreaterEqual(len(data), 2)


class OwnedItemsTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_ids_are_the_owned_kinds_in_file_order(self):
        self.assertEqual(list(self.items), FIXTURE_IDS)

    def test_kinds_and_decks(self):
        self.assertEqual(self.items['deck:deck_a']['kind'], 'deck')
        self.assertEqual(self.items['room:bridge:rect:1']['kind'], 'rect')
        self.assertEqual(self.items['room:lab:polygon']['kind'], 'polygon')
        self.assertEqual(self.items['room:dome:circle']['kind'], 'circle')
        self.assertEqual(self.items['door:store_door']['kind'], 'door')
        self.assertEqual(self.items['hull:shared:0']['kind'], 'hull_polygon')
        self.assertEqual(self.items['hull:deck:deck_a:hole:0']['kind'], 'hull_polygon')
        self.assertEqual(self.items['room:store:polygon']['deck_id'], 'deck_b')
        self.assertIsNone(self.items['hull:shared:0']['deck_id'])

    def test_values_follow_the_shapes_of_plan_01(self):
        self.assertEqual(self.items['deck:deck_b']['values'], {'level': 2})
        self.assertEqual(self.items['room:bridge:rect:0']['values'], {'x': 22, 'y': 5, 'w': 6, 'h': 4, 'chamfer': 1})
        self.assertEqual(self.items['room:bridge:rect:1']['values']['chamfer'], 0)
        self.assertEqual(self.items['room:hall:rect:0']['values'], {'x': 5, 'y': 6, 'w': 3, 'h': 3, 'chamfer': 0})
        self.assertEqual(self.items['room:dome:circle']['values'], {'cx': 15, 'cy': 10, 'r': 3})
        self.assertEqual(self.items['room:lab:polygon']['values']['polygon'], [[2, 12], [8, 12], [8, 16], [2, 16]])
        self.assertEqual(self.items['room:lab:polygon']['values']['holes'], [[[3, 13], [4, 13], [4, 14], [3, 14]]])
        self.assertEqual(self.items['hull:deck:deck_a:1']['values'], {'polygon': [[10, 18], [14, 18], [14, 22], [10, 22]]})
        self.assertEqual(self.items['door:bridge_door']['values'], {'x': 22, 'y': 8, 'angle': 0, 'width': 2})
        self.assertEqual(self.items['door:lab_door']['values']['width'], 1)

    def test_duplicate_room_id_names_it(self):
        text = self.text.replace('id: cabin', 'id: store')
        with self.assertRaises(sp.SpliceError) as ctx:
            sp.owned_items(text)
        self.assertIn('store', str(ctx.exception))

    def test_duplicate_door_id_names_it(self):
        text = self.text.replace('id: lab_door', 'id: bridge_door')
        with self.assertRaises(sp.SpliceError) as ctx:
            sp.owned_items(text)
        self.assertIn('bridge_door', str(ctx.exception))

    def test_id_with_a_colon_is_refused(self):
        text = self.text.replace('id: dome', 'id: "do:me"')
        with self.assertRaises(sp.SpliceError) as ctx:
            sp.owned_items(text)
        self.assertIn('do:me', str(ctx.exception))


class NoEditTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_no_edits_returns_the_same_string(self):
        self.assertIs(sp.apply_edits(self.text, {}), self.text)

    def test_edits_equal_to_the_current_values_return_the_same_text(self):
        edits = {}
        for jid, item in self.items.items():
            if item['kind'] != 'deck':
                edits[jid] = shapes.Shape(item['kind'], item['values'])
        result = sp.apply_edits(self.text, edits)
        self.assertEqual(result, self.text)
        self.assertEqual(result.encode('utf-8'), self.text.encode('utf-8'))

    def test_second_run_after_an_edit_changes_nothing(self):
        edits = rect_edit(self.items, 'room:bridge:rect:1', x=23)
        once = sp.apply_edits(self.text, edits)
        self.assertNotEqual(once, self.text)
        self.assertEqual(sp.apply_edits(once, edits), once)


class MoveOneRectTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_moving_a_flow_rect_changes_exactly_one_span(self):
        new = sp.apply_edits(self.text, rect_edit(self.items, 'room:bridge:rect:0', x=23))
        ops = opcodes(self.text, new)
        self.assertEqual([op[0] for op in ops], ['replace'])
        tag, i1, i2, j1, j2 = ops[0]
        self.assertEqual((self.text[i1:i2], new[j1:j2]), ('2', '3'))
        self.assertEqual(new[:j1] + self.text[i1:i2] + new[j2:], self.text)

    def test_the_diff_is_one_line_and_the_comments_and_line_count_stay(self):
        new = sp.apply_edits(self.text, rect_edit(self.items, 'room:bridge:rect:0', x=23))
        ops = opcodes(self.text, new, by='lines')
        self.assertEqual([op[0] for op in ops], ['replace'])
        self.assertEqual(len(self.text.splitlines()), len(new.splitlines()))
        self.assertIn('{x: 23, y: 5, w: 6, h: 4, chamfer: 1}   # chamfered corner', new)
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_moving_a_block_style_rect_replaces_one_scalar(self):
        new = sp.apply_edits(self.text, rect_edit(self.items, 'room:hall:rect:0', w=4.5))
        ops = opcodes(self.text, new)
        self.assertEqual([op[0] for op in ops], ['replace'])
        self.assertIn('    - x: 5\n      y: 6\n      w: 4.5\n      h: 3\n', new)

    def test_changed_chamfer_is_replaced(self):
        new = sp.apply_edits(self.text, rect_edit(self.items, 'room:bridge:rect:0', chamfer=2))
        self.assertIn('chamfer: 2}   # chamfered corner', new)

    def test_the_result_reads_back_as_the_edited_values(self):
        new = sp.apply_edits(self.text, rect_edit(self.items, 'room:bridge:rect:0', x=23, y=5.25))
        values = sp.owned_items(new)['room:bridge:rect:0']['values']
        self.assertEqual((values['x'], values['y']), (23, 5.25))

    def test_other_ids_keep_their_values(self):
        new = sp.apply_edits(self.text, rect_edit(self.items, 'room:bridge:rect:0', x=23))
        after = sp.owned_items(new)
        for jid, item in self.items.items():
            if jid != 'room:bridge:rect:0':
                self.assertEqual(after[jid], item, jid)

    def test_a_rect_missing_the_chamfer_key_gets_the_key_inserted(self):
        edits = rect_edit(self.items, 'room:bridge:rect:1', chamfer=1)
        new = sp.apply_edits(self.text, edits)
        self.assertIn('{x: 22, y: 9, w: 6, h: 2, chamfer: 1}', new)
        self.assertEqual(sp.owned_items(new)['room:bridge:rect:1']['values']['chamfer'], 1)

    def test_sub_quantum_change_writes_nothing(self):
        edits = rect_edit(self.items, 'room:bridge:rect:0', x=22.0004)
        self.assertIs(sp.apply_edits(self.text, edits), self.text)


def poly_edit(items, jid, polygon=None, holes=None):
    """A polygon-kind or hull_polygon edit built from the current values with the given loops swapped in."""
    kind = items[jid]['kind']
    values = {k: v for k, v in items[jid]['values'].items()}
    if polygon is not None:
        values['polygon'] = polygon
    if holes is not None:
        values['holes'] = holes
    return {jid: shapes.Shape(kind, values)}


def line_ops(old, new):
    return opcodes(old, new, by='lines')


def tags(ops):
    return [op[0] for op in ops]


class CircleTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_radius_edit_replaces_only_that_scalar(self):
        edits = {'room:dome:circle': shapes.Shape('circle', {'cx': 15, 'cy': 10, 'r': 3.5})}
        new = sp.apply_edits(self.text, edits)
        self.assertEqual(len(opcodes(self.text, new)), 1)
        self.assertIn('circle: {cx: 15, cy: 10, r: 3.5}', new)

    def test_centre_edit_replaces_two_scalars(self):
        edits = {'room:dome:circle': shapes.Shape('circle', {'cx': 16, 'cy': 11, 'r': 3})}
        new = sp.apply_edits(self.text, edits)
        self.assertIn('circle: {cx: 16, cy: 11, r: 3}', new)
        self.assertEqual(len(opcodes(self.text, new)), 2)


class SameCountPolygonTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_one_moved_vertex_replaces_one_scalar_and_keeps_the_comments(self):
        poly = [[2, 12], [9, 12], [8, 16], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        self.assertEqual(tags(opcodes(self.text, new)), ['replace'])
        self.assertIn('    - [9, 12]   # corner a\n    # between two vertices\n', new)
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_hole_vertex_moves_in_a_nested_block_loop(self):
        hole = [[3, 13], [4, 13], [4.5, 14], [3, 14]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', holes=[hole]))
        self.assertEqual(tags(line_ops(self.text, new)), ['replace'])
        self.assertIn('      - [4.5, 14]\n', new)
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['holes'], [hole])

    def test_flow_polygon_vertex_moves(self):
        poly = [[2, 5], [6, 5], [6, 10], [2, 9]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:cabin:polygon', polygon=poly))
        self.assertIn('polygon: [[2, 5], [6, 5], [6, 10], [2, 9]]\n', new)

    def test_collinear_only_change_writes_nothing(self):
        poly = [[2, 12], [8, 12], [8, 14], [8, 16], [2, 16]]
        edits = poly_edit(self.items, 'room:lab:polygon', polygon=poly)
        self.assertIs(sp.apply_edits(self.text, edits), self.text)

    def test_a_loop_that_starts_elsewhere_writes_nothing(self):
        poly = [[8, 12], [8, 16], [2, 16], [2, 12]]
        edits = poly_edit(self.items, 'room:lab:polygon', polygon=poly)
        self.assertIs(sp.apply_edits(self.text, edits), self.text)


class VertexCountBlockTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_adding_a_vertex_inserts_one_line_at_the_neighbours_indent(self):
        poly = [[2, 12], [8, 12], [9, 14.5], [8, 16], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        ops = line_ops(self.text, new)
        self.assertEqual(tags(ops), ['insert'])
        self.assertEqual(ops[0][4] - ops[0][3], 1)
        self.assertIn('    - [8, 12]   # corner a\n    - [9, 14.5]\n    # between two vertices\n', new)
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_adding_a_vertex_to_a_nested_hole_loop_inserts_one_line(self):
        hole = [[3, 13], [4, 13], [4, 14], [3.5, 14.5], [3, 14]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', holes=[hole]))
        ops = line_ops(self.text, new)
        self.assertEqual(tags(ops), ['insert'])
        self.assertEqual(ops[0][4] - ops[0][3], 1)
        self.assertIn('      - [4, 14]\n      - [3.5, 14.5]\n      - [3, 14]\n', new)
        tail = '    # description: ""\n  - id: dome\n'
        self.assertEqual(new[new.index(tail):], self.text[self.text.index(tail):])
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['holes'], [hole])

    def test_adding_a_vertex_before_the_first_of_a_nested_loop(self):
        hole = [[2.5, 12.5], [3, 13], [4, 13], [4, 14], [3, 14]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', holes=[hole]))
        self.assertIn('    - - [2.5, 12.5]\n      - [3, 13]\n      - [4, 13]\n', new)
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['holes'], [hole])

    def test_adding_a_vertex_before_the_first_of_a_plain_block_loop(self):
        poly = [[1, 11], [2, 12], [8, 12], [8, 16], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        self.assertEqual(tags(line_ops(self.text, new)), ['insert'])
        self.assertIn('    polygon:\n    - [1, 11]\n    - [2, 12]\n', new)

    def test_removing_a_vertex_deletes_exactly_its_line(self):
        poly = [[2, 12], [8, 12], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        ops = line_ops(self.text, new)
        self.assertEqual(tags(ops), ['delete'])
        self.assertEqual(ops[0][2] - ops[0][1], 1)
        self.assertNotIn('[8, 16]', new)

    def test_removing_a_vertex_with_a_comment_leaves_the_comment_behind(self):
        poly = [[2, 12], [8, 16], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        self.assertIn('    # corner a\n', new)
        self.assertNotIn('[8, 12]', new)
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['polygon'], poly)
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_removing_the_first_vertex_of_a_shared_line_loop_keeps_its_comment(self):
        text = self.text.replace('    - - [3, 13]\n', '    - - [3, 13]   # first hole point\n')
        items = sp.owned_items(text)
        hole = [[4, 13], [4, 14], [3, 14]]
        new = sp.apply_edits(text, poly_edit(items, 'room:lab:polygon', holes=[hole]))
        self.assertIn('    # first hole point\n    - - [4, 13]\n      - [4, 14]\n', new)
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['holes'], [hole])
        self.assertEqual(sp.comments(text), sp.comments(new))

    def test_removing_the_first_vertex_of_a_plain_block_loop(self):
        new = sp.apply_edits(self.text, poly_edit(self.items, 'hull:shared:0',
                                                  polygon=[[30, 0], [30, 20], [0, 20]]))
        self.assertIn('  polygon:\n  # nose\n  - [30, 0]\n', new)
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_a_moved_vertex_plus_an_added_vertex(self):
        poly = [[2, 12], [8, 12], [9, 14], [8, 16.5], [2, 16]]
        edits = poly_edit(self.items, 'room:lab:polygon', polygon=poly)
        new = sp.apply_edits(self.text, edits)
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['polygon'], poly)
        self.assertEqual(len(sp.owned_items(new)), len(self.items))
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_a_comment_between_two_vertices_survives_a_count_change(self):
        poly = [[2, 12], [8, 12], [8, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        self.assertIn('    # between two vertices\n', new)

    def test_two_vertices_removed_and_one_added_in_one_edit(self):
        poly = [[2, 12], [7, 13], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['polygon'], poly)
        self.assertEqual(sp.comments(self.text), sp.comments(new))

    def test_text_after_the_loop_is_unchanged(self):
        poly = [[2, 12], [8, 12], [9, 14.5], [8, 16], [2, 16]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', polygon=poly))
        tail = '    holes:\n    - - [3, 13]'
        self.assertEqual(new[new.index(tail):], self.text[self.text.index(tail):])


class VertexCountFlowTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_flow_loop_gains_one_item(self):
        poly = [[2, 5], [6, 5], [7, 7], [6, 9], [2, 9]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:cabin:polygon', polygon=poly))
        self.assertIn('polygon: [[2, 5], [6, 5], [7, 7], [6, 9], [2, 9]]\n', new)
        self.assertEqual(tags(line_ops(self.text, new)), ['replace'])

    def test_flow_loop_gains_an_item_at_the_front(self):
        poly = [[1, 4], [2, 5], [6, 5], [6, 9], [2, 9]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:cabin:polygon', polygon=poly))
        self.assertIn('polygon: [[1, 4], [2, 5], [6, 5], [6, 9], [2, 9]]\n', new)

    def test_flow_loop_loses_an_item_and_a_separator(self):
        for poly, want in (([[6, 5], [6, 9], [2, 9]], '[[6, 5], [6, 9], [2, 9]]'),
                           ([[2, 5], [6, 5], [2, 9]], '[[2, 5], [6, 5], [2, 9]]'),
                           ([[2, 5], [6, 9], [2, 9]], '[[2, 5], [6, 9], [2, 9]]')):
            new = sp.apply_edits(self.text, poly_edit(self.items, 'room:cabin:polygon', polygon=poly))
            self.assertIn(f'polygon: {want}\n', new)

    def test_a_flow_loop_with_a_comment_is_rewritten_whole_and_the_comment_kept(self):
        poly = [[10, 1], [14, 1], [15, 3], [14, 4], [10, 4]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:store:polygon', polygon=poly))
        self.assertIn('    polygon: [[10, 1], [14, 1], [15, 3], [14, 4], [10, 4]]\n    # near edge\n', new)
        self.assertEqual(sp.comments(self.text), sp.comments(new))
        self.assertEqual(sp.owned_items(new)['room:store:polygon']['values']['polygon'], poly)

    def test_a_flow_loop_with_a_comment_keeps_a_same_count_edit_in_place(self):
        poly = [[10, 1], [14, 1], [14, 5], [10, 4]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:store:polygon', polygon=poly))
        self.assertIn('[14, 1],   # near edge\n              [14, 5], [10, 4]]', new)


class HullTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def test_shared_hull_outline_vertex_moves(self):
        poly = [[0, 0], [31, 0], [30, 20], [0, 20]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'hull:shared:0', polygon=poly))
        self.assertIn('  - [31, 0]\n', new)
        self.assertEqual(tags(opcodes(self.text, new)), ['replace'])

    def test_deck_hull_polygons_second_outline_changes_count(self):
        poly = [[10, 18], [14, 18], [14, 22], [12, 23], [10, 22]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'hull:deck:deck_a:1', polygon=poly))
        self.assertEqual(tags(line_ops(self.text, new)), ['insert'])
        self.assertIn('      - [14, 22]\n      - [12, 23]\n      - [10, 22]\n', new)
        self.assertEqual(sp.owned_items(new)['hull:deck:deck_a:1']['values']['polygon'], poly)
        self.assertEqual(sp.owned_items(new)['hull:deck:deck_a:0'], self.items['hull:deck:deck_a:0'])

    def test_deck_hull_polygons_first_outline_is_found_by_index(self):
        poly = [[2, 2], [28, 2], [28, 18], [2, 17]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'hull:deck:deck_a:0', polygon=poly))
        self.assertIn('      - [2, 17]\n', new)
        self.assertEqual(sp.owned_items(new)['hull:deck:deck_a:1'], self.items['hull:deck:deck_a:1'])

    def test_hull_hole_loop_changes_count(self):
        poly = [[20, 6], [24, 6], [24, 10], [22, 11], [20, 10]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'hull:deck:deck_a:hole:0', polygon=poly))
        self.assertEqual(sp.owned_items(new)['hull:deck:deck_a:hole:0']['values']['polygon'], poly)
        self.assertEqual(tags(line_ops(self.text, new)), ['insert'])

    def test_shared_hull_with_both_polygon_and_polygons_numbers_polygon_first(self):
        text = self.text.replace('  polygon:\n  - [0, 0]', '  polygons:\n  - - [40, 0]\n    - [45, 0]\n    - [45, 5]\n  polygon:\n  - [0, 0]')
        items = sp.owned_items(text)
        self.assertEqual(items['hull:shared:0']['values']['polygon'][0], [0, 0])
        self.assertEqual(items['hull:shared:1']['values']['polygon'][0], [40, 0])
        new = sp.apply_edits(text, poly_edit(items, 'hull:shared:1', polygon=[[40, 0], [46, 0], [45, 5]]))
        self.assertIn('    - [46, 0]\n', new)

    def test_flow_deck_hull_vertex_moves(self):
        poly = [[1, 1], [29, 1], [30, 19], [1, 19]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'hull:deck:deck_b:0', polygon=poly))
        self.assertIn('polygon: [[1, 1], [29, 1], [30, 19], [1, 19]]', new)


class DoorTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def door_edit(self, jid, **changes):
        values = dict(self.items[jid]['values'])
        values.update(changes)
        return {jid: shapes.Shape('door', values)}

    def test_position_and_width_scalars_replace_in_place(self):
        new = sp.apply_edits(self.text, self.door_edit('door:bridge_door', x=23, y=8.5, angle=90, width=3))
        self.assertIn('width: 3, position: {x: 23, y: 8.5, angle: 90}}', new)
        self.assertEqual(len(opcodes(self.text, new)), 4)

    def test_an_angle_equal_modulo_360_writes_nothing(self):
        text = self.text.replace('angle: 270', 'angle: -90')
        items = sp.owned_items(text)
        edits = {'door:store_door': shapes.Shape('door', {**items['door:store_door']['values'], 'angle': 270})}
        self.assertIs(sp.apply_edits(text, edits), text)

    def test_a_door_without_width_and_a_width_of_one_writes_nothing(self):
        self.assertIs(sp.apply_edits(self.text, self.door_edit('door:lab_door', width=1)), self.text)

    def test_a_door_without_width_and_another_width_gets_the_key_inserted(self):
        new = sp.apply_edits(self.text, self.door_edit('door:lab_door', width=2))
        self.assertIn('position: {x: 8, y: 14, angle: 90}, width: 2}', new)
        self.assertEqual(sp.owned_items(new)['door:lab_door']['values']['width'], 2)

    def test_a_missing_angle_key_gets_the_key_inserted(self):
        text = self.text.replace('position: {x: 8, y: 14, angle: 90}', 'position: {x: 8, y: 14}')
        items = sp.owned_items(text)
        edits = {'door:lab_door': shapes.Shape('door', {**items['door:lab_door']['values'], 'angle': 90})}
        new = sp.apply_edits(text, edits)
        self.assertIn('position: {x: 8, y: 14, angle: 90}', new)

    def test_status_and_rooms_are_never_touched(self):
        new = sp.apply_edits(self.text, self.door_edit('door:lab_door', x=9))
        self.assertIn('rooms: [lab, hall], type: standard, status: LOCKED', new)


class RefusalTests(unittest.TestCase):
    def setUp(self):
        self.text = read(DECKPLAN)
        self.items = sp.owned_items(self.text)

    def assertRefused(self, edits, text=None, message=None):
        text = self.text if text is None else text
        before = text
        with self.assertRaises(sp.SpliceError) as ctx:
            sp.apply_edits(text, edits)
        self.assertEqual(text, before)
        if message:
            self.assertIn(message, str(ctx.exception))

    def test_unknown_id(self):
        self.assertRefused({'room:ghost:rect:0': shapes.Shape('rect', {'x': 1, 'y': 1, 'w': 1, 'h': 1})}, message='room:ghost:rect:0')

    def test_deck_item(self):
        self.assertRefused({'deck:deck_a': shapes.Shape('deck', {'level': 3})}, message='deck:deck_a')

    def test_non_finite_values(self):
        for bad in (float('nan'), float('inf'), float('-inf')):
            self.assertRefused(rect_edit(self.items, 'room:bridge:rect:0', x=bad))
        self.assertRefused(poly_edit(self.items, 'room:lab:polygon', polygon=[[2, 12], [float('nan'), 12], [8, 16], [2, 16]]))

    def test_bool_or_string_in_a_numeric_scalar(self):
        self.assertRefused(rect_edit(self.items, 'room:bridge:rect:0', x=True))
        self.assertRefused(rect_edit(self.items, 'room:bridge:rect:0', x='23'))
        self.assertRefused(poly_edit(self.items, 'room:lab:polygon', polygon=[[2, 12], ['8', 12], [8, 16], [2, 16]]))

    def test_a_different_kind_is_a_conversion(self):
        self.assertRefused({'room:bridge:rect:0': shapes.Shape('polygon', {'polygon': [[0, 0], [1, 0], [1, 1]], 'holes': []})},
                           message='kind')

    def test_a_quoted_scalar_with_a_count_change(self):
        text = self.text.replace('    - [8, 16]\n', '    - [8, !!int "16"]\n')
        items = sp.owned_items(text)
        self.assertEqual(items['room:lab:polygon']['values']['polygon'][2], [8, 16])
        self.assertRefused(poly_edit(items, 'room:lab:polygon', polygon=[[2, 12], [8, 12], [8, 16]]), text=text, message='quoted')
        new = sp.apply_edits(text, poly_edit(items, 'room:lab:polygon', polygon=[[2, 12], [8, 12], [8, 17], [2, 16]]))
        self.assertIn('[8, 17]', new)

    def test_a_block_style_vertex_with_a_count_change(self):
        text = self.text.replace('    - [8, 16]\n', '    - - 8\n      - 16\n')
        items = sp.owned_items(text)
        self.assertEqual(items['room:lab:polygon']['values']['polygon'][2], [8, 16])
        self.assertRefused(poly_edit(items, 'room:lab:polygon', polygon=[[2, 12], [8, 12], [8, 16]]), text=text, message='vertex')
        new = sp.apply_edits(text, poly_edit(items, 'room:lab:polygon', polygon=[[2, 12], [8, 12], [8, 17], [2, 16]]))
        self.assertIn('      - 17\n', new)

    def test_a_changed_number_of_hole_loops_is_written_since_plan_14(self):
        holes = [[[3, 13], [4, 13], [4, 14], [3, 14]], [[6, 13], [7, 13], [7, 14]]]
        new = sp.apply_edits(self.text, poly_edit(self.items, 'room:lab:polygon', holes=holes))
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['holes'], holes)

    def test_fewer_than_three_vertices(self):
        self.assertRefused(poly_edit(self.items, 'room:lab:polygon', polygon=[[2, 12], [8, 12]]), message='3')

    def test_a_scalar_that_is_not_a_number_is_not_replaced(self):
        text = self.text.replace('{x: 22, y: 5, w: 6, h: 4, chamfer: 1}', "{x: 22, y: 5, w: 6, h: 4, chamfer: !!float '1'}")
        items = sp.owned_items(text)
        edits = rect_edit(items, 'room:bridge:rect:0', chamfer=2)
        new = sp.apply_edits(text, edits)
        self.assertIn("chamfer: 2}", new)

    def test_alias_anchor_merge_and_oversize_and_many_documents(self):
        for bad in ('a: &x 1\nb: *x\n', 'a: &x 1\n', 'a: {<<: {b: 1}}\n', '--- {a: 1}\n--- {b: 2}\n',
                    '[1, 2]\n', '', 'a: [1\n'):
            with self.assertRaises(sp.SpliceError, msg=bad):
                sp.owned_items(bad)
        with self.assertRaises(sp.SpliceError):
            sp.owned_items('# ' + 'x' * sp.MAX_TEXT_BYTES + '\na: 1\n')

    def test_a_refused_edit_among_good_ones_changes_nothing(self):
        edits = rect_edit(self.items, 'room:bridge:rect:0', x=23)
        edits['room:ghost:rect:0'] = shapes.Shape('rect', {'x': 1, 'y': 1, 'w': 1, 'h': 1})
        self.assertRefused(edits)


class NoSerialiserTests(unittest.TestCase):
    def test_source_has_no_yaml_dump_and_no_unsafe_load(self):
        import ast
        path = os.path.join(_BLENDER_DIR, 'deckplan_splice.py')
        tree = ast.parse(read(path))
        names = {node.attr for node in ast.walk(tree) if isinstance(node, ast.Attribute)}
        names |= {node.id for node in ast.walk(tree) if isinstance(node, ast.Name)}
        for forbidden in ('dump', 'safe_dump', 'dump_all', 'safe_dump_all', 'load', 'unsafe_load', 'full_load',
                          'load_all', 'unsafe_load_all', 'full_load_all'):
            self.assertNotIn(forbidden, names)
        self.assertIn('safe_load', names)
        self.assertIn('compose', names)
        self.assertNotIn('bpy', {a.names[0].name for a in ast.walk(tree) if isinstance(a, ast.Import)})


class RoundTripPropertyTests(unittest.TestCase):
    def perturbed(self, item):
        values = {k: v for k, v in item['values'].items()}
        kind = item['kind']
        if kind == 'rect':
            values['x'] = values['x'] + 1
        elif kind == 'circle':
            values['r'] = values['r'] + 0.5
        elif kind == 'door':
            values['x'] = values['x'] + 0.25
        else:
            poly = [list(p) for p in values['polygon']]
            poly[1][0] = poly[1][0] + 0.5
            values['polygon'] = poly
        return shapes.Shape(kind, values)

    def test_every_owned_id_edits_and_reads_back(self):
        text = read(DECKPLAN)
        items = sp.owned_items(text)
        for jid, item in items.items():
            if item['kind'] == 'deck':
                continue
            with self.subTest(jid=jid):
                shape = self.perturbed(item)
                new = sp.apply_edits(text, {jid: shape})
                after = sp.owned_items(new)
                self.assertTrue(shapes.same_values(item['kind'], after[jid]['values'], shape.values))
                self.assertFalse(shapes.same_values(item['kind'], after[jid]['values'], item['values']))
                for other, other_item in items.items():
                    if other != jid:
                        self.assertEqual(after[other], other_item, other)
                self.assertEqual(len(opcodes(text, new)), 1)
                self.assertEqual(sp.comments(text), sp.comments(new))


def make_ship_dir(root, deckplan_text=None, model_text='default', name='fixture'):
    """A ship directory under `root` holding the fixture deckplan (and model) or the given texts."""
    path = os.path.join(root, name)
    os.makedirs(path)
    with open(os.path.join(path, 'deckplan.yaml'), 'w', encoding='utf-8', newline='') as handle:
        handle.write(read(DECKPLAN) if deckplan_text is None else deckplan_text)
    if model_text == 'default':
        model_text = read(MODEL)
    if model_text is not None:
        with open(os.path.join(path, 'model.yaml'), 'w', encoding='utf-8', newline='') as handle:
            handle.write(model_text)
    return path


class WriteAtomicTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = self._tmp.name
        self.target = os.path.join(self.dir, 'out.yaml')

    def tmp_files(self):
        return [name for name in os.listdir(self.dir) if name.endswith('.tmp43')]

    def test_writes_the_exact_text_and_leaves_no_temp_file(self):
        text = 'a: 1\r\n# comment \u00e9\r\nb: 2'
        sp.write_atomic(self.target, text)
        with open(self.target, 'rb') as handle:
            self.assertEqual(handle.read(), text.encode('utf-8'))
        self.assertEqual(self.tmp_files(), [])

    def test_replaces_an_existing_file_and_keeps_its_mode(self):
        with open(self.target, 'w') as handle:
            handle.write('old')
        os.chmod(self.target, 0o640)
        sp.write_atomic(self.target, 'new')
        self.assertEqual(read(self.target), 'new')
        self.assertEqual(stat.S_IMODE(os.stat(self.target).st_mode), 0o640)

    def test_a_failure_after_the_temp_write_leaves_the_target_unchanged(self):
        with open(self.target, 'w') as handle:
            handle.write('original')
        with mock.patch.object(sp.os, 'replace', side_effect=OSError('disk went away')):
            with self.assertRaises(OSError):
                sp.write_atomic(self.target, 'half written text')
        self.assertEqual(read(self.target), 'original')
        self.assertEqual(self.tmp_files(), [])
        self.assertEqual(sorted(os.listdir(self.dir)), ['out.yaml'])

    def test_a_failure_before_any_target_exists_leaves_nothing(self):
        with mock.patch.object(sp.os, 'replace', side_effect=OSError('nope')):
            with self.assertRaises(OSError):
                sp.write_atomic(self.target, 'text')
        self.assertEqual(os.listdir(self.dir), [])


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = self._tmp.name

    def test_snapshot_of_the_fixture(self):
        from core import ship_fingerprint, ship_scene
        ship = make_ship_dir(self.root)
        snap = sp.snapshot(ship)
        self.assertEqual(snap['format'], 1)
        self.assertEqual(snap['slug'], 'fixture')
        self.assertEqual(snap['fingerprint'], ship_fingerprint.fingerprint_ship_dir(ship))
        self.assertEqual(snap['grid_center'], ship_scene.grid_center_for(yaml.safe_load(read(DECKPLAN))))
        self.assertEqual(len(snap['grid_center']), 2)
        self.assertEqual(snap['rotation'], 0)
        self.assertEqual(snap['rotation_errors'], [])
        self.assertEqual(snap['deck_spacing'], 3.5)
        self.assertEqual(snap['items'], sp.owned_items(read(DECKPLAN)))
        self.assertEqual(list(snap), ['format', 'slug', 'fingerprint', 'grid_center', 'rotation',
                                      'rotation_errors', 'deck_spacing', 'items'])
        json.dumps(snap, allow_nan=False)

    def test_an_explicit_slug_wins_over_the_directory_name(self):
        self.assertEqual(sp.snapshot(make_ship_dir(self.root), slug='other')['slug'], 'other')

    def test_deck_spacing_defaults_to_3_2(self):
        ship = make_ship_dir(self.root, model_text=None)
        self.assertEqual(sp.snapshot(ship)['deck_spacing'], 3.2)
        ship = make_ship_dir(self.root, model_text='scale_note: x\n', name='other')
        self.assertEqual(sp.snapshot(ship)['deck_spacing'], 3.2)

    def test_a_bad_deck_spacing_is_refused(self):
        ship = make_ship_dir(self.root, model_text='deck_spacing: wide\n')
        with self.assertRaises(sp.SpliceError):
            sp.snapshot(ship)

    def test_mixed_rotation_is_reported_not_guessed(self):
        text = read(DECKPLAN).replace('rotation: 0', 'rotation: 90')
        snap = sp.snapshot(make_ship_dir(self.root, text))
        self.assertIsNone(snap['rotation'])
        self.assertTrue(snap['rotation_errors'])
        self.assertIn('deck_a: rotation 90', snap['rotation_errors'])

    def test_a_common_rotation_is_an_int(self):
        text = read(DECKPLAN).replace('rotation: 0', 'rotation: 90').replace('  level: 2\n', '  level: 2\n  rotation: 90.0\n')
        self.assertEqual(sp.snapshot(make_ship_dir(self.root, text))['rotation'], 90)

    def test_no_decks_reads_rotation_zero(self):
        snap = sp.snapshot(make_ship_dir(self.root, 'name: Empty\n'))
        self.assertEqual((snap['rotation'], snap['items'], snap['grid_center']), (0, {}, None))

    def test_a_missing_deckplan_or_a_broken_one_is_a_splice_error(self):
        os.makedirs(os.path.join(self.root, 'none'))
        with self.assertRaises(sp.SpliceError):
            sp.snapshot(os.path.join(self.root, 'none'))
        with self.assertRaises(sp.SpliceError):
            sp.snapshot(make_ship_dir(self.root, 'a: &x 1\nb: *x\n', name='anchors'))

    def test_snapshot_never_writes_into_the_ship_directory(self):
        ship = make_ship_dir(self.root)
        before = sorted(os.listdir(ship))
        sp.snapshot(ship)
        self.assertEqual(sorted(os.listdir(ship)), before)


class SnapshotCliTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = self._tmp.name
        self.work = os.path.join(self.root, 'work')

    def run_main(self, *argv):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            code = sp.main(list(argv))
        return code, err.getvalue()

    def test_writes_the_owned_json_and_exits_zero(self):
        ship = make_ship_dir(self.root, name='fix')
        code, err = self.run_main('snapshot', 'fix', '--ship-dir', ship, '--work-dir', self.work)
        self.assertEqual((code, err), (0, ''))
        data = json.loads(read(os.path.join(self.work, 'fix.owned.json')))
        self.assertEqual(data['format'], 1)
        self.assertEqual(data['slug'], 'fix')
        self.assertEqual(list(data['items']), FIXTURE_IDS)
        self.assertEqual(os.listdir(self.work), ['fix.owned.json'])

    def test_a_bad_slug_exits_two_and_writes_nothing(self):
        ship = make_ship_dir(self.root, name='fix')
        for slug in ('../fix', 'Fix', 'fix/x', '', '-a'):
            code, err = self.run_main('snapshot', slug, '--ship-dir', ship, '--work-dir', self.work)
            self.assertEqual(code, 2, slug)
            self.assertIn('slug', err)
        self.assertFalse(os.path.exists(self.work))

    def test_a_splice_error_exits_two_with_the_message_and_writes_nothing(self):
        ship = make_ship_dir(self.root, 'a: &x 1\nb: *x\n', name='bad')
        code, err = self.run_main('snapshot', 'bad', '--ship-dir', ship, '--work-dir', self.work)
        self.assertEqual(code, 2)
        self.assertIn('alias', err)
        self.assertFalse(os.path.exists(os.path.join(self.work, 'bad.owned.json')))

    def test_a_missing_ship_exits_two(self):
        code, err = self.run_main('snapshot', 'nothere', '--ship-dir', os.path.join(self.root, 'nothere'),
                                  '--work-dir', self.work)
        self.assertEqual(code, 2)
        self.assertTrue(err)

    def test_the_script_runs_as_a_command_against_a_real_ship(self):
        script = os.path.join(_BLENDER_DIR, 'deckplan_splice.py')
        result = subprocess.run([sys.executable, script, 'snapshot', 'somnus', '--work-dir', self.work],
                                cwd=self.root, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('Traceback', result.stderr)
        data = json.loads(read(os.path.join(self.work, 'somnus.owned.json')))
        plan = yaml.safe_load(read(os.path.join(_REPO_ROOT, 'data', 'ships', 'somnus', 'deckplan.yaml')))
        rooms = [r['id'] for d in plan['decks'] for r in d.get('rooms', [])]
        doors = [d2['id'] for d in plan['decks'] for d2 in d.get('doors', [])]
        self.assertTrue(rooms and doors)
        for room in rooms:
            self.assertTrue(any(i.startswith(f'room:{room}:') for i in data['items']), room)
        for door in doors:
            self.assertIn(f'door:{door}', data['items'])
        self.assertEqual(sum(1 for v in data['items'].values() if v['kind'] == 'door'), len(doors))

    def test_other_real_ships_without_aliases_parse(self):
        for slug in ('demeter', 'patrol_gunboat'):
            snap = sp.snapshot(os.path.join(_REPO_ROOT, 'data', 'ships', slug))
            self.assertTrue(snap['items'], slug)
            self.assertEqual(snap['rotation_errors'], [], slug)


class ImportTests(unittest.TestCase):
    def test_module_imports_without_blender(self):
        self.assertNotIn('bpy', sys.modules)


if __name__ == '__main__':
    unittest.main()
