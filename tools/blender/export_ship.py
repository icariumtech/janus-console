"""export_ship.py - validate a ship .blend and export it to model.glb (plus an optional preview render).

  blender --background tools/blender/out/<slug>.blend --python export_ship.py -- [--render] [--check]

Normally run as the last step of `tools/blender/ship.sh build <slug> [--render]`. Writes
data/ships/<slug>/model.glb. Conventions are in holo_lib.py. Geometry extras are read back
*from the meshes*, so the .glb always describes exactly what was modelled:

  room / corridor   `outline`  = {"polygon": [[x, y]...], "holes": [[[x, y]...]...]}  (grid units,
                                 boundary of the slab's top face)
  deck_floor        `outline`  = {"polygons": [...], "holes": [...]}  (the deck's 2D hull)
  door              `x`, `y`, `angle` (deg, grid convention), `width`
  deck              `floor_z`

These land in the glTF node extras (the app styles nodes from them). The .blend itself is
never modified (nothing is saved).

Validation errors abort the export (exit code 1). --check validates only.
"""
import bpy, bmesh, json, math, os, sys
from collections import defaultdict
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import importlib, holo_lib  # noqa: E402
importlib.reload(holo_lib)
from holo_lib import (MASTER_FORMAT, add_wire, find_ship_scene, is_preview, json_prop, materials,  # noqa: E402
                      restore_scene, setup_preview, ship_root, use_scene)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DO_RENDER = '--render' in argv
CHECK_ONLY = '--check' in argv

FLAT_TOL = 1e-3
DOOR_TYPES = {'standard', 'airlock', 'blast_door', 'emergency', 'open'}
# Guarded by core/tests/test_door_contract.py and doorStatusParity.test.ts; must equal the list in core/door_contract.py.
DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}

errors, warnings = [], []
scn = find_ship_scene()
root = ship_root(scn)
SLUG = root['slug']
gc = root.get('grid_center')
if gc is None or len(gc) != 2:
    errors.append(f'{root.name}: missing grid_center [cx, cy]')
    gc = (0.0, 0.0)
CX, CY = float(gc[0]), float(gc[1])


def G(v):
    """Blender world (X, Y) -> deckplan grid [x, y], rounded."""
    return [round(v.x + CX, 3), round(CY - v.y, 3)]


def area(loop):
    return sum(loop[i - 1][0] * loop[i][1] - loop[i][0] * loop[i - 1][1] for i in range(len(loop))) / 2


def inside(pt, poly):
    x, y = pt; r = False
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
        if abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6:
            out.append(b)
    return out


