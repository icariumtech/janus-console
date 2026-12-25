"""
test_blender_reshape.py - reshapes, the ship rotation and props through `ship.sh export` (plan 43-09, task 3).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_blender_reshape.py" -v
(NOT `python manage.py test`). The Blender-run cases skip cleanly when Blender is absent ("Blender not
installed"). Each builds a master from a committed YAML fixture in a temporary ship directory, reshapes an object
with a short script run through blender_harness, and exports with the real `ship.sh`. No test writes under
`data/`. A reshape is exported, not refused: the YAML gets the new numbers (the same kind when it still fits,
otherwise a polygon), the master copy follows with the new ids, and a second export changes nothing more (D-01).
The ship rotation is carried once by the glb root and never reaches the YAML (D-08).
"""

import math
import os
import re
import sys
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_HERE, _BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import scene_fixture  # noqa: E402
import ship_validate  # noqa: E402
import yaml  # noqa: E402
from test_blender_export import (MODEL_TWO_DECK, MOVE_VERTEX, TWO_DECK, export_ok, export_refused, glb_json,  # noqa: E402
                                 glb_nodes, node_types, plant_glb, prepared, read_bytes, ship_files, spans,
                                 yaml_text)
from test_blender_hull import PROFILE  # noqa: E402
from test_blender_import import ShipRun, imported  # noqa: E402
from test_blender_reimport import ROT90, edit_master, reimport_ok  # noqa: E402

FIXTURES = os.path.join(_HERE, 'fixtures')
RESHAPE = os.path.join(FIXTURES, 'deckplan_reshape.yaml')
TOLERANCE = 1e-4

# Scale an object's mesh about the grid point (gx, gy) by (sx, sy). The mesh is in the ship root's frame.
SCALE_MESH = '''
def scale_mesh(name, sx, sy, gx, gy):
    me = bpy.data.objects[name].data
    bx, by = gx - gc[0], gc[1] - gy
    for v in me.vertices:
        v.co.x = bx + (v.co.x - bx) * sx
        v.co.y = by + (v.co.y - by) * sy
    me.update()


def rebuild(name, kind, values):
    ctx = ship_builders.Ctx(gc, holo_lib.materials())
    master_ops.swap_mesh(ctx, bpy.data.objects[name], kind, values, 0.0, ship_builders.ROOM_T)
'''


def rooms_of(text):
    """{room id: room dict} of every deck of a deckplan text."""
    data = yaml.safe_load(text)
    return {room['id']: room for deck in data['decks'] for room in deck.get('rooms', [])}


def comments(text):
    return sorted(m.strip() for m in re.findall(r'#.*', text))


def rounded(points):
    return [[round(float(x), 3), round(float(y), 3)] for x, y in points]


def close(case, actual, expected, places=3):
    case.assertEqual(len(actual), len(expected), (actual, expected))
    for a, b in zip(actual, expected):
        case.assertAlmostEqual(float(a), float(b), places=places, msg=(actual, expected))


class ReshapeBase(unittest.TestCase):
    """Reshape an object, export twice, re-import the exported master; return what a test needs to look at."""

    def reshape(self, body, deckplan=RESHAPE, model=None, reimport=True):
        run = prepared(self, deckplan=deckplan, model=model, body=SCALE_MESH + MOVE_VERTEX + body)
        original = yaml_text(run)
        export_ok(self, run)
        text = yaml_text(run)
        export_ok(self, run)
        self.assertEqual(yaml_text(run), text, 'a second export changed the YAML')
        if reimport:
            run.owned, run.json = scene_fixture.write_inputs(run.ship_dir, run.work, run.slug)
            result = reimport_ok(self, run)
            for key in ('created', 'updated', 'removed', 'overwritten', 'hull_conflicts'):
                self.assertEqual(result[key], [], key)
        return run, original, text

    def assertComments(self, original, text):
        old = comments(original)
        new = comments(text)
        for line in old:
            self.assertIn(line, new, f'the comment {line!r} was dropped')


