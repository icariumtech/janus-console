"""starter_hull.py - the hull side of a ship master, built on first import only (A16, D-05, D-07).

`build_starter_hull` is the single dispatch point for the hull. With a `hull_profile` in model.yaml it solves
the profile (`hull_profile.solve_profile`, the same pure solver the `check` command runs) and builds the
station loft `Hull` with its `Hull_Lines` outline; a profile too small for the floors raises `Refusal` before
anything is built, so nothing is saved (D-07, D-09, A19). Without one it builds the prototype's lofted ghost
shell from the shared hull polygons (the `hull_rings` override honoured) and the deck-only hull modules (pods
and superstructure that span one deck) as extruded `hull` objects. Every engine of the one `engines` list is
built by `hull_from_profile.build_engines`, by kind (a cylinder with an optional glow disc, a pod with an
optional ring), with or without a profile (D-08).

Everything built here has `janus_type` `hull`, `engine`, `engine_glow` or `outline` and carries NO `janus_id`
and no baseline: after the first import these objects belong to Blender and are never matched, rebuilt or
rewritten (A18).
"""
import importlib

from mathutils import geometry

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
        return built + hull_from_profile.build_engines(scn, root, c_hull, engines, grid_center, ctx.mats,
                                                        solved.chamfer)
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

    return built + hull_from_profile.build_engines(scn, root, c_hull, engines, grid_center, ctx.mats)
