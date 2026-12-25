"""holo_lib.py - shared helpers for the Blender ship scripts (deckplan_to_blend.py, export_ship.py).

Conventions for a ship .blend (imported from deckplan.yaml + model.yaml by ship.sh import):

  1 Blender unit = 1 deckplan grid cell. Grid (x right, y down) maps to Blender
  (X right, Y up) as  X = x - cx,  Y = cy - y,  where (cx, cy) is the root's
  `grid_center` custom property.

  Ship_<slug>        empty   janus_type=ship, janus_format, slug, grid_center=[cx, cy], rotation (degrees),
   |                         janus_geometry_fingerprint; rotation_euler.z = -radians(rotation) (the ONE rotation)
   |- Hull, Hull_*    mesh    janus_type=hull       (ghost shell, optional; no janus_id)
   |- Engine_*        mesh    janus_type=engine | engine_glow (optional; no janus_id)
   |- HullPlate_shared_<i>, HullHole_shared_<j>   janus_type=hull_plate, janus_id, janus_baseline (Blender-owned)
   `- Deck_<id>       empty   janus_type=deck, janus_id=deck:<id>; its Z location is the deck's floor height
      |- DeckFloor_<id>  mesh janus_type=deck_floor, deck_id   (derived flat plate; no janus_id)
      |- Room_<id>[_<n>] mesh janus_type=room | corridor, room_id, deck_id, accent, janus_id, janus_baseline
      |                       (one object per rect of a room, one for a polygon or circle room)
      |- HullPlate_<deck>_<i>, HullHole_<deck>_<j>   janus_type=hull_plate (Blender-owned)
      `- Door_<id>       mesh janus_type=door, janus_id, janus_baseline, door_id, deck_id, rooms="a,b" (one id = exterior),
                             door_type (standard|airlock|blast_door|emergency|open),
                             door_status (OPEN|CLOSED|LOCKED|SEALED|DAMAGED)
                             The door's local X axis runs across the doorway; width = X dimension.
  Collection SHIP_<slug>_Props holds the objects a GM adds (janus_type=prop).

Every child is built in the unrotated grid frame; the root empty carries the deck rotation.

Names, descriptions, levels, POIs etc. live in the sidecar deckplan.yaml, keyed by the same ids.
"""
import bpy, json, math
from mathutils import Vector

from shapes import CIRCLE_SEGS  # noqa: F401  (one source for the circle segment count; re-exported)

MASTER_FORMAT = 2
REFUSAL_EXIT = 3  # exit status the spike observed for sys.exit(3) under --python-exit-code 1 (tests/SPIKE_EXIT_CODES.md)


class Refusal(Exception):
    """A deliberate refusal: the importer prints each message as a SHIP_ERROR line, saves nothing and exits REFUSAL_EXIT."""

    def __init__(self, errors):
        self.errors = [errors] if isinstance(errors, str) else [str(e) for e in errors]
        super().__init__('; '.join(self.errors))


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


PAL = {
    'teal': srgb('#4a6b6b'), 'tealBright': srgb('#7aa5a5'), 'amber': srgb('#c49a63'),
    'hazard': srgb('#b56a6a'), 'hull': srgb('#142020'),
}


# ---------------------------------------------------------------- materials (preview look; the app restyles)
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


def materials():
    return {
        'hull': holo('JANUS_Holo_Hull', PAL['teal'], 0.05, 1.6, 0.025),
        'deck': holo('JANUS_Holo_Deck', PAL['hull'], 0.3, 0.6, 0.35),
        'room': holo('JANUS_Holo_Room', PAL['tealBright'], 0.4, 1.2, 0.18),
        'corridor': holo('JANUS_Holo_Corridor', PAL['teal'], 0.3, 0.8, 0.14),
        'amber': holo('JANUS_Holo_Amber', PAL['amber'], 0.6, 2.0, 0.22),
        'hazard': holo('JANUS_Holo_Hazard', PAL['hazard'], 0.6, 2.0, 0.22),
        'wire': wire_mat('JANUS_Wire_Teal', PAL['tealBright'], 1.4),
        'wire_amber': wire_mat('JANUS_Wire_Amber', PAL['amber'], 3.5),
        'grid': wire_mat('JANUS_Wire_Grid', PAL['teal'], 0.12),
    }


