"""
Rule tests for ladder and elevator shafts (Phase 36 Plan 02, D-01 to D-04 and D-15).

`validate_shafts` is the one canonical rule set (kinds, stop collection, pairwise
alignment, pass-through ordering, seven issue codes). The JSON golden file
`fixtures/shaft_vectors.json` is the single source of expected results for it and for
the TypeScript mirror (Plan 36-05), so both languages are held to identical behaviour.
The tests below also pin the Python-only edge cases JSON cannot express and the
deduplicated, injection-safe `log_shaft_issues` helper.
"""
import copy
import json
import math
from pathlib import Path

from django.test import SimpleTestCase

from core import encounter_shafts
from core.encounter_shafts import (
    GHOST_POI_KEYS,
    ISSUE_LOG_MESSAGES,
    ISSUE_ORDER,
    SHAFT_ALIGN_TOLERANCE_CELLS,
    SHAFT_SIZE_MAX_CELLS,
    all_deck_shaft_pois,
    all_deck_shaft_sizes,
    attach_ghost_shaft_pois,
    ghost_shaft_pois,
    hidden_active_shaft_stops,
    log_shaft_issues,
    normalize_shaft_size,
    normalize_shaft_sizes,
    reset_shaft_warnings,
    revealed_decks,
    revealed_shaft_ids,
    shaft_continuations,
    shaft_view,
    validate_shafts,
)
from core.encounter_utils import select_adjacent_decks

VECTOR_FILE = Path(__file__).resolve().parent / 'fixtures' / 'shaft_vectors.json'
CONTINUATION_VECTOR_FILE = Path(__file__).resolve().parent / 'fixtures' / 'shaft_continuation_vectors.json'
SIZE_VECTOR_FILE = Path(__file__).resolve().parent / 'fixtures' / 'shaft_size_vectors.json'

REQUIRED_CASES = (
    'two-deck-ladder-ok', 'centre-fallback-rects', 'centre-order-rects-before-polygon', 'centre-circle',
    'centre-polygon', 'empty-position-falls-back-to-centre', 'pass-through-three-decks',
    'tolerance-boundary-inclusive', 'tolerance-exceeded', 'tolerance-euclidean-not-chebyshev', 'single-stop',
    'mixed-kinds', 'ladder-variants-one-kind', 'elevator-variants-one-kind', 'icon-not-ladder',
    'icon-prefix-is-not-a-match', 'room-id-elevator-is-not-an-icon', 'duplicate-stop-on-deck',
    'invalid-shaft-id', 'unresolved-position-top-level', 'bool-and-string-position-rejected',
    'level-order-not-list-order', 'two-shafts-independent', 'top-level-poi-with-explicit-position-valid',
    'no-shaft-no-noise', 'shaft-id-is-case-sensitive',
)

# The case names of shaft_size_vectors.json that the TypeScript mirror (36-17) pins again.
REQUIRED_SIZE_CASES = (
    'size-3x2-ok', 'no-entry-defaults-1x1', 'fractional-size-ok', 'max-cells-inclusive', 'over-cap-w',
    'over-cap-h', 'huge-size-literal', 'zero-w', 'negative-h', 'boolean-w', 'string-h', 'null-w', 'missing-h',
    'missing-size-key', 'size-not-a-mapping', 'entry-not-a-mapping', 'block-not-a-mapping', 'empty-id-key',
    'entry-without-stops', 'entry-matches-only-an-ignored-icon', 'invalid-size-and-no-stops',
    'invalid-size-shaft-still-drawn-1x1', 'entry-for-single-stop-shaft', 'ids-are-case-sensitive',
    'extra-keys-ignored', 'two-shafts-independent-sizes', 'null-and-empty-block-no-issues',
    'prototype-like-ids-are-ordinary',
)

RECT = [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]


def _load_vectors():
    with open(VECTOR_FILE, encoding='utf-8') as fh:
        return json.load(fh)


def _reduce(shafts):
    """The golden form of the shafts: kind plus the stop fields deck, x, y, icon."""
    return {
        shaft_id: {
            'kind': shaft['kind'],
            'stops': [{k: stop[k] for k in ('deck', 'x', 'y', 'icon')} for stop in shaft['stops']],
        }
        for shaft_id, shaft in shafts.items()
    }


def _deck(deck_id, level, poi=None, **extra):
    deck = {'id': deck_id, 'level': level, 'rooms': [{'id': f'{deck_id}_r', 'rects': copy.deepcopy(RECT)}]}
    if poi is not None:
        deck['rooms'][0]['poi'] = poi
    deck.update(extra)
    return deck


def _ladder(x=2, y=2, shaft='L', **extra):
    poi = {'icon': 'ladder', 'shaft': shaft, 'position': {'x': x, 'y': y}}
    poi.update(extra)
    return poi


def _codes(report):
    return [(i['code'], i['shaft'], i['decks']) for i in report['issues']]


class ShaftVectorTests(SimpleTestCase):
    """validate_shafts against the golden vectors."""

    def test_vectors(self):
        for case in _load_vectors()['cases']:
            with self.subTest(case['name']):
                decks = copy.deepcopy(case['decks'])
                report = validate_shafts(decks)
                self.assertEqual(report['issues'], case['expect']['issues'])
                self.assertEqual(_reduce(report['shafts']), case['expect']['shafts'])
                self.assertEqual(decks, case['decks'], 'validate_shafts mutated its input')

    def test_vector_file_is_complete(self):
        data = _load_vectors()
        names = [c['name'] for c in data['cases']]
        self.assertGreaterEqual(len(names), 26)
        self.assertEqual(len(names), len(set(names)), 'duplicate case names')
        self.assertEqual(sorted(set(REQUIRED_CASES) - set(names)), [])
        self.assertEqual(data['tolerance'], SHAFT_ALIGN_TOLERANCE_CELLS)

    def test_issue_order_lists_the_nine_codes_canonically(self):
        self.assertEqual(ISSUE_ORDER, (
            'misaligned', 'icon-not-ladder-or-elevator', 'mixed-kinds', 'single-stop',
            'duplicate-stop-on-deck', 'invalid-shaft-id', 'unresolved-position',
            'invalid-shaft-size', 'shaft-entry-without-stops',
        ))

    def test_no_block_gives_the_same_issues_and_only_the_default_size(self):
        # Test Y2 (D-23): without a `shafts:` block validate_shafts is what it was, plus `size` 1 by 1.
        new_codes = {'invalid-shaft-size', 'shaft-entry-without-stops'}
        for case in _load_vectors()['cases']:
            with self.subTest(case['name']):
                for report in (validate_shafts(copy.deepcopy(case['decks'])),
                               validate_shafts(copy.deepcopy(case['decks']), None)):
                    self.assertEqual(report['issues'], case['expect']['issues'])
                    self.assertEqual(new_codes & {i['code'] for i in report['issues']}, set())
                    self.assertEqual(_reduce(report['shafts']), case['expect']['shafts'])
                    for shaft in report['shafts'].values():
                        self.assertEqual(shaft['size'], {'w': 1, 'h': 1})

    def test_the_tolerance_is_one_grid_cell(self):
        self.assertEqual(SHAFT_ALIGN_TOLERANCE_CELLS, 1.0)


