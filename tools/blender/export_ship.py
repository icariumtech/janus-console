"""export_ship.py - the Blender half of `ship.sh export`: read a ship master's geometry, then build the glb.

Two modes, each run with the master opened (`blender --background ship.blend --python export_ship.py -- MODE ...`):

  extract --slug SLUG --out FILE
      Pass 1. Reads every owned object (rooms, corridors, doors, hull plates, deck empties) in the ship root's
      local frame (D-08) and writes `geometry.json` for `ship_writeback.py stage`. Problems it finds are listed in
      `errors`; it still exits 0 so the host reports them all (D-09). It exits `REFUSAL_EXIT` only for a master it
      will not read at all (wrong `janus_format` or slug, no grid centre).

  glb --stage FILE --out-blend FILE --out-glb FILE [--render FILE]
      Pass 2. Takes `stage.json`, rebases baselines and the geometry fingerprint in memory, makes the master copy
      follow every room that changed kind, saves a COPY of the master to --out-blend, then strips the scene down to
      the hull family and props with allowlisted extras, writes the glb and reads it back. Any extras key outside
      the allowlist deletes both outputs and exits `REFUSAL_EXIT` (T-43-23). The master is never saved in place.

The ship root carries the deck rotation as its own rotation (plan 07, A2); this script never rotates a vertex, so
the glb root node holds the rotation exactly once (D-08). Output lines: `SHIP_RESULT {json}`, `SHIP_ERROR text`,
`SHIP_WARN text`. Conventions are in holo_lib.py.
"""
import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import holo_lib  # noqa: E402
import janus_ids  # noqa: E402
import master_ops  # noqa: E402
import mesh_outline  # noqa: E402
import shapes  # noqa: E402
import ship_builders  # noqa: E402
import ship_validate  # noqa: E402

GEOMETRY_FORMAT = 1
STAGE_FORMAT = 1
TOLERANCE = 1e-4
OWNED_MESH_TYPES = ('room', 'corridor', 'hull_plate')
ROOM_TYPES = ('room', 'corridor')
MOVED_DECK_HELP = 'move decks in Z only (their XY position, rotation and scale stay as imported)'


def parse_args(argv):
    parser = argparse.ArgumentParser(prog='export_ship.py')
    modes = parser.add_subparsers(dest='mode', required=True)
    extract = modes.add_parser('extract')
    extract.add_argument('--slug', required=True)
    extract.add_argument('--out', required=True)
    glb = modes.add_parser('glb')
    glb.add_argument('--stage', required=True)
    glb.add_argument('--out-blend', required=True)
    glb.add_argument('--out-glb', required=True)
    glb.add_argument('--render', default=None)
    return parser.parse_args(argv)


def refuse(lines):
    for line in lines:
        print('SHIP_ERROR ' + line)
    sys.exit(holo_lib.REFUSAL_EXIT)


# ---------------------------------------------------------------- extract
def _finite(matrix):
    return all(math.isfinite(v) for row in matrix for v in row)


def _angle_gap(a, b):
    """The smallest absolute difference of two angles in radians."""
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


def root_errors(root):
    """The ship root keeps XY location 0, scale 1 and the rotation of the YAML (A20, D-08)."""
    errors = []
    try:
        degrees = int(root.get('rotation', 0))
    except (TypeError, ValueError):
        return [f'{root.name}: the rotation custom property is not a number']
    expected = ship_builders.root_rotation_z(degrees)
    if not _finite(root.matrix_world):
        return [f'{root.name}: its transform is not a finite number']
    moved = max(abs(root.location.x), abs(root.location.y))
    scaled = max(abs(v - 1.0) for v in root.scale)
    if moved > TOLERANCE or scaled > TOLERANCE:
        errors.append(f'{root.name}: the ship root was moved or scaled; keep its XY location at 0 and its scale at 1 '
                      '(move rooms, not the root)')
    tilt = max(abs(root.rotation_euler.x), abs(root.rotation_euler.y))
    if tilt > TOLERANCE or _angle_gap(root.rotation_euler.z, expected) > TOLERANCE:
        errors.append(f'{root.name}: the ship root rotation was changed; rotation is changed in deckplan.yaml, not '
                      f'Blender (it must stay {degrees} degrees about the vertical axis)')
    return errors


