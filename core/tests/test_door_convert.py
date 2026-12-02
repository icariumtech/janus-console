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

from core.door_convert import convert_text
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


class NoReDumpTests(SimpleTestCase):
    """D-14: the converter never loads and re-writes the whole YAML document."""

    def test_module_source_has_no_yaml_dump(self):
        source = MODULE_PATH.read_text(encoding='utf-8')
        self.assertIsNone(re.search(r'\bsafe_dump\b|\byaml\.dump\b|\bdump_all\b|import\s+.*\bdump\b', source))