class ShaftEdgeTests(SimpleTestCase):
    """Python-only edge cases: malformed data never raises, input is never mutated."""

    def _pair(self, bad_position):
        """Deck a carries the bad authored position, deck b a good stop of the same shaft."""
        return [
            _deck('a', 1, [{'icon': 'ladder', 'shaft': 'L', 'position': bad_position}]),
            _deck('b', 2, [_ladder()]),
        ]

    def test_non_finite_and_boolean_coordinates_are_unresolved(self):
        for label, position in (
            ('nan', {'x': math.nan, 'y': 2}), ('inf', {'x': 2, 'y': math.inf}),
            ('minus inf', {'x': -math.inf, 'y': 2}), ('bool', {'x': 2, 'y': False}),
            ('missing y', {'x': 2}), ('string', {'x': '2', 'y': '2'}), ('list', [2, 2]),
            ('huge int', {'x': 10 ** 400, 'y': 2}),
        ):
            with self.subTest(label):
                report = validate_shafts(self._pair(position))
                self.assertEqual(_codes(report), [('unresolved-position', 'L', ['a'])])
                self.assertEqual(report['shafts'], {})

    def test_falsy_room_level_positions_fall_back_to_the_room_centre(self):
        # The Python-falsy rule: `entry.get('position') or centre`. The TypeScript side pins the same list.
        for label, position in (('zero', 0), ('empty string', ''), ('empty list', []), ('false', False),
                                ('empty mapping', {}), ('null', None)):
            with self.subTest(label):
                report = validate_shafts(self._pair(position))
                self.assertEqual(report['issues'], [])
                self.assertEqual([(s['x'], s['y']) for s in report['shafts']['L']['stops']], [(2, 2), (2, 2)])

    def test_malformed_input_never_raises(self):
        good = [_deck('a', 1, [_ladder()]), _deck('b', 2, [_ladder()])]
        for label, decks in (
            ('not a list', None), ('a string', 'decks'), ('empty', []),
            ('non-dict decks', [None, 5, 'x', ['y']]),
            ('deck without id', [{'level': 1, 'rooms': []}]),
            ('numeric id', [{'id': 7, 'rooms': [{'id': 'r', 'poi': [_ladder()]}]}]),
            ('rooms not a list', [{'id': 'a', 'level': 1, 'rooms': 'nope'}]),
            ('poi not a list', [{'id': 'a', 'level': 1, 'rooms': [], 'poi': 'nope'}]),
            ('non-dict top-level poi', [{'id': 'a', 'level': 1, 'rooms': [], 'poi': ['x', 5, None]}]),
            ('non-dict room poi', [{'id': 'a', 'level': 1, 'rooms': [{'id': 'r', 'poi': ['x']}]}]),
            ('room without id', [{'id': 'a', 'level': 1, 'rooms': [{'poi': [_ladder()]}]}]),
        ):
            with self.subTest(label):
                report = validate_shafts(decks)
                self.assertEqual(report, {'issues': [], 'shafts': {}})
        # Malformed decks next to good ones do not disturb them.
        report = validate_shafts([None, 'x'] + good)
        self.assertEqual(sorted(report['shafts']), ['L'])

    def test_non_dict_entries_in_a_poi_list_without_rooms_are_skipped(self):
        decks = [
            {'id': 'a', 'level': 1, 'poi': ['x', None, _ladder(room='r')]},
            {'id': 'b', 'level': 2, 'poi': [_ladder(room='r')]},
        ]
        self.assertEqual(sorted(validate_shafts(decks)['shafts']), ['L'])

    def test_a_deck_whose_normalisation_raises_is_skipped_and_the_rest_validate(self):
        broken = {'id': 'a', 'level': 1, 'rooms': [{'id': 'a_r', 'rects': [{'y': 0, 'w': 4, 'h': 4}], 'poi': [
            {'icon': 'ladder', 'shaft': 'L'}]}]}
        report = validate_shafts([broken, _deck('b', 2, [_ladder()]), _deck('c', 3, [_ladder()])])
        self.assertEqual(report['issues'], [])
        self.assertEqual([s['deck'] for s in report['shafts']['L']['stops']], ['b', 'c'])

    def test_a_non_numeric_level_sorts_as_zero(self):
        decks = [_deck('b', 'high', [_ladder()]), _deck('c', 3, [_ladder()]), _deck('a', True, [_ladder()])]
        stops = validate_shafts(decks)['shafts']['L']['stops']
        self.assertEqual([(s['deck'], s['level']) for s in stops], [('b', 0), ('a', 0), ('c', 3)])

    def test_levels_tie_in_input_order(self):
        decks = [_deck('z', 1, [_ladder()]), _deck('m', 1, [_ladder()])]
        self.assertEqual([s['deck'] for s in validate_shafts(decks)['shafts']['L']['stops']], ['z', 'm'])

    def test_the_stop_carries_level_kind_room_and_shaft(self):
        decks = [_deck('a', 1, [_ladder(icon='ladder top')]), _deck('b', 2, [{'icon': 'ladder', 'shaft': 'L'}])]
        shaft = validate_shafts(decks)['shafts']['L']
        self.assertEqual(shaft['kind'], 'ladder')
        self.assertEqual(shaft['stops'][0], {
            'shaft': 'L', 'deck': 'a', 'level': 1, 'icon': 'ladder top', 'kind': 'ladder', 'x': 2, 'y': 2, 'room': 'a_r',
        })

    def test_a_top_level_stop_without_a_room_has_room_none(self):
        decks = [
            {'id': 'a', 'level': 1, 'rooms': [], 'poi': [_ladder()]},
            {'id': 'b', 'level': 2, 'rooms': [], 'poi': [_ladder()]},
        ]
        stops = validate_shafts(decks)['shafts']['L']['stops']
        self.assertEqual([s['room'] for s in stops], [None, None])

    def test_a_shaft_with_a_non_string_icon_never_raises(self):
        decks = [_deck('a', 1, [{'icon': ['x'], 'shaft': 'L', 'position': {'x': 1, 'y': 1}}]),
                 _deck('b', 2, [_ladder()])]
        report = validate_shafts(decks)
        self.assertEqual(report['issues'][0]['code'], 'icon-not-ladder-or-elevator')
        self.assertEqual(report['issues'][0]['icon'], '')

    def test_input_is_never_mutated(self):
        decks = [
            _deck('a', 1, [{'icon': 'ladder', 'shaft': 'L'}, _ladder(shaft=5), _ladder(x=9, y=9)]),
            _deck('b', 2, [{'icon': 'ladder', 'shaft': 'L', 'position': {}}]),
        ]
        snapshot = copy.deepcopy(decks)
        validate_shafts(decks)
        self.assertEqual(decks, snapshot)

    def test_a_far_stop_among_many_is_enough_to_flag_every_deck_of_the_shaft(self):
        decks = [_deck('a', 1, [_ladder()]), _deck('b', 2, [_ladder(2.5, 2)]), _deck('c', 3, [_ladder(4, 2)])]
        report = validate_shafts(decks)
        self.assertEqual(_codes(report), [('misaligned', 'L', ['a', 'b', 'c'])])

    def test_huge_finite_int_coordinates_never_raise(self):
        """T-36-10: finite ints whose difference overflows a float are misaligned, never an OverflowError."""
        decks = [_deck('a', 1, [_ladder(x=10 ** 308)]), _deck('b', 2, [_ladder(x=-10 ** 308)])]
        report = validate_shafts(decks)
        self.assertEqual(_codes(report), [('misaligned', 'L', ['a', 'b'])])
        self.assertEqual(report['shafts'], {})
        ghosts = [{'id': 'b', 'level': 2}]
        self.assertEqual(attach_ghost_shaft_pois(ghosts, decks, {}, 'a'), ghosts)
        self.assertEqual(shaft_continuations(decks, 'a', {}), [])
        self.assertEqual(all_deck_shaft_pois(decks), {'a': [], 'b': []})


def _pair(*extra_poi_decks):
    """Two aligned decks that hold ladder `L`; extra decks follow."""
    return [_deck('a', 1, [_ladder()]), _deck('b', 2, [_ladder()]), *extra_poi_decks]


def _size_issue(shaft='L'):
    return {'code': 'invalid-shaft-size', 'shaft': shaft, 'decks': []}


def _no_stops_issue(shaft):
    return {'code': 'shaft-entry-without-stops', 'shaft': shaft, 'decks': []}


