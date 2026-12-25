"""
Phase 43 Plan 03: the canonical geometry fingerprint of a ship deckplan.

`geometry_fingerprint` is the stamp the Blender export writes into the glb (`janus_geometry_fingerprint`)
and the Phase 44 server recomputes. It tracks geometry only: renaming a room, editing a description, moving
a POI or changing a door status must leave it unchanged, and moving a rect must change it.
"""
import copy
import json
import tempfile
from pathlib import Path

from django.test import SimpleTestCase

from core.ship_fingerprint import (
    FingerprintError,
    canonical_geometry,
    fingerprint_ship_dir,
    geometry_fingerprint,
)

VECTORS_PATH = Path(__file__).resolve().parent / 'fixtures' / 'ship_fingerprint_vectors.json'


def _plan():
    return {
        'name': 'Test Ship',
        'default_view': {'projection': 'iso'},
        'hull': {'polygon': [[0, 0], [10, 0], [10, 10], [0, 10]]},
        'decks': [
            {
                'id': 'main',
                'name': 'Main Deck',
                'level': 1,
                'rotation': 90,
                'rooms': [
                    {
                        'id': 'a',
                        'name': 'ROOM A',
                        'description': 'first room',
                        'pois': [{'id': 'p', 'x': 1, 'y': 1}],
                        'rects': [{'x': 1, 'y': 1, 'w': 3, 'h': 3}],
                    },
                    {
                        'id': 'b',
                        'name': 'ROOM B',
                        'rects': [{'x': 4, 'y': 1, 'w': 3, 'h': 3}],
                    },
                ],
                'doors': [
                    {
                        'id': 'door_a_b',
                        'rooms': ['a', 'b'],
                        'type': 'standard',
                        'status': 'CLOSED',
                        'position': {'x': 4, 'y': 2.5, 'angle': 90},
                    },
                ],
            },
        ],
    }


class FingerprintShapeTests(SimpleTestCase):
    def test_digest_is_64_lowercase_hex(self):
        digest = geometry_fingerprint(_plan())
        self.assertRegex(digest, r'^[0-9a-f]{64}$')

    def test_digest_is_stable_across_calls(self):
        self.assertEqual(geometry_fingerprint(_plan()), geometry_fingerprint(_plan()))


class FingerprintIgnoresNonGeometryTests(SimpleTestCase):
    def test_room_name_description_and_pois_are_ignored(self):
        base = geometry_fingerprint(_plan())
        edited = _plan()
        room = edited['decks'][0]['rooms'][0]
        room['name'] = 'RENAMED'
        room['description'] = 'something else'
        room['pois'] = [{'id': 'q', 'x': 3, 'y': 3}]
        self.assertEqual(geometry_fingerprint(edited), base)

    def test_door_status_and_default_view_are_ignored(self):
        base = geometry_fingerprint(_plan())
        edited = _plan()
        edited['decks'][0]['doors'][0]['status'] = 'LOCKED'
        edited['default_view'] = {'projection': 'top'}
        edited['name'] = 'Other Name'
        self.assertEqual(geometry_fingerprint(edited), base)

    def test_key_order_inside_a_room_is_ignored(self):
        base = geometry_fingerprint(_plan())
        edited = _plan()
        room = edited['decks'][0]['rooms'][0]
        edited['decks'][0]['rooms'][0] = {key: room[key] for key in reversed(list(room))}
        self.assertEqual(geometry_fingerprint(edited), base)


class FingerprintTracksGeometryTests(SimpleTestCase):
    def test_moving_a_rect_changes_the_digest(self):
        base = geometry_fingerprint(_plan())
        moved = _plan()
        moved['decks'][0]['rooms'][0]['rects'][0]['x'] = 2
        self.assertNotEqual(geometry_fingerprint(moved), base)

    def test_moving_a_door_changes_the_digest(self):
        base = geometry_fingerprint(_plan())
        moved = _plan()
        moved['decks'][0]['doors'][0]['position']['x'] = 5
        self.assertNotEqual(geometry_fingerprint(moved), base)

    def test_deck_spacing_changes_the_digest(self):
        plan = _plan()
        self.assertNotEqual(geometry_fingerprint(plan, 3.2), geometry_fingerprint(plan, 3.5))
        self.assertNotEqual(geometry_fingerprint(plan), geometry_fingerprint(plan, 3.5))

    def test_numbers_are_fixed_three_decimal_strings_without_negative_zero(self):
        plan = _plan()
        plan['decks'][0]['rooms'][0]['rects'][0]['x'] = -0.0
        canonical = canonical_geometry(plan)
        rect = canonical['decks'][0]['rooms'][0]['rects'][0]
        self.assertEqual(rect['x'], '0.000')
        self.assertEqual(rect['w'], '3.000')


