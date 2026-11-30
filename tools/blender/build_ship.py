"""build_ship.py <ship-slug> - build a hologram ship scene in Blender from deckplan JSON.

Input is tools/blender/out/<slug>.json, written on the WSL side by
deckplan_to_json.mjs (Blender's Python has no PyYAML). Builds scene
`Ship_<slug>`: lofted hull, one floor plate per deck, extruded rooms (rects with
chamfer, circle, polygon with holes), doors, optional engines, preview-only
edge wireframes, grid, camera and bloom. Decks stack by `level`.

Run it either way:

  headless:     blender --background --python build_ship.py -- <slug> [--export] [--render]
  interactive:  exec(open(r"<repo>\\tools\\blender\\build_ship.py").read(),
                     {"SLUG": "<slug>", "REPO": r"<repo>", "EXPORT": True, "RENDER": True})

`tools/blender/build_ship.sh <slug>` does the JSON step and the headless run in one go.
Exports to data/ships/<slug>/model.glb, renders to tools/blender/renders/<slug>.png.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector, geometry

# ---------------------------------------------------------------- arguments
_g = globals()
if 'SLUG' in _g:
    SLUG = _g['SLUG']
    REPO = _g['REPO']
    DO_EXPORT = bool(_g.get('EXPORT', False))
    DO_RENDER = bool(_g.get('RENDER', False))
else:
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not argv:
        raise SystemExit('usage: blender --background --python build_ship.py -- <slug> [--export] [--render]')
    SLUG = argv[0]
    REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    DO_EXPORT = '--export' in argv
    DO_RENDER = '--render' in argv

TOOLS = os.path.join(REPO, 'tools', 'blender')
with open(os.path.join(TOOLS, 'out', f'{SLUG}.json'), encoding='utf-8') as f:
    SHIP = json.load(f)
OVR = SHIP.get('overrides') or {}

# ---------------------------------------------------------------- constants
DECK_SPACING = OVR.get('deck_spacing', 3.2)   # floor-to-floor (1 grid unit = 1 m)
ROOM_H = OVR.get('room_height', 2.4)
CORRIDOR_H = OVR.get('corridor_height', 2.0)
FLOOR_T = 0.08
DOOR_H, DOOR_T = 2.0, 0.25
CIRCLE_SEGS = 48

B = SHIP['bounds']
CX, CY = (B['minX'] + B['maxX']) / 2, (B['minY'] + B['maxY']) / 2
EXTENT = max(B['maxX'] - B['minX'], B['maxY'] - B['minY'])
LEVEL0 = min(d['level'] for d in SHIP['decks'])


def P(x, y, z=0.0):
    """deckplan grid (x right, y down) -> Blender (X right, Y up), centred on the bounds."""
    return Vector((x - CX, -(y - CY), z))


def deck_z(deck):
    return (deck['level'] - LEVEL0) * DECK_SPACING


TOP_Z = max(deck_z(d) for d in SHIP['decks']) + ROOM_H


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


PAL = {
    'teal': srgb('#4a6b6b'), 'tealBright': srgb('#7aa5a5'), 'amber': srgb('#c49a63'),
    'hazard': srgb('#b56a6a'), 'hull': srgb('#142020'),
}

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
C_ENV = coll(f'SHIP_{SLUG}_Preview_Env')   # grid/camera - never exported

# ---------------------------------------------------------------- materials (preview only)
def holo(name, color, glow, edge, alpha):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.6
    nt.links.new(lw.outputs['Facing'], pw.inputs[0])
    st = nt.nodes.new('ShaderNodeMapRange')
    st.inputs['To Min'].default_value = glow; st.inputs['To Max'].default_value = edge
    nt.links.new(pw.outputs[0], st.inputs['Value'])
    al = nt.nodes.new('ShaderNodeMapRange')
    al.inputs['To Min'].default_value = alpha; al.inputs['To Max'].default_value = min(1.0, alpha * 4)
    nt.links.new(pw.outputs[0], al.inputs['Value'])
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*color, 1)
    nt.links.new(st.outputs['Result'], em.inputs['Strength'])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(al.outputs['Result'], mx.inputs['Fac'])
    nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])
    m.surface_render_method = 'BLENDED'
    m.use_backface_culling = False
    m.diffuse_color = (*color, alpha)
    return m


def wire_mat(name, color, strength):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1); em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    m.diffuse_color = (*color, 1)
    return m


M = {
    'hull': holo('JANUS_Holo_Hull', PAL['teal'], 0.05, 1.6, 0.025),
    'deck': holo('JANUS_Holo_Deck', PAL['hull'], 0.3, 0.6, 0.35),
    'room': holo('JANUS_Holo_Room', PAL['tealBright'], 0.15, 1.6, 0.04),
    'corridor': holo('JANUS_Holo_Corridor', PAL['teal'], 0.1, 0.8, 0.03),
    'amber': holo('JANUS_Holo_Amber', PAL['amber'], 0.5, 3.0, 0.07),
    'hazard': holo('JANUS_Holo_Hazard', PAL['hazard'], 0.5, 3.0, 0.07),
    'wire': wire_mat('JANUS_Wire_Teal', PAL['tealBright'], 1.4),
    'wire_amber': wire_mat('JANUS_Wire_Amber', PAL['amber'], 3.5),
    'grid': wire_mat('JANUS_Wire_Grid', PAL['teal'], 0.12),
}

# Preview accent guess from room id/name; the app colours from extras itself.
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
    # rects: one prism per rect, then boolean-union so shared walls disappear
    rects = room['rects']
    me = mesh_from(name, lambda bm: slab_bm(bm, rect_loop(rects[0]), [], z0, z1), mat)
    if len(rects) > 1:
        tmp = bpy.data.objects.new('_union_tmp', me); scn.collection.objects.link(tmp)
        others = []
        for i, r in enumerate(rects[1:]):
            # pad the extra rects slightly in z so coplanar caps fuse cleanly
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


def add_wire(src, mat, thick):
    """Preview-only glowing edges (skipped on export)."""
    w = new_obj(src.name + '_Edges', src.data.copy(), src.users_collection[0], parent=src)
    w.data.materials.clear(); w.data.materials.append(mat)
    mod = w.modifiers.new('Wire', 'WIREFRAME'); mod.thickness = thick; mod.use_replace = True
    w['janus_layer'] = 'edges'; w['janus_ref'] = src.name
    return w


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
root['slug'] = SLUG
root['ship_name'] = SHIP['name']
root['grid_center'] = [CX, CY]          # grid (x, y) maps to model (x - cx, z = y - cy) after glTF Y-up
root['deck_spacing'] = DECK_SPACING
root['decks'] = ','.join(d['id'] for d in SHIP['decks'])
if SHIP.get('default_view'):
    root['default_view'] = json.dumps(SHIP['default_view'])

# ---------------------------------------------------------------- hull shell
default_rings = [(-1.6, 0.55, 0.92), (-0.6, 0.92, 0.98), (0.0, 1.0, 1.0),
                 (TOP_Z + 0.3, 1.0, 1.0), (TOP_Z + 1.3, 0.62, 0.95)]
rings = [tuple(r) for r in OVR['hull_rings']] if 'hull_rings' in OVR else default_rings
shared = SHIP.get('hull') or {'polygons': [], 'holes': []}
for i, poly in enumerate(shared['polygons']):
    name = 'Hull' if i == 0 else f'Hull_{i}'
    ob = new_obj(name, lofted(name, poly, rings, M['hull']), C_HULL, root)
    ob['janus_type'] = 'hull'
    add_wire(ob, M['wire'], 0.04)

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
    add_wire(ob, M['wire'], 0.03)
    if 'nozzle_y' in eng:
        me = bpy.data.meshes.new(f'Engine_{side}_Glow'); bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=eng['radius'] * 0.85)
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
        bm.to_mesh(me); bm.free(); me.materials.append(M['wire_amber'])
        g = new_obj(f'Engine_{side}_Glow', me, C_HULL, root); g.location = P(eng['x'], eng['nozzle_y'], z)
        g['janus_type'] = 'engine_glow'
        add_wire(g, M['wire_amber'], 0.12)

# ---------------------------------------------------------------- decks
report = {'decks': [], 'warnings': list(SHIP.get('warnings', []))}
for deck in SHIP['decks']:
    did, z = deck['id'], deck_z(deck)
    C_DECK = coll(f"SHIP_{SLUG}_Deck_{did}", C_SHIP)
    grp = new_obj(f'Deck_{did}', None, C_DECK, root)
    grp.empty_display_type = 'PLAIN_AXES'; grp.empty_display_size = 0.5
    grp['janus_type'] = 'deck'; grp['deck_id'] = did; grp['deck_name'] = deck['name']
    grp['level'] = deck['level']; grp['rotation'] = deck['rotation']; grp['default'] = deck['default']
    grp['floor_z'] = z

    # floor plate: shared hull + this deck's hull, holes from both
    outers = list(shared['polygons']) + list((deck.get('hull') or {}).get('polygons', []))
    holes = list(shared['holes']) + list((deck.get('hull') or {}).get('holes', []))

    def build_floor(bm):
        for o in outers:
            oc = clean_loop(o)
            slab_bm(bm, o, [h for h in holes if point_in_poly(clean_loop(h)[0], oc)], z - FLOOR_T, z)
    if outers:
        fl = new_obj(f'DeckFloor_{did}', mesh_from(f'DeckFloor_{did}', build_floor, M['deck']), C_DECK, grp)
        fl['janus_type'] = 'deck_floor'; fl['deck_id'] = did

    # deck-only hull modules (pods, superstructure) span just this deck
    for i, poly in enumerate((deck.get('hull') or {}).get('polygons', [])):
        name = f'Hull_{did}_{i}'
        dh = (deck.get('hull') or {}).get('holes', [])
        pc = clean_loop(poly)
        me = mesh_from(name, lambda bm, poly=poly, pc=pc: slab_bm(
            bm, poly, [h for h in dh if point_in_poly(clean_loop(h)[0], pc)], z - 0.3, z + ROOM_H + 0.5), M['hull'])
        ob = new_obj(name, me, C_DECK, grp)
        ob['janus_type'] = 'hull'; ob['deck_id'] = did
        add_wire(ob, M['wire'], 0.04)

    for room in deck['rooms']:
        acc = accent_for(room)
        h = CORRIDOR_H if room['type'] == 'corridor' else ROOM_H
        ob = new_obj(f"Room_{room['id']}", room_mesh(room, z, z + h, M[acc]), C_DECK, grp)
        ob['janus_type'] = room['type']; ob['room_id'] = room['id']; ob['room_name'] = room['name']
        ob['deck_id'] = did; ob['accent'] = acc
        if room['type'] != 'corridor':
            add_wire(ob, M['wire_amber'] if acc in ('amber', 'hazard') else M['wire'], 0.025)

    for d in deck['doors']:
        me = bpy.data.meshes.new(f"Door_{d['id']}")
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()
        airlockish = d['type'] in ('airlock', 'blast_door') or any('airlock' in r for r in d['rooms'])
        me.materials.append(M['amber'] if airlockish else M['room'])
        ob = new_obj(f"Door_{d['id']}", me, C_DECK, grp)
        ob.location = P(d['x'], d['y'], z + DOOR_H / 2)
        ob.scale = (d['width'] * 0.9, DOOR_T, DOOR_H)
        ob.rotation_euler.z = -math.radians(d['angle'])      # grid y is flipped
        ob['janus_type'] = 'door'; ob['door_id'] = d['id']; ob['door_type'] = d['type']
        ob['door_status'] = d['status']; ob['rooms'] = ','.join(d['rooms']); ob['deck_id'] = did

    report['decks'].append({'id': did, 'level': deck['level'], 'z': z,
                            'rooms': len(deck['rooms']), 'doors': len(deck['doors'])})

# ---------------------------------------------------------------- preview environment
w = bpy.data.worlds.get('JANUS_Holo_World') or bpy.data.worlds.new('JANUS_Holo_World')
w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.002, 0.003, 0.003, 1)
scn.world = w

gsize = math.ceil(EXTENT * 1.8 / 2) * 2
gm = bpy.data.meshes.new(f'{SLUG}_Preview_Grid'); bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=gsize // 2, y_segments=gsize // 2, size=gsize / 2)
bm.to_mesh(gm); bm.free(); gm.materials.append(M['grid'])
g = new_obj(f'{SLUG}_Preview_Grid', gm, C_ENV); g.location = (0, 0, -2.2)
g.modifiers.new('Wire', 'WIREFRAME').thickness = 0.03 * max(1, EXTENT / 80)

cam_d = bpy.data.cameras.get(f'{SLUG}_Cam') or bpy.data.cameras.new(f'{SLUG}_Cam')
cam_d.lens = 30; cam_d.clip_end = EXTENT * 10
cam = new_obj(f'{SLUG}_Cam', cam_d, C_ENV)
dist = EXTENT * 1.15 + TOP_Z * 3
target = Vector((0, EXTENT * 0.025, TOP_Z * 0.3))
cam.location = target + Vector((-0.66, -0.55, 0.53)).normalized() * dist
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
scn.camera = cam

scn.render.engine = 'BLENDER_EEVEE'
scn.render.resolution_x, scn.render.resolution_y, scn.render.resolution_percentage = 1920, 1080, 60
scn.view_settings.view_transform = 'Standard'
scn.render.film_transparent = False
try:
    ng = bpy.data.node_groups.get(f'{SLUG}_Bloom') or bpy.data.node_groups.new(f'{SLUG}_Bloom', 'CompositorNodeTree')
    ng.nodes.clear()
    if not ng.interface.items_tree:
        ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = ng.nodes.new('CompositorNodeRLayers'); rl.scene = scn
    gl = ng.nodes.new('CompositorNodeGlare')
    try:
        gl.inputs['Type'].default_value = 'Bloom'
    except Exception:
        gl.glare_type = 'BLOOM'
    for k, v in (('Threshold', 0.6), ('Strength', 0.9), ('Size', 0.6)):
        if k in gl.inputs:
            gl.inputs[k].default_value = v
    out = ng.nodes.new('NodeGroupOutput')
    ng.links.new(rl.outputs['Image'], gl.inputs['Image'])
    ng.links.new(gl.outputs['Image'], out.inputs[0])
    scn.compositing_node_group = ng
    report['bloom'] = 'ok'
except Exception as e:
    report['bloom'] = repr(e)

# ---------------------------------------------------------------- export / render
def exportable(ob):
    return (ob.name.endswith('_Edges') is False and ob.get('janus_layer') != 'edges'
            and C_ENV not in ob.users_collection and ob.type in ('MESH', 'EMPTY'))


def use_scene():
    """Make scn the window's scene. The glTF exporter and render.render both act on the
    window scene; overriding view_layer for a different scene crashes the exporter
    (null Base in BKE_base_eval_flags, Blender 5.3)."""
    win = bpy.context.window or (bpy.context.window_manager.windows[0] if bpy.context.window_manager.windows else None)
    prev = win.scene if win else None
    if win:
        win.scene = scn
    return win, prev


def export_glb(path):
    win, prev = use_scene()
    vl = bpy.context.view_layer
    try:
        for ob in scn.objects:
            ob.select_set(exportable(ob), view_layer=vl)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_extras=True,
            export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
            export_materials='EXPORT')
        for ob in scn.objects:
            ob.select_set(False, view_layer=vl)
    finally:
        if win and prev:
            win.scene = prev
    return path


if DO_EXPORT:
    report['glb'] = export_glb(os.path.join(REPO, 'data', 'ships', SLUG, 'model.glb'))
    report['exported_objects'] = sum(1 for ob in scn.objects if exportable(ob))
if DO_RENDER:
    os.makedirs(os.path.join(TOOLS, 'renders'), exist_ok=True)
    scn.render.filepath = os.path.join(TOOLS, 'renders', f'{SLUG}.png')
    win, prev = use_scene()
    try:
        bpy.ops.render.render(write_still=True)
    finally:
        if win and prev:
            win.scene = prev
    report['render'] = scn.render.filepath

report['objects'] = len(scn.objects)
result = report
if bpy.app.background:
    print('BUILD_SHIP_RESULT ' + json.dumps(report))
