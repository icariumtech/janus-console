"""
Repo-wide deckplan integrity tests (Phase 35 Plan 02, D-19 / D-20).

Stacked ghost decks look rooms up in ONE flat room-visibility map keyed by room
id, so a room id that exists on two decks of a location would show or hide the
wrong room. These tests scan every deckplan.yaml in the repo data directory and
pin:
  - room ids are unique across all decks of a deckplan
  - decks of a deckplan have distinct levels
  - door / POI / detail room references resolve to a room on their own deck
  - the campaign ship stacks lower_deck (level 1) below main_deck (level 2)
  - every shaft (Phase 36 D-15) validates clean and the campaign ship carries
    a drawable ladder and a drawable elevator
  - the loader logs a bad shaft once per file version and never fails to load
"""
import os
import tempfile
from pathlib import Path

import yaml
from django.test import TestCase

from core.data_loader import DataLoader
from core.door_contract import structural_errors
from core.encounter_shafts import reset_shaft_warnings, validate_shafts

# Repo data directory (not settings.DATA_DIR, which a deployment may repoint).
DATA_ROOT = Path(__file__).resolve().parents[2] / 'data'


def _repo_deckplans():
    return sorted(DATA_ROOT.glob('**/deckplan.yaml'))


def _root(path):
    with open(path, encoding='utf-8') as fh:
        return yaml.safe_load(fh) or {}


def _decks(path):
    return _root(path).get('decks') or []


def _rel(path):
    return str(path.relative_to(DATA_ROOT))


def _room_ids(deck):
    return {r.get('id') for r in (deck.get('rooms') or []) if isinstance(r, dict)}