class ShaftSizeReportTests(SimpleTestCase):
    """Test Y7 (D-23, D-15): the `size` of every drawable shaft and the two new warnings."""

    def test_a_usable_entry_gives_its_size_and_no_issue(self):
        report = validate_shafts(_pair(), {'L': {'size': {'w': 3, 'h': 2}}})
        self.assertEqual(report['issues'], [])
        self.assertEqual(report['shafts']['L']['size'], {'w': 3, 'h': 2})

    def test_an_unusable_size_is_reported_and_the_shaft_is_still_drawn_one_by_one(self):
        report = validate_shafts(_pair(), {'L': {'size': {'w': 0, 'h': 2}}})
        self.assertEqual(report['issues'], [_size_issue('L')])
        self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})
        self.assertEqual(sorted(report['shafts']), ['L'])

    def test_an_entry_for_an_id_with_no_stops_is_reported_with_no_decks(self):
        report = validate_shafts(_pair(), {'Z': {'size': {'w': 2, 'h': 2}}})
        self.assertEqual(report['issues'], [_no_stops_issue('Z')])
        self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})
        self.assertNotIn('Z', report['shafts'])

    def test_one_id_can_get_both_codes_in_canonical_order(self):
        report = validate_shafts(_pair(), {'Z': {'size': {'w': 0, 'h': 2}}})
        self.assertEqual(report['issues'], [_size_issue('Z'), _no_stops_issue('Z')])

    def test_a_block_that_is_not_a_mapping_is_one_issue_with_no_shaft(self):
        for label, block in (('list', [{'L': 1}]), ('empty list', []), ('number', 4), ('zero', 0),
                             ('string', 'L'), ('empty string', ''), ('true', True), ('false', False)):
            with self.subTest(label):
                report = validate_shafts(_pair(), block)
                self.assertEqual(report['issues'], [_size_issue(None)])
                self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})

    def test_no_block_and_an_empty_mapping_add_no_issue(self):
        for label, block in (('none', None), ('empty mapping', {})):
            with self.subTest(label):
                report = validate_shafts(_pair(), block)
                self.assertEqual(report['issues'], [])
                self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})

    def test_entry_and_size_shapes_that_are_not_mappings_are_unusable(self):
        for label, entry in (('entry list', [1]), ('entry null', None), ('entry number', 3), ('size missing', {}),
                             ('size null', {'size': None}), ('size list', {'size': [3, 2]}),
                             ('size string', {'size': '3x2'}), ('missing h', {'size': {'w': 3}})):
            with self.subTest(label):
                report = validate_shafts(_pair(), {'L': entry})
                self.assertEqual(report['issues'], [_size_issue('L')])
                self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})

    def test_issues_sort_by_shaft_id_with_none_first_then_code_order(self):
        decks = _pair(_deck('c', 3, [_ladder(shaft='M', x=9, y=9)]), _deck('d', 4, [_ladder(shaft='M', x=9, y=9)]))
        block = {'Z': {}, 'M': {'size': {'w': -1, 'h': 1}}, 'A': {'size': {'w': 1, 'h': 1}}, '': {}, 7: {}}
        report = validate_shafts(decks, block)
        self.assertEqual(report['issues'], [
            _size_issue(None), _no_stops_issue('A'), _size_issue('M'), _size_issue('Z'), _no_stops_issue('Z'),
        ])

    def test_identical_issues_are_listed_once(self):
        report = validate_shafts(_pair(), {None: {}, 5: {}, (1, 2): {}, '': {}})
        self.assertEqual(report['issues'], [_size_issue(None)])

    def test_the_input_and_the_block_are_never_mutated_and_sizes_are_new_dicts(self):
        decks, block = _pair(), {'L': {'size': {'w': 3, 'h': 2}}, 'Z': {'size': {'w': 0, 'h': 0}}}
        decks_before, block_before = copy.deepcopy(decks), copy.deepcopy(block)
        report = validate_shafts(decks, block)
        self.assertEqual((decks, block), (decks_before, block_before))
        report['shafts']['L']['size']['w'] = 99
        self.assertEqual(block, block_before)
        default = validate_shafts(_pair())['shafts']['L']['size']
        default['w'] = 99
        self.assertEqual(validate_shafts(_pair())['shafts']['L']['size'], {'w': 1, 'h': 1})

    def test_the_report_size_and_the_gm_listing_read_one_rule(self):
        decks = _pair(_deck('c', 3, [_ladder(shaft='M')]), _deck('d', 4, [_ladder(shaft='M')]))
        block = {'L': {'size': {'w': 3, 'h': 2}}, 'M': {'size': {'w': 1, 'h': 1}}}
        report = validate_shafts(decks, block)
        listed = all_deck_shaft_sizes(decks, block)
        non_default = {sid: s['size'] for sid, s in report['shafts'].items() if s['size'] != {'w': 1, 'h': 1}}
        self.assertEqual(non_default, listed)
        self.assertEqual(listed, {'L': {'w': 3, 'h': 2}})


class ShaftSizeVectorTests(SimpleTestCase):
    """Test Y1 (D-23, D-15): the golden size vectors, shared with the TypeScript mirror (36-17)."""

    @staticmethod
    def _load():
        with open(SIZE_VECTOR_FILE, encoding='utf-8') as fh:
            return json.load(fh)

    def test_vectors(self):
        # Test Y1
        for case in self._load()['cases']:
            with self.subTest(case['name']):
                decks, shafts = copy.deepcopy(case['decks']), copy.deepcopy(case.get('shafts'))
                report = validate_shafts(decks, shafts)
                self.assertEqual(report['issues'], case['expect']['issues'])
                self.assertEqual({sid: s['size'] for sid, s in report['shafts'].items()}, case['expect']['sizes'])
                self.assertEqual(decks, case['decks'], 'validate_shafts mutated the decks')
                if 'shafts' in case:
                    self.assertEqual(repr(shafts), repr(case['shafts']), 'validate_shafts mutated the block')

    def test_vector_file_is_complete(self):
        # Test Y1
        data = self._load()
        names = [c['name'] for c in data['cases']]
        self.assertGreaterEqual(len(names), 28)
        self.assertEqual(len(names), len(set(names)), 'duplicate case names')
        self.assertEqual(sorted(set(REQUIRED_SIZE_CASES) - set(names)), [])
        self.assertEqual(data['max_cells'], SHAFT_SIZE_MAX_CELLS)
        for case in data['cases']:
            self.assertEqual(sorted(case['expect']), ['issues', 'sizes'], case['name'])

    def test_every_drawable_shaft_of_every_case_is_listed_in_sizes(self):
        # Test Y1: `sizes` lists every drawable shaft, the 1 by 1 default included, with or without a block.
        for case in self._load()['cases']:
            with self.subTest(case['name']):
                drawable = set(validate_shafts(copy.deepcopy(case['decks']))['shafts'])
                self.assertEqual(set(case['expect']['sizes']), drawable)

    def test_the_block_less_report_matches_the_block_report_apart_from_the_block_issues(self):
        # Test Y1: the block never changes which shafts are drawable.
        for case in self._load()['cases']:
            with self.subTest(case['name']):
                plain = validate_shafts(copy.deepcopy(case['decks']))
                with_block = validate_shafts(copy.deepcopy(case['decks']), copy.deepcopy(case.get('shafts')))
                self.assertEqual(sorted(plain['shafts']), sorted(with_block['shafts']))
                block_codes = {'invalid-shaft-size', 'shaft-entry-without-stops'}
                self.assertEqual(
                    [i for i in with_block['issues'] if i['code'] not in block_codes], plain['issues'])


class ShaftSizePythonEdgeTests(SimpleTestCase):
    """Test Y3 (T-36-42): Python-only edges JSON cannot say; a hostile block never raises or changes drawability."""

    def _report(self, block):
        return validate_shafts(_pair(), block)

    def test_non_finite_huge_and_boolean_sizes_are_unusable_and_the_shaft_is_still_drawn(self):
        # Test Y3
        for label, size in (
            ('nan w', {'w': math.nan, 'h': 2}), ('inf h', {'w': 2, 'h': math.inf}),
            ('minus inf w', {'w': -math.inf, 'h': 2}), ('huge int', {'w': 10 ** 400, 'h': 2}),
            ('negative huge int', {'w': 2, 'h': -10 ** 400}), ('true', {'w': True, 'h': 2}),
            ('false h', {'w': 2, 'h': False}),
        ):
            with self.subTest(label):
                report = self._report({'L': {'size': size}})
                self.assertEqual(report['issues'], [_size_issue('L')])
                self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})

    def test_unusable_keys_are_reported_with_no_shaft(self):
        # Test Y3
        for label, key in (('int', 7), ('none', None), ('tuple', (1, 2)), ('bool', True), ('float', 1.5), ('empty', '')):
            with self.subTest(label):
                report = self._report({key: {'size': {'w': 2, 'h': 2}}})
                self.assertEqual(report['issues'], [_size_issue(None)])
                self.assertEqual(sorted(report['shafts']), ['L'])

    def test_a_usable_float_stays_a_float_and_an_int_stays_an_int(self):
        # Test Y3
        report = self._report({'L': {'size': {'w': 1.5, 'h': 2}}})
        size = report['shafts']['L']['size']
        self.assertEqual(size, {'w': 1.5, 'h': 2})
        self.assertIs(type(size['w']), float)
        self.assertIs(type(size['h']), int)

    def test_a_hostile_block_never_raises_and_never_changes_which_shafts_are_drawable(self):
        # Test Y3
        deep = []
        for _ in range(2000):
            deep = [deep]
        hostile = {
            'L': {'size': {'w': deep, 'h': {'w': deep}}}, 'M': deep, 7: deep, None: 1,
            'N': {'size': {'w': math.nan, 'h': math.inf}}, '': {'size': deep}, (1,): [deep],
        }
        plain = validate_shafts(_pair())
        report = self._report(hostile)
        self.assertEqual(sorted(report['shafts']), sorted(plain['shafts']))
        self.assertEqual(report['shafts']['L']['stops'], plain['shafts']['L']['stops'])
        self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})
        self.assertEqual({(i['code'], i['shaft']) for i in report['issues']}, {
            ('invalid-shaft-size', None), ('invalid-shaft-size', 'L'), ('invalid-shaft-size', 'M'),
            ('invalid-shaft-size', 'N'), ('shaft-entry-without-stops', 'M'), ('shaft-entry-without-stops', 'N'),
        })


