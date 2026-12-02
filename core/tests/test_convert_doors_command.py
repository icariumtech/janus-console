"""
convert_doors management command tests (Phase 37 Plan 05, DOOR-01).

The command wraps core.door_convert over every deckplan.yaml under settings.DATA_DIR. Every test works
on a throwaway data directory built from the frozen legacy fixtures and points the active-view store
at a throwaway state file: nothing here reads or writes repo data, the live state or any remote host.
"""
import ast
import os
import re
import tempfile
from io import StringIO
from pathlib import Path
from unittest import mock

import yaml
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, override_settings

from core import active_view_store
from core.tests.state_test_utils import IsolatedStateMixin

FIXTURES = Path(__file__).resolve().parent / 'fixtures' / 'doors' / 'legacy'
COMMAND_PATH = Path(__file__).resolve().parent.parent / 'management' / 'commands' / 'convert_doors.py'

BASE_ALPHA = 'galaxy/sys/base_alpha/deckplan.yaml'
CRONUS = 'ships/cronus/deckplan.yaml'
DEMETER = 'ships/demeter/deckplan.yaml'


def fixture_text(slug):
    return (FIXTURES / f'{slug}.deckplan.yaml').read_text(encoding='utf-8')


class DataDirTestCase(IsolatedStateMixin, SimpleTestCase):
    """A temp DATA_DIR per test, plus helpers to fill it, run the command and read files back."""

    def setUp(self):
        super().setUp()
        self._data_tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._data_tmp.cleanup)
        self.data_dir = Path(self._data_tmp.name).resolve()
        override = override_settings(DATA_DIR=str(self.data_dir))
        override.enable()
        self.addCleanup(override.disable)

    def put(self, rel, text):
        path = self.data_dir / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode('utf-8'))
        return path

    def read(self, rel):
        return (self.data_dir / rel).read_bytes()

    def run_command(self, *args):
        out = StringIO()
        call_command('convert_doors', *args, stdout=out)
        return out.getvalue()

    @staticmethod
    def total_counts(output):
        match = re.search(
            r'^TOTAL: files=(\d+) changed=(\d+) pinned=(\d+) converted=(\d+) status_rewrites=(\d+)$',
            output,
            re.M,
        )
        assert match, output
        return dict(zip(('files', 'changed', 'pinned', 'converted', 'status_rewrites'), map(int, match.groups())))

    @staticmethod
    def doors_of(raw):
        data = yaml.safe_load(raw)
        return [door for deck in data['decks'] for door in deck.get('doors') or []]


class DryRunAndRealRunTests(DataDirTestCase):
    """Tracer: the real command on a temp data directory, dry-run and real run."""

    def test_dry_run_prints_a_file_line_and_a_total_line_and_writes_nothing(self):
        self.put(BASE_ALPHA, fixture_text('base_alpha'))
        before = self.read(BASE_ALPHA)

        output = self.run_command('--dry-run')

        self.assertIn(BASE_ALPHA, output)
        counts = self.total_counts(output)
        self.assertEqual((counts['files'], counts['changed'], counts['converted']), (1, 1, 3))
        self.assertEqual(self.read(BASE_ALPHA), before)

    def test_real_run_converts_and_a_second_run_changes_nothing(self):
        self.put(BASE_ALPHA, fixture_text('base_alpha'))

        first = self.run_command()

        self.assertEqual(self.total_counts(first)['converted'], 3)
        doors = self.doors_of(self.read(BASE_ALPHA))
        self.assertTrue(all('along' not in door for door in doors))
        self.assertEqual(sum('position' in door for door in doors), 5)
        converted = self.read(BASE_ALPHA)

        second = self.run_command()

        counts = self.total_counts(second)
        self.assertEqual((counts['changed'], counts['pinned'], counts['converted']), (0, 0, 0))
        self.assertEqual(self.read(BASE_ALPHA), converted)

    def test_pin_stage_prints_the_old_key_to_new_id_mapping(self):
        self.put(CRONUS, fixture_text('cronus'))

        output = self.run_command('--stage', 'pin')

        self.assertIn('muthur__corridor_a__0 -> muthur_door_0', output)


class CheckModeTests(DataDirTestCase):
    def test_check_raises_when_changes_are_pending_and_writes_nothing(self):
        self.put(BASE_ALPHA, fixture_text('base_alpha'))
        before = self.read(BASE_ALPHA)

        with self.assertRaises(CommandError):
            self.run_command('--check')

        self.assertEqual(self.read(BASE_ALPHA), before)

    def test_check_returns_normally_when_nothing_is_pending(self):
        self.put(BASE_ALPHA, fixture_text('base_alpha'))
        self.run_command()

        output = self.run_command('--check')

        self.assertEqual(self.total_counts(output)['changed'], 0)


