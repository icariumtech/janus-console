"""
Deck rotation rule (Phase 38 D-01, D-02, D-12, D-13, D-18).

One rotation for every deck of a deckplan, and only 0, 90, 180 or 270. A mixed or invalid rotation is a
structural error: the loader logs it once per file version, still loads the file and stamps the bare
boolean `rotation_structure_fault` on every deck. The golden vectors in
`fixtures/deck_rotation_vectors.json` are shared with the TypeScript mirror (plan 38-05).
"""
import json
import math
from pathlib import Path

from django.test import SimpleTestCase

from core.deck_rotation import (
    VALID_ROTATIONS,
    log_rotation_issue,
    normalized_rotation,
    reset_rotation_warnings,
    rotation_fault_kind,
    rotation_summary,
)

VECTOR_FILE = Path(__file__).resolve().parent / 'fixtures' / 'deck_rotation_vectors.json'
MIXED_HEADING = 'Mixed deck rotation: every deck must share one rotation.'
MIXED_CLOSING = 'Set the same rotation on every deck in deckplan.yaml.'
INVALID_HEADING = 'Invalid deck rotation: use 0, 90, 180 or 270.'
INVALID_CLOSING = 'Set a rotation of 0, 90, 180 or 270 on every deck in deckplan.yaml.'


def _line_value(value):
    """The N of a '<deck id>: rotation <N>' line: 0 when absent, a string verbatim, anything else compact JSON."""
    if value is None:
        return '0'
    if isinstance(value, str):
        return value
    return json.dumps(value, separators=(',', ':'))


