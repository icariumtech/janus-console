"""
Door contract tests (Phase 37 plan 01: D-04, D-05, D-06, D-07, D-08, D-09).

`core/door_contract.py` is the one Python source of truth for the door-status list and the
structural door rules. The golden file `fixtures/door_structure_vectors.json` pins the rules for
this module and for the TypeScript mirror (plan 37-08), so both languages are held to identical
behaviour. The tests below also pin the Python-only edge cases JSON cannot express, the injection
safe once-per-file-version log, and the load-time report and deck marker in `load_deckplan`.
"""
import ast
import json
import os
import re
import tempfile
from pathlib import Path

import yaml
from django.test import SimpleTestCase, TestCase

from core import door_contract
from core.data_loader import DataLoader
from core import encounter_state
from core.views import gm_data_mapedit
from core.door_contract import (
    DOOR_STATUSES,
    ISSUE_CODES,
    DoorIssue,
    DoorStructureError,
    check_deckplan_data,
    door_label,
    log_door_issues,
    reset_door_warnings,
    structural_errors,
)

VECTOR_FILE = Path(__file__).resolve().parent / 'fixtures' / 'door_structure_vectors.json'
CONTRACT_FILE = Path(__file__).resolve().parents[1] / 'door_contract.py'

REQUIRED_CASES = (
    'valid-position-door', 'along-door', 'along-and-position', 'missing-position-and-along', 'missing-id',
    'empty-string-id', 'whitespace-id', 'non-string-id', 'duplicate-id-same-deck', 'duplicate-id-across-decks',
    'case-sensitive-ids-distinct', 'unknown-status-BROKEN', 'lowercase-status', 'absent-status-ok',
    'null-status-rejected', 'empty-decks', 'null-doors', 'missing-doors-key', 'non-mapping-deck',
    'no-id-label-uses-rooms', 'no-id-no-rooms-label-uses-index', 'multiple-errors-order',
)

GOOD_POSITION = {'x': 1, 'y': 2, 'angle': 0}


def _door(**fields):
    """A structurally valid door, with `fields` overriding or (None via _DROP) removing keys."""
    door = {'id': 'd1', 'rooms': ['a', 'b'], 'position': dict(GOOD_POSITION)}
    for key, value in fields.items():
        if value is _DROP:
            door.pop(key, None)
        else:
            door[key] = value
    return door


_DROP = object()


def _codes(issues):
    return [issue.code for issue in issues]


