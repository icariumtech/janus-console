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


if __name__ == '__main__':
    unittest.main()
