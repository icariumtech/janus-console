"""
Phase 38 Plan 01: the server half of the scene contract.

`compute_grid_center` is the one ship centre every viewer shares (D-10). It mirrors the bounds
formula in `tools/blender/deckplan_to_json.mjs` (rect corners, circle extents, room polygon
vertices, shared and per-deck hull polygon vertices; hull holes never extend it).

The drift test builds the real `base_alpha` payload and compares its projection with
`core/tests/fixtures/ship_scene_base_alpha.json`, the file the TypeScript tests of plan 03 read.
"""
import json
import math
from pathlib import Path

from django.test import SimpleTestCase, TestCase

from core.data_loader import DataLoader
from core.payload_builder import PayloadBuilder
from core.ship_scene import compute_grid_center, grid_center_for
from core.tests.test_payload_builder import FakeLoader

DATA_ROOT = Path(__file__).resolve().parents[2] / 'data'
BASE_ALPHA_DIR = DATA_ROOT / 'galaxy' / 'kepler-442' / 'kepler-442b' / 'base_alpha'
FIXTURE_PATH = Path(__file__).resolve().parent / 'fixtures' / 'ship_scene_base_alpha.json'
GRID_CENTER_VECTORS_PATH = Path(__file__).resolve().parent / 'fixtures' / 'grid_center_vectors.json'


def _deck(*rooms):
    return {'id': 'd', 'level': 1, 'rooms': list(rooms)}


def _rect_room(x, y, w, h, room_id='r'):
    return {'id': room_id, 'rects': [{'x': x, 'y': y, 'w': w, 'h': h}]}


class ComputeGridCenterTests(SimpleTestCase):
    def test_rects_give_midpoint_of_min_and_max_corners(self):
        decks = [_deck(_rect_room(0, 0, 6, 4, 'a'), _rect_room(14, 5, 4, 7, 'b'))]
        self.assertEqual(compute_grid_center(decks, None), [9.0, 6.0])

    def test_circle_extents_are_included(self):
        decks = [_deck({'id': 'c', 'circle': {'cx': 10, 'cy': 10, 'r': 4}})]
        self.assertEqual(compute_grid_center(decks, None), [10.0, 10.0])
        decks = [_deck(_rect_room(0, 0, 2, 2, 'a'), {'id': 'c', 'circle': {'cx': 10, 'cy': 10, 'r': 4}})]
        self.assertEqual(compute_grid_center(decks, None), [7.0, 7.0])

    def test_room_polygon_vertices_are_included(self):
        decks = [_deck({'id': 'p', 'polygon': [[0, 0], [8, 0], [8, 2]]})]
        self.assertEqual(compute_grid_center(decks, None), [4.0, 1.0])

    def test_hull_only_location_uses_hull_vertices(self):
        decks = [{'id': 'd', 'level': 1, 'rooms': []}]
        shared = {'polygon': [[0, 0], [10, 0], [10, 6]], 'polygons': [[[20, 0], [24, 0], [24, 8]]]}
        self.assertEqual(compute_grid_center(decks, shared), [12.0, 4.0])

    def test_deck_hulls_extend_the_centre(self):
        deck = {'id': 'd', 'level': 1, 'rooms': [_rect_room(0, 0, 2, 2)],
                'hull': {'polygons': [[[0, 0], [6, 0], [6, 10]]]}}
        self.assertEqual(compute_grid_center([deck], None), [3.0, 5.0])

    def test_hull_holes_never_extend_the_centre(self):
        shared = {'polygon': [[0, 0], [10, 0], [10, 10]], 'holes': [[[-50, -50], [50, -50], [50, 50]]]}
        self.assertEqual(compute_grid_center([_deck()], shared), [5.0, 5.0])

    def test_junk_coordinates_are_skipped(self):
        junk_room = {
            'id': 'j',
            'rects': [
                {'x': 'a', 'y': 0, 'w': 1, 'h': 1},
                {'x': True, 'y': 0, 'w': 1, 'h': 1},
                {'x': float('nan'), 'y': 0, 'w': 1, 'h': 1},
                {'x': 0, 'y': 0, 'w': float('inf'), 'h': 1},
                {'x': 0, 'y': 0, 'w': 4, 'h': 2},
            ],
        }
        result = compute_grid_center([_deck(junk_room)], None)
        self.assertEqual(result, [2.0, 1.0])
        self.assertTrue(all(math.isfinite(v) for v in result))

    def test_nothing_finite_returns_none(self):
        self.assertIsNone(compute_grid_center([], None))
        self.assertIsNone(compute_grid_center([_deck()], None))
        self.assertIsNone(compute_grid_center([_deck({'id': 'x', 'rects': [{'x': 'a', 'y': 'b', 'w': 1, 'h': 1}]})], {}))
        self.assertIsNone(compute_grid_center([_deck({'id': 'x', 'polygon': [[True, False]]})], None))

    def test_result_is_two_numbers_only(self):
        result = compute_grid_center([_deck(_rect_room(0, 0, 3, 3, 'secret_room'))], None)
        self.assertEqual(len(result), 2)
        self.assertTrue(all(isinstance(v, float) for v in result))