class ShaftSizeUnitTests(SimpleTestCase):
    """Test Y6 (D-23, T-36-32): normalize_shaft_size and normalize_shaft_sizes follow the one validity rule."""

    def test_usable_sizes_are_kept_as_given_in_a_new_dict(self):
        # Test Y6
        for label, raw in (
            ('integers', {'w': 3, 'h': 2}), ('fractions', {'w': 1.5, 'h': 0.5}),
            ('the inclusive bound', {'w': SHAFT_SIZE_MAX_CELLS, 'h': SHAFT_SIZE_MAX_CELLS}),
            ('a tiny positive', {'w': 0.0001, 'h': 20.0}),
        ):
            with self.subTest(label):
                result = normalize_shaft_size(raw)
                self.assertEqual(result, raw)
                self.assertIsNot(result, raw)

    def test_extra_keys_are_ignored_and_dropped(self):
        # Test Y6
        self.assertEqual(normalize_shaft_size({'w': 3, 'h': 2, 'd': 9}), {'w': 3, 'h': 2})

    def test_every_unusable_size_gives_none_and_never_raises(self):
        # Test Y6
        for label, raw in (
            ('zero w', {'w': 0, 'h': 2}), ('zero h', {'w': 2, 'h': 0.0}), ('negative', {'w': -1, 'h': 2}),
            ('nan', {'w': math.nan, 'h': 2}), ('inf', {'w': 2, 'h': math.inf}), ('minus inf', {'w': -math.inf, 'h': 2}),
            ('huge int', {'w': 10 ** 400, 'h': 2}), ('true', {'w': True, 'h': 2}), ('false', {'w': 2, 'h': False}),
            ('string', {'w': '3', 'h': 2}), ('none', {'w': None, 'h': 2}), ('just over', {'w': 20.0001, 'h': 2}),
            ('over', {'w': 2, 'h': 21}), ('missing w', {'h': 2}), ('missing h', {'w': 2}), ('empty', {}),
            ('list', [3, 2]), ('string raw', '3x2'), ('number raw', 3), ('none raw', None), ('bool raw', True),
            ('nested', {'w': [[1]], 'h': {'x': 1}}),
        ):
            with self.subTest(label):
                self.assertIsNone(normalize_shaft_size(raw))

    def test_the_result_does_not_alias_the_input(self):
        # Test Y6
        raw = {'w': 3, 'h': 2}
        result = normalize_shaft_size(raw)
        result['w'] = 99
        self.assertEqual(raw, {'w': 3, 'h': 2})

    def test_normalize_shaft_sizes_keeps_only_usable_entries_of_a_mapping_block(self):
        # Test Y6
        block = {
            'A': {'size': {'w': 3, 'h': 2}}, 'B': {'size': {'w': 0, 'h': 2}}, 'C': {}, 'D': [3, 2], 'E': None,
            '': {'size': {'w': 2, 'h': 2}}, 7: {'size': {'w': 2, 'h': 2}}, None: {'size': {'w': 2, 'h': 2}},
            'F': {'size': {'w': 1, 'h': 1}, 'note': 'x'},
        }
        snapshot = copy.deepcopy(block)
        sizes = normalize_shaft_sizes(block)
        self.assertEqual(sizes, {'A': {'w': 3, 'h': 2}, 'F': {'w': 1, 'h': 1}})
        sizes['A']['w'] = 99
        self.assertEqual(block, snapshot)

    def test_a_block_that_is_not_a_mapping_gives_no_sizes(self):
        # Test Y6
        for block in (None, [], [{'A': {'size': {'w': 3, 'h': 2}}}], 4, 'A', True, ''):
            with self.subTest(repr(block)):
                self.assertEqual(normalize_shaft_sizes(block), {})


LOGGER = 'core.encounter_shafts'


def _issue(code='misaligned', shaft='L', decks=('a', 'b'), **extra):
    issue = {'code': code, 'shaft': shaft, 'decks': list(decks)}
    issue.update(extra)
    return issue


class LogShaftIssuesTests(SimpleTestCase):
    """log_shaft_issues: one warning per issue per file version, injection-safe and bounded (T-36-03, T-36-04)."""

    def setUp(self):
        reset_shaft_warnings()
        self.addCleanup(reset_shaft_warnings)

    def test_one_warning_names_the_source_shaft_and_decks_and_says_not_drawn(self):
        # Test L1
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            log_shaft_issues('deckplan.yaml', 1, [_issue()])
        self.assertEqual(len(logs.records), 1)
        message = logs.records[0].getMessage()
        self.assertEqual(logs.records[0].levelname, 'WARNING')
        for needle in ('deckplan.yaml', "'L'", "'a'", "'b'", 'not drawn'):
            self.assertIn(needle, message)

    def test_the_same_source_version_and_issue_is_logged_once(self):
        # Test L2
        with self.assertLogs(LOGGER, level='WARNING'):
            log_shaft_issues('deckplan.yaml', 1, [_issue()])
        with self.assertNoLogs(LOGGER, level='WARNING'):
            log_shaft_issues('deckplan.yaml', 1, [_issue()])
        with self.assertLogs(LOGGER, level='WARNING') as new_version:
            log_shaft_issues('deckplan.yaml', 2, [_issue()])
        self.assertEqual(len(new_version.records), 1)
        with self.assertLogs(LOGGER, level='WARNING') as other_source:
            log_shaft_issues('other/deckplan.yaml', 1, [_issue()])
        self.assertEqual(len(other_source.records), 1)

    def test_distinct_issues_of_one_file_version_each_log_once(self):
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            log_shaft_issues('deckplan.yaml', 1, [_issue(), _issue(shaft='M'), _issue(decks=('a', 'c'))])
            log_shaft_issues('deckplan.yaml', 1, [_issue(), _issue(shaft='M'), _issue(decks=('a', 'c'))])
        self.assertEqual(len(logs.records), 3)

    def test_an_authored_id_cannot_inject_a_log_line(self):
        # Test L3 (T-36-03): ids and icons are formatted with percent-r.
        evil = 'x\nCRITICAL forged line'
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            log_shaft_issues('deckplan.yaml', 1, [
                _issue(shaft=evil, decks=(evil,)),
                _issue('icon-not-ladder-or-elevator', shaft=evil, decks=(evil,), icon=evil),
                _issue('invalid-shaft-id', shaft=None, decks=(evil,)),
            ])
        self.assertEqual(len(logs.records), 3)
        for record in logs.records:
            self.assertNotIn('\n', record.getMessage())
            self.assertNotIn('\r', record.getMessage())

    def test_every_issue_code_has_a_template_and_logs_without_raising(self):
        # Test L4
        self.assertEqual(set(ISSUE_LOG_MESSAGES), set(ISSUE_ORDER))
        for code in ISSUE_ORDER:
            with self.subTest(code):
                shaft = None if code == 'invalid-shaft-id' else 'L'
                extra = {'icon': 'airlock'} if code == 'icon-not-ladder-or-elevator' else {}
                with self.assertLogs(LOGGER, level='WARNING') as logs:
                    log_shaft_issues('deckplan.yaml', 1, [_issue(code, shaft=shaft, decks=('a',), **extra)])
                self.assertEqual(len(logs.records), 1)
                self.assertIn('deckplan.yaml', logs.records[0].getMessage())
                if extra:
                    self.assertIn("'airlock'", logs.records[0].getMessage())

    def test_the_dedupe_set_is_bounded_and_resettable(self):
        # Test L5 (T-36-04)
        with self.assertLogs(LOGGER, level='WARNING'):
            for version in range(encounter_shafts._WARNED_MAX + 5):
                log_shaft_issues('deckplan.yaml', version, [_issue()])
        self.assertGreater(len(encounter_shafts._WARNED), 0)
        self.assertLessEqual(len(encounter_shafts._WARNED), encounter_shafts._WARNED_MAX)
        reset_shaft_warnings()
        self.assertEqual(len(encounter_shafts._WARNED), 0)

    def test_malformed_issues_never_raise(self):
        junk = [None, 5, 'x', {}, {'code': 'misaligned'}, {'code': 'nope', 'shaft': ['L'], 'decks': 7},
                {'code': 'misaligned', 'shaft': {'a': 1}, 'decks': [['a']]}]
        with self.assertLogs(LOGGER, level='WARNING'):
            log_shaft_issues('deckplan.yaml', 1, junk)
        log_shaft_issues('deckplan.yaml', 1, None)
        log_shaft_issues(None, None, 'not a list')


