"""master_ops.py - in-place edits of a ship master, shared by re-import and by the export's master copy.

Nothing here runs at import time. Every function works on objects that already exist in an opened master and
keeps the object (its name, parent and every custom property) unless it says otherwise:

  swap_mesh      install a freshly built mesh on an owned object
  convert_room   merge the pieces of a room into one polygon object when a reshape changed the room's kind
  shift_owned    move the Blender-owned objects when the ship's grid centre changed (A31)
  follow_root    keep unparented objects registered with the ship when the root rotation changed (A30)
  delete_object  remove an object and the mesh only it used
"""
import bpy
from mathutils import Matrix, Vector

import janus_ids
import mesh_outline
import ship_builders
from holo_lib import is_preview, json_prop, ship_root


def _object_material(ctx, ob):
    """The materials of the object's current mesh, so a swap keeps what the GM may have changed."""
    mats = [m for m in (ob.data.materials if ob.type == 'MESH' and ob.data else []) if m]
    return mats or [ctx.mats['room']]


def delete_object(ob):
    """Remove an object and its mesh when nothing else uses it; children keep their place in the world."""
    for child in list(ob.children):
        world = child.matrix_world.copy()
        child.parent = None
        child.matrix_world = world
    data = ob.data if ob.type == 'MESH' else None
    bpy.data.objects.remove(ob, do_unlink=True)
    if data is not None and data.users == 0:
        bpy.data.meshes.remove(data)


def swap_mesh(ctx, ob, kind, values, z0, z1):
    """Install the mesh of `kind` and `values` (grid coordinates) on `ob` and return the object.

    The object, its parent, its parent inverse and every custom property stay; the mesh is built the way the
    first import builds it, so the object's own transform is reset to the identity it was built with (a door
    keeps its location and rotation to the caller, but its scale returns to 1 because the width is in the
    mesh). Materials of the old mesh are kept.
    """
    old = ob.data
    old_name = old.name if old else ob.name
    mats = _object_material(ctx, ob)
    if kind == 'door':
        me = ship_builders.door_mesh(old_name, values['width'])
        ob.scale = (1.0, 1.0, 1.0)
    else:
        me = ship_builders.owned_mesh(ctx, kind, values, z0, z1, mats[0], old_name)
        ob.location = (0.0, 0.0, 0.0)
        ob.rotation_euler = (0.0, 0.0, 0.0)
        ob.scale = (1.0, 1.0, 1.0)
        me.materials.clear()
    for mat in mats:
        me.materials.append(mat)
    ob.data = me
    if old is not None and old.users == 0:
        bpy.data.meshes.remove(old)
    me.name = old_name
    return ob


def _objects_by_id(scn, ids):
    found = {}
    for ob in scn.objects:
        jid = ob.get(janus_ids.PROP_ID)
        if jid in ids and jid not in found:
            found[jid] = ob
    return found


def convert_room(ctx, scn, old_ids, new_id, values):
    """Merge the objects of `old_ids` into one polygon object `new_id` (used when a reshape changed a room's kind).

    The first existing object of `old_ids` is kept: it receives the polygon mesh of `values`, its `janus_id`
    becomes `new_id` and its `janus_baseline` the polygon values; every other listed object is deleted with
    its mesh. Every other property of the kept object stays as it was.
    """
    objs = _objects_by_id(scn, set(old_ids))
    keep_id = next((j for j in old_ids if j in objs), None)
    if keep_id is None:
        raise ValueError(f'none of {list(old_ids)} exists in the master')
    keep = objs[keep_id]
    for jid, ob in objs.items():
        if ob is not keep:
            delete_object(ob)
    root = ship_root(scn)
    bpy.context.view_layer.update()
    parent = keep.parent
    z = mesh_outline.local_matrix(parent, root).translation.z if parent is not None else 0.0
    if parent is not None:
        ship_builders.place_under(keep, parent, z)
    swap_mesh(ctx, keep, 'polygon', values, z, z + ship_builders.ROOM_T)
    keep[janus_ids.PROP_ID] = new_id
    keep[janus_ids.PROP_BASELINE] = json_prop(values)
    return keep


def shift_owned(root, dx, dy):
    """Move every Blender-owned object when the grid centre moved by (dx, dy) (A31).

    Grid (x, y) is Blender `(x - cx, cy - y)`, so a centre that moved by (dx, dy) moves every local position
    by (-dx, +dy). Objects that are direct children of the root or of a deck empty, and objects with no
    parent (their world vector is the root rotation applied to the local one), are translated; the root, the
    deck empties, the derived deck floors and preview objects are not; anything deeper moves with its parent.
    """
    scn = root.users_scene[0]
    bpy.context.view_layer.update()
    delta = Vector((-float(dx), float(dy), 0.0))
    world_delta = root.matrix_world.to_3x3() @ delta
    decks = {ob for ob in scn.objects if ob.get(janus_ids.PROP_TYPE) == 'deck'}
    for ob in list(scn.objects):
        if ob is root or ob in decks or ob.get(janus_ids.PROP_TYPE) == 'deck_floor' or is_preview(ob):
            continue
        if ob.parent is None:
            ob.location = ob.location + world_delta
        elif ob.parent is root or ob.parent in decks:
            ob.location = ob.location + delta


def follow_root(root, old_world):
    """After the root's rotation changed, move unparented objects so they keep their place relative to the ship.

    `old_world` is the root's `matrix_world` from before the change; the view layer must be updated first.
    """
    bpy.context.view_layer.update()
    change = root.matrix_world @ Matrix(old_world).inverted()
    for ob in list(root.users_scene[0].objects):
        if ob is not root and ob.parent is None and not is_preview(ob):
            ob.matrix_world = change @ ob.matrix_world
