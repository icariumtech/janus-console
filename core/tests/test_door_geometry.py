"""
Door geometry port tests (Phase 37 Plan 03, DOOR-01).

core/door_geometry.py is a line-for-line Python port of the relational (along)
door geometry in src/components/domain/encounter/doors/doorNormalizer.ts. The
oracle is core/tests/fixtures/doors/before_snapshots.json, recorded by the real
TypeScript normalizer (plan 37-02) before it stopped supporting `along`.
"""
import json
import math
from pathlib import Path

import yaml
from django.test import SimpleTestCase

from core.door_geometry import (
    DoorGeometryError,
    Seg,
    SnapResult,
    circle_room_boundary,
    distance_to_wall,
    exterior_polyline,
    find_all_shared_edges,
    find_shared_edge,
    merge_collinear_adjacent,
    normal_angle_deg,
    polyline_length,
    polyline_point_at,
    resolve_along,
    room_boundary,
    seg_length,
    snap_to_wall,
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


class AllLegacyAlongDoorsOracleTests(SimpleTestCase):
    def test_all_117_along_doors_match_snapshot(self):
        compared = 0
        slugs_seen = set()
        for slug in ALL_SLUGS:
            for _, entry, result in _resolve_snapshot_doors(slug):
                want = entry['resolved']
                msg = (f"{slug} deck={entry['deck']} index={entry['index']}: "
                       f"got ({result.x}, {result.y}) angle {result.angle}, "
                       f"want ({want['x']}, {want['y']}) angle {want['angle']}")
                self.assertAlmostEqual(result.x, want['x'], delta=POS_TOL, msg=msg)
                self.assertAlmostEqual(result.y, want['y'], delta=POS_TOL, msg=msg)
                self.assertEqual(result.angle, want['angle'], msg)
                self.assertGreaterEqual(len(result.wall), 1, msg)
                slugs_seen.add(slug)
                compared += 1
        self.assertEqual(compared, 117)
        self.assertEqual(slugs_seen, {'campaign_ship', 'base_alpha', 'cronus',
                                      'patrol_gunboat', 'somnus'})

    def test_cronus_exterior_doors_resolve_through_the_polyline_walk(self):
        wanted = {('deck_b', 'vestibule_1'), ('deck_b', 'vestibule_2'),
                  ('deck_c', 'ventral_airlock')}
        found = set()
        for slug, entry, result in _resolve_snapshot_doors('cronus'):
            if len(entry['rooms']) == 1:
                found.add((entry['deck'], entry['rooms'][0]))
                self.assertGreater(len(result.wall), 1)
        self.assertTrue(wanted <= found, f'missing exterior doors: {wanted - found}')


class ShapeBoundaryTests(SimpleTestCase):
    def test_circle_boundary_is_a_64_gon(self):
        segs = circle_room_boundary({'cx': 5, 'cy': 4, 'r': 3})
        self.assertEqual(len(segs), 64)
        self.assertEqual(segs[0].a, (5 + 3 * math.cos(0), 4 + 3 * math.sin(0)))
        a2 = (1 / 64) * math.pi * 2
        self.assertEqual(segs[0].b, (5 + 3 * math.cos(a2), 4 + 3 * math.sin(a2)))
        self.assertEqual(room_boundary({'circle': {'cx': 5, 'cy': 4, 'r': 3}}), segs)

    def test_circle_exterior_polyline_closes_the_loop(self):
        pts = exterior_polyline({'circle': {'cx': 0, 'cy': 0, 'r': 2}})
        self.assertEqual(len(pts), 65)
        self.assertAlmostEqual(pts[0][0], pts[-1][0], places=9)
        self.assertAlmostEqual(pts[0][1], pts[-1][1], places=9)

    def test_polygon_with_hole_shares_an_edge_on_the_hole_boundary(self):
        outer = {'id': 'outer', 'polygon': [[0, 0], [10, 0], [10, 10], [0, 10]],
                 'holes': [[[3, 3], [7, 3], [7, 7], [3, 7]]]}
        inner = _rect_room('inner', (3, 3, 4, 4))
        runs = find_all_shared_edges(outer, inner)
        self.assertEqual(len(runs), 4)
        for run in runs:
            self.assertAlmostEqual(seg_length(run), 4.0, places=9)
        door = resolve_along({'rooms': ['outer', 'inner'], 'along': 0.5}, {
            'outer': outer, 'inner': inner}, 'hole-door')
        self.assertIn((door.x, door.y), [(5.0, 3.0), (7.0, 5.0), (5.0, 7.0), (3.0, 5.0)])

    def test_polygon_room_never_falls_through_to_rects(self):
        poly_room = {'id': 'p', 'polygon': [[0, 0], [4, 0], [4, 4], [0, 4]],
                     'rects': [{'x': 20, 'y': 20, 'w': 2, 'h': 2}]}
        other = _rect_room('r', (20, 22, 2, 2))
        self.assertEqual(find_all_shared_edges(poly_room, other), [])
        self.assertEqual(len(room_boundary(poly_room)), 4)

    def test_rect_exterior_walk_and_arc_length(self):
        pts = exterior_polyline(_rect_room('r', (0, 0, 2, 2)))
        self.assertEqual(len(pts), 9)
        self.assertAlmostEqual(polyline_length(pts), 8.0, places=9)
        at = polyline_point_at(pts, 0.5)
        self.assertEqual(at[0], (2, 2))
        self.assertEqual(normal_angle_deg(at[1]), 90)
        at = polyline_point_at(pts, 0.125)
        self.assertEqual(at[0], (1, 0))
        self.assertEqual(normal_angle_deg(at[1]), 0)

    def test_polyline_point_at_clamps_past_the_end(self):
        pts = [(0, 0), (1, 0)]
        at = polyline_point_at(pts, 1.5)
        self.assertEqual(at[0], (1, 0))
        self.assertIsNone(polyline_point_at([(0, 0)], 0.5))

    def test_exterior_door_resolves_on_rect_room(self):
        rooms = {'r': _rect_room('r', (0, 0, 2, 2))}
        res = resolve_along({'rooms': ['r'], 'along': 0.5}, rooms, 'ext')
        self.assertEqual((res.x, res.y, res.angle), (2, 2, 90))
        self.assertEqual(len(res.wall), 8)

    def test_exterior_door_without_boundary_raises_with_label(self):
        for room in ({'id': 'empty'}, {'id': 'empty', 'rects': []}):
            with self.assertRaises(DoorGeometryError) as ctx:
                resolve_along({'rooms': ['empty'], 'along': 0.5}, {'empty': room}, 'no-boundary-label')
            self.assertIn('no-boundary-label', str(ctx.exception))


class MergeNegativeZeroTests(SimpleTestCase):
    def test_runs_only_merge_when_negative_zero_is_normalised(self):
        # The second segment points up, so its normalised direction is (-0.0, 1.0).
        # JavaScript prints -0 as 0.00000000; without the same normalisation the
        # two collinear runs would fall into separate groups and never join.
        down = Seg((2.0, 0.0), (2.0, 1.0))
        up = Seg((2.0, 2.0), (2.0, 1.0))
        merged = merge_collinear_adjacent([down, up])
        self.assertEqual(len(merged), 1)
        self.assertAlmostEqual(seg_length(merged[0]), 2.0, places=9)


ON_WALL_TOL = 1e-4  # EPS * 100: the tolerance resolveBPos enforces on a position door


class SnapToWallTests(SimpleTestCase):
    HORIZ = (Seg((0, 0), (10, 0)),)
    DIAG_10_5 = (Seg((0, 0), (10, 5)),)
    DIAG_7_3 = (Seg((0, 0), (7, 3)),)

    def test_off_quarter_point_snaps_to_the_quarter_cell(self):
        res = snap_to_wall(3.3, 0, self.HORIZ)
        self.assertIsInstance(res, SnapResult)
        self.assertEqual((res.x, res.y, res.snapped, res.decimals), (3.25, 0.0, True, 2))

    def test_point_already_on_a_quarter_is_unchanged(self):
        res = snap_to_wall(3.25, 0.0, self.HORIZ)
        self.assertEqual((res.x, res.y, res.snapped, res.decimals), (3.25, 0.0, True, 2))

    def test_rounded_point_on_the_wall_end_point_is_accepted(self):
        res = snap_to_wall(9.9, 0, self.HORIZ)
        self.assertEqual((res.x, res.y, res.snapped), (10.0, 0.0, True))

    def test_rounded_point_beyond_the_end_point_is_rejected(self):
        # 10.1 rounds to 10.0 (on the end point) but 10.2 rounds to 10.25, 0.25 past it.
        res = snap_to_wall(10.2, 0, self.HORIZ)
        self.assertFalse(res.snapped)
        self.assertGreater(distance_to_wall((10.25, 0.0), self.HORIZ), ON_WALL_TOL)

    def test_diagonal_point_whose_quarter_is_off_the_line_keeps_3_decimals(self):
        res = snap_to_wall(3.7, 1.85, self.DIAG_10_5)
        self.assertFalse(res.snapped)
        self.assertEqual((res.x, res.y, res.decimals), (3.7, 1.85, 3))
        self.assertGreater(distance_to_wall((3.75, 1.75), self.DIAG_10_5), 0.1)

    def test_three_decimals_off_the_band_fall_through_to_four(self):
        x, y = 7 / 3, 1.0
        self.assertGreater(distance_to_wall((round(x, 3), round(y, 3)), self.DIAG_7_3), ON_WALL_TOL)
        expected = next(
            n for n in (3, 4, 5, 6)
            if distance_to_wall((round(x, n), round(y, n)), self.DIAG_7_3) <= ON_WALL_TOL
        )
        self.assertEqual(expected, 4)
        res = snap_to_wall(x, y, self.DIAG_7_3)
        self.assertFalse(res.snapped)
        self.assertEqual(res.decimals, expected)
        self.assertEqual((res.x, res.y), (round(x, 4), round(y, 4)))

    def test_input_off_the_wall_is_returned_unrounded_as_the_guard(self):
        res = snap_to_wall(3.3333333, 0.5, self.HORIZ)
        self.assertEqual((res.x, res.y, res.snapped, res.decimals), (3.3333333, 0.5, False, 6))

    def test_exterior_wall_of_many_segments_any_one_qualifies(self):
        wall = (Seg((0, 0), (4, 0)), Seg((4, 0), (4, 4)), Seg((4, 4), (0, 4)))
        res = snap_to_wall(4.0, 2.1, wall)
        self.assertEqual((res.x, res.y, res.snapped, res.decimals), (4.0, 2.0, True, 2))

    def test_distance_to_wall_measures_to_the_end_point_beyond_a_segment(self):
        self.assertAlmostEqual(distance_to_wall((13, 4), self.HORIZ), 5.0, places=9)

    def test_property_every_result_keeps_the_on_wall_guarantee_at_its_decimals(self):
        for wall in (self.DIAG_7_3, self.DIAG_10_5):
            end = wall[0].b
            for i in range(200):
                t = (i + 0.5) / 200
                x, y = end[0] * t, end[1] * t
                self.assertLessEqual(distance_to_wall((x, y), wall), ON_WALL_TOL)
                res = snap_to_wall(x, y, wall)
                self.assertLessEqual(distance_to_wall((res.x, res.y), wall), ON_WALL_TOL, (x, y, res))
                self.assertEqual(round(res.x, res.decimals), res.x, (x, y, res))
                self.assertEqual(round(res.y, res.decimals), res.y, (x, y, res))
                rebuilt = (round(res.x, res.decimals), round(res.y, res.decimals))
                self.assertLessEqual(distance_to_wall(rebuilt, wall), ON_WALL_TOL, (x, y, res))
                if res.snapped:
                    self.assertEqual(res.decimals, 2)
                else:
                    self.assertIn(res.decimals, (3, 4, 5, 6))