class GhostStopHardeningTests(SimpleTestCase):
    """ghost_shaft_pois and attach_ghost_shaft_pois pins (D-13, D-22)."""

    def _stops(self, *pois):
        return ghost_shaft_pois(_deck('a', 1, list(pois)), {}, set())

    def test_a_ghost_position_is_rebuilt_from_x_and_y_only(self):
        # Test L6 (T-36-05)
        stops = self._stops({'icon': 'ladder', 'shaft': 'L', 'position': {'x': 2, 'y': 2, 'secret': 'k'}})
        self.assertEqual(stops, [{'shaft': 'L', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}])

    def test_a_ghost_stop_with_an_unusable_coordinate_is_dropped(self):
        for label, position in (('nan', {'x': math.nan, 'y': 2}), ('inf', {'x': 2, 'y': math.inf}),
                                ('bool', {'x': True, 'y': 2}), ('string', {'x': '2', 'y': 2}),
                                ('missing', {'x': 2})):
            with self.subTest(label):
                self.assertEqual(self._stops({'icon': 'ladder', 'shaft': 'L', 'position': position}), [])

    def test_a_stop_in_a_colliding_room_id_is_never_sent(self):
        # Test L7 (D-22). Each stop has an aligned revealed partner on the other deck (a unique room).
        active = {'id': 'a', 'level': 1, 'rooms': [
            {'id': 'a_l', 'rects': RECT, 'poi': [_ladder(shaft='L')]},
            {'id': 'a_m', 'rects': RECT, 'poi': [_ladder(shaft='M')]},
            {'id': 'shared', 'rects': RECT},
        ]}
        neighbour = {'id': 'b', 'level': 2, 'rooms': [
            {'id': 'shared', 'rects': RECT, 'poi': [_ladder(shaft='L')]},
            {'id': 'b_m', 'rects': RECT, 'poi': [_ladder(shaft='M')]},
        ]}
        ghosts = attach_ghost_shaft_pois([{'id': 'b'}], [active, neighbour], {})
        self.assertEqual(ghosts[0]['poi'], [{'shaft': 'M', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}])

    def test_only_ladder_and_elevator_icons_with_string_ids_and_positions_make_a_ghost_stop(self):
        # Test L8
        for label, poi in (
            ('airlock icon', {'icon': 'airlock', 'shaft': 'L', 'position': {'x': 2, 'y': 2}}),
            ('near-miss icon', {'icon': 'ladder rung', 'shaft': 'L', 'position': {'x': 2, 'y': 2}}),
            ('empty shaft', {'icon': 'ladder', 'shaft': '', 'position': {'x': 2, 'y': 2}}),
            ('numeric shaft', {'icon': 'ladder', 'shaft': 5, 'position': {'x': 2, 'y': 2}}),
        ):
            with self.subTest(label):
                self.assertEqual(self._stops(poi), [])
        positionless = {'id': 'a', 'level': 1, 'rooms': [], 'poi': [{'icon': 'ladder', 'shaft': 'L', 'room': 'r'}]}
        self.assertEqual(ghost_shaft_pois(positionless, {}, set()), [])

    def test_a_neighbour_without_a_qualifying_stop_has_no_poi_key(self):
        # Test L9
        active = _deck('a', 1, [_ladder()])
        bare = _deck('b', 2, [{'icon': 'terminal'}])
        withstop = _deck('c', 3, [_ladder()])
        ghosts = attach_ghost_shaft_pois([{'id': 'b'}, {'id': 'c'}], [active, bare, withstop], {})
        self.assertNotIn('poi', ghosts[0])
        self.assertEqual(len(ghosts[1]['poi']), 1)


# --- Phase 36 plan 03 (D-07, D-13): the revealed view and the continuation rule ---------------------------

def _stack(stops_by_deck, n=6):
    """Decks d1..dN (levels 1..N), deck dI holding room rI with the ladder stops listed for I."""
    return [
        {'id': f'd{i}', 'level': i, 'rooms': [
            {'id': f'r{i}', 'rects': copy.deepcopy(RECT), 'poi': copy.deepcopy(stops_by_deck.get(i, []))}]}
        for i in range(1, n + 1)
    ]


class RevealedDecksTests(SimpleTestCase):
    """revealed_decks: the player-visible view, copy-on-write (D-13, T-36-19)."""

    def _decks(self):
        return [
            {'id': 'a', 'level': 1, 'rooms': [
                {'id': 'a_open', 'rects': RECT, 'poi': [_ladder(shaft='L'), {'icon': 'terminal'}]},
                {'id': 'a_hid', 'rects': RECT, 'poi': [_ladder(shaft='L'), {'icon': 'terminal'}]},
            ], 'poi': [{'icon': 'ladder', 'shaft': 'L', 'room': 'a_hid'},
                       {'icon': 'ladder', 'shaft': 'L', 'room': 'a_open', 'position': {'x': 2, 'y': 2}}]},
            {'id': 'b', 'level': 2, 'rooms': [{'id': 'shared', 'rects': RECT, 'poi': [_ladder(shaft='L')]}]},
            {'id': 'c', 'level': 3, 'rooms': [{'id': 'shared', 'rects': RECT, 'poi': [_ladder(shaft='L')]}]},
        ]

    def test_hidden_and_colliding_shaft_stops_are_removed_and_nothing_else(self):
        decks = self._decks()
        before = copy.deepcopy(decks)
        result = revealed_decks(decks, 'b', {'a_hid': False})
        self.assertEqual(decks, before)  # the input is never mutated
        self.assertEqual(result[0]['rooms'][1]['poi'], [{'icon': 'terminal'}])
        self.assertEqual(result[0]['poi'], [decks[0]['poi'][1]])
        self.assertEqual(result[0]['rooms'][0], decks[0]['rooms'][0])
        self.assertEqual(result[1]['rooms'][0]['poi'], decks[1]['rooms'][0]['poi'])  # active deck keeps its colliding room
        self.assertEqual(result[2]['rooms'][0]['poi'], [])  # a ghost deck loses its colliding stop

    def test_untouched_decks_rooms_and_entries_are_the_same_objects(self):
        decks = self._decks()
        result = revealed_decks(decks, 'b', {})
        self.assertIsNot(result, decks)
        self.assertIs(result[0], decks[0])
        self.assertIs(result[1], decks[1])
        self.assertIsNot(result[2], decks[2])
        self.assertIs(result[2]['rooms'][0]['rects'], decks[2]['rooms'][0]['rects'])

    def test_malformed_input_never_raises(self):
        junk = [None, 3, {'id': 5, 'rooms': []}, {'id': 'x'}, {'id': 'y', 'rooms': [None, {'id': ['h'], 'poi': 'no'}]}]
        self.assertEqual(revealed_decks(junk, 'x', {'h': False}), junk)
        for bad in (None, 'decks', {}, 7):
            self.assertEqual(revealed_decks(bad, 'a', {}), [])

    def test_a_non_string_or_unhashable_room_is_never_treated_as_hidden(self):
        deck = {'id': 'a', 'level': 1, 'rooms': [{'id': 'r', 'rects': RECT, 'poi': [
            {'icon': 'ladder', 'shaft': 'L', 'room': ['r'], 'position': {'x': 2, 'y': 2}}]}],
            'poi': [{'icon': 'ladder', 'shaft': 'L', 'room': ['r']}]}
        result = revealed_decks([deck], 'a', {'r': False})
        self.assertEqual(result[0]['poi'], deck['poi'])


