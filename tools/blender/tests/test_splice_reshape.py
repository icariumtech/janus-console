"""
test_splice_reshape.py - stdlib unittest coverage for the reshape half of tools/blender/deckplan_splice.py:
a room that becomes a polygon, key insertion, and hole-list changes.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_splice_reshape.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import difflib
import os
import re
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
RESHAPE = os.path.join(FIXTURES, 'deckplan_reshape.yaml')


def read(path):
    with open(path, encoding='utf-8', newline='') as handle:
        return handle.read()


def polygon(points, holes=None):
    return shapes.Shape('polygon', {'polygon': [list(p) for p in points],
                                    'holes': [[list(p) for p in h] for h in (holes or [])]})


def line_ops(old, new):
    a, b = old.splitlines(keepends=True), new.splitlines(keepends=True)
    return [op for op in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if op[0] != 'equal']


def room_lines(text, room_id):
    """[first, last) line indexes of the room mapping `- id: <room_id>` in the fixture layout."""
    lines = text.splitlines()
    start = next(i for i, line in enumerate(lines) if line == f'  - id: {room_id}')
    end = start + 1
    while end < len(lines) and not re.match(r'  - id: |  doors:', lines[end]):
        end += 1
    return start, end


LAB_POLYGON = [[22, 25], [30, 25], [30, 28], [26, 32], [22, 32]]


class FixtureTests(unittest.TestCase):
    def test_fixture_parses_and_holds_every_room_and_door_style(self):
        data = yaml.safe_load(read(RESHAPE))
        rooms = {r['id']: r for r in data['decks'][0]['rooms']}
        self.assertEqual(list(rooms), ['lab', 'hall', 'ring', 'plate', 'cabin', 'vault', 'plain', 'ledge', 'slab'])
        self.assertEqual(len(rooms['lab']['rects']), 1)
        self.assertEqual(len(rooms['hall']['rects']), 3)
        self.assertEqual(set(rooms['ring']['circle']), {'cx', 'cy', 'r'})
        self.assertEqual(rooms['plate']['rects'][0]['chamfer'], 1)
        self.assertNotIn('holes', rooms['cabin'])
        self.assertEqual(len(rooms['vault']['holes']), 1)
        self.assertNotIn('chamfer', rooms['plain']['rects'][0])
        doors = {d['id']: d for d in data['decks'][0]['doors']}
        self.assertEqual(doors['wide_door']['width'], 2)
        self.assertNotIn('width', doors['plain_door'])
        self.assertNotIn('width', doors['block_door'])

    def test_every_room_has_a_comment_inside_or_beside_its_geometry(self):
        text = read(RESHAPE)
        for room_id in ('lab', 'hall', 'ring', 'plate', 'cabin', 'vault', 'ledge', 'slab'):
            start, end = room_lines(text, room_id)
            block = '\n'.join(text.splitlines()[start:end])
            self.assertIn('#', block, room_id)

    def test_owned_rooms_indexes_every_room_with_its_kind_and_shape_keys(self):
        rooms = sp.owned_rooms(read(RESHAPE))
        self.assertEqual(list(rooms)[:3], ['room:lab', 'room:hall', 'room:ring'])
        self.assertEqual(rooms['room:lab']['kind'], 'rects')
        self.assertEqual(rooms['room:lab']['shape_keys'], ['rects'])
        self.assertEqual(rooms['room:ring']['kind'], 'circle')
        self.assertEqual(rooms['room:vault']['kind'], 'polygon')
        self.assertEqual(rooms['room:vault']['shape_keys'], ['polygon', 'holes'])
        self.assertEqual(rooms['room:lab']['deck_id'], 'deck_r')


class OneRectBecomesPolygonTests(unittest.TestCase):
    def setUp(self):
        self.text = read(RESHAPE)
        self.items = sp.owned_items(self.text)
        self.new = sp.apply_edits(self.text, {}, {'room:lab': polygon(LAB_POLYGON)})

    def test_the_room_is_found_under_its_new_id_and_the_old_id_is_gone(self):
        after = sp.owned_items(self.new)
        self.assertIn('room:lab:polygon', after)
        self.assertNotIn('room:lab:rect:0', after)
        self.assertEqual(after['room:lab:polygon']['kind'], 'polygon')
        self.assertEqual(after['room:lab:polygon']['values']['polygon'], LAB_POLYGON)
        self.assertEqual(after['room:lab:polygon']['values']['holes'], [])

    def test_every_other_owned_item_is_unchanged(self):
        after = sp.owned_items(self.new)
        for jid, item in self.items.items():
            if jid != 'room:lab:rect:0':
                self.assertEqual(after[jid], item, jid)

    def test_polygon_takes_the_position_the_rects_key_had(self):
        lines = self.new.splitlines()
        start, end = room_lines(self.new, 'lab')
        block = lines[start:end]
        self.assertEqual(block[:3], ['  - id: lab', '    name: LAB', '    polygon:'])
        self.assertEqual(block[3:8][0], '    - [22, 25]')
        self.assertNotIn('    rects:', block)

    def test_every_changed_line_lies_inside_the_lab_room(self):
        old_start, old_end = room_lines(self.text, 'lab')
        ops = line_ops(self.text, self.new)
        self.assertTrue(ops)
        for tag, i1, i2, j1, j2 in ops:
            self.assertGreaterEqual(i1, old_start)
            self.assertLessEqual(i2, old_end)

    def test_name_description_and_poi_lines_are_byte_identical(self):
        for needle in ('    name: LAB\n', '    description: Chemistry lab. Do not change.\n',
                       '    poi:\n    - {id: bench, name: Bench, x: 24, y: 27}\n'):
            self.assertIn(needle, self.new)

    def test_the_comment_inside_the_old_rects_list_survives_as_a_comment_only_line_after_the_polygon(self):
        lines = self.new.splitlines()
        last = lines.index('    - [22, 32]   # main bay')
        self.assertEqual(lines[last + 1], '    # survey footprint')
        self.assertEqual(lines[last + 2], '    # keep clear of the pipes')

    def test_every_comment_of_the_original_is_still_present(self):
        from collections import Counter
        self.assertEqual(Counter(sp.comments(self.text)), Counter(sp.comments(self.new)))

    def test_a_second_export_after_the_conversion_writes_nothing(self):
        again = sp.apply_edits(self.new, {'room:lab:polygon': polygon(LAB_POLYGON)})
        self.assertEqual(again, self.new)
        self.assertIs(again, self.new)

    def test_the_result_still_parses_to_the_same_data_outside_the_geometry(self):
        old = yaml.safe_load(self.text)
        new = yaml.safe_load(self.new)
        for data in (old, new):
            for room in data['decks'][0]['rooms']:
                for key in ('rects', 'polygon', 'circle', 'holes'):
                    room.pop(key, None)
        self.assertEqual(old, new)


if __name__ == '__main__':
    unittest.main()
