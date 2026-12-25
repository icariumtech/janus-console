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
import copy
import json
import math
import shutil
import tempfile
from pathlib import Path
from unittest import mock
import yaml
from django.test import TestCase

from core.data_loader import DataLoader
from core.encounter_utils import normalize_deck_poi, withhold_hidden_room_pois, withhold_hidden_vents
from core import encounter_shafts
from core.encounter_shafts import GHOST_POI_KEYS, reset_shaft_warnings, ship_deck_visibility
from core.payload_builder import PayloadBuilder
from core.ship_scene import grid_center_for


class FakeLoader:
    """Minimal stand-in for DataLoader exposing only what PayloadBuilder uses."""

    def __init__(self, data_dir: Path, npcs=None, deckplans=None, locations=None, location_paths=None,
                 ship_status=None):
        self.data_dir = data_dir
        self._npcs = npcs or []
        self._deckplans = deckplans or {}  # keyed by str(directory)
        self._locations = locations or {}  # keyed by slug
        self._location_paths = location_paths or {}  # keyed by slug
        self._ship_status = ship_status  # the ship.yaml mapping, or None

    def load_npcs(self):
        return self._npcs

    def load_deckplan(self, directory: Path):
        return self._deckplans.get(str(directory))

    def find_location_by_slug(self, slug):
        return self._locations.get(slug)

    def get_location_path(self, slug):
        return self._location_paths.get(slug, [])

    def load_ship_status(self):
        return self._ship_status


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

    def test_internal_owner_key_is_never_exposed(self):
        # Test O9 (T-36-23)
        response = self.builder.build({'encounter_visibility_owner_slug': 'somnus'})
        self.assertNotIn('encounter_visibility_owner_slug', response)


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


def _room(room_id):
    return {'id': room_id, 'rects': [{'x': 0, 'y': 0, 'w': 1, 'h': 1}]}


def _collision_plan():
    """Decks a, b, c (levels 1-3). Room id `shared` is authored on a and b; c repeats `dup` inside itself."""
    return {
        'name': 'Collide', 'total_decks': 3, 'hull': None,
        'decks': [
            {'id': 'a', 'name': 'A', 'level': 1, 'rooms': [_room('shared'), _room('a_only')]},
            {'id': 'b', 'name': 'B', 'level': 2, 'default': True, 'rooms': [_room('shared'), _room('b_only')]},
            {'id': 'c', 'name': 'C', 'level': 3, 'rooms': [_room('c_only'), _room('dup'), _room('dup')]},
        ],
    }


def _six_deck_collision_plan():
    """Six decks d1-d6 listed in shuffled order, each with a unique room u1-u6 plus three colliding ids."""
    extra = {'d1': ['home'], 'd2': ['edge'], 'd5': ['far', 'home'], 'd6': ['far', 'edge']}
    order = ['d4', 'd1', 'd6', 'd3', 'd5', 'd2']
    decks = []
    for deck_id in order:
        n = int(deck_id[1:])
        decks.append({
            'id': deck_id, 'name': deck_id.upper(), 'level': n,
            'rooms': [_room(f'u{n}')] + [_room(rid) for rid in extra.get(deck_id, [])],
        })
    return {'name': 'Six', 'total_decks': 6, 'hull': None, 'decks': decks}


