"""
test_blender_reimport.py - re-import of a changed deckplan into an existing ship master (plan 43-12, task 3).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_blender_reimport.py" -v
(NOT `python manage.py test`). The Blender-run cases skip cleanly when Blender is absent ("Blender not
installed"). Each builds a master from a committed YAML fixture in a temporary ship directory, edits the master
or the YAML, runs the re-import with the master opened, and reads the result back with a second harness run.
Every Blender call goes through blender_harness (--python-exit-code 1 and --disable-autoexec, T-43-37).
"""

import json
import math
import os
import shutil
import sys
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
for _p in (_HERE, _BLENDER_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh  # noqa: E402
import scene_fixture  # noqa: E402
import shapes  # noqa: E402
from test_blender_import import CYLINDER_MODEL, ShipRun, imported  # noqa: E402
from test_mesh_outline import THREE_RECT_CORRIDOR, U_OUTLINE, read_back  # noqa: E402

FIXTURES = os.path.join(_HERE, 'fixtures')
ROT90 = os.path.join(FIXTURES, 'deckplan_rot90.yaml')
TWO_DECK = os.path.join(FIXTURES, 'deckplan_two_deck.yaml')
MODEL_TWO_DECK = os.path.join(FIXTURES, 'model_two_deck.yaml')
IMPORTER = os.path.join(_BLENDER_DIR, 'deckplan_to_blend.py')
REFUSAL_EXIT = 3  # holo_lib.REFUSAL_EXIT; test_blender_exit_codes pins it to the spike document

EDIT = r'''
import bpy, json, sys
args = sys.argv[sys.argv.index('--') + 1:]
sys.path.insert(0, args[0])
import holo_lib, janus_ids, shapes, mesh_outline, master_ops, ship_builders
scn = holo_lib.find_ship_scene()
root = holo_lib.ship_root(scn)
gc = tuple(root['grid_center'])
bpy.context.view_layer.update()
'''
SAVE = '\nbpy.ops.wm.save_mainfile()\n'

CLOSET = "  - id: closet\n    name: CLOSET\n    rects:\n    - {x: %d, y: 1, w: 2, h: 2}\n"
DECK_HULL_HOLE = "    holes:\n    - - [14, 6]\n      - [16, 6]\n      - [16, 8]\n      - [14, 8]\n"
STORE_ROOM = "  - id: store\n    name: STORE\n    rects:\n    - {x: 9, y: 2, w: 4, h: 4}\n"


def read_bytes(path):
    with open(path, 'rb') as fh:
        return fh.read()


def edit_master(run, body, save=True):
    """Run a short script on the master (and save it); returns the SHIP_RESULT it printed, or None."""
    path = os.path.join(run.root, 'edit_master.py')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(EDIT + body + (SAVE if save else ''))
    out = bh.run_blender(path, [bh.to_native(_BLENDER_DIR)], master=run.master)
    if out.returncode != 0:
        raise AssertionError(out.output[-3000:])
    return bh.ship_result(out.output)


def edit_yaml(run, old, new, count=1):
    """Change the ship's deckplan.yaml text and rewrite the host inputs from it."""
    path = os.path.join(run.ship_dir, 'deckplan.yaml')
    with open(path, encoding='utf-8') as fh:
        text = fh.read()
    assert old in text, f'{old!r} is not in the fixture'
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(text.replace(old, new, count))
    run.owned, run.json = scene_fixture.write_inputs(run.ship_dir, run.work, run.slug)


def reimport(run, extra=()):
    return bh.run_blender(IMPORTER, run.args(extra=extra), master=run.master)


def reimport_ok(case, run, extra=()):
    out = reimport(run, extra)
    case.assertEqual(out.returncode, 0, out.output[-3000:])
    result = bh.ship_result(out.output)
    case.assertIsNotNone(result, out.output[-3000:])
    case.assertEqual(result['mode'], 'reimport')
    return result


def values_of(read, jid):
    return shapes.Shape(read[jid]['kind'], read[jid]['values'])


class SourceContractTest(unittest.TestCase):
    def test_the_driver_still_has_no_library_write_and_one_save_call(self):
        with open(IMPORTER, encoding='utf-8') as fh:
            text = fh.read()
        self.assertEqual(text.count('libraries.write'), 0)
        self.assertEqual(text.count('save_mainfile('), 1)
        self.assertEqual(text.count('save_as_mainfile('), 1)

    def test_master_ops_exports_the_three_edits(self):
        with open(os.path.join(_BLENDER_DIR, 'master_ops.py'), encoding='utf-8') as fh:
            text = fh.read()
        for name in ('swap_mesh', 'convert_room', 'shift_owned'):
            self.assertIn(f'def {name}(', text)


@bh.requires_blender
class UntouchedReimportTest(unittest.TestCase):
    def test_an_untouched_master_reports_nothing_and_changes_nothing(self):
        run, before = imported(self, ROT90)
        result = reimport_ok(self, run)
        for key in ('created', 'updated', 'removed', 'overwritten', 'hull_conflicts'):
            self.assertEqual(result[key], [], key)
        self.assertGreater(result['kept'], 10)
        after = run.inspect()
        self.assertEqual(after.objects, before.objects)

    def test_the_save_leaves_a_backup_next_to_the_master(self):
        run, _ = imported(self, ROT90)
        self.assertFalse(os.path.exists(run.master + '1'))
        reimport_ok(self, run)
        self.assertTrue(os.path.isfile(run.master + '1'), 'no .blend1 backup was written')


@bh.requires_blender
class HullSideSurvivesTest(unittest.TestCase):
    def test_a_sentinel_on_the_hull_an_engine_a_prop_and_a_plate_survives(self):
        run, before = imported(self, TWO_DECK, model=CYLINDER_MODEL)
        edit_master(run, (
            "for name in ('Hull', 'Engine_port', 'Engine_port_Glow', 'HullPlate_shared_0'):\n"
            "    bpy.data.objects[name]['sentinel'] = 'keep-' + name\n"
            "prop = bpy.data.objects.new('Prop_crate', None)\n"
            "bpy.data.collections['SHIP_fx_Props'].objects.link(prop)\n"
            "prop['janus_type'] = 'prop'\n"
            "prop['sentinel'] = 'keep-prop'\n"
            "prop.location = (5.0, 4.0, 1.0)\n"))
        marked = run.inspect()
        reimport_ok(self, run)
        after = run.inspect()
        for name in ('Hull', 'Engine_port', 'Engine_port_Glow', 'HullPlate_shared_0', 'Prop_crate'):
            self.assertIn(name, after.by_name, name)
            self.assertEqual(after.by_name[name]['props'].get('sentinel'), 'keep-' + (
                'prop' if name == 'Prop_crate' else name), name)
            self.assertEqual(after.by_name[name]['loc'], marked.by_name[name]['loc'], name)
            self.assertEqual(after.by_name[name].get('verts'), marked.by_name[name].get('verts'), name)
        self.assertEqual(after.collections['SHIP_fx_Props'], ['Prop_crate'])

    def test_a_hull_outline_moved_in_blender_survives_and_is_no_conflict_while_the_yaml_hull_is_unchanged(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "bpy.data.objects['HullPlate_shared_0'].location.x += 2.0\n")
        result = reimport_ok(self, run)
        self.assertEqual(result['hull_conflicts'], [])
        self.assertNotIn('hull:shared:0', [o['id'] for o in result['overwritten']])
        self.assertNotIn('hull:shared:0', result['updated'] + result['removed'] + result['created'])
        outer = read_back(run)['hull:shared:0']['values']['polygon']
        self.assertEqual(sorted(p[0] for p in outer), [2.0, 2.0, 26.0, 26.0])

    def test_a_yaml_hull_edit_blender_did_not_take_is_a_reported_conflict(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "bpy.data.objects['HullPlate_shared_0'].location.x += 2.0\n")
        edit_yaml(run, '  - [24, 0]\n  - [24, 16]', '  - [24, 1]\n  - [24, 16]')   # the YAML hull changes, bounds do not
        result = reimport_ok(self, run)
        self.assertEqual([c['id'] for c in result['hull_conflicts']], ['hull:shared:0'])
        conflict = result['hull_conflicts'][0]
        self.assertEqual(conflict['fields'], ['polygon'])
        self.assertIn([24, 1], [list(p) for p in conflict['yaml']['polygon']])
        self.assertEqual(sorted(p[0] for p in conflict['scene']['polygon']), [2.0, 2.0, 26.0, 26.0])
        self.assertEqual(result['overwritten'], [])
        outer = read_back(run)['hull:shared:0']['values']['polygon']
        self.assertEqual(sorted(p[0] for p in outer), [2.0, 2.0, 26.0, 26.0], 'Blender kept its own shape')

    def test_a_yaml_hull_polygon_that_is_gone_gives_a_warning_and_the_object_stays(self):
        run, _ = imported(self, ROT90)
        edit_yaml(run, DECK_HULL_HOLE, '')
        result = reimport_ok(self, run)
        self.assertTrue(any('hull:deck:deck_r:hole:0' in w and 'no polygon in deckplan.yaml' in w
                            for w in result['warnings']), result['warnings'])
        self.assertIn('HullHole_deck_r_0', run.inspect().by_name)
        self.assertEqual(result['removed'], [])


@bh.requires_blender
class YamlWinsTest(unittest.TestCase):
    def test_a_room_moved_by_hand_is_reported_and_put_back_at_its_yaml_position(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "bpy.data.objects['Room_store'].location.x += 1.0\n")
        self.assertEqual(read_back(run)['room:store:rect:0']['values']['x'], 10.0)
        result = reimport_ok(self, run)
        self.assertEqual(result['updated'], ['room:store:rect:0'])
        self.assertEqual(len(result['overwritten']), 1)
        entry = result['overwritten'][0]
        self.assertEqual((entry['id'], entry['fields']), ('room:store:rect:0', ['x']))
        self.assertEqual(entry['from']['x'], 10.0)
        self.assertEqual(entry['to']['x'], 9)
        self.assertEqual(read_back(run)['room:store:rect:0']['values']['x'], 9.0)
        self.assertEqual(run.inspect().by_name['Room_store']['loc'], [0.0, 0.0, 0.0])

    def test_a_door_moved_by_hand_is_reported_and_put_back(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "bpy.data.objects['Door_lab_door'].location.x += 1.0\n"
                         "bpy.data.objects['Door_cabin_door'].scale.x = 1.5\n")
        result = reimport_ok(self, run)
        by_id = {o['id']: o for o in result['overwritten']}
        self.assertEqual(sorted(by_id), ['door:cabin_door', 'door:lab_door'])
        self.assertEqual(by_id['door:lab_door']['fields'], ['x'])
        self.assertEqual(by_id['door:cabin_door']['fields'], ['width'])
        read = read_back(run)
        self.assertEqual(read['door:lab_door']['values'], {'x': 14.0, 'y': 12.0, 'angle': 90.0, 'width': 1.0})
        self.assertEqual(read['door:cabin_door']['values']['width'], 2.0)
        self.assertEqual(run.inspect().by_name['Door_cabin_door']['dims'][0], 2.0)

    def test_a_circle_room_scaled_by_hand_is_reported_as_shape_and_is_a_circle_again(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "bpy.data.objects['Room_dome'].scale = (1.5, 1.0, 1.0)\n")
        result = reimport_ok(self, run)
        self.assertEqual([(o['id'], o['fields']) for o in result['overwritten']], [('room:dome:circle', ['shape'])])
        self.assertEqual(read_back(run)['room:dome:circle']['kind'], 'circle')
        self.assertEqual(len(run.inspect().by_name['Room_dome']['verts']), 96)

    def test_a_yaml_only_change_is_an_update_without_an_overwrite_report(self):
        run, _ = imported(self, ROT90)
        edit_yaml(run, '{x: 2, y: 2, w: 6, h: 4, chamfer: 1}', '{x: 2, y: 2, w: 7, h: 4, chamfer: 1}')
        result = reimport_ok(self, run)
        self.assertEqual(result['updated'], ['room:cabin:rect:0'])
        self.assertEqual(result['overwritten'], [])
        self.assertEqual(read_back(run)['room:cabin:rect:0']['values']['w'], 7.0)

    def test_a_room_added_to_the_yaml_is_created_and_one_removed_is_removed(self):
        run, _ = imported(self, ROT90)
        edit_yaml(run, '  doors:\n', CLOSET % 16 + '  doors:\n')
        result = reimport_ok(self, run)
        self.assertEqual(result['created'], ['room:closet:rect:0'])
        self.assertEqual(result['removed'], [])
        scene = run.inspect()
        self.assertIn('room:closet:rect:0', scene.by_id)
        self.assertEqual(scene.by_id['room:closet:rect:0']['parent'], 'Deck_deck_r')
        edit_yaml(run, STORE_ROOM, '')
        edit_yaml(run, CLOSET % 16, '')
        result = reimport_ok(self, run)
        self.assertEqual(sorted(result['removed']), ['room:closet:rect:0', 'room:store:rect:0'])
        scene = run.inspect()
        self.assertNotIn('room:store:rect:0', scene.by_id)
        self.assertNotIn('Room_store', scene.by_name)
        self.assertEqual(result['created'] + result['updated'], [])

    def test_blender_never_adds_a_room_by_itself(self):
        run, _ = imported(self, ROT90)
        edit_master(run, (
            "src = bpy.data.objects['Room_store']\n"
            "extra = bpy.data.objects.new('Room_extra', src.data.copy())\n"
            "src.users_collection[0].objects.link(extra)\n"
            "extra.parent = src.parent\n"
            "extra['janus_type'] = 'room'\n"))
        result = reimport_ok(self, run)
        self.assertEqual(result['created'] + result['removed'] + result['updated'], [])
        self.assertIn('Room_extra', run.inspect().by_name)


def drop_door(run, door_id):
    """Make the normalised ship lack a door the YAML still has: what the app's door rule does to an undrawable door."""
    with open(run.json, encoding='utf-8') as fh:
        ship = json.load(fh)
    for deck in ship['decks']:
        deck['doors'] = [d for d in deck['doors'] if d['id'] != door_id]
    with open(run.json, 'w', encoding='utf-8') as fh:
        json.dump(ship, fh, indent=1)


def skipped_doors(scene, slug='fx'):
    """The door ids the master says the import skipped (a JSON list on the ship root)."""
    return json.loads(scene.by_name[f'Ship_{slug}']['props']['janus_dropped_doors'])


@bh.requires_blender
class SkippedDoorTest(unittest.TestCase):
    """A door the app drops stays in the YAML, is never built and is never an error (demeter, Phase 37)."""

    def test_a_first_import_skips_the_door_and_records_it_on_the_root(self):
        run = ShipRun(self, TWO_DECK, model=MODEL_TWO_DECK)
        drop_door(run, 'lab_door')
        out = run.run_import()
        self.assertEqual(out.returncode, 0, out.output[-3000:])
        scene = run.inspect()
        self.assertNotIn('door:lab_door', scene.by_id)
        self.assertIn('door:bridge_door', scene.by_id)
        self.assertEqual(skipped_doors(scene), ['door:lab_door'])

    def test_a_master_with_no_skipped_door_records_an_empty_list(self):
        run, scene = imported(self, TWO_DECK, model=MODEL_TWO_DECK)
        self.assertEqual(skipped_doors(scene), [])

    def test_a_reimport_with_the_door_still_dropped_changes_nothing_and_does_not_refuse(self):
        run = ShipRun(self, TWO_DECK, model=MODEL_TWO_DECK)
        drop_door(run, 'lab_door')
        self.assertEqual(run.run_import().returncode, 0)
        result = reimport_ok(self, run)
        for key in ('created', 'updated', 'removed', 'overwritten'):
            self.assertEqual(result[key], [], key)
        self.assertEqual(skipped_doors(run.inspect()), ['door:lab_door'])

    def test_a_door_that_becomes_undrawable_is_removed_from_the_master(self):
        run, before = imported(self, TWO_DECK, model=MODEL_TWO_DECK)
        self.assertIn('door:lab_door', before.by_id)
        drop_door(run, 'lab_door')
        result = reimport_ok(self, run)
        self.assertEqual(result['removed'], ['door:lab_door'])
        scene = run.inspect()
        self.assertNotIn('door:lab_door', scene.by_id)
        self.assertEqual(skipped_doors(scene), ['door:lab_door'])

    def test_a_skipped_door_that_becomes_drawable_is_created_and_leaves_the_list(self):
        run = ShipRun(self, TWO_DECK, model=MODEL_TWO_DECK)
        drop_door(run, 'lab_door')
        self.assertEqual(run.run_import().returncode, 0)
        run.owned, run.json = scene_fixture.write_inputs(run.ship_dir, run.work, run.slug)   # the door is back
        result = reimport_ok(self, run)
        self.assertEqual(result['created'], ['door:lab_door'])
        scene = run.inspect()
        self.assertIn('door:lab_door', scene.by_id)
        self.assertEqual(skipped_doors(scene), [])

    def test_a_room_missing_from_the_normalised_ship_is_still_refused(self):
        run, _ = imported(self, TWO_DECK, model=MODEL_TWO_DECK)
        with open(run.json, encoding='utf-8') as fh:
            ship = json.load(fh)
        ship['decks'][0]['rooms'] = [r for r in ship['decks'][0]['rooms'] if r['id'] != 'lab']
        with open(run.json, 'w', encoding='utf-8') as fh:
            json.dump(ship, fh)
        out = reimport(run)
        self.assertEqual(out.returncode, REFUSAL_EXIT, out.output[-3000:])
        self.assertIn('not in the normalised ship', out.output)


@bh.requires_blender
class FrameChangeTest(unittest.TestCase):
    def test_a_yaml_rotation_change_sets_the_root_and_is_no_hand_edit(self):
        run, _ = imported(self, ROT90, rotation=0)
        probe = edit_master(run, (
            "marker = bpy.data.objects.new('Prop_marker', None)\n"
            "bpy.data.collections['SHIP_fx_Props'].objects.link(marker)\n"
            "marker.location = (3.0, 4.0, 0.0)\n"
            "bpy.context.view_layer.update()\n"
            "local = root.matrix_world.inverted() @ marker.matrix_world\n"
            "print('SHIP_RESULT ' + json.dumps(list(local.translation)))\n"))
        edit_yaml(run, 'rotation: 0', 'rotation: 90')
        result = reimport_ok(self, run)
        self.assertEqual(result['overwritten'], [])
        self.assertEqual(result['updated'] + result['created'] + result['removed'], [])
        scene = run.inspect()
        self.assertEqual(scene.root['props']['rotation'], 90)
        self.assertAlmostEqual(scene.root['rot'][2], -math.pi / 2, delta=1e-6)
        after = edit_master(run, (
            "local = root.matrix_world.inverted() @ bpy.data.objects['Prop_marker'].matrix_world\n"
            "print('SHIP_RESULT ' + json.dumps(list(local.translation)))\n"), save=False)
        for a, b in zip(after, probe):
            self.assertAlmostEqual(a, b, delta=1e-4)

    def test_a_grid_centre_change_keeps_the_hull_outline_at_its_grid_coordinates(self):
        run, _ = imported(self, ROT90, model=None)
        centre = run.snapshot()['grid_center']
        edit_yaml(run, '  doors:\n', CLOSET % 30 + '  doors:\n')
        self.assertNotEqual(run.snapshot()['grid_center'], centre)
        result = reimport_ok(self, run)
        self.assertEqual(result['created'], ['room:closet:rect:0'])
        self.assertEqual(result['hull_conflicts'], [])
        scene = run.inspect()
        self.assertEqual(list(scene.root['props']['grid_center']), run.snapshot()['grid_center'])
        snap = run.snapshot()
        read = read_back(run)
        for jid, item in snap['items'].items():
            if item['kind'] == 'deck':
                continue
            self.assertNotIn('error', read[jid], jid)
            self.assertTrue(shapes.same_shape(item['kind'], item['values'], values_of(read, jid)),
                            f"{jid} moved: read {read[jid]} but the YAML has {item['values']}")
        outer = read['hull:shared:0']['values']['polygon']
        self.assertEqual(sorted(p[0] for p in outer), [0.0, 0.0, 24.0, 24.0])

    def test_a_deck_level_change_moves_the_deck_and_its_rooms_together(self):
        run, _ = imported(self, TWO_DECK, model=MODEL_TWO_DECK)
        edit_yaml(run, 'level: 2', 'level: 3')
        result = reimport_ok(self, run)
        self.assertIn('deck:deck_b', result['updated'])
        scene = run.inspect()
        self.assertEqual(scene.by_name['Deck_deck_b']['loc'][2], 7.0)   # (3 - 1) * deck_spacing 3.5
        z = edit_master(run, (
            "ob = bpy.data.objects['Room_store']\n"
            "zs = [(ob.matrix_world @ v.co).z for v in ob.data.vertices]\n"
            "print('SHIP_RESULT ' + json.dumps([min(zs), max(zs)]))\n"), save=False)
        self.assertAlmostEqual(z[0], 7.0, delta=1e-4)
        self.assertAlmostEqual(z[1], 7.12, delta=1e-4)


@bh.requires_blender
class RefusalAndDryRunTest(unittest.TestCase):
    def assert_refused(self, run, out, message):
        self.assertEqual(out.returncode, REFUSAL_EXIT, out.output[-2000:])
        self.assertTrue(any(message in e for e in bh.ship_errors(out.output)), bh.ship_errors(out.output))

    def test_a_deckplan_with_mixed_deck_rotations_is_refused_and_the_master_is_unchanged(self):
        run, _ = imported(self, TWO_DECK)
        before = read_bytes(run.master)
        edit_yaml(run, 'level: 2\n', 'level: 2\n  rotation: 90\n')
        self.assert_refused(run, reimport(run), 'Mixed deck rotation')
        self.assertEqual(read_bytes(run.master), before)

    def test_a_wrong_master_format_or_slug_is_refused_and_the_master_is_unchanged(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "root['janus_format'] = 1\n")
        before = read_bytes(run.master)
        self.assert_refused(run, reimport(run), 'janus_format')
        self.assertEqual(read_bytes(run.master), before)
        edit_master(run, "root['janus_format'] = 2\nroot['slug'] = 'other'\n")
        before = read_bytes(run.master)
        self.assert_refused(run, reimport(run), "'other'")
        self.assertEqual(read_bytes(run.master), before)

    def test_a_master_with_a_repeated_owned_id_is_refused(self):
        run, _ = imported(self, ROT90)
        edit_master(run, (
            "src = bpy.data.objects['Room_store']\n"
            "twin = src.copy()\n"
            "src.users_collection[0].objects.link(twin)\n"))
        before = read_bytes(run.master)
        self.assert_refused(run, reimport(run), 'room:store:rect:0')
        self.assertEqual(read_bytes(run.master), before)

    def test_a_master_that_is_not_the_opened_file_is_refused(self):
        run, _ = imported(self, ROT90)
        before = read_bytes(run.master)
        out = bh.run_blender(IMPORTER, run.args())      # the master exists but Blender did not open it
        self.assertEqual(out.returncode, REFUSAL_EXIT, out.output[-2000:])
        self.assertEqual(read_bytes(run.master), before)

    def test_dry_run_reports_the_same_plan_and_saves_nothing(self):
        run, _ = imported(self, ROT90)
        edit_master(run, "bpy.data.objects['Room_store'].location.x += 1.0\n")
        edit_yaml(run, '  doors:\n', CLOSET % 16 + '  doors:\n')
        before = read_bytes(run.master)
        backup = read_bytes(run.master + '1')   # the earlier edit's save left one
        out = reimport(run, ['--dry-run'])
        self.assertEqual(out.returncode, 0, out.output[-2000:])
        dry = bh.ship_result(out.output)
        self.assertIsNotNone(dry)
        self.assertEqual(read_bytes(run.master), before)
        self.assertEqual(read_bytes(run.master + '1'), backup, 'a dry run must not write a backup either')
        real = reimport_ok(self, run)
        for key in ('created', 'updated', 'removed', 'overwritten', 'hull_conflicts', 'kept'):
            self.assertEqual(dry[key], real[key], key)
        self.assertTrue(dry.get('dry_run'))
        self.assertEqual(dry['created'], ['room:closet:rect:0'])
        self.assertEqual(dry['updated'], ['room:store:rect:0'])


@bh.requires_blender
class MasterOpsTest(unittest.TestCase):
    CONVERT = r'''
ctx = ship_builders.Ctx(gc, holo_lib.materials())
ob = master_ops.convert_room(ctx, scn, %(old)r, %(new)r, %(values)s)
bpy.context.view_layer.update()
raw = mesh_outline.outline_loops(ob, gc, root)
ids = sorted(o['janus_id'] for o in bpy.data.objects if 'janus_id' in o.keys())
print('SHIP_RESULT ' + json.dumps({
    'name': ob.name, 'props': {k: ob[k] for k in ob.keys() if k != '_RNA_UI'}, 'outers': raw['outers'],
    'holes': raw['holes'], 'ids': ids, 'rooms': [o.name for o in bpy.data.objects if o.name.startswith('Room_')],
    'orphans': [m.name for m in bpy.data.meshes if m.users == 0]}))
'''

    def convert(self, run, old, new, values):
        return edit_master(run, self.CONVERT % {'old': old, 'new': new, 'values': json.dumps(values)})

    def test_converting_a_circle_room_yields_one_polygon_object_with_the_new_id(self):
        run, _ = imported(self, ROT90)
        square = {'polygon': [[4, 10], [8, 10], [8, 14], [4, 14]], 'holes': []}
        out = self.convert(run, ['room:dome:circle'], 'room:dome:polygon', square)
        self.assertEqual(out['props']['janus_id'], 'room:dome:polygon')
        self.assertEqual(json.loads(out['props']['janus_baseline']), square)
        self.assertEqual(out['props']['janus_type'], 'room')
        self.assertEqual(out['props']['room_id'], 'dome')
        self.assertEqual(out['props']['deck_id'], 'deck_r')
        self.assertNotIn('room:dome:circle', out['ids'])
        self.assertEqual(out['rooms'].count(out['name']), 1)
        self.assertTrue(shapes.loops_equivalent(out['outers'][0], square['polygon']))
        self.assertEqual(out['orphans'], [])

    def test_converting_a_three_rect_room_leaves_one_object_and_no_old_ids(self):
        run, scene = imported(self, THREE_RECT_CORRIDOR)
        old = [f'room:hall:rect:{i}' for i in range(3)]
        values = {'polygon': U_OUTLINE, 'holes': []}
        out = self.convert(run, old, 'room:hall:polygon', values)
        self.assertEqual([j for j in out['ids'] if j.startswith('room:')], ['room:hall:polygon'])
        self.assertEqual(out['props']['janus_type'], 'corridor')
        self.assertEqual(json.loads(out['props']['janus_baseline']), values)
        self.assertTrue(shapes.loops_equivalent(out['outers'][0], U_OUTLINE), out['outers'])
        after = run.inspect()
        self.assertEqual([o['name'] for o in after.objects if o['name'].startswith('Room_hall')], [out['name']])
        self.assertEqual(out['orphans'], [])


if __name__ == '__main__':
    unittest.main()
