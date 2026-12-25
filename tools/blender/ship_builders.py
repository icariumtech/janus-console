"""ship_builders.py - importable bpy builders for a ship master, shared by import, re-import and export.

No scene work happens at import time: every function takes what it needs and returns the object it made,
so deckplan_to_blend.py (first import), the re-import (plan 12) and the exporter (plan 09) build every
owned object the same way. The outline rules (rect with chamfer, circle, polygon with holes) come from
shapes.py, the identity and property names from janus_ids.py, so the meshes are the ones the write-back
reads again.

Coordinates: grid (x right, y down) maps to Blender (X right, Y up) as `X = x - cx, Y = cy - y`, where
(cx, cy) is the grid centre the root carries. Every child is built in this UNROTATED grid frame; the deck
rotation is applied once, by the root empty (`root_rotation_z`), never to a vertex (D-08).
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector, geometry

import janus_ids
import shapes
from holo_lib import MASTER_FORMAT, json_prop

FLOOR_T = 0.08       # deck plate thickness (below the deck's Z)
ROOM_T = 0.12        # room floor slab thickness (above the deck's Z)
PLATE_T = 0.08       # hull outline and hull hole slab thickness
DOOR_H, DOOR_T = 0.3, 0.35   # low door marker across the doorway

# Preview accent guess from room id/name; the app colours from its own palette.
ACCENT_WORDS = {
    'amber': ('bridge', 'cockpit', 'command', 'computer', 'airlock'),
    'hazard': ('cryo', 'cyropod', 'reactor', 'brig', 'hazard'),
}


class Ctx:
    """What every builder needs: the grid centre of the ship and the material table."""

    def __init__(self, center, mats):
        self.cx, self.cy = float(center[0]), float(center[1])
        self.mats = mats

    def P(self, x, y, z=0.0):
        """deckplan grid (x right, y down) -> Blender (X right, Y up), centred on the grid centre."""
        return Vector((x - self.cx, -(y - self.cy), z))


def root_rotation_z(degrees):
    """The ship root's Z rotation (radians) for a deck rotation in degrees.

    This is the Blender image of `shipRootRotationY` in src/components/domain/ship3d/scene/contract.ts, which
    returns minus the angle about the vertical axis: Blender Z maps to glTF Y with the same angle (A2).
    """
    return -math.radians(degrees)


def deck_z(level, lowest_level, spacing):
    """Floor height of a deck: the same rule as `deckFloorY` in contract.ts."""
    return (level - lowest_level) * spacing


def accent_for(room, overrides):
    accents = (overrides or {}).get('accents') or {}
    if room['id'] in accents:
        return accents[room['id']]
    if room['type'] == 'corridor':
        return 'corridor'
    key = f"{room['id']} {room.get('name', '')}".lower()
    for acc, words in ACCENT_WORDS.items():
        if any(w in key for w in words):
            return acc
    return 'room'


# ---------------------------------------------------------------- geometry
def point_in_poly(pt, poly):
    x, y = pt
    inside = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[i - 1]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            inside = not inside
    return inside


def slab_bm(ctx, bm, outer, holes, z0, z1):
    """Add a closed prism (outer loop minus holes) between z0 and z1 to bm."""
    loops = [shapes.clean_loop(outer)] + [shapes.clean_loop(h) for h in holes]
    loops = [lp for lp in loops if len(lp) >= 3]
    if not loops:
        return
    bot, top = [], []
    for loop in loops:
        bot.append([bm.verts.new(ctx.P(x, y, z0)) for x, y in loop])
        top.append([bm.verts.new(ctx.P(x, y, z1)) for x, y in loop])
    flat_b = [v for lp in bot for v in lp]
    flat_t = [v for lp in top for v in lp]
    tris = geometry.tessellate_polygon([[ctx.P(x, y) for x, y in lp] for lp in loops])
    for a, b, c in tris:
        for f in ((flat_b[a], flat_b[b], flat_b[c]), (flat_t[a], flat_t[b], flat_t[c])):
            try:
                bm.faces.new(f)
            except ValueError:
                pass
    for lb, lt in zip(bot, top):
        n = len(lb)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((lb[i], lb[j], lt[j], lt[i]))


def mesh_from(name, build, mat):
    bm = bmesh.new()
    build(bm)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    # merge coplanar cap triangles back into n-gons so edges read cleanly
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    return me


def new_obj(name, data, col, parent=None):
    ob = bpy.data.objects.new(name, data)
    col.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def owned_mesh(ctx, kind, values, z0, z1, mat, name):
    """The one mesh builder for an owned outline: `rect`, `polygon`, `circle` and `hull_polygon` values.

    The loops come from `shapes.loops_for`, the same rules the write-back inverts. A polygon keeps its holes;
    every other kind is one loop.
    """
    loops = shapes.loops_for(kind, values)
    outer = loops['outers'][0]
    return mesh_from(name, lambda bm: slab_bm(ctx, bm, outer, loops['holes'], z0, z1), mat)


def mark(ob, jid, janus_type, values, **extra):
    """Stable identity and the baseline the next export compares against (D-05)."""
    ob[janus_ids.PROP_ID] = jid
    ob[janus_ids.PROP_TYPE] = janus_type
    ob[janus_ids.PROP_BASELINE] = json_prop(values)
    for key, value in extra.items():
        ob[key] = value
    return ob


def place_under(ob, parent, z):
    """Parent `ob` (built in absolute z) to `parent` whose Z location is `z`, without moving the mesh."""
    ob.parent = parent
    ob.matrix_parent_inverse = Matrix.Translation((0, 0, -z))
    return ob


# ---------------------------------------------------------------- owned objects
def build_root(scn, collection, slug, grid_center, rotation, fingerprint):
    """The ship root empty: carries the format, the grid centre, the deck rotation and the one rotation."""
    root = new_obj(f'Ship_{slug}', None, collection)
    root.empty_display_type = 'PLAIN_AXES'
    root[janus_ids.PROP_TYPE] = 'ship'
    root['janus_format'] = MASTER_FORMAT
    root['slug'] = slug
    root['grid_center'] = [float(grid_center[0]), float(grid_center[1])]
    root['rotation'] = int(rotation)
    root[janus_ids.PROP_FINGERPRINT] = fingerprint
    root.rotation_euler.z = root_rotation_z(rotation)
    return root


def build_deck(collection, root, deck_id, level, z, values):
    """A deck empty at the deck's floor height, a child of the root at local XY zero with no rotation."""
    grp = new_obj(f'Deck_{deck_id}', None, collection, root)
    grp.empty_display_type = 'PLAIN_AXES'
    grp.empty_display_size = 0.5
    grp.location = (0.0, 0.0, z)
    mark(grp, janus_ids.deck_id(deck_id), 'deck', values, deck_id=deck_id)
    return grp


