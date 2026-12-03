"""
Phase 38 Plan 04: the `model_settings` payload block (D-10, D-11).

`read_model_settings` reads `model.yaml` through a contained `yaml.safe_load`; the player payload
filters `accents` with the hidden-room rule so a hidden room id never reaches a player (T-38-08).
"""
import json
import tempfile
from pathlib import Path

from django.test import SimpleTestCase, TestCase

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
