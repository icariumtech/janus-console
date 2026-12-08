"""
Tests pinning the "backend is a thin passthrough for deckplan data" contract
that Phase 31's frontend-owns-validation design depends on (see
docs/schemas/schema-encounters.md and 31-CONTEXT.md's Established Patterns).

`core/data_loader.py::load_deckplan` returns `yaml.safe_load` output verbatim,
and both payload paths (the SSE `PayloadBuilder` and the
`api_encounter_map_data` REST endpoint) forward each deck dict through a
`{**deck, ...}` spread into `normalize_deck_poi`, which shallow-copies the
whole dict rather than rebuilding it from an explicit key allow-list.

A failure anywhere in this suite means an authored deck-level `hull:` or
`details:` value is being silently dropped somewhere between the YAML file
and the browser, with no error surfaced anywhere — exactly the failure mode
plans 31-01 and 31-02 assumed could not happen.
"""
import copy
import json
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.test import TestCase, Client
from django.urls import reverse

from core.payload_builder import PayloadBuilder
from core.encounter_utils import normalize_deck_poi
from core.data_loader import set_loader
from core.tests.gm_client import gm_client
from core.tests.test_payload_builder import FakeLoader


TOP_LEVEL_HULL = {
    'polygon': [[0, 0], [10, 0], [10, 10], [0, 10]],
}

UPPER_DECK_HULL = {
    'polygons': [
        [[1, 1], [5, 1], [5, 5], [1, 5]],
        [[8, 8], [12, 8], [12, 12], [8, 12]],
    ],
    'holes': [
        [[2, 2], [3, 2], [3, 3], [2, 3]],
    ],
}

UPPER_DECK_DETAILS = [
    {'room': 'bridge', 'points': [[1, 1], [2, 2], [3, 1]], 'closed': True, 'filled': True},
    {'points': [[5, 5], [6, 6]]},
    {'circle': {'cx': 7, 'cy': 7, 'r': 1.5}},
]