GHOST_DECK_KEYS = {'id', 'name', 'level', 'rotation', 'unit_size', 'rooms', 'hull', 'poi'}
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

    # ------------------------------------------------------------------
    # Task 2: hardening (nested allowlist, D-22 collisions, malformed data)
    # ------------------------------------------------------------------

    def _install_plan(self, plan, slug='fixture'):
        loc_dir = Path(f'/fake/{slug}')
        self.loader._locations[slug] = {'type': 'ship', 'name': slug, 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = plan
        return slug

    def _build_plan(self, plan, deck_id, visibility=None, slug='fixture'):
        self._install_plan(plan, slug)
        return self.builder.build({
            'view_type': 'ENCOUNTER',
            'location_slug': slug,
            'encounter_deck_id': deck_id,
            'encounter_room_visibility': visibility if visibility is not None else {},
        })['location_data']['map']

    def test_nested_allowlist_strips_unknown_keys_at_every_depth(self):
        plan = _three_deck_plan()
        lower = next(d for d in plan['decks'] if d['id'] == 'lower')
        lower['rooms'][0]['rects'][0]['zzz_probe'] = 'leak'
        lower['rooms'][0]['rects'][0]['chamfer'] = 1
        lower['rooms'][0]['circle'] = {'cx': 1, 'cy': 1, 'r': 1, 'zzz_probe': 'leak'}
        lower['hull'] = {'polygon': [[0, 0], [1, 0], [1, 1]], 'zzz_probe': 'leak'}
        map_data = self._build_plan(plan, 'middle')
        ghost = next(d for d in map_data['adjacent_decks'] if d['id'] == 'lower')
        room = ghost['rooms'][0]
        self.assertEqual(set(room['rects'][0]), {'x', 'y', 'w', 'h', 'chamfer'})
        self.assertEqual(set(room['circle']), {'cx', 'cy', 'r'})
        self.assertEqual(set(ghost['hull']), {'polygon'})
        self.assertNotIn('zzz_probe', repr(ghost))

    def test_collision_ids_are_dropped_from_every_ghost_deck(self):
        from core.encounter_utils import colliding_room_ids
        plan = _collision_plan()
        map_data = self._build_plan(plan, 'b')
        ghosts = {d['id']: d for d in map_data['adjacent_decks']}
        for ghost in ghosts.values():
            self.assertNotIn('shared', [r['id'] for r in ghost['rooms']])
        # Non-colliding rooms stay on each ghost.
        self.assertIn('a_only', [r['id'] for r in ghosts['a']['rooms']])
        self.assertIn('c_only', [r['id'] for r in ghosts['c']['rooms']])
        # The active deck is never filtered.
        self.assertIn('shared', [r['id'] for r in map_data['current_deck']['rooms']])
        # A repeat inside ONE deck is not a collision.
        self.assertEqual([r['id'] for r in ghosts['c']['rooms']].count('dup'), 2)
        self.assertEqual(colliding_room_ids(plan['decks']), {'shared'})

    def test_collision_drop_is_inert_when_ids_are_unique(self):
        from core.encounter_utils import colliding_room_ids
        plan = _three_deck_plan()
        self.assertEqual(colliding_room_ids(plan['decks']), set())
        ghosts = self._ghosts('middle', {})
        self.assertEqual([r['id'] for r in ghosts['lower']['rooms']], ['engine', 'secret_lab'])
        self.assertEqual([r['id'] for r in ghosts['upper']['rooms']], ['cabin', 'vault'])

    def test_malformed_neighbour_data_is_skipped_without_raising(self):
        from core.encounter_utils import build_adjacent_decks
        decks = [
            {'id': 'ok_low', 'level': 1, 'rooms': [
                None, 'junk', {'rects': []},
                {'id': 'r1', 'rects': ['not a dict', {'x': 0, 'y': 0, 'w': 1, 'h': 1}]},
            ]},
            {'id': 'active', 'level': 2, 'rooms': []},
            {'id': 'string_rooms', 'level': 3, 'rooms': 'oops'},
            {'level': 4, 'rooms': []},
            'not a deck',
            {'id': 'ok_high', 'level': 5, 'rooms': [{'id': 'r2', 'rects': [{'x': 0, 'y': 0, 'w': 1, 'h': 1}]}]},
        ]
        ghosts = build_adjacent_decks(decks, 'active', {})
        self.assertEqual([g['id'] for g in ghosts], ['ok_low', 'ok_high'])
        self.assertEqual([r['id'] for r in ghosts[0]['rooms']], ['r1'])
        self.assertEqual(ghosts[0]['rooms'][0]['rects'], [{'x': 0, 'y': 0, 'w': 1, 'h': 1}])

    def test_malformed_unexpected_error_logs_warning_and_omits_the_key(self):
        plan = _three_deck_plan()
        # A mixed-type level makes the level sort raise TypeError inside the builder.
        next(d for d in plan['decks'] if d['id'] == 'upper')['level'] = 'high'
        with self.assertLogs('core.encounter_utils', level='WARNING'):
            map_data = self._build_plan(plan, 'middle')
        self.assertNotIn('adjacent_decks', map_data)
        self.assertNotIn('colliding_room_ids', map_data)
        self.assertEqual(map_data['current_deck_id'], 'middle')

    def test_malformed_decks_never_break_the_collision_helpers(self):
        from core.encounter_utils import colliding_room_ids, wire_colliding_room_ids
        decks = [
            {'id': 'a', 'level': 1, 'rooms': [{'id': 'x'}, {'id': 'y'}]},
            'not a dict',
            {'id': 'bad', 'level': 2, 'rooms': 'nope'},
            {'id': 'b', 'level': 3, 'rooms': [{'id': 'x'}, None, {'id': 'z'}]},
        ]
        self.assertEqual(colliding_room_ids(decks), {'x'})
        self.assertEqual(wire_colliding_room_ids(decks, 'a', {}), ['x'])

    def test_gaps_in_level_numbers_still_give_two_below_and_two_above(self):
        decks = [
            {'id': str(level), 'level': level, 'rooms': []}
            for level in (10, 2, 7, 4, 1)
        ]
        from core.encounter_utils import build_adjacent_decks
        self.assertEqual([g['id'] for g in build_adjacent_decks(decks, '7', {})], ['2', '4', '10'])
        contiguous = [{'id': f'c{n}', 'level': n, 'rooms': []} for n in (3, 1, 5, 2, 4)]
        self.assertEqual(len(build_adjacent_decks(contiguous, 'c3', {})), 4)

    def test_wire_list_names_collisions_authored_on_sent_decks(self):
        plan = _collision_plan()
        map_data = self._build_plan(plan, 'b')
        self.assertEqual(map_data['colliding_room_ids'], ['shared'])
        self.assertIn('adjacent_decks', map_data)
        # A second colliding id comes out sorted and as plain strings.
        plan = _collision_plan()
        plan['decks'][0]['rooms'].append({'id': 'alpha', 'rects': [{'x': 9, 'y': 9, 'w': 1, 'h': 1}]})
        plan['decks'][2]['rooms'].append({'id': 'alpha', 'rects': [{'x': 9, 'y': 9, 'w': 1, 'h': 1}]})
        map_data = self._build_plan(plan, 'b')
        self.assertEqual(map_data['colliding_room_ids'], ['alpha', 'shared'])
        self.assertTrue(all(isinstance(i, str) for i in map_data['colliding_room_ids']))
        # A hidden colliding id is not listed; with nothing left the key is absent.
        map_data = self._build_plan(_collision_plan(), 'b', {'shared': False})
        self.assertNotIn('colliding_room_ids', map_data)
        self.assertIn('adjacent_decks', map_data)

    def test_wire_list_excludes_ids_that_live_only_on_out_of_window_decks(self):
        plan = _six_deck_collision_plan()
        map_data = self._build_plan(plan, 'd1')
        wire = map_data['colliding_room_ids']
        self.assertEqual(wire, ['edge', 'home'])
        self.assertNotIn('far', wire)
        ghosts = {d['id']: d for d in map_data['adjacent_decks']}
        self.assertEqual(sorted(ghosts), ['d2', 'd3'])
        # edge collides with out-of-window d6: dropped from the d2 ghost, yet listed
        # because it is authored on the sent deck d2.
        self.assertEqual([r['id'] for r in ghosts['d2']['rooms']], ['u2'])
        self.assertIn('home', [r['id'] for r in map_data['current_deck']['rooms']])
        # Hiding both leaves nothing to list.
        map_data = self._build_plan(plan, 'd1', {'edge': False, 'home': False})
        self.assertNotIn('colliding_room_ids', map_data)
        self.assertIn('adjacent_decks', map_data)
        self.assertNotIn('far', map_data.get('colliding_room_ids', []))

    def test_wire_list_membership_is_sent_deck_not_partner(self):
        map_data = self._build_plan(_six_deck_collision_plan(), 'd3')
        self.assertEqual(map_data['colliding_room_ids'], ['edge', 'far', 'home'])
        ghosts = {d['id']: d for d in map_data['adjacent_decks']}
        self.assertEqual(sorted(ghosts), ['d1', 'd2', 'd4', 'd5'])
        d5_rooms = [r['id'] for r in ghosts['d5']['rooms']]
        self.assertNotIn('far', d5_rooms)
        self.assertNotIn('home', d5_rooms)
        self.assertIn('u5', d5_rooms)
        self.assertNotIn('home', [r['id'] for r in ghosts['d1']['rooms']])

    def test_wire_list_absent_for_unique_ids_and_single_deck(self):
        map_data = self._build_plan(_three_deck_plan(), 'middle')
        self.assertNotIn('colliding_room_ids', map_data)
        solo = self._build_plan(_deckplan(), 'main_deck', slug='solo')
        self.assertNotIn('adjacent_decks', solo)
        self.assertNotIn('colliding_room_ids', solo)
        self.assertEqual(solo['current_deck']['rooms'][0]['id'], 'bridge')


def _six_deck_hull_plan():
    """
    Six decks d1-d6 listed in shuffled order, each with one room u1-u6.

    Manifest hull present; own hulls and unit_size 30 on d1 and d6 only; d2 is
    rotated 90. d6 and d4 each carry a secret room with every field a player must
    never receive (name, description, doors, poi) so leaks can be searched for.
    """
    decks = {}
    for n in range(1, 7):
        decks[f'd{n}'] = {
            'id': f'd{n}', 'name': f'Deck {n}', 'level': n,
            'rooms': [_room(f'u{n}')],
        }
    for n in (1, 6):
        decks[f'd{n}']['unit_size'] = 30
        decks[f'd{n}']['hull'] = {'polygon': [[0, 0], [n, 0], [n, n], [0, n]]}
    decks['d2']['rotation'] = 90
    decks['d6']['rooms'].append({
        'id': 'd6_secret', 'rects': [{'x': 5, 'y': 5, 'w': 2, 'h': 2}],
        'name': 'D6 Secret Nest', 'description': 'D6 hidden xenomorph brood',
        'doors': [{'id': 'd6_secret_door'}], 'poi': [{'icon': 'd6_secret_terminal'}],
    })
    decks['d4']['rooms'].append({
        'id': 'd4_secret', 'rects': [{'x': 5, 'y': 5, 'w': 2, 'h': 2}],
        'name': 'D4 Secret Armoury', 'description': 'D4 hidden weapons cache',
        'doors': [{'id': 'd4_secret_door'}], 'poi': [{'icon': 'd4_secret_crate'}],
    })
    order = ['d4', 'd1', 'd6', 'd3', 'd5', 'd2']
    return {
        'name': 'Six Hull', 'total_decks': 6,
        'hull': {'polygon': [[0, 0], [9, 0], [9, 9], [0, 9]]},
        'decks': [decks[i] for i in order],
    }


DECK_HULL_ENTRY_ALLOWED_KEYS = {'id', 'level', 'unit_size', 'rotation', 'hull'}
DECK_HULL_SECRET_STRINGS = (
    'd6_secret', 'D6 Secret Nest', 'D6 hidden xenomorph brood', 'd6_secret_door', 'd6_secret_terminal',
    'd4_secret', 'D4 Secret Armoury', 'D4 hidden weapons cache', 'd4_secret_door', 'd4_secret_crate',
)


class DeckHullsPayloadTests(TestCase):
    """location_data.map.deck_hulls: every deck's hull outline and nothing else (G-35-1, T-35-21, T-35-22)."""

    def setUp(self):
        self.loader = FakeLoader(data_dir=Path('/nonexistent'))
        self.builder = PayloadBuilder(self.loader)

    def _response(self, plan, deck_id, visibility=None, slug='fixture'):
        loc_dir = Path(f'/fake/{slug}')
        self.loader._locations[slug] = {'type': 'ship', 'name': slug, 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = plan
        return self.builder.build({
            'view_type': 'ENCOUNTER',
            'location_slug': slug,
            'encounter_deck_id': deck_id,
            'encounter_room_visibility': visibility if visibility is not None else {},
        })

    def _map(self, plan, deck_id, visibility=None, slug='fixture'):
        return self._response(plan, deck_id, visibility, slug)['location_data']['map']

    # (a) coverage -----------------------------------------------------

    def test_coverage_every_deck_including_active_and_out_of_window(self):
        map_data = self._map(_six_deck_hull_plan(), 'd3')
        hulls = map_data['deck_hulls']
        self.assertEqual(sorted(h['id'] for h in hulls), ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'])
        # d6 is outside the +/-2 window of d3 and d3 is the active deck: both are listed.
        ghost_ids = {d['id'] for d in map_data['adjacent_decks']}
        self.assertNotIn('d6', ghost_ids)
        self.assertNotIn('d3', ghost_ids)
        self.assertIn('d6', {h['id'] for h in hulls})
        self.assertIn('d3', {h['id'] for h in hulls})

    def test_coverage_entries_are_five_key_allowlisted_in_authored_order(self):
        hulls = self._map(_six_deck_hull_plan(), 'd3')['deck_hulls']
        self.assertEqual([h['id'] for h in hulls], ['d4', 'd1', 'd6', 'd3', 'd5', 'd2'])
        for entry in hulls:
            self.assertTrue(set(entry) <= DECK_HULL_ENTRY_ALLOWED_KEYS, set(entry) - DECK_HULL_ENTRY_ALLOWED_KEYS)

    def test_coverage_authored_hulls_defaults_and_rotation(self):
        hulls = {h['id']: h for h in self._map(_six_deck_hull_plan(), 'd3')['deck_hulls']}
        self.assertEqual(hulls['d1']['hull'], {'polygon': [[0, 0], [1, 0], [1, 1], [0, 1]]})
        self.assertEqual(hulls['d6']['hull'], {'polygon': [[0, 0], [6, 0], [6, 6], [0, 6]]})
        for deck_id in ('d2', 'd3', 'd4', 'd5'):
            self.assertNotIn('hull', hulls[deck_id])
        self.assertEqual((hulls['d1']['unit_size'], hulls['d6']['unit_size']), (30, 30))
        self.assertEqual(hulls['d2']['unit_size'], 40)
        self.assertEqual(hulls['d2']['rotation'], 90)
        self.assertEqual(hulls['d3']['rotation'], 0)
        self.assertEqual(hulls['d4']['level'], 4)

    def test_coverage_three_deck_plan_active_middle_in_authored_order(self):
        hulls = self._map(_three_deck_plan(), 'middle')['deck_hulls']
        self.assertEqual([h['id'] for h in hulls], ['upper', 'lower', 'middle'])
        self.assertEqual(hulls[0]['hull'], {'polygons': [[[0, 0], [4, 0], [4, 4], [0, 4]]]})
        self.assertEqual((hulls[0]['unit_size'], hulls[0]['rotation']), (30, 90))

    def test_identical_for_every_active_deck(self):
        plan = _six_deck_hull_plan()
        expected = self._map(plan, 'd1')['deck_hulls']
        for n in range(2, 7):
            self.assertEqual(self._map(plan, f'd{n}')['deck_hulls'], expected, f'active d{n}')

    def test_identical_for_every_visibility_state(self):
        plan = _six_deck_hull_plan()
        expected = self._map(plan, 'd3', {})['deck_hulls']
        partial = {'d6_secret': False, 'u2': True}
        all_hidden = {r['id']: False for d in plan['decks'] for r in d['rooms']}
        self.assertEqual(self._map(plan, 'd3', partial)['deck_hulls'], expected)
        self.assertEqual(self._map(plan, 'd3', all_hidden)['deck_hulls'], expected)

    # presence / purity ---------------------------------------------------

    def test_absent_for_single_deck_location(self):
        solo = self._map(_deckplan(), 'main_deck', slug='solo')
        self.assertNotIn('adjacent_decks', solo)
        self.assertNotIn('deck_hulls', solo)

    def test_present_whenever_adjacent_decks_is_present(self):
        for plan, active in ((_three_deck_plan(), 'middle'), (_collision_plan(), 'b'), (_six_deck_hull_plan(), 'd6')):
            map_data = self._map(plan, active)
            self.assertIn('adjacent_decks', map_data)
            self.assertIn('deck_hulls', map_data)

    def test_repeatable_and_never_mutates_the_deckplan(self):
        import copy
        plan = _six_deck_hull_plan()
        before = copy.deepcopy(plan)
        first = self._map(plan, 'd3')['deck_hulls']
        second = self._map(plan, 'd3')['deck_hulls']
        self.assertEqual(first, second)
        self.assertEqual(plan, before)
        # The entries are copies: editing one never reaches the loader's deckplan.
        first[1]['hull']['polygon'].append([99, 99])
        self.assertEqual(plan, before)

    # (b) no hidden-room data ---------------------------------------------

    def _payload_text_without_current_deck(self, map_data):
        import json
        return json.dumps({k: v for k, v in map_data.items() if k != 'current_deck'})

    def test_no_hidden_room_data_for_out_of_window_deck(self):
        # d6 is outside the window of d3: deck_hulls is the only channel that could carry d6_secret.
        for visibility in ({'d6_secret': False}, {'d6_secret': True}, {}):
            map_data = self._map(_six_deck_hull_plan(), 'd3', visibility)
            text = self._payload_text_without_current_deck(map_data)
            for secret in DECK_HULL_SECRET_STRINGS[:5]:
                self.assertNotIn(secret, text, f'{secret} leaked with visibility {visibility}')

    def test_no_hidden_room_data_for_hidden_room_on_a_neighbour(self):
        map_data = self._map(_six_deck_hull_plan(), 'd3', {'d4_secret': False})
        text = self._payload_text_without_current_deck(map_data)
        for secret in DECK_HULL_SECRET_STRINGS[5:]:
            self.assertNotIn(secret, text, f'{secret} leaked')

    def test_entries_never_carry_rooms_and_keys_stay_within_the_five(self):
        hulls = self._map(_six_deck_hull_plan(), 'd3')['deck_hulls']
        union = set()
        for entry in hulls:
            self.assertNotIn('rooms', entry)
            union |= set(entry)
        self.assertTrue(union <= DECK_HULL_ENTRY_ALLOWED_KEYS, union - DECK_HULL_ENTRY_ALLOWED_KEYS)

    def test_planted_unknown_keys_are_stripped_key_by_key(self):
        plan = _six_deck_hull_plan()
        d1 = next(d for d in plan['decks'] if d['id'] == 'd1')
        d1['hull']['rooms'] = [{'id': 'planted_room'}]
        d1['hull']['secret'] = 'planted_secret'
        d1['name'] = 'Planted Name'
        d1['description'] = 'planted description'
        d1['doors'] = [{'id': 'planted_door'}]
        entry = next(h for h in self._map(plan, 'd3')['deck_hulls'] if h['id'] == 'd1')
        self.assertEqual(set(entry), {'id', 'level', 'unit_size', 'rotation', 'hull'})
        self.assertEqual(set(entry['hull']), {'polygon'})
        text = repr(entry)
        for planted in ('planted_room', 'planted_secret', 'Planted Name', 'planted description', 'planted_door'):
            self.assertNotIn(planted, text)

    # (c) existing fields unchanged ---------------------------------------

    def test_existing_map_keys_and_values_are_unchanged(self):
        from core.encounter_utils import build_adjacent_decks, normalize_deck_poi
        plan = _three_deck_plan()
        response = self._response(plan, 'middle')
        map_data = response['location_data']['map']
        self.assertEqual(
            set(map_data),
            {'is_multi_deck', 'manifest', 'current_deck', 'current_deck_id', 'adjacent_decks', 'deck_hulls'},
        )
        self.assertIs(map_data['is_multi_deck'], True)
        self.assertEqual(map_data['current_deck_id'], 'middle')
        middle = next(d for d in plan['decks'] if d['id'] == 'middle')
        self.assertEqual(map_data['current_deck'], normalize_deck_poi(middle))
        self.assertEqual(map_data['adjacent_decks'], build_adjacent_decks(plan['decks'], 'middle', {}))
        self.assertEqual(map_data['manifest']['hull'], plan['hull'])
        self.assertEqual(map_data['manifest']['total_decks'], 3)
        self.assertEqual(
            [d['id'] for d in map_data['manifest']['decks']], ['upper', 'lower', 'middle'])

    def test_collision_plan_keeps_colliding_room_ids_beside_deck_hulls(self):
        map_data = self._map(_collision_plan(), 'b')
        self.assertEqual(
            set(map_data),
            {'is_multi_deck', 'manifest', 'current_deck', 'current_deck_id',
             'adjacent_decks', 'colliding_room_ids', 'deck_hulls'},
        )
        self.assertEqual(map_data['colliding_room_ids'], ['shared'])

    def test_single_deck_map_keys_are_exactly_the_four_it_had(self):
        solo = self._map(_deckplan(), 'main_deck', slug='solo')
        self.assertEqual(set(solo), {'is_multi_deck', 'manifest', 'current_deck', 'current_deck_id'})

    def test_no_new_top_level_payload_key(self):
        response = self._response(_three_deck_plan(), 'middle')
        self.assertNotIn('deck_hulls', response)
        self.assertNotIn('deck_hulls', response['location_data'])
        self.assertEqual(
            set(response['location_data']['map']) - {'deck_hulls'},
            {'is_multi_deck', 'manifest', 'current_deck', 'current_deck_id', 'adjacent_decks'},
        )

    # malformed input / error path (T-35-22) ------------------------------

    def test_non_list_input_gives_empty_list(self):
        from core.encounter_utils import build_deck_hulls
        for bad in (None, 'decks', 5, {'id': 'a'}):
            self.assertEqual(build_deck_hulls(bad), [])

    def test_unusable_entries_are_skipped_and_usable_ones_kept(self):
        from core.encounter_utils import build_deck_hulls
        decks = [
            None, 'a string', 7,
            {'level': 1},
            {'id': 42, 'level': 2},
            {'id': 'bad_hull', 'level': 3, 'hull': 'not a dict'},
            {'id': 'odd_level', 'level': 'high'},
            {'id': 'good', 'level': 4, 'unit_size': 25, 'rotation': 180, 'hull': {'polygon': [[0, 0]]}},
        ]
        result = build_deck_hulls(decks)
        self.assertEqual([e['id'] for e in result], ['bad_hull', 'odd_level', 'good'])
        self.assertNotIn('hull', result[0])
        self.assertEqual(result[2], {
            'id': 'good', 'level': 4, 'unit_size': 25, 'rotation': 180, 'hull': {'polygon': [[0, 0]]},
        })

    def test_non_numeric_level_unit_size_and_rotation_fall_back_to_defaults(self):
        from core.encounter_utils import build_deck_hulls
        decks = [
            {'id': 'dict_level', 'level': {'secret': 'gm only'}, 'unit_size': ['x'], 'rotation': {'a': 1}},
            {'id': 'bool_and_null', 'level': True, 'unit_size': True, 'rotation': None},
            {'id': 'non_finite', 'level': float('nan'), 'unit_size': float('inf'), 'rotation': 'ninety'},
            {'id': 'valid', 'level': 3, 'unit_size': 12.5, 'rotation': -90},
        ]
        result = build_deck_hulls(decks)
        for entry in result[:3]:
            self.assertEqual((entry['level'], entry['unit_size'], entry['rotation']), (1, 40, 0))
        self.assertEqual((result[3]['level'], result[3]['unit_size'], result[3]['rotation']), (3, 12.5, -90))

    def test_decks_without_rooms_still_count_toward_the_union(self):
        from core.encounter_utils import build_deck_hulls
        result = build_deck_hulls([{'id': 'bare', 'hull': {'polygon': [[0, 0], [1, 1]]}}])
        self.assertEqual(result, [{
            'id': 'bare', 'level': 1, 'unit_size': 40, 'rotation': 0, 'hull': {'polygon': [[0, 0], [1, 1]]},
        }])

    def test_unexpected_error_logs_one_warning_and_returns_empty(self):
        from unittest import mock
        from core.encounter_utils import build_deck_hulls
        with mock.patch('core.encounter_utils.ghost_hull', side_effect=TypeError('boom')):
            with self.assertLogs('core.encounter_utils', level='WARNING') as logs:
                result = build_deck_hulls([{'id': 'a', 'hull': {'polygon': []}}])
        self.assertEqual(result, [])
        self.assertEqual(len(logs.records), 1)

    def test_builder_error_never_breaks_the_payload(self):
        from unittest import mock
        import core.encounter_utils as utils
        real = utils.ghost_hull

        def explode_on_marked_hull(hull):
            if isinstance(hull, dict) and hull.get('boom'):
                raise TypeError('boom')
            return real(hull)

        plan = _three_deck_plan()
        # The marked deck is the ACTIVE one, so the ghost builder never reads its hull.
        next(d for d in plan['decks'] if d['id'] == 'middle')['hull'] = {'polygon': [[0, 0]], 'boom': True}
        with mock.patch('core.encounter_utils.ghost_hull', side_effect=explode_on_marked_hull):
            with self.assertLogs('core.encounter_utils', level='WARNING'):
                map_data = self._map(plan, 'middle')
        self.assertIn('adjacent_decks', map_data)
        self.assertNotIn('deck_hulls', map_data)
        self.assertEqual(map_data['current_deck_id'], 'middle')


# ----------------------------------------------------------------------
# Phase 36 (ladder and elevator shafts): ghost stops and hidden-room withholding
# ----------------------------------------------------------------------

# The player wire shape of one ghost stop (D-13): exactly these three keys. The client
# Test C1 of the renderer suite mounts the same literal, so both halves share one shape.
MAIN_LADDER_GHOST_STOP = {'shaft': 'main_ladder', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}
GHOST_STOP_KEYS = {'shaft', 'icon', 'position'}


def _ladder_room(room_id, shaft='main_ladder', position=None, **extra):
    """A 4 by 4 room holding one room-level ladder POI that carries `shaft`."""
    poi = {'icon': 'ladder', 'shaft': shaft, 'position': dict(position or {'x': 2, 'y': 2})}
    poi.update(extra)
    return {'id': room_id, 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}], 'poi': [poi]}


def _shaft_plan(**poi_extra):
    """Two decks (lower = default, level 1; upper, level 2), one aligned main_ladder stop on each."""
    return {
        'name': 'Shaft Ship', 'total_decks': 2, 'hull': None,
        'decks': [
            {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': True,
             'rooms': [_ladder_room('lo_room')]},
            {'id': 'upper', 'name': 'Upper', 'level': 2,
             'rooms': [_ladder_room('up_room', **poi_extra)]},
        ],
    }


def _three_shaft_plan():
    """Three decks, one aligned main_ladder stop on each; lower is the default deck."""
    return {
        'name': 'Shaft Ship', 'total_decks': 3, 'hull': None,
        'decks': [
            {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': True, 'rooms': [_ladder_room('lo_room')]},
            {'id': 'middle', 'name': 'Middle', 'level': 2, 'rooms': [_ladder_room('mid_room')]},
            {'id': 'upper', 'name': 'Upper', 'level': 3, 'rooms': [_ladder_room('up_room')]},
        ],
    }


class _ShaftPayloadCase(TestCase):
    """Shared harness: install a deckplan on the fake loader and build the ENCOUNTER payload."""

    def setUp(self):
        self.loader = FakeLoader(data_dir=Path('/nonexistent'))
        self.builder = PayloadBuilder(self.loader)

    def _response(self, plan, deck_id, visibility=None, slug='fixture'):
        loc_dir = Path(f'/fake/{slug}')
        self.loader._locations[slug] = {'type': 'ship', 'name': slug, 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = plan
        return self.builder.build({
            'view_type': 'ENCOUNTER',
            'location_slug': slug,
            'encounter_deck_id': deck_id,
            'encounter_room_visibility': visibility if visibility is not None else {},
        })

    def _map(self, plan, deck_id, visibility=None, slug='fixture'):
        return self._response(plan, deck_id, visibility, slug)['location_data']['map']

    def _ghosts(self, plan, deck_id, visibility=None):
        return {d['id']: d for d in self._map(plan, deck_id, visibility).get('adjacent_decks', [])}


class GhostShaftPoiTests(_ShaftPayloadCase):
    """adjacent_decks[].poi: allowlisted ladder and elevator stops, fog-filtered (D-01, D-13, T-36-01, T-36-02)."""

    def test_authored_shaft_reaches_the_active_deck_and_the_neighbour_as_a_ghost_stop(self):
        # Test S1 (tracer, server half)
        map_data = self._map(_shaft_plan(), 'lower')
        flagged = [p for p in map_data['current_deck']['poi'] if p.get('shaft') == 'main_ladder']
        self.assertEqual(len(flagged), 1)
        self.assertEqual(map_data['adjacent_decks'][0].get('poi'), [MAIN_LADDER_GHOST_STOP])

    def test_a_poi_without_shaft_keeps_its_exact_key_set(self):
        # Test S2
        deck = {'id': 'd', 'rooms': [{
            'id': 'r', 'rects': [{'x': 0, 'y': 0, 'w': 2, 'h': 2}],
            'poi': [{'icon': 'terminal', 'label': 'Console'}],
        }]}
        entry = normalize_deck_poi(deck)['poi'][0]
        self.assertEqual(set(entry), {'id', 'type', 'room', 'position', 'name', 'icon', 'status', 'description'})
        self.assertNotIn('shaft', entry)

    def test_ghost_rooms_still_never_carry_poi_and_the_deck_key_set_is_pinned(self):
        # Test S3: `poi` joined the allowed ghost DECK keys; ghost ROOMS stay geometry only.
        for ghost in self._ghosts(_shaft_plan(), 'lower').values():
            self.assertTrue(set(ghost) <= GHOST_DECK_KEYS, set(ghost) - GHOST_DECK_KEYS)
            self.assertIn('poi', ghost)
            for room in ghost['rooms']:
                self.assertNotIn('poi', room)

    def test_a_hidden_stop_of_a_revealed_shaft_is_sent_as_geometry_only(self):
        # Test P1 (T-36-01, D-13 amendment 2026-11-24): the shaft has revealed stops on lower and upper,
        # so the whole shaft is sent and the hidden middle end rides as exactly {shaft, icon, position}.
        plan = _three_shaft_plan()
        hidden = self._ghosts(plan, 'lower', {'mid_room': False})
        self.assertEqual(hidden['middle'].get('poi'), [MAIN_LADDER_GHOST_STOP])
        self.assertEqual(set(hidden['middle']['poi'][0]), GHOST_STOP_KEYS)
        self.assertNotIn('mid_room', json.dumps(hidden['middle']))
        self.assertEqual(hidden['upper'].get('poi'), [MAIN_LADDER_GHOST_STOP])
        for label, visibility in (('empty map', {}), ('explicit True', {'mid_room': True}),
                                  ('key absent', {'unrelated_room': False})):
            with self.subTest(label):
                ghosts = self._ghosts(plan, 'lower', visibility)
                self.assertEqual(ghosts['middle'].get('poi'), [MAIN_LADDER_GHOST_STOP])
                self.assertEqual(ghosts['upper'].get('poi'), [MAIN_LADDER_GHOST_STOP])

    def test_a_shaft_with_no_revealed_stop_sends_nothing_and_changes_no_byte(self):
        # Test P1b (T-36-25): every room hidden, so no stop is revealed and the shaft is not sent at all.
        plan = _three_shaft_plan()
        everything = {'lo_room': False, 'mid_room': False, 'up_room': False}
        response = self._response(plan, 'lower', everything)
        for ghost in response['location_data']['map']['adjacent_decks']:
            self.assertNotIn('poi', ghost)
        self.assertNotIn('hidden_shaft_stops', response['location_data']['map'])
        deleted = copy.deepcopy(plan)
        for deck in deleted['decks']:
            deck['rooms'][0]['poi'] = []
        self.assertEqual(response, self._response(deleted, 'lower', everything))

    def test_one_revealed_stop_sends_the_whole_shaft(self):
        # Test P1c: only the active deck's own stop is revealed; both hidden ghost ends are still sent.
        ghosts = self._ghosts(_three_shaft_plan(), 'lower', {'mid_room': False, 'up_room': False})
        self.assertEqual(ghosts['middle'].get('poi'), [MAIN_LADDER_GHOST_STOP])
        self.assertEqual(ghosts['upper'].get('poi'), [MAIN_LADDER_GHOST_STOP])

    def test_a_ghost_stop_has_exactly_shaft_icon_and_position(self):
        # Test P3 (T-36-02): authored extras never reach a player.
        plan = _shaft_plan(
            id='secret_poi_id', label='Secret Label', name='Secret Name', description='Secret Description',
            status='secret_status', type='objective', room='up_room', zzz_probe='secret_probe',
        )
        stops = self._ghosts(plan, 'lower')['upper'].get('poi') or []
        self.assertEqual(len(stops), 1)
        self.assertEqual(set(stops[0]), GHOST_STOP_KEYS)
        for secret in ('secret_poi_id', 'Secret Label', 'Secret Name', 'Secret Description',
                       'secret_status', 'objective', 'secret_probe'):
            self.assertNotIn(secret, json.dumps(stops))


def _hidden_stop_plan():
    """Active deck `lower` holds a hidden-able room `hid` with a shaft stop no other stop shares."""
    hid = _ladder_room('hid', shaft='secret_lift', position={'x': 1, 'y': 1})
    hid['poi'].append({'icon': 'terminal', 'label': 'Console'})
    return {
        'name': 'Fog Ship', 'total_decks': 2, 'hull': None,
        'decks': [
            {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': True,
             'rooms': [hid, {'id': 'open', 'rects': [{'x': 4, 'y': 0, 'w': 4, 'h': 4}]}]},
            {'id': 'upper', 'name': 'Upper', 'level': 2, 'rooms': [_room('up_plain')]},
        ],
    }


class ActiveDeckShaftFogTests(_ShaftPayloadCase):
    """current_deck never carries a shaft-bearing POI of a hidden room (D-13, T-36-18); D-17 stays deferred."""

    def _hid_room(self, map_data):
        return next(r for r in map_data['current_deck']['rooms'] if r['id'] == 'hid')

    def test_a_hidden_active_stop_is_withheld_everywhere_in_the_payload(self):
        # Test A1
        response = self._response(_hidden_stop_plan(), 'lower', {'hid': False})
        map_data = response['location_data']['map']
        self.assertEqual(
            [p for p in map_data['current_deck']['poi'] if p.get('shaft') is not None and p.get('room') == 'hid'], [])
        self.assertEqual([p for p in self._hid_room(map_data).get('poi', []) if p.get('shaft') is not None], [])
        self.assertNotIn('secret_lift', json.dumps(response))

    def test_a_revealed_active_stop_is_kept_unchanged(self):
        # Test A2
        deck = _hidden_stop_plan()['decks'][0]
        expected = normalize_deck_poi(deck)
        for label, visibility in (('empty map', {}), ('explicit True', {'hid': True}),
                                  ('key absent', {'open': False})):
            with self.subTest(label):
                map_data = self._map(_hidden_stop_plan(), 'lower', visibility)
                kept = [p for p in map_data['current_deck']['poi'] if p.get('shaft') == 'secret_lift']
                self.assertEqual(len(kept), 1)
                self.assertEqual(map_data['current_deck'], expected)
                self.assertEqual(self._hid_room(map_data)['poi'], deck['rooms'][0]['poi'])

    def test_other_hidden_room_pois_are_withheld_too_phase_39_d_r4(self):
        # Test A3: Phase 35 D-17 deferred this; Phase 39 D-R4 withholds every POI of a hidden room.
        deck = _hidden_stop_plan()['decks'][0]
        unfiltered = normalize_deck_poi(deck)
        terminal = next(p for p in unfiltered['poi'] if p['icon'] == 'terminal')
        map_data = self._map(_hidden_stop_plan(), 'lower', {'hid': False})
        self.assertNotIn(terminal, map_data['current_deck']['poi'])
        self.assertEqual(self._hid_room(map_data)['poi'], [])

    def test_the_filter_is_copy_on_write_and_handles_top_level_pois(self):
        # Test A4
        plan = _hidden_stop_plan()
        plan['decks'][0]['poi'] = [
            {'id': 'top_secret', 'type': 'item', 'room': 'hid', 'icon': 'ladder', 'shaft': 'top_secret_lift',
             'position': {'x': 1, 'y': 1}, 'name': 'Top Secret'},
            {'id': 'top_open', 'type': 'item', 'icon': 'ladder', 'shaft': 'top_open_lift',
             'position': {'x': 6, 'y': 1}, 'name': 'Top Open'},
        ]
        before = copy.deepcopy(plan)
        response = self._response(plan, 'lower', {'hid': False})
        self.assertEqual(plan, before)
        pois = response['location_data']['map']['current_deck']['poi']
        self.assertNotIn('top_secret', [p.get('id') for p in pois])
        self.assertIn('top_open', [p.get('id') for p in pois])
        self.assertNotIn('top_secret_lift', json.dumps(response))

    def _secret_lift_plan(self, upper_x=1, upper_y=1):
        """`lower` (active) hides `hid` with `secret_lift`; `upper` holds the revealed partner stop."""
        plan = _hidden_stop_plan()
        plan['decks'][1]['rooms'] = [_ladder_room('up_secret', shaft='secret_lift', position={'x': upper_x, 'y': upper_y})]
        return plan

    def test_a_hidden_active_end_of_a_drawn_shaft_travels_as_geometry_in_hidden_shaft_stops(self):
        # Test A5 (T-36-18, D-13 wire for the active deck 2026-11-28)
        response = self._response(self._secret_lift_plan(), 'lower', {'hid': False})
        map_data = response['location_data']['map']
        self.assertEqual(map_data['hidden_shaft_stops'], [
            {'shaft': 'secret_lift', 'icon': 'ladder', 'position': {'x': 1, 'y': 1}}])
        for entry in map_data['hidden_shaft_stops']:
            self.assertEqual(set(entry), set(GHOST_POI_KEYS))
        self.assertNotIn('hid', json.dumps(map_data['hidden_shaft_stops']))
        self.assertEqual(
            [p for p in map_data['current_deck']['poi'] if p.get('shaft') is not None and p.get('room') == 'hid'], [])
        self.assertEqual([p for p in self._hid_room(map_data).get('poi', []) if p.get('shaft') is not None], [])

    def test_hidden_shaft_stops_is_absent_unless_a_drawn_shaft_has_a_hidden_active_end(self):
        # Test A6
        def stops(plan, visibility):
            return self._map(plan, 'lower', visibility).get('hidden_shaft_stops')

        self.assertIsNone(stops(self._secret_lift_plan(), {}))  # no hidden stop
        self.assertIsNone(stops(_hidden_stop_plan(), {'hid': False}))  # the shaft has no revealed stop (A1 plan)
        self.assertIsNone(stops(self._secret_lift_plan(9, 9), {'hid': False}))  # the shaft is invalid
        single = {'name': 'One', 'total_decks': 1, 'hull': None, 'decks': [
            {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': True, 'rooms': [
                _ladder_room('hid', shaft='secret_lift', position={'x': 1, 'y': 1})]}]}
        self.assertIsNone(stops(single, {'hid': False}))  # single deck location
        colliding = self._secret_lift_plan()
        colliding['decks'][1]['rooms'].append(_room('hid'))  # the id `hid` is shared with the upper deck
        colliding['decks'].append({'id': 'top', 'name': 'Top', 'level': 3, 'rooms': [
            _ladder_room('top_secret', shaft='secret_lift', position={'x': 1, 'y': 1})]})
        self.assertIsNone(stops(colliding, {'hid': False}))  # a hidden colliding stop never travels
        two = _hidden_stop_plan()
        two['decks'][0]['rooms'] = [
            _ladder_room('hid_b', shaft='b_lift', position={'x': 1, 'y': 1}),
            _ladder_room('hid_a', shaft='a_lift', position={'x': 5, 'y': 1}),
        ]
        two['decks'][1]['rooms'] = [
            _ladder_room('up_b', shaft='b_lift', position={'x': 1, 'y': 1}),
            _ladder_room('up_a', shaft='a_lift', position={'x': 5, 'y': 1}),
        ]
        sent = stops(two, {'hid_b': False, 'hid_a': False})
        self.assertEqual([s['shaft'] for s in sent], ['a_lift', 'b_lift'])  # sorted by shaft id

    def test_the_ship_deck_fields_stay_strict_while_hidden_shaft_stops_carries_the_geometry(self):
        # Test A7 (T-36-20): the encounter location is the campaign ship; the ship-deck rule is unchanged.
        plan = self._secret_lift_plan()
        response = _ship_encounter_response(self, plan, 'lower', {'hid': False})
        self.assertEqual(response['location_data']['map']['hidden_shaft_stops'], [
            {'shaft': 'secret_lift', 'icon': 'ladder', 'position': {'x': 1, 'y': 1}}])
        for deck in (response['ship_deck_data']['current_deck'], response['ship_deck_all_decks']['lower']):
            self.assertEqual([p for p in deck['poi'] if p.get('shaft') is not None and p.get('room') == 'hid'], [])
            self.assertEqual([p for p in self._hid_room({'current_deck': deck}).get('poi', [])
                              if p.get('shaft') is not None], [])


# ----------------------------------------------------------------------
# Phase 36 (task 3): the ship-deck fields never carry a hidden-room shaft stop
# ----------------------------------------------------------------------

def _ship_plan():
    """The campaign ship deckplan: `hid` (shaft stop plus a plain terminal) and `open` on lower, `up` on upper."""
    hid = _ladder_room('hid', shaft='secret_lift', position={'x': 1, 'y': 1})
    hid['poi'].append({'icon': 'terminal', 'label': 'Console'})
    open_room = _ladder_room('open', shaft='open_lift', position={'x': 5, 'y': 1})
    open_room['rects'] = [{'x': 4, 'y': 0, 'w': 4, 'h': 4}]
    return {
        'name': 'Ship', 'total_decks': 2, 'hull': None,
        'decks': [
            {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': True, 'rooms': [hid, open_room]},
            {'id': 'upper', 'name': 'Upper', 'level': 2,
             'rooms': [_ladder_room('up', shaft='open_lift', position={'x': 5, 'y': 1})]},
        ],
    }


def _loader_with_ship_deck(test_case, ship_plan, ship_slug='', locations=None):
    """A FakeLoader whose data dir holds `campaign/ship` (removed on cleanup) with `ship_plan` as its deckplan."""
    data_dir = Path(tempfile.mkdtemp())
    test_case.addCleanup(shutil.rmtree, data_dir, True)
    ship_dir = data_dir / 'campaign' / 'ship'
    ship_dir.mkdir(parents=True)
    return FakeLoader(
        data_dir=data_dir,
        deckplans={str(ship_dir): ship_plan},
        locations=locations,
        ship_status={'slug': ship_slug} if ship_slug else None,
    )


SHIP_FIELDS = ('ship_deck_data', 'ship_deck_total_decks', 'ship_deck_all_decks')


class ShipDeckShaftFogTests(TestCase):
    """ship_deck_data / ship_deck_all_decks: hidden-room shaft stops withheld per request (D-13, T-36-20)."""

    SHIP = 'uscss_test'
    HIDDEN = {'hid': False}

    def _builder(self, ship_slug=SHIP, locations=None):
        self.loader = _loader_with_ship_deck(self, _ship_plan(), ship_slug, locations)
        return PayloadBuilder(self.loader)

    def _bridge(self, owner=SHIP, visibility=None):
        state = {'view_type': 'BRIDGE', 'encounter_room_visibility': visibility if visibility is not None else {}}
        if owner:
            state['encounter_visibility_owner_slug'] = owner
        return state

    @staticmethod
    def _ship_fields(response):
        return {key: response[key] for key in SHIP_FIELDS}

    @staticmethod
    def _hid_room(deck):
        return next(r for r in deck['rooms'] if r['id'] == 'hid')

    def test_hidden_ship_stop_is_withheld_from_the_whole_response(self):
        # Test H1 (T-36-20)
        response = self._builder().build(self._bridge(visibility=self.HIDDEN))
        self.assertNotIn('secret_lift', json.dumps(response))
        current = response['ship_deck_data']['current_deck']
        lower = response['ship_deck_all_decks']['lower']
        for deck in (current, lower):
            self.assertEqual([p for p in deck['poi'] if p.get('shaft') is not None and p.get('room') == 'hid'], [])
            self.assertEqual([p for p in self._hid_room(deck)['poi'] if p.get('shaft') is not None], [])
        self.assertIn('open_lift', [p.get('shaft') for p in current['poi']])
        self.assertIn('open_lift', [p.get('shaft') for p in response['ship_deck_all_decks']['upper']['poi']])

    def test_encounter_on_the_ship_filters_both_paths_consistently(self):
        # Test H2: accepted consequence 2 of the D-13 amendment (the hid stop is absent from the ship data).
        builder = self._builder(locations={self.SHIP: {'type': 'ship', 'name': 'Morrigan', 'directory': None}})
        ship_dir = self.loader.data_dir / 'campaign' / 'ship'
        self.loader._locations[self.SHIP]['directory'] = str(ship_dir)
        response = builder.build({
            'view_type': 'ENCOUNTER', 'location_slug': self.SHIP, 'encounter_deck_id': 'lower',
            'encounter_room_visibility': self.HIDDEN,
        })
        self.assertIn('location_data', response)
        self.assertNotIn('secret_lift', json.dumps(response))
        map_pois = response['location_data']['map']['current_deck']['poi']
        ship_pois = response['ship_deck_data']['current_deck']['poi']
        self.assertIn('open_lift', [p.get('shaft') for p in map_pois])
        self.assertIn('open_lift', [p.get('shaft') for p in ship_pois])

    def test_revealed_rooms_keep_every_poi_and_a_hidden_rooms_pois_are_withheld(self):
        # Test H3: states the Phase 39 D-R4 contract (G-1), superseding the Phase 36 pin that left plain POIs untouched.
        baseline = self._ship_fields(self._builder().build(self._bridge()))
        self.assertIn('secret_lift', json.dumps(baseline))
        for label, visibility in (('empty map', {}), ('explicit True', {'hid': True}),
                                  ('map without hid', {'nowhere': False})):
            with self.subTest(label):
                response = self._builder().build(self._bridge(visibility=visibility))
                self.assertEqual(self._ship_fields(response), baseline)
        response = self._builder().build(self._bridge(visibility=self.HIDDEN))
        base_decks = (baseline['ship_deck_data']['current_deck'], baseline['ship_deck_all_decks']['lower'])
        for deck, base in zip((response['ship_deck_data']['current_deck'], response['ship_deck_all_decks']['lower']),
                              base_decks):
            self.assertEqual([p for p in deck['poi'] if p.get('room') == 'hid'], [])
            self.assertEqual(self._hid_room(deck)['poi'], [])
            self.assertFalse(any(p.get('icon') == 'terminal' for p in deck['poi']))
            self.assertEqual([p for p in deck['poi'] if p.get('room') == 'open'],
                             [p for p in base['poi'] if p.get('room') == 'open'])
            open_room = next(r for r in deck['rooms'] if r['id'] == 'open')
            self.assertEqual(open_room['poi'], next(r for r in base['rooms'] if r['id'] == 'open')['poi'])

    def test_the_cached_ship_deck_is_never_mutated(self):
        # Test H4
        builder = self._builder()
        builder.build(self._bridge())
        snapshot = copy.deepcopy(builder._get_ship_deck())
        builder.build(self._bridge(visibility=self.HIDDEN))
        self.assertEqual(builder._get_ship_deck(), snapshot)
        again = builder.build(self._bridge())
        self.assertIn('secret_lift', json.dumps(self._ship_fields(again)))

    def test_owner_rule_decides_whether_the_map_applies_to_the_ship(self):
        # Test H5: the map applies when it belongs to the ship or its owner is unknown (fail closed).
        ship, other = self.SHIP, 'demeter'
        withheld = [
            ('bridge view, owner is the ship', ship, self._bridge(ship, self.HIDDEN)),
            ('encounter at the ship', ship, {'view_type': 'ENCOUNTER', 'location_slug': ship,
                                            'encounter_visibility_owner_slug': ship,
                                            'encounter_room_visibility': self.HIDDEN}),
            ('owner unknown', ship, self._bridge(None, self.HIDDEN)),
            ('ship slug unknown', '', self._bridge(other, self.HIDDEN)),
            ('encounter at the ship, view marker elsewhere', ship, {
                'view_type': 'ENCOUNTER', 'location_slug': ship, 'encounter_view_location_slug': other,
                'encounter_visibility_owner_slug': ship, 'encounter_room_visibility': self.HIDDEN}),
            ('encounter at a deckless location while the map is still the ship\'s', ship, {
                'view_type': 'ENCOUNTER', 'location_slug': other, 'encounter_view_location_slug': other,
                'encounter_visibility_owner_slug': ship, 'encounter_room_visibility': self.HIDDEN}),
            ('encounter elsewhere, owner unknown', ship, {
                'view_type': 'ENCOUNTER', 'location_slug': other, 'encounter_view_location_slug': other,
                'encounter_room_visibility': self.HIDDEN}),
        ]
        kept = [
            ('encounter at another location', ship, {'view_type': 'ENCOUNTER', 'location_slug': other,
                                                     'encounter_visibility_owner_slug': other,
                                                     'encounter_room_visibility': self.HIDDEN}),
            ('bridge view, owner elsewhere', ship, self._bridge(other, self.HIDDEN)),
        ]
        for label, ship_slug, state in withheld:
            with self.subTest('withheld: ' + label):
                response = self._builder(ship_slug).build(state)
                self.assertNotIn('secret_lift', json.dumps(self._ship_fields(response)))
        for label, ship_slug, state in kept:
            with self.subTest('kept: ' + label):
                response = self._builder(ship_slug).build(state)
                open_state = {**state, 'encounter_room_visibility': {}}
                baseline = self._builder(ship_slug).build(open_state)
                self.assertEqual(self._ship_fields(response), self._ship_fields(baseline))
                self.assertIn('secret_lift', json.dumps(self._ship_fields(response)))

    def test_hostile_owner_values_fail_closed(self):
        # Test O10 (T-36-22)
        ship, visibility = self.SHIP, self.HIDDEN
        for bad in (None, 5, ['uscss_test'], {}, ''):
            with self.subTest(owner=bad):
                state = {'encounter_visibility_owner_slug': bad}
                self.assertEqual(ship_deck_visibility(state, ship, visibility), visibility)
        self.assertEqual(ship_deck_visibility({}, ship, visibility), visibility)
        self.assertEqual(ship_deck_visibility({'encounter_visibility_owner_slug': ship}, ship, visibility), visibility)
        self.assertEqual(ship_deck_visibility({'encounter_visibility_owner_slug': 'demeter'}, ship, visibility), {})
        self.assertEqual(
            ship_deck_visibility({'encounter_visibility_owner_slug': 'demeter'}, '', visibility), visibility)

    def test_ship_slug_is_cached_and_a_failing_read_fails_closed(self):
        # Test H6
        builder = self._builder()
        calls = {'n': 0}
        original = self.loader.load_ship_status

        def counting():
            calls['n'] += 1
            return original()

        self.loader.load_ship_status = counting
        state = self._bridge(visibility=self.HIDDEN)
        builder.build(state)
        builder.build(state)
        self.assertEqual(calls['n'], 1)
        builder.invalidate_stable_cache()
        builder.build(state)
        self.assertEqual(calls['n'], 2)

        failing = self._builder()

        def explode():
            raise OSError('ship.yaml unreadable')

        failing.build(self._bridge())  # warm the deck cache so only the slug read is under test
        self.loader.load_ship_status = explode
        failing.invalidate_stable_cache()
        with self.assertLogs('core.payload_builder', level='WARNING'):
            response = failing.build(self._bridge(visibility=self.HIDDEN))
        self.assertNotIn('secret_lift', json.dumps(self._ship_fields(response)))


# ----------------------------------------------------------------------
# Phase 41 plan 01 (D-08): ship_deck_data.model_settings, per request, never in the TTL cache
# ----------------------------------------------------------------------

class ShipDeckModelSettingsTests(TestCase):
    """The BRIDGE and STATUS payload carries the ship centre and the viewer-filtered accents (SURF-01, SURF-02)."""

    SHIP = 'uscss_test'

    def _builder(self, accents=None):
        self.loader = _loader_with_ship_deck(self, _ship_plan(), self.SHIP)
        self.ship_dir = self.loader.data_dir / 'campaign' / 'ship'
        if accents is not None:
            self._write_model_yaml(accents)
        return PayloadBuilder(self.loader)

    def _write_model_yaml(self, accents):
        (self.ship_dir / 'model.yaml').write_text(yaml.safe_dump({'accents': accents}), encoding='utf-8')

    def _bridge(self, visibility=None, owner=SHIP):
        state = {'view_type': 'BRIDGE', 'encounter_room_visibility': visibility if visibility is not None else {}}
        if owner:
            state['encounter_visibility_owner_slug'] = owner
        return state

    def test_the_bridge_payload_carries_the_ship_centre_and_no_accents_without_a_model_yaml(self):
        # Test 1
        builder = self._builder()
        response = builder.build(self._bridge())
        settings = response['ship_deck_data']['model_settings']
        self.assertEqual(settings['grid_center'], grid_center_for(_ship_plan()))
        self.assertEqual(len(settings['grid_center']), 2)
        self.assertTrue(all(isinstance(v, float) and math.isfinite(v) for v in settings['grid_center']))
        self.assertEqual(settings['accents'], {})

    def test_an_empty_visibility_map_returns_every_authored_accent(self):
        # Test 2
        builder = self._builder({'hid': 'hazard', 'open': 'amber'})
        settings = builder.build(self._bridge())['ship_deck_data']['model_settings']
        self.assertEqual(settings['accents'], {'hid': 'hazard', 'open': 'amber'})

    def test_ship_deck_all_decks_stays_a_dict_of_decks_with_no_model_settings(self):
        # Test 3
        builder = self._builder({'hid': 'hazard'})
        response = builder.build(self._bridge())
        self.assertEqual(set(response['ship_deck_all_decks']), {'lower', 'upper'})
        for deck in response['ship_deck_all_decks'].values():
            self.assertNotIn('model_settings', deck)
        self.assertNotIn('model_settings', response['ship_deck_all_decks'])
        self.assertEqual(response['ship_deck_total_decks'], 2)

    def test_accents_of_rooms_the_fog_hides_are_removed_for_the_owning_ship(self):
        # Test A (T-41-01)
        builder = self._builder({'hid': 'hazard', 'open': 'amber'})
        settings = builder.build(self._bridge({'hid': False}))['ship_deck_data']['model_settings']
        self.assertEqual(settings['accents'], {'open': 'amber'})
        self.assertNotIn('hid', json.dumps(settings))

    def test_no_accent_is_removed_when_the_fog_map_belongs_to_another_location(self):
        # Test B: the owner rule gives an empty fog map, exactly like the ship-deck POIs.
        builder = self._builder({'hid': 'hazard', 'open': 'amber'})
        settings = builder.build(self._bridge({'hid': False}, owner='demeter'))['ship_deck_data']['model_settings']
        self.assertEqual(settings['accents'], {'hid': 'hazard', 'open': 'amber'})

    def test_back_to_back_requests_never_share_accents_or_touch_the_cached_deck(self):
        # Test C (T-41-02)
        builder = self._builder({'hid': 'hazard', 'open': 'amber'})
        hidden = builder.build(self._bridge({'hid': False}))
        revealed = builder.build(self._bridge())
        hidden_again = builder.build(self._bridge({'hid': False}))
        self.assertEqual(hidden['ship_deck_data']['model_settings']['accents'], {'open': 'amber'})
        self.assertEqual(revealed['ship_deck_data']['model_settings']['accents'], {'hid': 'hazard', 'open': 'amber'})
        self.assertEqual(hidden_again['ship_deck_data']['model_settings']['accents'], {'open': 'amber'})
        # the earlier response is not rewritten by the later request
        self.assertEqual(hidden['ship_deck_data']['model_settings']['accents'], {'open': 'amber'})
        self.assertIsNot(hidden['ship_deck_data']['model_settings'], revealed['ship_deck_data']['model_settings'])
        self.assertNotIn('model_settings', builder._get_ship_deck()['ship_deck_data'])
        self.assertEqual(set(builder._get_ship_deck()), set(SHIP_FIELDS))
        self.assertEqual(builder._get_ship_model_settings()['accents'], {'hid': 'hazard', 'open': 'amber'})

    def test_a_model_yaml_read_failure_never_fails_the_payload(self):
        # Test D (T-41-03)
        builder = self._builder({'hid': 'hazard'})
        with mock.patch('core.payload_builder.read_model_settings', side_effect=OSError('disk gone')):
            with self.assertLogs('core.payload_builder', level='WARNING') as logs:
                response = builder.build(self._bridge())
        self.assertEqual(len(logs.records), 1)
        self.assertEqual(response['ship_deck_data']['model_settings'],
                         {'grid_center': grid_center_for(_ship_plan()), 'accents': {}})
        self.assertEqual(set(response['ship_deck_all_decks']), {'lower', 'upper'})

    def test_the_raw_settings_are_cached_until_the_cache_is_invalidated(self):
        # Test E
        builder = self._builder({'hid': 'hazard'})
        self.assertEqual(builder.build(self._bridge())['ship_deck_data']['model_settings']['accents'],
                         {'hid': 'hazard'})
        self._write_model_yaml({'open': 'amber'})
        self.assertEqual(builder.build(self._bridge())['ship_deck_data']['model_settings']['accents'],
                         {'hid': 'hazard'})
        builder.invalidate_stable_cache()
        self.assertEqual(builder.build(self._bridge())['ship_deck_data']['model_settings']['accents'],
                         {'open': 'amber'})


# ----------------------------------------------------------------------
# Phase 36 plan 03: revealed-stops gate and shaft_continuations (D-07, D-13)
# ----------------------------------------------------------------------

def _stop(shaft='S', x=2, y=2, icon='ladder', **extra):
    """One room-level ladder POI entry carrying `shaft` at an explicit position."""
    poi = {'icon': icon, 'shaft': shaft, 'position': {'x': x, 'y': y}}
    poi.update(extra)
    return poi


def _stack_plan(stops=None, n=6, default=3, extra_rooms=None, hidden_rooms=False, deck_poi=None):
    """
    `n` decks d1..dN (levels 1..N), deck dI holding room rI (4 by 4) and, with `hidden_rooms`, a second
    room hI. `stops` maps a deck number (room rI) or a `(deck number, room id)` pair to a list of POI
    entries placed in that room; `extra_rooms` maps a deck number to extra plain room ids; `deck_poi`
    maps a deck number to authored deck-level POI entries. `default` is the default deck number.
    """
    decks = []
    for i in range(1, n + 1):
        rooms = [{'id': f'r{i}', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}], 'poi': []}]
        if hidden_rooms:
            rooms.append({'id': f'h{i}', 'rects': [{'x': 10, 'y': 0, 'w': 4, 'h': 4}], 'poi': []})
        for room_id in (extra_rooms or {}).get(i, []):
            rooms.append({'id': room_id, 'rects': [{'x': 20, 'y': 0, 'w': 1, 'h': 1}], 'poi': []})
        deck = {'id': f'd{i}', 'name': f'D{i}', 'level': i, 'default': i == default, 'rooms': rooms}
        if deck_poi and i in deck_poi:
            deck['poi'] = copy.deepcopy(deck_poi[i])
        decks.append(deck)
    for key, entries in (stops or {}).items():
        deck_no, room_id = key if isinstance(key, tuple) else (key, f'r{key}')
        room = next(r for r in decks[deck_no - 1]['rooms'] if r['id'] == room_id)
        room['poi'].extend(copy.deepcopy(entries))
    return {'name': 'Stack', 'total_decks': n, 'hull': None, 'decks': decks}


def _loc_stops(shaft, decks, x=2, y=2):
    """`{deck number: [stop]}` for one aligned stop of `shaft` on each listed deck number."""
    return {d: [_stop(shaft, x, y)] for d in decks}


def _merge_stops(*groups):
    merged = {}
    for group in groups:
        for key, entries in group.items():
            merged.setdefault(key, []).extend(entries)
    return merged


def _ship_encounter_response(test_case, plan, active, visibility, slug=ShipDeckShaftFogTests.SHIP):
    """
    The whole ENCOUNTER response at the campaign ship, where `plan` is BOTH the location deckplan and the
    ship deckplan (the ship slug equals the location slug, so the owner rule applies the visibility map to
    the ship-deck fields). Each call uses a fresh builder; the data directory is reused across calls on the
    same test case so that two responses compare equal byte for byte.
    """
    loader = getattr(test_case, '_ship_loader', None)
    if loader is None:
        loader = test_case._ship_loader = _loader_with_ship_deck(test_case, plan, slug)
    ship_dir = loader.data_dir / 'campaign' / 'ship'
    loader._deckplans[str(ship_dir)] = copy.deepcopy(plan)
    loader._locations[slug] = {'type': 'ship', 'name': 'Morrigan', 'directory': str(ship_dir)}
    return copy.deepcopy(PayloadBuilder(loader).build({
        'view_type': 'ENCOUNTER', 'location_slug': slug, 'encounter_deck_id': active,
        'encounter_room_visibility': copy.deepcopy(visibility),
    }))


class ShaftContinuationPayloadTests(_ShaftPayloadCase):
    """
    location_data.map.shaft_continuations and the revealed-stops gate (D-07, D-13, T-36-06, T-36-19).

    A shaft is drawable for a player when it is valid among the REVEALED stops, so a hidden stop of any
    authoring shape can never suppress, alter or disclose anything the player receives.
    """

    def setUp(self):
        super().setUp()
        reset_shaft_warnings()

    def _continuations(self, plan, active, visibility=None):
        return self._map(plan, active, visibility).get('shaft_continuations')

    def _stop_decks(self, plan, active, visibility=None):
        """`{deck id: [shaft ids sent on its ghost]}` for the ghosts that carry a poi key."""
        return {
            deck_id: [s['shaft'] for s in ghost['poi']]
            for deck_id, ghost in self._ghosts(plan, active, visibility).items() if 'poi' in ghost
        }

    def test_a_revealed_stop_beyond_the_top_of_the_window_signals_up(self):
        # Test W1
        plan = _stack_plan(_loc_stops('S', [3, 4, 6]))
        map_data = self._map(plan, 'd3')
        self.assertEqual(map_data['shaft_continuations'], [{'shaft': 'S', 'direction': 'up'}])

    def test_no_continuation_when_the_far_stop_is_inside_the_window(self):
        # Test W2
        map_data = self._map(_stack_plan(_loc_stops('S', [3, 4, 6])), 'd4')
        self.assertNotIn('shaft_continuations', map_data)

    def test_a_revealed_stop_beyond_the_bottom_of_the_window_signals_down(self):
        # Test W3
        plan = _stack_plan(_loc_stops('T', [1, 4, 5]))
        self.assertEqual(self._continuations(plan, 'd5'), [{'shaft': 'T', 'direction': 'down'}])

    def test_no_entry_without_two_stops_in_the_window(self):
        # Test W4
        plan = _stack_plan(_loc_stops('U', [1, 2]))
        self.assertIsNone(self._continuations(plan, 'd5'))

    def test_a_hidden_beyond_stop_of_a_revealed_shaft_still_counts(self):
        # Test W5 (T-36-06, D-13 amendment): S is revealed by d3 and d4, so the hidden d6 stop counts too.
        plan = _stack_plan(_loc_stops('S', [3, 4, 6]))
        response = self._response(plan, 'd3', {'r6': False})
        self.assertEqual(response['location_data']['map']['shaft_continuations'], [{'shaft': 'S', 'direction': 'up'}])
        self.assertNotIn('"r6"', json.dumps(response['location_data']))  # d6 is outside the window
        self.assertEqual(self._continuations(plan, 'd3', {'r6': True}), [{'shaft': 'S', 'direction': 'up'}])

    def test_a_hidden_in_window_stop_of_a_revealed_shaft_is_sent_as_geometry(self):
        # Test W6 (T-36-06, D-13 amendment)
        plan = _stack_plan(_loc_stops('S', [3, 4, 6]))
        visibility = {'r4': False}
        self.assertEqual(self._continuations(plan, 'd3', visibility), [{'shaft': 'S', 'direction': 'up'}])
        stops = self._ghosts(plan, 'd3', visibility)['d4']['poi']
        self.assertEqual(stops, [{'shaft': 'S', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}])
        self.assertEqual(set(stops[0]), set(GHOST_POI_KEYS))

    def test_a_colliding_beyond_stop_counts_as_absent(self):
        # Test W7 (D-22)
        plan = _stack_plan(_loc_stops('S', [3, 4, 6]), extra_rooms={1: ['r6']})
        self.assertIsNone(self._continuations(plan, 'd3'))

    def test_a_shaft_misaligned_among_the_revealed_stops_is_not_sent_at_all(self):
        # Test W8
        stops = _merge_stops(_loc_stops('S', [3, 4]), {6: [_stop('S', 9, 9)]})
        plan = _stack_plan(stops)
        map_data = self._map(plan, 'd3')
        self.assertNotIn('shaft_continuations', map_data)
        self.assertEqual(self._stop_decks(plan, 'd3'), {})

    def test_a_hidden_misaligned_stop_invalidates_a_revealed_shaft_and_never_an_unrevealed_one(self):
        """
        Test W12 (T-36-19, T-36-20, T-36-25): validity is judged over ALL stops of a shaft that has a
        revealed stop, exactly as the GM sees it, so a hidden misaligned d6 stop makes S undrawable for
        players too. A hidden misaligned stop of a shaft with NO revealed stop changes no byte of the whole
        response (ship_deck_data and ship_deck_all_decks included, not only location_data.map).
        """
        stops = _merge_stops(_loc_stops('S', [3, 4]), {6: [_stop('S', 9, 9)]})
        with_stop = _ship_encounter_response(self, _stack_plan(stops), 'd3', {'r6': False})
        self.assertEqual(self._sent_stops(with_stop), {})
        self.assertNotIn('shaft_continuations', with_stop['location_data']['map'])
        self.assertNotIn('hidden_shaft_stops', with_stop['location_data']['map'])

        unrevealed = _merge_stops(_loc_stops('S', [4]), {6: [_stop('S', 9, 9)]})
        plan, visibility = _stack_plan(unrevealed), {'r4': False, 'r6': False}
        with_stop = _ship_encounter_response(self, plan, 'd3', visibility)
        self.assertEqual(self._sent_stops(with_stop), {})
        deleted = copy.deepcopy(plan)
        deleted['decks'][3]['rooms'][0]['poi'] = []
        deleted['decks'][5]['rooms'][0]['poi'] = []
        self.assertEqual(with_stop, _ship_encounter_response(self, deleted, 'd3', visibility))

    @staticmethod
    def _sent_stops(response):
        return {
            ghost['id']: [s['shaft'] for s in ghost['poi']]
            for ghost in response['location_data']['map'].get('adjacent_decks', []) if 'poi' in ghost
        }

    def test_a_hidden_stop_of_any_authoring_shape_follows_the_rule_on_the_whole_response(self):
        """
        Test W13 (T-36-19, T-36-20): six hidden-stop variants, each placed once on a ghost deck inside the
        window and once on the active deck (in a hidden room of its own). A stop that makes a revealed shaft
        invalid sends the shaft to nobody; a stop that is the only partner of one revealed stop makes the
        shaft valid and is sent as three keys; a non-stop (numeric shaft value) changes no byte. In every
        variant the `ship_deck_*` fields equal those of the deleted-stop response (the ship rule is unchanged).
        """
        elevator = _stop('S', 2, 2, icon='elevator')
        variants = {
            'misaligned': ('room', _stop('S', 9, 9), 'pair', 'invalid'),
            'deck-level entry with a room and no position': (
                'deck', {'id': 'deck_level', 'type': 'item', 'icon': 'ladder', 'shaft': 'S'}, 'pair', 'invalid'),
            'second stop on a deck that has a revealed one': ('room', _stop('S', 2, 2), 'pair', 'invalid'),
            'elevator icon on a ladder shaft': ('room', elevator, 'pair', 'invalid'),
            'only partner of one revealed stop': ('room', _stop('S', 2, 2), 'lone', 'sent'),
            'numeric shaft value': ('room', _stop(7, 2, 2), 'pair', 'ignored'),
        }
        for name, (where, entry, base, expected) in variants.items():
            for placement, hidden_deck, revealed in (('ghost deck', 4, 3), ('active deck', 3, 4)):
                with self.subTest(f'{name} / {placement}'):
                    hidden_room = f'h{hidden_deck}'
                    revealed_stops = _loc_stops('S', [3, 4] if base == 'pair' else [revealed])

                    def plan_with(include):
                        kwargs = {}
                        stops = copy.deepcopy(revealed_stops)
                        if where == 'room':
                            stops[(hidden_deck, hidden_room)] = [copy.deepcopy(entry)] if include else []
                        else:
                            kwargs['deck_poi'] = {hidden_deck: [dict(entry, room=hidden_room)] if include else []}
                        return _stack_plan(stops, hidden_rooms=True, **kwargs)

                    visibility = {hidden_room: False}
                    with_stop = _ship_encounter_response(self, plan_with(True), 'd3', visibility)
                    deleted = _ship_encounter_response(self, plan_with(False), 'd3', visibility)
                    for field in SHIP_FIELDS:
                        self.assertEqual(with_stop[field], deleted[field])
                    map_data = with_stop['location_data']['map']
                    if expected == 'ignored':
                        self.assertEqual(with_stop, deleted)
                    elif expected == 'invalid':
                        self.assertEqual(self._sent_stops(with_stop), {})
                        self.assertNotIn('hidden_shaft_stops', map_data)
                        self.assertNotIn('shaft_continuations', map_data)
                    else:
                        self.assertEqual(self._sent_stops(with_stop), {'d4': ['S']})
                        for ghost in map_data['adjacent_decks']:
                            for stop in ghost.get('poi', []):
                                self.assertEqual(set(stop), set(GHOST_POI_KEYS))
                        if placement == 'active deck':
                            self.assertEqual(map_data['hidden_shaft_stops'], [
                                {'shaft': 'S', 'icon': 'ladder', 'position': {'x': 2, 'y': 2}}])
                        else:
                            self.assertNotIn('hidden_shaft_stops', map_data)

    def test_a_misaligned_stop_in_a_colliding_room_does_not_suppress_the_revealed_pair(self):
        # Test W14 (D-22)
        stops = _merge_stops(_loc_stops('S', [3, 4]), {(5, 'shared'): [_stop('S', 9, 9)]})
        plan = _stack_plan(stops, extra_rooms={1: ['shared'], 5: ['shared']})
        self.assertEqual(self._stop_decks(plan, 'd3'), {'d4': ['S']})
        self.assertIsNone(self._continuations(plan, 'd3'))

    def test_entries_are_sorted_have_exactly_two_keys_and_never_name_a_room(self):
        # Test W9
        stops = _merge_stops(_loc_stops('B', [4, 5, 8]), _loc_stops('A', [1, 4, 5, 8]))
        plan = _stack_plan(stops, n=8)
        map_data = self._map(plan, 'd4')
        self.assertEqual(map_data['shaft_continuations'], [
            {'shaft': 'A', 'direction': 'down'}, {'shaft': 'A', 'direction': 'up'},
            {'shaft': 'B', 'direction': 'up'},
        ])
        for entry in map_data['shaft_continuations']:
            self.assertEqual(set(entry), {'shaft', 'direction'})
        self.assertNotIn('"room"', json.dumps(map_data['adjacent_decks']))

    def test_the_key_is_absent_for_a_single_deck_location(self):
        # Test W9 (single deck)
        plan = _stack_plan({1: [_stop('S')]}, n=1, default=1)
        map_data = self._map(plan, 'd1')
        self.assertNotIn('adjacent_decks', map_data)
        self.assertNotIn('shaft_continuations', map_data)

    def test_a_malformed_neighbour_loses_only_its_own_poi_and_warns_once(self):
        # Test W11 (T-36-08, the 36-01 pin P5)
        plan = _stack_plan(_loc_stops('S', [3, 4, 5]))
        plan['decks'][3]['rooms'][0]['rects'] = [{'y': 0, 'w': 4, 'h': 4}]  # a rect without x
        with self.assertLogs('core.encounter_shafts', level='WARNING') as first:
            ghosts = self._ghosts(plan, 'd3')
        self.assertNotIn('poi', ghosts['d4'])
        self.assertEqual([s['shaft'] for s in ghosts['d5']['poi']], ['S'])
        self.assertEqual(len([r for r in first.records if 'd4' in r.getMessage()]), 1)
        with self.assertNoLogs('core.encounter_shafts', level='WARNING'):
            self._ghosts(plan, 'd3')


# ----------------------------------------------------------------------
# Phase 36 plan 14: shaft_sizes on the player wire (D-23, D-13)
# ----------------------------------------------------------------------

class _RealLoaderFake(FakeLoader):
    """A FakeLoader whose `load_deckplan` is the REAL DataLoader reading a temporary directory."""

    def __init__(self, data_dir, real):
        super().__init__(data_dir=data_dir)
        self._real = real

    def load_deckplan(self, directory):
        return self._real.load_deckplan(directory)


class ShaftSizesTracerTests(TestCase):
    """Test Z1 (the tracer): a `shafts:` entry in a real deckplan.yaml reaches the player payload."""

    def test_an_authored_shaft_size_flows_from_the_yaml_file_to_the_player_wire(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp, True)

        def deck(deck_id, level, default):
            return {
                'id': deck_id, 'name': deck_id, 'level': level, 'default': default,
                'rooms': [{
                    'id': f'{deck_id}_room', 'rects': [{'x': 0, 'y': 0, 'w': 30, 'h': 20}],
                    'poi': [{'icon': 'ladder', 'shaft': 'cargo_lift', 'position': {'x': 15, 'y': 8}}],
                }],
            }

        with open(Path(tmp) / 'deckplan.yaml', 'w', encoding='utf-8') as fh:
            yaml.safe_dump({
                'shafts': {'cargo_lift': {'size': {'w': 3, 'h': 2}}},
                'decks': [deck('lower', 1, True), deck('upper', 2, False)],
            }, fh)
        real = DataLoader(tmp)
        self.assertEqual(real.load_deckplan(tmp)['shafts'], {'cargo_lift': {'size': {'w': 3, 'h': 2}}})
        loader = _RealLoaderFake(Path(tmp), real)
        loader._locations['fixture'] = {'type': 'ship', 'name': 'fixture', 'directory': tmp}
        response = PayloadBuilder(loader).build({
            'view_type': 'ENCOUNTER', 'location_slug': 'fixture', 'encounter_deck_id': 'lower',
            'encounter_room_visibility': {},
        })
        self.assertEqual(response['location_data']['map']['shaft_sizes'], {'cargo_lift': {'w': 3, 'h': 2}})


def _fog_poi(poi_id, label, status=None, description=None, icon='terminal'):
    entry = {'id': poi_id, 'icon': icon, 'label': label}
    if status:
        entry['status'] = status
    if description:
        entry['description'] = description
    return entry


class ShipDeckRoomPoiFogTracerTests(TestCase):
    """Test T1 (the G-1 tracer): a hidden ship room's POI never reaches the ship-deck fields, from deckplan.yaml on."""

    SHIP = 'uscss_trace'

    def test_a_hidden_room_poi_is_absent_from_the_serialised_payload_built_from_a_real_deckplan_yaml(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp, True)
        ship_dir = Path(tmp) / 'campaign' / 'ship'
        ship_dir.mkdir(parents=True)

        def room(room_id, x, poi):
            return {'id': room_id, 'rects': [{'x': x, 'y': 0, 'w': 4, 'h': 4}], 'poi': poi}

        with open(ship_dir / 'deckplan.yaml', 'w', encoding='utf-8') as fh:
            yaml.safe_dump({'decks': [
                {'id': 'main', 'name': 'Main', 'level': 1, 'default': True, 'rooms': [
                    room('bridge', 0, [_fog_poi('poi_open_console', 'Open Console', 'online', 'Visible Description')]),
                    room('vault', 5, [_fog_poi('poi_secret_safe', 'Secret Safe', 'vault_sealed',
                                               'Hidden Vault Description', icon='marker')]),
                ]},
                {'id': 'aft', 'name': 'Aft', 'level': 2, 'rooms': [
                    room('hold', 0, [_fog_poi('poi_hold_crate', 'Hold Crate')]),
                ]},
            ]}, fh)
        loader = _RealLoaderFake(Path(tmp), DataLoader(tmp))
        loader._ship_status = {'slug': self.SHIP}
        response = PayloadBuilder(loader).build({
            'view_type': 'BRIDGE', 'encounter_room_visibility': {'vault': False, 'hold': False},
            'encounter_visibility_owner_slug': self.SHIP,
        })
        serialised = json.dumps(response)
        for secret in ('poi_secret_safe', 'Secret Safe', 'vault_sealed', 'Hidden Vault Description',
                       'poi_hold_crate', 'Hold Crate'):
            self.assertNotIn(secret, serialised)
        current = response['ship_deck_data']['current_deck']
        self.assertEqual(
            [(p['id'], p['name'], p['status'], p['description']) for p in current['poi']],
            [('poi_open_console', 'Open Console', 'online', 'Visible Description')])
        for deck in (current, response['ship_deck_all_decks']['main']):
            self.assertEqual(next(r for r in deck['rooms'] if r['id'] == 'vault')['poi'], [])
        self.assertEqual(response['ship_deck_all_decks']['aft']['poi'], [])


class ShaftSizesPayloadTests(_ShaftPayloadCase):
    """Test Z2: `shaft_sizes` names only drawable, shown shafts with a usable non-default size (T-36-32, T-36-34)."""

    SIZE = {'size': {'w': 3, 'h': 2}}

    def setUp(self):
        super().setUp()
        reset_shaft_warnings()

    def _sizes(self, shafts, stops=None, active='d3', visibility=None, **plan_kwargs):
        plan = _stack_plan(stops if stops is not None else _loc_stops('S', [3, 4]), **plan_kwargs)
        if shafts is not None:
            plan['shafts'] = shafts
        return self._map(plan, active, visibility).get('shaft_sizes')

    def test_a_shaft_with_a_stop_in_the_window_lists_its_size(self):
        self.assertEqual(self._sizes({'S': self.SIZE}), {'S': {'w': 3, 'h': 2}})

    def test_the_cap_is_inclusive_and_rectangles_and_floats_pass(self):
        for label, size, expected in (
            ('cap', {'w': 20, 'h': 20}, {'w': 20, 'h': 20}),
            ('thin', {'w': 20, 'h': 0.5}, {'w': 20, 'h': 0.5}),
            ('float', {'w': 2.5, 'h': 1}, {'w': 2.5, 'h': 1}),
        ):
            with self.subTest(label):
                self.assertEqual(self._sizes({'S': {'size': size}}), {'S': expected})

    def test_a_shaft_whose_stops_all_lie_outside_the_window_is_absent(self):
        stops = _merge_stops(_loc_stops('S', [1, 2]), _loc_stops('T', [7, 8]))
        shafts = {'S': self.SIZE, 'T': self.SIZE}
        # active d4 sends d2..d6: S has a stop on d2 (in), T has none in d2..d6.
        self.assertEqual(self._sizes(shafts, stops, active='d4', n=8), {'S': {'w': 3, 'h': 2}})
        # active d5 sends d3..d7: S has no stop in the window, T has d7.
        self.assertEqual(self._sizes(shafts, stops, active='d5', n=8), {'T': {'w': 3, 'h': 2}})
        # active d1 sends d1..d3: neither shaft has a stop there.
        self.assertIsNone(self._sizes({'T': self.SIZE}, _loc_stops('T', [6, 7]), active='d1', n=8))

    def test_a_shaft_with_no_revealed_stop_is_absent_but_one_revealed_stop_lists_it(self):
        stops = {(3, 'h3'): [_stop('S')], (4, 'h4'): [_stop('S')]}
        both_hidden = {'h3': False, 'h4': False}
        self.assertIsNone(self._sizes({'S': self.SIZE}, stops, visibility=both_hidden, hidden_rooms=True))
        only_active_hidden = {'h3': False}
        self.assertEqual(
            self._sizes({'S': self.SIZE}, {(3, 'h3'): [_stop('S')], 4: [_stop('S')]},
                        visibility=only_active_hidden, hidden_rooms=True),
            {'S': {'w': 3, 'h': 2}})

    def test_a_default_unusable_or_stopless_entry_is_omitted(self):
        for label, entry in (
            ('1 by 1', {'size': {'w': 1, 'h': 1}}),
            ('1.0 by 1.0', {'size': {'w': 1.0, 'h': 1.0}}),
            ('zero', {'size': {'w': 0, 'h': 2}}),
            ('negative', {'size': {'w': -1, 'h': 2}}),
            ('nan', {'size': {'w': float('nan'), 'h': 2}}),
            ('infinity', {'size': {'w': float('inf'), 'h': 2}}),
            ('huge int', {'size': {'w': 10 ** 400, 'h': 2}}),
            ('boolean', {'size': {'w': True, 'h': 2}}),
            ('string', {'size': {'w': '3', 'h': 2}}),
            ('null', {'size': {'w': None, 'h': 2}}),
            ('over the cap', {'size': {'w': 20.0001, 'h': 2}}),
            ('missing h', {'size': {'w': 3}}),
            ('missing w', {'size': {'h': 3}}),
            ('missing size', {}),
            ('size is a list', {'size': [3, 2]}),
            ('size is a string', {'size': '3x2'}),
            ('entry is a list', [3, 2]),
            ('entry is a string', '3x2'),
            ('entry is null', None),
        ):
            with self.subTest(label):
                self.assertIsNone(self._sizes({'S': entry}))
        self.assertIsNone(self._sizes({'ghost_only': self.SIZE}))

    def test_a_good_entry_survives_next_to_a_bad_one(self):
        stops = _merge_stops(_loc_stops('S', [3, 4]), _loc_stops('T', [3, 4], x=9))
        self.assertEqual(
            self._sizes({'S': {'size': {'w': 0, 'h': 2}}, 'T': self.SIZE}, stops),
            {'T': {'w': 3, 'h': 2}})

    def test_extra_keys_are_ignored_and_every_entry_has_exactly_w_and_h(self):
        entry = {'size': {'w': 3, 'h': 2, 'depth': 9, 'zzz_probe': 'secret'}, 'label': 'secret_label'}
        sizes = self._sizes({'S': entry})
        self.assertEqual(sizes, {'S': {'w': 3, 'h': 2}})
        self.assertEqual(set(sizes['S']), {'w', 'h'})
        self.assertNotIn('secret', json.dumps(sizes))

    def test_a_hostile_block_gives_no_key_and_no_exception(self):
        for label, block in (
            ('list', [{'S': self.SIZE}]),
            ('string', 'S'),
            ('number', 7),
            ('null', None),
            ('empty', {}),
            ('empty id', {'': self.SIZE}),
            ('non-string key', {7: self.SIZE, None: self.SIZE, ('a', 'b'): self.SIZE}),
            ('nested lists', {'S': {'size': {'w': [[[3]]], 'h': [2]}}}),
            ('huge ints', {'S': {'size': {'w': 10 ** 9999, 'h': -10 ** 9999}}}),
        ):
            with self.subTest(label):
                self.assertIsNone(self._sizes(block))

    def test_the_key_is_absent_without_a_block_and_for_a_single_deck_location(self):
        self.assertIsNone(self._sizes(None))
        plan = _stack_plan({1: [_stop('S')]}, n=1, default=1)
        plan['shafts'] = {'S': self.SIZE}
        self.assertNotIn('shaft_sizes', self._map(plan, 'd1'))

    def test_an_invalid_shaft_is_absent(self):
        stops = {3: [_stop('S', 2, 2)], 4: [_stop('S', 9, 9)]}  # misaligned
        self.assertIsNone(self._sizes({'S': self.SIZE}, stops))

    def test_the_ship_deck_fields_never_carry_the_key(self):
        plan = _stack_plan(_loc_stops('S', [3, 4]))
        plan['shafts'] = {'S': self.SIZE}
        response = _ship_encounter_response(self, plan, 'd3', {})
        self.assertEqual(response['location_data']['map']['shaft_sizes'], {'S': {'w': 3, 'h': 2}})
        for field in SHIP_FIELDS:
            self.assertNotIn('shaft_sizes', json.dumps(response[field]))


def _fog_plan():
    """One deck: `bridge` (revealed) and `vault` (hidden) each hold a room-level POI, plus a vents list."""
    return {
        'name': 'Fog Ship', 'total_decks': 1, 'hull': None,
        'decks': [{
            'id': 'main', 'name': 'Main', 'level': 1, 'default': True,
            'rooms': [
                {'id': 'bridge', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}],
                 'poi': [{'icon': 'terminal', 'label': 'Open Console', 'status': 'online',
                          'description': 'Visible Description'}]},
                {'id': 'vault', 'rects': [{'x': 5, 'y': 0, 'w': 4, 'h': 4}],
                 'poi': [{'icon': 'safe', 'label': 'Secret Safe', 'status': 'locked',
                          'description': 'Hidden Description'}]},
            ],
            'vents': [{'id': 'v1', 'points': [{'x': 1, 'y': 1}, {'x': 2, 'y': 1}]}],
        }],
    }


