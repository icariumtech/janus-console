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
"""
from pathlib import Path

import yaml
from django.test import TestCase

from core.data_loader import DataLoader

# Repo data directory (not settings.DATA_DIR, which a deployment may repoint).
DATA_ROOT = Path(__file__).resolve().parents[2] / 'data'


def _repo_deckplans():
    return sorted(DATA_ROOT.glob('**/deckplan.yaml'))


def _decks(path):
    with open(path, encoding='utf-8') as fh:
        data = yaml.safe_load(fh) or {}
    return data.get('decks') or []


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
