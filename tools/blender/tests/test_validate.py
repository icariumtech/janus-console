"""
test_validate.py - stdlib unittest coverage for tools/blender/ship_validate.py.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_validate.py" -v
(NOT `python manage.py test` - tools/ is not a Django app, and no Blender is needed.)
"""

import json
import math
import os
import struct
import sys
import tempfile
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import ship_validate as sv

ROTATION_VECTORS = os.path.join(_REPO_ROOT, 'core', 'tests', 'fixtures', 'deck_rotation_vectors.json')
CONTRACT_TS = os.path.join(_REPO_ROOT, 'src', 'components', 'domain', 'ship3d', 'scene', 'contract.ts')
GOOD_FP = 'a' * 64


def build_glb(gltf, trailing_bin=b'', magic=b'glTF', version=2, chunk_type=0x4E4F534A, truncate=0, length_delta=0):
    """Build glb bytes from a glTF dict, with knobs to corrupt each header field."""
    payload = json.dumps(gltf).encode('utf-8')
    payload += b' ' * (-len(payload) % 4)
    chunks = struct.pack('<II', len(payload), chunk_type) + payload
    if trailing_bin:
        chunks += struct.pack('<II', len(trailing_bin), 0x004E4942) + trailing_bin
    total = 12 + len(chunks) + length_delta
    data = magic + struct.pack('<II', version, total) + chunks
    return data[: len(data) - truncate] if truncate else data


def good_gltf(root_rotation_deg=0):
    root = {
        'name': 'cronus',
        'children': [1, 2],
        'extras': {
            'janus_type': 'ship',
            'janus_format': 1,
            'slug': 'cronus',
            'grid_center': [9.5, 6],
            'rotation': root_rotation_deg,
            'janus_geometry_fingerprint': GOOD_FP,
        },
    }
    if root_rotation_deg:
        root['rotation'] = sv.root_rotation_quaternion(root_rotation_deg)
    return {
        'asset': {'version': '2.0'},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [
            root,
            {'name': 'hull', 'mesh': 0, 'extras': {'janus_type': 'hull', 'edge_style': 'hull', 'edge_angle': 30}},
            {'name': 'crate', 'mesh': 1, 'extras': {'janus_type': 'prop', 'janus_id': 'prop:crate', 'edge_style': 'prop'}},
        ],
        'meshes': [{'name': 'hull', 'primitives': []}, {'name': 'crate', 'primitives': []}],
        'materials': [{'name': 'm'}],
    }


class SlugTests(unittest.TestCase):
    def test_accepts_safe_slugs(self):
        for slug in ('cronus', 'patrol_gunboat', 'a1', 'a-b', '9ship', 'x' * 64):
            with self.subTest(slug):
                self.assertTrue(sv.slug_ok(slug))

    def test_rejects_unsafe_slugs(self):
        for slug in ('', '../x', 'a/b', 'A b', '-lead', '.lead', '_lead', 'x' * 65, 'a b', 'a.b', 'ab\n', None, 5, ['a']):
            with self.subTest(repr(slug)):
                self.assertFalse(sv.slug_ok(slug))


class RotationTests(unittest.TestCase):
    def test_uniform_rotations_are_clean(self):
        self.assertEqual(sv.rotation_errors([{'id': 'a'}, {'id': 'b', 'rotation': 0}]), [])
        self.assertEqual(sv.rotation_errors([{'id': 'a', 'rotation': 90}, {'id': 'b', 'rotation': 90}]), [])
        self.assertEqual(sv.rotation_errors([]), [])

    def test_mixed_rotations_name_each_deck(self):
        lines = sv.rotation_errors([{'id': 'deck_a', 'rotation': 90}, {'id': 'deck_b', 'rotation': 0}])
        self.assertIn('deck_a: rotation 90', lines)
        self.assertIn('deck_b: rotation 0', lines)

    def test_invalid_rotation_names_the_deck(self):
        for value, text in ((45, '45'), ('90', '90'), (True, 'true')):
            with self.subTest(repr(value)):
                lines = sv.rotation_errors([{'id': 'deck_a', 'rotation': value}])
                self.assertIn(f'deck_a: rotation {text}', lines)

    def test_matches_the_golden_rotation_vectors(self):
        with open(ROTATION_VECTORS, encoding='utf-8') as handle:
            cases = json.load(handle)['cases']
        self.assertGreaterEqual(len(cases), 12)
        for case in cases:
            with self.subTest(case['name']):
                errors = sv.rotation_errors(case['decks'])
                self.assertEqual(errors == [], case['kind'] == 'none')