class ShaftViewTests(SimpleTestCase):
    """revealed_shaft_ids and shaft_view: the player view of a location (D-13 amendment 2026-11-24)."""

    def _decks(self):
        # Active deck `a`. S is revealed on a and b; H has only hidden stops; C only a ghost-deck colliding
        # stop; D a visible colliding stop on the active deck; N a deck-level stop with no room; M a stop
        # whose room is not a string.
        return [
            {'id': 'a', 'level': 1, 'rooms': [
                {'id': 'a_open', 'rects': RECT, 'poi': [_ladder(shaft='S')]},
                {'id': 'a_hid', 'rects': RECT, 'poi': [_ladder(shaft='H')]},
                {'id': 'dup', 'rects': RECT, 'poi': [_ladder(shaft='D')]},
            ], 'poi': [{'icon': 'ladder', 'shaft': 'N', 'position': {'x': 2, 'y': 2}},
                       {'icon': 'ladder', 'shaft': 'M', 'room': ['r'], 'position': {'x': 2, 'y': 2}}]},
            {'id': 'b', 'level': 2, 'rooms': [
                {'id': 'b_open', 'rects': RECT, 'poi': [_ladder(shaft='S')]},
                {'id': 'b_hid', 'rects': RECT, 'poi': [_ladder(shaft='H')]},
                {'id': 'shared', 'rects': RECT, 'poi': [_ladder(shaft='C')]},
                {'id': 'dup', 'rects': RECT, 'poi': [_ladder(shaft='D')]},
            ]},
            {'id': 'c', 'level': 3, 'rooms': [{'id': 'shared', 'rects': RECT}]},
        ]

    HIDDEN = {'a_hid': False, 'b_hid': False}

    def test_revealed_shaft_ids_counts_only_revealed_stops(self):
        # Test V1
        self.assertEqual(revealed_shaft_ids(self._decks(), 'a', self.HIDDEN), {'S', 'N', 'M', 'D'})
        self.assertEqual(revealed_shaft_ids(self._decks(), 'a', {}), {'S', 'N', 'M', 'D', 'H'})

    def test_a_revealed_shaft_keeps_its_hidden_stops_and_an_unrevealed_one_loses_them(self):
        # Test V2
        decks = self._decks()
        decks[0]['rooms'][1]['poi'].append({'icon': 'ladder', 'shaft': 7, 'position': {'x': 2, 'y': 2}})
        decks[1]['rooms'][1]['poi'].append(_ladder(shaft='S'))
        view = shaft_view(decks, 'a', self.HIDDEN)
        self.assertEqual(view[0]['rooms'][1]['poi'], [])  # H (unrevealed) and the numeric shaft are gone
        self.assertEqual([p['shaft'] for p in view[1]['rooms'][1]['poi']], ['S'])  # hidden stop of revealed S stays
        top = copy.deepcopy(decks)
        top[1]['poi'] = [{'icon': 'ladder', 'shaft': 'S', 'room': 'b_hid', 'position': {'x': 2, 'y': 2}},
                         {'icon': 'ladder', 'shaft': 'H', 'room': 'b_hid', 'position': {'x': 2, 'y': 2}}]
        self.assertEqual([p['shaft'] for p in shaft_view(top, 'a', self.HIDDEN)[1]['poi']], ['S'])

    def test_a_colliding_ghost_stop_and_a_hidden_colliding_active_stop_are_dropped(self):
        # Test V3 (D-22)
        decks = self._decks()
        view = shaft_view(decks, 'a', self.HIDDEN)
        shared = next(r for r in view[1]['rooms'] if r['id'] == 'shared')
        self.assertEqual(shared['poi'], [])  # ghost deck, colliding id
        dup_active = next(r for r in view[0]['rooms'] if r['id'] == 'dup')
        self.assertEqual([p['shaft'] for p in dup_active['poi']], ['D'])  # visible, active deck: kept
        hidden_dup = shaft_view(decks, 'a', {'dup': False})
        dup_active = next(r for r in hidden_dup[0]['rooms'] if r['id'] == 'dup')
        self.assertEqual(dup_active['poi'], [])  # hidden and colliding on the active deck: dropped even for revealed D
        dup_ghost = next(r for r in hidden_dup[1]['rooms'] if r['id'] == 'dup')
        self.assertEqual(dup_ghost['poi'], [])

    def test_the_view_never_mutates_its_input_and_shares_untouched_objects(self):
        # Test V4
        decks = self._decks()
        before = copy.deepcopy(decks)
        view = shaft_view(decks, 'a', self.HIDDEN)
        self.assertEqual(decks, before)
        self.assertIsNot(view, decks)
        self.assertIs(view[2], decks[2])
        self.assertIs(view[0]['rooms'][0], decks[0]['rooms'][0])
        self.assertIsNot(view[0]['rooms'][1], decks[0]['rooms'][1])
        self.assertIs(view[1]['rooms'][0], decks[1]['rooms'][0])
        self.assertIsNot(view[1]['rooms'][1], decks[1]['rooms'][1])  # b_hid held the unrevealed H
        self.assertIs(view[1]['rooms'][1]['rects'], decks[1]['rooms'][1]['rects'])

    def test_malformed_input_never_raises(self):
        # Test V5
        junk = [None, 3, {'id': 5, 'rooms': []}, {'id': 'x'}, {'id': 'y', 'rooms': [None, {'id': ['h'], 'poi': 'no'}]},
                {'id': 'z', 'rooms': 'nope', 'poi': 5}]
        self.assertEqual(shaft_view(junk, 'x', {'h': False}), junk)
        for bad in (None, 'decks', {}, 7):
            self.assertEqual(shaft_view(bad, 'a', {}), [])
            self.assertEqual(revealed_shaft_ids(bad, 'a', {}), set())
        for bad_visibility in (None, 'x', [1]):
            self.assertEqual(shaft_view(self._decks(), 'a', bad_visibility)[0]['id'], 'a')
        self.assertEqual(revealed_shaft_ids(junk, 'x', {'h': False}), set())

    def test_sent_stops_are_rebuilt_key_by_key_from_the_allowlist_constant(self):
        # Test V6 (T-36-24, review IN-02): the constant is the contract the wire is tested against.
        self.assertEqual(GHOST_POI_KEYS, ('shaft', 'icon', 'position'))
        noisy = _ladder(shaft='L', room='r', label='Secret', name='N', description='D', status='s', id='i', type='t')
        noisy['position'] = {'x': 2, 'y': 2, 'z': 9}
        active = {'id': 'a', 'level': 1, 'rooms': [{'id': 'a_r', 'rects': RECT, 'poi': [_ladder(shaft='L')]}]}
        neighbour = {'id': 'b', 'level': 2, 'rooms': [{'id': 'b_r', 'rects': RECT, 'poi': [noisy]}]}
        far = {'id': 'c', 'level': 3, 'rooms': [
            {'id': 'c_hid', 'rects': RECT, 'poi': [_ladder(shaft='L', label='Hidden label')]}]}
        decks, visibility = [active, neighbour, far], {'c_hid': False}
        hidden_stops = ghost_shaft_pois(far, visibility, set(), hidden_kept={'L'})
        stops = ghost_shaft_pois(neighbour, visibility, set()) + hidden_stops
        self.assertEqual(len(stops), 2)
        for stop in stops:
            self.assertEqual(set(stop), set(GHOST_POI_KEYS))
            self.assertEqual(set(stop['position']), {'x', 'y'})
        self.assertEqual(ghost_shaft_pois(far, visibility, set()), [])  # no hidden_kept: a hidden stop is not sent
        sent = [g.get('poi') for g in attach_ghost_shaft_pois([{'id': 'b'}, {'id': 'c'}], decks, visibility, 'a')]
        self.assertEqual([len(p) for p in sent], [1, 1])
        for stop in sent[0] + sent[1]:
            self.assertEqual(set(stop), set(GHOST_POI_KEYS))
        for secret in ('Secret', 'Hidden label', 'c_hid', 'b_r'):
            self.assertNotIn(secret, json.dumps(sent))
        bad = copy.deepcopy(decks)
        bad[1]['rooms'][0]['poi'][0]['position'] = {'x': math.nan, 'y': 2}
        self.assertIsNone(attach_ghost_shaft_pois([{'id': 'b'}], bad, visibility, 'a')[0].get('poi'))  # the NaN stop leaves L unresolved

    def test_a_hidden_ghost_stop_is_sent_only_for_a_revealed_shaft(self):
        # Test V7 (T-36-25)
        decks = self._decks()
        ghosts = attach_ghost_shaft_pois([{'id': 'b'}], decks, self.HIDDEN, 'a')
        self.assertEqual([s['shaft'] for s in ghosts[0]['poi']], ['S'])  # S revealed: hidden b stop of H is not sent
        collisions = {'shared', 'dup'}
        self.assertEqual(ghost_shaft_pois(decks[1], self.HIDDEN, collisions), [
            {'shaft': 'S', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}])
        self.assertEqual(len(ghost_shaft_pois(decks[1], self.HIDDEN, collisions, hidden_kept={'S', 'H'})), 2)


