"""hull_from_profile.py - (re)build a ship's ghost hull and engines inside its build .blend.

Run by `tools/blender/ship.sh build <slug>` when model.yaml has a `hull_profile`.

Replaces every janus_type=hull / engine / engine_glow object in the .blend with:

  * one hard-surface hull: flat panels between the side-profile stations, with a
    chamfered-box cross-section (8 flat sides). Height comes from the side-profile
    trace, width from the room floors; stations are pushed out wherever needed so the
    hull always wraps every floor (plus a margin) along its whole length;
  * optional engine nacelles (chamfered box prisms) with an optional round ring.

Profile and nacelles come from data/ships/<slug>/model.yaml (via tools/blender/out/<slug>.json,
since Blender's Python has no PyYAML), in deckplan grid units (1 unit = 1 m; y runs
bow -> stern; z is metres above the lowest deck floor):

  hull_profile:
    stations: [[y, z_bottom, z_top], ...]   # side-view silhouette of the main body; a
                                            # 4th value forces that station's half width
    chamfer: 0.3                            # corner cut, fraction of the smaller half-size
    margin: 1.0                             # clearance around room floors
    ignore_rooms: ["engine_pod_*"]          # rooms that should not widen the hull
  nacelles:
    - {name: fore_port, x: 2, y0: 44, y1: 82, z: -2, r: 5.5, ring: {y: 54, r: 9, tube: 0.7}}

Hull and nacelles also get an edges-only `<name>_Lines` object (janus_type=outline) holding their
panel seams, exported as glTF lines; the solids themselves get edge_style=none so the app never
outlines triangulation diagonals. Rings keep the default crease outlines. Decks, rooms and doors are not touched.
Saves the .blend in place.
"""
import bpy, bmesh, fnmatch, json, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib, holo_lib  # noqa: E402
importlib.reload(holo_lib)
from holo_lib import find_ship_scene, is_preview, materials, ship_root  # noqa: E402

scn = find_ship_scene()
root = ship_root(scn)
SLUG = root['slug']
CX, CY = (float(v) for v in root['grid_center'])
with open(os.path.join(HERE, 'out', f'{SLUG}.json'), encoding='utf-8') as f:
    CFG = json.load(f).get('overrides') or {}
PROF = CFG['hull_profile']
CHAMFER = float(PROF.get('chamfer', 0.3))
MARGIN = float(PROF.get('margin', 1.0))
IGNORE = PROF.get('ignore_rooms', [])
ROOM_CLEAR = 2.6           # headroom above a floor the hull must clear
SAMPLE = 0.5               # containment check spacing along the ship
M = materials()


def BY(y_grid):            # grid y -> Blender Y
    return CY - y_grid


def BX(x_grid):
    return x_grid - CX


# ---------------------------------------------------------------- remove the old hull
removed = 0
for ob in list(scn.objects):
    if ob.get('janus_type') in ('hull', 'engine', 'engine_glow', 'outline') or (
            is_preview(ob) and ob.parent and ob.parent.get('janus_type') in ('hull', 'engine')):
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if isinstance(me, bpy.types.Mesh) and me.users == 0:
            bpy.data.meshes.remove(me)
        removed += 1

# ---------------------------------------------------------------- what the hull has to wrap
floors = []   # (z_top, [(a, b) world-space edge endpoints])
for ob in scn.objects:
    if ob.type != 'MESH' or ob.get('janus_type') not in ('room', 'corridor'):
        continue
    if any(fnmatch.fnmatch(str(ob.get('room_id', '')), pat) for pat in IGNORE):
        continue
    mw = ob.matrix_world
    vs = [mw @ v.co for v in ob.data.vertices]
    floors.append((max(v.z for v in vs), [(vs[e.vertices[0]], vs[e.vertices[1]]) for e in ob.data.edges]))

XC = 0.0
_all_x = [p.x for _, es in floors for e in es for p in e]
if _all_x:
    XC = (min(_all_x) + max(_all_x)) / 2   # one centreline: a symmetric hull


def need_at(y_grid):
    """(half width, z_bottom, z_top) the hull needs at this grid y, or None if no floor."""
    Y = BY(y_grid)
    xs, zs = [], []
    for z, edges in floors:
        hit = False
        for a, b in edges:
            if (a.y - Y) * (b.y - Y) <= 0 and abs(a.y - b.y) > 1e-9:
                t = (Y - a.y) / (b.y - a.y)
                xs.append(a.x + (b.x - a.x) * t); hit = True
        if hit:
            zs.append(z)
    if not xs:
        return None
    return max(abs(x - XC) for x in xs) + MARGIN, min(zs) - MARGIN, max(zs) + ROOM_CLEAR


def fits(a, zb, zt, need):
    """Does a chamfered box (half width a, z zb..zt) contain the floors' bounding corners?"""
    hw, nb, nt = need
    if hw > a + 1e-6 or nb < zb - 1e-6 or nt > zt + 1e-6:
        return False
    b = (zt - zb) / 2; zc = (zt + zb) / 2
    c = CHAMFER * min(a, b)
    return all(hw + abs(z - zc) <= a + b - c + 1e-6 for z in (nb, nt))


def grow(a, zb, zt, need):
    """Smallest growth (width first, then height) that makes the section fit."""
    hw, nb, nt = need
    a, zb, zt = max(a, hw), min(zb, nb), max(zt, nt)
    for _ in range(200):
        if fits(a, zb, zt, need):
            break
        a += 0.1
    return a, zb, zt


