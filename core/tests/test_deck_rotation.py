"""
Deck rotation rule (Phase 38 D-01, D-02, D-12, D-13, D-18).

One rotation for every deck of a deckplan, and only 0, 90, 180 or 270. A mixed or invalid rotation is a
structural error: the loader logs it once per file version, still loads the file and stamps the bare
boolean `rotation_structure_fault` on every deck. The golden vectors in
`fixtures/deck_rotation_vectors.json` are shared with the TypeScript mirror (plan 38-05).
"""
import json
import math
import os
import re
import shutil
import tempfile
from pathlib import Path

import yaml
from django.test import Client, SimpleTestCase, TestCase
from django.urls import reverse

from core.data_loader import DataLoader, set_loader
from core.payload_builder import PayloadBuilder
from core.wire_json import wire_non_finite
from core.sse_broadcaster import MessageAnnouncer
from core.tests.gm_client import gm_client
from core.tests.test_payload_builder import GHOST_DECK_KEYS, FakeLoader
from core.deck_rotation import (
    VALID_ROTATIONS,
    log_rotation_issue,
    normalized_rotation,
    reset_rotation_warnings,
    rotation_fault_kind,
    rotation_summary,
    wire_rotation,
    with_wire_rotation,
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


# --- Gap 2 (WR-02): a non-finite rotation travels as a string, never as a bare NaN or Infinity token ---

def _reject_constant(token):
    """json.loads parse_constant callback: a bare NaN, Infinity or -Infinity is what a browser JSON.parse refuses."""
    raise ValueError(f'bare {token} token in JSON body')


def _strict_loads(text):
    """Parse like a browser: raise ValueError on a bare NaN, Infinity or -Infinity constant."""
    return json.loads(text, parse_constant=_reject_constant)


NON_FINITE = (('nan', math.nan, 'NaN'), ('inf', math.inf, 'Infinity'), ('-inf', -math.inf, '-Infinity'))


class WireRotationHelperTests(SimpleTestCase):
    """`wire_rotation` and `with_wire_rotation`: the JSON-safe wire form of a deck rotation."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.vectors = json.loads(VECTOR_FILE.read_text(encoding='utf-8'))

    def test_the_guards_cannot_pass_vacuously(self):
        with self.assertRaises(ValueError):
            _strict_loads('{"rotation": NaN}')
        with self.assertRaises(ValueError):
            json.dumps({'rotation': math.nan}, allow_nan=False)

    def test_a_non_finite_float_becomes_its_javascript_spelling(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                self.assertEqual(wire_rotation(value), wire)

    def test_every_other_scalar_comes_back_as_the_same_object(self):
        for value in (0, 90, 90.0, 45, -90, True, None, 'x', 'NaN'):
            with self.subTest(repr(value)):
                self.assertIs(wire_rotation(value), value)

    def test_containers_swap_each_non_finite_float_and_keep_the_rest(self):
        self.assertEqual(wire_rotation([math.nan, 90]), ['NaN', 90])
        self.assertEqual(wire_rotation((math.inf,)), ['Infinity'])
        self.assertEqual(wire_rotation({'a': -math.inf}), {'a': '-Infinity'})
        self.assertEqual(wire_rotation([[1, [math.nan]], {'k': [math.inf]}]), [[1, ['NaN']], {'k': ['Infinity']}])

    def test_a_clean_container_comes_back_as_the_same_object(self):
        clean = [0, [90], {'a': 1}]
        self.assertIs(wire_rotation(clean), clean)

    def test_the_argument_is_never_mutated(self):
        value = [math.nan, 90]
        wire_rotation(value)
        self.assertTrue(math.isnan(value[0]))
        mapping = {'a': math.inf}
        wire_rotation(mapping)
        self.assertEqual(mapping, {'a': math.inf})

    def test_a_self_referencing_list_does_not_raise(self):
        loop = [1]
        loop.append(loop)
        wire_rotation(loop)
        loop_nan = [math.nan]
        loop_nan.append(loop_nan)
        wire_rotation(loop_nan)

    def test_with_wire_rotation_returns_the_same_object_when_nothing_is_non_finite(self):
        for deck in ({'id': 'a', 'rotation': 90}, {'id': 'a'}, {'id': 'a', 'rotation': None}, {'id': 'a', 'rotation': 'x'}):
            with self.subTest(repr(deck)):
                self.assertIs(with_wire_rotation(deck), deck)
        for other in (None, 'x', 3, ['a']):
            with self.subTest(repr(other)):
                self.assertIs(with_wire_rotation(other), other)

    def test_with_wire_rotation_copies_a_deck_and_changes_only_the_rotation(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                deck = {'id': 'a', 'name': 'A', 'rotation': value, 'rooms': [{'id': 'r'}]}
                result = with_wire_rotation(deck)
                self.assertIsNot(result, deck)
                self.assertEqual(result, {**deck, 'rotation': wire})
                self.assertIs(deck['rotation'], value)

    def test_the_wire_form_round_trips_to_invalid_and_dumps_strictly(self):
        for label, value, _wire in NON_FINITE:
            with self.subTest(label):
                wired = wire_rotation(value)
                self.assertEqual(rotation_fault_kind([{'id': 'a', 'rotation': wired}]), 'invalid')
                self.assertEqual(json.dumps(wired, allow_nan=False), json.dumps(wired))

    def test_each_wire_vector_matches_the_helper(self):
        by_name = {case['name']: case for case in self.vectors['cases']}
        for name, value in (
            ('invalid-wire-nan', math.nan), ('invalid-wire-infinity', math.inf),
            ('invalid-wire-negative-infinity', -math.inf),
        ):
            with self.subTest(name):
                case = by_name[name]
                self.assertEqual(case['decks'][0]['rotation'], wire_rotation(value))
                self.assertEqual(case['kind'], 'invalid')
                self.assertIs(case['fault'], True)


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


# --- Task 2: the loader stamps rotation_structure_fault on every deck (D-13) -----------------------------

_OMIT = object()


def _write_deckplan(directory, decks):
    path = Path(directory) / 'deckplan.yaml'
    path.write_text(yaml.safe_dump({'decks': decks}, sort_keys=False), encoding='utf-8')
    return path


def _rot_deck(deck_id, level, rotation=_OMIT, default=False):
    deck = {
        'id': deck_id, 'name': deck_id.title(), 'level': level, 'default': default,
        'rooms': [{'id': f'{deck_id}_a', 'name': 'A', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
        'doors': [],
    }
    if rotation is not _OMIT:
        deck['rotation'] = rotation
    return deck


def _along_door_deck(deck_id, level, rotation=_OMIT):
    deck = _rot_deck(deck_id, level, rotation)
    deck['doors'] = [{'id': 'd1', 'rooms': [f'{deck_id}_a'], 'along': 0.5}]
    return deck


class LoaderRotationFlagTests(TestCase):
    """The loader names the fault once per file version, still loads, and marks every deck."""

    def setUp(self):
        reset_rotation_warnings()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.loader = DataLoader(self.tmp.name)

    def _load(self):
        return self.loader.load_deckplan(self.tmp.name)

    def test_mixed_rotations_mark_every_deck_and_warn_once_naming_the_decks(self):
        path = _write_deckplan(self.tmp.name, [_rot_deck('low', 1, 0), _rot_deck('high', 2, 90)])
        with self.assertLogs('core.deck_rotation', level='WARNING') as first:
            loaded = self._load()
        self.assertEqual(len(first.records), 1)
        message = first.records[0].getMessage()
        for expected in ('low', 'high', '90', str(path)):
            self.assertIn(expected, message)
        self.assertEqual([d['id'] for d in loaded['decks']], ['low', 'high'])
        for deck in loaded['decks']:
            self.assertIs(deck.get('rotation_structure_fault'), True)

        with self.assertNoLogs('core.deck_rotation', level='WARNING'):
            self._load()
        later = path.stat().st_mtime + 10
        os.utime(path, (later, later))
        with self.assertLogs('core.deck_rotation', level='WARNING') as third:
            self._load()
        self.assertEqual(len(third.records), 1)

    def test_an_invalid_rotation_on_a_single_deck_is_flagged(self):
        _write_deckplan(self.tmp.name, [_rot_deck('main', 1, 45)])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            loaded = self._load()
        self.assertIs(loaded['decks'][0].get('rotation_structure_fault'), True)

    def test_clean_deckplans_carry_no_flag_key_at_all(self):
        cases = {
            'all-90': [_rot_deck('a', 1, 90), _rot_deck('b', 2, 90)],
            'all-omitted': [_rot_deck('a', 1), _rot_deck('b', 2)],
            'zero-and-omitted': [_rot_deck('a', 1, 0), _rot_deck('b', 2)],
            'single-valid': [_rot_deck('a', 1, 270)],
        }
        for name, decks in cases.items():
            with self.subTest(name):
                _write_deckplan(self.tmp.name, decks)
                with self.assertNoLogs('core.deck_rotation', level='WARNING'):
                    loaded = self._load()
                for deck in loaded['decks']:
                    self.assertNotIn('rotation_structure_fault', deck)

    def test_a_faulty_deckplan_still_loads_with_unchanged_keys_and_authored_rotation(self):
        _write_deckplan(self.tmp.name, [_rot_deck('low', 1, 0), _rot_deck('high', 2, 45)])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            loaded = self._load()
        self.assertEqual(sorted(loaded), ['decks', 'default_view', 'hull', 'shafts', 'total_decks'])
        self.assertEqual(loaded['total_decks'], 2)
        self.assertEqual([d['rotation'] for d in loaded['decks']], [0, 45])  # never repaired

    def test_the_flag_is_a_bare_boolean_naming_nothing(self):
        _write_deckplan(self.tmp.name, [_rot_deck('secret_deck', 1, 0), _rot_deck('other', 2, 90)])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            loaded = self._load()
        deck = loaded['decks'][0]
        self.assertIs(deck['rotation_structure_fault'], True)
        rest = {k: v for k, v in deck.items() if k not in ('id', 'name', 'rooms', 'rotation')}
        self.assertNotIn('secret_deck', json.dumps(rest))

    def test_a_rotation_fault_alone_never_sets_the_door_flag(self):
        _write_deckplan(self.tmp.name, [_rot_deck('low', 1, 0), _rot_deck('high', 2, 90)])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            loaded = self._load()
        for deck in loaded['decks']:
            self.assertNotIn('door_structure_fault', deck)

    def test_a_door_fault_alone_never_sets_the_rotation_flag(self):
        _write_deckplan(self.tmp.name, [_along_door_deck('low', 1, 90), _along_door_deck('high', 2, 90)])
        with self.assertLogs('core.door_contract', level='WARNING'), self.assertNoLogs('core.deck_rotation', level='WARNING'):
            loaded = self._load()
        for deck in loaded['decks']:
            self.assertIs(deck.get('door_structure_fault'), True)
            self.assertNotIn('rotation_structure_fault', deck)

    def test_both_faults_set_both_flags(self):
        _write_deckplan(self.tmp.name, [_along_door_deck('low', 1, 0), _rot_deck('high', 2, 90)])
        with self.assertLogs('core.deck_rotation', level='WARNING'), self.assertLogs('core.door_contract', level='WARNING'):
            loaded = self._load()
        for deck in loaded['decks']:
            self.assertIs(deck.get('door_structure_fault'), True)
            self.assertIs(deck.get('rotation_structure_fault'), True)


class _RealLoaderFake(FakeLoader):
    """A FakeLoader whose `load_deckplan` is the REAL DataLoader reading a temporary directory."""

    def __init__(self, data_dir, real):
        super().__init__(data_dir=data_dir)
        self._real = real

    def load_deckplan(self, directory):
        return self._real.load_deckplan(directory)


class RotationFlagPayloadTests(TestCase):
    """The flag reaches `current_deck` for a one-deck and a many-deck location, and never a ghost."""

    SLUG = 'fixture'

    def setUp(self):
        reset_rotation_warnings()
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.real = DataLoader(self.tmp)
        self.loader = _RealLoaderFake(Path(self.tmp), self.real)
        self.loader._locations[self.SLUG] = {'type': 'ship', 'name': 'fixture', 'directory': self.tmp}
        self.addCleanup(set_loader, None)
        set_loader(self.loader)

    def _player_map(self, deck_id):
        payload = PayloadBuilder(self.loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': deck_id,
            'encounter_room_visibility': {},
        })
        return payload['location_data']['map']

    def test_a_one_deck_location_carries_the_flag_without_adjacent_decks_or_hulls(self):
        _write_deckplan(self.tmp, [_rot_deck('only', 1, 45, default=True)])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            map_dict = self._player_map('only')
        self.assertNotIn('adjacent_decks', map_dict)
        self.assertNotIn('deck_hulls', map_dict)
        self.assertIs(map_dict['current_deck']['rotation_structure_fault'], True)

    def test_a_three_deck_location_carries_the_flag_and_ghosts_stay_on_the_allowlist(self):
        _write_deckplan(self.tmp, [
            _rot_deck('low', 1, 0, default=True), _rot_deck('mid', 2, 90), _rot_deck('high', 3, 0),
        ])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            map_dict = self._player_map('mid')
        self.assertIs(map_dict['current_deck']['rotation_structure_fault'], True)
        self.assertTrue(map_dict['adjacent_decks'])
        for ghost in map_dict['adjacent_decks']:
            self.assertTrue(set(ghost) <= GHOST_DECK_KEYS, set(ghost) - GHOST_DECK_KEYS)
            self.assertNotIn('rotation_structure_fault', ghost)

    def test_a_clean_location_carries_no_flag(self):
        _write_deckplan(self.tmp, [_rot_deck('low', 1, 90, default=True), _rot_deck('high', 2, 90)])
        with self.assertNoLogs('core.deck_rotation', level='WARNING'):
            map_dict = self._player_map('low')
        self.assertNotIn('rotation_structure_fault', map_dict['current_deck'])

    def test_the_public_map_data_endpoint_carries_the_flag(self):
        _write_deckplan(self.tmp, [_rot_deck('low', 1, 0, default=True), _rot_deck('high', 2, 90)])
        url = reverse('encounter_map_data', args=[self.SLUG])
        with self.assertLogs('core.deck_rotation', level='WARNING'):
            response = Client().get(url, {'deck_id': 'high'})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['current_deck_id'], 'high')
        self.assertIs(data['current_deck']['rotation_structure_fault'], True)


class NonFiniteRotationWireTests(TestCase):
    """A deck authored with `.nan`, `.inf` or `-.inf` reaches every response as a string, never a bare token."""

    SLUG = 'fixture'

    def setUp(self):
        reset_rotation_warnings()
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.real = DataLoader(self.tmp)
        self.loader = _RealLoaderFake(Path(self.tmp), self.real)
        self.loader._locations[self.SLUG] = {'type': 'ship', 'name': 'fixture', 'directory': self.tmp}
        self.addCleanup(set_loader, None)
        set_loader(self.loader)
        self.gm = gm_client()

    def _strict_payload(self, state):
        """Build the payload, then prove it survives the SSE dump and a browser-strict parse."""
        payload = PayloadBuilder(self.loader).build(state)
        text = json.dumps(payload, default=str)
        return _strict_loads(text)

    def test_the_encounter_payload_strict_parses_and_keeps_the_fault_flag(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                reset_rotation_warnings()
                _write_deckplan(self.tmp, [_rot_deck('only', 1, value, default=True)])
                with self.assertLogs('core.deck_rotation', level='WARNING'):
                    payload = self._strict_payload({
                        'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'only',
                        'encounter_room_visibility': {},
                    })
                current = payload['location_data']['map']['current_deck']
                self.assertEqual(current['rotation'], wire)
                self.assertIs(current['rotation_structure_fault'], True)

    def _three_decks(self, value):
        _write_deckplan(self.tmp, [
            _rot_deck('low', 1, 0, default=True), _rot_deck('mid', 2, value), _rot_deck('high', 3, 0),
        ])

    def test_an_adjacent_deck_ghost_carries_the_wire_rotation_and_stays_on_the_allowlist(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                reset_rotation_warnings()
                self._three_decks(value)
                with self.assertLogs('core.deck_rotation', level='WARNING'):
                    payload = self._strict_payload({
                        'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'low',
                        'encounter_room_visibility': {},
                    })
                json.dumps(payload, allow_nan=False)
                map_dict = payload['location_data']['map']
                ghosts = {ghost['id']: ghost for ghost in map_dict['adjacent_decks']}
                self.assertEqual(ghosts['mid']['rotation'], wire)
                for ghost in ghosts.values():
                    self.assertTrue(set(ghost) <= GHOST_DECK_KEYS, set(ghost) - GHOST_DECK_KEYS)
                for hull in map_dict['deck_hulls']:
                    self.assertIsInstance(hull['rotation'], (int, float))
                    self.assertTrue(math.isfinite(hull['rotation']))

    def test_the_ship_deck_fields_carry_the_wire_rotation_on_every_view_type(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                reset_rotation_warnings()
                ship_dir = Path(self.tmp) / 'campaign' / 'ship'
                ship_dir.mkdir(parents=True, exist_ok=True)
                _write_deckplan(ship_dir, [_rot_deck('main', 1, value, default=True), _rot_deck('aft', 2, 0)])
                with self.assertLogs('core.deck_rotation', level='WARNING'):
                    payload = self._strict_payload({'view_type': 'STANDBY'})
                json.dumps(payload, allow_nan=False)
                self.assertEqual(payload['ship_deck_data']['current_deck']['rotation'], wire)
                self.assertEqual(payload['ship_deck_all_decks']['main']['rotation'], wire)
                self.assertEqual(payload['ship_deck_all_decks']['aft']['rotation'], 0)

    def test_the_all_decks_listing_strict_parses_and_keeps_finite_rotations(self):
        url = reverse('encounter_all_decks', args=[self.SLUG])
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                reset_rotation_warnings()
                _write_deckplan(self.tmp, [
                    _rot_deck('low', 1, 90, default=True), _rot_deck('mid', 2, value), _rot_deck('high', 3),
                ])
                with self.assertLogs('core.deck_rotation', level='WARNING'):
                    response = self.gm.get(url)
                self.assertEqual(response.status_code, 200)
                data = _strict_loads(response.content.decode())
                rotations = {deck['id']: deck['rotation'] for deck in data['decks']}
                self.assertEqual(rotations, {'low': 90, 'mid': wire, 'high': 0})

    def test_the_map_data_endpoint_strict_parses_with_the_wire_rotation_and_the_flag(self):
        url = reverse('encounter_map_data', args=[self.SLUG])
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                reset_rotation_warnings()
                self._three_decks(value)
                with self.assertLogs('core.deck_rotation', level='WARNING'):
                    response = Client().get(url, {'deck_id': 'mid'})
                self.assertEqual(response.status_code, 200)
                data = _strict_loads(response.content.decode())
                self.assertEqual(data['current_deck']['rotation'], wire)
                self.assertIs(data['current_deck']['rotation_structure_fault'], True)

    def test_clean_deckplans_keep_every_rotation_value_unchanged(self):
        _write_deckplan(self.tmp, [
            _rot_deck('low', 1, 90, default=True), _rot_deck('mid', 2, 90.0), _rot_deck('high', 3, 90),
        ])
        with self.assertNoLogs('core.deck_rotation', level='WARNING'):
            payload = self._strict_payload({
                'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'low',
                'encounter_room_visibility': {},
            })
            listing = _strict_loads(self.gm.get(reverse('encounter_all_decks', args=[self.SLUG])).content.decode())
            data = _strict_loads(Client().get(reverse('encounter_map_data', args=[self.SLUG]), {'deck_id': 'mid'}).content.decode())
        map_dict = payload['location_data']['map']
        self.assertEqual(map_dict['current_deck']['rotation'], 90)
        self.assertEqual([ghost['rotation'] for ghost in map_dict['adjacent_decks']], [90, 90])
        self.assertEqual([deck['rotation'] for deck in listing['decks']], [90, 90, 90])
        self.assertEqual(data['current_deck']['rotation'], 90)
        _write_deckplan(self.tmp, [_rot_deck('low', 1, default=True), _rot_deck('high', 2)])
        listing = _strict_loads(self.gm.get(reverse('encounter_all_decks', args=[self.SLUG])).content.decode())
        self.assertEqual([deck['rotation'] for deck in listing['decks']], [0, 0])


class NonFiniteDeckFieldWireTests(TestCase):
    """Quick 261204-cq4: a non-finite number in ANY deck field travels as a string, never a bare token."""

    SLUG = 'fixture'

    def setUp(self):
        reset_rotation_warnings()
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.real = DataLoader(self.tmp)
        self.loader = _RealLoaderFake(Path(self.tmp), self.real)
        self.loader._locations[self.SLUG] = {'type': 'ship', 'name': 'fixture', 'directory': self.tmp}
        self.addCleanup(set_loader, None)
        set_loader(self.loader)

    def _encounter_state(self, deck_id):
        return {
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': deck_id,
            'encounter_room_visibility': {},
        }

    def test_a_non_finite_unit_size_travels_from_the_builder_through_the_sse_announcer(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                deck = _rot_deck('only', 1, default=True)
                deck['unit_size'] = value
                _write_deckplan(self.tmp, [deck])
                payload = PayloadBuilder(self.loader).build(self._encounter_state('only'))
                announcer = MessageAnnouncer()
                queue = announcer.listen()
                announcer.announce(payload)
                message = queue.get_nowait()
                body = next(ln for ln in message.splitlines() if ln.startswith('data: '))[len('data: '):]
                current = _strict_loads(body)['location_data']['map']['current_deck']
                self.assertEqual(current['unit_size'], wire)
                self.assertNotIn('rotation_structure_fault', current)



def _geo_deck(deck_id, level, default=False, **extra):
    """A deck with a rect room, a polygon room (with a hole) and a circle room, to carry non-finite numbers."""
    deck = _rot_deck(deck_id, level, default=default)
    deck['rooms'] = [
        {'id': f'{deck_id}_a', 'name': 'A', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]},
        {'id': f'{deck_id}_poly', 'name': 'P', 'polygon': [[10, 0], [14, 0], [14, 4]],
         'holes': [[[11, 1], [12, 1], [12, 2]]]},
        {'id': f'{deck_id}_round', 'name': 'R', 'circle': {'cx': 20, 'cy': 2, 'r': 3}},
    ]
    deck.update(extra)
    return deck


def _set_rect(deck, key, value):
    deck['rooms'][0]['rects'][0][key] = value


def _set_poly_point(deck, value):
    deck['rooms'][1]['polygon'][0][0] = value


def _set_circle_r(deck, value):
    deck['rooms'][2]['circle']['r'] = value


def _set_key(key):
    def setter(deck, value):
        deck[key] = value
    return setter


# (label, mutation on an authored deck, getter on the wired deck)
DECK_FIELD_CASES = (
    ('unit_size', _set_key('unit_size'), lambda d: d['unit_size']),
    ('level', _set_key('level'), lambda d: d['level']),
    ('rect x', lambda d, v: _set_rect(d, 'x', v), lambda d: d['rooms'][0]['rects'][0]['x']),
    ('rect w', lambda d, v: _set_rect(d, 'w', v), lambda d: d['rooms'][0]['rects'][0]['w']),
    ('polygon point', _set_poly_point, lambda d: d['rooms'][1]['polygon'][0][0]),
    ('circle r', _set_circle_r, lambda d: d['rooms'][2]['circle']['r']),
)


class NonFiniteDeckFieldSiteTests(TestCase):
    """Quick 261204-cq4: each raw site is safe by itself (no SSE or response backstop in these checks)."""

    SLUG = 'fixture'

    def setUp(self):
        reset_rotation_warnings()
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.real = DataLoader(self.tmp)
        self.loader = _RealLoaderFake(Path(self.tmp), self.real)
        self.loader._locations[self.SLUG] = {'type': 'ship', 'name': 'fixture', 'directory': self.tmp}
        self.addCleanup(set_loader, None)
        set_loader(self.loader)
        self.gm = gm_client()

    def _encounter(self, deck_id):
        payload = PayloadBuilder(self.loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': deck_id,
            'encounter_room_visibility': {},
        })
        json.dumps(payload, allow_nan=False)  # NO backstop: the site itself must be strict-safe
        return payload

    def test_the_encounter_current_deck_spells_every_field(self):
        for field, mutate, get in DECK_FIELD_CASES:
            for label, value, wire in NON_FINITE:
                with self.subTest(f'{field} {label}'):
                    deck = _geo_deck('only', 1, default=True)
                    mutate(deck, value)
                    _write_deckplan(self.tmp, [deck])
                    payload = self._encounter('only')
                    self.assertEqual(get(payload['location_data']['map']['current_deck']), wire)

    def test_the_encounter_manifest_level_is_spelled(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                _write_deckplan(self.tmp, [_geo_deck('only', value, default=True)])
                payload = self._encounter('only')
                self.assertEqual(payload['location_data']['map']['manifest']['decks'][0]['level'], wire)

    def test_adjacent_ghost_decks_spell_every_field_and_stay_on_the_allowlist(self):
        for field, mutate, get in DECK_FIELD_CASES:
            for label, value, wire in NON_FINITE:
                with self.subTest(f'{field} {label}'):
                    mid = _geo_deck('mid', 2)
                    mutate(mid, value)
                    _write_deckplan(self.tmp, [_geo_deck('low', 1, default=True), mid, _geo_deck('high', 3)])
                    payload = self._encounter('low')
                    ghosts = {g['id']: g for g in payload['location_data']['map']['adjacent_decks']}
                    self.assertEqual(get(ghosts['mid']), wire)
                    for ghost in ghosts.values():
                        self.assertTrue(set(ghost) <= GHOST_DECK_KEYS, set(ghost) - GHOST_DECK_KEYS)

    def test_the_ship_fields_spell_unit_size_and_level_on_a_standby_view(self):
        for field in ('unit_size', 'level'):
            for label, value, wire in NON_FINITE:
                with self.subTest(f'{field} {label}'):
                    ship_dir = Path(self.tmp) / 'campaign' / 'ship'
                    ship_dir.mkdir(parents=True, exist_ok=True)
                    main = _geo_deck('main', 1, default=True)
                    main[field] = value
                    _write_deckplan(ship_dir, [main, _geo_deck('aft', 2)])
                    payload = PayloadBuilder(self.loader).build({'view_type': 'STANDBY'})
                    json.dumps(payload, allow_nan=False)
                    self.assertEqual(payload['ship_deck_data']['current_deck'][field], wire)
                    self.assertEqual(payload['ship_deck_all_decks']['main'][field], wire)
                    if field == 'level':
                        levels = {d['id']: d['level'] for d in payload['ship_deck_data']['manifest']['decks']}
                        self.assertEqual(levels['main'], wire)

    def test_a_clean_deckplan_keeps_values_and_types_and_the_authored_dict_is_never_mutated(self):
        clean = _geo_deck('only', 1, default=True, unit_size=40)
        clean['rooms'][2]['circle']['r'] = 12.5
        _write_deckplan(self.tmp, [clean])
        payload = self._encounter('only')
        current = payload['location_data']['map']['current_deck']
        self.assertEqual(current['unit_size'], 40)
        self.assertIs(type(current['unit_size']), int)
        self.assertEqual(current['rooms'][2]['circle']['r'], 12.5)
        self.assertIs(type(current['rooms'][2]['circle']['r']), float)
        self.assertIs(wire_non_finite(payload), payload)
        # A dirty deck handed through a shared loader dict: the build never repairs the authored value.
        dirty = _geo_deck('only', 1, default=True, unit_size=math.nan)
        shared = {'name': 'x', 'total_decks': 1, 'hull': None, 'decks': [dirty]}
        loader = FakeLoader(
            data_dir=Path(self.tmp), deckplans={self.tmp: shared},
            locations={self.SLUG: {'type': 'ship', 'name': 'x', 'directory': self.tmp}},
        )
        built = PayloadBuilder(loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'only',
            'encounter_room_visibility': {},
        })
        self.assertEqual(built['location_data']['map']['current_deck']['unit_size'], 'NaN')
        self.assertTrue(math.isnan(shared['decks'][0]['unit_size']))

    def test_the_all_decks_listing_strict_parses_unit_size_level_and_rooms(self):
        url = reverse('encounter_all_decks', args=[self.SLUG])
        for field, mutate, get in DECK_FIELD_CASES:
            for label, value, wire in NON_FINITE:
                with self.subTest(f'{field} {label}'):
                    mid = _geo_deck('mid', 2)
                    mutate(mid, value)
                    _write_deckplan(self.tmp, [_geo_deck('low', 1, default=True), mid, _geo_deck('high', 3)])
                    response = self.gm.get(url)
                    self.assertEqual(response.status_code, 200)
                    data = _strict_loads(response.content.decode())
                    by_id = {d['id']: d for d in data['decks']}
                    self.assertEqual(get(by_id['mid']), wire)

    def test_the_map_data_endpoint_strict_parses_unit_size_level_and_rooms(self):
        url = reverse('encounter_map_data', args=[self.SLUG])
        for field, mutate, get in DECK_FIELD_CASES:
            for label, value, wire in NON_FINITE:
                with self.subTest(f'{field} {label}'):
                    mid = _geo_deck('mid', 2)
                    mutate(mid, value)
                    _write_deckplan(self.tmp, [_geo_deck('low', 1, default=True), mid, _geo_deck('high', 3)])
                    response = Client().get(url, {'deck_id': 'mid'})
                    self.assertEqual(response.status_code, 200)
                    data = _strict_loads(response.content.decode())
                    self.assertEqual(get(data['current_deck']), wire)
                    self.assertTrue(data['manifest']['decks'])

    def test_clean_listings_are_unchanged(self):
        _write_deckplan(self.tmp, [_geo_deck('low', 1, default=True, unit_size=40), _geo_deck('high', 2)])
        listing = _strict_loads(self.gm.get(reverse('encounter_all_decks', args=[self.SLUG])).content.decode())
        self.assertEqual([d['unit_size'] for d in listing['decks']], [40, 40])
        self.assertEqual([d['level'] for d in listing['decks']], [1, 2])


# --- Task 3: the schema doc states the rotation rule and a pin guards it (D-01..D-03, D-12, D-13, D-19) ---

REPO_ROOT = Path(__file__).resolve().parents[2]
SCHEMA_DOC = REPO_ROOT / 'docs' / 'schemas' / 'schema-encounters.md'

NO_SAVE_SENTENCE = (
    'No save is refused because of rotation: re-orienting a ship takes several writes and every step in '
    'between is mixed.'
)
OFFSET_SENTENCE = (
    'The 3D encounter view follows `encounter_projection` and `encounter_rotation_offset` from the wire '
    'exactly as the 2D map does, so an authored `default_view` applies in 3D on location change'
)
DECKS_MAY_DIFFER = re.compile(r'decks?\s+(?:may|can)\s+(?:differ|have\s+different)|each\s+deck\s+has\s+its\s+own\s+rotation', re.I)
RULE_HEADING = '### Deck rotation rule'


def _rotation_section(text: str) -> str:
    match = re.search(r'^### Deck rotation rule\n(.*?)(?=^#{1,3} |^---$|\Z)', text, re.DOTALL | re.MULTILINE)
    return match.group(1) if match else ''


def schema_doc_rotation_problems(text: str) -> list:
    """Every way the schema doc text drifts from the single-rotation rule; [] when it holds."""
    problems = []
    row = next((ln for ln in text.splitlines() if ln.startswith('| `rotation` |') and 'Absolute authored' in ln), '')
    if not row:
        problems.append('the deck field table has no `rotation` row')
    else:
        if 'same value' not in row:
            problems.append('the rotation row does not say every deck carries the same value')
        if not all(value in row for value in ('0', '90', '180', '270')):
            problems.append('the rotation row does not list 0, 90, 180 and 270')
        if 'Deck rotation rule' not in row:
            problems.append('the rotation row does not point to the Deck rotation rule')
    if 'rotates as one' not in text:
        problems.append('pitfall P3 does not say the ship rotates as one')
    if DECKS_MAY_DIFFER.search(text):
        problems.append('a sentence says decks may differ in rotation')

    section = _rotation_section(text)
    if not section:
        return problems + [f'no "{RULE_HEADING}" subsection']
    for phrase, why in (
        ('share one `rotation`', 'all decks share one rotation'),
        ('rotation_structure_fault', 'the rotation_structure_fault flag'),
        ('DECKPLAN DATA CORRUPT', 'the fixed player fault screen'),
        ('names nothing', 'that the flag names nothing'),
        (NO_SAVE_SENTENCE, 'that no save is refused'),
        (OFFSET_SENTENCE, 'that the 3D view follows the wire encounter_rotation_offset, so default_view.rotation_offset applies in 3D (Phase 39 D-R2)'),
        ('Phase 43', 'that the Blender scripts adopt the rule in Phase 43'),
        ('centre of the whole location', 'the centre the ship rotates about'),
        ('wire_rotation', 'the JSON-safe wire form of a non-finite rotation'),
        ('wire_non_finite', 'the wire form of every non-finite deck number'),
    ):
        if phrase not in section:
            problems.append(f'the Deck rotation rule subsection is missing: {why}')
    return problems


class SchemaDocRotationTests(SimpleTestCase):
    """The schema doc says what the system enforces about deck rotation (GEN-02)."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.doc = SCHEMA_DOC.read_text(encoding='utf-8')

    def _has_problem(self, mutated, needle):
        self.assertNotEqual(mutated, self.doc, 'the mutation must change the doc')
        self.assertTrue(any(needle in p for p in schema_doc_rotation_problems(mutated)), needle)

    def test_real_doc_has_no_problems(self):
        self.assertEqual(schema_doc_rotation_problems(self.doc), [])

    def test_mutation_row_without_same_value_wording_is_rejected(self):
        self._has_problem(self.doc.replace('must carry the same value', 'may carry any value'), 'same value')

    def test_mutation_heading_removed_is_rejected(self):
        self._has_problem(self.doc.replace(RULE_HEADING, '### Something else'), 'Deck rotation rule')

    def test_mutation_flag_name_removed_is_rejected(self):
        self._has_problem(self.doc.replace('rotation_structure_fault', 'rotation_flag'), 'rotation_structure_fault')

    def test_mutation_no_save_refusal_sentence_removed_is_rejected(self):
        self._has_problem(self.doc.replace(NO_SAVE_SENTENCE, ''), 'no save is refused')

    def test_mutation_rotation_offset_sentence_removed_is_rejected(self):
        self._has_problem(self.doc.replace(OFFSET_SENTENCE, ''), 'default_view.rotation_offset')

    def test_mutation_a_sentence_saying_decks_may_differ_is_rejected(self):
        self._has_problem(self.doc + '\nDecks may differ in rotation.\n', 'decks may differ')

    def test_mutation_pitfall_p3_loses_the_one_rotation_wording_is_rejected(self):
        self._has_problem(self.doc.replace('rotates as one', 'rotates deck by deck'), 'rotates as one')

    def test_mutation_wire_form_paragraph_loses_the_helper_name_is_rejected(self):
        self._has_problem(self.doc.replace('wire_rotation', 'wire_helper'), 'wire form')

    def test_mutation_wire_form_paragraph_loses_the_generic_helper_name_is_rejected(self):
        self._has_problem(self.doc.replace('wire_non_finite', 'wire_helper'), 'wire form')

    def test_empty_text_is_rejected(self):
        self.assertTrue(schema_doc_rotation_problems(''))
