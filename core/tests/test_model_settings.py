"""
Phase 38 Plan 04: the `model_settings` payload block (D-10, D-11).

`read_model_settings` reads `model.yaml` through a contained `yaml.safe_load`; the player payload
filters `accents` with the hidden-room rule so a hidden room id never reaches a player (T-38-08).
"""
import json
import tempfile
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase, TestCase
from django.urls import reverse

from core.data_loader import set_loader
from core.payload_builder import PayloadBuilder
from core.tests.gm_client import gm_client
from core.tests.test_payload_builder import FakeLoader
from core.ship_scene import (
    MAX_MODEL_YAML_BYTES,
    filter_accents_for_player,
    read_model_settings,
)

DATA_ROOT = Path(__file__).resolve().parents[2] / 'data'
CRONUS_DIR = DATA_ROOT / 'ships' / 'cronus'
LOGGER = 'core.ship_scene'


class _TempDataDir:
    """A temp data directory with `ships/x` as the location directory."""

    def make(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.data = Path(self._tmp.name).resolve() / 'data'
        self.loc = self.data / 'ships' / 'x'
        self.loc.mkdir(parents=True)
        self.outside = Path(self._tmp.name).resolve() / 'outside'
        self.outside.mkdir()

    def write(self, text, path=None):
        target = path or (self.loc / 'model.yaml')
        target.write_text(text, encoding='utf-8')
        return target


class ReadModelSettingsTests(_TempDataDir, TestCase):
    def setUp(self):
        self.make()

    def test_cronus_reads_spacing_and_fourteen_accents(self):
        result = read_model_settings(DATA_ROOT, CRONUS_DIR)
        self.assertEqual(result['deck_spacing'], 3.5)
        self.assertEqual(len(result['accents']), 14)
        self.assertTrue(set(result['accents'].values()) <= {'room', 'corridor', 'amber', 'hazard'})
        self.assertEqual(result['accents']['bridge'], 'amber')

    def test_blender_only_fields_are_never_returned(self):
        result = read_model_settings(DATA_ROOT, CRONUS_DIR)
        for key in ('hull_profile', 'nacelles', 'engines', 'hull_rings', 'room_height'):
            self.assertNotIn(key, result)
        self.assertEqual(set(result), {'deck_spacing', 'accents'})

    def test_missing_file_gives_defaults_and_logs_nothing(self):
        with self.assertNoLogs(LOGGER, level='WARNING'):
            result = read_model_settings(self.data, self.loc)
        self.assertEqual(result, {'accents': {}})

    def test_empty_file_gives_defaults_and_logs_nothing(self):
        self.write('# only a comment\n')
        with self.assertNoLogs(LOGGER, level='WARNING'):
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})

    def test_symlink_out_of_data_dir_is_refused_with_one_warning(self):
        secret = self.write('deck_spacing: 9\naccents: {secret: hazard}\n', self.outside / 'model.yaml')
        (self.loc / 'model.yaml').symlink_to(secret)
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            result = read_model_settings(self.data, self.loc)
        self.assertEqual(result, {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_location_dir_outside_data_dir_is_refused_with_one_warning(self):
        self.write('deck_spacing: 9\n', self.outside / 'model.yaml')
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            result = read_model_settings(self.data, self.outside)
        self.assertEqual(result, {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_directory_named_model_yaml_gives_defaults_and_one_warning(self):
        (self.loc / 'model.yaml').mkdir()
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_invalid_yaml_gives_defaults_and_one_warning(self):
        self.write('deck_spacing: [unclosed\n  : :\n')
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_top_level_list_gives_defaults_and_one_warning(self):
        self.write('- a\n- b\n')
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_non_utf8_file_gives_defaults_and_one_warning(self):
        (self.loc / 'model.yaml').write_bytes(b'deck_spacing: \xff\xfe\n')
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_oversize_file_gives_defaults_and_one_warning(self):
        self.write('deck_spacing: 3\n# ' + 'x' * MAX_MODEL_YAML_BYTES + '\n')
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})
        self.assertEqual(len(logs.records), 1)

    def test_deck_spacing_passes_raw_scalars_through(self):
        for literal, expected in (('3.5', 3.5), ('4', 4), ('true', True), ('"abc"', 'abc'), ('"' + 'a' * 64 + '"', 'a' * 64)):
            with self.subTest(literal=literal):
                self.write(f'deck_spacing: {literal}\n')
                result = read_model_settings(self.data, self.loc)
                self.assertEqual(result['deck_spacing'], expected)
                self.assertIs(type(result['deck_spacing']), type(expected))

    def test_deck_spacing_unusable_values_are_omitted(self):
        for literal in ('null', '[1, 2]', '{a: 1}', '.nan', '.inf', '-.inf', '"' + 'a' * 65 + '"'):
            with self.subTest(literal=literal):
                self.write(f'deck_spacing: {literal}\n')
                result = read_model_settings(self.data, self.loc)
                self.assertNotIn('deck_spacing', result)
                json.dumps(result, allow_nan=False)

    def test_accents_keep_only_valid_entries(self):
        self.write('accents:\n  ok: amber\n  bad_value: purple\n  7: room\n  "": room\n  listy: [room]\n  corr: corridor\n')
        self.assertEqual(read_model_settings(self.data, self.loc)['accents'], {'ok': 'amber', 'corr': 'corridor'})

    def test_accents_not_a_mapping_gives_empty(self):
        self.write('accents: [room, amber]\n')
        self.assertEqual(read_model_settings(self.data, self.loc)['accents'], {})

    def test_accents_capped_at_two_thousand_entries(self):
        self.write('accents:\n' + ''.join(f'  r{i}: room\n' for i in range(2500)))
        accents = read_model_settings(self.data, self.loc)['accents']
        self.assertEqual(len(accents), 2000)
        self.assertIn('r0', accents)
        self.assertNotIn('r2000', accents)

    def test_python_object_tags_are_not_constructed(self):
        self.write('deck_spacing: !!python/object/apply:os.getcwd []\n')
        with self.assertLogs(LOGGER, level='WARNING') as logs:
            self.assertEqual(read_model_settings(self.data, self.loc), {'accents': {}})
        self.assertEqual(len(logs.records), 1)


class FilterAccentsTests(SimpleTestCase):
    ACCENTS = {'bridge': 'amber', 'vault': 'hazard', 'galley': 'room'}

    def test_hidden_rooms_are_removed(self):
        result = filter_accents_for_player(self.ACCENTS, {'vault': False, 'bridge': True})
        self.assertEqual(result, {'bridge': 'amber', 'galley': 'room'})

    def test_missing_visibility_key_stays_visible(self):
        self.assertEqual(filter_accents_for_player(self.ACCENTS, {}), self.ACCENTS)

    def test_only_explicit_false_hides(self):
        result = filter_accents_for_player(self.ACCENTS, {'vault': None, 'bridge': 0})
        self.assertEqual(result, self.ACCENTS)

    def test_non_mapping_accents_give_empty(self):
        for bad in (None, [], 'x', 4):
            with self.subTest(bad=bad):
                self.assertEqual(filter_accents_for_player(bad, {}), {})

    def test_non_mapping_visibility_is_treated_as_empty(self):
        for bad in (None, [], 'x'):
            with self.subTest(bad=bad):
                self.assertEqual(filter_accents_for_player(self.ACCENTS, bad), self.ACCENTS)

    def test_input_is_not_mutated(self):
        accents = dict(self.ACCENTS)
        filter_accents_for_player(accents, {'vault': False})
        self.assertEqual(accents, self.ACCENTS)


def _plan():
    return {
        'name': 'Test Ship',
        'total_decks': 1,
        'hull': None,
        'decks': [{
            'id': 'main', 'name': 'Main', 'level': 1, 'default': True, 'doors': [],
            'rooms': [
                {'id': 'bridge', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 4}]},
                {'id': 'vault', 'rects': [{'x': 4, 'y': 0, 'w': 4, 'h': 2}]},
                {'id': 'galley', 'rects': [{'x': 0, 'y': 4, 'w': 4, 'h': 4}]},
            ],
        }],
    }