def deck_errors(root, deck):
    """A deck empty may move in Z only (A20)."""
    m = mesh_outline.local_matrix(deck, root)
    if not _finite(m):
        return [f'{deck.name}: its transform is not a finite number']
    off = max(abs(m.translation.x), abs(m.translation.y))
    frame = max(abs(a - b) for ra, rb in zip(m.to_3x3(), Matrix.Identity(3)) for a, b in zip(ra, rb))
    if off > TOLERANCE or frame > TOLERANCE:
        return [f'{deck.name}: the deck was moved, rotated or scaled; {MOVED_DECK_HELP}']
    return []


def read_owned(ob, jid, jtype, grid_center, root):
    """The raw geometry of one owned mesh object, or raises ValueError naming the object."""
    if jtype == 'door':
        return mesh_outline.door_raw(ob, grid_center, root)
    return mesh_outline.outline_loops(ob, grid_center, root)


def skipped_doors(root):
    """The door ids the import recorded as skipped (the app does not draw them): a list of strings, else []."""
    try:
        value = json.loads(root.get(janus_ids.PROP_DROPPED_DOORS) or '[]')
    except (TypeError, ValueError):
        return []
    return [v for v in value if isinstance(v, str)] if isinstance(value, list) else []


def needs_union(pieces, grid_center, root):
    """True when a multi-rect room has a piece that no longer reads as a rect (its outline is then needed)."""
    for jid, ob in pieces:
        baseline = ship_baseline(ob)
        if baseline is None:
            continue
        try:
            shape = mesh_outline.owned_values(ob, grid_center, root, 'rect', baseline)
        except (ValueError, shapes.ShapeError):
            return True
        if shape.kind != 'rect':
            return True
    return False


def ship_baseline(ob):
    raw = ob.get(janus_ids.PROP_BASELINE)
    if not isinstance(raw, str):
        return None
    try:
        value = json.loads(raw)
    except ValueError:
        return None
    return value if isinstance(value, dict) else None


