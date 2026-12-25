"""
test_mesh_outline.py - geometry read back from a ship master in the root's local frame (plan 43-12, task 1).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_mesh_outline.py" -v
(NOT `python manage.py test`). The Blender-run cases skip cleanly when Blender is absent ("Blender not
installed"). Each imports a fixture ship into a temporary master with the importer of plan 07, then runs a short
script on that master through blender_harness (always --python-exit-code 1 and --disable-autoexec, T-43-37).
"""

import json
import os
import sys
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
for _p in (_HERE, _BLENDER_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import shapes  # noqa: E402
from test_blender_import import ShipRun, imported  # noqa: E402

FIXTURES = os.path.join(_HERE, 'fixtures')
ROT90 = os.path.join(FIXTURES, 'deckplan_rot90.yaml')
TWO_DECK = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
SOURCE = os.path.join(_BLENDER_DIR, 'mesh_outline.py')

PRELUDE = r'''
import bpy, json, sys
args = sys.argv[sys.argv.index('--') + 1:]
sys.path.insert(0, args[0])
import holo_lib, janus_ids, shapes, mesh_outline
scn = holo_lib.find_ship_scene()
root = holo_lib.ship_root(scn)
gc = tuple(root['grid_center'])
KINDS = {'room_rect': 'rect', 'room_polygon': 'polygon', 'room_circle': 'circle', 'door': 'door',
         'hull_polygon': 'hull_polygon', 'hull_hole': 'hull_polygon'}
'''

READ_ALL = r'''
bpy.context.view_layer.update()
out = {}
for ob in scn.objects:
    jid = ob.get('janus_id')
    if not jid or jid.startswith('deck:'):
        continue
    kind = KINDS[janus_ids.parse_id(jid).kind]
    base = json.loads(ob['janus_baseline'])
    try:
        shape = mesh_outline.owned_values(ob, gc, root, kind, base)
        out[jid] = {'kind': shape.kind, 'values': shape.values}
    except Exception as exc:   # a ShapeError or ValueError is a result here, not a crash
        out[jid] = {'error': repr(exc)}
print('SHIP_RESULT ' + json.dumps(out))
'''

UNION = r'''
names = args[1:]
before_objects = sorted(o.name for o in bpy.data.objects)
before_meshes = sorted(m.name for m in bpy.data.meshes)
loops = mesh_outline.union_outline([bpy.data.objects[n] for n in names], gc, root)
print('SHIP_RESULT ' + json.dumps({
    'loops': {'outers': [list(map(list, l)) for l in loops['outers']],
              'holes': [list(map(list, l)) for l in loops['holes']]},
    'objects_changed': sorted(o.name for o in bpy.data.objects) != before_objects,
    'meshes_changed': sorted(m.name for m in bpy.data.meshes) != before_meshes,
    'leftover': [o.name for o in bpy.data.objects if '_union' in o.name]}))
'''

THREE_RECT_CORRIDOR = """\
name: Union Fixture
facility_type: ship
total_decks: 1
hull:
  polygon: [[0, 0], [20, 0], [20, 16], [0, 16]]
decks:
- id: deck_u
  name: Deck U
  level: 1
  rotation: 90
  rooms:
  - id: hall
    name: HALL
    type: corridor
    rects:
    - {x: 2, y: 7, w: 12, h: 2}
    - {x: 12, y: 9, w: 2, h: 5}
    - {x: 2, y: 9, w: 2, h: 3}
  doors: []
"""
# the union of the three rects above, worked out by hand: a U shape
U_OUTLINE = [[2, 7], [14, 7], [14, 14], [12, 14], [12, 9], [4, 9], [4, 12], [2, 12]]


def run_script(run, body, extra=()):
    path = os.path.join(run.root, 'probe.py')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(PRELUDE + body)
    out = bh.run_blender(path, [bh.to_native(_BLENDER_DIR), *extra], master=run.master)
    data = bh.ship_result(out.output)
    if out.returncode != 0 or data is None:
        raise AssertionError(out.output[-3000:])
    return data


def read_back(run, mutate=''):
    return run_script(run, mutate + READ_ALL)


class SourceContractTest(unittest.TestCase):
    def test_the_prototype_functions_are_ported(self):
        with open(SOURCE, encoding='utf-8') as fh:
            text = fh.read()
        for name in ('to_grid', 'outline_loops', 'door_raw', 'owned_values', 'union_outline', 'top_outline', 'nest'):
            self.assertIn(f'def {name}(', text, name)

    def test_the_module_has_no_module_global_for_the_grid_centre(self):
        with open(SOURCE, encoding='utf-8') as fh:
            text = fh.read()
        self.assertNotIn('\nCX', text)
        self.assertNotIn('\nCY', text)


class ReadBackCase(unittest.TestCase):
    """Shared: every owned id of the snapshot reads back to its YAML values."""

    def assert_every_object_reads_back(self, run, result):
        snap = run.snapshot()
        checked = 0
        for jid, item in snap['items'].items():
            if item['kind'] == 'deck':
                continue
            self.assertIn(jid, result, f'{jid} was not read')
            self.assertNotIn('error', result[jid], f'{jid}: {result[jid]}')
            shape = shapes.Shape(result[jid]['kind'], result[jid]['values'])
            self.assertTrue(shapes.same_shape(item['kind'], item['values'], shape),
                            f"{jid}: read {shape} but the YAML has {item['values']}")
            checked += 1
        self.assertGreaterEqual(checked, 3)
        return checked


@bh.requires_blender
class UnmovedRoundTripTest(ReadBackCase):
    def test_every_owned_object_of_a_rotation_90_master_reads_back_to_its_yaml_values(self):
        run, scene = imported(self, ROT90)
        self.assertEqual(scene.root['props']['rotation'], 90)
        checked = self.assert_every_object_reads_back(run, read_back(run))
        self.assertEqual(checked, 12)   # 6 rooms pieces, 2 doors, 4 hull plates and holes

    def test_every_owned_object_of_an_unrotated_two_deck_master_reads_back(self):
        run, _ = imported(self, TWO_DECK)
        self.assert_every_object_reads_back(run, read_back(run))


@bh.requires_blender
class ReshapeReadBackTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._holder = unittest.TestCase()
        cls.run_ = ShipRun(cls._holder, ROT90)
        out = cls.run_.run_import()
        assert out.returncode == 0, out.output[-3000:]

    @classmethod
    def tearDownClass(cls):
        import shutil
        shutil.rmtree(cls.run_.root, True)

    def test_a_chamfered_rect_scaled_unevenly_reads_back_as_an_8_vertex_polygon(self):
        result = read_back(self.run_, "bpy.data.objects['Room_cabin'].scale = (1.5, 1.0, 1.0)\n")
        cabin = result['room:cabin:rect:0']
        self.assertEqual(cabin['kind'], 'polygon', cabin)
        self.assertEqual(len(cabin['values']['polygon']), 8)

    def test_a_chamfered_rect_scaled_evenly_reads_back_as_a_rect_with_the_scaled_chamfer(self):
        result = read_back(self.run_, "bpy.data.objects['Room_cabin'].scale = (2.0, 2.0, 1.0)\n")
        cabin = result['room:cabin:rect:0']
        self.assertEqual(cabin['kind'], 'rect', cabin)
        # the object origin is the grid centre (12, 9.5): a grid point (x, y) scales to (2x - 12, 2y - 9.5)
        self.assertEqual(cabin['values'], {'x': -8.0, 'y': -5.5, 'w': 12.0, 'h': 8.0, 'chamfer': 2.0})

    def test_a_circle_scaled_unevenly_reads_back_as_a_polygon(self):
        result = read_back(self.run_, "bpy.data.objects['Room_dome'].scale = (1.5, 1.0, 1.0)\n")
        self.assertEqual(result['room:dome:circle']['kind'], 'polygon')

    def test_a_circle_scaled_evenly_stays_a_circle(self):
        result = read_back(self.run_, "bpy.data.objects['Room_dome'].scale = (2.0, 2.0, 1.0)\n")
        dome = result['room:dome:circle']
        self.assertEqual(dome['kind'], 'circle')
        self.assertAlmostEqual(dome['values']['r'], 5.0, delta=1e-3)

    def test_a_polygon_room_with_a_vertex_moved_reads_back_as_that_polygon(self):
        body = (
            "ob = bpy.data.objects['Room_lab']\n"
            "for v in ob.data.vertices:\n"
            "    if abs(v.co.x - 3.0) < 1e-4 and abs(v.co.y + 0.5) < 1e-4:   # grid (15, 10) of the corner\n"
            "        v.co.x += 1.0\n")
        lab = read_back(self.run_, body)['room:lab:polygon']
        self.assertEqual(lab['kind'], 'polygon')
        outer = [tuple(p) for p in lab['values']['polygon']]
        self.assertEqual(len(outer), 4)
        self.assertTrue(any(abs(x - 16) < 1e-3 and abs(y - 10) < 1e-3 for x, y in outer), outer)
        self.assertFalse(any(abs(x - 15) < 1e-3 and abs(y - 10) < 1e-3 for x, y in outer), outer)
        self.assertEqual(len(lab['values']['holes']), 1)

    def test_a_door_moved_by_one_reads_back_one_further_in_x(self):
        result = read_back(self.run_, "bpy.data.objects['Door_lab_door'].location.x += 1.0\n")
        self.assertEqual(result['door:lab_door']['values'], {'x': 15.0, 'y': 12.0, 'angle': 90.0, 'width': 1.0})

    def test_a_door_scaled_along_x_reads_back_the_new_width(self):
        result = read_back(self.run_, "bpy.data.objects['Door_cabin_door'].scale.x = 1.5\n")
        self.assertEqual(result['door:cabin_door']['values']['width'], 3.0)

    def test_a_hull_outline_moved_reads_back_the_moved_polygon(self):
        result = read_back(self.run_, "bpy.data.objects['HullPlate_shared_0'].location.x += 2.0\n")
        outer = result['hull:shared:0']['values']['polygon']
        self.assertEqual(sorted(p[0] for p in outer), [2.0, 2.0, 26.0, 26.0])


@bh.requires_blender
class UnionOutlineTest(unittest.TestCase):
    def test_the_union_of_a_three_rect_corridor_is_its_outline_and_leaves_no_temporary_object(self):
        run, scene = imported(self, THREE_RECT_CORRIDOR)
        names = [f'Room_hall_{i}' for i in range(3)]
        self.assertTrue(all(n in scene.by_name for n in names), sorted(scene.by_name))
        result = run_script(run, UNION, extra=names)
        self.assertEqual(len(result['loops']['outers']), 1, result)
        self.assertEqual(result['loops']['holes'], [])
        self.assertTrue(shapes.loops_equivalent(result['loops']['outers'][0], U_OUTLINE), result['loops'])
        self.assertEqual(result['leftover'], [])
        self.assertFalse(result['objects_changed'], 'a temporary object was left in the scene')
        self.assertFalse(result['meshes_changed'], 'a temporary mesh was left in the file')


if __name__ == '__main__':
    unittest.main()