class DoorStructureTests(unittest.TestCase):
    def _door(self, **kw):
        door = {'id': 'd1', 'rooms': ['a', 'b'], 'position': {'x': 1, 'y': 1, 'angle': 0}, 'status': 'CLOSED'}
        door.update(kw)
        return door

    def test_clean_doors_report_nothing(self):
        self.assertEqual(sv.door_structure_errors([{'id': 'main', 'doors': [self._door()]}]), [])

    def test_reports_the_contract_messages(self):
        decks = [{'id': 'main', 'doors': [
            self._door(id=''),
            self._door(id='dup'),
            self._door(id='dup'),
            {'id': 'nopos', 'rooms': ['a']},
            {'id': 'rel', 'along': {'a': 1}},
            self._door(id='badstatus', status='AJAR'),
        ]}]
        text = '\n'.join(sv.door_structure_errors(decks))
        self.assertIn("no usable 'id'", text)
        self.assertIn('already used', text)
        self.assertIn("no 'position'", text)
        self.assertIn("'along'", text)
        self.assertIn('must be one of', text)


class IdentityTests(unittest.TestCase):
    def test_clean_entries(self):
        entries = [
            ('Room.A', 'room', 'room:a:rect:0'),
            ('Cor', 'corridor', 'room:c:rect:0'),
            ('Door1', 'door', 'door:d1'),
            ('Plate', 'hull_plate', 'hull:shared:0'),
            ('Deck', 'deck', 'deck:main'),
            ('Crate', 'prop', 'prop:crate'),
        ]
        self.assertEqual(sv.identity_errors(entries), [])

    def test_missing_id_on_owned_type(self):
        errors = sv.identity_errors([('Door1', 'door', None), ('Room', 'room', '')])
        self.assertEqual(len(errors), 2)
        self.assertIn('Door1', errors[0])

    def test_duplicate_id_names_both_objects(self):
        errors = sv.identity_errors([('First', 'door', 'door:d1'), ('Second', 'door', 'door:d1')])
        self.assertEqual(len(errors), 1)
        self.assertIn('First', errors[0])
        self.assertIn('Second', errors[0])

    def test_prefix_must_match_the_type(self):
        errors = sv.identity_errors([('Door1', 'door', 'room:a:rect:0')])
        self.assertEqual(len(errors), 1)
        self.assertIn('Door1', errors[0])

    def test_unowned_types_are_not_checked(self):
        self.assertEqual(sv.identity_errors([('Hull', 'hull', None), ('Glow', 'engine_glow', None)]), [])


def _two_rooms(right_x=4):
    return [{'id': 'main', 'rooms': [
        {'id': 'a', 'rects': [{'x': 0, 'y': 0, 'w': 4, 'h': 3}]},
        {'id': 'b', 'rects': [{'x': right_x, 'y': 0, 'w': 4, 'h': 3}]},
    ], 'doors': [{'id': 'd1', 'rooms': ['a', 'b'], 'position': {'x': 4, 'y': 1.5, 'angle': 90}}]}]