@bh.requires_blender
class SingleRoomReshapeTest(ReshapeBase):
    def test_a_circle_stretched_exports_as_a_polygon_and_the_master_follows(self):
        run, original, text = self.reshape("scale_mesh('Room_ring', 1.5, 1.0, 40, 10)\n")
        ring = rooms_of(text)['ring']
        self.assertNotIn('circle', ring)
        self.assertGreaterEqual(len(ring['polygon']), 12)
        xs = [p[0] for p in ring['polygon']]
        self.assertAlmostEqual(max(xs) - min(xs), 9.0, places=2)
        self.assertEqual(ring['description'], 'A round room.')
        self.assertComments(original, text)
        scene = run.inspect()
        self.assertIn('room:ring:polygon', scene.by_id)
        self.assertNotIn('room:ring:circle', scene.ids)

    def test_a_chamfered_rect_scaled_uniformly_keeps_its_kind_with_the_scaled_values(self):
        run, original, text = self.reshape("scale_mesh('Room_plate', 1.5, 1.5, 33, 22)\n")
        plate = rooms_of(text)['plate']
        self.assertNotIn('polygon', plate)
        self.assertEqual(len(plate['rects']), 1)
        rect = plate['rects'][0]
        for key, value in (('x', 28.5), ('y', 19.0), ('w', 9.0), ('h', 6.0), ('chamfer', 1.5)):
            self.assertAlmostEqual(rect[key], value, places=2, msg=key)
        self.assertEqual(plate['status'], 'SEALED')
        self.assertComments(original, text)
        self.assertIn('room:plate:rect:0', run.inspect().by_id)

    def test_a_chamfered_rect_scaled_unequally_exports_as_a_polygon(self):
        run, original, text = self.reshape("scale_mesh('Room_plate', 1.5, 1.0, 33, 22)\n")
        plate = rooms_of(text)['plate']
        self.assertNotIn('rects', plate)
        self.assertEqual(len(plate['polygon']), 8)
        scene = run.inspect()
        self.assertIn('room:plate:polygon', scene.by_id)
        self.assertNotIn('room:plate:rect:0', scene.ids)
        self.assertComments(original, text)

    def test_a_rect_with_one_moved_corner_exports_as_a_polygon_with_that_corner_moved(self):
        run, original, text = self.reshape(MOVE_VERTEX_CALL.format(name='Room_plain', gx=43, gy=23, nx=44, ny=24))
        plain = rooms_of(text)['plain']
        self.assertNotIn('rects', plain)
        points = rounded(plain['polygon'])
        self.assertEqual(len(points), 4)
        for corner in ([40, 20], [43, 20], [44, 24], [40, 23]):
            self.assertIn(corner, points)
        self.assertEqual(plain['description'], 'A rect written as a block mapping.')
        self.assertIn('room:plain:polygon', run.inspect().by_id)

    def test_a_plain_rect_given_a_chamfer_exports_chamfer_as_a_new_key(self):
        run, original, text = self.reshape(
            "rebuild('Room_lab', 'rect', {'x': 22, 'y': 25, 'w': 8, 'h': 7, 'chamfer': 1})\n")
        rect = rooms_of(text)['lab']['rects'][0]
        self.assertEqual((rect['x'], rect['y'], rect['w'], rect['h']), (22, 25, 8, 7))
        self.assertAlmostEqual(rect['chamfer'], 1.0, places=3)
        self.assertIn('# main bay', text)
        self.assertComments(original, text)

    def test_a_polygon_room_given_an_extra_hole_exports_the_new_holes_entry(self):
        run, original, text = self.reshape(
            "rebuild('Room_cabin', 'polygon', {'polygon': [[2, 5], [6, 5], [6, 9], [2, 9]], "
            "'holes': [[[3, 6], [4, 6], [4, 7], [3, 7]]]})\n")
        cabin = rooms_of(text)['cabin']
        self.assertEqual(len(cabin['holes']), 1)
        self.assertEqual(sorted(map(tuple, rounded(cabin['holes'][0]))), [(3.0, 6.0), (3.0, 7.0), (4.0, 6.0), (4.0, 7.0)])
        self.assertEqual(rounded(cabin['polygon']), [[2.0, 5.0], [6.0, 5.0], [6.0, 9.0], [2.0, 9.0]])
        self.assertComments(original, text)


MOVE_VERTEX_CALL = "move_vertex('{name}', {gx}, {gy}, {nx}, {ny})\n"