class RotationRuleTests(SimpleTestCase):
    """`normalized_rotation` and `rotation_fault_kind`: the pure rule."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.vectors = json.loads(VECTOR_FILE.read_text(encoding='utf-8'))

    def test_valid_rotations_are_exactly_the_four_quarter_turns(self):
        self.assertEqual(VALID_ROTATIONS, (0, 90, 180, 270))

    def test_normalized_rotation_reads_absent_and_null_as_zero(self):
        self.assertEqual(normalized_rotation(None), 0)

    def test_normalized_rotation_accepts_each_quarter_turn_as_int(self):
        for value in VALID_ROTATIONS:
            with self.subTest(value):
                self.assertEqual(normalized_rotation(value), value)
                self.assertIs(type(normalized_rotation(value)), int)

    def test_an_integral_float_equals_the_int(self):
        self.assertEqual(normalized_rotation(90.0), 90)
        self.assertIs(type(normalized_rotation(90.0)), int)

    def test_every_other_value_normalises_to_the_invalid_sentinel(self):
        bad = (45, -90, 360, 450, 90.5, '90', '', [90], [], {}, True, False, math.nan, math.inf, -math.inf)
        for value in bad:
            with self.subTest(repr(value)):
                self.assertIsNone(normalized_rotation(value))

    def test_a_boolean_is_never_a_rotation(self):
        # True == 1 and False == 0 in Python: False must not read as a valid 0.
        self.assertIsNone(normalized_rotation(False))
        self.assertEqual(rotation_fault_kind([{'id': 'a', 'rotation': False}]), 'invalid')

    def test_nan_and_infinity_are_invalid(self):
        for value in (math.nan, math.inf, -math.inf):
            with self.subTest(repr(value)):
                self.assertEqual(rotation_fault_kind([{'id': 'a', 'rotation': value}]), 'invalid')

    def test_empty_and_non_list_input_has_no_fault(self):
        for decks in ([], None, 'x', 3, {}, {'id': 'a', 'rotation': 45}):
            with self.subTest(repr(decks)):
                self.assertIsNone(rotation_fault_kind(decks))

    def test_a_deck_without_an_id_never_raises_and_lists_as_empty_string(self):
        decks = [{'rotation': 90}, 'junk', None, {'id': 'b', 'rotation': 0}]
        self.assertEqual(rotation_fault_kind(decks), 'mixed')
        self.assertEqual(rotation_summary(decks), [('', 90), ('b', 0)])

    def test_summary_reads_an_absent_rotation_as_zero_and_keeps_raw_values(self):
        decks = [{'id': 'a'}, {'id': 'b', 'rotation': None}, {'id': 'c', 'rotation': 45}, {'id': 'd', 'rotation': '90'}]
        self.assertEqual(rotation_summary(decks), [('a', 0), ('b', 0), ('c', 45), ('d', '90')])

    def test_summary_of_non_list_is_empty(self):
        for decks in (None, 'x', 3, {}):
            with self.subTest(repr(decks)):
                self.assertEqual(rotation_summary(decks), [])

    def test_the_rule_never_mutates_its_input(self):
        decks = [{'id': 'a', 'rotation': 0}, {'id': 'b', 'rotation': 90}]
        before = json.dumps(decks)
        rotation_fault_kind(decks)
        rotation_summary(decks)
        self.assertEqual(json.dumps(decks), before)

    def test_the_vector_file_is_not_small(self):
        self.assertEqual(self.vectors['version'], 1)
        names = [case['name'] for case in self.vectors['cases']]
        self.assertGreaterEqual(len(names), 12)
        self.assertEqual(len(names), len(set(names)), 'case names are unique')

    def test_every_vector_matches_the_rule(self):
        for case in self.vectors['cases']:
            with self.subTest(case['name']):
                kind = rotation_fault_kind(case['decks'])
                self.assertEqual(kind or 'none', case['kind'])
                self.assertEqual(kind is not None, case['fault'])

    def test_vectors_cover_every_kind(self):
        kinds = {case['kind'] for case in self.vectors['cases']}
        self.assertEqual(kinds, {'none', 'mixed', 'invalid'})

    def test_faulty_vectors_carry_the_approved_gm_lines(self):
        for case in self.vectors['cases']:
            if not case['fault']:
                self.assertNotIn('lines', case, case['name'])
                continue
            with self.subTest(case['name']):
                heading, closing = (
                    (MIXED_HEADING, MIXED_CLOSING) if case['kind'] == 'mixed' else (INVALID_HEADING, INVALID_CLOSING)
                )
                decks = [deck for deck in case['decks'] if isinstance(deck, dict)]
                body = [f"{deck.get('id', '')}: rotation {_line_value(deck.get('rotation'))}" for deck in decks]
                self.assertEqual(case['lines'], [heading, *body, closing])


class RotationLogTests(SimpleTestCase):
    """`log_rotation_issue`: once per (source, file version, kind), injection safe, never raises."""

    def setUp(self):
        reset_rotation_warnings()
        self.summary = [('low', 0), ('high', 90)]

    def test_logs_once_per_file_version(self):
        with self.assertLogs('core.deck_rotation', level='WARNING') as first:
            log_rotation_issue('/data/x/deckplan.yaml', 1, 'mixed', self.summary)
        self.assertEqual(len(first.records), 1)
        message = first.records[0].getMessage()
        for expected in ('/data/x/deckplan.yaml', 'low', 'high', '90'):
            self.assertIn(expected, message)
        with self.assertNoLogs('core.deck_rotation', level='WARNING'):
            log_rotation_issue('/data/x/deckplan.yaml', 1, 'mixed', self.summary)
        with self.assertLogs('core.deck_rotation', level='WARNING') as third:
            log_rotation_issue('/data/x/deckplan.yaml', 2, 'mixed', self.summary)
        self.assertEqual(len(third.records), 1)

    def test_each_kind_and_source_logs_separately(self):
        with self.assertLogs('core.deck_rotation', level='WARNING') as logged:
            log_rotation_issue('a', 1, 'mixed', self.summary)
            log_rotation_issue('a', 1, 'invalid', self.summary)
            log_rotation_issue('b', 1, 'mixed', self.summary)
        self.assertEqual(len(logged.records), 3)

    def test_reset_forgets_what_was_logged(self):
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            log_rotation_issue('s', 1, 'mixed', self.summary)
        reset_rotation_warnings()
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            log_rotation_issue('s', 1, 'mixed', self.summary)

    def test_newlines_in_authored_text_cannot_forge_log_lines(self):
        evil = 'good\r\nERROR forged line'
        with self.assertLogs('core.deck_rotation', level='WARNING') as logged:
            log_rotation_issue('/data/a\nb/deckplan.yaml', 1, 'invalid', [(evil, evil)])
        message = logged.records[0].getMessage()
        self.assertNotIn('\n', message)
        self.assertNotIn('\r', message)
        self.assertIn('forged line', message)

    def test_values_travel_as_logging_arguments(self):
        with self.assertLogs('core.deck_rotation', level='WARNING') as logged:
            log_rotation_issue('/data/x/deckplan.yaml', 1, 'invalid', [('weird %s %d', 45)])
        record = logged.records[0]
        self.assertTrue(record.args, 'authored text must be a logging argument, not part of the template')
        self.assertNotIn('weird', str(record.msg))
        self.assertIn('weird %s %d', record.getMessage())

    def test_the_memory_is_bounded(self):
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            for version in range(2100):
                log_rotation_issue('s', version, 'mixed', self.summary)
        from core import deck_rotation
        self.assertLessEqual(len(deck_rotation._WARNED), 2000)

    def test_never_raises_on_malformed_input(self):
        for summary in (None, 'x', 3, {}, [None], ['x'], [object()], [()], [('a',)], [(None, None)]):
            with self.subTest(repr(summary)):
                log_rotation_issue('s', 1, 'mixed', summary)
        log_rotation_issue(None, object(), None, [('a', 1)])