class DoorWallTests(unittest.TestCase):
    def test_nothing_moved_reports_nothing(self):
        self.assertEqual(sv.door_wall_regressions(_two_rooms(), _two_rooms()), [])

    def test_moving_a_room_off_the_door_is_reported(self):
        errors = sv.door_wall_regressions(_two_rooms(), _two_rooms(right_x=5))
        self.assertEqual(len(errors), 1)
        self.assertIn('d1', errors[0])

    def test_the_report_names_the_doors_two_rooms(self):
        errors = sv.door_wall_regressions(_two_rooms(), _two_rooms(right_x=5))
        self.assertIn('rooms a and b', errors[0])

    def test_an_exterior_door_report_names_its_one_room(self):
        def plan(w):
            return [{'id': 'main', 'rooms': [{'id': 'a', 'rects': [{'x': 0, 'y': 0, 'w': w, 'h': 3}]}],
                     'doors': [{'id': 'ext', 'rooms': ['a'], 'position': {'x': 4, 'y': 1.5, 'angle': 90}}]}]
        self.assertIn('room a', sv.door_wall_regressions(plan(4), plan(5))[0])

    def test_door_already_off_its_wall_is_not_reported(self):
        before = _two_rooms(right_x=5)
        self.assertEqual(sv.door_wall_regressions(before, _two_rooms(right_x=6)), [])

    def test_exterior_door_on_a_one_room_wall(self):
        def plan(w):
            return [{'id': 'main', 'rooms': [{'id': 'a', 'rects': [{'x': 0, 'y': 0, 'w': w, 'h': 3}]}],
                     'doors': [{'id': 'ext', 'rooms': ['a'], 'position': {'x': 4, 'y': 1.5, 'angle': 90}}]}]
        self.assertEqual(sv.door_wall_regressions(plan(4), plan(4)), [])
        self.assertEqual(len(sv.door_wall_regressions(plan(4), plan(5))), 1)

    def test_unresolvable_rooms_are_skipped(self):
        after = _two_rooms()
        after[0]['doors'][0]['rooms'] = ['a', 'ghost']
        self.assertEqual(sv.door_wall_regressions(_two_rooms(), after), [])
        self.assertEqual(sv.door_wall_regressions('x', None), [])
        self.assertEqual(sv.door_wall_regressions([None, {'doors': 3}], [{'id': 'main', 'doors': [4]}]), [])

    def test_door_missing_from_after_is_skipped(self):
        after = _two_rooms()
        after[0]['doors'] = []
        self.assertEqual(sv.door_wall_regressions(_two_rooms(), after), [])


class AllowlistTests(unittest.TestCase):
    def test_per_type_allowlists(self):
        self.assertEqual(sv.allowed_extras('ship'), frozenset(sv.ROOT_EXTRAS))
        self.assertNotIn('decks', sv.allowed_extras('ship'))
        self.assertEqual(sv.allowed_extras('hull'), frozenset({'janus_type', 'edge_style', 'edge_angle'}))
        self.assertEqual(sv.allowed_extras('engine'), frozenset({'janus_type', 'edge_style', 'edge_angle'}))
        self.assertEqual(sv.allowed_extras('engine_glow'), frozenset({'janus_type'}))
        self.assertEqual(sv.allowed_extras('outline'), frozenset({'janus_type', 'outline_of'}))
        self.assertEqual(sv.allowed_extras('prop'), frozenset({'janus_type', 'janus_id', 'edge_style', 'edge_angle'}))
        self.assertEqual(sv.allowed_extras('room'), frozenset())
        self.assertEqual(sv.allowed_extras(None), frozenset())

    def test_type_sets(self):
        self.assertEqual(sv.HULL_FAMILY_TYPES, frozenset({'hull', 'engine', 'engine_glow', 'outline'}))
        self.assertEqual(sv.OWNED_TYPES, frozenset({'room', 'corridor', 'door', 'hull_plate', 'deck'}))
        self.assertTrue(sv.HULL_FAMILY_TYPES <= sv.EXPORT_TYPES)
        self.assertIn('prop', sv.EXPORT_TYPES)
        self.assertIn('ship', sv.EXPORT_TYPES)
        self.assertFalse(sv.OWNED_TYPES & sv.EXPORT_TYPES)

    def test_strip_keeps_only_allowed_keys(self):
        stripped = sv.strip_to_allowlist('prop', {
            'janus_type': 'prop', 'janus_id': 'prop:x', 'edge_style': 'prop', 'edge_angle': 20,
            'gm_note': 'secret', 'description': 'leak',
        })
        self.assertEqual(stripped, {'janus_type': 'prop', 'janus_id': 'prop:x', 'edge_style': 'prop', 'edge_angle': 20})

    def test_strip_unknown_type_is_empty(self):
        self.assertEqual(sv.strip_to_allowlist('room', {'janus_type': 'room', 'name': 'x'}), {})
        self.assertEqual(sv.strip_to_allowlist(None, {'a': 1}), {})
        self.assertEqual(sv.strip_to_allowlist('prop', None), {})


