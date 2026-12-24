"""starter_hull.py - the default hull side of a ship master, built on first import only (A16, D-05, D-07).

`build_starter_hull` is the single dispatch point for the hull: it builds the prototype's lofted ghost shell
from the shared hull polygons (the `hull_rings` override honoured), the deck-only hull modules (pods and
superstructure that span one deck) as extruded `hull` objects, and the cylinder engines of every `engines`
entry with `kind: cylinder`, with a glow disc when `nozzle_y` is given. The profile hull (`hull_profile`) and
`kind: pod` engines are delivered by plan 08 at this same dispatch point; this plan builds neither.

Everything built here has `janus_type` `hull`, `engine` or `engine_glow` and carries NO `janus_id` and no
baseline: after the first import these objects belong to Blender and are never matched, rebuilt or rewritten.
"""
import importlib
import math

import bmesh
import bpy
from mathutils import Matrix, geometry

import hull_from_profile
import hull_profile
import shapes
from holo_lib import Refusal
from ship_builders import point_in_poly, mesh_from, new_obj, place_under, slab_bm

# A Blender session keeps imported modules between runs; these two are not in the importer's reload list.
for _module in (hull_profile, hull_from_profile):
    importlib.reload(_module)

SHELL_DEFAULT_H = 2.4   # interior height the hull shell wraps (model.yaml room_height)
MODULE_BELOW, MODULE_ABOVE = 0.3, 0.5   # a deck-only hull module reaches this far under and over its deck
CYLINDER_FIELDS = ('name', 'x', 'y', 'radius', 'length')


def lofted(ctx, name, pts, rings, mat):
    """Stack scaled copies of an outline about its centroid: rings = [(z, sx, sy)]."""
    pts = shapes.clean_loop(pts)
    mx = sum(p[0] for p in pts) / len(pts)
    my = sum(p[1] for p in pts) / len(pts)

    def build(bm):
        layers = [[bm.verts.new(ctx.P(mx + (x - mx) * sx, my + (y - my) * sy, z)) for x, y in pts]
                  for z, sx, sy in rings]
        tris = geometry.tessellate_polygon([[ctx.P(x, y) for x, y in pts]])
        for layer in (layers[0], layers[-1]):
            for a, b, c in tris:
                bm.faces.new((layer[a], layer[b], layer[c]))
        for a, b in zip(layers, layers[1:]):
            for i in range(len(pts)):
                j = (i + 1) % len(pts)
                bm.faces.new((a[i], a[j], b[j], b[i]))
    return mesh_from(name, build, mat)


def _cylinder_engine(ctx, collection, root, eng):
    missing = [f for f in CYLINDER_FIELDS if eng.get(f) is None]
    if missing:
        raise Refusal(f"engine {eng.get('name', '?')} (cylinder) is missing {', '.join(missing)}")
    side = eng['name']
    z = eng.get('z', 0.9)
    me = bpy.data.meshes.new(f'Engine_{side}')
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=eng['radius'], radius2=eng['radius'],
                          depth=eng['length'])
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bm.to_mesh(me)
    bm.free()
    me.materials.append(ctx.mats['hull'])
    ob = new_obj(f'Engine_{side}', me, collection, root)
    ob.location = ctx.P(eng['x'], eng['y'], z)
    ob['janus_type'] = 'engine'
    if 'nozzle_y' in eng:
        me = bpy.data.meshes.new(f'Engine_{side}_Glow')
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=eng['radius'] * 0.85)
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
        bm.to_mesh(me)
        bm.free()
        me.materials.append(ctx.mats['wire_amber'])
        glow = new_obj(f'Engine_{side}_Glow', me, collection, root)
        glow.location = ctx.P(eng['x'], eng['nozzle_y'], z)
        glow['janus_type'] = 'engine_glow'


def plan_hull(ship, overrides):
    """Everything that can refuse the hull side, decided before one object of it is built (D-07, D-09).

    Returns `(engines, solved)`: the normalised engines and the solved profile (None without a hull_profile).
    A profile too small for the floors, or malformed engines, raise `Refusal` with one line per fault.
    """
    try:
        engines = hull_profile.parse_engines(overrides)
        solved = None
        if overrides.get('hull_profile') is not None:
            solved = hull_profile.solve_profile({'decks': ship['decks']}, overrides)
    except hull_profile.HullTooSmall as exc:
        raise Refusal(exc.errors) from None
    except hull_profile.ProfileError as exc:
        raise Refusal(str(exc)) from None
    return engines, solved


def build_starter_hull(scn, root, ship, overrides, grid_center, helpers):
    """Build the hull side: the profile hull, or the default lofted hull and deck-only modules, and the engines.

    First import only. helpers: ctx (ship_builders.Ctx), hull_collection, and deck_objs
    {deck_id: (deck empty, floor z, collection)}. Returns the number of objects built.
    """
    engines, solved = plan_hull(ship, overrides)
    ctx, c_hull, decks = helpers.ctx, helpers.hull_collection, helpers.deck_objs
    if solved is not None:   # A19: the profile hull replaces the lofted default hull and the deck-only modules
        built = hull_from_profile.build_profile_hull(scn, root, c_hull, solved.keys, solved.xc, solved.chamfer,
                                                     grid_center, ctx.mats)
        return built + _build_engines(ctx, c_hull, root, engines)
    shell_h = overrides.get('room_height', SHELL_DEFAULT_H)
    top_z = max(z for _, z, _ in decks.values()) + shell_h
    default_rings = [(-1.6, 0.55, 0.92), (-0.6, 0.92, 0.98), (0.0, 1.0, 1.0),
                     (top_z + 0.3, 1.0, 1.0), (top_z + 1.3, 0.62, 0.95)]
    rings = [tuple(r) for r in overrides['hull_rings']] if 'hull_rings' in overrides else default_rings
    built = 0

    shared = ship.get('hull') or {'polygons': [], 'holes': []}
    for i, poly in enumerate(shared['polygons']):
        name = 'Hull' if i == 0 else f'Hull_{i}'
        ob = new_obj(name, lofted(ctx, name, poly, rings, ctx.mats['hull']), c_hull, root)
        ob['janus_type'] = 'hull'
        built += 1

    # deck-only hull modules (pods, superstructure) span just their deck
    for deck in ship['decks']:
        deck_hull = deck.get('hull') or {}
        deck_ob, z, c_deck = decks[deck['id']]
        for i, poly in enumerate(deck_hull.get('polygons', [])):
            name = f"Hull_{deck['id']}_{i}"
            pc = shapes.clean_loop(poly)
            holes = [h for h in deck_hull.get('holes', []) if point_in_poly(shapes.clean_loop(h)[0], pc)]
            me = mesh_from(name, lambda bm, poly=poly, holes=holes: slab_bm(
                ctx, bm, poly, holes, z - MODULE_BELOW, z + shell_h + MODULE_ABOVE), ctx.mats['hull'])
            ob = place_under(new_obj(name, me, c_deck), deck_ob, z)
            ob['janus_type'] = 'hull'
            ob['deck_id'] = deck['id']
            built += 1

    return built + _build_engines(ctx, c_hull, root, engines)


def _build_engines(ctx, collection, root, engines):
    built = 0
    for eng in engines:
        if eng['kind'] == 'cylinder':
            _cylinder_engine(ctx, collection, root, eng)
            built += 2 if 'nozzle_y' in eng else 1
    return built