@bh.requires_blender
class MultiRectReshapeTest(ReshapeBase):
    def test_one_piece_moved_but_still_a_rect_exports_one_scalar_change(self):
        run, original, text = self.reshape("bpy.data.objects['Room_hall_1'].location.x += 1.0\n")
        self.assertEqual(len(spans(original, text)), 1)
        self.assertEqual(text, original.replace('{x: 13, y: 6, w: 2, h: 9}', '{x: 14, y: 6, w: 2, h: 9}', 1))
        scene = run.inspect()
        for jid in ('room:hall:rect:0', 'room:hall:rect:1', 'room:hall:rect:2'):
            self.assertIn(jid, scene.by_id)

    def test_one_piece_reshaped_to_a_non_rect_exports_the_whole_room_as_one_polygon(self):
        run, original, text = self.reshape(MOVE_VERTEX_CALL.format(name='Room_hall_0', gx=5, gy=6, nx=4, ny=6))
        hall = rooms_of(text)['hall']
        self.assertNotIn('rects', hall)
        points = rounded(hall['polygon'])
        self.assertIn([4.0, 6.0], points)
        self.assertEqual(len(points), 8)
        self.assertEqual(hall['type'], 'corridor')
        self.assertEqual(hall['description'], 'A long hall.')
        self.assertComments(original, text)
        scene = run.inspect()
        self.assertIn('room:hall:polygon', scene.by_id)
        for jid in ('room:hall:rect:0', 'room:hall:rect:1', 'room:hall:rect:2'):
            self.assertNotIn(jid, scene.ids)
        self.assertEqual([o['name'] for o in scene.objects if o['name'].startswith('Room_hall')].__len__(), 1)


@bh.requires_blender
class HullReshapeTest(ReshapeBase):
    def test_a_hull_outline_vertex_and_a_hull_hole_loop_moved_write_the_hull_and_holes_entries(self):
        run, original, text = self.reshape(
            MOVE_VERTEX_CALL.format(name='HullPlate_shared_0', gx=24, gy=0, nx=25, ny=0)
            + "bpy.data.objects['HullHole_shared_0'].location.x += 1.0\n", deckplan=ROT90)
        hull = yaml.safe_load(text)['hull']
        self.assertEqual(rounded(hull['polygon']), [[0.0, 0.0], [25.0, 0.0], [24.0, 16.0], [0.0, 16.0]])
        self.assertEqual(rounded(hull['holes'][0]), [[21.0, 2.0], [23.0, 2.0], [23.0, 4.0], [21.0, 4.0]])
        self.assertEqual(len(spans(original, text)), 5)
        self.assertEqual(yaml.safe_load(text)['decks'][0]['rotation'], 90)


# ---------------------------------------------------------------- rotation (D-08)
def root_node(js):
    roots = [n for n in glb_nodes(js) if n.get('extras', {}).get('janus_type') == 'ship']
    assert len(roots) == 1, roots
    return roots[0]


def position_bounds(js, name):
    node = next(n for n in glb_nodes(js) if n.get('name') == name)
    primitive = js['meshes'][node['mesh']]['primitives'][0]
    accessor = js['accessors'][primitive['attributes']['POSITION']]
    return accessor['min'], accessor['max']


def same_quaternion(actual, expected):
    same = max(abs(a - b) for a, b in zip(actual, expected))
    flipped = max(abs(a + b) for a, b in zip(actual, expected))
    return min(same, flipped) <= TOLERANCE


@bh.requires_blender
class RotationTest(ReshapeBase):
    def test_an_unedited_rotated_ship_exports_the_yaml_unchanged_with_the_rotation_once_on_the_root(self):
        run, _ = imported(self, ROT90)
        original = yaml_text(run)
        export_ok(self, run)
        self.assertEqual(yaml_text(run), original)
        js = glb_json(run)
        self.assertEqual(ship_validate.extras_violations(js), [])
        root = root_node(js)
        self.assertEqual(root['extras']['rotation'], 90)
        self.assertTrue(same_quaternion(root['rotation'], ship_validate.root_rotation_quaternion(90)), root['rotation'])

    def test_the_rotation_is_not_baked_into_any_vertex(self):
        rotated, _ = imported(self, ROT90)
        flat, _ = imported(self, ROT90, rotation=0)
        export_ok(self, rotated)
        export_ok(self, flat)
        js_rot, js_flat = glb_json(rotated), glb_json(flat)
        self.assertTrue(same_quaternion(root_node(js_flat).get('rotation', [0, 0, 0, 1]), [0, 0, 0, 1]))
        low_a, high_a = position_bounds(js_rot, 'Hull')
        low_b, high_b = position_bounds(js_flat, 'Hull')
        for a, b in zip(low_a + high_a, low_b + high_b):
            self.assertAlmostEqual(a, b, places=3)

    def test_a_rect_a_door_and_a_polygon_vertex_move_in_the_roots_frame_and_land_as_unrotated_yaml(self):
        run = prepared(self, deckplan=ROT90, model=None, body=SCALE_MESH + MOVE_VERTEX + (
            "bpy.data.objects['Room_store'].location.x += 1.0\n"
            "bpy.data.objects['Door_cabin_door'].location.x += 0.5\n"
            "move_vertex('Room_lab', 22, 10, 23, 10)\n"))
        original = yaml_text(run)
        export_ok(self, run)
        text = yaml_text(run)
        expected = (original.replace('{x: 9, y: 2, w: 4, h: 4}', '{x: 10, y: 2, w: 4, h: 4}', 1)
                    .replace('position: {x: 4, y: 7, angle: 0}', 'position: {x: 4.5, y: 7, angle: 0}', 1)
                    .replace('    - [22, 10]\n', '    - [23, 10]\n', 1))
        self.assertEqual(text, expected)
        self.assertEqual(len(spans(original, text)), 3)
        export_ok(self, run)
        self.assertEqual(yaml_text(run), text)

    def test_one_rect_move_on_the_rotated_ship_changes_exactly_one_span(self):
        run = prepared(self, deckplan=ROT90, model=None, body="bpy.data.objects['Room_store'].location.x += 1.0\n")
        original = yaml_text(run)
        export_ok(self, run)
        ops = spans(original, yaml_text(run))
        self.assertEqual(len(ops), 1, ops)
        self.assertEqual(yaml_text(run), original.replace('{x: 9, y: 2, w: 4, h: 4}', '{x: 10, y: 2, w: 4, h: 4}', 1))

    def test_a_rotation_edited_in_the_yaml_after_the_import_is_refused(self):
        run, _ = imported(self, ROT90)
        edited = yaml_text(run).replace('rotation: 90', 'rotation: 0')
        with open(os.path.join(run.ship_dir, 'deckplan.yaml'), 'w', encoding='utf-8') as fh:
            fh.write(edited)
        plant_glb(run)
        export_refused(self, run, 'deckplan.yaml changed since the master was written')