class ReadGlbTests(unittest.TestCase):
    def test_reads_bytes_with_a_bin_chunk(self):
        data = build_glb(good_gltf(), trailing_bin=b'\x00\x01\x02\x03')
        self.assertEqual(sv.read_glb_json(data)['asset'], {'version': '2.0'})

    def test_reads_a_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'm.glb')
            with open(path, 'wb') as handle:
                handle.write(build_glb(good_gltf()))
            self.assertEqual(sv.read_glb_json(path)['scene'], 0)

    def test_rejects_corrupt_files(self):
        gltf = good_gltf()
        cases = {
            'wrong magic': build_glb(gltf, magic=b'GLTF'),
            'wrong version': build_glb(gltf, version=1),
            'truncated': build_glb(gltf, truncate=9),
            'length mismatch': build_glb(gltf, length_delta=4),
            'first chunk not json': build_glb(gltf, chunk_type=0x004E4942),
            'too short': b'glTF',
            'empty': b'',
        }
        for name, data in cases.items():
            with self.subTest(name):
                with self.assertRaises(sv.GlbError):
                    sv.read_glb_json(data)

    def test_rejects_invalid_json_and_non_objects(self):
        payload = b'{not json}  '
        data = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(payload)) + struct.pack('<II', len(payload), 0x4E4F534A) + payload
        with self.assertRaises(sv.GlbError):
            sv.read_glb_json(data)
        payload = b'[1, 2]  '
        data = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(payload)) + struct.pack('<II', len(payload), 0x4E4F534A) + payload
        with self.assertRaises(sv.GlbError):
            sv.read_glb_json(data)


class ExtrasViolationTests(unittest.TestCase):
    def test_a_clean_glb_has_no_violations(self):
        self.assertEqual(sv.extras_violations(good_gltf()), [])
        self.assertEqual(sv.extras_violations(good_gltf(90)), [])

    def test_node_gm_note_is_reported(self):
        gltf = good_gltf()
        gltf['nodes'][1]['extras']['gm_note'] = 'the captain is the android'
        errors = sv.extras_violations(gltf)
        self.assertTrue(any('gm_note' in line for line in errors))

    def test_root_decks_list_is_reported(self):
        gltf = good_gltf()
        gltf['nodes'][0]['extras']['decks'] = [{'id': 'main'}]
        self.assertTrue(any('decks' in line for line in sv.extras_violations(gltf)))

    def test_mesh_extras_are_reported(self):
        gltf = good_gltf()
        gltf['meshes'][0]['extras'] = {'secret': 1}
        self.assertTrue(any('mesh' in line for line in sv.extras_violations(gltf)))

    def test_material_extras_are_reported(self):
        gltf = good_gltf()
        gltf['materials'][0]['extras'] = {'secret': 1}
        self.assertTrue(any('material' in line for line in sv.extras_violations(gltf)))

    def test_scene_extras_are_reported(self):
        gltf = good_gltf()
        gltf['scenes'][0]['extras'] = {'secret': 1}
        self.assertTrue(any('scene' in line for line in sv.extras_violations(gltf)))

    def test_other_collections_and_top_level_extras_are_reported(self):
        for key in ('accessors', 'images', 'textures', 'cameras', 'animations', 'skins'):
            with self.subTest(key):
                gltf = good_gltf()
                gltf[key] = [{'extras': {'secret': 1}}]
                self.assertTrue(any(key.rstrip('s') in line for line in sv.extras_violations(gltf)))
        gltf = good_gltf()
        gltf['extras'] = {'secret': 1}
        self.assertTrue(sv.extras_violations(gltf))
        gltf = good_gltf()
        gltf['asset']['extras'] = {'secret': 1}
        self.assertTrue(sv.extras_violations(gltf))

    def test_owned_types_must_not_reach_the_glb(self):
        for janus_type in ('room', 'door', 'corridor', 'hull_plate', 'deck'):
            with self.subTest(janus_type):
                gltf = good_gltf()
                gltf['nodes'].append({'name': 'x', 'extras': {'janus_type': janus_type}})
                self.assertTrue(any(janus_type in line for line in sv.extras_violations(gltf)))

    def test_node_extras_without_a_type_are_reported(self):
        gltf = good_gltf()
        gltf['nodes'].append({'name': 'x', 'extras': {'note': 'hi'}})
        self.assertTrue(sv.extras_violations(gltf))

    def test_root_field_values_are_checked(self):
        bad = {
            'rotation': 45,
            'grid_center': [1],
            'janus_geometry_fingerprint': 'ABC',
        }
        for key, value in bad.items():
            with self.subTest(key):
                gltf = good_gltf()
                gltf['nodes'][0]['extras'][key] = value
                self.assertTrue(sv.extras_violations(gltf))

    def test_malformed_json_never_raises(self):
        for value in ({}, {'nodes': 'x'}, {'nodes': [None, 3]}, {'meshes': [None]}, []):
            with self.subTest(repr(value)):
                self.assertIsInstance(sv.extras_violations(value), list)


