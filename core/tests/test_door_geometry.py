"""
Door geometry port tests (Phase 37 Plan 03, DOOR-01).

core/door_geometry.py is a line-for-line Python port of the relational (along)
door geometry in src/components/domain/encounter/doors/doorNormalizer.ts. The
oracle is core/tests/fixtures/doors/before_snapshots.json, recorded by the real
TypeScript normalizer (plan 37-02) before it stopped supporting `along`.
"""
import json
from pathlib import Path

import yaml
from django.test import SimpleTestCase

from core.door_geometry import (
    DoorGeometryError,
    Seg,
    find_all_shared_edges,
    find_shared_edge,
    normal_angle_deg,
    resolve_along,
    seg_length,
)

FIXTURES = Path(__file__).resolve().parent / 'fixtures' / 'doors'
SNAPSHOT_PATH = FIXTURES / 'before_snapshots.json'
ALL_SLUGS = ['campaign_ship', 'base_alpha', 'cronus', 'demeter', 'patrol_gunboat', 'somnus']

POS_TOL = 1e-6


def _load_snapshots():
    with open(SNAPSHOT_PATH, encoding='utf-8') as fh:
        return json.load(fh)['slugs']


def _load_legacy(slug):
    with open(FIXTURES / 'legacy' / f'{slug}.deckplan.yaml', encoding='utf-8') as fh:
        return yaml.safe_load(fh)


def _resolve_snapshot_doors(slug):
    """Resolve every `along` door of a legacy fixture; yield (entry, result)."""
    root = _load_legacy(slug)
    decks = {deck['id']: deck for deck in root['decks']}
    for entry in _load_snapshots()[slug]['doors']:
        if entry['form'] != 'along':
            continue
        deck = decks[entry['deck']]
        rooms_by_id = {room['id']: room for room in deck['rooms']}
        door = deck['doors'][entry['index']]
        label = f"{slug}/{entry['deck']}/{entry['index']}/{'+'.join(entry['rooms'])}"
        yield slug, entry, resolve_along(door, rooms_by_id, label)


def _rect_room(room_id, *rects):
    return {'id': room_id, 'rects': [dict(zip('xywh', r)) for r in rects]}


class RectSharedEdgeTests(SimpleTestCase):
    def test_base_alpha_along_doors_match_oracle(self):
        compared = 0
        for slug, entry, result in _resolve_snapshot_doors('base_alpha'):
            want = entry['resolved']
            msg = (f"{slug} deck={entry['deck']} index={entry['index']}: "
                   f"got ({result.x}, {result.y}) angle {result.angle}, "
                   f"want ({want['x']}, {want['y']}) angle {want['angle']}")
            self.assertAlmostEqual(result.x, want['x'], delta=1e-9, msg=msg)
            self.assertAlmostEqual(result.y, want['y'], delta=1e-9, msg=msg)
            self.assertEqual(result.angle, want['angle'], msg)
            compared += 1
        self.assertEqual(compared, 3)

    def test_adjacent_rects_share_longest_run_counted_once(self):
        a = _rect_room('a', (0, 0, 2, 2))
        b = _rect_room('b', (2, 0, 2, 2))
        shared = find_shared_edge(a, b)
        self.assertEqual(sorted([shared.a, shared.b]), [(2.0, 0.0), (2.0, 2.0)])
        self.assertAlmostEqual(seg_length(shared), 2.0, places=9)
        self.assertEqual(len(find_all_shared_edges(a, b)), 1)

    def test_longest_run_wins_over_shorter_run(self):
        # L-shaped room b touches a on a 1-cell run (top) and a 3-cell run (side).
        a = _rect_room('a', (0, 0, 3, 3))
        b = _rect_room('b', (3, 0, 2, 3), (0, 3, 1, 1))
        runs = find_all_shared_edges(a, b)
        self.assertEqual(len(runs), 2)
        self.assertAlmostEqual(seg_length(find_shared_edge(a, b)), 3.0, places=9)

    def test_equal_length_runs_keep_encounter_order(self):
        # Two 1-cell runs of equal length: the stable sort keeps the first found.
        a = _rect_room('a', (0, 0, 1, 3))
        b = _rect_room('b', (1, 0, 1, 1), (1, 2, 1, 1))
        runs = find_all_shared_edges(a, b)
        self.assertEqual(len(runs), 2)
        self.assertEqual(find_shared_edge(a, b), runs[0])

    def test_normal_angle_horizontal_and_vertical(self):
        self.assertEqual(normal_angle_deg(Seg((0, 0), (5, 0))), 0)
        self.assertEqual(normal_angle_deg(Seg((0, 0), (0, 5))), 90)

    def test_resolve_along_horizontal_and_vertical_edge(self):
        rooms = {
            'a': _rect_room('a', (0, 0, 4, 2)),
            'b': _rect_room('b', (0, 2, 4, 2)),
            'c': _rect_room('c', (4, 0, 2, 2)),
        }
        horiz = resolve_along({'rooms': ['a', 'b'], 'along': 0.5}, rooms, 'h')
        self.assertEqual((horiz.x, horiz.y, horiz.angle), (2.0, 2.0, 0))
        vert = resolve_along({'rooms': ['a', 'c'], 'along': 0.5}, rooms, 'v')
        self.assertEqual((vert.x, vert.y, vert.angle), (4.0, 1.0, 90))
        self.assertEqual(len(vert.wall), 1)


class ResolveAlongErrorTests(SimpleTestCase):
    def setUp(self):
        self.rooms = {
            'a': _rect_room('a', (0, 0, 4, 2)),
            'b': _rect_room('b', (0, 2, 4, 2)),
            'far': _rect_room('far', (20, 20, 2, 2)),
        }

    def _assert_label(self, door, label):
        with self.assertRaises(DoorGeometryError) as ctx:
            resolve_along(door, self.rooms, label)
        self.assertIn(label, str(ctx.exception))

    def test_width_longer_than_edge(self):
        self._assert_label({'rooms': ['a', 'b'], 'along': 0.5, 'width': 5}, 'door-width-label')

    def test_along_places_door_off_the_edge(self):
        self._assert_label({'rooms': ['a', 'b'], 'along': 0.01, 'width': 1}, 'door-off-edge-label')
        self._assert_label({'rooms': ['a', 'b'], 'along': 0.99, 'width': 1}, 'door-off-edge-label-2')

    def test_unknown_room(self):
        self._assert_label({'rooms': ['a', 'nope'], 'along': 0.5}, 'door-unknown-label')

    def test_no_shared_boundary(self):
        self._assert_label({'rooms': ['a', 'far'], 'along': 0.5}, 'door-no-share-label')