def extract(args):
    scn = holo_lib.find_ship_scene()
    root = holo_lib.ship_root(scn)
    refusal = []
    if root.get('janus_format') != holo_lib.MASTER_FORMAT:
        refusal.append(f"the master has janus_format {root.get('janus_format')!r}; this exporter reads format "
                       f'{holo_lib.MASTER_FORMAT}, so rebuild the master with ship.sh import')
    if root.get('slug') != args.slug:
        refusal.append(f"the master is for the ship {root.get('slug')!r}, not {args.slug!r}")
    center = root.get('grid_center')
    try:
        grid_center = [float(center[0]), float(center[1])]
        if len(center) != 2 or not all(math.isfinite(v) for v in grid_center):
            raise ValueError
    except (TypeError, ValueError, IndexError):
        refusal.append(f'{root.name}: grid_center is missing or is not two numbers')
    if refusal:
        refuse(refusal)

    errors, warnings, items = root_errors(root), [], []
    bpy.context.view_layer.update()
    room_pieces = {}                                    # room key -> [(jid, object)]
    for ob in scn.objects:
        if holo_lib.is_preview(ob) or ob is root:
            continue
        jtype = ob.get(janus_ids.PROP_TYPE)
        jid = ob.get(janus_ids.PROP_ID)
        if jtype is None:
            warnings.append(f'{ob.name}: it has no janus_type and is excluded from the export')
            continue
        if jtype == 'deck':
            errors.extend(deck_errors(root, ob))
        if jtype not in ship_validate.OWNED_TYPES:
            continue
        if not isinstance(jid, str) or not jid.strip():
            errors.append(f'{ob.name}: {jtype} object has no janus_id; delete it or re-import the master')
            continue
        if jtype == 'deck':
            items.append({'id': jid, 'janus_type': jtype, 'object': ob.name, 'raw': None})
            continue
        if ob.type != 'MESH':
            errors.append(f'{jid}: {ob.name} is a {ob.type.lower()} object; a {jtype} must be a mesh')
            continue
        if not _finite(ob.matrix_world):
            errors.append(f'{jid}: {ob.name} has a transform that is not a finite number')
            continue
        try:
            raw = read_owned(ob, jid, jtype, grid_center, root)
        except ValueError as exc:
            errors.append(f'{jid}: {exc}')
            continue
        items.append({'id': jid, 'janus_type': jtype, 'object': ob.name, 'raw': raw})
        if jtype in ROOM_TYPES:
            try:
                parsed = janus_ids.parse_id(jid)
            except janus_ids.IdError:
                continue
            if parsed.kind == 'room_rect':
                room_pieces.setdefault(parsed.parts[0], []).append((jid, ob))

    unions = {}
    for room_id, pieces in room_pieces.items():
        if len(pieces) < 2 or not needs_union(pieces, grid_center, root):
            continue
        try:
            unions[room_id] = mesh_outline.union_outline([ob for _, ob in pieces], grid_center, root)
        except (ValueError, RuntimeError) as exc:
            errors.append(f'room:{room_id}: the union of its pieces failed ({exc})')

    geometry = {
        'format': GEOMETRY_FORMAT, 'slug': args.slug, 'grid_center': grid_center,
        'master_format': root.get('janus_format'),
        'recorded_fingerprint': root.get(janus_ids.PROP_FINGERPRINT),
        'dropped_doors': skipped_doors(root),
        'errors': errors, 'warnings': warnings, 'items': items, 'unions': unions,
    }
    try:
        text = json.dumps(geometry, allow_nan=False)
    except ValueError:
        geometry['items'], geometry['unions'] = [], {}
        geometry['errors'] = errors + ['a coordinate is not a finite number; fix the mesh and export again']
        text = json.dumps(geometry, allow_nan=False)
    with open(args.out, 'w', encoding='utf-8') as handle:
        handle.write(text)
    for line in warnings:
        print('SHIP_WARN ' + line)
    print('SHIP_RESULT ' + json.dumps({'mode': 'extract', 'slug': args.slug, 'items': len(items),
                                       'errors': len(geometry['errors']), 'warnings': len(warnings),
                                       'geometry': args.out}))


# ---------------------------------------------------------------- glb
def read_stage(path):
    with open(path, encoding='utf-8') as handle:
        record = json.load(handle)
    if not isinstance(record, dict) or record.get('format') != STAGE_FORMAT:
        raise RuntimeError(f'{path} is not a stage record this exporter reads')
    return record


def exportable(ob):
    return (not holo_lib.is_preview(ob) and ob.type in ('MESH', 'EMPTY')
            and ob.get(janus_ids.PROP_TYPE) in ship_validate.EXPORT_TYPES)


def clear_keys(item, keep=()):
    for key in [k for k in item.keys() if k not in keep]:
        del item[key]


def strip_for_public(scn, objects):
    """Remove every custom property the allowlist does not name, from the objects, their meshes and materials, and the scene."""
    for ob in objects:
        clear_keys(ob, ship_validate.allowed_extras(ob.get(janus_ids.PROP_TYPE)))
        if ob.type == 'MESH' and ob.data is not None:
            clear_keys(ob.data)
            for mat in ob.data.materials:
                if mat is not None:
                    clear_keys(mat)
    clear_keys(scn)
    if scn.world is not None:
        clear_keys(scn.world)


def attach_loose_props(root, objects):
    """A32: a prop whose parent is not exported goes under the root, keeping its world transform, so the rotated
    ship carries it. Runs in memory after the master copy was saved."""
    bpy.context.view_layer.update()
    for ob in objects:
        if ob.get(janus_ids.PROP_TYPE) != 'prop':
            continue
        parent = ob.parent
        if parent is None or not exportable(parent):
            world = ob.matrix_world.copy()
            ob.parent = root
            ob.matrix_world = world


