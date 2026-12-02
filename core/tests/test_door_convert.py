"""
Door conversion engine tests (Phase 37 Plan 04, DOOR-01).

core/door_convert.py is a pure text-in, text-out surgical patcher: it pins door ids, replaces
`along` doors by a fixed `position`, and rewrites BROKEN to DAMAGED by editing only door lines or
blocks. The fixtures are the six frozen legacy deckplans in core/tests/fixtures/doors/legacy and the
oracle is before_snapshots.json, recorded by the real TypeScript normalizer (plan 37-02).
"""
import difflib
import json
import re
from pathlib import Path

import yaml
from django.test import SimpleTestCase

from core.door_contract import structural_errors
from core.door_convert import convert_text, verify_conversion
from core.door_geometry import ON_WALL_TOLERANCE, distance_to_wall, resolve_along

FIXTURES = Path(__file__).resolve().parent / 'fixtures' / 'doors'
SNAPSHOT_PATH = FIXTURES / 'before_snapshots.json'
MODULE_PATH = Path(__file__).resolve().parent.parent / 'door_convert.py'
ALL_SLUGS = ['campaign_ship', 'base_alpha', 'cronus', 'demeter', 'patrol_gunboat', 'somnus']

POS_TOL = 0.126
ANGLE_TOL = 0.01


def _legacy_text(slug):
    return (FIXTURES / 'legacy' / f'{slug}.deckplan.yaml').read_text(encoding='utf-8')


def _snapshots():
    with open(SNAPSHOT_PATH, encoding='utf-8') as fh:
        return json.load(fh)['slugs']


def _changed_line_pairs(before, after):
    """Pair up the replaced lines of a line diff: [(old_line, new_line), ...]."""
    a = before.splitlines()
    b = after.splitlines()
    pairs = []
    matcher = difflib.SequenceMatcher(None, a, b, autojunk=False)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == 'equal':
            continue
        assert tag == 'replace' and (i2 - i1) == (j2 - j1), (tag, a[i1:i2], b[j1:j2])
        pairs.extend(zip(a[i1:i2], b[j1:j2]))
    return pairs


class ConvertTextFlowTests(SimpleTestCase):
    """base_alpha: flow style, one door per line, three along doors and two position doors."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.before = _legacy_text('base_alpha')
        cls.result = convert_text(cls.before)

    def test_no_errors_and_three_converted(self):
        self.assertEqual(self.result.errors, [])
        self.assertEqual(len(self.result.converted), 3)
        self.assertEqual(self.result.pinned, [])
        self.assertEqual(self.result.id_map, {})
        self.assertTrue(self.result.changed)

    def test_exactly_three_lines_differ_each_only_by_the_along_token(self):
        pairs = _changed_line_pairs(self.before, self.result.text)
        self.assertEqual(len(pairs), 3)
        for old, new in pairs:
            self.assertEqual(
                re.sub(r'along: [0-9.]+', '@@', old),
                re.sub(r'position: \{x: [^,]+, y: [^,]+, angle: [^}]+\}', '@@', new),
            )
            self.assertIn('position: {x: ', new)

    def test_no_along_key_remains(self):
        self.assertNotIn('along', self.result.text)

    def test_position_doors_are_untouched_byte_for_byte(self):
        out_lines = self.result.text.splitlines()
        for line in self.before.splitlines():
            if 'position:' in line and 'along' not in line:
                self.assertIn(line, out_lines)

    def test_output_matches_the_oracle_per_door(self):
        out = yaml.safe_load(self.result.text)
        before = yaml.safe_load(self.before)
        doors_out = out['decks'][0]['doors']
        doors_before = before['decks'][0]['doors']
        snap = _snapshots()['base_alpha']['doors']
        self.assertEqual(len(doors_out), len(snap))
        for index, (door, old, entry) in enumerate(zip(doors_out, doors_before, snap)):
            resolved = entry['resolved']
            with self.subTest(door=door['id']):
                self.assertEqual(door['id'], resolved['id'])
                self.assertEqual(door['rooms'], old['rooms'])
                self.assertEqual(door['type'], old['type'])
                self.assertEqual(door['status'], old['status'])
                self.assertEqual(door.get('width'), old.get('width'))
                self.assertLessEqual(abs(door['position']['x'] - resolved['x']), POS_TOL)
                self.assertLessEqual(abs(door['position']['y'] - resolved['y']), POS_TOL)
                self.assertLessEqual(abs(door['position']['angle'] - resolved['angle']), ANGLE_TOL)

    def test_converted_records_the_written_numbers(self):
        out = yaml.safe_load(self.result.text)
        for deck_id, index, label, position, snapped in self.result.converted:
            written = out['decks'][0]['doors'][index]['position']
            self.assertEqual(deck_id, 'main')
            self.assertEqual(position, written)
            self.assertIsInstance(snapped, bool)


DIAGONAL_YAML = """\
name: Diagonal
decks:
- id: d1
  rooms:
  - id: poly_a
    polygon: [[0, 0], [7, 3], [0, 3]]
  - id: poly_b
    polygon: [[0, 0], [7, 0], [7, 3]]
  doors:
  - {id: diag_door, rooms: [poly_a, poly_b], type: standard, status: CLOSED, along: 0.3333333333333333, width: 1}
