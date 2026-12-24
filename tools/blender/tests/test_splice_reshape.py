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


def comment_counter(text):
    from collections import Counter
    return Counter(sp.comments(text))


def only_inside(case, old, new, start, end):
    """Assert every changed line of `old` lies in the [start, end) line range."""
    ops = line_ops(old, new)
    case.assertTrue(ops)
    for tag, i1, i2, j1, j2 in ops:
        case.assertGreaterEqual(i1, start)
        case.assertLessEqual(i2, end)
    return ops


class ConversionSourceTests(unittest.TestCase):
    """Each source kind of a reshape (single rect, several rects, circle, chamfered rect, block rect)."""

    def setUp(self):
        self.text = read(RESHAPE)
        self.items = sp.owned_items(self.text)

    def convert(self, room_id, points, holes=None):
        new = sp.apply_edits(self.text, {}, {f'room:{room_id}': polygon(points, holes)})
        after = sp.owned_items(new)
        self.assertEqual(after[f'room:{room_id}:polygon']['values']['polygon'], [list(p) for p in points])
        for jid in self.items:
            if jid.startswith(f'room:{room_id}:'):
                self.assertNotIn(jid, after)
            else:
                self.assertEqual(after[jid], self.items[jid], jid)
        self.assertEqual(comment_counter(new), comment_counter(self.text))
        start, end = room_lines(self.text, room_id)
        only_inside(self, self.text, new, start, end)
        return new

    def test_three_rects_become_one_polygon_room(self):
        new = self.convert('hall', [[5, 6], [15, 6], [15, 15], [5, 15]])
        self.assertIn('    type: corridor\n    polygon:\n    - [5, 6]\n', new)
        self.assertIn('    description: A long hall.\n', new)
        self.assertNotIn('room:hall:rect:1', sp.owned_items(new))

    def test_the_comments_between_the_rects_follow_the_new_polygon_in_order(self):
        new = self.convert('hall', [[5, 6], [15, 6], [15, 15], [5, 15]])
        lines = new.splitlines()
        last = lines.index('    - [5, 15]')
        self.assertEqual(lines[last + 1:last + 4], ['    # east leg', '    # between the legs', '    # south leg'])
        self.assertEqual(lines[last + 4], '    description: A long hall.')

    def test_a_circle_becomes_a_polygon_room(self):
        new = self.convert('ring', [[37, 10], [40, 7], [43, 10], [40, 13]])
        self.assertNotIn('circle:', new)
        self.assertIn('    - [40, 13]   # round room\n', new)
        self.assertIn('    description: A round room.\n', new)

    def test_a_chamfered_rect_becomes_a_polygon_room_with_unequal_legs(self):
        new = self.convert('plate', [[31, 20], [34, 20], [36, 22], [36, 24], [30, 24], [30, 21]])
        self.assertNotIn('chamfer:', new.split('  - id: plate')[1].split('  - id: cabin')[0])
        self.assertIn('    status: SEALED\n', new)
        self.assertIn('# chamfered corner', new)

    def test_a_block_mapping_rect_becomes_a_polygon_room(self):
        new = self.convert('plain', [[40, 20], [43, 20], [43, 24], [40, 23]])
        self.assertNotIn('      w: 3', new)
        self.assertIn('    description: A rect written as a block mapping.\n', new)

    def test_a_reshaped_room_with_a_hole_writes_the_holes_block(self):
        new = self.convert('lab', LAB_POLYGON, [[[23, 26], [25, 26], [25, 28]]])
        self.assertIn('    holes:\n    - - [23, 26]\n      - [25, 26]\n      - [25, 28]   # main bay\n', new)
        self.assertEqual(sp.owned_items(new)['room:lab:polygon']['values']['holes'], [[[23, 26], [25, 26], [25, 28]]])

    def test_the_converted_room_keeps_the_item_column_of_the_old_text(self):
        text = self.text.replace('    - {x: 22, y: 25, w: 8, h: 7}   # main bay',
                                 '      - {x: 22, y: 25, w: 8, h: 7}   # main bay').replace('    # survey footprint\n', '')
        new = sp.apply_edits(text, {}, {'room:lab': polygon(LAB_POLYGON)})
        self.assertIn('    polygon:\n      - [22, 25]\n', new)


