"""hull_from_profile.py - the profile hull and the engines of a ship master, as importable builders (D-07, D-08).

This was the prototype script that rebuilt a ship's ghost hull inside a build .blend. It is now a library: no
module-level work, no scene lookup, no wipe of old objects, no JSON read and no save. `starter_hull.py` calls it
once, on the first import (A18); after that the objects belong to Blender and are never rebuilt or rewritten.

  * `build_profile_hull` lofts a chamfered box (8 flat sides) through the stations that
    `hull_profile.solve_profile` derived from the room floors, and gives the hull an edges-only `_Lines` outline;
  * `build_engines` builds every entry of the one `engines:` list by kind: a `cylinder` (with an optional glow
    disc at `nozzle_y`) or a `pod` (a tapered chamfered loft with an edges-only outline and an optional upright
    ring).

Objects get `janus_type` hull / engine / engine_glow / outline, `edge_style=none` on the lofted solids (the app
then draws exactly the panel seams, never the triangulation diagonals), and NO `janus_id` and no baseline.

Coordinates: the solver works in deckplan grid units (1 unit = 1 m, y runs bow to stern, z is metres above the
lowest deck floor). Blender X is grid x minus the grid centre x, Blender Y is the grid centre y minus grid y.
Every object is a child of the ship root and is built in the root's unrotated frame (D-08).
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

CHAMFER_DEFAULT = 0.3       # the chamfer of a pod when the ship has no hull_profile (hull_profile.DEFAULT_CHAMFER)
POD_TAPER_FRACTION = 0.8    # the pod ends taper over min(r * 0.8, length / 3)
RING_SEGMENTS, RING_TUBE_SEGMENTS = 48, 10
CYLINDER_SEGMENTS, GLOW_SEGMENTS = 24, 32
GLOW_SCALE = 0.85           # the glow disc is a little smaller than the nozzle


class _Frame:
    """grid (x right, y down) to Blender (X right, Y up), centred on the grid centre."""

    def __init__(self, grid_center):
        self.cx, self.cy = float(grid_center[0]), float(grid_center[1])

    def x(self, grid_x):
        return grid_x - self.cx

    def y(self, grid_y):
        return self.cy - grid_y


# ---------------------------------------------------------------- mesh helpers
def section(xc, a, zb, zt, Y, chamfer=CHAMFER_DEFAULT):
    """A chamfered box, 8 corners, counter-clockwise seen from the bow, at Blender Y.

    `a` is the half width, `zb`..`zt` the z range, `xc` the centreline x; `chamfer` is the corner cut as a
    fraction of the smaller half-size. With no chamfer the four corners are not repeated.
    """
    b = (zt - zb) / 2
    zc = (zt + zb) / 2
    c = chamfer * min(a, b)
    if c > 1e-9:
        pts = [(a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b), (a - c, -b)]
    else:
        pts = [(a, -b), (a, b), (-a, b), (-a, -b)]
    return [Vector((xc + x, Y, zc + z)) for x, z in pts]


def loft(name, rings_pts, mat):
    """A mesh through the rings (lists of points, one list per section) with both end caps, flat shaded."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in ring] for ring in rings_pts]
    n = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    for ring in (rings[0], rings[-1]):
        bm.faces.new(ring)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = False
    return me


def add(collection, root, name, me, janus_type, loc=(0, 0, 0), panel_lines=True):
    """Link a hull or engine mesh under the root. With panel_lines, its quad edges also go out as a separate
    edges-only `outline` object (glTF LINES) and the solid itself gets no crease outlines (`edge_style=none`)."""
    ob = bpy.data.objects.new(name, me)
    collection.objects.link(ob)
    ob.parent = root
    ob.location = loc
    ob['janus_type'] = janus_type
    if panel_lines:
        ob['edge_style'] = 'none'
        lm = bpy.data.meshes.new(f'{name}_Lines')
        lm.from_pydata([v.co.copy() for v in me.vertices], [tuple(e.vertices) for e in me.edges], [])
        lo = bpy.data.objects.new(f'{name}_Lines', lm)
        collection.objects.link(lo)
        lo.parent = root
        lo.location = loc
        lo['janus_type'] = 'outline'
        lo['outline_of'] = name
    return ob


# ---------------------------------------------------------------- the profile hull
def build_profile_hull(scn, root, collection, keys, xc, chamfer, grid_center, materials):
    """The `Hull` loft through the solved stations, plus its `Hull_Lines` outline. Returns the objects built (2).

    keys: `[[y, half_width, z_bottom, z_top, forced], ...]` and xc, chamfer: from `hull_profile.solve_profile`
    (grid units). grid_center: the grid centre the root carries. No scene wipe, no save.
    """
    frame = _Frame(grid_center)
    rings = [section(frame.x(xc), k[1], k[2], k[3], frame.y(k[0]), chamfer) for k in keys]
    add(collection, root, 'Hull', loft('Hull', rings, materials['hull']), 'hull')
    return 2