class DeckplanDataIntegrityTests(TestCase):
    """Guards on every deckplan.yaml under the repo data directory."""

    def test_glob_finds_deckplans(self):
        """Guard: a wrong root must not let the other scans pass vacuously."""
        self.assertGreaterEqual(len(_repo_deckplans()), 4)

    def test_room_ids_unique_across_decks(self):
        """D-19: no room id appears on more than one deck of a deckplan."""
        collisions = {}
        for path in _repo_deckplans():
            seen = {}
            for deck in _decks(path):
                for rid in _room_ids(deck):
                    seen.setdefault(rid, []).append(deck.get('id'))
            dupes = {rid: sorted(decks) for rid, decks in seen.items() if len(decks) > 1}
            if dupes:
                collisions[_rel(path)] = dupes
        self.assertEqual(collisions, {})

    def test_deck_levels_are_distinct(self):
        """Within a deckplan every deck has its own level."""
        clashes = {}
        for path in _repo_deckplans():
            levels = {}
            for deck in _decks(path):
                levels.setdefault(deck.get('level'), []).append(deck.get('id'))
            dupes = {lvl: ids for lvl, ids in levels.items() if len(ids) > 1}
            if dupes:
                clashes[_rel(path)] = dupes
        self.assertEqual(clashes, {})

    def test_references_resolve_on_their_own_deck(self):
        """Door, POI and detail room references name a room on the same deck."""
        unresolved = {}
        for path in _repo_deckplans():
            for deck in _decks(path):
                known = _room_ids(deck)
                refs = []
                for door in deck.get('doors') or []:
                    if not isinstance(door, dict):
                        continue
                    rooms = door.get('rooms')
                    if isinstance(rooms, list):
                        refs += [r for r in rooms if r is not None]
                    for key in ('room_a', 'room_b'):
                        if door.get(key) is not None:
                            refs.append(door[key])
                for key in ('poi', 'details'):
                    for entry in deck.get(key) or []:
                        if isinstance(entry, dict) and entry.get('room') is not None:
                            refs.append(entry['room'])
                missing = sorted({r for r in refs if r not in known})
                if missing:
                    unresolved[f'{_rel(path)}::{deck.get("id")}'] = missing
        self.assertEqual(unresolved, {})

    def test_campaign_ship_level_order(self):
        """D-20: lower_deck is level 1, main_deck level 2, main_deck is the default."""
        ship_dir = DATA_ROOT / 'campaign' / 'ship'
        decks = {d['id']: d for d in _decks(ship_dir / 'deckplan.yaml')}
        self.assertEqual(decks['lower_deck']['level'], 1)
        self.assertEqual(decks['main_deck']['level'], 2)
        defaults = [d['id'] for d in decks.values() if d.get('default') is True]
        self.assertEqual(defaults, ['main_deck'])

        loaded = DataLoader(str(DATA_ROOT)).load_deckplan(str(ship_dir))
        self.assertEqual(loaded['total_decks'], 2)
        self.assertEqual([d['id'] for d in loaded['decks']], ['lower_deck', 'main_deck'])

    def test_shafts_valid_across_repo_deckplans(self):
        """Test Y5 (D-15 item 1, D-23): no repo deckplan carries a shaft issue, its `shafts:` block included.

        A bad size or an entry with no stops in any repo deckplan fails here."""
        bad = {}
        for path in _repo_deckplans():
            root = _root(path)
            issues = validate_shafts(root.get('decks') or [], root.get('shafts'))['issues']
            if issues:
                bad[_rel(path)] = issues
        self.assertEqual(bad, {})

    def test_door_structure_valid_across_repo_deckplans(self):
        """Phase 37 (DOOR-01): every door of every repo deckplan has an explicit unique id and a fixed position.

        Lists each file and door label that breaks a structural rule (no `along`, a position, an id, a
        known status). The glob guard above stops this from passing on an empty scan."""
        bad = {}
        for path in _repo_deckplans():
            issues = structural_errors(_decks(path))
            if issues:
                bad[_rel(path)] = [issue.message for issue in issues]
        self.assertEqual(bad, {})

    def test_campaign_ship_has_authored_shafts(self):
        """Guard: the scan above must not pass vacuously on the campaign ship."""
        report = validate_shafts(_decks(DATA_ROOT / 'campaign' / 'ship' / 'deckplan.yaml'))
        shafts = report['shafts']
        self.assertEqual(report['issues'], [])
        for shaft_id, kind in (('main_ladder', 'ladder'), ('main_elevator', 'elevator')):
            self.assertIn(shaft_id, shafts)
            self.assertEqual(shafts[shaft_id]['kind'], kind)
            self.assertEqual(
                sorted(stop['deck'] for stop in shafts[shaft_id]['stops']),
                ['lower_deck', 'main_deck'],
            )


def _write_deckplan(directory, shaft_stops, extra=None):
    """Write a two-deck deckplan whose ladder `L` stops are `shaft_stops` (x for lower, x for upper).

    `extra` is merged into the root mapping (for example a `shafts:` block)."""
    def deck(deck_id, level, x):
        return {
            'id': deck_id, 'level': level, 'name': deck_id,
            'rooms': [{
                'id': f'{deck_id}_room', 'name': 'R',
                'polygon': [[0, 0], [10, 0], [10, 10], [0, 10]],
                'poi': [{'icon': 'ladder', 'label': 'Ladder', 'shaft': 'L', 'position': {'x': x, 'y': 5}}],
            }],
        }
    path = Path(directory) / 'deckplan.yaml'
    with open(path, 'w', encoding='utf-8') as fh:
        yaml.safe_dump({
            'decks': [deck('low', 1, shaft_stops[0]), deck('high', 2, shaft_stops[1])], **(extra or {}),
        }, fh)
    return path