class RootRotationTests(unittest.TestCase):
    def test_quaternion_values(self):
        for degrees, expected in ((0, [0, 0, 0, 1]), (90, [0, -0.7071, 0, 0.7071]), (180, [0, -1, 0, 0]), (270, [0, -0.7071, 0, -0.7071])):
            with self.subTest(degrees):
                got = sv.root_rotation_quaternion(degrees)
                self.assertEqual(len(got), 4)
                for a, b in zip(got, expected):
                    self.assertAlmostEqual(a, b, places=4)

    def test_matching_root_rotation_reports_nothing(self):
        self.assertEqual(sv.extras_violations(good_gltf(90)), [])
        self.assertEqual(sv.extras_violations(good_gltf(0)), [])
        self.assertEqual(sv.extras_violations(good_gltf(180)), [])

    def test_missing_node_rotation_with_nonzero_extras_is_reported(self):
        gltf = good_gltf(90)
        del gltf['nodes'][0]['rotation']
        errors = sv.extras_violations(gltf)
        self.assertEqual(len(errors), 1)
        self.assertIn('[0, 0, 0, 1]', errors[0])
        self.assertIn('-0.7071', errors[0])

    def test_node_rotation_with_zero_extras_is_reported(self):
        gltf = good_gltf(0)
        gltf['nodes'][0]['rotation'] = sv.root_rotation_quaternion(90)
        self.assertEqual(len(sv.extras_violations(gltf)), 1)

    def test_wrong_node_rotation_is_reported(self):
        gltf = good_gltf(90)
        gltf['nodes'][0]['rotation'] = [0, 0.7071068, 0, 0.7071068]
        self.assertEqual(len(sv.extras_violations(gltf)), 1)

    def test_quaternion_sign_does_not_matter(self):
        gltf = good_gltf(90)
        gltf['nodes'][0]['rotation'] = [-v if v else 0 for v in gltf['nodes'][0]['rotation']]
        self.assertEqual(sv.extras_violations(gltf), [])

    def test_small_difference_is_tolerated(self):
        gltf = good_gltf(90)
        gltf['nodes'][0]['rotation'][1] += 5e-5
        self.assertEqual(sv.extras_violations(gltf), [])

    def test_malformed_node_rotation_is_reported(self):
        gltf = good_gltf(90)
        gltf['nodes'][0]['rotation'] = 'x'
        self.assertEqual(len(sv.extras_violations(gltf)), 1)

    def test_contract_ts_sign_is_still_minus_degrees(self):
        with open(CONTRACT_TS, encoding='utf-8') as handle:
            lines = handle.read().splitlines()
        defining = [line for line in lines if 'return' in line and '/ 180' in line and 'degrees' in line]
        self.assertTrue(defining, 'shipRootRotationY return line not found in contract.ts')
        self.assertTrue(any('-degrees * Math.PI) / 180' in line for line in defining),
                        'contract.ts changed the sign of shipRootRotationY; update root_rotation_quaternion in ship_validate.py')
        self.assertTrue(any('export function shipRootRotationY' in line for line in lines))


class ImportTests(unittest.TestCase):
    def test_module_has_no_bpy_dependency(self):
        self.assertNotIn('bpy', sys.modules)
        self.assertTrue(math.isfinite(sv.root_rotation_quaternion(90)[3]))


if __name__ == '__main__':
    unittest.main()
