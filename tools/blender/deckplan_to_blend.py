"""deckplan_to_blend.py <ship-slug> - one-time conversion of a legacy deckplan.yaml into a ship .blend.

The .blend becomes the master copy of the ship's geometry (see holo_lib.py for the
conventions); deckplan.yaml keeps only names, descriptions, POIs and other metadata.
Re-running overwrites data/ships/<slug>/ship.blend, so only do it before anyone has
edited the .blend by hand.

Input is tools/blender/out/<slug>.json, written on the WSL side by deckplan_to_json.mjs
(Blender's Python has no PyYAML). Builds scene `Ship_<slug>`: lofted ghost hull, one floor
plate per deck, a flat floor slab per room (rects with chamfer, circle, polygon with
holes), door markers and optional engines from tools/blender/ships/<slug>.json.

  headless:     blender --background --factory-startup --python deckplan_to_blend.py -- <slug>
  interactive:  exec(open(r"<repo>\\tools\\blender\\deckplan_to_blend.py").read(),
                     {"SLUG": "<slug>", "REPO": r"<repo>"})

`tools/blender/ship.sh convert <slug>` does the JSON step and the headless run in one go.
Writes only the ship scene (and what it uses) to the .blend, so an interactive session's
other scenes are neither saved into it nor touched.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector, geometry

# ---------------------------------------------------------------- arguments
_g = globals()
if 'SLUG' in _g:
    SLUG = _g['SLUG']
    REPO = _g['REPO']
else:
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not argv:
        raise SystemExit('usage: blender --background --python deckplan_to_blend.py -- <slug>')
    SLUG = argv[0]
    REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

TOOLS = os.path.join(REPO, 'tools', 'blender')
sys.path.insert(0, TOOLS)
import importlib, holo_lib  # noqa: E402
importlib.reload(holo_lib)
from holo_lib import MASTER_FORMAT, CIRCLE_SEGS, materials  # noqa: E402

with open(os.path.join(TOOLS, 'out', f'{SLUG}.json'), encoding='utf-8') as f:
    SHIP = json.load(f)
OVR = SHIP.get('overrides') or {}

# ---------------------------------------------------------------- constants
DECK_SPACING = OVR.get('deck_spacing', 3.2)   # floor-to-floor (1 grid unit = 1 m)
SHELL_H = OVR.get('room_height', 2.4)         # interior height the hull shell wraps
FLOOR_T = 0.08                                # deck plate thickness (below the deck's Z)
ROOM_T = 0.12                                 # room floor slab thickness (above the deck's Z)
DOOR_H, DOOR_T = 0.3, 0.35                    # low door marker across the doorway

B = SHIP['bounds']
CX, CY = (B['minX'] + B['maxX']) / 2, (B['minY'] + B['maxY']) / 2
LEVEL0 = min(d['level'] for d in SHIP['decks'])


def P(x, y, z=0.0):
    """deckplan grid (x right, y down) -> Blender (X right, Y up), centred on the bounds."""
    return Vector((x - CX, -(y - CY), z))


def deck_z(deck):
    return (deck['level'] - LEVEL0) * DECK_SPACING


TOP_Z = max(deck_z(d) for d in SHIP['decks']) + SHELL_H

# ---------------------------------------------------------------- scene
SCENE_NAME = f'Ship_{SLUG}'
scn = bpy.data.scenes.get(SCENE_NAME)
if scn:
    for ob in list(scn.objects):
        data = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if isinstance(data, bpy.types.Mesh) and data.users == 0:
            bpy.data.meshes.remove(data)
    for c in list(scn.collection.children):
        scn.collection.children.unlink(c)
else:
    scn = bpy.data.scenes.new(SCENE_NAME)
if bpy.context.window:
    bpy.context.window.scene = scn


def coll(name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    p = parent or scn.collection
    if c.name not in p.children:
        p.children.link(c)
    return c


C_SHIP = coll(f'SHIP_{SLUG}')
C_HULL = coll(f'SHIP_{SLUG}_Hull', C_SHIP)
M = materials()

# Preview accent guess from room id/name; the app colours from its own palette.
ACCENT_WORDS = {
    'amber': ('bridge', 'cockpit', 'command', 'computer', 'airlock'),
    'hazard': ('cryo', 'cyropod', 'reactor', 'brig', 'hazard'),
}


def accent_for(room):
    if room['id'] in OVR.get('accents', {}):
        return OVR['accents'][room['id']]
    if room['type'] == 'corridor':
        return 'corridor'
    key = f"{room['id']} {room['name']}".lower()
    for acc, words in ACCENT_WORDS.items():
        if any(w in key for w in words):
            return acc
    return 'room'

# ---------------------------------------------------------------- geometry helpers
def new_obj(name, data, col, parent=None):
    ob = bpy.data.objects.new(name, data); col.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def clean_loop(pts):
    """Drop a repeated closing vertex and consecutive duplicates."""
    out = []
    for p in pts:
        p = (float(p[0]), float(p[1]))
        if not out or (abs(out[-1][0] - p[0]) > 1e-9 or abs(out[-1][1] - p[1]) > 1e-9):
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-9 and abs(out[0][1] - out[-1][1]) < 1e-9:
        out.pop()
    return out


def point_in_poly(pt, poly):
    x, y = pt; inside = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[i - 1]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            inside = not inside
    return inside


def slab_bm(bm, outer, holes, z0, z1):
    """Add a closed prism (outer loop minus holes) between z0 and z1 to bm."""
    loops = [clean_loop(outer)] + [clean_loop(h) for h in holes]
    loops = [l for l in loops if len(l) >= 3]
    if not loops:
        return
    bot, top = [], []
    for loop in loops:
        bot.append([bm.verts.new(P(x, y, z0)) for x, y in loop])
        top.append([bm.verts.new(P(x, y, z1)) for x, y in loop])
    flat_b = [v for l in bot for v in l]; flat_t = [v for l in top for v in l]
    tris = geometry.tessellate_polygon([[P(x, y) for x, y in l] for l in loops])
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
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    return me


def rect_loop(r):
    x, y, w, h, c = r['x'], r['y'], r['w'], r['h'], min(r.get('chamfer', 0) or 0, r['w'] / 2, r['h'] / 2)
    if c <= 0:
        return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    return [(x + c, y), (x + w - c, y), (x + w, y + c), (x + w, y + h - c),
            (x + w - c, y + h), (x + c, y + h), (x, y + h - c), (x, y + c)]


def circle_loop(c):
    return [(c['cx'] + c['r'] * math.cos(2 * math.pi * i / CIRCLE_SEGS),
             c['cy'] + c['r'] * math.sin(2 * math.pi * i / CIRCLE_SEGS)) for i in range(CIRCLE_SEGS)]


def room_mesh(room, z0, z1, mat):
    name = f"Room_{room['id']}"
    if room['shape'] == 'polygon':
        return mesh_from(name, lambda bm: slab_bm(bm, room['polygon'], room['holes'], z0, z1), mat)
    if room['shape'] == 'circle':
        return mesh_from(name, lambda bm: slab_bm(bm, circle_loop(room['circle']), [], z0, z1), mat)
    # rects: one prism per rect, then boolean-union so the seams between them disappear
    rects = room['rects']
    me = mesh_from(name, lambda bm: slab_bm(bm, rect_loop(rects[0]), [], z0, z1), mat)
    if len(rects) > 1:
        tmp = bpy.data.objects.new('_union_tmp', me); scn.collection.objects.link(tmp)
        others = []
        for i, r in enumerate(rects[1:]):
            o = bpy.data.objects.new(f'_union_{i}', mesh_from('_u', lambda bm, r=r: slab_bm(bm, rect_loop(r), [], z0, z1), mat))
            scn.collection.objects.link(o); others.append(o)
            mod = tmp.modifiers.new(f'U{i}', 'BOOLEAN'); mod.operation = 'UNION'; mod.solver = 'EXACT'; mod.object = o
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
        me.name = name
        old = tmp.data
        bpy.data.objects.remove(tmp)
        bpy.data.meshes.remove(old)
        for o in others:
            d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
        bm.to_mesh(me); bm.free()
    return me


def lofted(name, pts, rings, mat):
    """Stack scaled copies of an outline about its centroid: rings = [(z, sx, sy)]."""
    pts = clean_loop(pts)
    mx = sum(p[0] for p in pts) / len(pts); my = sum(p[1] for p in pts) / len(pts)

    def build(bm):
        layers = [[bm.verts.new(P(mx + (x - mx) * sx, my + (y - my) * sy, z)) for x, y in pts] for z, sx, sy in rings]
        tris = geometry.tessellate_polygon([[P(x, y) for x, y in pts]])
        for layer in (layers[0], layers[-1]):
            for a, b, c in tris:
                bm.faces.new((layer[a], layer[b], layer[c]))
        for a, b in zip(layers, layers[1:]):
            for i in range(len(pts)):
                j = (i + 1) % len(pts)
                bm.faces.new((a[i], a[j], b[j], b[i]))
    return mesh_from(name, build, mat)

# ---------------------------------------------------------------- root
root = new_obj(f'Ship_{SLUG}', None, C_SHIP)
root.empty_display_type = 'PLAIN_AXES'
root['janus_type'] = 'ship'
root['janus_format'] = MASTER_FORMAT
root['slug'] = SLUG
root['grid_center'] = [CX, CY]          # grid (x, y) -> Blender (x - cx, cy - y)

# ---------------------------------------------------------------- hull shell
default_rings = [(-1.6, 0.55, 0.92), (-0.6, 0.92, 0.98), (0.0, 1.0, 1.0),
                 (TOP_Z + 0.3, 1.0, 1.0), (TOP_Z + 1.3, 0.62, 0.95)]
rings = [tuple(r) for r in OVR['hull_rings']] if 'hull_rings' in OVR else default_rings
shared = SHIP.get('hull') or {'polygons': [], 'holes': []}
for i, poly in enumerate(shared['polygons']):
    name = 'Hull' if i == 0 else f'Hull_{i}'
    ob = new_obj(name, lofted(name, poly, rings, M['hull']), C_HULL, root)
    ob['janus_type'] = 'hull'

# ---------------------------------------------------------------- engines (optional, per-ship overrides)
for eng in OVR.get('engines', []):
    side = eng['name']
    z = eng.get('z', 0.9)
    me = bpy.data.meshes.new(f'Engine_{side}')
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=eng['radius'], radius2=eng['radius'], depth=eng['length'])
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bm.to_mesh(me); bm.free(); me.materials.append(M['hull'])
    ob = new_obj(f'Engine_{side}', me, C_HULL, root); ob.location = P(eng['x'], eng['y'], z)
    ob['janus_type'] = 'engine'
    if 'nozzle_y' in eng:
        me = bpy.data.meshes.new(f'Engine_{side}_Glow'); bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=eng['radius'] * 0.85)
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
        bm.to_mesh(me); bm.free(); me.materials.append(M['wire_amber'])
        g = new_obj(f'Engine_{side}_Glow', me, C_HULL, root); g.location = P(eng['x'], eng['nozzle_y'], z)
        g['janus_type'] = 'engine_glow'

# ---------------------------------------------------------------- decks
# Deck empties sit at the deck's floor height; everything on the deck is built in
# world space and parented without offset, so moving the empty moves the deck.
report = {'decks': [], 'warnings': list(SHIP.get('warnings', []))}
for deck in SHIP['decks']:
    did, z = deck['id'], deck_z(deck)
    C_DECK = coll(f"SHIP_{SLUG}_Deck_{did}", C_SHIP)
    grp = new_obj(f'Deck_{did}', None, C_DECK, root)
    grp.empty_display_type = 'PLAIN_AXES'; grp.empty_display_size = 0.5
    grp.location.z = z
    grp['janus_type'] = 'deck'; grp['deck_id'] = did

    def child(ob):
        ob.parent = grp
        ob.matrix_parent_inverse = Matrix.Translation((0, 0, -z))
        return ob

    # floor plate: shared hull + this deck's hull, holes from both
    outers = list(shared['polygons']) + list((deck.get('hull') or {}).get('polygons', []))
    holes = list(shared['holes']) + list((deck.get('hull') or {}).get('holes', []))

    def build_floor(bm):
        for o in outers:
            oc = clean_loop(o)
            slab_bm(bm, o, [h for h in holes if point_in_poly(clean_loop(h)[0], oc)], z - FLOOR_T, z)
    if outers:
        fl = child(new_obj(f'DeckFloor_{did}', mesh_from(f'DeckFloor_{did}', build_floor, M['deck']), C_DECK))
        fl['janus_type'] = 'deck_floor'; fl['deck_id'] = did

    # deck-only hull modules (pods, superstructure) span just this deck
    for i, poly in enumerate((deck.get('hull') or {}).get('polygons', [])):
        name = f'Hull_{did}_{i}'
        dh = (deck.get('hull') or {}).get('holes', [])
        pc = clean_loop(poly)
        me = mesh_from(name, lambda bm, poly=poly, pc=pc: slab_bm(
            bm, poly, [h for h in dh if point_in_poly(clean_loop(h)[0], pc)], z - 0.3, z + SHELL_H + 0.5), M['hull'])
        ob = child(new_obj(name, me, C_DECK))
        ob['janus_type'] = 'hull'; ob['deck_id'] = did

    for room in deck['rooms']:
        acc = accent_for(room)
        ob = child(new_obj(f"Room_{room['id']}", room_mesh(room, z, z + ROOM_T, M[acc]), C_DECK))
        ob['janus_type'] = room['type']; ob['room_id'] = room['id']; ob['deck_id'] = did
        ob['accent'] = acc

    for d in deck['doors']:
        me = bpy.data.meshes.new(f"Door_{d['id']}")
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(d['width'], DOOR_T, DOOR_H), verts=bm.verts)
        bm.to_mesh(me); bm.free()
        airlockish = d['type'] in ('airlock', 'blast_door') or any('airlock' in r for r in d['rooms'])
        me.materials.append(M['amber'] if airlockish else M['room'])
        ob = child(new_obj(f"Door_{d['id']}", me, C_DECK))
        ob.location = P(d['x'], d['y'], z + DOOR_H / 2)
        ob.rotation_euler.z = -math.radians(d['angle'])      # grid y is flipped
        ob['janus_type'] = 'door'; ob['door_id'] = d['id']; ob['deck_id'] = did
        ob['rooms'] = ','.join(d['rooms']); ob['door_type'] = d['type']; ob['door_status'] = d['status']

    report['decks'].append({'id': did, 'level': deck['level'], 'z': z,
                            'rooms': len(deck['rooms']), 'doors': len(deck['doors'])})

# ---------------------------------------------------------------- save the master
out_path = os.path.join(REPO, 'data', 'ships', SLUG, 'ship.blend')
bpy.data.libraries.write(out_path, {scn}, path_remap='NONE', fake_user=True, compress=True)
report['blend'] = out_path
report['objects'] = len(scn.objects)
result = report
if bpy.app.background:
    print('SHIP_RESULT ' + json.dumps(report))
