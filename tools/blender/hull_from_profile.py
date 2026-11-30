"""hull_from_profile.py - (re)build a ship's ghost hull and engines inside its ship.blend.

  tools/blender/ship.sh hull <slug>      (then: ship.sh export <slug> --render)

Replaces every janus_type=hull / engine / engine_glow object in the .blend with:

  * one smooth lofted hull: superellipse cross-sections along the ship's length.
    Height comes from a side-profile trace, width from the deck floors themselves,
    and every station is widened/raised as needed so the hull always wraps every
    deck floor that passes through it (plus a margin);
  * optional engine nacelles (capsules along the ship) with an optional ring.

Profile and nacelles come from tools/blender/ships/<slug>.json, in deckplan grid units
(1 unit = 1 m; y runs bow -> stern; z is metres above the lowest deck floor):

  "hull_profile": {
    "stations": [[y, z_bottom, z_top], ...],      # side-view silhouette of the main body
    "exponent": 3.0,                              # cross-section superellipse (2 = ellipse)
    "margin": 1.0,                                # clearance around room floors
    "step": 1.5,                                  # station spacing along the ship
    "smooth_window": 6.0,                         # metres; wider = smoother, roomier hull
    "ignore_rooms": ["engine_pod_*"]              # rooms that should not widen the hull
  },
  "nacelles": [{"name": "fore_port", "x": 2, "y0": 44, "y1": 82, "z": -2, "r": 5.5,
                "ring": {"y": 54, "r": 9, "tube": 0.7}}]

The decks, rooms and doors are not touched. Saves the .blend in place.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import importlib, holo_lib  # noqa: E402
importlib.reload(holo_lib)
from holo_lib import find_ship_scene, is_preview, materials, ship_root  # noqa: E402

scn = find_ship_scene()
root = ship_root(scn)
SLUG = root['slug']
CX, CY = (float(v) for v in root['grid_center'])
with open(os.path.join(HERE, 'ships', f'{SLUG}.json'), encoding='utf-8') as f:
    CFG = json.load(f)
PROF = CFG['hull_profile']
EXP = float(PROF.get('exponent', 3.0))
MARGIN = float(PROF.get('margin', 1.0))
STEP = float(PROF.get('step', 1.5))
ROOM_CLEAR = 2.6           # headroom above a floor the hull must clear
SEGS = 28                  # vertices per cross-section ring
M = materials()


def BY(y_grid):            # grid y -> Blender Y
    return CY - y_grid


def BX(x_grid):
    return x_grid - CX


# ---------------------------------------------------------------- remove the old hull
removed = 0
for ob in list(scn.objects):
    if ob.get('janus_type') in ('hull', 'engine', 'engine_glow') or (is_preview(ob) and ob.parent and ob.parent.get('janus_type') in ('hull', 'engine')):
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if isinstance(me, bpy.types.Mesh) and me.users == 0:
            bpy.data.meshes.remove(me)
        removed += 1

# ---------------------------------------------------------------- deck floor cross-sections
# Each floor mesh's world-space edges; slicing them at a Blender Y gives the x extent there.
import fnmatch
IGNORE = PROF.get('ignore_rooms', [])   # e.g. corridors that lead out into nacelles
floors = []   # (z_top, [(a, b) edge endpoints as Vector])
for ob in scn.objects:
    if ob.type != 'MESH' or ob.get('janus_type') not in ('room', 'corridor'):
        continue
    if any(fnmatch.fnmatch(str(ob.get('room_id', '')), pat) for pat in IGNORE):
        continue
    mw = ob.matrix_world
    vs = [mw @ v.co for v in ob.data.vertices]
    z = max(v.z for v in vs)
    floors.append((z, [(vs[e.vertices[0]], vs[e.vertices[1]]) for e in ob.data.edges]))


def slice_at(Y):
    """(x_min, x_max, z_min, z_max) of all floors crossing Blender Y, or None."""
    xs, zs = [], []
    for z, edges in floors:
        hit = False
        for a, b in edges:
            if (a.y - Y) * (b.y - Y) <= 0 and abs(a.y - b.y) > 1e-9:
                t = (Y - a.y) / (b.y - a.y)
                xs.append(a.x + (b.x - a.x) * t); hit = True
            elif abs(a.y - Y) < 1e-9 and abs(b.y - Y) < 1e-9:
                xs += [a.x, b.x]; hit = True
        if hit:
            zs.append(z)
    if not xs:
        return None
    return min(xs), max(xs), min(zs), max(zs)


# ---------------------------------------------------------------- stations
st = sorted(PROF['stations'], key=lambda s: s[0])


def prof_at(y):
    if y <= st[0][0]:
        return st[0][1], st[0][2]
    for (y0, b0, t0), (y1, b1, t1) in zip(st, st[1:]):
        if y0 <= y <= y1:
            k = (y - y0) / (y1 - y0) if y1 > y0 else 0
            return b0 + (b1 - b0) * k, t0 + (t1 - t0) * k
    return st[-1][1], st[-1][2]


ys = []
y = st[0][0]
while y < st[-1][0]:
    ys.append(y); y += STEP
ys.append(st[-1][0])

rows = []   # [y_grid, xc, half_w, z_bot, z_top]
for y in ys:
    zb, zt = prof_at(y)
    s = None
    for dy in (-STEP / 2, 0, STEP / 2):   # widest floor within this station's span
        s2 = slice_at(BY(y + dy))
        if s2:
            s = s2 if not s else (min(s[0], s2[0]), max(s[1], s2[1]), min(s[2], s2[2]), max(s[3], s2[3]))
    if s:
        x0, x1, f0, f1 = s
        rows.append([y, (x0 + x1) / 2, (x1 - x0) / 2, min(zb, f0 - MARGIN), max(zt, f1 + ROOM_CLEAR), True])
    else:
        rows.append([y, None, None, zb, zt, False])

# stations with no floors (bow tip, stern engines): carry centre/width from the nearest floored
# station and taper the width by how much the profile height shrinks there
floored = [r for r in rows if r[5]]
for r in rows:
    if r[5]:
        continue
    near = min(floored, key=lambda f: abs(f[0] - r[0]))
    h_near = near[4] - near[3]; h = r[4] - r[3]
    r[1] = near[1]; r[2] = max(1.0, near[2] * min(1.0, h / max(h_near, 1e-6)))


# A superellipse is narrower near its top/bottom than at mid-height, so the half width needed
# to contain a floor at height z is larger than the floor's own half width. Grow a/b until the
# floor corners at both the lowest and highest floor z are inside.
def contains(a, b, zc, dx, dz):
    return (abs(dx) / a) ** EXP + (abs(dz) / b) ** EXP <= 1.0


for r in rows:
    y, xc, hw, zb, zt, has = r
    a, b, zc = hw + MARGIN, (zt - zb) / 2, (zt + zb) / 2
    if has:
        s = slice_at(BY(y))
        lows = [s[2], s[3] + ROOM_CLEAR - 0.6] if s else []
        for _ in range(60):
            if all(contains(a, b, zc, hw + MARGIN * 0.5, z - zc) for z in lows):
                break
            a *= 1.04
    r[2] = a; r.append(b); r.append(zc)

# Smooth the envelope without ever cutting into a floor: widen each value to the max over a
# window (plateaus instead of spikes), then relax with neighbour averaging clamped from below
# by what the floors require. Width (2), half height (6) and centre height (7) all get it.
WINDOW = max(1, int(round(PROF.get('smooth_window', 6.0) / STEP)))


def relax(i, passes=40):
    req = [r[i] for r in rows]
    env = [max(req[max(0, k - WINDOW):k + WINDOW + 1]) for k in range(len(req))]
    vals = env[:]
    for _ in range(passes):
        nxt = vals[:]
        for k in range(1, len(vals) - 1):
            nxt[k] = max(req[k], env[k] * 0.97, (vals[k - 1] + 2 * vals[k] + vals[k + 1]) / 4)
        vals = nxt
    for r, v in zip(rows, vals):
        r[i] = v


# smooth bottom and top separately (as half height + centre they would fight each other)
for r in rows:
    r.append(r[7] - r[6]); r.append(r[7] + r[6])        # 8: z_bot, 9: z_top of the section
for r in rows:
    r[8] = -r[8]                                          # relax() only ever raises values
relax(2); relax(8); relax(9)
for r in rows:
    zb, zt = -r[8], r[9]
    r[6], r[7] = (zt - zb) / 2, (zt + zb) / 2
    del r[8:]

# ---------------------------------------------------------------- hull mesh
def section(xc, a, b, zc, Y):
    pts = []
    for i in range(SEGS):
        t = 2 * math.pi * i / SEGS
        c, s = math.cos(t), math.sin(t)
        x = a * math.copysign(abs(c) ** (2 / EXP), c)
        z = b * math.copysign(abs(s) ** (2 / EXP), s)
        pts.append(Vector((xc + x, Y, zc + z)))
    return pts


bm = bmesh.new()
rings = []
for y, xc, a, zb, zt, has, b, zc in rows:
    rings.append([bm.verts.new(p) for p in section(xc, a, b, zc, BY(y))])
for r0, r1 in zip(rings, rings[1:]):
    for i in range(SEGS):
        j = (i + 1) % SEGS
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
for ring in (rings[0], rings[-1]):
    bm.faces.new(ring)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('Hull'); bm.to_mesh(me); bm.free()
me.materials.append(M['hull'])
for p in me.polygons:
    p.use_smooth = True
hull_col = next((c for c in root.users_collection), scn.collection)
hull = bpy.data.objects.new('Hull', me); hull_col.objects.link(hull)
hull.parent = root
hull['janus_type'] = 'hull'
hull['edge_style'] = 'none'     # smooth loft: crease outlines would only leave fragments

# ---------------------------------------------------------------- nacelles
made = []
for n in CFG.get('nacelles', []):
    y0, y1, r = n['y0'], n['y1'], n['r']
    L = abs(y1 - y0)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=14, radius=1.0)
    # stretch a sphere into a capsule-ish pod: rounded ends, long straight body
    for v in bm.verts:
        v.co.x *= r; v.co.z *= r
        v.co.y = math.copysign(min(abs(v.co.y) * r, r) + max(0.0, L / 2 - r), v.co.y)
    me = bpy.data.meshes.new(f"Engine_{n['name']}"); bm.to_mesh(me); bm.free()
    me.materials.append(M['hull'])
    ob = bpy.data.objects.new(f"Engine_{n['name']}", me); hull_col.objects.link(ob)
    ob.parent = root
    ob.location = (BX(n['x']), BY((y0 + y1) / 2), n['z'])
    ob['janus_type'] = 'engine'
    ob['edge_style'] = 'none'
    made.append(ob.name)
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
                a, b2 = verts[i], verts[(i + 1) % segs]
                bm.faces.new((a[k], a[(k + 1) % tsegs], b2[(k + 1) % tsegs], b2[k]))
        me = bpy.data.meshes.new(f"Engine_{n['name']}_Ring"); bm.to_mesh(me); bm.free()
        me.materials.append(M['hull'])
        ob = bpy.data.objects.new(f"Engine_{n['name']}_Ring", me); hull_col.objects.link(ob)
        ob.parent = root
        ob.location = (BX(n['x']), BY(rg['y']), n['z'])
        ob['janus_type'] = 'engine'
        made.append(ob.name)

bpy.ops.wm.save_mainfile()
report = {'slug': SLUG, 'removed': removed, 'stations': len(rows),
          'floored_stations': sum(1 for r in rows if r[5]), 'engines': made}
print('SHIP_RESULT ' + json.dumps(report))
