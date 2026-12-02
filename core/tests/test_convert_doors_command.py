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

import yaml
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, override_settings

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