class GridCenterForTests(SimpleTestCase):
    def test_missing_empty_or_malformed_deckplan_is_none_and_never_raises(self):
        for bad in (None, {}, {'decks': []}, {'decks': None}, {'decks': 'x'}, [], 'x', 5,
                    {'decks': [None, 5, 'x']}, {'decks': [{'rooms': 'x'}]},
                    {'decks': [{'rooms': [None, {'rects': 'x'}, {'circle': 3}]}], 'hull': 'x'}):
            with self.subTest(deckplan=bad):
                self.assertIsNone(grid_center_for(bad))

    def test_valid_deckplan_uses_decks_and_shared_hull(self):
        deckplan = {'decks': [_deck(_rect_room(0, 0, 4, 4))], 'hull': {'polygon': [[0, 0], [10, 0], [10, 8]]}}
        self.assertEqual(grid_center_for(deckplan), [5.0, 4.0])


def _base_alpha_payload():
    loader = DataLoader(str(DATA_ROOT))
    deckplan = loader.load_deckplan(BASE_ALPHA_DIR)
    fake = FakeLoader(
        data_dir=DATA_ROOT,
        deckplans={str(BASE_ALPHA_DIR): deckplan},
        locations={'base_alpha': {'type': 'station', 'name': 'Base Alpha', 'directory': str(BASE_ALPHA_DIR)}},
    )
    return PayloadBuilder(fake).build({'view_type': 'ENCOUNTER', 'location_slug': 'base_alpha'})


def _projection(payload):
    location_data = payload['location_data']
    map_dict = location_data['map']
    current = map_dict['current_deck']
    deck = {key: current[key] for key in ('id', 'level', 'rotation', 'rooms', 'doors') if key in current}
    return json.loads(json.dumps({
        'model_settings': location_data['model_settings'],
        'map': {
            'current_deck_id': map_dict['current_deck_id'],
            'manifest': {'decks': map_dict['manifest']['decks'], 'hull': map_dict['manifest']['hull']},
            'current_deck': deck,
        },
    }))


class GridCenterVectorTests(SimpleTestCase):
    """Phase 42 UI-2, T-42-10: the golden vectors the TypeScript `computeGridCentre` also reads."""

    def test_every_vector_case_matches(self):
        cases = json.loads(GRID_CENTER_VECTORS_PATH.read_text(encoding='utf-8'))['cases']
        self.assertGreaterEqual(len(cases), 11)
        self.assertTrue(any(case['expect'] is None for case in cases))
        for case in cases:
            with self.subTest(case['name']):
                self.assertEqual(compute_grid_center(case['decks'], case['hull']), case['expect'])


class BaseAlphaTracerTests(TestCase):
    def test_base_alpha_payload_carries_grid_center(self):
        payload = _base_alpha_payload()
        self.assertEqual(payload['location_data']['model_settings'], {'grid_center': [9.5, 6], 'accents': {}})

    def test_base_alpha_payload_matches_committed_fixture(self):
        projection = _projection(_base_alpha_payload())
        committed = json.loads(FIXTURE_PATH.read_text(encoding='utf-8'))
        self.assertEqual(
            projection, committed,
            'The base_alpha payload no longer equals core/tests/fixtures/ship_scene_base_alpha.json. '
            'If the data or the payload shape changed on purpose, regenerate the fixture by hand from '
            '_projection(_base_alpha_payload()) and commit it; plan 03 TypeScript tests read this file.',
        )