def render_preview(scn, slug, path):
    M = holo_lib.materials()
    for ob in list(scn.objects):
        t = ob.get(janus_ids.PROP_TYPE)
        if t in ('hull', 'engine'):
            holo_lib.add_wire(ob, M['wire'], 0.04)
        elif t == 'engine_glow':
            holo_lib.add_wire(ob, M['wire_amber'], 0.12)
        elif t in ('room', 'deck_floor'):
            holo_lib.add_wire(ob, M['wire_amber'] if ob.get('accent') in ('amber', 'hazard') else M['wire'], 0.03)
        elif t == 'corridor':
            holo_lib.add_wire(ob, M['wire'], 0.02)
    pts = [ob.matrix_world @ Vector(c) for ob in scn.objects if ob.type == 'MESH' and not holo_lib.is_preview(ob)
           for c in ob.bound_box]
    extent = max(max(p.x for p in pts) - min(p.x for p in pts), max(p.y for p in pts) - min(p.y for p in pts))
    top_z = max(p.z for p in pts)
    bloom = holo_lib.setup_preview(scn, slug, extent, top_z, M)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    scn.render.filepath = path
    win, prev = holo_lib.use_scene(scn)
    try:
        bpy.ops.render.render(write_still=True)
    finally:
        holo_lib.restore_scene(win, prev)
    return bloom


def discard(*paths):
    for path in paths:
        try:
            os.remove(path)
        except OSError:
            pass


def build_glb(args):
    record = read_stage(args.stage)
    scn = holo_lib.find_ship_scene(record.get('slug'))
    root = holo_lib.ship_root(scn)
    if root.get('slug') != record.get('slug'):
        refuse([f"the master is for the ship {root.get('slug')!r}, not {record.get('slug')!r}"])
    baselines = record.get('new_baselines') or {}
    grid_center = [float(root['grid_center'][0]), float(root['grid_center'][1])]

    # -- the master copy follows the YAML that was just staged
    renamed = record.get('renamed') or []
    if renamed:
        ctx = ship_builders.Ctx(grid_center, holo_lib.materials())
        for entry in renamed:
            master_ops.convert_room(ctx, scn, entry['old_ids'], entry['new_id'], baselines[entry['new_id']])
    for ob in scn.objects:
        jid = ob.get(janus_ids.PROP_ID)
        if isinstance(jid, str) and jid in baselines and ob.get(janus_ids.PROP_BASELINE) is not None:
            ob[janus_ids.PROP_BASELINE] = holo_lib.json_prop(baselines[jid])
    root[janus_ids.PROP_FINGERPRINT] = record['new_fingerprint']
    bpy.ops.wm.save_as_mainfile(filepath=args.out_blend, copy=True)      # a copy: the opened master is never saved

    # -- what is left in memory is only for the glb
    objects = [ob for ob in scn.objects if exportable(ob)]
    attach_loose_props(root, objects)
    strip_for_public(scn, objects)
    win, prev = holo_lib.use_scene(scn)
    view_layer = bpy.context.view_layer
    try:
        for ob in scn.objects:
            ob.select_set(ob in objects, view_layer=view_layer)
        bpy.ops.export_scene.gltf(
            filepath=args.out_glb, export_format='GLB', use_selection=True, use_active_scene=True, export_extras=True,
            export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
            export_materials='EXPORT', use_mesh_edges=True)
    finally:
        holo_lib.restore_scene(win, prev)

    # -- read it back: nothing outside the allowlist may leave this machine (T-43-23)
    try:
        findings = ship_validate.extras_violations(ship_validate.read_glb_json(args.out_glb))
    except (ship_validate.GlbError, OSError) as exc:
        findings = [f'the glb cannot be read back: {exc}']
    if findings:
        discard(args.out_glb, args.out_blend)
        refuse(findings)

    report = {'mode': 'glb', 'slug': record.get('slug'), 'glb': args.out_glb, 'blend': args.out_blend,
              'exported_objects': len(objects)}
    if args.render:
        report['bloom'] = render_preview(scn, record.get('slug'), args.render)
        report['render'] = args.render
    print('SHIP_RESULT ' + json.dumps(report))


def main(argv):
    args = parse_args(argv)
    if args.mode == 'extract':
        extract(args)
    else:
        build_glb(args)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