def top_outline(ob):
    """Boundary loops of the mesh's highest upward-facing faces, in grid coords.
    Returns (loops, top_z) or raises ValueError."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world)
    bm.normal_update()
    up = [f for f in bm.faces if f.normal.z > 0.99]
    if not up:
        bm.free(); raise ValueError('no upward-facing faces (not a floor slab?)')
    top_z = max(f.calc_center_median().z for f in up)
    top = {f for f in up if abs(f.calc_center_median().z - top_z) < FLAT_TOL}
    stray = [f for f in up if f not in top and f.calc_center_median().z > top_z - 0.5]
    if stray:
        bm.free(); raise ValueError(f'floor is not flat ({len(stray)} upward faces at a different height)')
    # Drop everything but the top faces, then heal T-junctions (a vertex of one face lying
    # inside another face's edge), so faces that touch along part of an edge share it.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in top], context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_edges], context='VERTS')
    for _ in range(100):
        split = False
        for e in [e for e in bm.edges if len(e.link_faces) == 1]:
            a, b = e.verts[0].co, e.verts[1].co
            seg = b - a; L2 = seg.length_squared
            for v in bm.verts:
                if v in e.verts:
                    continue
                t = (v.co - a).dot(seg) / L2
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
        nxt[a].append(b); nxt[b].append(a)
    loops, seen = [], set()
    for start in list(nxt):
        if start in seen:
            continue
        loop, prev, cur = [], None, start
        while cur not in seen:
            seen.add(cur); loop.append(G(cur.co))
            cand = [v for v in nxt[cur] if v is not prev and v not in seen]
            if not cand:
                break
            prev, cur = cur, cand[0]
        if len(loop) >= 3:
            loops.append(simplify(loop))
    bm.free()
    return [l for l in loops if len(l) >= 3], top_z


def nest(loops):
    """Split loops into outers (CCW in grid space doesn't matter) and holes by nesting depth."""
    outers, holes = [], []
    for i, l in enumerate(loops):
        depth = sum(1 for j, o in enumerate(loops) if j != i and inside(l[0], o))
        (holes if depth % 2 else outers).append(l)
    outers.sort(key=lambda l: -abs(area(l)))
    return outers, holes


# ---------------------------------------------------------------- walk the ship
decks = {}
rooms, doors = {}, {}
for ob in scn.objects:
    if is_preview(ob):
        continue
    t = ob.get('janus_type')
    if t == 'deck':
        did = ob.get('deck_id')
        if not did:
            errors.append(f'{ob.name}: deck without deck_id')
        elif did in decks:
            errors.append(f'{ob.name}: duplicate deck_id {did}')
        else:
            decks[did] = ob
            ob['floor_z'] = round(ob.matrix_world.translation.z, 4)

for ob in scn.objects:
    if is_preview(ob):
        continue
    t = ob.get('janus_type')
    did = ob.get('deck_id')
    if t in ('room', 'corridor', 'deck_floor', 'door'):
        if did not in decks:
            errors.append(f'{ob.name}: deck_id {did!r} has no Deck_ empty with that deck_id')
            continue
        if ob.type != 'MESH':
            errors.append(f'{ob.name}: {t} must be a mesh'); continue
    if t in ('room', 'corridor'):
        rid = ob.get('room_id')
        if not rid:
            errors.append(f'{ob.name}: room without room_id'); continue
        if rid in rooms:
            errors.append(f'{ob.name}: duplicate room_id {rid} (also {rooms[rid].name})'); continue
        rooms[rid] = ob
        try:
            loops, z = top_outline(ob)
        except ValueError as e:
            errors.append(f'{ob.name}: {e}'); continue
        outers, holes = nest(loops)
        if len(outers) != 1:
            errors.append(f'{ob.name}: floor must be one connected piece, found {len(outers)}'); continue
        ob['outline'] = json_prop({'polygon': outers[0], 'holes': holes})
    elif t == 'deck_floor':
        try:
            loops, _ = top_outline(ob)
        except ValueError as e:
            errors.append(f'{ob.name}: {e}'); continue
        outers, holes = nest(loops)
        ob['outline'] = json_prop({'polygons': outers, 'holes': holes})
    elif t == 'door':
        did_ = ob.get('door_id')
        if not did_:
            errors.append(f'{ob.name}: door without door_id'); continue
        if did_ in doors:
            errors.append(f'{ob.name}: duplicate door_id {did_}'); continue
        doors[did_] = ob
        if ob.get('door_type', 'standard') not in DOOR_TYPES:
            errors.append(f"{ob.name}: door_type {ob.get('door_type')!r} not one of {sorted(DOOR_TYPES)}")
        if ob.get('door_status', 'CLOSED') not in DOOR_STATUSES:
            errors.append(f"{ob.name}: door_status {ob.get('door_status')!r} not one of {sorted(DOOR_STATUSES)}")
        mw = ob.matrix_world
        x_axis = (mw.to_3x3() @ Vector((1, 0, 0)))
        ang = math.degrees(math.atan2(-x_axis.y, x_axis.x))     # grid y is flipped
        ob['x'], ob['y'] = G(mw.translation)
        ob['angle'] = round(ang % 360, 2)
        ob['width'] = round(ob.dimensions.x, 3)

# door -> room references (after all rooms are known)
for did_, ob in doors.items():
    rs = [r for r in str(ob.get('rooms', '')).split(',') if r]
    if not 1 <= len(rs) <= 2:
        errors.append(f'{ob.name}: rooms must list one (exterior door) or two room ids, got {rs}')
    for r in rs:
        if r not in rooms:
            errors.append(f'{ob.name}: rooms references unknown room {r!r}')
        elif rooms[r].get('deck_id') != ob.get('deck_id'):
            errors.append(f'{ob.name}: room {r!r} is on deck {rooms[r].get("deck_id")}, door is on {ob.get("deck_id")}')

if not decks:
    errors.append('no decks (empties with janus_type=deck)')
for did, d in decks.items():
    if not any(r.get('deck_id') == did for r in rooms.values()):
        warnings.append(f'deck {did}: no rooms')

root['janus_format'] = MASTER_FORMAT
root['decks'] = ','.join(sorted(decks, key=lambda k: decks[k].matrix_world.translation.z))

report = {'slug': SLUG, 'decks': len(decks), 'rooms': len(rooms), 'doors': len(doors),
          'errors': errors, 'warnings': warnings}

# ---------------------------------------------------------------- export
def exportable(ob):
    return not is_preview(ob) and ob.type in ('MESH', 'EMPTY') and ob.get('janus_type')


if not errors and not CHECK_ONLY:
    path = os.path.join(REPO, 'data', 'ships', SLUG, 'model.glb')
    win, prev = use_scene(scn)
    vl = bpy.context.view_layer
    try:
        for ob in scn.objects:
            ob.select_set(bool(exportable(ob)), view_layer=vl)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_extras=True,
            export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
            export_materials='EXPORT', use_mesh_edges=True)
    finally:
        restore_scene(win, prev)
    report['glb'] = path
    report['exported_objects'] = sum(1 for ob in scn.objects if exportable(ob))

    if DO_RENDER:
        M = materials()
        for ob in list(scn.objects):
            t = ob.get('janus_type')
            if t in ('hull', 'engine'):
                add_wire(ob, M['wire'], 0.04)
            elif t == 'engine_glow':
                add_wire(ob, M['wire_amber'], 0.12)
            elif t in ('room', 'deck_floor'):
                add_wire(ob, M['wire_amber'] if ob.get('accent') in ('amber', 'hazard') else M['wire'], 0.03)
            elif t == 'corridor':
                add_wire(ob, M['wire'], 0.02)
        pts = [ob.matrix_world @ Vector(c) for ob in scn.objects if ob.type == 'MESH' and not is_preview(ob)
               for c in ob.bound_box]
        extent = max(max(p.x for p in pts) - min(p.x for p in pts), max(p.y for p in pts) - min(p.y for p in pts))
        top_z = max(p.z for p in pts)
        report['bloom'] = setup_preview(scn, SLUG, extent, top_z, M)
        os.makedirs(os.path.join(REPO, 'tools', 'blender', 'renders'), exist_ok=True)
        scn.render.filepath = os.path.join(REPO, 'tools', 'blender', 'renders', f'{SLUG}.png')
        win, prev = use_scene(scn)
        try:
            bpy.ops.render.render(write_still=True)
        finally:
            restore_scene(win, prev)
        report['render'] = scn.render.filepath

result = report
if bpy.app.background:
    print('SHIP_RESULT ' + json.dumps(report))
    if errors:
        sys.exit(1)
