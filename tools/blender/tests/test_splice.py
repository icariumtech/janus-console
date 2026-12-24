"""
test_splice.py - stdlib unittest coverage for tools/blender/deckplan_splice.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_splice.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import difflib
import os
import sys
import unittest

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

    def test_a_rect_missing_the_chamfer_key_needs_a_key_insertion(self):
        edits = rect_edit(self.items, 'room:bridge:rect:1', chamfer=1)
        with self.assertRaises(sp.MissingKeyError) as ctx:
            sp.apply_edits(self.text, edits)
        self.assertIn('chamfer', str(ctx.exception))
        self.assertIsInstance(ctx.exception, sp.SpliceError)

    def test_sub_quantum_change_writes_nothing(self):
        edits = rect_edit(self.items, 'room:bridge:rect:0', x=22.0004)
        self.assertIs(sp.apply_edits(self.text, edits), self.text)


class ImportTests(unittest.TestCase):
    def test_module_imports_without_blender(self):
        self.assertNotIn('bpy', sys.modules)


if __name__ == '__main__':
    unittest.main()