# ---------------------------------------------------------------- scene plumbing
def use_scene(scn):
    """Make scn the window's scene. The glTF exporter and render.render both act on the
    window scene; overriding view_layer for a different scene crashes the exporter
    (null Base in BKE_base_eval_flags, Blender 5.3). Returns (window, previous scene)."""
    wm = bpy.context.window_manager
    win = bpy.context.window or (wm.windows[0] if wm.windows else None)
    prev = win.scene if win else None
    if win:
        win.scene = scn
    return win, prev


def restore_scene(win, prev):
    if win and prev:
        win.scene = prev


def ship_root(scn):
    roots = [o for o in scn.objects if o.get('janus_type') == 'ship']
    if len(roots) != 1:
        raise RuntimeError(f'scene {scn.name}: expected exactly one object with janus_type=ship, found {len(roots)}')
    return roots[0]


def find_ship_scene(slug=None):
    for s in bpy.data.scenes:
        for o in s.objects:
            if o.get('janus_type') == 'ship' and (slug is None or o.get('slug') == slug):
                return s
    raise RuntimeError(f'no scene with a janus_type=ship root{" for " + slug if slug else ""}')


# ---------------------------------------------------------------- preview environment (render only, never exported)
PREVIEW_PREFIX = 'Preview_'


def is_preview(ob):
    return ob.name.startswith(PREVIEW_PREFIX) or ob.get('janus_layer') in ('edges', 'preview')


def setup_preview(scn, slug, extent, top_z, M):
    """Grid, camera, world and bloom for a still render. Idempotent."""
    w = bpy.data.worlds.get('JANUS_Holo_World') or bpy.data.worlds.new('JANUS_Holo_World')
    w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.002, 0.003, 0.003, 1)
    scn.world = w

    col = bpy.data.collections.get(f'{PREVIEW_PREFIX}{slug}') or bpy.data.collections.new(f'{PREVIEW_PREFIX}{slug}')
    if col.name not in scn.collection.children:
        scn.collection.children.link(col)
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    import bmesh
    gsize = math.ceil(extent * 1.8 / 2) * 2
    gm = bpy.data.meshes.new(f'{PREVIEW_PREFIX}Grid'); bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=gsize // 2, y_segments=gsize // 2, size=gsize / 2)
    bm.to_mesh(gm); bm.free(); gm.materials.append(M['grid'])
    g = bpy.data.objects.new(f'{PREVIEW_PREFIX}Grid', gm); col.objects.link(g); g.location = (0, 0, -2.2)
    g.modifiers.new('Wire', 'WIREFRAME').thickness = 0.03 * max(1, extent / 80)

    cam_d = bpy.data.cameras.new(f'{PREVIEW_PREFIX}Cam'); cam_d.lens = 30; cam_d.clip_end = extent * 10
    cam = bpy.data.objects.new(f'{PREVIEW_PREFIX}Cam', cam_d); col.objects.link(cam)
    dist = extent * 1.15 + top_z * 3
    target = Vector((0, extent * 0.025, top_z * 0.3))
    cam.location = target + Vector((-0.66, -0.55, 0.53)).normalized() * dist
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scn.camera = cam

    scn.render.engine = 'BLENDER_EEVEE'
    scn.render.resolution_x, scn.render.resolution_y, scn.render.resolution_percentage = 1920, 1080, 60
    scn.view_settings.view_transform = 'Standard'
    scn.render.film_transparent = False
    try:
        ng = bpy.data.node_groups.get(f'{slug}_Bloom') or bpy.data.node_groups.new(f'{slug}_Bloom', 'CompositorNodeTree')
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
        return 'ok'
    except Exception as e:  # compositor API differs between versions; render still works without bloom
        return repr(e)


def add_wire(src, mat, thick):
    """Preview-only glowing edges, parented to src (never exported, removed after render)."""
    w = bpy.data.objects.new(f'{PREVIEW_PREFIX}{src.name}_Edges', src.data.copy())
    src.users_collection[0].objects.link(w); w.parent = src
    w.data.materials.clear(); w.data.materials.append(mat)
    mod = w.modifiers.new('Wire', 'WIREFRAME'); mod.thickness = thick; mod.use_replace = True
    w['janus_layer'] = 'edges'
    return w


def json_prop(v):
    """Compact JSON for a custom property that should reach glTF extras as one string."""
    return json.dumps(v, separators=(',', ':'))