class HiddenRoomPoiAndVentFogTests(_ShaftPayloadCase):
    """The player current_deck never carries a hidden room's POI or hidden vents (D-R1, D-R4, T-39-03, T-39-04)."""

    def _deck(self, state=None, plan=None):
        loc_dir = Path('/fake/fixture')
        self.loader._locations['fixture'] = {'type': 'ship', 'name': 'fixture', 'directory': str(loc_dir)}
        self.loader._deckplans[str(loc_dir)] = plan if plan is not None else _fog_plan()
        payload = {'view_type': 'ENCOUNTER', 'location_slug': 'fixture', 'encounter_deck_id': 'main'}
        payload.update(state or {})
        self.response = self.builder.build(payload)
        return self.response['location_data']['map']['current_deck']

    def test_a_hidden_room_poi_is_absent_from_the_flat_list_and_a_revealed_one_is_kept(self):
        deck = self._deck({'encounter_room_visibility': {'vault': False}})
        by_room = {p['room']: p for p in deck['poi']}
        self.assertNotIn('vault', by_room)
        self.assertEqual(by_room['bridge']['name'], 'Open Console')
        self.assertEqual(by_room['bridge']['status'], 'online')
        self.assertEqual(by_room['bridge']['description'], 'Visible Description')

    def test_the_hidden_room_poi_text_appears_nowhere_in_the_payload(self):
        deck = self._deck({'encounter_room_visibility': {'vault': False}})
        vault = next(r for r in deck['rooms'] if r['id'] == 'vault')
        self.assertEqual(vault.get('poi', []), [])
        serialised = json.dumps(self.response)
        for secret in ('Secret Safe', 'Hidden Description', 'locked'):
            self.assertNotIn(secret, serialised)
        self.assertIn('Open Console', serialised)

    def test_an_empty_or_missing_visibility_map_keeps_every_poi(self):
        for label, state in (('empty map', {'encounter_room_visibility': {}}), ('missing key', {}),
                             ('explicit True', {'encounter_room_visibility': {'vault': True}}),
                             ('other room hidden', {'encounter_room_visibility': {'bridge': False}})):
            with self.subTest(label):
                deck = self._deck(state)
                rooms = {p['room'] for p in deck['poi']}
                if label == 'other room hidden':
                    self.assertEqual(rooms, {'vault'})
                else:
                    self.assertEqual(rooms, {'bridge', 'vault'})

    def test_vents_are_absent_while_hidden_and_equal_the_authored_list_while_revealed(self):
        for label, state in (('absent', {}), ('false', {'encounter_vents_visible': False}),
                             ('truthy non-bool', {'encounter_vents_visible': 'yes'})):
            with self.subTest(label):
                self.assertNotIn('vents', self._deck(state))
        self.assertEqual(self._deck({'encounter_vents_visible': True})['vents'], _fog_plan()['decks'][0]['vents'])

    def test_the_loader_deck_is_never_mutated(self):
        plan = _fog_plan()
        before = copy.deepcopy(plan)
        self._deck({'encounter_room_visibility': {'vault': False}}, plan)
        self.assertEqual(plan, before)
        self.assertEqual(plan['decks'][0]['rooms'][1]['poi'][0]['label'], 'Secret Safe')
        self.assertEqual(plan['decks'][0]['vents'], before['decks'][0]['vents'])

    def test_the_helpers_never_raise_and_return_malformed_input_unchanged(self):
        deck = {'id': 'd', 'poi': [{'room': 'vault', 'name': 'X'}]}
        for label, bad_deck, visibility in (
                ('non-dict deck', ['not', 'a', 'deck'], {'vault': False}),
                ('None deck', None, {'vault': False}),
                ('non-dict visibility', deck, ['vault']),
                ('empty visibility', deck, {}),
        ):
            with self.subTest(label):
                self.assertIs(withhold_hidden_room_pois(bad_deck, visibility), bad_deck)
        for bad_deck in (None, 'x', 7, ['v']):
            with self.subTest(vents=bad_deck):
                self.assertIs(withhold_hidden_vents(bad_deck, False), bad_deck)
        no_rooms = {'id': 'd', 'poi': [{'room': 'vault', 'name': 'X'}]}
        self.assertEqual(withhold_hidden_room_pois(no_rooms, {'vault': False})['poi'], [])
        self.assertIs(withhold_hidden_vents({'id': 'd', 'vents': [1]}, True)['vents'][0], 1)

    def test_malformed_poi_entries_are_kept(self):
        deck = {'id': 'd', 'poi': ['junk', {'room': 7, 'name': 'Numeric'}, {'name': 'Roomless'},
                                   {'room': ['vault'], 'name': 'Unhashable'}, {'room': 'vault', 'name': 'Gone'}],
                'rooms': ['junk', {'id': ['x'], 'poi': [{'label': 'k'}]}, {'id': 'vault', 'poi': [{'label': 'Gone'}]}]}
        result = withhold_hidden_room_pois(deck, {'vault': False})
        self.assertEqual([p if isinstance(p, str) else p['name'] for p in result['poi']],
                         ['junk', 'Numeric', 'Roomless', 'Unhashable'])
        self.assertEqual(result['rooms'][0], 'junk')
        self.assertEqual(result['rooms'][1]['poi'], [{'label': 'k'}])
        self.assertEqual(result['rooms'][2]['poi'], [])
        self.assertEqual(len(deck['poi']), 5)
        self.assertEqual(deck['rooms'][2]['poi'], [{'label': 'Gone'}])

    def test_a_hidden_shaft_poi_is_still_absent_and_the_shaft_keys_are_unchanged(self):
        # T-36-18 stays: the shaft stop is withheld and its geometry still rides in hidden_shaft_stops.
        hidden = {'hid': False}
        plan = self._secret_lift()
        without_terminal = copy.deepcopy(plan)
        without_terminal['decks'][0]['rooms'][0]['poi'] = [
            p for p in without_terminal['decks'][0]['rooms'][0]['poi'] if p.get('icon') != 'terminal']
        map_data = self._map(plan, 'lower', hidden)
        self.assertEqual(
            [p for p in map_data['current_deck']['poi'] if p.get('shaft') is not None and p.get('room') == 'hid'], [])
        self.assertEqual(map_data['hidden_shaft_stops'],
                         [{'shaft': 'secret_lift', 'icon': 'ladder', 'position': {'x': 1, 'y': 1}}])
        other = self._map(without_terminal, 'lower', hidden)
        for key in ('adjacent_decks', 'shaft_continuations', 'hidden_shaft_stops'):
            self.assertEqual(json.dumps(map_data.get(key), sort_keys=True), json.dumps(other.get(key), sort_keys=True))

    def _secret_lift(self):
        plan = _hidden_stop_plan()
        plan['decks'][1]['rooms'] = [_ladder_room('up_secret', shaft='secret_lift', position={'x': 1, 'y': 1})]
        return plan