def _multi_deck_deckplan():
    """Two-deck deckplan fixture: main_deck (default, no deck hull) and
    upper_deck (deck-level hull with polygons/holes + a details list),
    alongside a distinct top-level hull so the manifest-vs-deck comparison
    can't pass on an accidental swap."""
    return {
        'name': 'Test Ship',
        'facility_type': 'ship',
        'total_decks': 2,
        'hull': TOP_LEVEL_HULL,
        'decks': [
            {
                'id': 'main_deck',
                'name': 'Main Deck',
                'level': 1,
                'default': True,
                'rooms': [{'id': 'engineering', 'name': 'Engineering',
                           'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
                'doors': [],
            },
            {
                'id': 'upper_deck',
                'name': 'Upper Deck',
                'level': 2,
                'default': False,
                'hull': UPPER_DECK_HULL,
                'details': UPPER_DECK_DETAILS,
                'rooms': [{'id': 'bridge', 'name': 'Bridge',
                           'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
                'doors': [],
            },
        ],
    }


class PayloadBuilderDeckplanPassthroughTests(TestCase):
    """Deck-level hull + details survive the SSE payload path (PayloadBuilder)."""

    def setUp(self):
        deckplan = _multi_deck_deckplan()
        location = {
            'type': 'ship',
            'name': 'Test Ship',
            'directory': '/nonexistent/test-loc',
        }
        self.loader = FakeLoader(
            data_dir=Path('/nonexistent'),
            locations={'test-loc': location},
            location_paths={'test-loc': []},
            deckplans={str(Path('/nonexistent/test-loc')): deckplan},
        )
        self.builder = PayloadBuilder(self.loader)

    def _build_for_deck(self, deck_id):
        state = {
            'view_type': 'ENCOUNTER',
            'location_slug': 'test-loc',
            'encounter_deck_id': deck_id,
        }
        return self.builder.build(state)

    def test_manifest_hull_is_the_top_level_hull(self):
        response = self._build_for_deck('upper_deck')
        manifest = response['location_data']['map']['manifest']
        self.assertEqual(manifest['hull'], TOP_LEVEL_HULL)

    def test_deck_hull_polygons_and_holes_survive(self):
        response = self._build_for_deck('upper_deck')
        current_deck = response['location_data']['map']['current_deck']
        self.assertEqual(len(current_deck['hull']['polygons']), 2)
        self.assertEqual(len(current_deck['hull']['holes']), 1)
        self.assertEqual(current_deck['hull'], UPPER_DECK_HULL)
        # The manifest (top-level) and deck-level hulls are distinct fixture
        # values, so a swap between the two would fail this comparison.
        self.assertNotEqual(current_deck['hull'], TOP_LEVEL_HULL)

    def test_deck_details_survive_with_all_keys_intact(self):
        response = self._build_for_deck('upper_deck')
        current_deck = response['location_data']['map']['current_deck']
        self.assertEqual(len(current_deck['details']), 3)
        self.assertEqual(current_deck['details'], UPPER_DECK_DETAILS)
        # Explicitly pin the individual keys named in <behavior>.
        entry_with_room = current_deck['details'][0]
        self.assertEqual(entry_with_room['room'], 'bridge')
        self.assertEqual(entry_with_room['points'], [[1, 1], [2, 2], [3, 1]])
        self.assertTrue(entry_with_room['closed'])
        self.assertTrue(entry_with_room['filled'])
        entry_points_only = current_deck['details'][1]
        self.assertEqual(entry_points_only['points'], [[5, 5], [6, 6]])
        self.assertNotIn('room', entry_points_only)
        entry_circle = current_deck['details'][2]
        self.assertEqual(entry_circle['circle'], {'cx': 7, 'cy': 7, 'r': 1.5})


class NormalizeDeckPoiPassthroughTests(TestCase):
    """`normalize_deck_poi` is a generic shallow-copy, not an allow-list —
    pinned with a key name that appears nowhere else in encounter_utils.py."""

    def test_unknown_deck_keys_survive_normalize_deck_poi(self):
        original = {
            'id': 'upper_deck',
            'rooms': [{'id': 'bridge', 'name': 'Bridge',
                       'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
            'hull': UPPER_DECK_HULL,
            'details': UPPER_DECK_DETAILS,
            'zzz_regression_probe_key': 'must-survive-untouched',
        }
        result = normalize_deck_poi(original)
        self.assertEqual(result['hull'], UPPER_DECK_HULL)
        self.assertEqual(result['details'], UPPER_DECK_DETAILS)
        self.assertEqual(result['zzz_regression_probe_key'], 'must-survive-untouched')

    def test_normalize_deck_poi_does_not_mutate_the_input_dict(self):
        original = {
            'id': 'upper_deck',
            'rooms': [{'id': 'bridge', 'name': 'Bridge',
                       'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
            'hull': UPPER_DECK_HULL,
            'details': UPPER_DECK_DETAILS,
        }
        normalize_deck_poi(original)
        self.assertNotIn('poi', original)


class ApiEncounterMapDataDeckplanPassthroughTests(TestCase):
    """Deck-level hull + details survive the REST endpoint
    (api_encounter_map_data), selected via the deck_id query param."""

    def setUp(self):
        self.client = Client()
        deckplan = _multi_deck_deckplan()
        location = {
            'type': 'ship',
            'name': 'Test Ship',
            'directory': '/nonexistent/test-loc',
        }
        loader = FakeLoader(
            data_dir=Path('/nonexistent'),
            locations={'test-loc': location},
            deckplans={str(Path('/nonexistent/test-loc')): deckplan},
        )
        set_loader(loader)

    def tearDown(self):
        # Restore the lazily-constructed real loader for any other test.
        set_loader(None)

    def test_encounter_map_data_endpoint_preserves_deck_hull_and_details(self):
        url = reverse('encounter_map_data', args=['test-loc'])
        response = self.client.get(url, {'deck_id': 'upper_deck'})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['current_deck_id'], 'upper_deck')
        self.assertEqual(data['current_deck']['hull'], UPPER_DECK_HULL)
        self.assertEqual(data['current_deck']['details'], UPPER_DECK_DETAILS)


class ApiEncounterAllDecksPassthroughTests(TestCase):
    """api_encounter_all_decks carries the per-deck fields a ghost layer needs
    (rotation, unit_size, hull) with documented defaults (Phase 35 D-07, D-08)."""

    def setUp(self):
        self.client = gm_client()
        deckplan = _multi_deck_deckplan()
        upper = next(d for d in deckplan['decks'] if d['id'] == 'upper_deck')
        upper['rotation'] = 90
        upper['unit_size'] = 30
        location = {
            'type': 'ship',
            'name': 'Test Ship',
            'directory': '/nonexistent/test-loc',
        }
        loader = FakeLoader(
            data_dir=Path('/nonexistent'),
            locations={'test-loc': location},
            deckplans={str(Path('/nonexistent/test-loc')): deckplan},
        )
        set_loader(loader)

    def tearDown(self):
        set_loader(None)

    def _decks_by_id(self):
        response = self.client.get(reverse('encounter_all_decks', args=['test-loc']))
        self.assertEqual(response.status_code, 200)
        data = response.json()
        return data, {d['id']: d for d in data['decks']}

    def test_authored_rotation_unit_size_and_hull_are_forwarded(self):
        _, decks = self._decks_by_id()
        upper = decks['upper_deck']
        self.assertEqual(upper['rotation'], 90)
        self.assertEqual(upper['unit_size'], 30)
        self.assertEqual(upper['hull'], UPPER_DECK_HULL)

    def test_unauthored_deck_gets_defaults(self):
        _, decks = self._decks_by_id()
        main = decks['main_deck']
        self.assertEqual(main['rotation'], 0)
        self.assertEqual(main['unit_size'], 40)
        self.assertIsNone(main['hull'])

    def test_existing_keys_and_level_order_are_unchanged(self):
        data, decks = self._decks_by_id()
        self.assertEqual([d['id'] for d in data['decks']], ['main_deck', 'upper_deck'])
        for deck in data['decks']:
            for key in ('id', 'name', 'level', 'rooms'):
                self.assertIn(key, deck)
        self.assertEqual(decks['main_deck']['rooms'][0]['id'], 'engineering')
        self.assertEqual(decks['upper_deck']['rooms'][0]['id'], 'bridge')
        for key in ('manifest', 'room_visibility', 'current_deck_id'):
            self.assertIn(key, data)

    def test_doors_pass_through_and_default_to_an_empty_list(self):
        # Phase 38 D-17: the GM 3D surface runs the door checks over every deck itself.
        door = {'id': 'd1', 'rooms': ['engineering'], 'position': {'x': 4, 'y': 1.5, 'angle': 90}}
        deckplan = _multi_deck_deckplan()
        deckplan['decks'][0]['doors'] = [door]
        del deckplan['decks'][1]['doors']
        directory = Path('/nonexistent/test-loc')
        set_loader(FakeLoader(
            data_dir=Path('/nonexistent'),
            locations={'test-loc': {'type': 'ship', 'name': 'Test Ship', 'directory': str(directory)}},
            deckplans={str(directory): deckplan},
        ))
        _, decks = self._decks_by_id()
        self.assertEqual(decks['main_deck']['doors'], [door])
        self.assertEqual(decks['upper_deck']['doors'], [])

    def test_model_settings_block_is_present_and_unfiltered(self):
        data, _ = self._decks_by_id()
        self.assertEqual(data['model_settings'], {'grid_center': data['model_settings']['grid_center'], 'accents': {}})
        self.assertIsNotNone(data['model_settings']['grid_center'])


# ----------------------------------------------------------------------
# Phase 36 plan 03 (task 3): the GM feed, decks[].poi on the all-decks listing (D-13, D-16)
# ----------------------------------------------------------------------

def _shaft_room(room_id, shaft='L', x=2, y=2, icon='ladder', **extra):
    poi = {'icon': icon, 'shaft': shaft, 'position': {'x': x, 'y': y}}
    poi.update(extra)
    return {'id': room_id, 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}], 'poi': [poi]}


def _shaft_deckplan(lo_rooms, up_rooms, extra_decks=()):
    """Two decks `lo` (default, level 1) and `up` (level 2) holding the given rooms, plus optional extra decks."""
    return {
        'name': 'Shaft Ship', 'facility_type': 'ship', 'total_decks': 2 + len(extra_decks), 'hull': None,
        'decks': [
            {'id': 'lo', 'name': 'Lo', 'level': 1, 'default': True, 'rooms': lo_rooms},
            {'id': 'up', 'name': 'Up', 'level': 2, 'rooms': up_rooms},
            *extra_decks,
        ],
    }


class _ShaftListingCase(TestCase):
    SLUG = 'shaft-loc'
    URL_NAME = 'encounter_all_decks'
    # The all-decks listing is GM-only; map-data stays anonymous (AR-35-01), so its pin sets this False.
    GM_SESSION = True

    def setUp(self):
        super().setUp()
        self.client = gm_client() if self.GM_SESSION else Client()

    def _install(self, deckplan, visibility=None):
        directory = Path('/nonexistent') / self.SLUG
        self.loader = FakeLoader(
            data_dir=Path('/nonexistent'),
            locations={self.SLUG: {'type': 'ship', 'name': 'Shaft Ship', 'directory': str(directory)}},
            deckplans={str(directory): deckplan},
        )
        set_loader(self.loader)
        self.addCleanup(set_loader, None)
        patcher = mock.patch('core.views.encounter.get_state', return_value={
            'encounter_room_visibility': visibility or {}, 'encounter_deck_id': '',
        })
        patcher.start()
        self.addCleanup(patcher.stop)

    def _listing(self, deckplan, visibility=None):
        data = self._get(deckplan, visibility)
        return data, {d['id']: d for d in data['decks']}

    def _get(self, deckplan, visibility=None):
        self._install(deckplan, visibility)
        response = self.client.get(reverse(self.URL_NAME, args=[self.SLUG]))
        self.assertEqual(response.status_code, 200)
        return response.json()


LO_STOP = {'shaft': 'L', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}, 'room': 'lo_room'}
UP_STOP = {'shaft': 'L', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}, 'room': 'up_room'}


class ApiEncounterAllDecksShaftPoiTests(_ShaftListingCase):
    """api_encounter_all_decks adds `poi` to every deck: the GM sees every drawable stop with its room."""

    def test_each_deck_lists_its_stop_with_the_authored_room(self):
        # Test G1
        _, decks = self._listing(_shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')]))
        self.assertEqual(decks['lo'].get('poi'), [LO_STOP])
        self.assertEqual(decks['up'].get('poi'), [UP_STOP])

    def test_the_listing_ignores_visibility(self):
        # Test G2: the GM sees every stop, hidden rooms included.
        plan = _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')])
        _, decks = self._listing(plan, {'up_room': False, 'lo_room': False})
        self.assertEqual(decks['lo'].get('poi'), [LO_STOP])
        self.assertEqual(decks['up'].get('poi'), [UP_STOP])

    def test_a_stop_in_a_colliding_room_is_dropped_and_a_unique_room_stop_is_kept(self):
        # Test G3 (D-22)
        plan = _shaft_deckplan(
            [_shaft_room('shared', shaft='C'), _shaft_room('lo_room')],
            [_shaft_room('shared', shaft='C'), _shaft_room('up_room')],
        )
        _, decks = self._listing(plan)
        for deck_id, stop in (('lo', LO_STOP), ('up', UP_STOP)):
            self.assertEqual(decks[deck_id]['poi'], [stop])

    def test_an_invalid_shaft_appears_on_no_deck(self):
        # Test G4: misaligned (X) and mixed-kind (Y) shafts are never listed; the valid shaft L is.
        plan = _shaft_deckplan(
            [_shaft_room('lo_room'), _shaft_room('x_lo', 'X', 2, 2), _shaft_room('y_lo', 'Y')],
            [_shaft_room('up_room'), _shaft_room('x_up', 'X', 9, 9), _shaft_room('y_up', 'Y', icon='elevator')],
        )
        _, decks = self._listing(plan)
        for deck in decks.values():
            self.assertEqual({stop['shaft'] for stop in deck['poi']}, {'L'})

    def test_shape_a_stopless_deck_has_an_empty_list_and_existing_keys_are_unchanged(self):
        # Test G5
        extra = {'id': 'top', 'name': 'Top', 'level': 3, 'rooms': [{'id': 'top_room', 'rects': [
            {'x': 0, 'y': 0, 'w': 2, 'h': 2}]}]}
        plan = _shaft_deckplan(
            [_shaft_room('lo_room', label='Secret Label', description='Secret Description')],
            [_shaft_room('up_room')], [extra])
        data, decks = self._listing(plan)
        self.assertEqual(decks['top']['poi'], [])
        for deck in data['decks']:
            self.assertEqual(set(deck), {'id', 'name', 'level', 'rooms', 'rotation', 'unit_size', 'hull', 'poi', 'doors'})
        self.assertEqual([d['id'] for d in data['decks']], ['lo', 'up', 'top'])
        for stop in decks['lo']['poi']:
            self.assertEqual(set(stop), {'shaft', 'icon', 'position', 'room'})
        self.assertNotIn('Secret', json.dumps([d['poi'] for d in data['decks']]))

    def test_the_player_ghost_stop_for_the_same_data_has_no_room(self):
        # Test G6
        plan = _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')])
        _, decks = self._listing(plan)
        self.assertEqual(decks['up']['poi'][0]['room'], 'up_room')
        response = PayloadBuilder(self.loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'lo',
            'encounter_room_visibility': {},
        })
        ghost_stops = response['location_data']['map']['adjacent_decks'][0]['poi']
        self.assertEqual(ghost_stops, [{'shaft': 'L', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}])
        self.assertNotIn('room', ghost_stops[0])


class ApiEncounterMapDataShaftPinTests(_ShaftListingCase):
    """
    Test G7 (T-36-21, accepted exposure under Phase 35 D-17 / AR-35-01): the public GM read path
    `api_encounter_map_data` is deliberately NOT filtered, so the GM tactical map can dim hidden-room stops.
    """
    URL_NAME = 'encounter_map_data'
    GM_SESSION = False

    def test_a_hidden_room_stop_is_still_returned_to_the_gm_but_withheld_from_the_player_payload(self):
        plan = _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')])
        visibility = {'lo_room': False}
        data = self._get(plan, visibility)
        flat = [p for p in data['current_deck']['poi'] if p.get('shaft') == 'L']
        self.assertEqual([(p['room'], p['shaft']) for p in flat], [('lo_room', 'L')])
        room = next(r for r in data['current_deck']['rooms'] if r['id'] == 'lo_room')
        self.assertEqual([p['shaft'] for p in room['poi']], ['L'])
        self.assertEqual(data['room_visibility'], visibility)
        player = PayloadBuilder(self.loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'lo',
            'encounter_room_visibility': visibility,
        })
        self.assertEqual(
            [p for p in player['location_data']['map']['current_deck']['poi'] if p.get('shaft') == 'L'], [])


class ApiEncounterMapDataVentPinTests(_ShaftListingCase):
    """
    Characterization pin for accepted risk AR-39-01 (threat T-39-37, user-approved 2026-12-07): the public GM
    read path `api_encounter_map_data` is deliberately NOT gated for vents, so the GM tactical map keeps its dim
    vent ghosts. Only the player payload withholds them. Gating this endpoint means revisiting AR-39-01.
    """
    URL_NAME = 'encounter_map_data'
    GM_SESSION = False

    def test_vents_are_still_returned_while_hidden_but_withheld_from_the_player_payload(self):
        vents = [{'id': 'vent_1', 'points': [{'x': 1, 'y': 1}, {'x': 2, 'y': 1}]}]
        plan = _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')])
        plan['decks'][0]['vents'] = copy.deepcopy(vents)
        data = self._get(plan)
        self.assertEqual(data['current_deck']['vents'], vents)
        player = PayloadBuilder(self.loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SLUG, 'encounter_deck_id': 'lo',
            'encounter_room_visibility': {}, 'encounter_vents_visible': False,
        })
        self.assertNotIn('vents', player['location_data']['map']['current_deck'])


# ----------------------------------------------------------------------
# Quick 261206-hrm (review IN-03): the all-decks listing requires a GM login
# ----------------------------------------------------------------------

class ApiEncounterAllDecksAccessTests(_ShaftListingCase):
    """The all-decks listing is GM-only; the displayed-deck map-data read stays anonymous (AR-35-01)."""

    def _plan_with_hidden_room(self):
        plan = _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')])
        plan['decks'][0]['doors'] = [{'id': 'lo_door', 'position': {'x': 1, 'y': 1}}]
        return plan

    def test_anonymous_get_is_redirected_to_login_with_no_deck_data(self):
        self._install(self._plan_with_hidden_room(), {'lo_room': False})
        response = Client().get(reverse('encounter_all_decks', args=[self.SLUG]))
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response['Location'].startswith(settings.LOGIN_URL + '?next='))
        self.assertEqual(response.content, b'')
        for needle in (b'rooms', b'doors', b'model_settings', b'shaft_sizes', b'lo_room'):
            self.assertNotIn(needle, response.content)

    def test_logged_in_gm_gets_the_full_listing(self):
        data, by_id = self._listing(self._plan_with_hidden_room(), {'lo_room': False})
        self.assertEqual(set(data), {
            'is_multi_deck', 'manifest', 'decks', 'room_visibility', 'current_deck_id', 'shaft_sizes', 'model_settings',
        })
        self.assertIn('lo_room', [r['id'] for r in by_id['lo']['rooms']])
        self.assertEqual([d['id'] for d in by_id['lo']['doors']], ['lo_door'])
        self.assertIn('lo_room', [p.get('room') for p in by_id['lo']['poi']])

    def test_map_data_read_stays_anonymous(self):
        self._install(self._plan_with_hidden_room(), {'lo_room': False})
        response = Client().get(reverse('encounter_map_data', args=[self.SLUG]))
        self.assertEqual(response.status_code, 200)