class DoorContractTests(SimpleTestCase):
    """The rules of `structural_errors`, one concept per test."""

    def test_status_list_is_the_five_words(self):
        self.assertEqual(DOOR_STATUSES, frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}))
        self.assertIsInstance(DOOR_STATUSES, frozenset)

    def test_issue_codes_are_the_five_faults(self):
        self.assertEqual(
            ISSUE_CODES, ('along', 'missing-position', 'missing-id', 'duplicate-id', 'unknown-status'),
        )

    def test_module_imports_nothing_from_django(self):
        tree = ast.parse(CONTRACT_FILE.read_text(encoding='utf-8'))
        roots = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                roots.update(alias.name.split('.')[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                roots.add(node.module.split('.')[0])
        self.assertNotIn('django', roots)

    def test_status_list_sits_on_one_source_line(self):
        lines = [ln for ln in CONTRACT_FILE.read_text(encoding='utf-8').splitlines() if ln.startswith('DOOR_STATUSES = frozenset')]
        self.assertEqual(len(lines), 1)
        for word in ('OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'):
            self.assertIn(f"'{word}'", lines[0])

    def test_valid_door_has_no_issue(self):
        self.assertEqual(structural_errors([{'id': 'main', 'doors': [_door(status='LOCKED')]}]), [])

    def test_along_yields_one_issue_naming_the_door(self):
        issues = structural_errors([{'id': 'main', 'doors': [_door(along=0.5, position=_DROP)]}])
        self.assertEqual(_codes(issues), ['along'])
        self.assertEqual(issues[0].label, 'd1')
        self.assertEqual(issues[0].deck_id, 'main')
        self.assertIn('d1', issues[0].message)

    def test_along_does_not_also_yield_missing_position(self):
        issues = structural_errors([{'id': 'main', 'doors': [_door(along=0.5, position=_DROP)]}])
        self.assertNotIn('missing-position', _codes(issues))

    def test_missing_or_incomplete_position(self):
        for name, position in (
            ('absent', _DROP), ('none', None), ('list', [1, 2, 0]), ('no angle', {'x': 1, 'y': 2}),
            ('bool x', {'x': True, 'y': 2, 'angle': 0}), ('string y', {'x': 1, 'y': '2', 'angle': 0}),
            ('none angle', {'x': 1, 'y': 2, 'angle': None}),
        ):
            with self.subTest(name):
                issues = structural_errors([{'id': 'main', 'doors': [_door(position=position)]}])
                self.assertEqual(_codes(issues), ['missing-position'])

    def test_float_and_zero_positions_are_valid(self):
        door = _door(position={'x': 0, 'y': 0.5, 'angle': 90.0})
        self.assertEqual(structural_errors([{'id': 'main', 'doors': [door]}]), [])

    def test_blank_and_non_string_ids_are_missing(self):
        for name, value in (('none', None), ('empty', ''), ('blank', ' \t'), ('int', 7), ('list', ['d1']), ('dict', {})):
            with self.subTest(name):
                issues = structural_errors([{'id': 'main', 'doors': [_door(id=value)]}])
                self.assertEqual(_codes(issues), ['missing-id'])

    def test_absent_id_is_missing(self):
        issues = structural_errors([{'id': 'main', 'doors': [_door(id=_DROP)]}])
        self.assertEqual(_codes(issues), ['missing-id'])

    def test_duplicate_id_names_the_later_door_only(self):
        decks = [{'id': 'low', 'doors': [_door()]}, {'id': 'high', 'doors': [_door(), _door(id='d2')]}]
        issues = structural_errors(decks)
        self.assertEqual(_codes(issues), ['duplicate-id'])
        self.assertEqual(issues[0].deck_id, 'high')
        self.assertIn('low', issues[0].message)

    def test_ids_compare_by_exact_code_points(self):
        doors = [_door(id='Door_1'), _door(id='door_1'), _door(id='é'), _door(id='é')]
        self.assertEqual(structural_errors([{'id': 'main', 'doors': doors}]), [])

    def test_status_matching_is_exact_and_case_sensitive(self):
        for status in ('BROKEN', 'open', 'Open', 'OPEN ', '', None, 7, ['OPEN'], {'a': 1}, True):
            with self.subTest(repr(status)):
                issues = structural_errors([{'id': 'main', 'doors': [_door(status=status)]}])
                self.assertEqual(_codes(issues), ['unknown-status'])

    def test_every_contract_status_is_accepted_and_absent_status_is_fine(self):
        for status in sorted(DOOR_STATUSES):
            with self.subTest(status):
                self.assertEqual(structural_errors([{'id': 'main', 'doors': [_door(status=status)]}]), [])
        self.assertEqual(structural_errors([{'id': 'main', 'doors': [_door()]}]), [])

    def test_unknown_status_message_lists_the_five_sorted(self):
        issue = structural_errors([{'id': 'main', 'doors': [_door(status='BROKEN')]}])[0]
        self.assertIn('CLOSED, DAMAGED, LOCKED, OPEN, SEALED', issue.message)
        self.assertNotIn('BROKEN, ', issue.message)

    def test_message_starts_with_door_label_and_deck(self):
        issue = structural_errors([{'id': 'main_deck', 'doors': [_door(id='cargo_door_1', status='x')]}])[0]
        self.assertTrue(issue.message.startswith('door cargo_door_1 (deck main_deck): '), issue.message)

    def test_label_rule(self):
        self.assertEqual(door_label({'id': 'd1', 'rooms': ['a', 'b']}, 'main', 3), 'd1')
        self.assertEqual(door_label({'rooms': ['a', 'b']}, 'main', 3), '[a, b]')
        self.assertEqual(door_label({'rooms': ['a']}, 'main', 3), '[a]')
        self.assertEqual(door_label({'id': ' ', 'rooms': ['a', 'b']}, 'main', 3), '[a, b]')
        self.assertEqual(door_label({'id': 5, 'rooms': ['a', 'b']}, 'main', 3), '[a, b]')
        self.assertEqual(door_label({'rooms': []}, 'main', 3), '#3 on deck main')
        self.assertEqual(door_label({'rooms': 'ab'}, 'main', 0), '#0 on deck main')
        self.assertEqual(door_label({}, 'main', 2), '#2 on deck main')

    def test_issue_order_is_deck_then_door_then_rule(self):
        door = _door(id='x', along=0.5, position=_DROP, status='BROKEN')
        self.assertEqual(
            _codes(structural_errors([{'id': 'main', 'doors': [door]}])), ['along', 'unknown-status'],
        )
        door = {'rooms': ['a', 'b'], 'status': 'BROKEN'}
        self.assertEqual(
            _codes(structural_errors([{'id': 'main', 'doors': [door]}])),
            ['missing-position', 'missing-id', 'unknown-status'],
        )

    def test_empty_and_malformed_input_never_raises(self):
        for name, decks in (
            ('none', None), ('empty list', []), ('string', 'decks'), ('dict', {'a': 1}), ('int', 3),
            ('doors none', [{'id': 'm', 'doors': None}]), ('no doors key', [{'id': 'm'}]),
            ('doors dict', [{'id': 'm', 'doors': {'a': 1}}]), ('deck string', ['m']), ('deck none', [None]),
            ('door string', [{'id': 'm', 'doors': ['d']}]), ('door none', [{'id': 'm', 'doors': [None]}]),
        ):
            with self.subTest(name):
                self.assertEqual(structural_errors(decks), [])

    def test_does_not_mutate_its_input(self):
        decks = [{'id': 'main', 'doors': [_door(along=0.5, status='BROKEN')]}]
        before = json.dumps(decks, sort_keys=True)
        structural_errors(decks)
        self.assertEqual(json.dumps(decks, sort_keys=True), before)

    def test_check_deckplan_data_accepts_any_root(self):
        for root in (None, [], 'x', 3, {}, {'decks': None}, {'decks': {}}, {'decks': 'x'}):
            with self.subTest(repr(root)):
                self.assertEqual(check_deckplan_data(root), [])
        issues = check_deckplan_data({'decks': [{'id': 'main', 'doors': [_door(along=0.5)]}]})
        self.assertEqual(_codes(issues), ['along'])

    def test_door_structure_error_carries_the_issues(self):
        issues = [
            DoorIssue('along', 'd1', 'main', 'door d1 (deck main): along'),
            DoorIssue('missing-id', '[a, b]', 'main', 'door [a, b] (deck main): id'),
        ]
        error = DoorStructureError(issues)
        self.assertIsInstance(error, ValueError)
        self.assertEqual(error.issues, issues)
        self.assertEqual(str(error), 'door d1 (deck main): along; door [a, b] (deck main): id')


class DoorLogTests(SimpleTestCase):
    """`log_door_issues`: once per file version, injection safe, never raises (T-37-01)."""

    def setUp(self):
        reset_door_warnings()

    def _issue(self, label='d1', code='along'):
        return DoorIssue(code, label, 'main', f'door {label} (deck main): problem')

    def test_logs_once_per_file_version(self):
        issues = [self._issue()]
        with self.assertLogs('core.door_contract', level='WARNING') as first:
            log_door_issues('/data/x/deckplan.yaml', 1, issues)
        self.assertEqual(len(first.records), 1)
        self.assertIn('d1', first.records[0].getMessage())
        with self.assertNoLogs('core.door_contract', level='WARNING'):
            log_door_issues('/data/x/deckplan.yaml', 1, issues)
        with self.assertLogs('core.door_contract', level='WARNING') as third:
            log_door_issues('/data/x/deckplan.yaml', 2, issues)
        self.assertEqual(len(third.records), 1)

    def test_different_doors_and_codes_log_separately(self):
        with self.assertLogs('core.door_contract', level='WARNING') as logged:
            log_door_issues('s', 1, [self._issue('d1'), self._issue('d2'), self._issue('d1', 'unknown-status')])
        self.assertEqual(len(logged.records), 3)

    def test_reset_forgets_logged_issues(self):
        with self.assertLogs('core.door_contract', level='WARNING'):
            log_door_issues('s', 1, [self._issue()])
        reset_door_warnings()
        with self.assertLogs('core.door_contract', level='WARNING'):
            log_door_issues('s', 1, [self._issue()])

    def test_newlines_in_an_id_cannot_forge_log_lines(self):
        evil = 'good\r\nERROR forged line'
        issue = DoorIssue('missing-id', evil, 'main', f'door {evil} (deck main): problem')
        with self.assertLogs('core.door_contract', level='WARNING') as logged:
            log_door_issues('/data/a\nb/deckplan.yaml', 1, [issue])
        record = logged.records[0]
        self.assertNotIn('\n', record.getMessage())
        self.assertNotIn('\r', record.getMessage())
        self.assertIn('forged line', record.getMessage())

    def test_values_travel_as_logging_arguments(self):
        with self.assertLogs('core.door_contract', level='WARNING') as logged:
            log_door_issues('/data/x/deckplan.yaml', 1, [self._issue('weird %s %d')])
        record = logged.records[0]
        self.assertTrue(record.args, 'authored text must be a logging argument, not part of the template')
        self.assertNotIn('weird', str(record.msg))
        self.assertIn('weird %s %d', record.getMessage())

    def test_never_raises_on_malformed_input(self):
        for issues in (None, 'x', 3, {}, [None], ['x'], [object()], [DoorIssue(None, None, None, None)], [()]):
            with self.subTest(repr(issues)):
                log_door_issues('s', 1, issues)
        log_door_issues(None, object(), [self._issue()])


class DoorStructureVectorTests(SimpleTestCase):
    """The golden vectors shared with the TypeScript mirror (plan 37-08)."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.vectors = json.loads(VECTOR_FILE.read_text(encoding='utf-8'))

    def test_the_file_is_not_empty(self):
        self.assertEqual(self.vectors['version'], 1)
        self.assertGreaterEqual(len(self.vectors['cases']), 20)

    def test_every_required_case_is_present(self):
        names = [case['name'] for case in self.vectors['cases']]
        self.assertEqual(len(names), len(set(names)), 'case names are unique')
        for required in REQUIRED_CASES:
            self.assertIn(required, names)

    def test_every_vector_matches(self):
        for case in self.vectors['cases']:
            with self.subTest(case['name']):
                issues = structural_errors(case['decks'])
                actual = [{'code': i.code, 'label': i.label, 'deck': i.deck_id} for i in issues]
                self.assertEqual(actual, case['expected'])


def _write_deckplan(directory, decks):
    path = Path(directory) / 'deckplan.yaml'
    path.write_text(yaml.safe_dump({'decks': decks}, sort_keys=False), encoding='utf-8')
    return path


def _deck(deck_id, level, doors):
    return {
        'id': deck_id, 'name': deck_id.title(), 'level': level,
        'rooms': [{'id': f'{deck_id}_a', 'name': 'A', 'x': 0, 'y': 0, 'w': 4, 'h': 4},
                  {'id': f'{deck_id}_b', 'name': 'B', 'x': 4, 'y': 0, 'w': 4, 'h': 4}],
        'doors': doors,
    }


def _good_door(door_id, deck_id):
    return {'id': door_id, 'rooms': [f'{deck_id}_a', f'{deck_id}_b'], 'position': {'x': 4, 'y': 2, 'angle': 90}}


def _along_door(door_id, deck_id):
    return {'id': door_id, 'rooms': [f'{deck_id}_a', f'{deck_id}_b'], 'along': 0.5}


class LoaderDoorReportTests(TestCase):
    """Success criterion 2, load side: the loader names the door once per file version and marks every deck."""

    def setUp(self):
        reset_door_warnings()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.loader = DataLoader(self.tmp.name)

    def test_along_door_warns_once_per_file_version(self):
        path = _write_deckplan(self.tmp.name, [_deck('main', 1, [_along_door('cargo_door_1', 'main')])])
        with self.assertLogs('core.door_contract', level='WARNING') as first:
            self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(first.records), 1)
        message = first.records[0].getMessage()
        self.assertIn('cargo_door_1', message)
        self.assertIn(str(path), message)

        with self.assertNoLogs('core.door_contract', level='WARNING'):
            self.loader.load_deckplan(self.tmp.name)

        later = path.stat().st_mtime + 10
        os.utime(path, (later, later))
        with self.assertLogs('core.door_contract', level='WARNING') as third:
            self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(third.records), 1)

    def test_a_faulty_deckplan_still_loads_with_unchanged_keys(self):
        _write_deckplan(self.tmp.name, [_deck('main', 1, [_along_door('d1', 'main')])])
        loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(sorted(loaded), ['decks', 'default_view', 'hull', 'shafts', 'total_decks'])
        self.assertEqual(loaded['total_decks'], 1)
        self.assertEqual(loaded['decks'][0]['doors'][0]['id'], 'd1')

    def test_a_valid_deckplan_does_not_warn_and_is_not_marked(self):
        _write_deckplan(self.tmp.name, [
            _deck('low', 1, [_good_door('d1', 'low')]), _deck('high', 2, [_good_door('d2', 'high')]),
        ])
        with self.assertNoLogs('core.door_contract', level='WARNING'):
            loaded = self.loader.load_deckplan(self.tmp.name)
        for deck in loaded['decks']:
            self.assertNotIn('door_structure_fault', deck)

    def test_a_fault_on_one_deck_marks_every_deck(self):
        _write_deckplan(self.tmp.name, [
            _deck('low', 1, [_good_door('d1', 'low')]), _deck('high', 2, [_along_door('d2', 'high')]),
        ])
        with self.assertLogs('core.door_contract', level='WARNING'):
            loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual([d['id'] for d in loaded['decks']], ['low', 'high'])
        for deck in loaded['decks']:
            self.assertIs(deck.get('door_structure_fault'), True)

    def test_a_duplicate_id_across_decks_marks_both_decks(self):
        _write_deckplan(self.tmp.name, [
            _deck('low', 1, [_good_door('shared', 'low')]), _deck('high', 2, [_good_door('shared', 'high')]),
        ])
        with self.assertLogs('core.door_contract', level='WARNING'):
            loaded = self.loader.load_deckplan(self.tmp.name)
        for deck in loaded['decks']:
            self.assertIs(deck.get('door_structure_fault'), True)

    def test_the_marker_is_a_bare_boolean_naming_nothing(self):
        _write_deckplan(self.tmp.name, [_deck('main', 1, [_along_door('secret_door', 'main')])])
        with self.assertLogs('core.door_contract', level='WARNING'):
            loaded = self.loader.load_deckplan(self.tmp.name)
        deck = loaded['decks'][0]
        self.assertIs(deck['door_structure_fault'], True)
        self.assertNotIn('secret_door', json.dumps({k: v for k, v in deck.items() if k != 'doors'}))

    def test_a_deck_entry_that_is_not_a_mapping_is_skipped_without_raising(self):
        path = Path(self.tmp.name) / 'deckplan.yaml'
        good = _deck('main', 1, [_along_door('d1', 'main')])
        path.write_text(yaml.safe_dump({'decks': [good]}), encoding='utf-8')
        # The marker block must tolerate a non-mapping entry among the decks it marks. The sort
        # in load_deckplan needs mappings, so exercise the block through the contract directly.
        mixed = ['not a deck', good]
        self.assertEqual(_codes(structural_errors(mixed)), ['along'])
        loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertIs(loaded['decks'][0]['door_structure_fault'], True)


# --- Task 2: one status list across every text surface (D-05, D-07) ------------------------------------

REPO_ROOT = Path(__file__).resolve().parents[2]
# Upper-case words of FOUR or more letters: the lower bound is four because OPEN has four letters, and a
# bound of five would silently drop it and make every comparison fail by construction.
STATUS_WORD = re.compile(r'\b[A-Z]{4,}\b')
RETIRED_STATUS = 'BROKEN'


def status_words(span: str) -> set:
    """The set of status words in one anchored text span."""
    return set(STATUS_WORD.findall(span))


def _read(relative: str) -> str:
    return (REPO_ROOT / relative).read_text(encoding='utf-8')


def _line_starting(text: str, prefix: str) -> str:
    matches = [ln for ln in text.splitlines() if ln.startswith(prefix)]
    assert matches, f'no line starts with {prefix!r}'
    return matches[0]


def _mcp_status_group() -> str:
    """The pipe-separated parenthesised group on the doors status line of mcp_server.py."""
    match = re.search(r'doors: status \(([^)]*)\)', _read('mcp_server.py'))
    assert match, 'doors status line not found in mcp_server.py'
    return match.group(1)


class DoorStatusParityTests(SimpleTestCase):
    """Every status list is the contract set: compared as sets, never as orderings."""

    def test_helper_extracts_all_five_words_including_open(self):
        self.assertEqual(
            status_words('OPEN | CLOSED | LOCKED | SEALED | DAMAGED'),
            {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'},
        )

    def test_helper_sees_a_sixth_word(self):
        self.assertEqual(len(status_words('OPEN | CLOSED | LOCKED | SEALED | DAMAGED | ' + RETIRED_STATUS)), 6)

    def test_helper_sees_a_dropped_open(self):
        words = status_words('CLOSED | LOCKED | SEALED | DAMAGED')
        self.assertEqual(len(words), 4)
        self.assertNotIn('OPEN', words)

    def test_encounter_state_is_bound_to_the_contract(self):
        self.assertIs(encounter_state.VALID_DOOR_STATUSES, DOOR_STATUSES)

    def test_mapedit_enum_is_bound_to_the_contract(self):
        self.assertIs(gm_data_mapedit._DOOR_STATUS_ENUM, DOOR_STATUSES)
        self.assertEqual(len(gm_data_mapedit._DOOR_STATUS_ENUM), 5)

    def test_set_door_status_rejects_the_retired_word(self):
        with self.assertRaises(ValueError):
            encounter_state.set_door_status('x', RETIRED_STATUS)

    # The Blender exporter no longer holds a door status list (plan 43-09: doors never reach the glb, the importer
    # copies the YAML status through), so there is no literal in tools/blender/export_ship.py to compare.

    def test_mcp_docstring_matches(self):
        self.assertEqual(status_words(_mcp_status_group()), set(DOOR_STATUSES))

    def test_schema_status_row_matches(self):
        row = _line_starting(_read('docs/schemas/schema-encounters.md'), '| `status` | enum |')
        self.assertEqual(status_words(row), set(DOOR_STATUSES))

    def test_schema_enum_line_matches(self):
        line = _line_starting(_read('docs/schemas/schema-encounters.md'), '**Door status enum:**')
        self.assertEqual(status_words(line), set(DOOR_STATUSES))

    def test_retired_word_appears_in_no_python_side_surface(self):
        for relative in (
            'core/views/gm_data_mapedit.py', 'mcp_server.py', 'docs/schemas/schema-encounters.md',
            'tools/blender/export_ship.py',
        ):
            with self.subTest(relative):
                self.assertNotIn(RETIRED_STATUS, _read(relative))

    def test_schema_doc_no_longer_carries_the_legacy_alias_note(self):
        self.assertNotIn('legacy alias', _read('docs/schemas/schema-encounters.md'))


# --- Plan 37-11 Task 1: the schema doc door section is pinned (DOOR-05) --------------------------------

SCHEMA_DOC = 'docs/schemas/schema-encounters.md'
EXAMPLE_FENCE = re.compile(r'```yaml\n(.*?)```', re.DOTALL)
ALONG_COLON = re.compile(r'\balong\s*:')
AUTO_ID_WORDING = re.compile(r'auto[- ]?(derived|generated)|derived from|list index|array index', re.IGNORECASE)
DOOR_PITFALL_PHRASES = (
    'not per deck',  # ids are unique across ALL decks of the deckplan
    'key of live door status',  # renaming a door loses its state
    'exterior door lists one room',
)
RENDER_REFUSAL_PHRASES = (
    'DECKPLAN DATA CORRUPT',
    'Players see only that fixed text',
    'The GM sees the exact errors',
    'Lenient geometry',
    'later one in list order is',
)
DOOR_FIELD_ROWS = ('rooms', 'id', 'position', 'width', 'type', 'status')


def _door_section(text: str) -> str:
    match = re.search(r'^## Door Fields\n(.*?)(?=^## )', text, re.DOTALL | re.MULTILINE)
    return match.group(1) if match else ''


def _rect_edges(room: dict) -> list:
    """Each rect of a grid room as (x0, y0, x1, y1)."""
    return [(r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h']) for r in room.get('rects') or []]


def _on_shared_wall(door: dict, rooms_by_id: dict) -> bool:
    """True when a two-room door's centre lies on a wall edge shared by a rect of each room."""
    position = door['position']
    x, y, angle = position['x'], position['y'], position['angle']
    first, second = (rooms_by_id.get(room_id) for room_id in door['rooms'][:2])
    if first is None or second is None:
        return False
    for ax0, ay0, ax1, ay1 in _rect_edges(first):
        for bx0, by0, bx1, by1 in _rect_edges(second):
            if angle == 90:
                for edge_a, edge_b in ((ax1, bx0), (ax0, bx1)):
                    if edge_a == edge_b == x and max(ay0, by0) <= y <= min(ay1, by1):
                        return True
            elif angle == 0:
                for edge_a, edge_b in ((ay1, by0), (ay0, by1)):
                    if edge_a == edge_b == y and max(ax0, bx0) <= x <= min(ax1, bx1):
                        return True
    return False


def schema_doc_door_problems(text: str) -> list:
    """Every way the schema doc text breaks the fixed-position door contract; [] when it holds."""
    problems = []
    section = _door_section(text)
    if not section:
        return ['no "## Door Fields" section']

    if re.search(r'^\|\s*`along`', text, re.MULTILINE):
        problems.append('a table row documents the retired `along` field')
    if ALONG_COLON.search(text):
        problems.append('an `along:` example or key line is present')
    if AUTO_ID_WORDING.search(section):
        problems.append('the door section describes ids as auto-derived or built from a list index')

    for field in DOOR_FIELD_ROWS:
        if not re.search(rf'^\| `{field}` \|', section, re.MULTILINE):
            problems.append(f'the door field table has no `{field}` row')
    id_row = next((ln for ln in section.splitlines() if ln.startswith('| `id` |')), '')
    if '| yes |' not in id_row or 'Unique across all decks' not in id_row:
        problems.append('the id row must be required and unique across all decks')
    position_row = next((ln for ln in section.splitlines() if ln.startswith('| `position` |')), '')
    if '| yes |' not in position_row or not all(k in position_row for k in ('x', 'y', 'angle')):
        problems.append('the position row must be required and name x, y and angle')
    status_line = next((ln for ln in section.splitlines() if ln.startswith('**Door status enum:**')), '')
    if status_words(status_line) != set(DOOR_STATUSES):
        problems.append('the door status enum line does not list exactly the five contract statuses')
    if 'engineering_door_0' not in section:
        problems.append('the id convention example engineering_door_0 is missing')

    address = [ln for ln in text.splitlines() if 'edit_map_element(' in ln and '_door_' in ln]
    if not address:
        problems.append('no edit_map_element example addresses a door by explicit id')
    if 'Doors are addressed by their explicit `id`' not in text:
        problems.append('the door-address sentence (explicit id) is missing')

    for phrase in RENDER_REFUSAL_PHRASES:
        if phrase not in section:
            problems.append(f'render refusal text is missing: {phrase!r}')
    for phrase in DOOR_PITFALL_PHRASES:
        if phrase not in section:
            problems.append(f'door pitfall is missing: {phrase!r}')

    blocks = EXAMPLE_FENCE.findall(text)
    if not blocks:
        problems.append('the doc has no fenced yaml example deckplan')
    else:
        try:
            data = yaml.safe_load(blocks[-1])
        except yaml.YAMLError as exc:
            problems.append(f'the example deckplan does not parse: {exc}')
            data = None
        if data is not None:
            issues = check_deckplan_data(data)
            if issues:
                problems.append('the example deckplan fails the structural check: ' + ', '.join(_codes(issues)))
            for deck in (data or {}).get('decks') or []:
                rooms = {room['id']: room for room in deck.get('rooms') or []}
                doors = deck.get('doors') or []
                if not doors:
                    problems.append('the example deckplan has no door')
                for door in doors:
                    if len(door.get('rooms') or []) == 2 and not _on_shared_wall(door, rooms):
                        problems.append(f"example door {door.get('id')!r} is not on the wall its rooms share")
    return problems


class SchemaDocDoorTests(SimpleTestCase):
    """The door section of the canonical schema doc says what the system enforces (DOOR-05)."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.doc = _read(SCHEMA_DOC)

    def test_real_doc_has_no_problems(self):
        self.assertEqual(schema_doc_door_problems(self.doc), [])

    def test_mutation_along_line_is_rejected(self):
        mutated = self.doc.replace('**Door status enum:**', '      along: { room: a, wall: north }\n\n**Door status enum:**', 1)
        self.assertTrue(any('along' in p for p in schema_doc_door_problems(mutated)))

    def test_mutation_along_table_row_is_rejected(self):
        mutated = self.doc.replace('| `width` |', '| `along` | mapping | no | relational placement |\n| `width` |', 1)
        self.assertTrue(any('along' in p for p in schema_doc_door_problems(mutated)))

    def test_mutation_auto_derived_id_wording_is_rejected(self):
        mutated = self.doc.replace(
            '**Door status enum:**',
            'The id is auto-derived from the room and its list index.\n\n**Door status enum:**', 1)
        self.assertTrue(any('auto-derived' in p for p in schema_doc_door_problems(mutated)))

    def test_mutation_fault_screen_sentence_removed_is_rejected(self):
        sentence = next(s for s in self.doc.split('. ') if 'Players see only that fixed text' in s)
        mutated = self.doc.replace(sentence, 'Players see a map')
        self.assertTrue(any('Players see only that fixed text' in p for p in schema_doc_door_problems(mutated)))

    def test_mutation_pitfalls_removed_is_rejected(self):
        mutated = re.sub(r'\*\*P(?:8|9|10) .*?(?:\n\n|\Z)', '', self.doc, flags=re.DOTALL)
        problems = schema_doc_door_problems(mutated)
        for phrase in DOOR_PITFALL_PHRASES:
            self.assertTrue(any(phrase in p for p in problems), phrase)

    def test_mutation_example_door_off_its_wall_is_rejected(self):
        mutated = self.doc.replace('position: { x: 6, y: 1.5, angle: 90 }', 'position: { x: 4, y: 1.5, angle: 90 }')
        self.assertNotEqual(mutated, self.doc)
        self.assertTrue(any('share' in p for p in schema_doc_door_problems(mutated)))

    def test_mutation_example_door_without_id_is_rejected(self):
        mutated = self.doc.replace('      - id: bridge_door_0\n        rooms', '      - rooms')
        self.assertNotEqual(mutated, self.doc)
        self.assertTrue(any('structural check' in p for p in schema_doc_door_problems(mutated)))

    def test_empty_text_is_rejected(self):
        self.assertTrue(schema_doc_door_problems(''))