# ---------------------------------------------------------------- engines
def _cylinder(collection, root, frame, eng, materials):
    """The 24-segment cylinder running along Y, plus a glow disc at nozzle_y when the engine has one."""
    name, z = eng['name'], eng.get('z', 0.9)
    me = bpy.data.meshes.new(f'Engine_{name}')
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=CYLINDER_SEGMENTS, radius1=eng['radius'],
                          radius2=eng['radius'], depth=eng['length'])
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bm.to_mesh(me)
    bm.free()
    me.materials.append(materials['hull'])
    ob = bpy.data.objects.new(f'Engine_{name}', me)
    collection.objects.link(ob)
    ob.parent = root
    ob.location = (frame.x(eng['x']), frame.y(eng['y']), z)
    ob['janus_type'] = 'engine'
    built = 1
    if 'nozzle_y' in eng:
        gm = bpy.data.meshes.new(f'Engine_{name}_Glow')
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=GLOW_SEGMENTS, radius=eng['radius'] * GLOW_SCALE)
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
        bm.to_mesh(gm)
        bm.free()
        gm.materials.append(materials['wire_amber'])
        glow = bpy.data.objects.new(f'Engine_{name}_Glow', gm)
        collection.objects.link(glow)
        glow.parent = root
        glow.location = (frame.x(eng['x']), frame.y(eng['nozzle_y']), z)
        glow['janus_type'] = 'engine_glow'
        built += 1
    return built


def _ring_mesh(name, ring, materials):
    """An upright torus: axis across the ship, so it reads as a circle from the side."""
    bm = bmesh.new()
    big, tube = ring['r'], ring['tube']
    rows = []
    for i in range(RING_SEGMENTS):
        u = 2 * math.pi * i / RING_SEGMENTS
        row = []
        for k in range(RING_TUBE_SEGMENTS):
            w = 2 * math.pi * k / RING_TUBE_SEGMENTS
            rr = big + tube * math.cos(w)
            row.append(bm.verts.new((tube * math.sin(w), rr * math.cos(u), rr * math.sin(u))))
        rows.append(row)
    for i in range(RING_SEGMENTS):
        a_, b_ = rows[i], rows[(i + 1) % RING_SEGMENTS]
        for k in range(RING_TUBE_SEGMENTS):
            k1 = (k + 1) % RING_TUBE_SEGMENTS
            bm.faces.new((a_[k], a_[k1], b_[k1], b_[k]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(materials['hull'])
    return me


def _pod(collection, root, frame, eng, chamfer, materials):
    """The tapered chamfered loft of a pod, its `_Lines` outline and, when given, its upright ring."""
    y0, y1, r = eng['y0'], eng['y1'], eng['r']
    taper = min(r * POD_TAPER_FRACTION, abs(y1 - y0) / 3)
    lo, hi = min(y0, y1), max(y0, y1)
    stops = [(lo, 0.55), (lo + taper, 1.0), (hi - taper, 1.0), (hi, 0.7)]
    mid = frame.y((y0 + y1) / 2)
    rings = [section(0, r * s, -r * s, r * s, frame.y(y) - mid, chamfer) for y, s in stops]
    name = f"Engine_{eng['name']}"
    add(collection, root, name, loft(name, rings, materials['hull']), 'engine',
        (frame.x(eng['x']), mid, eng['z']))
    built = 2
    if 'ring' in eng:
        ring = eng['ring']
        add(collection, root, f'{name}_Ring', _ring_mesh(f'{name}_Ring', ring, materials), 'engine',
            (frame.x(eng['x']), frame.y(ring['y']), eng['z']), panel_lines=False)
        built += 1
    return built


def build_engines(scn, root, collection, engines, grid_center, materials, chamfer=CHAMFER_DEFAULT):
    """Build every engine of the normalised `engines` list (`hull_profile.parse_engines`) by its kind.

    A `cylinder` makes `Engine_<name>` (and `Engine_<name>_Glow` when `nozzle_y` is given); a `pod` makes
    `Engine_<name>`, `Engine_<name>_Lines` and, when it has a `ring`, `Engine_<name>_Ring`. `chamfer` is the
    pod's corner cut: the hull profile's chamfer when the ship has one. Returns the number of objects built.
    """
    frame = _Frame(grid_center)
    built = 0
    for eng in engines:
        if eng['kind'] == 'cylinder':
            built += _cylinder(collection, root, frame, eng, materials)
        elif eng['kind'] == 'pod':
            built += _pod(collection, root, frame, eng, chamfer, materials)
        else:
            raise ValueError(f"engine {eng.get('name')!r} has kind {eng['kind']!r}; the kinds are cylinder and pod")
    return built
