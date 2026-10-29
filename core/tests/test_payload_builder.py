"""
Tests for core.payload_builder.PayloadBuilder — the SSE payload assembler.

Uses a FakeLoader instead of real campaign data so these tests are fast,
deterministic, and independent of what's currently in data/. Specifically
guards the in-place-mutation trap found during the Tier 2 DataLoader caching
work: PayloadBuilder._add_encounter_location mutates the location dict it's
handed (adding system_slug/parent_slug) — DataLoader.load_all_locations()
must deep-copy on every read because of this, and this suite pins that
mutation's shape so a future change can't silently break the cache contract.
"""
from pathlib import Path
from django.test import TestCase

from core.payload_builder import PayloadBuilder


class FakeLoader:
    """Minimal stand-in for DataLoader exposing only what PayloadBuilder uses."""

    def __init__(self, data_dir: Path, npcs=None, deckplans=None, locations=None, location_paths=None):
        self.data_dir = data_dir
        self._npcs = npcs or []
        self._deckplans = deckplans or {}  # keyed by str(directory)
        self._locations = locations or {}  # keyed by slug
        self._location_paths = location_paths or {}  # keyed by slug

    def load_npcs(self):
        return self._npcs

    def load_deckplan(self, directory: Path):
        return self._deckplans.get(str(directory))

    def find_location_by_slug(self, slug):
        return self._locations.get(slug)

    def get_location_path(self, slug):
        return self._location_paths.get(slug, [])