# ----------------------------------------------------------------------
# Phase 39 plan 16 (G-1): the ship-deck fields share the active deck's fog
# ----------------------------------------------------------------------

def _ship_fog_plan():
    """
    Two decks. `lower` (default): `bridge` (revealed) and `vault` (hidden) each with one room-level POI.
    `upper`: `lounge` (revealed) and `armory` (hidden). Each deck authors a vents list with a distinct id.
    """
    def room(room_id, x, poi):
        return {'id': room_id, 'rects': [{'x': x, 'y': 0, 'w': 4, 'h': 4}], 'poi': [poi]}

    def poi(poi_id, label, status=None, description=None, icon='terminal'):
        entry = {'id': poi_id, 'icon': icon, 'label': label}
        if status:
            entry['status'] = status
        if description:
            entry['description'] = description
        return entry

    return {
        'name': 'Fog Ship', 'total_decks': 2, 'hull': None,
        'decks': [
            {'id': 'lower', 'name': 'Lower', 'level': 1, 'default': True,
             'rooms': [
                 room('bridge', 0, poi('poi_open_console', 'Open Console', 'online', 'Visible Description')),
                 room('vault', 5, poi('poi_secret_safe', 'Secret Safe', 'vault_sealed', 'Hidden Vault Description',
                                      icon='marker')),
             ],
             'vents': [{'id': 'vent_lower', 'points': [{'x': 1, 'y': 1}, {'x': 2, 'y': 1}]}]},
            {'id': 'upper', 'name': 'Upper', 'level': 2,
             'rooms': [
                 room('lounge', 0, poi('poi_lounge_bar', 'Lounge Bar')),
                 room('armory', 5, poi('poi_armory_rack', 'Hidden Armory Rack', 'armory_sealed',
                                       'Hidden Armory Description', icon='marker')),
             ],
             'vents': [{'id': 'vent_upper', 'points': [{'x': 3, 'y': 3}, {'x': 4, 'y': 3}]}]},
        ],
    }