def build_room(ctx, collection, deck_obj, z, name, jid, kind, values, room, deck_id, accent):
    """One editable floor slab for a rect, polygon or circle of a room (A3: one object per rect)."""
    me = owned_mesh(ctx, kind, values, z, z + ROOM_T, ctx.mats[accent], name)
    ob = place_under(new_obj(name, me, collection), deck_obj, z)
    janus_type = 'corridor' if room['type'] == 'corridor' else 'room'
    mark(ob, jid, janus_type, values, deck_id=deck_id, room_id=room['id'], accent=accent)
    return ob


def door_mesh(name, width):
    """The mesh of a door marker: a low cube `width` long along its local X (no material yet)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(width, DOOR_T, DOOR_H), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    return me


def build_door(ctx, collection, deck_obj, z, door, values, deck_id):
    """A low marker cube across the doorway: width along its local X, set by the grid angle (grid y is flipped)."""
    me = door_mesh(f"Door_{door['id']}", values['width'])
    airlockish = door['type'] in ('airlock', 'blast_door') or any('airlock' in r for r in door['rooms'])
    me.materials.append(ctx.mats['amber'] if airlockish else ctx.mats['room'])
    ob = place_under(new_obj(f"Door_{door['id']}", me, collection), deck_obj, z)
    ob.location = ctx.P(values['x'], values['y'], z + DOOR_H / 2)
    ob.rotation_euler.z = -math.radians(values['angle'])
    mark(ob, janus_ids.door_id(door['id']), 'door', values, door_id=door['id'], deck_id=deck_id,
         rooms=','.join(door['rooms']), door_type=door['type'], door_status=door['status'])
    return ob


def build_plate(ctx, collection, parent, z, name, jid, values, is_hole):
    """A hull outline (or a hull hole) as one flat slab of its loop alone. Blender owns it after the first import (A5)."""
    mat = ctx.mats['hazard'] if is_hole else ctx.mats['hull']
    me = owned_mesh(ctx, 'hull_polygon', values, z - PLATE_T, z, mat, name)
    ob = place_under(new_obj(name, me, collection), parent, z)   # the root sits at z 0, a deck at its floor height
    return mark(ob, jid, 'hull_plate', values)


def build_floor(ctx, collection, deck_obj, z, deck_id, shared, deck_hull):
    """The derived floor plate of a deck: shared hull plus the deck's own hull, holes from both. Rebuilt on every import."""
    outers = list((shared or {}).get('polygons', [])) + list((deck_hull or {}).get('polygons', []))
    holes = list((shared or {}).get('holes', [])) + list((deck_hull or {}).get('holes', []))
    if not outers:
        return None
    name = f'DeckFloor_{deck_id}'

    def build(bm):
        for o in outers:
            oc = shapes.clean_loop(o)
            inside = [h for h in holes if point_in_poly(shapes.clean_loop(h)[0], oc)]
            slab_bm(ctx, bm, o, inside, z - FLOOR_T, z)

    ob = place_under(new_obj(name, mesh_from(name, build, ctx.mats['deck']), collection), deck_obj, z)
    ob[janus_ids.PROP_TYPE] = 'deck_floor'
    ob['deck_id'] = deck_id
    return ob
