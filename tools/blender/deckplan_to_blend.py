"""deckplan_to_blend.py <slug> --owned FILE --json FILE --master PATH [--dry-run] - import or re-import a ship master.

Builds the durable authoring file `ship.blend` from a ship's deckplan: YAML owns the topology (rooms, doors),
Blender owns the hull, engines and props afterwards.

  first import   `--master` does not exist: Blender starts empty, builds every owned object and saves the master.
  re-import      `--master` exists and Blender was started WITH it as the file argument: objects are matched by
                 `janus_id` and merged (upsert_plan.py). YAML wins for rooms and doors, and every hand move it
                 overwrites is reported by id and field; hull outlines, hull holes, the starter hull, engines and
                 props are never rebuilt, moved or removed; a hull edit Blender did not take is a reported conflict.

Inputs, written by the host (`ship.sh`, or the test fixtures):
  --owned  `<slug>.owned.json` from `deckplan_splice.py snapshot`: owned values by janus_id, the grid centre,
           the deck rotation, the geometry fingerprint.
  --json   `<slug>.json`, the normalised ship from `deckplan_to_json.mjs` (bounds, hull, decks, overrides from
           model.yaml, warnings): the descriptive fields (names, types, accents, doors' rooms, status).
Blender's Python has no PyYAML, so both are JSON.

  blender --background [<master>] --python-exit-code 1 --disable-autoexec --python deckplan_to_blend.py -- \
      <slug> --owned FILE --json FILE --master PATH [--dry-run]

Prints `SHIP_RESULT {json}` on success and one `SHIP_ERROR <text>` line per refusal. Exit 0 ok, holo_lib.REFUSAL_EXIT
(3) refused with nothing saved, 1 a Python error (through --python-exit-code 1). The master is saved once, after
everything was applied; `--dry-run` applies in memory, prints the same report and saves nothing.

Re-import result: {mode: 'reimport', dry_run, created: [ids], updated: [ids], kept: n, removed: [ids],
overwritten: [{id, fields, from, to}], hull_conflicts: [{id, fields, scene, yaml}], warnings: [..]}.
Every result also lists `skipped_doors`: the authored doors the app does not draw, left out of the master.
"""
import argparse
import importlib
import json
import math
import os
import sys
from types import SimpleNamespace

import bpy

TOOLS = os.path.dirname(os.path.abspath(__file__))
if TOOLS not in sys.path:
    sys.path.insert(0, TOOLS)
import holo_lib, janus_ids, shapes, ship_builders, mesh_outline, master_ops, starter_hull, upsert_plan  # noqa: E402
for _module in (holo_lib, shapes, janus_ids, ship_builders, mesh_outline, master_ops, starter_hull, upsert_plan):
    importlib.reload(_module)
from holo_lib import MASTER_FORMAT, REFUSAL_EXIT, Refusal, materials, ship_root  # noqa: E402
from ship_builders import Ctx  # noqa: E402

SNAPSHOT_FORMAT = 1   # the `format` of deckplan_splice.snapshot this importer understands
CENTRE_EPS = 1e-6     # a grid centre that moved by less than this is the same centre

# what an owned id's parsed kind reads back as (the kinds of the owned snapshot)
KIND_OF = {'deck': 'deck', 'room_rect': 'rect', 'room_polygon': 'polygon', 'room_circle': 'circle', 'door': 'door',
           'hull_polygon': 'hull_polygon', 'hull_hole': 'hull_polygon'}
ROOM_KINDS = ('room_rect', 'room_polygon', 'room_circle')
HULL_KINDS = ('hull_polygon', 'hull_hole')


def parse_args(argv):
    parser = argparse.ArgumentParser(prog='deckplan_to_blend.py', description='Import or re-import a ship master.')
    parser.add_argument('slug')
    parser.add_argument('--owned', required=True, help='<slug>.owned.json from deckplan_splice.py snapshot')
    parser.add_argument('--json', required=True, help='<slug>.json from deckplan_to_json.mjs')
    parser.add_argument('--master', required=True, help='where ship.blend is (re-import) or is saved (first import)')
    parser.add_argument('--dry-run', action='store_true', help='build in memory, report, save nothing')
    return parser.parse_args(argv)


