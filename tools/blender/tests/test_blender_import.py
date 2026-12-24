"""
test_blender_import.py - the first import of a ship master (plan 43-07).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_blender_import.py" -v
(NOT `python manage.py test`). The Blender-run cases skip cleanly when Blender is absent ("Blender not
installed"); each builds its .blend on the fly from committed YAML fixtures in a temporary directory, so no
binary is committed (D-06). Every Blender call goes through blender_harness, which always adds
--python-exit-code 1 and --disable-autoexec (D-09, T-43-18).
"""

import json
import math
import os
import re
import shutil
import sys
import tempfile
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
for _p in (_HERE, _BLENDER_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import scene_fixture  # noqa: E402

FIXTURES = os.path.join(_HERE, 'fixtures')
IMPORTER = os.path.join(_BLENDER_DIR, 'deckplan_to_blend.py')
HOLO_LIB = os.path.join(_BLENDER_DIR, 'holo_lib.py')
REFUSAL_EXIT = 3  # holo_lib.REFUSAL_EXIT; test_blender_exit_codes pins it to the spike document

# Prints one SHIP_RESULT line describing every object of the master (the master is opened by the harness).
INSPECT = r'''
import bpy, json, math
objs, colls = [], []
for ob in bpy.data.objects:
    row = {'name': ob.name, 'type': ob.type, 'parent': ob.parent.name if ob.parent else None,
           'loc': [round(v, 5) for v in ob.location], 'rot': [round(v, 6) for v in ob.rotation_euler],
           'dims': [round(v, 4) for v in ob.dimensions],
           'props': {k: (v if isinstance(v, (str, int, float)) else list(v)) for k, v in ob.items()},
           'collections': [c.name for c in ob.users_collection]}
    if ob.type == 'MESH':
        row['verts'] = sorted([round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)] for v in ob.data.vertices)
        row['materials'] = [m.name for m in ob.data.materials if m]
    objs.append(row)
for c in bpy.data.collections:
    colls.append({'name': c.name, 'objects': [o.name for o in c.objects]})
print('SHIP_RESULT ' + json.dumps({'objects': objs, 'collections': colls,
                                   'scenes': [s.name for s in bpy.data.scenes]}))
'''


def _read(path):
    with open(path, encoding='utf-8') as fh:
        return fh.read()


def _read_bytes(path):
    with open(path, 'rb') as fh:
        return fh.read()


class ShipRun:
    """A temporary ship directory, its host-written inputs and the master path the importer writes."""

    def __init__(self, case, deckplan, model=None, slug='fx', rotation=None, mutate=None):
        self.slug = slug
        self.root = tempfile.mkdtemp(prefix='janus-import-')
        case.addCleanup(shutil.rmtree, self.root, True)
        self.ship_dir = os.path.join(self.root, slug)
        os.makedirs(self.ship_dir)
        text = _read(deckplan) if os.path.isfile(deckplan) else deckplan
        if rotation is not None:
            text = re.sub(r'rotation: \d+', f'rotation: {rotation}', text)
        if mutate:
            text = mutate(text)
        with open(os.path.join(self.ship_dir, 'deckplan.yaml'), 'w', encoding='utf-8') as fh:
            fh.write(text)
        if model:
            with open(os.path.join(self.ship_dir, 'model.yaml'), 'w', encoding='utf-8') as fh:
                fh.write(_read(model) if os.path.isfile(model) else model)
        self.work = os.path.join(self.root, 'work')
        self.master = os.path.join(self.ship_dir, 'ship.blend')
        self.owned, self.json = scene_fixture.write_inputs(self.ship_dir, self.work, slug)

    def args(self, owned=None, extra=()):
        return [self.slug, '--owned', bh.to_native(owned or self.owned), '--json', bh.to_native(self.json),
                '--master', bh.to_native(self.master), *extra]

    def run_import(self, owned=None, extra=()):
        return bh.run_blender(IMPORTER, self.args(owned, extra))

    def inspect(self):
        script = os.path.join(self.root, 'inspect_master.py')
        with open(script, 'w', encoding='utf-8') as fh:
            fh.write(INSPECT)
        out = bh.run_blender(script, master=self.master)
        data = bh.ship_result(out.output)
        assert out.returncode == 0 and data is not None, out.output[-2000:]
        return Scene(data)

    def snapshot(self):
        return json.loads(_read(self.owned))


class Scene:
    """The inspected master: lookups by name, janus_id and type."""

    def __init__(self, data):
        self.objects = data['objects']
        self.collections = {c['name']: c['objects'] for c in data['collections']}
        self.scenes = data['scenes']
        self.by_name = {o['name']: o for o in self.objects}
        self.by_id = {}
        self.ids = []
        for o in self.objects:
            jid = o['props'].get('janus_id')
            if jid is not None:
                self.ids.append(jid)
                self.by_id[jid] = o

    def of_type(self, janus_type):
        return [o for o in self.objects if o['props'].get('janus_type') == janus_type]

    @property
    def root(self):
        roots = self.of_type('ship')
        assert len(roots) == 1, roots
        return roots[0]


def imported(case, deckplan, **kw):
    """Import a fixture ship into a temporary master and return (run, scene)."""
    run = ShipRun(case, deckplan, **kw)
    out = run.run_import()
    case.assertEqual(out.returncode, 0, out.output[-3000:])
    case.assertTrue(os.path.isfile(run.master), 'no master file was saved')
    return run, run.inspect()


class SourceContractTest(unittest.TestCase):
    """Pure checks on the source text (no Blender needed)."""

    def test_the_throwaway_library_write_is_gone(self):
        self.assertEqual(_read(IMPORTER).count('libraries.write'), 0)

    def test_master_format_is_two(self):
        self.assertRegex(_read(HOLO_LIB), r'(?m)^MASTER_FORMAT = 2$')


@bh.requires_blender
class FirstImportTest(unittest.TestCase):
    def test_first_import_saves_a_master_with_a_root_decks_and_one_object_per_rect(self):
        run, scene = imported(self, os.path.join(FIXTURES, 'deckplan_two_deck.yaml'),
                              model=os.path.join(FIXTURES, 'model_two_deck.yaml'))
        snap = run.snapshot()
        root = scene.root
        self.assertEqual(scene.scenes, ['Ship_fx'])
        self.assertEqual(root['props']['janus_format'], 2)
        self.assertEqual(root['props']['slug'], 'fx')
        self.assertEqual(root['name'], 'Ship_fx')
        self.assertEqual(root['props']['janus_geometry_fingerprint'], snap['fingerprint'])
        self.assertEqual(list(root['props']['grid_center']), snap['grid_center'])

        self.assertEqual(len(scene.ids), len(set(scene.ids)), 'a janus_id appears twice')
        for jid, item in snap['items'].items():
            if item['kind'] in ('deck', 'rect'):
                self.assertIn(jid, scene.by_id, f'{jid} is missing from the master')
        self.assertIn('deck:deck_a', scene.by_id)
        self.assertIn('deck:deck_b', scene.by_id)
        rect_ids = [j for j, i in snap['items'].items() if i['kind'] == 'rect']
        self.assertEqual(len(rect_ids), 3)
        for jid in rect_ids:
            obj = scene.by_id[jid]
            self.assertEqual(json.loads(obj['props']['janus_baseline']), snap['items'][jid]['values'], jid)
            self.assertEqual(obj['parent'], 'Deck_' + snap['items'][jid]['deck_id'])
        # a multi-rect room is one object per rect with an indexed name, a single rect keeps the plain name
        self.assertIn('Room_bridge_0', scene.by_name)
        self.assertIn('Room_bridge_1', scene.by_name)
        self.assertIn('Room_hall', scene.by_name)
        self.assertEqual(scene.by_name['Room_hall']['props']['janus_type'], 'corridor')
        self.assertEqual(scene.by_name['Room_bridge_0']['props']['janus_type'], 'room')

    def test_no_boolean_union_one_mesh_per_rect(self):
        _, scene = imported(self, os.path.join(FIXTURES, 'deckplan_two_deck.yaml'))
        first = scene.by_name['Room_bridge_0']['verts']
        second = scene.by_name['Room_bridge_1']['verts']
        # the chamfered rect has 8 corners, the plain one 4, each as a top and bottom ring
        self.assertEqual(len(first), 16)
        self.assertEqual(len(second), 8)


@bh.requires_blender
class RotationTest(unittest.TestCase):
    def test_the_root_carries_the_rotation_and_no_vertex_is_rotated(self):
        _, rotated = imported(self, os.path.join(FIXTURES, 'deckplan_rot90.yaml'))
        _, flat = imported(self, os.path.join(FIXTURES, 'deckplan_rot90.yaml'), rotation=0)
        root = rotated.root
        self.assertEqual(root['props']['rotation'], 90)
        self.assertAlmostEqual(root['rot'][2], -math.pi / 2, delta=1e-6)
        self.assertAlmostEqual(root['rot'][0], 0, delta=1e-6)
        self.assertAlmostEqual(root['rot'][1], 0, delta=1e-6)
        self.assertEqual(flat.root['props']['rotation'], 0)
        self.assertAlmostEqual(flat.root['rot'][2], 0, delta=1e-6)
        decks = rotated.of_type('deck')
        self.assertEqual(len(decks), 1)
        for deck in decks:
            self.assertEqual(deck['parent'], root['name'])
            self.assertAlmostEqual(deck['rot'][2], 0, delta=1e-6)
            self.assertAlmostEqual(deck['loc'][0], 0, delta=1e-6)
            self.assertAlmostEqual(deck['loc'][1], 0, delta=1e-6)
        rooms = [o['name'] for o in rotated.objects if o['props'].get('janus_type') in ('room', 'corridor')]
        self.assertTrue(rooms)
        for name in rooms:
            self.assertEqual(rotated.by_name[name]['verts'], flat.by_name[name]['verts'], name)


ROT90 = os.path.join(FIXTURES, 'deckplan_rot90.yaml')


@bh.requires_blender
class EveryOwnedKindTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # one import shared by the read-only assertions below; the master lives until the class is done
        holder = unittest.TestCase()
        cls.run_ = ShipRun(holder, ROT90)
        out = cls.run_.run_import()
        assert out.returncode == 0, out.output[-3000:]
        cls.scene = cls.run_.inspect()
        cls.snap = cls.run_.snapshot()
        cls._holder = holder
        cls._cleanup = cls.run_.root

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls._cleanup, True)

    def test_every_id_of_the_snapshot_is_in_the_master_exactly_once(self):
        self.assertEqual(len(self.scene.ids), len(set(self.scene.ids)), 'a janus_id appears twice')
        kinds = {item['kind'] for item in self.snap['items'].values()}
        self.assertEqual(kinds, {'deck', 'rect', 'polygon', 'circle', 'door', 'hull_polygon'})
        for jid in self.snap['items']:
            self.assertIn(jid, self.scene.by_id, f'{jid} is missing from the master')
        self.assertEqual(set(self.scene.ids), set(self.snap['items']))

    def test_every_owned_object_carries_a_baseline_equal_to_the_snapshot_values(self):
        for jid, item in self.snap['items'].items():
            obj = self.scene.by_id[jid]
            self.assertEqual(json.loads(obj['props']['janus_baseline']), item['values'], jid)

    def test_hull_outlines_and_holes_are_plates_under_the_root_and_the_deck(self):
        by_name = self.scene.by_name
        for name, parent in (('HullPlate_shared_0', 'Ship_fx'), ('HullHole_shared_0', 'Ship_fx'),
                             ('HullPlate_deck_r_0', 'Deck_deck_r'), ('HullHole_deck_r_0', 'Deck_deck_r')):
            self.assertIn(name, by_name)
            self.assertEqual(by_name[name]['parent'], parent, name)
            self.assertEqual(by_name[name]['props']['janus_type'], 'hull_plate', name)
        self.assertEqual(by_name['HullPlate_shared_0']['props']['janus_id'], 'hull:shared:0')
        self.assertEqual(by_name['HullHole_shared_0']['props']['janus_id'], 'hull:shared:hole:0')
        self.assertEqual(by_name['HullPlate_deck_r_0']['props']['janus_id'], 'hull:deck:deck_r:0')
        self.assertEqual(by_name['HullHole_deck_r_0']['props']['janus_id'], 'hull:deck:deck_r:hole:0')
        holes = [o for o in self.scene.objects if o['name'].startswith('HullHole_')]
        self.assertEqual(len(holes), 2)
        self.assertTrue(all('JANUS_Holo_Hazard' in o['materials'] for o in holes), 'holes read as cut-outs')
        # a hull outline is one flat slab of the loop alone: a 4-point loop is 8 vertices
        self.assertEqual(len(by_name['HullPlate_shared_0']['verts']), 8)
        zs = sorted({v[2] for v in by_name['HullPlate_shared_0']['verts']})
        self.assertAlmostEqual(zs[1] - zs[0], 0.08, delta=1e-4)

    def test_polygon_and_circle_rooms_are_single_objects_with_their_own_ids(self):
        lab = self.scene.by_id['room:lab:polygon']
        dome = self.scene.by_id['room:dome:circle']
        self.assertEqual(lab['name'], 'Room_lab')
        self.assertEqual(dome['name'], 'Room_dome')
        self.assertEqual(len(dome['verts']), 96)          # 48 segments, a ring on the floor and one on top
        self.assertEqual(len(lab['verts']), 2 * (4 + 4))  # outer and hole, bottom and top
        self.assertEqual(self.scene.by_name['Room_hall_0']['props']['janus_type'], 'corridor')
        self.assertEqual(self.scene.by_name['Room_hall_1']['props']['janus_id'], 'room:hall:rect:1')

    def test_doors_are_markers_across_the_doorway(self):
        wide = self.scene.by_id['door:cabin_door']
        narrow = self.scene.by_id['door:lab_door']
        self.assertEqual(wide['name'], 'Door_cabin_door')
        self.assertEqual(wide['props']['janus_type'], 'door')
        self.assertEqual(wide['props']['door_id'], 'cabin_door')
        self.assertEqual(wide['props']['rooms'], 'cabin,hall')
        self.assertEqual(wide['props']['door_status'], 'CLOSED')
        self.assertAlmostEqual(wide['dims'][0], 2.0, delta=1e-3)
        self.assertAlmostEqual(narrow['dims'][0], 1.0, delta=1e-3)
        self.assertAlmostEqual(wide['rot'][2], 0.0, delta=1e-6)
        self.assertAlmostEqual(narrow['rot'][2], -math.pi / 2, delta=1e-6)   # grid y is flipped
        self.assertEqual(narrow['parent'], 'Deck_deck_r')

    def test_deck_floors_are_derived_and_carry_no_identity(self):
        floors = self.scene.of_type('deck_floor')
        self.assertEqual([f['name'] for f in floors], ['DeckFloor_deck_r'])
        for floor in floors:
            self.assertNotIn('janus_id', floor['props'])
            self.assertNotIn('janus_baseline', floor['props'])

    def test_the_props_collection_exists_and_is_empty(self):
        self.assertIn('SHIP_fx_Props', self.scene.collections)
        self.assertEqual(self.scene.collections['SHIP_fx_Props'], [])