class FingerprintMalformedInputTests(SimpleTestCase):
    def test_malformed_deckplans_never_raise(self):
        for name, plan in (
            ('not a mapping', 'text'),
            ('none', None),
            ('deck not a mapping', {'decks': ['x', 4, None]}),
            ('room without id', {'decks': [{'id': 'd', 'rooms': [{'rects': [{'x': 1, 'y': 1, 'w': 1, 'h': 1}]}]}]}),
            ('string coordinate', {'decks': [{'id': 'd', 'rooms': [{'id': 'r', 'rects': [{'x': 'a', 'y': 1, 'w': 1, 'h': 1}]}]}]}),
            ('rects not a list', {'decks': [{'id': 'd', 'rooms': [{'id': 'r', 'rects': 7}]}]}),
            ('door position string', {'decks': [{'id': 'd', 'doors': [{'id': 'x', 'position': 'nope'}]}]}),
            ('hull is a list', {'hull': [1, 2], 'decks': []}),
        ):
            with self.subTest(name):
                self.assertRegex(geometry_fingerprint(plan), r'^[0-9a-f]{64}$')

    def test_non_finite_and_boolean_numbers_become_null(self):
        plan = _plan()
        rect = plan['decks'][0]['rooms'][0]['rects'][0]
        rect['x'] = float('nan')
        rect['y'] = True
        rect['w'] = float('inf')
        canonical = canonical_geometry(plan)
        out = canonical['decks'][0]['rooms'][0]['rects'][0]
        self.assertIsNone(out['x'])
        self.assertIsNone(out['y'])
        self.assertIsNone(out['w'])

    def test_invalid_rotation_is_marked_invalid(self):
        plan = _plan()
        plan['decks'][0]['rotation'] = 45
        self.assertEqual(canonical_geometry(plan)['decks'][0]['rotation'], 'invalid')

    def test_input_is_not_mutated(self):
        plan = _plan()
        before = copy.deepcopy(plan)
        geometry_fingerprint(plan)
        self.assertEqual(plan, before)


class FingerprintShipDirTests(SimpleTestCase):
    def _write(self, directory, name, text):
        (Path(directory) / name).write_text(text, encoding='utf-8')

    def test_reads_deckplan_and_model_deck_spacing(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, 'deckplan.yaml', (
                'decks:\n- id: main\n  level: 1\n  rooms:\n  - id: a\n    rects: [{x: 1, y: 1, w: 2, h: 2}]\n'
            ))
            self._write(tmp, 'model.yaml', 'deck_spacing: 3.5\nengines: []\n')
            digest = fingerprint_ship_dir(tmp)
            self.assertRegex(digest, r'^[0-9a-f]{64}$')
            plan = {'decks': [{'id': 'main', 'level': 1, 'rooms': [{'id': 'a', 'rects': [{'x': 1, 'y': 1, 'w': 2, 'h': 2}]}]}]}
            self.assertEqual(digest, geometry_fingerprint(plan, 3.5))

    def test_model_yaml_is_optional(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, 'deckplan.yaml', 'decks: []\n')
            self.assertEqual(fingerprint_ship_dir(tmp), geometry_fingerprint({'decks': []}))

    def test_unreadable_and_non_mapping_files_raise_fingerprint_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(FingerprintError) as ctx:
                fingerprint_ship_dir(tmp)
            self.assertIn('deckplan.yaml', str(ctx.exception))
            self._write(tmp, 'deckplan.yaml', '- just\n- a list\n')
            with self.assertRaises(FingerprintError):
                fingerprint_ship_dir(tmp)
            self._write(tmp, 'deckplan.yaml', 'decks: []\n')
            self._write(tmp, 'model.yaml', 'a: [unclosed\n')
            with self.assertRaises(FingerprintError) as ctx:
                fingerprint_ship_dir(tmp)
            self.assertIn('model.yaml', str(ctx.exception))

    def test_oversized_file_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, 'deckplan.yaml', '# ' + 'x' * 300000 + '\ndecks: []\n')
            with self.assertRaises(FingerprintError):
                fingerprint_ship_dir(tmp)


class ShipFingerprintVectorTests(SimpleTestCase):
    """T-43-06: the golden vectors a later JavaScript mirror also reads."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.vectors = json.loads(VECTORS_PATH.read_text(encoding='utf-8'))

    @staticmethod
    def _digest(side):
        return geometry_fingerprint(side['deckplan'], side['deck_spacing'])

    def test_fixture_is_not_emptied(self):
        self.assertGreaterEqual(len(self.vectors['cases']), 12)
        self.assertGreaterEqual(len(self.vectors['same']), 3)
        self.assertGreaterEqual(len(self.vectors['different']), 6)
        self.assertTrue(self.vectors['note'])

    def test_every_case_digest_matches(self):
        for case in self.vectors['cases']:
            with self.subTest(case['name']):
                self.assertRegex(case['expect'], r'^[0-9a-f]{64}$')
                self.assertEqual(geometry_fingerprint(case['deckplan'], case['deck_spacing']), case['expect'])

    def test_every_same_pair_gives_equal_digests(self):
        for pair in self.vectors['same']:
            with self.subTest(pair['name']):
                self.assertEqual(self._digest(pair['a']), self._digest(pair['b']))

    def test_every_different_pair_gives_different_digests(self):
        for pair in self.vectors['different']:
            with self.subTest(pair['name']):
                self.assertNotEqual(self._digest(pair['a']), self._digest(pair['b']))

    def test_equivalent_number_spellings_share_one_digest(self):
        by_name = {case['name']: case['expect'] for case in self.vectors['cases']}
        self.assertEqual(by_name['coords_24_int'], by_name['coords_24_float'])
        self.assertEqual(by_name['coords_24_int'], by_name['coords_24_0004'])
        self.assertEqual(by_name['coords_zero'], by_name['coords_negative_zero'])
        self.assertEqual(by_name['coords_zero'], by_name['coords_tiny_negative'])

    def test_every_distinct_geometry_has_a_distinct_digest(self):
        by_name = {case['name']: case['expect'] for case in self.vectors['cases']}
        for name in ('rects_only_deck', 'chamfered_rect', 'polygon_room_with_hole', 'circle_room',
                     'shared_hull_polygon', 'hull_polygons_with_hull_hole', 'deck_hull', 'deck_rotation_90',
                     'door_with_width_2', 'deck_spacing_3_5', 'two_decks_levels'):
            with self.subTest(name):
                self.assertNotEqual(by_name[name], by_name['rects_only_deck'] if name != 'rects_only_deck' else '')
        self.assertEqual(by_name['door_without_width'], by_name['rects_only_deck'])
        self.assertEqual(by_name['deck_spacing_omitted'], by_name['rects_only_deck'])