@bh.requires_blender
class PropPlacementTest(unittest.TestCase):
    def test_a_prop_placed_in_the_world_of_a_rotated_ship_is_exported_relative_to_the_root(self):
        run = prepared(self, deckplan=ROT90, model=None, body=(
            "import bmesh\n"
            "me = bpy.data.meshes.new('Crate_Mesh')\n"
            "bm = bmesh.new()\n"
            "bmesh.ops.create_cube(bm, size=0.5)\n"
            "bm.to_mesh(me)\n"
            "bm.free()\n"
            "crate = bpy.data.objects.new('Prop_Crate', me)\n"
            "bpy.data.collections['SHIP_fx_Props'].objects.link(crate)\n"
            "crate['janus_type'] = 'prop'\n"
            "crate['janus_id'] = 'prop:Crate'\n"
            "crate.matrix_world.translation = (3.0, 4.0, 0.5)\n"))
        before = ship_files(run)
        export_ok(self, run)
        js = glb_json(run)
        nodes = glb_nodes(js)
        crate = next(n for n in nodes if n.get('name') == 'Prop_Crate')
        root_index = next(i for i, n in enumerate(nodes) if n.get('extras', {}).get('janus_type') == 'ship')
        self.assertIn(nodes.index(crate), nodes[root_index].get('children', []))
        # Root rotation is -90 degrees about Z, so the root-local position is R(+90) applied to the world
        # position (3, 4): (-4, 3). glTF is Y-up: (x, z, -y).
        translation = crate['translation']
        for actual, wanted in zip(translation, (-4.0, 0.5, -3.0)):
            self.assertAlmostEqual(actual, wanted, places=3)
        # The pre-export master is kept as the backup, and the exported master still has the prop in the world.
        self.assertEqual(ship_files(run)['ship.blend1'], before['ship.blend'])
        scene = run.inspect()
        prop = scene.by_name['Prop_Crate']
        self.assertIsNone(prop['parent'])
        self.assertEqual(ship_validate.extras_violations(js), [])


@bh.requires_blender
class ProfileHullExportTest(unittest.TestCase):
    def test_a_profile_hull_with_pods_and_a_cylinder_exports_with_allowlisted_extras(self):
        run, _ = imported(self, TWO_DECK, model=PROFILE)
        export_ok(self, run)
        js = glb_json(run)
        self.assertEqual(ship_validate.extras_violations(js), [])
        types = {t for _, t in node_types(js)}
        self.assertLessEqual(types, {'ship', 'hull', 'engine', 'engine_glow', 'outline', 'prop'})
        for wanted in ('hull', 'outline', 'engine', 'engine_glow'):
            self.assertIn(wanted, types)
        names = {n for n, _ in node_types(js)}
        self.assertIn('Engine_wing', names)
        self.assertIn('Engine_port', names)


if __name__ == '__main__':
    unittest.main()