def _deckplan(deck_id='main_deck', default=True):
    return {
        'name': 'Test Deck',
        'total_decks': 1,
        'hull': None,
        'decks': [
            {
                'id': deck_id,
                'name': 'Main Deck',
                'level': 1,
                'default': default,
                'rooms': [{'id': 'bridge', 'name': 'Bridge', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
                'doors': [],
            }
        ],
    }


class BuildViewOrientationTests(TestCase):
    """The two public view keys default and pass through; the internal marker never leaks."""

    def setUp(self):
        self.builder = PayloadBuilder(FakeLoader(data_dir=Path('/nonexistent')))

    def test_empty_state_yields_default_projection_and_rotation(self):
        response = self.builder.build({})
        self.assertEqual(response['encounter_projection'], 'top-down')
        self.assertEqual(response['encounter_rotation_offset'], 0)

    def test_stored_values_pass_through(self):
        response = self.builder.build({'encounter_projection': 'iso', 'encounter_rotation_offset': 180})
        self.assertEqual(response['encounter_projection'], 'iso')
        self.assertEqual(response['encounter_rotation_offset'], 180)

    def test_internal_location_marker_is_never_exposed(self):
        response = self.builder.build({'encounter_view_location_slug': 'somnus'})
        self.assertNotIn('encounter_view_location_slug', response)


class BuildBasicFieldsTests(TestCase):
    def setUp(self):
        self.loader = FakeLoader(data_dir=Path('/nonexistent'))
        self.builder = PayloadBuilder(self.loader)

    def test_build_passes_through_scalar_state_fields(self):
        state = {'view_type': 'MESSAGES', 'location_slug': 'somnus', 'bridge_tab': 'crew'}
        response = self.builder.build(state)
        self.assertEqual(response['view_type'], 'MESSAGES')
        self.assertEqual(response['location_slug'], 'somnus')
        self.assertEqual(response['bridge_tab'], 'crew')

    def test_build_defaults_missing_fields(self):
        response = self.builder.build({})
        self.assertEqual(response['view_type'], 'STANDBY')
        self.assertEqual(response['encounter_level'], 1)
        self.assertEqual(response['encounter_room_visibility'], {})

    def test_build_includes_npc_data_keyed_by_id(self):
        self.loader._npcs = [
            {'id': 'npc_1', 'name': 'Ash', 'portrait': 'ash.png', 'met': True},
            {'id': 'npc_2', 'name': 'Kane', 'met': False},
        ]
        response = self.builder.build({})
        self.assertEqual(response['encounter_npc_data']['npc_1']['name'], 'Ash')
        self.assertTrue(response['encounter_npc_data']['npc_1']['met'])
        self.assertFalse(response['encounter_npc_data']['npc_2']['met'])

    def test_build_skips_npcs_without_id(self):
        self.loader._npcs = [{'name': 'No ID'}]
        response = self.builder.build({})
        self.assertEqual(response['encounter_npc_data'], {})


class EncounterLocationTests(TestCase):
    def setUp(self):
        self.loader = FakeLoader(data_dir=Path('/nonexistent'))
        self.builder = PayloadBuilder(self.loader)

    def test_non_encounter_view_skips_location_data(self):
        response = self.builder.build({'view_type': 'STANDBY', 'location_slug': 'somnus'})
        self.assertNotIn('location_data', response)

    def test_encounter_view_without_location_found_skips_location_data(self):
        response = self.builder.build({'view_type': 'ENCOUNTER', 'location_slug': 'missing'})
        self.assertNotIn('location_data', response)

    def test_encounter_view_adds_location_type_and_name(self):
        self.loader._locations['somnus'] = {'type': 'ship', 'name': 'USCSS Somnus', 'directory': None}
        response = self.builder.build({'view_type': 'ENCOUNTER', 'location_slug': 'somnus'})
        self.assertEqual(response['location_type'], 'ship')
        self.assertEqual(response['location_name'], 'USCSS Somnus')

    def test_location_path_annotates_system_and_parent_slug(self):
        """Regression: _add_encounter_location mutates the location dict in place
        with system_slug/parent_slug — this is the exact mutation that forces
        DataLoader.load_all_locations() to deep-copy on every read."""
        self.loader._locations['somnus'] = {'type': 'ship', 'name': 'USCSS Somnus', 'directory': None}
        self.loader._location_paths['somnus'] = ['sol', 'earth', 'somnus']

        response = self.builder.build({'view_type': 'ENCOUNTER', 'location_slug': 'somnus'})

        self.assertEqual(response['location_data']['system_slug'], 'sol')
        self.assertEqual(response['location_data']['parent_slug'], 'earth')
        # And the mutation landed on the SAME dict FakeLoader returned —
        # proving callers of find_location_by_slug must not treat the result
        # as safe-to-share without their own copy.
        self.assertIs(response['location_data'], self.loader._locations['somnus'])

    def test_location_without_directory_skips_deckplan(self):
        self.loader._locations['somnus'] = {'type': 'ship', 'name': 'USCSS Somnus', 'directory': None}
        response = self.builder.build({'view_type': 'ENCOUNTER', 'location_slug': 'somnus'})
        self.assertNotIn('map', response.get('location_data', {}))

    def test_location_with_deckplan_builds_multi_deck_map(self):
        loc_dir = Path('/fake/somnus')
        self.loader._locations['somnus'] = {'type': 'ship', 'name': 'USCSS Somnus', 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = _deckplan()

        response = self.builder.build({'view_type': 'ENCOUNTER', 'location_slug': 'somnus'})

        map_data = response['location_data']['map']
        self.assertTrue(map_data['is_multi_deck'])
        self.assertEqual(map_data['current_deck_id'], 'main_deck')
        self.assertEqual(response['encounter_deck_name'], 'Main Deck')
        self.assertEqual(response['encounter_total_decks'], 1)

    def test_explicit_encounter_deck_id_overrides_default(self):
        loc_dir = Path('/fake/multideck')
        deckplan = {
            'name': 'Multideck', 'total_decks': 2, 'hull': None,
            'decks': [
                {'id': 'upper', 'name': 'Upper', 'level': 2, 'default': True, 'rooms': [], 'doors': []},
                {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': False, 'rooms': [], 'doors': []},
            ],
        }
        self.loader._locations['ship'] = {'type': 'ship', 'name': 'Ship', 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = deckplan

        response = self.builder.build({
            'view_type': 'ENCOUNTER', 'location_slug': 'ship', 'encounter_deck_id': 'lower',
        })

        self.assertEqual(response['location_data']['map']['current_deck_id'], 'lower')
        self.assertEqual(response['encounter_deck_name'], 'Lower')


class StableCacheTests(TestCase):
    def setUp(self):
        self.loader = FakeLoader(data_dir=Path('/nonexistent'))
        self.builder = PayloadBuilder(self.loader)

    def test_npc_cache_avoids_repeated_loader_calls(self):
        calls = {'n': 0}
        original = self.loader.load_npcs

        def counting_load_npcs():
            calls['n'] += 1
            return original()

        self.loader.load_npcs = counting_load_npcs
        self.builder.build({})
        self.builder.build({})
        self.assertEqual(calls['n'], 1)

    def test_invalidate_stable_cache_forces_reload(self):
        calls = {'n': 0}
        original = self.loader.load_npcs

        def counting_load_npcs():
            calls['n'] += 1
            return original()

        self.loader.load_npcs = counting_load_npcs
        self.builder.build({})
        self.builder.invalidate_stable_cache()
        self.builder.build({})
        self.assertEqual(calls['n'], 2)


def _three_deck_plan():
    """Three decks, deliberately listed out of level order (upper, lower, middle)."""
    return {
        'name': 'Test Ship',
        'total_decks': 3,
        'hull': {'polygon': [[0, 0], [9, 0], [9, 9], [0, 9]]},
        'decks': [
            {
                'id': 'upper', 'name': 'Upper', 'level': 3, 'rotation': 90, 'unit_size': 30,
                'hull': {'polygons': [[[0, 0], [4, 0], [4, 4], [0, 4]]]},
                'rooms': [
                    {'id': 'cabin', 'rects': [{'x': 0, 'y': 0, 'w': 2, 'h': 2}]},
                    {'id': 'vault', 'rects': [{'x': 2, 'y': 0, 'w': 2, 'h': 2}]},
                ],
            },
            {
                'id': 'lower', 'name': 'Lower', 'level': 1,
                'rooms': [
                    {'id': 'engine', 'rects': [{'x': 0, 'y': 0, 'w': 3, 'h': 3}]},
                    {
                        'id': 'secret_lab', 'rects': [{'x': 3, 'y': 0, 'w': 3, 'h': 3}],
                        'name': 'Secret Lab', 'description': 'Hidden research bay',
                        'doors': [{'id': 'lab_door'}], 'poi': [{'icon': 'terminal'}],
                        'details': [{'id': 'd1'}], 'vents': [{'id': 'v1'}],
                    },
                ],
            },
            {
                'id': 'middle', 'name': 'Middle', 'level': 2, 'default': True,
                'rooms': [{'id': 'bridge', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]}],
            },
        ],
    }


GHOST_DECK_KEYS = {'id', 'name', 'level', 'rotation', 'unit_size', 'rooms', 'hull'}
GHOST_ROOM_ALLOWED_KEYS = {'id', 'rects', 'circle', 'polygon', 'holes'}


class AdjacentDecksPayloadTests(TestCase):
    """location_data.map.adjacent_decks: level-ordered, fog-filtered, allowlisted (D-01, D-06, D-08, D-18)."""

    def setUp(self):
        self.loader = FakeLoader(data_dir=Path('/nonexistent'))
        self.builder = PayloadBuilder(self.loader)
        loc_dir = Path('/fake/ship')
        self.loader._locations['ship'] = {'type': 'ship', 'name': 'Ship', 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = _three_deck_plan()

    def _build(self, deck_id, visibility=None):
        return self.builder.build({
            'view_type': 'ENCOUNTER',
            'location_slug': 'ship',
            'encounter_deck_id': deck_id,
            'encounter_room_visibility': visibility if visibility is not None else {},
        })

    def _ghosts(self, deck_id, visibility=None):
        map_data = self._build(deck_id, visibility)['location_data']['map']
        return {d['id']: d for d in map_data.get('adjacent_decks', [])}

    def test_neighbours_follow_level_order_not_input_order(self):
        map_data = self._build('middle')['location_data']['map']
        self.assertEqual([d['id'] for d in map_data['adjacent_decks']], ['lower', 'upper'])

    def test_active_deck_is_never_its_own_neighbour(self):
        map_data = self._build('lower')['location_data']['map']
        ids = [d['id'] for d in map_data['adjacent_decks']]
        self.assertEqual(ids, ['middle', 'upper'])
        self.assertNotIn('lower', ids)

    def test_hidden_rooms_are_dropped_and_missing_keys_stay_visible(self):
        hidden = {'secret_lab': False, 'vault': False, 'engine': True}
        ghosts = self._ghosts('middle', hidden)
        self.assertEqual([r['id'] for r in ghosts['lower']['rooms']], ['engine'])
        self.assertEqual([r['id'] for r in ghosts['upper']['rooms']], ['cabin'])
        # D-18: an empty visibility map shows ghosts fully, not empty.
        open_ghosts = self._ghosts('middle', {})
        self.assertEqual([r['id'] for r in open_ghosts['lower']['rooms']], ['engine', 'secret_lab'])

    def test_ghost_payload_is_an_allowlist(self):
        ghosts = self._ghosts('middle')
        self.assertEqual(sorted(ghosts), ['lower', 'upper'])
        for ghost in ghosts.values():
            self.assertTrue(set(ghost) <= GHOST_DECK_KEYS, set(ghost) - GHOST_DECK_KEYS)
            for room in ghost['rooms']:
                self.assertTrue(set(room) <= GHOST_ROOM_ALLOWED_KEYS, set(room) - GHOST_ROOM_ALLOWED_KEYS)
                for banned in ('name', 'description', 'doors', 'poi', 'details', 'vents'):
                    self.assertNotIn(banned, room)

    def test_ghost_carries_rotation_unit_size_and_hull_or_defaults(self):
        ghosts = self._ghosts('middle')
        self.assertEqual(ghosts['upper']['rotation'], 90)
        self.assertEqual(ghosts['upper']['unit_size'], 30)
        self.assertEqual(ghosts['upper']['hull'], {'polygons': [[[0, 0], [4, 0], [4, 4], [0, 4]]]})
        self.assertEqual(ghosts['lower']['rotation'], 0)
        self.assertEqual(ghosts['lower']['unit_size'], 40)
        self.assertNotIn('hull', ghosts['lower'])

    def test_single_deck_location_has_no_adjacent_decks_key(self):
        loc_dir = Path('/fake/solo')
        self.loader._locations['solo'] = {'type': 'ship', 'name': 'Solo', 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = _deckplan()
        response = self.builder.build({'view_type': 'ENCOUNTER', 'location_slug': 'solo'})
        self.assertNotIn('adjacent_decks', response['location_data']['map'])

    def test_unknown_active_id_yields_no_neighbours(self):
        from core.encounter_utils import build_adjacent_decks
        decks = _three_deck_plan()['decks']
        self.assertEqual(build_adjacent_decks(decks, 'nope', {}), [])