class LoaderShaftWarningTests(TestCase):
    """D-15 item 2: load_deckplan logs a bad shaft once per file version."""

    def setUp(self):
        reset_shaft_warnings()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.loader = DataLoader(self.tmp.name)

    def test_misaligned_shaft_warns_once_per_file_version(self):
        path = _write_deckplan(self.tmp.name, (2, 8))
        with self.assertLogs('core.encounter_shafts', level='WARNING') as first:
            self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(first.records), 1)
        message = first.records[0].getMessage()
        self.assertIn('L', message)
        self.assertIn(str(path), message)

        with self.assertNoLogs('core.encounter_shafts', level='WARNING'):
            self.loader.load_deckplan(self.tmp.name)

        later = path.stat().st_mtime + 10
        os.utime(path, (later, later))
        with self.assertLogs('core.encounter_shafts', level='WARNING') as third:
            self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(third.records), 1)

    def test_valid_shaft_does_not_warn(self):
        _write_deckplan(self.tmp.name, (5, 5))
        with self.assertNoLogs('core.encounter_shafts', level='WARNING'):
            loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(loaded['total_decks'], 2)

    def test_load_result_keys_and_order_unchanged(self):
        _write_deckplan(self.tmp.name, (2, 8))
        loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(
            sorted(loaded), ['decks', 'default_view', 'hull', 'shafts', 'total_decks'],
        )
        self.assertEqual([d['id'] for d in loaded['decks']], ['low', 'high'])

    def test_the_shafts_block_is_returned_when_it_is_a_mapping(self):
        # Test Z3 (D-23)
        block = {'L': {'size': {'w': 3, 'h': 2}}}
        _write_deckplan(self.tmp.name, (5, 5), {'shafts': block})
        self.assertEqual(self.loader.load_deckplan(self.tmp.name)['shafts'], block)

    def test_the_shafts_key_is_an_empty_mapping_when_absent_null_or_not_a_mapping(self):
        # Test Z3 (D-23): the loader keeps only a mapping; the validation of its content is plan 36-19.
        _write_deckplan(self.tmp.name, (5, 5))
        self.assertEqual(self.loader.load_deckplan(self.tmp.name)['shafts'], {})
        for label, value in (('null', None), ('list', [{'L': {'size': {'w': 3, 'h': 2}}}]),
                             ('string', 'L'), ('number', 4)):
            with self.subTest(label):
                _write_deckplan(self.tmp.name, (5, 5), {'shafts': value})
                loaded = self.loader.load_deckplan(self.tmp.name)
                self.assertEqual(loaded['shafts'], {})
                self.assertEqual(loaded['total_decks'], 2)

    def test_the_missing_file_early_return_has_an_empty_shafts_key(self):
        # Test Z3 (D-23)
        loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(loaded, {
            'decks': [], 'hull': None, 'total_decks': 0, 'default_view': loaded['default_view'], 'shafts': {},
        })

    def test_malformed_shaft_data_never_breaks_loading(self):
        path = Path(self.tmp.name) / 'deckplan.yaml'
        with open(path, 'w', encoding='utf-8') as fh:
            yaml.safe_dump({'decks': [
                {'id': 'a', 'level': 1, 'rooms': 'not-a-list'},
                {'id': 'b', 'level': 2, 'rooms': [{
                    'id': 'r', 'polygon': [[0, 0], [4, 0], [4, 4]],
                    'poi': [{'icon': 'ladder', 'shaft': ['bad'], 'position': {'x': 1, 'y': 1}}],
                }]},
            ]}, fh)
        loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(loaded['total_decks'], 2)

    def test_huge_int_coordinates_never_break_loading(self):
        """T-36-10: a shaft whose stop difference overflows a float still loads (and warns misaligned)."""
        _write_deckplan(self.tmp.name, (10 ** 308, -10 ** 308))
        with self.assertLogs('core.encounter_shafts', level='WARNING'):
            loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(loaded['total_decks'], 2)


