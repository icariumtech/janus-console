"""mesh_outline.py - read the geometry of owned objects back from a ship master, in grid coordinates.

Every reader takes the ship `root` object and the `grid_center` and works on
`M = root.matrix_world.inverted() @ ob.matrix_world`: a vertex or an axis is first expressed in the root's own
frame (the unrotated ship) and only then mapped to grid coordinates `(cx + x, cy - y)` (D-08). The deck
rotation lives on the root, so it is invisible here: an unmoved room of a rotation-90 ship reads back to its
YAML values exactly as on a rotation-0 ship.

`outline_loops` and `door_raw` return the raw geometry that `shapes.values_from_raw` turns into a `Shape`;
`owned_values` does both. `union_outline` gives the outline of several room pieces joined (the exact boolean
union the first prototype used for multi-rect rooms), on temporary objects that are removed afterwards.

The outline walk is the one of the prototype exporter (`top_outline`, `nest`, `simplify`): the loops of the
highest upward-facing faces, with T-junctions healed so faces that touch along part of an edge share it.
"""
import math
from collections import defaultdict

import bmesh
import bpy
from mathutils import Vector

import shapes

FLAT_TOL = 1e-3       # upward faces within this height of the top still count as the floor
READ_DECIMALS = 5     # raw coordinates; `shapes` quantises to 3 decimals when it builds the values
STRAIGHT = 1e-4       # sine of the turn below which a vertex is collinear and dropped


# ---------------------------------------------------------------- frames
def local_matrix(ob, root):
    """The object's transform expressed in the ship root's own (unrotated) frame."""
    return root.matrix_world.inverted() @ ob.matrix_world


def to_grid(co, grid_center):
    """A point in the root's local frame -> deckplan grid [x, y]: `(cx + x, cy - y)`."""
    return [round(co.x + float(grid_center[0]), READ_DECIMALS), round(float(grid_center[1]) - co.y, READ_DECIMALS)]


# ---------------------------------------------------------------- loop helpers
def area(loop):
    return sum(loop[i - 1][0] * loop[i][1] - loop[i][0] * loop[i - 1][1] for i in range(len(loop))) / 2


def inside(pt, poly):
    x, y = pt
    r = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[i - 1]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            r = not r
    return r


def simplify(loop):
    """Drop collinear points so a dissolved n-gon edge doesn't leave extra vertices."""
    out = []
    n = len(loop)
    for i in range(n):
        a, b, c = loop[i - 1], loop[i], loop[(i + 1) % n]
        ab = (b[0] - a[0], b[1] - a[1])
        bc = (c[0] - b[0], c[1] - b[1])
        scale = math.hypot(*ab) * math.hypot(*bc)
        if scale > 0 and abs(ab[0] * bc[1] - ab[1] * bc[0]) > STRAIGHT * scale:
            out.append(b)
    return out


def nest(loops):
    """Split loops into outers and holes by nesting depth (an even depth is an outer)."""
    outers, holes = [], []
    for i, loop in enumerate(loops):
        depth = sum(1 for j, o in enumerate(loops) if j != i and inside(loop[0], o))
        (holes if depth % 2 else outers).append(loop)
    outers.sort(key=lambda l: -abs(area(l)))
    return outers, holes