# ----------------------------------------------------------------------
# Phase 36 plan 14 (task 2): shaft_sizes on the all-decks listing (D-23)
# ----------------------------------------------------------------------

class ApiEncounterAllDecksShaftSizeTests(_ShaftListingCase):
    """The listing carries a top-level `shaft_sizes` for every drawable shaft with a usable non-default size."""

    SIZE = {'size': {'w': 3, 'h': 2}}

    def _sizes(self, shafts, plan=None, visibility=None):
        plan = plan or _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')])
        if shafts is not None:
            plan['shafts'] = shafts
        data = self._get(plan, visibility)
        self.assertIn('shaft_sizes', data)
        return data['shaft_sizes']

    def test_a_valid_shaft_lists_its_size_with_exactly_w_and_h(self):
        # Test G8
        sizes = self._sizes({'L': {**self.SIZE, 'label': 'secret', 'size': {'w': 3, 'h': 2, 'zzz': 'secret'}}})
        self.assertEqual(sizes, {'L': {'w': 3, 'h': 2}})
        self.assertEqual(set(sizes['L']), {'w', 'h'})
        self.assertNotIn('secret', json.dumps(sizes))

    def test_the_key_is_an_empty_mapping_without_a_block_or_a_usable_non_default_entry(self):
        # Test G8
        self.assertEqual(self._sizes(None), {})
        for label, entry in (
            ('1 by 1', {'size': {'w': 1, 'h': 1}}), ('zero', {'size': {'w': 0, 'h': 2}}),
            ('negative', {'size': {'w': 2, 'h': -2}}), ('nan', {'size': {'w': float('nan'), 'h': 2}}),
            ('boolean', {'size': {'w': True, 'h': 2}}), ('string', {'size': {'w': '3', 'h': 2}}),
            ('over the cap', {'size': {'w': 21, 'h': 2}}), ('missing h', {'size': {'w': 3}}),
            ('size is a list', {'size': [3, 2]}), ('entry is a list', [3, 2]), ('entry is null', None),
        ):
            with self.subTest(label):
                self.assertEqual(self._sizes({'L': entry}), {})

    def test_it_lists_a_valid_shaft_whose_stops_are_in_hidden_rooms(self):
        # Test G8: the listing is fog-free like decks[].poi
        self.assertEqual(
            self._sizes({'L': self.SIZE}, visibility={'lo_room': False, 'up_room': False}),
            {'L': {'w': 3, 'h': 2}})

    def test_it_omits_an_invalid_shaft_and_an_entry_with_no_stops(self):
        # Test G8
        plan = _shaft_deckplan(
            [_shaft_room('lo_room'), _shaft_room('x_lo', 'X', 2, 2)],
            [_shaft_room('up_room'), _shaft_room('x_up', 'X', 9, 9)],  # X is misaligned
        )
        self.assertEqual(
            self._sizes({'L': self.SIZE, 'X': self.SIZE, 'nowhere': self.SIZE}, plan), {'L': {'w': 3, 'h': 2}})

    def test_a_hostile_block_gives_an_empty_mapping_and_a_200_response(self):
        # Test G8 (T-36-32)
        for label, block in (
            ('list', [{'L': self.SIZE}]), ('string', 'L'), ('number', 3), ('empty id', {'': self.SIZE}),
            ('non-string keys', {7: self.SIZE, None: self.SIZE}),
            ('nested lists', {'L': {'size': {'w': [[3]], 'h': [2]}}}),
            ('huge ints', {'L': {'size': {'w': 10 ** 9999, 'h': 10 ** 9999}}}),
        ):
            with self.subTest(label):
                self.assertEqual(self._sizes(block), {})

    def test_nothing_else_in_the_listing_moves(self):
        # Test G9
        extra = {'id': 'top', 'name': 'Top', 'level': 3, 'rooms': [{'id': 'top_room', 'rects': [
            {'x': 0, 'y': 0, 'w': 2, 'h': 2}]}]}
        plan = _shaft_deckplan([_shaft_room('lo_room')], [_shaft_room('up_room')], [extra])
        without = self._get(copy.deepcopy(plan))
        plan['shafts'] = {'L': self.SIZE}
        with_sizes = self._get(plan)
        self.assertEqual(with_sizes.pop('shaft_sizes'), {'L': {'w': 3, 'h': 2}})
        self.assertEqual(without.pop('shaft_sizes'), {})
        self.assertEqual(with_sizes, without)
        self.assertEqual(set(with_sizes), {'is_multi_deck', 'manifest', 'decks', 'room_visibility', 'current_deck_id', 'model_settings'})
        for deck in with_sizes['decks']:
            self.assertEqual(set(deck), {'id', 'name', 'level', 'rooms', 'rotation', 'unit_size', 'hull', 'poi', 'doors'})
        self.assertEqual([d['id'] for d in with_sizes['decks']], ['lo', 'up', 'top'])