class LoaderShaftSizeWarningTests(TestCase):
    """Test Y4 (D-23, D-15): load_deckplan logs an unusable size or an entry with no stops once per file version."""

    def setUp(self):
        reset_shaft_warnings()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.loader = DataLoader(self.tmp.name)

    def test_an_unusable_size_warns_once_per_file_version_and_the_shaft_still_loads(self):
        block = {'L': {'size': {'w': 0, 'h': 2}}}
        path = _write_deckplan(self.tmp.name, (5, 5), {'shafts': block})
        with self.assertLogs('core.encounter_shafts', level='WARNING') as first:
            loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(first.records), 1)
        message = first.records[0].getMessage()
        self.assertIn(str(path), message)
        self.assertIn("'L'", message)
        self.assertIn('1 by 1', message)
        self.assertIn('20', message)
        # The shaft still loads and is drawn 1 by 1; the authored block is returned as written.
        report = validate_shafts(loaded['decks'], loaded['shafts'])
        self.assertEqual([s['deck'] for s in report['shafts']['L']['stops']], ['low', 'high'])
        self.assertEqual(report['shafts']['L']['size'], {'w': 1, 'h': 1})
        self.assertEqual(loaded['shafts'], block)

        with self.assertNoLogs('core.encounter_shafts', level='WARNING'):
            self.loader.load_deckplan(self.tmp.name)

        later = path.stat().st_mtime + 10
        os.utime(path, (later, later))
        with self.assertLogs('core.encounter_shafts', level='WARNING') as third:
            self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(third.records), 1)

    def test_a_usable_size_does_not_warn(self):
        _write_deckplan(self.tmp.name, (5, 5), {'shafts': {'L': {'size': {'w': 3, 'h': 2}}}})
        with self.assertNoLogs('core.encounter_shafts', level='WARNING'):
            self.loader.load_deckplan(self.tmp.name)

    def test_an_entry_with_no_stops_warns_once(self):
        _write_deckplan(self.tmp.name, (5, 5), {'shafts': {'Q': {'size': {'w': 2, 'h': 2}}}})
        with self.assertLogs('core.encounter_shafts', level='WARNING') as first:
            loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(first.records), 1)
        self.assertIn("'Q'", first.records[0].getMessage())
        self.assertIn('ignored', first.records[0].getMessage())
        self.assertEqual(loaded['total_decks'], 2)
        with self.assertNoLogs('core.encounter_shafts', level='WARNING'):
            self.loader.load_deckplan(self.tmp.name)

    def test_an_authored_id_cannot_start_a_new_log_line(self):
        # T-36-33: the id is formatted with percent-r.
        evil = 'x\nCRITICAL forged line'
        _write_deckplan(self.tmp.name, (5, 5), {'shafts': {evil: {'size': {'w': 0, 'h': 2}}}})
        with self.assertLogs('core.encounter_shafts', level='WARNING') as logs:
            self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(logs.records), 2)
        for record in logs.records:
            self.assertNotIn('\n', record.getMessage())
            self.assertNotIn('\r', record.getMessage())

    def test_a_shafts_block_that_is_a_list_loads_and_logs_once(self):
        _write_deckplan(self.tmp.name, (5, 5), {'shafts': [{'L': {'size': {'w': 3, 'h': 2}}}]})
        with self.assertLogs('core.encounter_shafts', level='WARNING') as logs:
            loaded = self.loader.load_deckplan(self.tmp.name)
        self.assertEqual(len(logs.records), 1)
        self.assertEqual(loaded['shafts'], {})
        self.assertEqual(loaded['total_decks'], 2)

    def test_a_malformed_block_never_breaks_loading(self):
        # T-36-42
        for label, block in (
            ('huge integers', {'L': {'size': {'w': 10 ** 400, 'h': -10 ** 400}}}),
            ('nested lists', {'L': {'size': {'w': [[1]], 'h': [[[2]]]}}}),
            ('entry is a list', {'L': [[1, 2], [3]]}),
            ('odd keys', {5: {'size': {'w': 1, 'h': 1}}, None: 3, 'L': {'size': 'big'}}),
        ):
            with self.subTest(label):
                reset_shaft_warnings()
                _write_deckplan(self.tmp.name, (5, 5), {'shafts': block})
                with self.assertLogs('core.encounter_shafts', level='WARNING'):
                    loaded = self.loader.load_deckplan(self.tmp.name)
                self.assertEqual(loaded['total_decks'], 2)