MODEL_YAML = 'deck_spacing: 3.5\naccents:\n  bridge: amber\n  vault: hazard\n  galley: room\n'


class PlayerModelSettingsPayloadTests(_TempDataDir, TestCase):
    def setUp(self):
        self.make()

    def _build(self, visibility=None, data_dir=None):
        loader = FakeLoader(
            data_dir=data_dir or self.data,
            deckplans={str(self.loc): _plan()},
            locations={'x': {'type': 'ship', 'name': 'X', 'directory': str(self.loc)}},
        )
        state = {'view_type': 'ENCOUNTER', 'location_slug': 'x'}
        if visibility is not None:
            state['encounter_room_visibility'] = visibility
        return PayloadBuilder(loader).build(state)

    def test_player_payload_carries_spacing_centre_and_filtered_accents(self):
        self.write(MODEL_YAML)
        settings = self._build({'vault': False})['location_data']['model_settings']
        self.assertEqual(settings['deck_spacing'], 3.5)
        self.assertEqual(settings['grid_center'], [4.0, 4.0])
        self.assertEqual(settings['accents'], {'bridge': 'amber', 'galley': 'room'})

    def test_serialized_block_holds_no_hidden_room_id(self):
        self.write(MODEL_YAML)
        settings = self._build({'vault': False, 'galley': False})['location_data']['model_settings']
        text = json.dumps(settings)
        self.assertNotIn('vault', text)
        self.assertNotIn('galley', text)
        self.assertIn('bridge', text)

    def test_no_model_yaml_gives_centre_and_empty_accents_without_spacing(self):
        settings = self._build()['location_data']['model_settings']
        self.assertEqual(settings, {'grid_center': [4.0, 4.0], 'accents': {}})

    def test_non_finite_spacing_never_reaches_the_wire(self):
        self.write('deck_spacing: .inf\naccents:\n  bridge: amber\n')
        payload = self._build()
        self.assertNotIn('deck_spacing', payload['location_data']['model_settings'])
        json.dumps(payload['location_data']['model_settings'], allow_nan=False)

    def test_nonexistent_data_dir_still_builds(self):
        settings = self._build(data_dir=Path('/nonexistent'))['location_data']['model_settings']
        self.assertEqual(settings, {'grid_center': [4.0, 4.0], 'accents': {}})

    def test_unexpected_failure_falls_back_with_one_warning(self):
        with mock.patch('core.payload_builder.model_settings_for_player', side_effect=RuntimeError('boom')):
            with self.assertLogs('core.payload_builder', level='WARNING') as logs:
                settings = self._build()['location_data']['model_settings']
        self.assertEqual(settings, {'grid_center': [4.0, 4.0], 'accents': {}})
        self.assertEqual(len(logs.records), 1)