class StageAndFileOptionTests(DataDirTestCase):
    def test_pin_stage_alone_adds_ids_only(self):
        legacy = fixture_text('cronus')
        self.put(CRONUS, legacy)

        output = self.run_command('--stage', 'pin')

        counts = self.total_counts(output)
        self.assertEqual((counts['pinned'], counts['converted']), (82, 0))
        text = self.read(CRONUS).decode('utf-8')
        self.assertEqual(text.count('along:'), legacy.count('along:'))
        self.assertTrue(all('id' in door for door in self.doors_of(text)))

    def test_convert_stage_alone_converts_only(self):
        self.put(BASE_ALPHA, fixture_text('base_alpha'))

        output = self.run_command('--stage', 'convert')

        counts = self.total_counts(output)
        self.assertEqual((counts['pinned'], counts['converted']), (0, 3))

    def test_pin_then_convert_ends_where_all_ends(self):
        self.put(CRONUS, fixture_text('cronus'))
        self.run_command('--stage', 'pin')
        self.run_command('--stage', 'convert')
        staged = self.read(CRONUS)

        self.put(CRONUS, fixture_text('cronus'))
        self.run_command('--stage', 'all')

        self.assertEqual(self.read(CRONUS), staged)

    def test_an_invalid_stage_is_rejected(self):
        with self.assertRaises(CommandError):
            self.run_command('--stage', 'everything')

    def test_file_option_limits_the_run_to_that_path(self):
        self.put(BASE_ALPHA, fixture_text('base_alpha'))
        self.put(CRONUS, fixture_text('cronus'))
        cronus_before = self.read(CRONUS)

        output = self.run_command('--file', BASE_ALPHA)

        self.assertEqual(self.total_counts(output)['files'], 1)
        self.assertEqual(self.read(CRONUS), cronus_before)
        self.assertNotIn(b'along', self.read(BASE_ALPHA))

    def test_file_option_naming_a_missing_file_is_an_error(self):
        with self.assertRaises(CommandError):
            self.run_command('--file', 'ships/nope/deckplan.yaml')

    def test_no_deckplan_files_prints_a_notice_and_succeeds(self):
        output = self.run_command()

        self.assertIn('No deckplan.yaml files', output)


class PathSafetyTests(DataDirTestCase):
    def test_a_symlink_pointing_outside_the_data_dir_is_skipped_and_untouched(self):
        with tempfile.TemporaryDirectory() as outside_dir:
            outside = Path(outside_dir) / 'deckplan.yaml'
            outside.write_bytes(fixture_text('base_alpha').encode('utf-8'))
            before = outside.read_bytes()
            link = self.data_dir / 'ships' / 'evil' / 'deckplan.yaml'
            link.parent.mkdir(parents=True)
            os.symlink(outside, link)
            self.put(BASE_ALPHA, fixture_text('base_alpha'))

            output = self.run_command()

            self.assertIn('outside the data directory', output)
            self.assertIn('ships/evil/deckplan.yaml', output)
            self.assertEqual(outside.read_bytes(), before)
            self.assertEqual(self.total_counts(output)['files'], 1)

    def test_a_file_option_escaping_the_data_dir_is_skipped(self):
        with tempfile.TemporaryDirectory() as outside_dir:
            outside = Path(outside_dir) / 'deckplan.yaml'
            outside.write_bytes(fixture_text('base_alpha').encode('utf-8'))
            before = outside.read_bytes()
            relative = os.path.relpath(outside, self.data_dir)

            output = self.run_command('--file', relative)

            self.assertIn('outside the data directory', output)
            self.assertEqual(outside.read_bytes(), before)


class ErrorHandlingTests(DataDirTestCase):
    def test_a_file_that_cannot_convert_aborts_the_command_naming_the_file(self):
        self.put(CRONUS, fixture_text('cronus'))
        before = self.read(CRONUS)

        with self.assertRaises(CommandError) as raised:
            self.run_command('--stage', 'convert')  # ids were never pinned: the engine refuses

        self.assertIn(CRONUS, str(raised.exception))
        self.assertEqual(self.read(CRONUS), before)