class KeyInsertionTests(unittest.TestCase):
    def setUp(self):
        self.text = read(RESHAPE)
        self.items = sp.owned_items(self.text)

    def rect(self, jid, **changes):
        values = dict(self.items[jid]['values'])
        values.update(changes)
        return {jid: shapes.Shape('rect', values)}

    def door(self, jid, **changes):
        values = dict(self.items[jid]['values'])
        values.update(changes)
        return {jid: shapes.Shape('door', values)}

    def assert_one_line_changed_by_insertion(self, new, old_line, new_line):
        ops = line_ops(self.text, new)
        self.assertEqual(len(ops), 1)
        tag, i1, i2, j1, j2 = ops[0]
        self.assertEqual((tag, i2 - i1, j2 - j1), ('replace', 1, 1))
        self.assertEqual(self.text.splitlines()[i1], old_line)
        self.assertEqual(new.splitlines()[j1], new_line)

    def assert_one_line_inserted(self, new):
        ops = line_ops(self.text, new)
        self.assertEqual(len(ops), 1)
        tag, i1, i2, j1, j2 = ops[0]
        self.assertEqual((tag, i2 - i1, j2 - j1), ('insert', 0, 1))
        return new.splitlines(), j1

    def test_chamfer_is_inserted_as_the_last_pair_of_a_flow_rect(self):
        new = sp.apply_edits(self.text, self.rect('room:lab:rect:0', chamfer=2))
        self.assert_one_line_changed_by_insertion(
            new, '    - {x: 22, y: 25, w: 8, h: 7}   # main bay',
            '    - {x: 22, y: 25, w: 8, h: 7, chamfer: 2}   # main bay')
        self.assertEqual(sp.owned_items(new)['room:lab:rect:0']['values']['chamfer'], 2)

    def test_chamfer_is_inserted_as_a_new_line_of_a_block_rect(self):
        new = sp.apply_edits(self.text, self.rect('room:plain:rect:0', chamfer=1))
        lines, at = self.assert_one_line_inserted(new)
        self.assertEqual(lines[at], '      chamfer: 1')
        self.assertEqual(lines[at - 1], '      h: 3')
        self.assertEqual(sp.owned_items(new)['room:plain:rect:0']['values']['chamfer'], 1)

    def test_a_chamfer_that_exists_is_replaced_and_never_duplicated(self):
        new = sp.apply_edits(self.text, self.rect('room:plate:rect:0', chamfer=2))
        self.assertEqual(new.count('chamfer'), self.text.count('chamfer'))
        self.assertIn('chamfer: 2}   # chamfered corner', new)

    def test_door_width_is_inserted_into_a_flow_door(self):
        new = sp.apply_edits(self.text, self.door('door:plain_door', width=2))
        self.assert_one_line_changed_by_insertion(
            new,
            '  - {id: plain_door, rooms: [hall, plain], type: standard, status: LOCKED, position: {x: 8, y: 14, angle: 90}}',
            '  - {id: plain_door, rooms: [hall, plain], type: standard, status: LOCKED, position: {x: 8, y: 14, angle: 90}, width: 2}')
        self.assertEqual(sp.owned_items(new)['door:plain_door']['values']['width'], 2)

    def test_door_width_is_inserted_into_a_block_door_after_its_last_pair(self):
        new = sp.apply_edits(self.text, self.door('door:block_door', width=1.5))
        lines, at = self.assert_one_line_inserted(new)
        self.assertEqual(lines[at], '    width: 1.5')
        self.assertEqual(lines[at - 1], '      angle: 180   # faces south')
        self.assertEqual(sp.owned_items(new)['door:block_door']['values']['width'], 1.5)

    def test_a_door_with_no_width_key_and_a_width_of_one_writes_nothing(self):
        self.assertIs(sp.apply_edits(self.text, self.door('door:plain_door', width=1)), self.text)

    def test_a_missing_angle_is_inserted_into_the_position_mapping(self):
        text = self.text.replace('position: {x: 8, y: 14, angle: 90}', 'position: {x: 8, y: 14}')
        items = sp.owned_items(text)
        values = dict(items['door:plain_door']['values'], angle=90)
        new = sp.apply_edits(text, {'door:plain_door': shapes.Shape('door', values)})
        self.assertIn('position: {x: 8, y: 14, angle: 90}', new)

    def test_a_polygon_room_without_holes_gains_a_holes_block_after_the_polygon(self):
        hole = [[3, 6], [5, 6], [5, 8]]
        values = dict(self.items['room:cabin:polygon']['values'], holes=[hole])
        new = sp.apply_edits(self.text, {'room:cabin:polygon': shapes.Shape('polygon', values)})
        ops = line_ops(self.text, new)
        self.assertEqual(len(ops), 1)
        tag, i1, i2, j1, j2 = ops[0]
        self.assertEqual((tag, i2 - i1, j2 - j1), ('insert', 0, 4))
        lines = new.splitlines()
        self.assertEqual(lines[j1 - 1], '    - [2, 9]')
        self.assertEqual(lines[j1:j2], ['    holes:', '    - - [3, 6]', '      - [5, 6]', '      - [5, 8]'])
        self.assertEqual(lines[j2], '    description: A cabin without holes.')
        self.assertEqual(sp.owned_items(new)['room:cabin:polygon']['values']['holes'], [hole])

    def test_holes_after_a_flow_polygon_go_directly_after_the_polygon_pair(self):
        hole = [[21, 2], [22, 2], [22, 3]]
        values = dict(self.items['room:ledge:polygon']['values'], holes=[hole])
        new = sp.apply_edits(self.text, {'room:ledge:polygon': shapes.Shape('polygon', values)})
        lines = new.splitlines()
        at = lines.index('              [24, 4], [20, 4]]')
        self.assertEqual(lines[at + 1:at + 4], ['    holes:', '    - - [21, 2]', '      - [22, 2]'])
        self.assertEqual(comment_counter(new), comment_counter(self.text))

    def test_an_empty_holes_list_is_replaced_and_never_duplicated(self):
        hole = [[31, 2], [33, 2], [33, 4]]
        values = dict(self.items['room:slab:polygon']['values'], holes=[hole])
        new = sp.apply_edits(self.text, {'room:slab:polygon': shapes.Shape('polygon', values)})
        start, end = room_lines(new, 'slab')
        block = '\n'.join(new.splitlines()[start:end])
        self.assertEqual(block.count('holes:'), 1)
        self.assertIn('# none yet', block)
        self.assertEqual(sp.owned_items(new)['room:slab:polygon']['values']['holes'], [hole])
        self.assertEqual(comment_counter(new), comment_counter(self.text))

    def test_an_insertion_keeps_every_other_key_in_order(self):
        new = sp.apply_edits(self.text, self.door('door:block_door', width=3))
        keys = list(yaml.safe_load(new)['decks'][0]['doors'][2])
        self.assertEqual(keys, ['id', 'rooms', 'type', 'status', 'position', 'width'])