"""


class DiagonalWallPrecisionTests(SimpleTestCase):
    """x and y are written at the precision snap_to_wall selected, never a fixed 3 decimals."""

    def test_written_numbers_stay_within_1e_4_of_the_diagonal_wall(self):
        legacy = yaml.safe_load(DIAGONAL_YAML)
        deck = legacy['decks'][0]
        rooms_by_id = {room['id']: room for room in deck['rooms']}
        resolved = resolve_along(deck['doors'][0], rooms_by_id, 'diag_door')

        # Precondition: a fixed 3-decimal write would be off the wall, so this cannot pass vacuously.
        cut = (round(resolved.x, 3), round(resolved.y, 3))
        self.assertGreater(distance_to_wall(cut, resolved.wall), ON_WALL_TOLERANCE)

        result = convert_text(DIAGONAL_YAML)
        self.assertEqual(result.errors, [])
        self.assertEqual(len(result.converted), 1)

        written = yaml.safe_load(result.text)['decks'][0]['doors'][0]['position']
        self.assertLessEqual(distance_to_wall((written['x'], written['y']), resolved.wall), ON_WALL_TOLERANCE)
        self.assertEqual(result.converted[0][3], written)
        self.assertFalse(result.converted[0][4])  # not quarter-snapped

        # Four decimals here, so the text is not a fixed 3-decimal write.
        match = re.search(r'x: (\d+\.(\d+)), y: ', result.text)
        self.assertIsNotNone(match)
        self.assertEqual(len(match.group(2)), 4)


HEADER = """\
name: T
decks:
- id: d1
  rooms:
  - {id: a, rects: [{x: 0, y: 0, w: 4, h: 4}]}
  - {id: b, rects: [{x: 4, y: 0, w: 4, h: 4}]}
  - {id: c, rects: [{x: 0, y: 4, w: 4, h: 4}]}
  doors:
"""


def _doors(text):
    return yaml.safe_load(text)['decks'][0]['doors']


def _expected_ids_from_snapshot(slug, out_text):
    """Check id_map keys/values against the snapshot: derived_id of every authored_id-null door."""
    out = yaml.safe_load(out_text)
    decks = {deck['id']: deck for deck in out['decks']}
    expected = {}
    for entry in _snapshots()[slug]['doors']:
        if entry['authored_id'] is None:
            expected[entry['derived_id']] = decks[entry['deck']]['doors'][entry['index']]['id']
    return expected


class CronusBlockTests(SimpleTestCase):
    """cronus: block style, 82 along doors without ids and one explicit id (vehicle_ramp) as last key."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.before = _legacy_text('cronus')
        cls.pinned = convert_text(cls.before, 'pin')
        cls.full = convert_text(cls.before, 'all')

    def test_pin_adds_82_ids_and_the_three_named_ids(self):
        self.assertEqual(self.pinned.errors, [])
        self.assertEqual(len(self.pinned.pinned), 82)
        out = yaml.safe_load(self.pinned.text)
        doors = out['decks'][0]['doors']
        self.assertEqual(doors[0]['id'], 'muthur_door_0')
        self.assertEqual(doors[1]['id'], 'main_airlock_door_0')
        self.assertEqual(doors[2]['id'], 'main_airlock_door_1')

    def test_vehicle_ramp_id_is_unchanged_and_not_pinned(self):
        self.assertIn('    id: vehicle_ramp\n', self.pinned.text)
        self.assertNotIn('vehicle_ramp', [entry[3] for entry in self.pinned.pinned])
        self.assertEqual(self.pinned.text.count('id: vehicle_ramp'), 1)

    def test_pin_leaves_every_along_line_untouched(self):
        self.assertEqual(self.pinned.text.count('along: '), self.before.count('along: '))
        self.assertEqual(self.pinned.converted, [])

    def test_block_entry_layout_after_all(self):
        expected = (
            '  - rooms: [muthur, corridor_a]\n'
            '    position: {x: 26, y: 32, angle: 0}\n'
            '    width: 1.5\n'
            '    type: standard\n'
            '    status: LOCKED\n'
            '    id: muthur_door_0\n'
        )
        self.assertIn(expected, self.full.text)
        self.assertEqual(self.full.errors, [])
        self.assertEqual(len(self.full.converted), 82)

    def test_id_map_matches_the_snapshot_derived_keys(self):
        self.assertEqual(self.full.id_map, _expected_ids_from_snapshot('cronus', self.full.text))
        self.assertEqual(len(self.full.id_map), 82)