TWO_DECK = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
STARTER_NAME = re.compile(r'^(Hull|Hull_.+|Engine_.+)$')
CYLINDER_MODEL = """\
deck_spacing: 3.5
engines:
- {name: port, kind: cylinder, x: 5, y: 9, z: 0.9, radius: 1.2, length: 6, nozzle_y: 3}
- {name: wing, kind: pod, x: 3, y0: 4, y1: 12, z: 1, r: 0.8}
"""


@bh.requires_blender
class StarterHullTest(unittest.TestCase):
    def test_first_import_builds_the_lofted_hull_and_the_deck_only_modules(self):
        _, scene = imported(self, TWO_DECK, model=os.path.join(FIXTURES, 'model_two_deck.yaml'))
        for name in ('Hull', 'Hull_deck_a_0', 'Hull_deck_a_1', 'Hull_deck_b_0'):
            self.assertIn(name, scene.by_name)
            self.assertEqual(scene.by_name[name]['props']['janus_type'], 'hull', name)
        self.assertEqual(scene.by_name['Hull']['parent'], 'Ship_fx')
        self.assertEqual(scene.by_name['Hull_deck_a_0']['parent'], 'Deck_deck_a')

    def test_no_object_outside_the_starter_family_is_a_hull_or_an_engine(self):
        _, scene = imported(self, TWO_DECK, model=CYLINDER_MODEL)
        found = [o for o in scene.objects if o['props'].get('janus_type') in ('hull', 'engine', 'engine_glow')]
        self.assertTrue(found)
        for o in found:
            self.assertRegex(o['name'], STARTER_NAME)
            self.assertNotIn('janus_id', o['props'], o['name'])
            self.assertNotIn('janus_baseline', o['props'], o['name'])

    def test_a_cylinder_engine_gets_its_glow_disc_and_a_pod_is_built_beside_it(self):
        _, scene = imported(self, TWO_DECK, model=CYLINDER_MODEL)
        self.assertEqual(scene.by_name['Engine_port']['props']['janus_type'], 'engine')
        self.assertEqual(scene.by_name['Engine_port_Glow']['props']['janus_type'], 'engine_glow')
        self.assertEqual(scene.by_name['Engine_port']['parent'], 'Ship_fx')
        self.assertEqual(scene.by_name['Engine_wing']['props']['janus_type'], 'engine')   # plan 08: pods are built too

    def test_the_cylinder_builder_is_in_the_engine_builder_module(self):
        path = os.path.join(_BLENDER_DIR, 'hull_from_profile.py')
        self.assertTrue(os.path.isfile(path), 'hull_from_profile.py does not exist')
        self.assertIn('create_cone', _read(path))
        self.assertNotIn('create_cone', _read(os.path.join(_BLENDER_DIR, 'starter_hull.py')))