class NoLiveDataTests(SimpleTestCase):
    def test_the_command_module_imports_no_network_or_process_library(self):
        tree = ast.parse(COMMAND_PATH.read_text(encoding='utf-8'))
        imported = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported.update(alias.name.split('.')[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imported.add(node.module.split('.')[0])

        self.assertFalse(imported & {'subprocess', 'socket', 'requests', 'httpx', 'paramiko', 'urllib'})


def migrate_module():
    """Imported lazily so a missing module fails each test, not the whole file."""
    from core import door_state_migrate
    return door_state_migrate


class MergeIdMapsTests(SimpleTestCase):
    def test_merges_per_file_maps_into_old_key_to_set_of_new_ids(self):
        merged = migrate_module().merge_id_maps([
            {'a__b__0': 'a_door_0', 'c__d__1': 'c_door_0'},
            {'a__b__0': 'a_door_1'},
            {},
        ])

        self.assertEqual(merged, {'a__b__0': {'a_door_0', 'a_door_1'}, 'c__d__1': {'c_door_0'}})


class MigrateDoorStatusTests(SimpleTestCase):
    def migrate(self, door_status, id_maps):
        return migrate_module().migrate_door_status(door_status, id_maps)

    def test_renames_an_old_key_with_one_candidate_and_keeps_its_value(self):
        result = self.migrate({'a__b__0': 'LOCKED', 'x_door_0': 'OPEN'}, {'a__b__0': {'a_door_0'}})

        self.assertEqual(result.new_status, {'a_door_0': 'LOCKED', 'x_door_0': 'OPEN'})
        self.assertEqual(result.renamed, [('a__b__0', 'a_door_0')])

    def test_an_explicit_key_is_never_touched(self):
        result = self.migrate({'a_door_0': 'SEALED'}, {'a__b__0': {'a_door_0'}})

        self.assertEqual(result.new_status, {'a_door_0': 'SEALED'})
        self.assertEqual(result.renamed, [])

    def test_when_old_and_new_keys_both_exist_the_new_value_wins_and_the_old_key_is_dropped(self):
        result = self.migrate({'a__b__0': 'LOCKED', 'a_door_0': 'OPEN'}, {'a__b__0': {'a_door_0'}})

        self.assertEqual(result.new_status, {'a_door_0': 'OPEN'})
        self.assertEqual(result.renamed, [('a__b__0', 'a_door_0')])

    def test_a_key_with_two_candidate_ids_is_left_unchanged_and_reported(self):
        result = self.migrate({'a__b__0': 'LOCKED'}, {'a__b__0': {'a_door_0', 'a_door_1'}})

        self.assertEqual(result.new_status, {'a__b__0': 'LOCKED'})
        self.assertEqual(result.ambiguous, ['a__b__0'])
        self.assertEqual(result.renamed, [])

    def test_broken_becomes_damaged_and_unknown_values_are_listed_but_kept(self):
        result = self.migrate({'a_door_0': 'BROKEN', 'a_door_1': 'AJAR', 'a_door_2': 'OPEN'}, {})

        self.assertEqual(result.new_status, {'a_door_0': 'DAMAGED', 'a_door_1': 'AJAR', 'a_door_2': 'OPEN'})
        self.assertEqual(result.broken_rewritten, ['a_door_0'])
        self.assertEqual(result.unknown_values, [('a_door_1', 'AJAR')])

    def test_a_broken_value_is_rewritten_under_its_new_key(self):
        result = self.migrate({'a__b__0': 'BROKEN'}, {'a__b__0': {'a_door_0'}})

        self.assertEqual(result.new_status, {'a_door_0': 'DAMAGED'})

    def test_running_it_twice_changes_nothing_the_second_time(self):
        id_maps = {'a__b__0': {'a_door_0'}}
        first = self.migrate({'a__b__0': 'BROKEN', 'z': 'OPEN'}, id_maps)
        second = self.migrate(first.new_status, id_maps)

        self.assertEqual(second.new_status, first.new_status)
        self.assertFalse(second.changed)
        self.assertTrue(first.changed)

    def test_a_non_mapping_status_is_returned_as_is(self):
        result = self.migrate(None, {'a__b__0': {'a_door_0'}})

        self.assertIsNone(result.new_status)
        self.assertFalse(result.changed)


class StateMigrationCommandTests(DataDirTestCase):
    CRONUS_KEY = 'muthur__corridor_a__0'
    CRONUS_NEW_ID = 'muthur_door_0'

    def put_ships(self):
        self.put(CRONUS, fixture_text('cronus'))
        self.put(DEMETER, fixture_text('demeter'))

    def door_status(self):
        return active_view_store.get_state()['encounter_door_status']

    def test_real_run_renames_derived_keys_to_the_pinned_ids_keeping_status(self):
        self.put_ships()
        active_view_store.update_state(
            encounter_door_status={self.CRONUS_KEY: 'LOCKED', 'main_airlock__corridor_a__1': 'SEALED', 'kept_id': 'OPEN'}
        )

        output = self.run_command()

        self.assertEqual(
            self.door_status(),
            {self.CRONUS_NEW_ID: 'LOCKED', 'main_airlock_door_0': 'SEALED', 'kept_id': 'OPEN'},
        )
        self.assertIn(f'{self.CRONUS_KEY} -> {self.CRONUS_NEW_ID}', output)
        self.assertIn('Restart the server', output)

    def test_broken_state_values_become_damaged(self):
        self.put_ships()
        active_view_store.update_state(encounter_door_status={self.CRONUS_KEY: 'BROKEN'})

        self.run_command()

        self.assertEqual(self.door_status(), {self.CRONUS_NEW_ID: 'DAMAGED'})

    def test_dry_run_leaves_the_state_file_untouched_but_prints_the_renames(self):
        self.put_ships()
        active_view_store.update_state(encounter_door_status={self.CRONUS_KEY: 'LOCKED'})
        before = active_view_store._STATE_PATH.read_bytes()

        output = self.run_command('--dry-run')

        self.assertEqual(active_view_store._STATE_PATH.read_bytes(), before)
        self.assertEqual(self.door_status(), {self.CRONUS_KEY: 'LOCKED'})
        self.assertIn(f'State: {self.CRONUS_KEY} -> {self.CRONUS_NEW_ID}', output)

    def test_a_key_that_maps_to_different_ids_in_two_files_is_reported_and_left_alone(self):
        header = (
            'decks:\n- id: main\n  name: Main\n  level: 1\n  rooms:\n'
            '  - {id: a, name: A, rects: [{x: 0, y: 0, w: 4, h: 4}]}\n'
            '  - {id: b, name: B, rects: [{x: 4, y: 0, w: 4, h: 4}]}\n'
            '  - {id: c, name: C, rects: [{x: 0, y: 4, w: 4, h: 4}]}\n  doors:\n'
        )
        door_ab = '  - {rooms: [a, b], type: standard, status: OPEN, along: 0.5}\n'
        door_ac = '  - {id: a_door_0, rooms: [a, c], type: standard, status: OPEN, along: 0.5}\n'
        self.put('ships/one/deckplan.yaml', header + door_ab)
        self.put('ships/two/deckplan.yaml', header + door_ab + door_ac)
        active_view_store.update_state(encounter_door_status={'a__b__0': 'LOCKED'})

        output = self.run_command()

        self.assertEqual(self.door_status(), {'a__b__0': 'LOCKED'})
        self.assertIn('ambiguous', output.lower())
        self.assertIn('a__b__0', output)

    def test_state_is_migrated_before_files_are_written_and_a_rerun_finishes_the_job(self):
        self.put_ships()
        active_view_store.update_state(encounter_door_status={self.CRONUS_KEY: 'LOCKED', 'broken_one': 'BROKEN'})
        real_write = gm_data_files_writer()
        calls = []

        def flaky_write(path, text):
            calls.append(path)
            if len(calls) == 2:
                raise OSError('disk full')
            return real_write(path, text)

        with mock.patch('core.views.gm_data_files.safe_write_yaml', side_effect=flaky_write):
            with self.assertRaises((CommandError, OSError)):
                self.run_command()

        self.assertEqual(self.door_status(), {self.CRONUS_NEW_ID: 'LOCKED', 'broken_one': 'DAMAGED'})
        self.assertNotIn(b'along', self.read(CRONUS))
        self.assertFalse(all('id' in door for door in self.doors_of(self.read(DEMETER))))

        output = self.run_command()

        self.assertTrue(all('id' in door for door in self.doors_of(self.read(DEMETER))))
        self.assertEqual(self.total_counts(output)['changed'], 1)
        self.assertEqual(self.door_status(), {self.CRONUS_NEW_ID: 'LOCKED', 'broken_one': 'DAMAGED'})
        self.run_command('--check')


def gm_data_files_writer():
    from core.views import gm_data_files
    return gm_data_files.safe_write_yaml