class HoleListTests(unittest.TestCase):
    def setUp(self):
        self.text = read(RESHAPE)
        self.items = sp.owned_items(self.text)
        self.vault = self.items['room:vault:polygon']['values']
        self.old_hole = self.vault['holes'][0]

    def edit(self, text, holes, room='vault'):
        items = sp.owned_items(text)
        values = dict(items[f'room:{room}:polygon']['values'], holes=holes)
        return sp.apply_edits(text, {f'room:{room}:polygon': shapes.Shape('polygon', values)})

    def test_adding_a_hole_loop_appends_one_item_to_the_holes_list(self):
        extra = [[15, 25], [17, 25], [17, 27]]
        new = self.edit(self.text, [self.old_hole, extra])
        ops = line_ops(self.text, new)
        self.assertEqual(len(ops), 1)
        tag, i1, i2, j1, j2 = ops[0]
        self.assertEqual((tag, i2 - i1, j2 - j1), ('insert', 0, 3))
        self.assertEqual(new.splitlines()[j1:j2], ['    - - [15, 25]', '      - [17, 25]', '      - [17, 27]'])
        self.assertEqual(sp.owned_items(new)['room:vault:polygon']['values']['holes'], [self.old_hole, extra])

    def test_a_hole_with_one_more_vertex_gets_one_inserted_line(self):
        bigger = [[12, 22], [14, 22], [14, 24], [13, 25], [12, 24]]
        new = self.edit(self.text, [bigger])
        ops = line_ops(self.text, new)
        self.assertEqual(len(ops), 1)
        tag, i1, i2, j1, j2 = ops[0]
        self.assertEqual((tag, i2 - i1, j2 - j1), ('insert', 0, 1))
        self.assertEqual(new.splitlines()[j1], '      - [13, 25]')

    def test_removing_the_only_hole_removes_the_key_and_keeps_its_comments(self):
        new = self.edit(self.text, [])
        start, end = room_lines(new, 'vault')
        self.assertNotIn('holes:', '\n'.join(new.splitlines()[start:end]))
        self.assertIn('    # hole corner\n', new)
        self.assertIn('    # inside the hole\n', new)
        self.assertEqual(sp.owned_items(new)['room:vault:polygon']['values']['holes'], [])
        self.assertEqual(comment_counter(new), comment_counter(self.text))
        self.assertIn('    description: A vault with one hole.\n', new)

    def test_removing_one_of_two_holes_leaves_its_comment_behind(self):
        extra = [[15, 25], [17, 25], [17, 27]]
        two = self.edit(self.text, [self.old_hole, extra])
        new = self.edit(two, [extra])
        self.assertEqual(sp.owned_items(new)['room:vault:polygon']['values']['holes'], [extra])
        self.assertIn('# hole corner', new)
        self.assertIn('# inside the hole', new)
        self.assertEqual(comment_counter(new), comment_counter(two))
        self.assertNotIn('[12, 22]', new)

    def test_removing_the_last_of_two_holes_restores_the_original_text(self):
        extra = [[15, 25], [17, 25], [17, 27]]
        two = self.edit(self.text, [self.old_hole, extra])
        new = self.edit(two, [self.old_hole])
        self.assertEqual(new, self.text)

    def test_adding_a_hole_before_an_existing_one(self):
        extra = [[11, 21], [11, 22], [12, 21]]
        new = self.edit(self.text, [extra, self.old_hole])
        self.assertEqual(sp.owned_items(new)['room:vault:polygon']['values']['holes'], [extra, self.old_hole])
        self.assertEqual(comment_counter(new), comment_counter(self.text))

    def test_a_flow_holes_list_gains_and_loses_a_loop(self):
        text = self.text.replace('''    holes:
    - - [12, 22]
      - [14, 22]   # hole corner
      # inside the hole
      - [14, 24]
      - [12, 24]
''', '    holes: [[[12, 22], [14, 22], [14, 24], [12, 24]]]\n')
        self.assertNotEqual(text, self.text)
        extra = [[15, 25], [17, 25], [17, 27]]
        two = self.edit(text, [self.old_hole, extra])
        self.assertIn('holes: [[[12, 22], [14, 22], [14, 24], [12, 24]], [[15, 25], [17, 25], [17, 27]]]', two)
        back = self.edit(two, [self.old_hole])
        self.assertEqual(back, text)

    def test_a_block_list_of_flow_loops_gains_and_loses_a_loop(self):
        text = self.text.replace('''    - - [12, 22]
      - [14, 22]   # hole corner
      # inside the hole
      - [14, 24]
      - [12, 24]
''', '    - [[12, 22], [14, 22], [14, 24], [12, 24]]\n')
        self.assertNotEqual(text, self.text)
        extra = [[15, 25], [17, 25], [17, 27]]
        two = self.edit(text, [self.old_hole, extra])
        self.assertIn('    - [[12, 22], [14, 22], [14, 24], [12, 24]]\n    - [[15, 25], [17, 25], [17, 27]]\n', two)
        back = self.edit(two, [self.old_hole])
        self.assertEqual(back, text)

    def test_the_hole_count_change_keeps_every_other_line(self):
        extra = [[15, 25], [17, 25], [17, 27]]
        new = self.edit(self.text, [self.old_hole, extra])
        start, end = room_lines(self.text, 'vault')
        only_inside(self, self.text, new, start, end)


class AllowlistTests(unittest.TestCase):
    def test_an_insertion_changes_only_the_inserted_key(self):
        text = read(RESHAPE)
        items = sp.owned_items(text)
        values = dict(items['door:plain_door']['values'], width=2)
        new = sp.apply_edits(text, {'door:plain_door': shapes.Shape('door', values)})
        before, after = yaml.safe_load(text), yaml.safe_load(new)
        for data, width in ((before, None), (after, 2)):
            door = data['decks'][0]['doors'][1]
            self.assertEqual(door.pop('width', None), width)
        self.assertEqual(before, after)


if __name__ == '__main__':
    unittest.main()