def _door_error_json(run):
    with open(run.json, encoding='utf-8') as fh:
        data = json.load(fh)
    data['door_errors'] = ['door lab_door (deck deck_a): has no \'position\' {x, y, angle} with numeric x, y and angle']
    with open(run.json, 'w', encoding='utf-8') as fh:
        json.dump(data, fh)


def _duplicate_room_json(run):
    with open(run.json, encoding='utf-8') as fh:
        data = json.load(fh)
    data['decks'][0]['rooms'].append(dict(data['decks'][0]['rooms'][1]))
    with open(run.json, 'w', encoding='utf-8') as fh:
        json.dump(data, fh)


@bh.requires_blender
class RefusalTest(unittest.TestCase):
    def assert_refused(self, run, out, message):
        self.assertEqual(out.returncode, REFUSAL_EXIT, out.output[-2000:])
        self.assertFalse(os.path.exists(run.master), 'a refused import must save nothing')
        errors = bh.ship_errors(out.output)
        self.assertTrue(any(message in e for e in errors), errors)

    def test_mixed_deck_rotations_are_refused(self):
        run = ShipRun(self, TWO_DECK, mutate=lambda t: t.replace('level: 2\n', 'level: 2\n  rotation: 90\n'))
        self.assertTrue(run.snapshot()['rotation_errors'])
        self.assert_refused(run, run.run_import(), 'Mixed deck rotation')

    def test_a_structural_door_error_is_refused(self):
        run = ShipRun(self, TWO_DECK)
        _door_error_json(run)
        self.assert_refused(run, run.run_import(), 'lab_door')

    def test_a_repeated_owned_id_is_refused(self):
        run = ShipRun(self, TWO_DECK)
        _duplicate_room_json(run)
        self.assert_refused(run, run.run_import(), 'used twice')

    def test_a_cylinder_engine_without_a_radius_is_refused(self):
        run = ShipRun(self, TWO_DECK, model='engines:\n- {name: port, kind: cylinder, x: 5, y: 9, length: 6}\n')
        self.assert_refused(run, run.run_import(), 'missing radius')

    def test_an_existing_master_is_never_overwritten(self):
        run, _ = imported(self, TWO_DECK)
        before = _read_bytes(run.master)
        out = run.run_import()
        self.assertEqual(out.returncode, REFUSAL_EXIT, out.output[-2000:])
        self.assertEqual(_read_bytes(run.master), before)

    def test_an_unreadable_owned_path_exits_non_zero_and_saves_nothing(self):
        run = ShipRun(self, TWO_DECK)
        out = run.run_import(owned=os.path.join(run.root, 'missing.owned.json'))
        self.assertNotEqual(out.returncode, 0)
        self.assertFalse(os.path.exists(run.master))


@bh.requires_blender
class DryRunTest(unittest.TestCase):
    def test_dry_run_reports_the_plan_and_saves_nothing(self):
        run = ShipRun(self, TWO_DECK)
        out = run.run_import(extra=['--dry-run'])
        self.assertEqual(out.returncode, 0, out.output[-2000:])
        result = bh.ship_result(out.output)
        self.assertIsNotNone(result, out.output[-2000:])
        self.assertEqual(result['mode'], 'dry-run')
        self.assertEqual(result['rooms'], 7)
        self.assertEqual(result['doors'], 3)
        self.assertFalse(os.path.exists(run.master))


if __name__ == '__main__':
    unittest.main()