def load_json(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


class Ids:
    """Every janus_id this import hands out, once (T-43-19)."""

    def __init__(self, items):
        self.items = items
        self.seen = set()

    def take(self, jid):
        if jid in self.seen:
            raise Refusal(f'the id {jid} is used twice in this ship')
        if jid not in self.items:
            raise Refusal(f'the id {jid} is in the normalised ship but not in the owned snapshot; '
                          'regenerate both inputs from the same deckplan.yaml')
        self.seen.add(jid)
        return self.items[jid]['values']


def refusals(snap, ship):
    """Everything that must stop an import before a single object is built or changed (D-08, D-09)."""
    errors = []
    if snap.get('format') != SNAPSHOT_FORMAT:
        errors.append(f"the owned snapshot has format {snap.get('format')!r}; this importer reads format {SNAPSHOT_FORMAT}")
    errors += list(snap.get('rotation_errors') or [])
    if snap.get('rotation') is None and not snap.get('rotation_errors'):
        errors.append('the owned snapshot carries no deck rotation')
    errors += list(ship.get('door_errors') or [])
    return errors


def opened_is_master(master):
    """True when Blender started with `master` as its file argument (a re-import works on the opened file)."""
    opened = bpy.data.filepath
    if not opened:
        return False
    try:
        return os.path.samefile(opened, master)
    except OSError:
        return os.path.normcase(os.path.abspath(opened)) == os.path.normcase(os.path.abspath(master))


def master_refusals(master, dry_run):
    """Refusals that depend on whether the master exists and whether Blender opened it."""
    if os.path.exists(master):
        if not opened_is_master(master):
            return [f'{master} already exists, so this is a re-import, and Blender must be started with that file '
                    'open (a first import never overwrites a master)']
        return []
    if not dry_run and not os.path.isdir(os.path.dirname(os.path.abspath(master))):
        return [f'the master directory {os.path.dirname(os.path.abspath(master))} does not exist or is not writable']
    return []


def new_scene(slug):
    """An empty file whose one scene is `Ship_<slug>`."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = bpy.context.scene
    scn.name = f'Ship_{slug}'
    return scn


def coll(scn, name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    p = parent or scn.collection
    if c.name not in p.children:
        p.children.link(c)
    return c


def deck_layout(ship):
    """`(floor-to-floor spacing, lowest level)` of a ship: the deck's z is `(level - lowest) * spacing`."""
    overrides = ship.get('overrides') or {}
    spacing = overrides.get('deck_spacing', 3.2)   # floor-to-floor (1 grid unit = 1 m)
    return spacing, min(d['level'] for d in ship['decks'])


def room_pieces(room):
    """`[(object name, janus_id, kind)]` of a room: one object per rect, one for a polygon or a circle."""
    if room['shape'] == 'rects':
        many = len(room['rects']) > 1
        return [(f"Room_{room['id']}_{i}" if many else f"Room_{room['id']}", janus_ids.room_rect_id(room['id'], i), 'rect')
                for i in range(len(room['rects']))]
    if room['shape'] == 'polygon':
        return [(f"Room_{room['id']}", janus_ids.room_polygon_id(room['id']), 'polygon')]
    return [(f"Room_{room['id']}", janus_ids.room_circle_id(room['id']), 'circle')]


def build_hull_plate(ctx, c_hull, root, deck_objs, jid, values):
    """A hull outline or hole object under the root (shared) or its deck: Blender owns it from here on (D-01, D-05)."""
    parsed = janus_ids.parse_id(jid)
    owner, index = parsed.parts
    is_hole = parsed.kind == 'hull_hole'
    label = 'shared' if owner is None else owner
    name = f"Hull{'Hole' if is_hole else 'Plate'}_{label}_{index}"
    if owner is None:
        parent, pz = root, 0.0
    elif owner in deck_objs:
        parent, pz = deck_objs[owner][:2]
    else:
        raise Refusal(f'{jid} names the deck {owner!r}, which is not in the normalised ship')
    return ship_builders.build_plate(ctx, c_hull, parent, pz, name, jid, values, is_hole)


# ---------------------------------------------------------------- first import
def build(scn, slug, snap, ship):
    """Build every owned object of the first import in memory. Returns the report dict."""
    overrides = ship.get('overrides') or {}
    ids = Ids(snap['items'])
    ctx = Ctx(snap['grid_center'], materials())
    spacing, lowest = deck_layout(ship)
    decks = ship['decks']
    report = {'decks': [], 'warnings': list(ship.get('warnings') or []), 'rooms': 0, 'doors': 0, 'plates': 0}
    deck_objs = {}

    c_ship = coll(scn, f'SHIP_{slug}')
    c_hull = coll(scn, f'SHIP_{slug}_Hull', c_ship)
    coll(scn, f'SHIP_{slug}_Props', c_ship)   # props are what a GM adds; empty on first import
    root = ship_builders.build_root(scn, c_ship, slug, snap['grid_center'], snap['rotation'], snap['fingerprint'])
    record_skipped_doors(root, snap.get('skipped_doors') or [])
    for deck in decks:
        did = deck['id']
        z = ship_builders.deck_z(deck['level'], lowest, spacing)
        c_deck = coll(scn, f'SHIP_{slug}_Deck_{did}', c_ship)
        deck_ob = ship_builders.build_deck(c_deck, root, did, deck['level'], z, ids.take(janus_ids.deck_id(did)))
        deck_objs[did] = (deck_ob, z, c_deck)
        ship_builders.build_floor(ctx, c_deck, deck_ob, z, did, ship.get('hull'), deck.get('hull'))
        for room in deck['rooms']:
            accent = ship_builders.accent_for(room, overrides)
            for name, jid, kind in room_pieces(room):
                ship_builders.build_room(ctx, c_deck, deck_ob, z, name, jid, kind, ids.take(jid), room, did, accent)
                report['rooms'] += 1
        for door in deck['doors']:
            jid = janus_ids.door_id(door['id'])
            ship_builders.build_door(ctx, c_deck, deck_ob, z, door, ids.take(jid), did)
            report['doors'] += 1
        report['decks'].append({'id': did, 'level': deck['level'], 'z': z})

    # Hull outlines and hull holes: Blender-owned objects from the first import on (D-01, D-05).
    for jid, item in snap['items'].items():
        if item['kind'] == 'hull_polygon':
            build_hull_plate(ctx, c_hull, root, deck_objs, jid, ids.take(jid))
            report['plates'] += 1

    # The hull side is built once, here, and owned by Blender afterwards (D-05, D-07).
    helpers = SimpleNamespace(ctx=ctx, hull_collection=c_hull, deck_objs=deck_objs)
    report['hull_objects'] = starter_hull.build_starter_hull(scn, root, ship, overrides, snap['grid_center'], helpers)
    report['objects'] = len(scn.objects)
    return report


# ---------------------------------------------------------------- re-import
class LazyMaterials:
    """The material table, built only when an object is actually created (a re-import that creates nothing
    must not rewrite the materials a GM may have tuned)."""

    def __init__(self):
        self._mats = None

    def __getitem__(self, key):
        if self._mats is None:
            self._mats = materials()
        return self._mats[key]


def stored_baseline(ob):
    raw = ob.get(janus_ids.PROP_BASELINE)
    if not isinstance(raw, str):
        return None
    try:
        value = json.loads(raw)
    except ValueError:
        return None
    return value if isinstance(value, dict) else None


def owned_objects(scn):
    """`{janus_id: object}` of every owned object in the scene. A repeated id refuses (T-43-38)."""
    found, errors = {}, []
    for ob in scn.objects:
        jid = ob.get(janus_ids.PROP_ID)
        if not isinstance(jid, str):
            continue
        try:
            parsed = janus_ids.parse_id(jid)
        except janus_ids.IdError:
            continue
        if parsed.kind == 'prop':
            continue
        if jid in found:
            errors.append(f'the id {jid} is on two objects ({found[jid].name} and {ob.name}); delete or re-id the copy')
        found[jid] = ob
    if errors:
        raise Refusal(errors)
    return found


def read_scene(found, root, center, yaml_items):
    """The scene half of the merge: what every owned object reads back as, in the root's local frame (D-08)."""
    items = {}
    for jid, ob in found.items():
        kind = KIND_OF[janus_ids.parse_id(jid).kind]
        baseline = stored_baseline(ob)
        reference = baseline if baseline is not None else (yaml_items.get(jid) or {}).get('values')
        entry = {'kind': kind, 'shape': None, 'baseline': baseline, 'error': None}
        items[jid] = entry
        if reference is None:
            entry['error'] = 'it has no stored baseline to compare with'
        elif kind == 'deck':
            entry['shape'] = shapes.Shape('deck', reference)   # a deck is placed from its level, not read back
        elif ob.type != 'MESH':
            entry['error'] = f'it is a {ob.type.lower()} object, not a mesh'
        else:
            try:
                entry['shape'] = mesh_outline.owned_values(ob, center, root, kind, reference)
            except (ValueError, KeyError, TypeError, IndexError) as exc:
                entry['error'] = str(exc)
    return items


def skip_unplaced_doors(snap, ship):
    """Take the doors the app does not draw out of the owned snapshot; returns their ids, sorted.

    The normalised ship holds only the doors the app's lenient door rule keeps (Phase 37 accepts a permanent
    warning for the rest). Such a door stays in deckplan.yaml and is never built, so it is no owned item of the
    master: the snapshot would otherwise name an id the master can never hold. The ids are recorded on the root
    so the export knows they are absent on purpose (`janus_dropped_doors`)."""
    doors = {x['id'] for d in ship['decks'] for x in d['doors']}
    skipped = sorted(jid for jid in snap['items']
                     if janus_ids.parse_id(jid).kind == 'door' and janus_ids.parse_id(jid).parts[0] not in doors)
    for jid in skipped:
        del snap['items'][jid]
    return skipped


def record_skipped_doors(root, skipped):
    root[janus_ids.PROP_DROPPED_DOORS] = holo_lib.json_prop(list(skipped))


def check_sources(snap, ship):
    """Every owned id of the snapshot must have its descriptive source in the normalised ship (T-43-19)."""
    rooms = {r['id'] for d in ship['decks'] for r in d['rooms']}
    doors = {x['id'] for d in ship['decks'] for x in d['doors']}
    decks = {d['id'] for d in ship['decks']}
    errors = []
    for jid in snap['items']:
        parsed = janus_ids.parse_id(jid)
        owner = parsed.parts[0]
        known = (owner in rooms if parsed.kind in ROOM_KINDS else owner in doors if parsed.kind == 'door'
                 else owner in decks if parsed.kind == 'deck' else owner is None or owner in decks)
        if not known:
            errors.append(f'the id {jid} is in the owned snapshot but not in the normalised ship; '
                          'regenerate both inputs from the same deckplan.yaml')
    if errors:
        raise Refusal(errors)


def refresh_room(ob, jid, room, deck_id, accent, values):
    ob[janus_ids.PROP_TYPE] = 'corridor' if room['type'] == 'corridor' else 'room'
    ob['deck_id'] = deck_id
    ob['room_id'] = room['id']
    ob['accent'] = accent
    ob[janus_ids.PROP_BASELINE] = holo_lib.json_prop(values)


def refresh_door(ob, door, deck_id, values):
    ob[janus_ids.PROP_TYPE] = 'door'
    ob['door_id'] = door['id']
    ob['deck_id'] = deck_id
    ob['rooms'] = ','.join(door['rooms'])
    ob['door_type'] = door['type']
    ob['door_status'] = door['status']
    ob[janus_ids.PROP_BASELINE] = holo_lib.json_prop(values)


def place_door(ctx, ob, deck_ob, z, values):
    ship_builders.place_under(ob, deck_ob, z)
    ob.location = ctx.P(values['x'], values['y'], z + ship_builders.DOOR_H / 2)
    ob.rotation_euler = (0.0, 0.0, -math.radians(values['angle']))


def reimport(scn, slug, snap, ship):
    """Merge the changed deckplan into the opened master. Returns the report dict; saves nothing (main saves)."""
    try:
        root = ship_root(scn)
    except RuntimeError as exc:
        raise Refusal(str(exc)) from None
    if root.get('janus_format') != MASTER_FORMAT:
        raise Refusal(f"the master has janus_format {root.get('janus_format')!r}; this importer reads format "
                      f'{MASTER_FORMAT}, so rebuild the master with a first import')
    if root.get('slug') != slug:
        raise Refusal(f"the master is for the ship {root.get('slug')!r}, not {slug!r}")
    check_sources(snap, ship)
    yaml_items = snap['items']
    found = owned_objects(scn)
    old_center = [float(root['grid_center'][0]), float(root['grid_center'][1])]
    scene_items = read_scene(found, root, old_center, yaml_items)
    plan = upsert_plan.plan_upsert(yaml_items, scene_items)

    # -- the ship frame: rotation is YAML-owned (A30); a moved grid centre moves the Blender-owned objects (A31)
    rotation = int(snap['rotation'])
    if int(root.get('rotation', 0)) != rotation:
        old_world = root.matrix_world.copy()
        root['rotation'] = rotation
        root.rotation_euler.z = ship_builders.root_rotation_z(rotation)
        master_ops.follow_root(root, old_world)
    new_center = [float(snap['grid_center'][0]), float(snap['grid_center'][1])]
    dx, dy = new_center[0] - old_center[0], new_center[1] - old_center[1]
    if max(abs(dx), abs(dy)) > CENTRE_EPS:
        master_ops.shift_owned(root, dx, dy)
        root['grid_center'] = new_center
    root[janus_ids.PROP_FINGERPRINT] = snap['fingerprint']
    record_skipped_doors(root, snap.get('skipped_doors') or [])

    ctx = Ctx(new_center, LazyMaterials())
    overrides = ship.get('overrides') or {}
    spacing, lowest = deck_layout(ship)
    room_of = {r['id']: (r, d['id']) for d in ship['decks'] for r in d['rooms']}
    door_of = {x['id']: (x, d['id']) for d in ship['decks'] for x in d['doors']}
    rects_of = {r['id']: len(r.get('rects') or []) for d in ship['decks'] for r in d['rooms']}

    c_ship = coll(scn, f'SHIP_{slug}')
    c_hull = coll(scn, f'SHIP_{slug}_Hull', c_ship)
    coll(scn, f'SHIP_{slug}_Props', c_ship)

    # -- decks first: every other object hangs on one
    deck_objs = {}
    for deck in ship['decks']:
        did = deck['id']
        z = ship_builders.deck_z(deck['level'], lowest, spacing)
        jid = janus_ids.deck_id(did)
        c_deck = coll(scn, f'SHIP_{slug}_Deck_{did}', c_ship)
        ob = found.get(jid)
        if ob is None:
            ob = ship_builders.build_deck(c_deck, root, did, deck['level'], z, yaml_items[jid]['values'])
        else:
            ob.location.z = z
            ob['deck_id'] = did
            ob[janus_ids.PROP_BASELINE] = holo_lib.json_prop(yaml_items[jid]['values'])
        deck_objs[did] = (ob, z, c_deck)

    def deck_of(jid):
        return deck_objs[yaml_items[jid]['deck_id']]

    def build_one(jid):
        parsed = janus_ids.parse_id(jid)
        values = yaml_items[jid]['values']
        deck_ob, z, c_deck = deck_of(jid)
        if parsed.kind in ROOM_KINDS:
            room, did = room_of[parsed.parts[0]]
            name = next(n for n, j, _ in room_pieces(room) if j == jid)
            ship_builders.build_room(ctx, c_deck, deck_ob, z, name, jid, KIND_OF[parsed.kind], values, room, did,
                                     ship_builders.accent_for(room, overrides))
        else:
            door, did = door_of[parsed.parts[0]]
            ship_builders.build_door(ctx, c_deck, deck_ob, z, door, values, did)

    # -- removals (rooms and doors only; a deck goes last)
    for jid in plan.remove:
        if janus_ids.parse_id(jid).kind != 'deck':
            master_ops.delete_object(found[jid])

    # -- updates: the same object takes the YAML shape (its properties, parent and children stay)
    for jid in plan.update:
        parsed = janus_ids.parse_id(jid)
        if parsed.kind == 'deck':
            continue
        ob, values = found[jid], yaml_items[jid]['values']
        if ob.type != 'MESH':
            master_ops.delete_object(ob)
            build_one(jid)
            continue
        deck_ob, z, _ = deck_of(jid)
        if parsed.kind in ROOM_KINDS:
            room, did = room_of[parsed.parts[0]]
            ship_builders.place_under(ob, deck_ob, z)
            master_ops.swap_mesh(ctx, ob, KIND_OF[parsed.kind], values, z, z + ship_builders.ROOM_T)
            refresh_room(ob, jid, room, did, ship_builders.accent_for(room, overrides), values)
        else:
            door, did = door_of[parsed.parts[0]]
            master_ops.swap_mesh(ctx, ob, 'door', values, z, z)
            place_door(ctx, ob, deck_ob, z, values)
            refresh_door(ob, door, did, values)

    # -- keeps: nothing moves, the descriptive properties and the baseline follow the YAML
    for jid in plan.keep:
        parsed = janus_ids.parse_id(jid)
        if parsed.kind in ROOM_KINDS:
            room, did = room_of[parsed.parts[0]]
            refresh_room(found[jid], jid, room, did, ship_builders.accent_for(room, overrides), yaml_items[jid]['values'])
        elif parsed.kind == 'door':
            door, did = door_of[parsed.parts[0]]
            refresh_door(found[jid], door, did, yaml_items[jid]['values'])

    # -- creations: rooms and doors, then the hull outlines the YAML has and the master lacks
    for jid in plan.create:
        parsed = janus_ids.parse_id(jid)
        if parsed.kind in ROOM_KINDS or parsed.kind == 'door':
            build_one(jid)
        elif parsed.kind in HULL_KINDS:
            build_hull_plate(ctx, c_hull, root, deck_objs, jid, yaml_items[jid]['values'])

    # -- derived deck floors are rebuilt every time
    for ob in [o for o in scn.objects if o.get(janus_ids.PROP_TYPE) == 'deck_floor']:
        master_ops.delete_object(ob)
    for deck in ship['decks']:
        deck_ob, z, c_deck = deck_objs[deck['id']]
        ship_builders.build_floor(ctx, c_deck, deck_ob, z, deck['id'], ship.get('hull'), deck.get('hull'))

    # -- a deck that left the YAML: whatever is still on it (hull plates) moves to the root, where it stays
    for jid in plan.remove:
        if janus_ids.parse_id(jid).kind == 'deck':
            ob = found[jid]
            for child in list(ob.children):
                world = child.matrix_world.copy()
                child.parent = root
                child.matrix_world = world
            master_ops.delete_object(ob)

    return {'mode': 'reimport', 'slug': slug, 'created': plan.create, 'updated': plan.update, 'kept': len(plan.keep),
            'removed': plan.remove, 'overwritten': plan.overwritten, 'hull_conflicts': plan.hull_conflicts,
            'warnings': list(plan.warnings) + list(ship.get('warnings') or [])}


def main(argv):
    args = parse_args(argv)
    snap = load_json(args.owned)
    ship = load_json(args.json)
    errors = refusals(snap, ship) + master_refusals(args.master, args.dry_run)
    if errors:
        raise Refusal(errors)
    snap['skipped_doors'] = skip_unplaced_doors(snap, ship)
    if os.path.exists(args.master):
        try:
            scn = holo_lib.find_ship_scene()
        except RuntimeError as exc:
            raise Refusal(str(exc)) from None
        report = reimport(scn, args.slug, snap, ship)
        report['dry_run'] = bool(args.dry_run)
        if not args.dry_run:
            bpy.context.preferences.filepaths.save_version = 1   # the save keeps ship.blend1 as a backup (P3)
            bpy.ops.wm.save_mainfile()   # the only save, after every change was applied (D-09)
    else:
        scn = new_scene(args.slug)
        report = build(scn, args.slug, snap, ship)
        if args.dry_run:
            report['mode'] = 'dry-run'
        else:
            bpy.ops.wm.save_as_mainfile(filepath=args.master)   # the only save, after every builder succeeded (T-43-21)
            report['mode'] = 'first-import'
    report['skipped_doors'] = snap['skipped_doors']
    report['master'] = args.master
    print('SHIP_RESULT ' + json.dumps(report))


if __name__ == '__main__':
    try:
        main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    except Refusal as exc:
        for line in exc.errors:
            print('SHIP_ERROR ' + line)
        sys.exit(REFUSAL_EXIT)