# ---------------------------------------------------------------- stations
st = sorted(PROF['stations'], key=lambda s: s[0])
keys = []   # [y, a, zb, zt, forced_width]
for s in st:
    keys.append([s[0], s[3] if len(s) > 3 else 0.0, s[1], s[2], len(s) > 3])

# 1. each station must wrap the floors in its own half-spans
for i, k in enumerate(keys):
    y0 = (keys[i - 1][0] + k[0]) / 2 if i else k[0]
    y1 = (k[0] + keys[i + 1][0]) / 2 if i + 1 < len(keys) else k[0]
    y = y0
    while y <= y1 + 1e-9:
        n = need_at(y)
        if n:
            k[1], k[2], k[3] = grow(k[1], k[2], k[3], n)
        y += SAMPLE

# 2. stations with no floors nearby (bow tip, stern) taper from the nearest floored one by height
floored = [k for k in keys if k[1] > 0]
for k in keys:
    if k[1] <= 0:
        near = min(floored, key=lambda f: abs(f[0] - k[0]))
        k[1] = max(1.0, near[1] * min(1.0, (k[3] - k[2]) / max(near[3] - near[2], 1e-6)))

# 3. flat panels interpolate linearly between stations; push both ends out until every
#    sample in between contains its floors
for _ in range(30):
    changed = False
    for k0, k1 in zip(keys, keys[1:]):
        y = k0[0]
        while y <= k1[0]:
            n = need_at(y)
            if n:
                t = (y - k0[0]) / (k1[0] - k0[0])
                a, zb, zt = (k0[j] + (k1[j] - k0[j]) * t for j in (1, 2, 3))
                if not fits(a, zb, zt, n):
                    ga, gb, gt = grow(a, zb, zt, n)
                    for k in (k0, k1):
                        k[1] += ga - a; k[2] += gb - zb; k[3] += gt - zt
                    changed = True
            y += SAMPLE
    if not changed:
        break


# ---------------------------------------------------------------- mesh helpers
def section(xc, a, zb, zt, Y):
    """Chamfered box, 8 corners, counter-clockwise seen from the bow."""
    b = (zt - zb) / 2; zc = (zt + zb) / 2
    c = CHAMFER * min(a, b)
    pts = [(a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b), (a - c, -b)]
    return [Vector((xc + x, Y, zc + z)) for x, z in pts]


def loft(name, rings_pts, mat):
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
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = False
    return me


hull_col = next((c for c in root.users_collection), scn.collection)


def add(name, me, loc=(0, 0, 0), panel_lines=True):
    """Link a hull/engine mesh. With panel_lines, its quad edges also go out as a separate
    edges-only `outline` object (glTF LINES), and the solid itself gets no crease outlines:
    the app then draws exactly the panel seams, never the triangulation diagonals."""
    ob = bpy.data.objects.new(name, me); hull_col.objects.link(ob)
    ob.parent = root; ob.location = loc
    ob['janus_type'] = 'engine' if name.startswith('Engine_') else 'hull'
    if panel_lines:
        ob['edge_style'] = 'none'
        lm = bpy.data.meshes.new(f'{name}_Lines')
        lm.from_pydata([v.co.copy() for v in me.vertices], [tuple(e.vertices) for e in me.edges], [])
        lo = bpy.data.objects.new(f'{name}_Lines', lm); hull_col.objects.link(lo)
        lo.parent = root; lo.location = loc
        lo['janus_type'] = 'outline'; lo['outline_of'] = name
    return ob


add('Hull', loft('Hull', [section(XC, k[1], k[2], k[3], BY(k[0])) for k in keys], M['hull']))

# ---------------------------------------------------------------- nacelles
made = []
for n in CFG.get('nacelles', []):
    y0, y1, r = n['y0'], n['y1'], n['r']
    taper = min(r * 0.8, abs(y1 - y0) / 3)
    lo, hi = min(y0, y1), max(y0, y1)
    prof = [(lo, 0.55), (lo + taper, 1.0), (hi - taper, 1.0), (hi, 0.7)]
    rings = [section(0, r * s, -r * s, r * s, BY(y) - BY((y0 + y1) / 2)) for y, s in prof]
    name = f"Engine_{n['name']}"
    add(name, loft(name, rings, M['hull']), (BX(n['x']), BY((y0 + y1) / 2), n['z']))
    made.append(name)
    if 'ring' in n:
        rg = n['ring']
        bm = bmesh.new()
        R, tube = rg['r'], rg.get('tube', 0.6)
        segs, tsegs = 48, 10
        verts = []
        for i in range(segs):
            u = 2 * math.pi * i / segs
            ring = []
            for k in range(tsegs):
                w = 2 * math.pi * k / tsegs
                rr = R + tube * math.cos(w)
                # ring stands upright, axis across the ship (seen as a circle from the side)
                ring.append(bm.verts.new((tube * math.sin(w), rr * math.cos(u), rr * math.sin(u))))
            verts.append(ring)
        for i in range(segs):
            for k in range(tsegs):
                a_, b_ = verts[i], verts[(i + 1) % segs]
                bm.faces.new((a_[k], a_[(k + 1) % tsegs], b_[(k + 1) % tsegs], b_[k]))
        me = bpy.data.meshes.new(f'{name}_Ring'); bm.to_mesh(me); bm.free()
        me.materials.append(M['hull'])
        add(f'{name}_Ring', me, (BX(n['x']), BY(rg['y']), n['z']), panel_lines=False)
        made.append(f'{name}_Ring')

bpy.ops.wm.save_mainfile()
print('SHIP_RESULT ' + json.dumps({'slug': SLUG, 'removed': removed, 'stations': len(keys),
                                   'engines': made, 'hull': [[round(v, 1) for v in k[:4]] for k in keys]}))
