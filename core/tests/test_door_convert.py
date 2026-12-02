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


class NoReDumpTests(SimpleTestCase):
    """D-14: the converter never loads and re-writes the whole YAML document."""

    def test_module_source_has_no_yaml_dump(self):
        source = MODULE_PATH.read_text(encoding='utf-8')
        self.assertIsNone(re.search(r'\bsafe_dump\b|\byaml\.dump\b|\bdump_all\b|import\s+.*\bdump\b', source))