class ShaftContinuationTests(SimpleTestCase):
    """shaft_continuations: the D-07 rule over the revealed view."""

    def _decks(self, shaft_decks, n=6):
        return _stack({d: [_ladder(shaft='S')] for d in shaft_decks}, n)

    def test_an_unknown_active_deck_gives_no_continuation(self):
        # Test W10
        self.assertEqual(shaft_continuations(self._decks([3, 4, 6]), 'nope', {}), [])

    def test_continuation_up_down_and_sorting(self):
        decks = _stack({1: [_ladder(shaft='S')], 4: [_ladder(shaft='S')], 5: [_ladder(shaft='S')],
                        8: [_ladder(shaft='S')]}, n=8)
        self.assertEqual(shaft_continuations(decks, 'd4', {}), [
            {'shaft': 'S', 'direction': 'down'}, {'shaft': 'S', 'direction': 'up'}])

    def test_a_hidden_misaligned_stop_of_a_revealed_shaft_invalidates_it(self):
        # T-36-19 at the function level (D-13 amendment): validity is judged over all stops, as the GM sees it.
        decks = _stack({3: [_ladder(shaft='S')], 4: [_ladder(shaft='S')], 6: [_ladder(9, 9, shaft='S')],
                        8: [_ladder(shaft='S')]}, n=8)
        self.assertEqual(shaft_continuations(decks, 'd3', {'r6': False}), [])
        self.assertEqual(shaft_continuations(decks, 'd3', {}), [])

    def test_a_hidden_stop_of_a_shaft_with_no_revealed_stop_changes_nothing(self):
        # T-36-25: S has only hidden stops (one misaligned); T is revealed. S is invisible, T is unaffected.
        t_stops = {3: [_ladder(shaft='T')], 4: [_ladder(shaft='T')], 6: [_ladder(shaft='T')]}
        with_s = {**t_stops, 3: t_stops[3] + [_ladder(shaft='S')]}
        decks = _stack(with_s, n=8)
        decks[3]['rooms'].append({'id': 'h4', 'rects': copy.deepcopy(RECT), 'poi': [_ladder(shaft='S')]})
        decks[5]['rooms'].append({'id': 'h6', 'rects': copy.deepcopy(RECT), 'poi': [_ladder(9, 9, shaft='S')]})
        decks[7]['rooms'].append({'id': 'h8', 'rects': copy.deepcopy(RECT), 'poi': [_ladder(shaft='S')]})
        decks[2]['rooms'][0]['poi'] = decks[2]['rooms'][0]['poi'][:1]  # S on d3 deleted: no revealed S stop
        visibility = {'h4': False, 'h6': False, 'h8': False}
        deleted = _stack(t_stops, n=8)
        self.assertEqual(shaft_continuations(decks, 'd3', visibility), [{'shaft': 'T', 'direction': 'up'}])
        self.assertEqual(shaft_continuations(decks, 'd3', visibility), shaft_continuations(deleted, 'd3', {}))

    def test_the_window_is_the_same_one_select_adjacent_decks_picks(self):
        # The continuation window must never drift from the ghost window: a third stop beyond it signals,
        # a third stop inside it does not, for every active deck of a nine-deck stack.
        decks = _stack({}, n=9)
        for active in range(1, 10):
            window = {d['id'] for d in select_adjacent_decks(decks, f'd{active}')} | {f'd{active}'}
            partner = active + 1 if active < 9 else 8
            for third in (d for d in range(1, 10) if d not in (active, partner)):
                shafted = self._decks([active, partner, third], n=9)
                inside = f'd{third}' in window
                expected = [] if inside else [{'shaft': 'S', 'direction': 'up' if third > active else 'down'}]
                with self.subTest(active=active, third=third):
                    self.assertEqual(shaft_continuations(shafted, f'd{active}', {}), expected)

    def test_malformed_input_never_raises(self):
        for bad in (None, 'x', [None, {'id': 'a'}], {}):
            self.assertEqual(shaft_continuations(bad, 'a', {}), [])


# --- Phase 36 plan 03, task 2: golden continuation vectors (D-07), shared with the TypeScript GM derivation ---

REQUIRED_CONTINUATION_CASES = (
    'up-one-beyond-top', 'far-stop-inside-window', 'down-one-beyond-bottom', 'no-in-window-stop',
    'one-in-window-stop-only', 'both-directions-sorted', 'two-shafts-sorted-by-id', 'active-at-bottom-edge',
    'active-at-top-edge', 'unknown-active-deck', 'single-deck-location', 'list-order-shuffled',
    'levels-not-consecutive', 'shaft-on-every-deck', 'window-fully-covered', 'pass-through-gap-in-window',
    'hidden-beyond-stop', 'hidden-in-window-stop', 'colliding-beyond-stop', 'misaligned-revealed-beyond-stop',
    'hidden-misaligned-stop-invalidates-revealed-shaft', 'hidden-active-stop',
    'all-stops-hidden-sends-nothing', 'revealed-stop-only-beyond-the-window',
)


def _load_continuation_vectors():
    with open(CONTINUATION_VECTOR_FILE, encoding='utf-8') as fh:
        return json.load(fh)


def _authored_decks(neutral_decks):
    """Authored decks from the neutral golden shape: one 4 by 4 room per room id, one ladder POI per stop."""
    decks = []
    for deck in neutral_decks:
        rooms = [{'id': room_id, 'rects': copy.deepcopy(RECT), 'poi': []} for room_id in deck['rooms']]
        for stop in deck['stops']:
            room = next(r for r in rooms if r['id'] == stop['room'])
            room['poi'].append({
                'icon': 'ladder', 'shaft': stop['shaft'],
                'position': {'x': stop.get('x', 2), 'y': stop.get('y', 2)},
            })
        decks.append({'id': deck['id'], 'level': deck['level'], 'rooms': rooms})
    return decks


class ShaftContinuationVectorTests(SimpleTestCase):
    """The golden file is the single source of expected continuation lists (D-07); 36-09 reads the `both` cases."""

    def test_vectors(self):
        data = _load_continuation_vectors()
        for case in data['cases']:
            with self.subTest(case['name']):
                decks = _authored_decks(case['decks'])
                actual = shaft_continuations(decks, case['active'], case['visibility'], data['radius'])
                self.assertEqual(actual, case['expect'])

    def test_vector_file_is_complete(self):
        data = _load_continuation_vectors()
        names = [case['name'] for case in data['cases']]
        self.assertEqual(len(names), len(set(names)))
        self.assertGreaterEqual(len(names), 26)
        audiences = [case['audience'] for case in data['cases']]
        self.assertGreaterEqual(audiences.count('both'), 14)
        self.assertGreaterEqual(audiences.count('server'), 10)
        self.assertEqual(set(audiences), {'both', 'server'})
        self.assertEqual(data['version'], 1)
        for required in REQUIRED_CONTINUATION_CASES:
            self.assertIn(required, names)
        for case in data['cases']:
            with self.subTest(case['name']):
                expect = case['expect']
                self.assertEqual(expect, sorted(expect, key=lambda e: (e['shaft'], e['direction'])))
                for entry in expect:
                    self.assertEqual(set(entry), {'shaft', 'direction'})
                for deck in case['decks']:
                    for stop in deck['stops']:
                        self.assertIn(stop['room'], deck['rooms'])

    def test_both_cases_use_neutral_visibility(self):
        for case in _load_continuation_vectors()['cases']:
            if case['audience'] == 'both':
                with self.subTest(case['name']):
                    self.assertEqual(case['visibility'], {})