class GmAllDecksListingTests(_TempDataDir, TestCase):
    """The GM all-decks listing carries every accent unfiltered, whatever the room visibility says."""

    def test_listing_accents_are_unfiltered_and_hidden_ids_stay(self):
        self.make()
        self.write(MODEL_YAML)
        loader = FakeLoader(
            data_dir=self.data,
            deckplans={str(self.loc): _plan()},
            locations={'x': {'type': 'ship', 'name': 'X', 'directory': str(self.loc)}},
        )
        set_loader(loader)
        self.addCleanup(set_loader, None)
        state = {'encounter_room_visibility': {'vault': False}, 'encounter_deck_id': ''}
        with mock.patch('core.views.encounter.get_state', return_value=state):
            response = gm_client().get(reverse('encounter_all_decks', args=['x']))
        self.assertEqual(response.status_code, 200)
        settings = response.json()['model_settings']
        self.assertEqual(settings['deck_spacing'], 3.5)
        self.assertEqual(settings['accents'], {'bridge': 'amber', 'vault': 'hazard', 'galley': 'room'})


SCHEMA_SHIPS = Path(__file__).resolve().parents[2] / 'docs' / 'schemas' / 'schema-ships.md'


def schema_doc_model_settings_problems(text):
    """What is wrong with the model.yaml / model_settings part of the ships schema doc (D-04, D-07, D-11)."""
    problems = []
    for phrase in ('never by the app', 'never read by the app', 'not read by the app'):
        if phrase in text:
            problems.append(f'the doc still says model.yaml is not read by the app: {phrase!r}')
    if '3D HOLO' in text:
        problems.append('the doc still names the removed GM 3D HOLO toggle')
    for name in ('JANUS_DEV_3D', 'model_settings', 'grid_center', 'P8'):
        if name not in text:
            problems.append(f'the doc does not mention {name}')
    rows: dict = {}
    for line in text.splitlines():
        if line.startswith('| `') and line.count('`') >= 2:
            rows.setdefault(line.split('`')[1], line)  # the model.yaml field table comes first
    for field in ('hull_profile', 'nacelles', 'engines', 'hull_rings', 'room_height'):
        if 'Blender only' not in rows.get(field, ''):
            problems.append(f'the {field} row does not say Blender only')
    for field in ('deck_spacing', 'accents'):
        if 'Read by the app' not in rows.get(field, ''):
            problems.append(f'the {field} row does not say Read by the app')
    return problems


class SchemaDocModelSettingsTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.doc = SCHEMA_SHIPS.read_text(encoding='utf-8')

    def _mutated(self, old, new):
        mutated = self.doc.replace(old, new)
        self.assertNotEqual(mutated, self.doc, f'mutation target {old!r} is not in the doc')
        return schema_doc_model_settings_problems(mutated)

    def test_real_doc_has_no_problems(self):
        self.assertEqual(schema_doc_model_settings_problems(self.doc), [])

    def test_mutation_never_read_by_app_returns(self):
        problems = schema_doc_model_settings_problems(self.doc + '\nRead only by `ship.sh build`, never by the app.\n')
        self.assertTrue(any('not read by the app' in p for p in problems))

    def test_mutation_dev_switch_name_removed(self):
        self.assertTrue(any('JANUS_DEV_3D' in p for p in self._mutated('JANUS_DEV_3D', 'JANUS_DEV')))

    def test_mutation_model_settings_name_removed(self):
        self.assertTrue(any('model_settings' in p for p in self._mutated('model_settings', 'model_setting')))

    def test_mutation_gm_toggle_wording_returns(self):
        problems = schema_doc_model_settings_problems(self.doc + "\nEnables the GM's **3D HOLO** toggle.\n")
        self.assertTrue(any('3D HOLO' in p for p in problems))

    def test_mutation_blender_only_statement_removed(self):
        problems = self._mutated('Blender only', 'Blender')
        for field in ('hull_profile', 'nacelles'):
            self.assertTrue(any(field in p for p in problems), field)

    def test_mutation_app_read_statement_removed(self):
        self.assertTrue(any('deck_spacing' in p for p in self._mutated('Read by the app', 'Read by Blender')))

    def test_empty_text_is_rejected(self):
        self.assertTrue(schema_doc_model_settings_problems(''))