class DemeterFlowTests(SimpleTestCase):
    """demeter: flow style without ids, 70 position doors, one door whose two rooms are the same."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.before = _legacy_text('demeter')
        cls.result = convert_text(cls.before)

    def test_pins_70_unique_ids(self):
        self.assertEqual(self.result.errors, [])
        self.assertEqual(len(self.result.pinned), 70)
        ids = [new_id for _deck, _index, _old, new_id in self.result.pinned]
        self.assertEqual(len(set(ids)), 70)
        self.assertEqual(self.result.converted, [])

    def test_self_referential_door_gets_an_id_from_its_first_room(self):
        entry = [p for p in self.result.pinned if p[2] == 'corridor_2_b__corridor_2_b__4'][0]
        self.assertTrue(entry[3].startswith('corridor_2_b_door_'))

    def test_flow_id_is_inserted_right_after_the_opening_brace(self):
        line = '  - {id: janus_door_0, rooms: [janus, corridor_1], position: {x: 8, y: 65, angle: 90}, type: blast_door, status: CLOSED}'
        self.assertIn(line + '\n', self.result.text)

    def test_only_door_lines_changed(self):
        before = self.before.splitlines()
        after = self.result.text.splitlines()
        self.assertEqual(len(before), len(after))
        for old, new in zip(before, after):
            if old != new:
                self.assertTrue(old.startswith('  - {rooms: ['), old)
                self.assertEqual(new, old.replace('{rooms:', '{id: ' + new.split('{id: ')[1].split(',')[0] + ', rooms:', 1))

    def test_id_map_matches_the_snapshot_derived_keys(self):
        self.assertEqual(self.result.id_map, _expected_ids_from_snapshot('demeter', self.result.text))
        self.assertEqual(len(self.result.id_map), 70)

    def test_152_keys_over_cronus_and_demeter(self):
        cronus = convert_text(_legacy_text('cronus'))
        self.assertEqual(len(cronus.id_map) + len(self.result.id_map), 152)


class IdPinningTests(SimpleTestCase):

    def test_counter_continues_from_the_highest_existing_number(self):
        text = HEADER + (
            '  - {id: a_door_2, rooms: [a, b], type: standard, status: CLOSED, position: {x: 4, y: 1.5, angle: 90}}\n'
            '  - {rooms: [a, c], type: standard, status: CLOSED, position: {x: 1.5, y: 4, angle: 0}}\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertEqual(_doors(result.text)[1]['id'], 'a_door_3')

    def test_numbers_are_never_reused_after_a_gap(self):
        text = HEADER + (
            '  - {id: a_door_0, rooms: [a, b], type: standard, status: CLOSED, position: {x: 4, y: 1.5, angle: 90}}\n'
            '  - {id: a_door_5, rooms: [a, b], type: standard, status: CLOSED, position: {x: 4, y: 2.5, angle: 90}}\n'
            '  - {rooms: [a, c], type: standard, status: CLOSED, position: {x: 1.5, y: 4, angle: 0}}\n'
            '  - {rooms: [a, c], type: standard, status: CLOSED, position: {x: 2.5, y: 4, angle: 0}}\n'
        )
        result = convert_text(text)
        self.assertEqual([door['id'] for door in _doors(result.text)],
                         ['a_door_0', 'a_door_5', 'a_door_6', 'a_door_7'])

    def test_ids_are_unique_across_decks_and_follow_deck_then_door_order(self):
        text = (
            'decks:\n'
            '- id: d1\n'
            '  rooms:\n'
            '  - {id: x, rects: [{x: 0, y: 0, w: 4, h: 4}]}\n'
            '  - {id: y, rects: [{x: 4, y: 0, w: 4, h: 4}]}\n'
            '  doors:\n'
            '  - {rooms: [x, y], type: standard, status: CLOSED, along: 0.5}\n'
            '  - {rooms: [y, x], type: standard, status: CLOSED, along: 0.25}\n'
            '- id: d2\n'
            '  rooms:\n'
            '  - {id: x, rects: [{x: 0, y: 0, w: 4, h: 4}]}\n'
            '  - {id: y, rects: [{x: 4, y: 0, w: 4, h: 4}]}\n'
            '  doors:\n'
            '  - {rooms: [x, y], type: standard, status: CLOSED, along: 0.5}\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertEqual([p[3] for p in result.pinned], ['x_door_0', 'y_door_0', 'x_door_1'])
        self.assertEqual([(p[0], p[1]) for p in result.pinned], [('d1', 0), ('d1', 1), ('d2', 0)])
        self.assertEqual(result.id_map['x__y__0'], 'x_door_0')
        self.assertEqual(result.id_map['y__x__1'], 'y_door_0')

    def test_legacy_key_uses_the_index_in_the_original_list(self):
        text = HEADER + (
            '  - {id: keep, rooms: [a, b], type: standard, status: CLOSED, position: {x: 4, y: 1.5, angle: 90}}\n'
            '  - {rooms: [a, c], type: standard, status: CLOSED, position: {x: 1.5, y: 4, angle: 0}}\n'
        )
        self.assertEqual(list(convert_text(text).id_map), ['a__c__1'])

    def test_unsafe_room_id_is_refused_with_unchanged_text(self):
        text = (
            'decks:\n'
            '- id: d1\n'
            '  rooms:\n'
            "  - {id: 'bad,room}', rects: [{x: 0, y: 0, w: 4, h: 4}]}\n"
            '  - {id: b, rects: [{x: 4, y: 0, w: 4, h: 4}]}\n'
            '  doors:\n'
            "  - {rooms: ['bad,room}', b], type: standard, status: CLOSED, along: 0.5}\n"
        )
        result = convert_text(text)
        self.assertEqual(result.text, text)
        self.assertFalse(result.changed)
        self.assertTrue(result.errors)
        self.assertIn('bad,room}', result.errors[0])
        self.assertEqual(result.pinned, [])

    def test_blank_id_key_counts_as_no_id_and_is_replaced(self):
        flow = HEADER + "  - {id: '', rooms: [a, b], type: standard, status: CLOSED, along: 0.5}\n"
        result = convert_text(flow)
        self.assertEqual(result.errors, [])
        self.assertEqual(_doors(result.text)[0]['id'], 'a_door_0')
        self.assertEqual(result.text.count('id:'), flow.count('id:'))
        self.assertNotIn("id: ''", result.text)
        block = HEADER + '  - rooms: [a, b]\n    id:\n    along: 0.5\n'
        result = convert_text(block)
        self.assertEqual(result.errors, [])
        self.assertEqual(_doors(result.text)[0]['id'], 'a_door_0')
        self.assertEqual(result.text.count('id:'), block.count('id:'))
        self.assertNotIn('id:\n', result.text)


class BlockLayoutTests(SimpleTestCase):

    def test_trailing_comment_on_the_along_line_survives(self):
        text = HEADER + (
            '  - rooms: [a, b]\n'
            '    along: 0.5   # centre of the wall\n'
            '    id: keep_me\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertIn('    position: {x: 4, y: 2, angle: 90}   # centre of the wall\n', result.text)

    def test_along_on_the_dash_line(self):
        text = HEADER + (
            '  - along: 0.5\n'
            '    rooms: [a, b]\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertIn('  - position: {x: 4, y: 2, angle: 90}\n    rooms: [a, b]\n    id: a_door_0\n', result.text)

    def test_comments_between_entries_are_preserved(self):
        text = HEADER + (
            '  # the first door\n'
            '  - rooms: [a, b]\n'
            '    along: 0.5\n'
            '    # about the second\n'
            '  - rooms: [a, c]\n'
            '    along: 0.5\n'
            '  # trailing note\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        for comment in ('  # the first door\n', '    # about the second\n', '  # trailing note\n'):
            self.assertIn(comment, result.text)
        self.assertEqual([door['id'] for door in _doors(result.text)], ['a_door_0', 'a_door_1'])

    def test_crlf_files_keep_crlf_on_every_line(self):
        text = (HEADER + '  - rooms: [a, b]\n    along: 0.5\n').replace('\n', '\r\n')
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertIsNone(re.search(r'(?<!\r)\n', result.text))
        self.assertIn('id: a_door_0\r\n', result.text)

    def test_entry_at_end_of_file_without_a_final_newline(self):
        text = (HEADER + '  - rooms: [a, b]\n    along: 0.5').rstrip('\n')
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertTrue(result.text.endswith('    id: a_door_0'))
        self.assertEqual(_doors(result.text)[0]['id'], 'a_door_0')

    def test_dash_at_the_doors_key_indent_is_supported(self):
        text = (
            'decks:\n'
            '- id: d1\n'
            '  rooms:\n'
            '  - {id: a, rects: [{x: 0, y: 0, w: 4, h: 4}]}\n'
            '  - {id: b, rects: [{x: 4, y: 0, w: 4, h: 4}]}\n'
            '  doors:\n'
            '  - rooms: [a, b]\n'
            '    along: 0.5\n'
            '  - {rooms: [a, b], along: 0.25}\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertEqual(len(result.converted), 2)


class ExteriorTests(SimpleTestCase):

    def test_one_room_along_door_converts_and_pins_with_its_single_room(self):
        text = (
            'decks:\n'
            '- id: d1\n'
            '  rooms:\n'
            '  - {id: e, rects: [{x: 0, y: 0, w: 4, h: 2}]}\n'
            '  doors:\n'
            '  - {rooms: [e], type: standard, status: CLOSED, along: 0.25, width: 1}\n'
        )
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertEqual(result.pinned, [('d1', 0, 'e__exterior__0', 'e_door_0')])
        legacy = yaml.safe_load(text)['decks'][0]
        resolved = resolve_along(legacy['doors'][0], {'e': legacy['rooms'][0]}, 'e')
        written = _doors(result.text)[0]['position']
        self.assertLessEqual(distance_to_wall((written['x'], written['y']), resolved.wall), ON_WALL_TOLERANCE)


class StatusRewriteTests(SimpleTestCase):

    def test_broken_in_a_flow_entry_becomes_damaged(self):
        text = HEADER + '  - {id: x1, rooms: [a, b], type: standard, status: BROKEN, position: {x: 4, y: 1.5, angle: 90}}\n'
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertEqual(result.status_rewrites, 1)
        self.assertEqual(_doors(result.text)[0]['status'], 'DAMAGED')
        self.assertEqual(result.text, text.replace('BROKEN', 'DAMAGED'))

    def test_quote_style_is_kept(self):
        flow = HEADER + '  - {id: x1, rooms: [a, b], type: standard, status: "BROKEN", position: {x: 4, y: 1.5, angle: 90}}\n'
        self.assertEqual(convert_text(flow).text, flow.replace('BROKEN', 'DAMAGED'))
        block = HEADER + (
            "  - rooms: [a, b]\n"
            "    id: x1\n"
            "    position: {x: 4, y: 1.5, angle: 90}\n"
            "    status: 'BROKEN'  # was hit\n"
        )
        result = convert_text(block)
        self.assertEqual(result.status_rewrites, 1)
        self.assertEqual(result.text, block.replace('BROKEN', 'DAMAGED'))

    def test_pin_stage_does_not_rewrite_status(self):
        text = HEADER + '  - {rooms: [a, b], type: standard, status: BROKEN, position: {x: 4, y: 1.5, angle: 90}}\n'
        result = convert_text(text, 'pin')
        self.assertEqual(result.status_rewrites, 0)
        self.assertIn('status: BROKEN', result.text)

    def test_unknown_status_is_an_error_and_text_is_unchanged(self):
        text = HEADER + '  - {id: x1, rooms: [a, b], type: standard, status: broken, along: 0.5}\n'
        result = convert_text(text)
        self.assertEqual(result.text, text)
        self.assertTrue(any('status' in error for error in result.errors))


class StageTests(SimpleTestCase):

    def test_pin_then_convert_composes_to_all(self):
        before = _legacy_text('cronus')
        pinned = convert_text(before, 'pin')
        converted = convert_text(pinned.text, 'convert')
        full = convert_text(before, 'all')
        self.assertEqual(pinned.errors, [])
        self.assertEqual(converted.errors, [])
        self.assertEqual(converted.pinned, [])
        self.assertEqual(len(converted.converted), 82)
        self.assertEqual(converted.text, full.text)

    def test_convert_stage_refuses_doors_without_ids(self):
        before = _legacy_text('cronus')
        result = convert_text(before, 'convert')
        self.assertEqual(result.text, before)
        self.assertTrue(any('id' in error for error in result.errors))

    def test_unknown_stage_raises(self):
        with self.assertRaises(ValueError):
            convert_text('decks: []\n', 'bogus')


class EmptyDoorsTests(SimpleTestCase):

    def _assert_identity(self, text):
        result = convert_text(text)
        self.assertEqual(result.errors, [])
        self.assertEqual(result.text, text)
        self.assertFalse(result.changed)
        self.assertEqual((result.pinned, result.converted, result.status_rewrites), ([], [], 0))

    def test_no_doors_key(self):
        self._assert_identity('decks:\n- id: d1\n  rooms: []\n')

    def test_doors_null(self):
        self._assert_identity('decks:\n- id: d1\n  rooms: []\n  doors:\n')

    def test_doors_empty_list(self):
        self._assert_identity('decks:\n- id: d1\n  rooms: []\n  doors: []\n')

    def test_commented_out_doors(self):
        self._assert_identity(
            'decks:\n- id: d1\n  rooms: []\n  # doors:\n  #   - {rooms: [a, b], along: 0.5}\n'
        )

    def test_empty_document(self):
        self._assert_identity('')


class RefusalTests(SimpleTestCase):
    """Any error leaves the text equal to the input, with every cause listed."""

    def _assert_refused(self, text, fragment):
        result = convert_text(text)
        self.assertEqual(result.text, text)
        self.assertFalse(result.changed)
        self.assertEqual((result.pinned, result.converted, result.id_map), ([], [], {}))
        self.assertTrue(any(fragment in error for error in result.errors), result.errors)
        return result

    def test_implicit_door_is_reported_by_name(self):
        text = HEADER + '  - {id: x1, rooms: [a, b], type: standard}\n'
        self._assert_refused(text, 'x1')

    def test_unresolvable_door_is_reported(self):
        text = HEADER + '  - {id: x1, rooms: [a, nowhere], type: standard, along: 0.5}\n'
        self._assert_refused(text, 'nowhere')

    def test_every_cause_is_listed(self):
        text = HEADER + (
            '  - {id: x1, rooms: [a, nowhere], type: standard, along: 0.5}\n'
            '  - {id: x2, rooms: [a, b], type: standard}\n'
        )
        result = convert_text(text)
        self.assertEqual(len(result.errors), 2)

    def test_inline_door_list_is_refused_not_guessed(self):
        text = HEADER.replace('  doors:\n', '') + '  doors: [{rooms: [a, b], along: 0.5}]\n'
        self._assert_refused(text, 'door lists')

    def test_duplicate_ids_left_after_conversion_revert_the_text(self):
        text = HEADER + (
            '  - {id: x1, rooms: [a, b], type: standard, along: 0.5}\n'
            '  - {id: x1, rooms: [a, c], type: standard, along: 0.5}\n'
        )
        self._assert_refused(text, 'x1')

    def test_along_together_with_position_is_refused(self):
        text = HEADER + '  - {id: x1, rooms: [a, b], along: 0.5, position: {x: 4, y: 2, angle: 90}}\n'
        self._assert_refused(text, 'x1')

    def test_invalid_yaml(self):
        result = convert_text('decks: [\n')
        self.assertTrue(result.errors)
        self.assertEqual(result.text, 'decks: [\n')


class VerifyConversionTests(SimpleTestCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.before = _legacy_text('base_alpha')
        cls.after = convert_text(cls.before).text

    def test_a_correct_conversion_has_no_errors(self):
        self.assertEqual(verify_conversion(self.before, self.after, 'all'), [])
        self.assertEqual(verify_conversion(self.before, self.before, 'pin'), [])

    def test_swapped_door_pair_is_rejected(self):
        lines = self.after.split('\n')
        first = next(i for i, line in enumerate(lines) if 'command_center_door_0' in line)
        second = next(i for i, line in enumerate(lines) if 'mining_control_door_0' in line)
        lines[first], lines[second] = lines[second], lines[first]
        self.assertTrue(verify_conversion(self.before, '\n'.join(lines), 'all'))

    def test_changed_comment_line_outside_the_doors_block_is_rejected(self):
        before = '# fleet registry\n' + self.before
        after = '# fleet registry\n' + self.after
        self.assertEqual(verify_conversion(before, after, 'all'), [])
        mutated = after.replace('# fleet registry', '# fleet registrY', 1)
        errors = verify_conversion(before, mutated, 'all')
        self.assertTrue(errors)
        self.assertTrue(any('outside' in error for error in errors), errors)

    def test_reformatted_line_outside_the_doors_block_is_rejected(self):
        mutated = self.after.replace('name: Base Alpha', 'name:  Base Alpha', 1)
        self.assertTrue(verify_conversion(self.before, mutated, 'all'))

    def test_changed_comment_inside_a_door_block_is_rejected(self):
        before = HEADER + '  - rooms: [a, b]\n    # keep me\n    along: 0.5\n'
        good = convert_text(before)
        self.assertEqual(good.errors, [])
        self.assertIn('    # keep me\n', good.text)
        self.assertEqual(verify_conversion(before, good.text, 'all'), [])
        self.assertTrue(verify_conversion(before, good.text.replace('keep me', 'drop me'), 'all'))

    def test_other_key_changes_are_rejected(self):
        for old, new in (('type: standard', 'type: blast_door'), ('status: OPEN', 'status: CLOSED'),
                         ('rooms: [equipment_bay, main_corridor]', 'rooms: [equipment_bay, main_corridor, x]')):
            with self.subTest(old=old):
                self.assertTrue(verify_conversion(self.before, self.after.replace(old, new, 1), 'all'))

    def test_changed_existing_id_is_rejected(self):
        self.assertTrue(verify_conversion(self.before, self.after.replace('mining_control_door_0', 'renamed', 1), 'all'))

    def test_removed_door_is_rejected(self):
        lines = self.after.split('\n')
        index = next(i for i, line in enumerate(lines) if 'med_station_door_0' in line)
        del lines[index]
        self.assertTrue(verify_conversion(self.before, '\n'.join(lines), 'all'))

    def test_stage_limits_what_may_change(self):
        # an along replaced under stage 'pin', or an id added under stage 'convert', is a violation
        self.assertTrue(verify_conversion(self.before, self.after, 'pin'))
        pinned = convert_text(_legacy_text('cronus'), 'pin')
        self.assertTrue(verify_conversion(_legacy_text('cronus'), pinned.text, 'convert'))

    def test_diagonal_position_cut_to_three_decimals_is_rejected_by_name(self):
        good = convert_text(DIAGONAL_YAML).text
        self.assertEqual(verify_conversion(DIAGONAL_YAML, good, 'all'), [])
        self.assertIn('x: 2.3333,', good)
        mutated = good.replace('x: 2.3333,', 'x: 2.333,')
        errors = verify_conversion(DIAGONAL_YAML, mutated, 'all')
        self.assertTrue(errors)
        self.assertTrue(any('diag_door' in error for error in errors), errors)


class OrderingTests(SimpleTestCase):

    def test_door_order_and_rooms_are_preserved(self):
        for slug in ('cronus', 'demeter', 'somnus'):
            with self.subTest(slug=slug):
                before = yaml.safe_load(_legacy_text(slug))
                after = yaml.safe_load(convert_text(_legacy_text(slug)).text)
                self.assertEqual([d['id'] for d in before['decks']], [d['id'] for d in after['decks']])
                for deck_before, deck_after in zip(before['decks'], after['decks']):
                    self.assertEqual([d['rooms'] for d in deck_before['doors']], [d['rooms'] for d in deck_after['doors']])


class SixFixturesTests(SimpleTestCase):
    """All six frozen legacy deckplans through the whole engine."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.results = {slug: convert_text(_legacy_text(slug)) for slug in ALL_SLUGS}

    def test_no_errors_and_idempotent_second_pass(self):
        for slug, result in self.results.items():
            with self.subTest(slug=slug):
                self.assertEqual(result.errors, [])
                again = convert_text(result.text)
                self.assertEqual(again.errors, [])
                self.assertFalse(again.changed)
                self.assertEqual((again.pinned, again.converted, again.status_rewrites, again.id_map), ([], [], 0, {}))
                self.assertEqual(again.text, result.text)

    def test_totals(self):
        self.assertEqual(sum(len(r.pinned) for r in self.results.values()), 152)
        self.assertEqual(sum(len(r.converted) for r in self.results.values()), 117)
        self.assertEqual(sum(len(r.id_map) for r in self.results.values()), 152)

    def test_id_maps_match_the_snapshot(self):
        for slug, result in self.results.items():
            with self.subTest(slug=slug):
                self.assertEqual(result.id_map, _expected_ids_from_snapshot(slug, result.text))

    def test_every_converted_file_passes_structural_errors(self):
        for slug, result in self.results.items():
            with self.subTest(slug=slug):
                self.assertEqual(structural_errors(yaml.safe_load(result.text)['decks']), [])

    def test_positions_match_the_oracle_and_other_doors_are_identical(self):
        for slug, result in self.results.items():
            out = {deck['id']: deck for deck in yaml.safe_load(result.text)['decks']}
            legacy = {deck['id']: deck for deck in yaml.safe_load(_legacy_text(slug))['decks']}
            for entry in _snapshots()[slug]['doors']:
                door = out[entry['deck']]['doors'][entry['index']]
                old = legacy[entry['deck']]['doors'][entry['index']]
                resolved = entry['resolved']
                if resolved is None:
                    # demeter's one door the renderer already dropped (position off its wall): kept as authored
                    self.assertEqual(door['position'], old['position'])
                    continue
                with self.subTest(slug=slug, door=door['id']):
                    self.assertLessEqual(abs(door['position']['x'] - resolved['x']), POS_TOL)
                    self.assertLessEqual(abs(door['position']['y'] - resolved['y']), POS_TOL)
                    self.assertLessEqual(abs(door['position']['angle'] - resolved['angle']), ANGLE_TOL)
                    self.assertEqual(door.get('width', 1), resolved['width'])
                    self.assertEqual(door['type'], resolved['type'])
                    self.assertEqual(door['status'], resolved['status'])
                    if entry['form'] != 'along':
                        self.assertEqual(door['position'], old['position'])

    def test_all_117_written_positions_are_within_1e_4_of_their_walls(self):
        checked = 0
        for slug, result in self.results.items():
            out = {deck['id']: deck for deck in yaml.safe_load(result.text)['decks']}
            legacy = {deck['id']: deck for deck in yaml.safe_load(_legacy_text(slug))['decks']}
            for entry in _snapshots()[slug]['doors']:
                if entry['form'] != 'along':
                    continue
                deck = legacy[entry['deck']]
                old = deck['doors'][entry['index']]
                rooms_by_id = {room['id']: room for room in deck['rooms']}
                wall = resolve_along(old, rooms_by_id, 'independent').wall
                written = out[entry['deck']]['doors'][entry['index']]['position']
                with self.subTest(slug=slug, index=entry['index']):
                    self.assertLessEqual(distance_to_wall((written['x'], written['y']), wall), ON_WALL_TOLERANCE)
                checked += 1
        self.assertEqual(checked, 117)


class NoReDumpTests(SimpleTestCase):
    """D-14: the converter never loads and re-writes the whole YAML document."""

    def test_module_source_has_no_yaml_dump(self):
        source = MODULE_PATH.read_text(encoding='utf-8')
        self.assertIsNone(re.search(r'\bsafe_dump\b|\byaml\.dump\b|\bdump_all\b|import\s+.*\bdump\b', source))