class HiddenActiveShaftStopsTests(SimpleTestCase):
    """hidden_active_shaft_stops: the active deck's hidden ends of drawn shafts, geometry only (D-13, 2026-11-28)."""

    def _decks(self):
        return [
            {'id': 'a', 'level': 1, 'rooms': [
                {'id': 'a_open', 'rects': RECT, 'poi': [_ladder(shaft='S')]},
                {'id': 'hid_z', 'rects': RECT, 'poi': [_ladder(shaft='Z', label='Secret', room='hid_z')]},
                {'id': 'hid_b', 'rects': RECT, 'poi': [_ladder(5, 1, shaft='B')]},
            ]},
            {'id': 'b', 'level': 2, 'rooms': [
                {'id': 'b_open', 'rects': RECT, 'poi': [_ladder(shaft='S'), _ladder(shaft='Z'), _ladder(5, 1, shaft='B')]},
            ]},
        ]

    HIDDEN = {'hid_z': False, 'hid_b': False}

    def test_only_hidden_active_stops_of_drawn_shafts_as_allowlisted_geometry_sorted(self):
        stops = hidden_active_shaft_stops(self._decks(), 'a', self.HIDDEN)
        self.assertEqual(stops, [
            {'shaft': 'B', 'icon': 'ladder', 'position': {'x': 5, 'y': 1}},
            {'shaft': 'Z', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}},
        ])
        for entry in stops:
            self.assertEqual(set(entry), set(GHOST_POI_KEYS))
            self.assertEqual(set(entry['position']), {'x', 'y'})
        self.assertNotIn('Secret', json.dumps(stops))
        self.assertNotIn('hid_', json.dumps(stops))
        self.assertEqual(hidden_active_shaft_stops(self._decks(), 'a', {}), [])  # nothing hidden

    def test_a_stop_of_an_invalid_or_unrevealed_shaft_is_never_returned(self):
        decks = self._decks()
        decks[1]['rooms'][0]['poi'][1] = _ladder(9, 9, shaft='Z')  # Z misaligned: invalid
        self.assertEqual([s['shaft'] for s in hidden_active_shaft_stops(decks, 'a', self.HIDDEN)], ['B'])
        decks = self._decks()
        decks[1]['rooms'].append({'id': 'b_hid', 'rects': RECT, 'poi': [_ladder(shaft='B')]})
        decks[1]['rooms'][0]['poi'] = [_ladder(shaft='S'), _ladder(shaft='Z')]
        decks[1]['rooms'][0]['poi'].append({'icon': 'airlock'})
        visibility = {**self.HIDDEN, 'b_hid': False}
        # B has only hidden stops (a hid_b and b b_hid): no revealed stop, so it never travels.
        self.assertEqual([s['shaft'] for s in hidden_active_shaft_stops(decks, 'a', visibility)], ['Z'])

    def test_a_hidden_stop_on_a_ghost_deck_or_in_a_colliding_room_is_not_an_active_end(self):
        decks = self._decks()
        decks.append({'id': 'c', 'level': 3, 'rooms': [{'id': 'c_hid', 'rects': RECT, 'poi': [_ladder(shaft='S')]}]})
        visibility = {**self.HIDDEN, 'c_hid': False}
        # S has a hidden stop on ghost deck c, but its active stop is revealed: no active end for S.
        self.assertEqual([s['shaft'] for s in hidden_active_shaft_stops(decks, 'a', visibility)], ['B', 'Z'])
        decks[1]['rooms'].append({'id': 'hid_z', 'rects': RECT})  # `hid_z` now collides across decks
        self.assertEqual([s['shaft'] for s in hidden_active_shaft_stops(decks, 'a', visibility)], ['B'])

    def test_malformed_input_never_raises_and_nothing_is_mutated(self):
        for bad in (None, 'x', {}, [None, {'id': 'a'}, {'id': 'a', 'rooms': 'no'}], 7):
            self.assertEqual(hidden_active_shaft_stops(bad, 'a', self.HIDDEN), [])
        decks = self._decks()
        before = copy.deepcopy(decks)
        hidden_active_shaft_stops(decks, 'a', self.HIDDEN)
        self.assertEqual(decks, before)
        self.assertEqual(hidden_active_shaft_stops(decks, 'a', None), [])
        self.assertEqual(hidden_active_shaft_stops(decks, 'nope', self.HIDDEN), [])


# --- Phase 36 plan 03, task 3: the GM feed (D-16) ------------------------------------------------------------

class AllDeckShaftPoisTests(SimpleTestCase):
    """all_deck_shaft_pois: every drawable stop per deck, with its room, fog-free (D-13, D-16, D-22)."""

    def _pair(self, **extra):
        return [
            {'id': 'a', 'level': 1, 'rooms': [{'id': 'a_r', 'rects': RECT, 'poi': [_ladder(shaft='L', **extra)]}]},
            {'id': 'b', 'level': 2, 'rooms': [{'id': 'b_r', 'rects': RECT, 'poi': [_ladder(shaft='L')]}]},
        ]

    def test_each_deck_lists_its_stops_with_the_room(self):
        result = all_deck_shaft_pois(self._pair())
        self.assertEqual(result, {
            'a': [{'shaft': 'L', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}, 'room': 'a_r'}],
            'b': [{'shaft': 'L', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}, 'room': 'b_r'}],
        })

    def test_authored_extras_never_appear(self):
        stop = all_deck_shaft_pois(self._pair(label='Secret', description='Secret', status='x'))['a'][0]
        self.assertEqual(set(stop), {'shaft', 'icon', 'position', 'room'})
        self.assertEqual(set(stop['position']), {'x', 'y'})

    def test_a_deck_without_stops_maps_to_an_empty_list_and_a_top_level_stop_has_no_room(self):
        decks = self._pair()
        decks[1]['rooms'].append({'id': 'plain', 'rects': RECT})
        decks.append({'id': 'c', 'level': 3, 'rooms': [{'id': 'c_r', 'rects': RECT}]})
        decks[0]['poi'] = [{'icon': 'ladder', 'shaft': 'T', 'position': {'x': 1, 'y': 1}}]
        decks[1]['poi'] = [{'icon': 'ladder', 'shaft': 'T', 'position': {'x': 1, 'y': 1}}]
        result = all_deck_shaft_pois(decks)
        self.assertEqual(result['c'], [])
        top = [s for s in result['a'] if s['shaft'] == 'T']
        self.assertEqual(top, [{'shaft': 'T', 'icon': 'ladder', 'position': {'x': 1, 'y': 1}}])

    def test_stops_of_one_deck_are_ordered_by_shaft_id(self):
        decks = [
            {'id': 'a', 'level': 1, 'rooms': [{'id': 'a_r', 'rects': RECT,
                                              'poi': [_ladder(shaft='B'), _ladder(shaft='A')]}]},
            {'id': 'b', 'level': 2, 'rooms': [{'id': 'b_r', 'rects': RECT,
                                              'poi': [_ladder(shaft='B'), _ladder(shaft='A')]}]},
        ]
        self.assertEqual([s['shaft'] for s in all_deck_shaft_pois(decks)['a']], ['A', 'B'])

    def test_a_stop_in_a_colliding_room_and_an_invalid_shaft_are_not_listed(self):
        decks = self._pair()
        for deck in decks:  # room id `shared` is authored on both decks (D-22): M's stops are dropped
            deck['rooms'].append({'id': 'shared', 'rects': RECT, 'poi': [_ladder(shaft='M')]})
        decks[0]['rooms'].append({'id': 'x_a', 'rects': RECT, 'poi': [_ladder(9, 9, shaft='X')]})
        decks[1]['rooms'].append({'id': 'x_b', 'rects': RECT, 'poi': [_ladder(shaft='X')]})  # X is misaligned
        result = all_deck_shaft_pois(decks)
        self.assertEqual([(s['shaft'], s['room']) for s in result['a']], [('L', 'a_r')])
        self.assertEqual([(s['shaft'], s['room']) for s in result['b']], [('L', 'b_r')])

    def test_malformed_input_never_raises(self):
        for bad in (None, 'x', 3, [None, {'id': 5}, {'id': 'z'}]):
            self.assertIsInstance(all_deck_shaft_pois(bad), dict)
        self.assertEqual(all_deck_shaft_pois(None), {})