def top_outline(ob, grid_center, root):
    """Boundary loops of the mesh's highest upward-facing faces, in grid coords. Raises ValueError."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(local_matrix(ob, root))
    bm.normal_update()
    up = [f for f in bm.faces if f.normal.z > 0.99]
    if not up:
        bm.free()
        raise ValueError(f'{ob.name}: no upward-facing faces (not a floor slab?)')
    top_z = max(f.calc_center_median().z for f in up)
    top = {f for f in up if abs(f.calc_center_median().z - top_z) < FLAT_TOL}
    stray = [f for f in up if f not in top and f.calc_center_median().z > top_z - 0.5]
    if stray:
        bm.free()
        raise ValueError(f'{ob.name}: floor is not flat ({len(stray)} upward faces at a different height)')
    # Drop everything but the top faces, then heal T-junctions (a vertex of one face lying
    # inside another face's edge), so faces that touch along part of an edge share it.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in top], context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_edges], context='VERTS')
    for _ in range(100):
        split = False
        for e in [e for e in bm.edges if len(e.link_faces) == 1]:
            a, b = e.verts[0].co, e.verts[1].co
            seg = b - a
            length2 = seg.length_squared
            if length2 == 0:
                continue
            for v in bm.verts:
                if v in e.verts:
                    continue
                t = (v.co - a).dot(seg) / length2
                if 1e-4 < t < 1 - 1e-4 and (a + seg * t - v.co).length < 1e-4:
                    _, nv = bmesh.utils.edge_split(e, e.verts[0], t)
                    nv.co = v.co.copy()
                    split = True
                    break
            if split:
                break
        if not split:
            break
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    edges = [e for e in bm.edges if len(e.link_faces) == 1]
    nxt = defaultdict(list)
    for e in edges:
        a, b = e.verts
        nxt[a].append(b)
        nxt[b].append(a)
    loops, seen = [], set()
    for start in list(nxt):
        if start in seen:
            continue
        loop, prev, cur = [], None, start
        while cur not in seen:
            seen.add(cur)
            loop.append(to_grid(cur.co, grid_center))
            cand = [v for v in nxt[cur] if v is not prev and v not in seen]
            if not cand:
                break
            prev, cur = cur, cand[0]
        if len(loop) >= 3:
            loops.append(simplify(loop))
    bm.free()
    return [l for l in loops if len(l) >= 3], top_z


# ---------------------------------------------------------------- readers
def outline_loops(ob, grid_center, root):
    """`{outers, holes}` of the object's floor in grid coordinates (the nested loops of its top faces).

    Raises ValueError, naming the object, when there is no top face or the floor is not flat.
    """
    loops, _ = top_outline(ob, grid_center, root)
    outers, holes = nest(loops)
    return {'outers': outers, 'holes': holes}


def door_raw(ob, grid_center, root):
    """`{x, y, xaxis, width}` of a door marker: its centre, the local X axis in grid components, its width."""
    m = local_matrix(ob, root)
    x, y = to_grid(m.translation, grid_center)
    axis = m.to_3x3() @ Vector((1.0, 0.0, 0.0))
    return {'x': x, 'y': y, 'xaxis': [axis.x, -axis.y], 'width': ob.dimensions.x}


def owned_values(ob, grid_center, root, kind, baseline):
    """The `shapes.Shape` an owned object reads back as. Raises ValueError or `shapes.ShapeError`."""
    if kind == 'door':
        raw = door_raw(ob, grid_center, root)
    else:
        raw = outline_loops(ob, grid_center, root)
    return shapes.values_from_raw(kind, baseline, raw)


def union_outline(objects, grid_center, root):
    """The outline `{outers, holes}` of the exact boolean union of several floor pieces.

    Each piece is copied, into the root's local frame, onto a temporary object; the first gets a UNION boolean
    modifier per other piece (the prototype's rule); the evaluated result is read with `outline_loops`. Every
    temporary object and mesh is removed again, also when the read raises.
    """
    objects = list(objects)
    if not objects:
        raise ValueError('union_outline needs at least one object')
    scn = bpy.context.scene
    temps, meshes = [], []

    def temporary(name, source):
        me = source.data.copy()
        me.name = name
        me.transform(local_matrix(source, root))
        tmp = bpy.data.objects.new(name, me)
        scn.collection.objects.link(tmp)
        tmp.matrix_world = root.matrix_world.copy()
        temps.append(tmp)
        meshes.append(me)
        return tmp

    result = None
    try:
        base = temporary('_union_tmp', objects[0])
        for i, other in enumerate(objects[1:]):
            piece = temporary(f'_union_{i}', other)
            mod = base.modifiers.new(f'U{i}', 'BOOLEAN')
            mod.operation = 'UNION'
            mod.solver = 'EXACT'
            mod.object = piece
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        evaluated = base.evaluated_get(dg)
        merged = bpy.data.meshes.new_from_object(evaluated)
        meshes.append(merged)
        flat = bpy.data.objects.new('_union_result', merged)
        scn.collection.objects.link(flat)
        temps.append(flat)
        flat.matrix_world = root.matrix_world.copy()
        bpy.context.view_layer.update()
        result = outline_loops(flat, grid_center, root)
    finally:
        for tmp in temps:
            bpy.data.objects.remove(tmp)
        for me in meshes:
            if me.name in bpy.data.meshes and me.users == 0:
                bpy.data.meshes.remove(me)
    return result