class ShipDeckHiddenRoomFogTests(TestCase):
    """No hidden-room POI and no hidden vents on any payload field, ship-deck fields included (G-1, T-39-34, T-39-35)."""

    SHIP = 'uscss_fog'
    OTHER = 'demeter'
    HIDDEN = {'vault': False, 'armory': False}
    HIDDEN_STRINGS = ('poi_secret_safe', 'Secret Safe', 'vault_sealed', 'Hidden Vault Description',
                      'poi_armory_rack', 'Hidden Armory Rack', 'armory_sealed', 'Hidden Armory Description')
    ABSENT = object()  # the key is left out of the state altogether

    def _builder(self, ship_slug=SHIP, encounter=False):
        locations = {self.SHIP: {'type': 'ship', 'name': 'Morrigan', 'directory': None}} if encounter else None
        loader = _loader_with_ship_deck(self, _ship_fog_plan(), ship_slug, locations)
        if encounter:
            loader._locations[self.SHIP]['directory'] = str(loader.data_dir / 'campaign' / 'ship')
        return PayloadBuilder(loader)

    def _state(self, visibility=None, owner=SHIP, flag=ABSENT, encounter=False):
        state = {'view_type': 'ENCOUNTER' if encounter else 'BRIDGE',
                 'encounter_room_visibility': dict(self.HIDDEN if visibility is None else visibility)}
        if encounter:
            state.update({'location_slug': self.SHIP, 'encounter_deck_id': 'lower'})
        if owner:
            state['encounter_visibility_owner_slug'] = owner
        if flag is not self.ABSENT:
            state['encounter_vents_visible'] = flag
        return state

    @staticmethod
    def _decks(response):
        """Every ship-deck field deck, labelled."""
        decks = {'current_deck': response['ship_deck_data']['current_deck']}
        decks.update({'all:' + key: deck for key, deck in response['ship_deck_all_decks'].items()})
        return decks

    @staticmethod
    def _poi_ids(deck):
        return [entry['id'] for entry in deck['poi']]

    def test_no_hidden_room_poi_text_or_id_appears_anywhere_in_a_bridge_payload(self):
        response = self._builder().build(self._state(flag=True))
        serialised = json.dumps(response)
        for secret in self.HIDDEN_STRINGS:
            self.assertNotIn(secret, serialised)
        self.assertEqual(self._poi_ids(response['ship_deck_data']['current_deck']), ['poi_open_console'])
        self.assertEqual(self._poi_ids(response['ship_deck_all_decks']['lower']), ['poi_open_console'])
        self.assertEqual(self._poi_ids(response['ship_deck_all_decks']['upper']), ['poi_lounge_bar'])

    def test_an_encounter_at_the_ship_withholds_the_hidden_poi_from_every_field(self):
        response = self._builder(encounter=True).build(self._state(encounter=True, flag=True))
        self.assertIn('location_data', response)
        serialised = json.dumps(response)
        for secret in self.HIDDEN_STRINGS:
            self.assertNotIn(secret, serialised)
        self.assertEqual(self._poi_ids(response['location_data']['map']['current_deck']), ['poi_open_console'])
        self.assertEqual(self._poi_ids(response['ship_deck_data']['current_deck']), ['poi_open_console'])
        self.assertEqual(self._poi_ids(response['ship_deck_all_decks']['upper']), ['poi_lounge_bar'])

    def test_revealed_rooms_and_every_other_ship_deck_key_are_unchanged(self):
        # Vents are revealed on both sides, so only the POI fog differs from the baseline.
        builder = self._builder()
        baseline = builder.build(self._state(visibility={}, flag=True))
        response = builder.build(self._state(flag=True))
        self.assertEqual(response['ship_deck_data']['manifest'], baseline['ship_deck_data']['manifest'])
        self.assertEqual(response['ship_deck_total_decks'], baseline['ship_deck_total_decks'])
        for label, deck in self._decks(response).items():
            with self.subTest(label):
                base = self._decks(baseline)[label]
                for key in set(deck) | set(base):
                    if key not in ('poi', 'rooms'):
                        self.assertEqual(deck.get(key), base.get(key), key)
                revealed = {r['id'] for r in deck['rooms']} - {'vault', 'armory'}
                for room_id in revealed:
                    self.assertEqual(next(r for r in deck['rooms'] if r['id'] == room_id),
                                     next(r for r in base['rooms'] if r['id'] == room_id))
                self.assertEqual([p for p in deck['poi'] if p['room'] in revealed],
                                 [p for p in base['poi'] if p['room'] in revealed])
                self.assertEqual([r['id'] for r in deck['rooms']], [r['id'] for r in base['rooms']])

    def test_the_owner_rule_decides_whether_the_visibility_map_hides_ship_pois(self):
        # Mirrors the shaft-stop matrix: withheld when the owner is the ship, unknown, or the ship slug is unknown.
        withheld = [('owner is the ship', self.SHIP, self.SHIP), ('owner unknown', self.SHIP, None),
                    ('ship slug unknown', '', self.OTHER)]
        for label, ship_slug, owner in withheld:
            with self.subTest('withheld: ' + label):
                response = self._builder(ship_slug).build(self._state(owner=owner))
                for field in SHIP_FIELDS:
                    for secret in self.HIDDEN_STRINGS:
                        self.assertNotIn(secret, json.dumps(response[field]))
        with self.subTest('kept: the map belongs to another location'):
            response = self._builder().build(self._state(owner=self.OTHER))
            serialised = json.dumps({key: response[key] for key in SHIP_FIELDS})
            for secret in self.HIDDEN_STRINGS:
                self.assertIn(secret, serialised)

    def test_ship_vents_follow_the_vents_flag_alone(self):
        # User decision 2026-12-07: no owner dependency, the same single flag the active deck uses (D-R1, T-39-35).
        authored = {deck['id']: deck['vents'] for deck in _ship_fog_plan()['decks']}
        builders = {ship_slug: self._builder(ship_slug) for ship_slug in (self.SHIP, '')}
        owners = (self.SHIP, None, self.OTHER)
        maps = (self.HIDDEN, {})
        for flag in (self.ABSENT, False, None, 'yes', 1, True):
            for ship_slug, builder in builders.items():
                for owner in owners:
                    for visibility in maps:
                        label = f'flag={flag!r} ship={ship_slug!r} owner={owner!r} map={bool(visibility)}'
                        with self.subTest(label):
                            response = builder.build(self._state(visibility=visibility, owner=owner, flag=flag))
                            for name, deck in self._decks(response).items():
                                if flag is True:
                                    self.assertEqual(deck['vents'], authored[deck['id']], name)
                                else:
                                    self.assertNotIn('vents', deck, name)

    def test_the_cached_ship_deck_is_never_mutated_by_the_fog(self):
        builder = self._builder()
        builder.build(self._state(visibility={}, flag=True))
        snapshot = copy.deepcopy(builder._get_ship_deck())
        serialised = json.dumps(snapshot)
        for needle in ('poi_secret_safe', 'poi_armory_rack', 'vent_lower', 'vent_upper'):
            self.assertIn(needle, serialised)
        builder.build(self._state(flag=False))
        self.assertEqual(builder._get_ship_deck(), snapshot)
        again = builder.build(self._state(visibility={}, flag=True))
        # Phase 41 D-08: `model_settings` is added per request, so the response copy has it and the cache never does.
        self.assertIn('model_settings', again['ship_deck_data'])
        self.assertNotIn('model_settings', snapshot['ship_deck_data'])
        compared = {key: again[key] for key in SHIP_FIELDS}
        compared['ship_deck_data'] = {k: v for k, v in compared['ship_deck_data'].items() if k != 'model_settings'}
        self.assertEqual(compared, snapshot)

    def test_malformed_ship_deck_input_is_returned_unchanged_and_never_raises(self):
        hidden = {'vault': False}
        for bad in (None, 'x', 7, ['ship_deck_data']):
            with self.subTest(bad=bad):
                self.assertIs(encounter_shafts.withhold_ship_deck_fog(bad, hidden, True), bad)
                self.assertIs(encounter_shafts.withhold_player_deck_fog(bad, hidden, False), bad)
        odd = {
            'ship_deck_data': {'current_deck': None}, 'ship_deck_total_decks': 1,
            'ship_deck_all_decks': {'a': 'junk', 'b': None, 'c': 5, 'd': ['not', 'a', 'deck']},
        }
        for visibility in (hidden, ['vault'], 'vault', None, {}):
            for vents in (True, False, None):
                with self.subTest(visibility=visibility, vents=vents):
                    self.assertEqual(encounter_shafts.withhold_ship_deck_fog(odd, visibility, vents), odd)
        for deck in ({'ship_deck_all_decks': {}}, {'ship_deck_data': 'junk'}, {'ship_deck_data': {}}, {}):
            with self.subTest(deck=deck):
                self.assertEqual(encounter_shafts.withhold_ship_deck_fog(deck, hidden, False), deck)

    def test_current_deck_and_ship_deck_fields_agree_on_the_fog(self):
        # Flag crossed with owner the ship or absent (the state right after a room-visibility POST cleared it).
        authored = {deck['id']: deck['vents'] for deck in _ship_fog_plan()['decks']}
        for flag in (False, True):
            for owner in (self.SHIP, None):
                with self.subTest(flag=flag, owner=owner):
                    state = self._state(visibility={'vault': False}, owner=owner, flag=flag, encounter=True)
                    response = self._builder(encounter=True).build(state)
                    active = {'map': response['location_data']['map']['current_deck'],
                              'ship': response['ship_deck_data']['current_deck'],
                              'all:lower': response['ship_deck_all_decks']['lower']}
                    for label, deck in active.items():
                        self.assertNotIn('poi_secret_safe', self._poi_ids(deck), label)
                        self.assertNotIn('poi_secret_safe', json.dumps(deck), label)
                        if flag:
                            self.assertEqual(deck['vents'], authored['lower'], label)
                        else:
                            self.assertNotIn('vents', deck, label)
                    for secret in ('poi_secret_safe', 'Secret Safe', 'vault_sealed', 'Hidden Vault Description'):
                        self.assertNotIn(secret, json.dumps(response))
