"""deckplan_to_blend.py <slug> --owned FILE --json FILE --master PATH [--dry-run] - first import of a ship master.

Builds the durable authoring file `ship.blend` from a ship's deckplan: YAML owns the topology (rooms, doors),
Blender owns the hull, engines and props afterwards. Nothing here wipes a scene: a first import has nothing to
wipe, and a master that already exists is refused (re-import merges by identity, plan 12).

Inputs, written by the host (`ship.sh`, or the test fixtures):
  --owned  `<slug>.owned.json` from `deckplan_splice.py snapshot`: owned values by janus_id, the grid centre,
           the deck rotation, the geometry fingerprint.
  --json   `<slug>.json`, the normalised ship from `deckplan_to_json.mjs` (bounds, hull, decks, overrides from
           model.yaml, warnings): the descriptive fields (names, types, accents, doors' rooms, status).
Blender's Python has no PyYAML, so both are JSON.

  blender --background --python-exit-code 1 --disable-autoexec --python deckplan_to_blend.py -- \
      <slug> --owned FILE --json FILE --master PATH [--dry-run]

Prints `SHIP_RESULT {json}` on success and one `SHIP_ERROR <text>` line per refusal. Exit 0 ok, holo_lib.REFUSAL_EXIT
(3) refused with nothing saved, 1 a Python error (through --python-exit-code 1). The master is saved once, after
every builder succeeded.
"""
import argparse
import importlib
import json
import os
import sys
from types import SimpleNamespace

import bpy

TOOLS = os.path.dirname(os.path.abspath(__file__))
if TOOLS not in sys.path:
    sys.path.insert(0, TOOLS)
import holo_lib, janus_ids, shapes, ship_builders, starter_hull  # noqa: E402
for _module in (holo_lib, shapes, janus_ids, ship_builders, starter_hull):
    importlib.reload(_module)
from holo_lib import REFUSAL_EXIT, Refusal, materials  # noqa: E402
from ship_builders import Ctx  # noqa: E402

SNAPSHOT_FORMAT = 1   # the `format` of deckplan_splice.snapshot this importer understands


def parse_args(argv):
    parser = argparse.ArgumentParser(prog='deckplan_to_blend.py', description='First import of a ship master.')
    parser.add_argument('slug')
    parser.add_argument('--owned', required=True, help='<slug>.owned.json from deckplan_splice.py snapshot')
    parser.add_argument('--json', required=True, help='<slug>.json from deckplan_to_json.mjs')
    parser.add_argument('--master', required=True, help='where ship.blend is saved')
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


def refusals(snap, ship, master, dry_run):
    """Everything that must stop the import before a single object is built (D-08, D-09)."""
    errors = []
    if snap.get('format') != SNAPSHOT_FORMAT:
        errors.append(f"the owned snapshot has format {snap.get('format')!r}; this importer reads format {SNAPSHOT_FORMAT}")
    errors += list(snap.get('rotation_errors') or [])
    if snap.get('rotation') is None and not snap.get('rotation_errors'):
        errors.append('the owned snapshot carries no deck rotation')
    errors += list(ship.get('door_errors') or [])
    if os.path.exists(master):
        errors.append(f'{master} already exists; a first import never overwrites a master (re-import merges by identity)')
    elif not dry_run and not os.path.isdir(os.path.dirname(os.path.abspath(master))):
        errors.append(f'the master directory {os.path.dirname(os.path.abspath(master))} does not exist or is not writable')
    return errors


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


def build(scn, slug, snap, ship):
    """Build every owned object of the first import in memory. Returns the report dict."""
    overrides = ship.get('overrides') or {}
    ids = Ids(snap['items'])
    ctx = Ctx(snap['grid_center'], materials())
    spacing = overrides.get('deck_spacing', 3.2)   # floor-to-floor (1 grid unit = 1 m)
    decks = ship['decks']
    lowest = min(d['level'] for d in decks)
    report = {'decks': [], 'warnings': list(ship.get('warnings') or []), 'rooms': 0, 'doors': 0, 'plates': 0}
    deck_objs = {}

    c_ship = coll(scn, f'SHIP_{slug}')
    c_hull = coll(scn, f'SHIP_{slug}_Hull', c_ship)
    coll(scn, f'SHIP_{slug}_Props', c_ship)   # props are what a GM adds; empty on first import
    root = ship_builders.build_root(scn, c_ship, slug, snap['grid_center'], snap['rotation'], snap['fingerprint'])
    for deck in decks:
        did = deck['id']
        z = ship_builders.deck_z(deck['level'], lowest, spacing)
        c_deck = coll(scn, f'SHIP_{slug}_Deck_{did}', c_ship)
        deck_ob = ship_builders.build_deck(c_deck, root, did, deck['level'], z, ids.take(janus_ids.deck_id(did)))
        deck_objs[did] = (deck_ob, z, c_deck)
        ship_builders.build_floor(ctx, c_deck, deck_ob, z, did, ship.get('hull'), deck.get('hull'))
        for room in deck['rooms']:
            accent = ship_builders.accent_for(room, overrides)
            pieces = []   # (name, janus_id, kind)
            if room['shape'] == 'rects':
                many = len(room['rects']) > 1
                for i in range(len(room['rects'])):
                    pieces.append((f"Room_{room['id']}_{i}" if many else f"Room_{room['id']}",
                                   janus_ids.room_rect_id(room['id'], i), 'rect'))
            elif room['shape'] == 'polygon':
                pieces.append((f"Room_{room['id']}", janus_ids.room_polygon_id(room['id']), 'polygon'))
            else:
                pieces.append((f"Room_{room['id']}", janus_ids.room_circle_id(room['id']), 'circle'))
            for name, jid, kind in pieces:
                ship_builders.build_room(ctx, c_deck, deck_ob, z, name, jid, kind, ids.take(jid), room, did, accent)
                report['rooms'] += 1
        for door in deck['doors']:
            jid = janus_ids.door_id(door['id'])
            ship_builders.build_door(ctx, c_deck, deck_ob, z, door, ids.take(jid), did)
            report['doors'] += 1
        report['decks'].append({'id': did, 'level': deck['level'], 'z': z})

    # Hull outlines and hull holes: Blender-owned objects from the first import on (D-01, D-05).
    for jid, item in snap['items'].items():
        if item['kind'] != 'hull_polygon':
            continue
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
        ship_builders.build_plate(ctx, c_hull, parent, pz, name, jid, ids.take(jid), is_hole)
        report['plates'] += 1

    # The hull side is built once, here, and owned by Blender afterwards (D-05, D-07).
    helpers = SimpleNamespace(ctx=ctx, hull_collection=c_hull, deck_objs=deck_objs)
    report['hull_objects'] = starter_hull.build_starter_hull(scn, root, ship, overrides, snap['grid_center'], helpers)
    report['objects'] = len(scn.objects)
    return report


def main(argv):
    args = parse_args(argv)
    snap = load_json(args.owned)
    ship = load_json(args.json)
    errors = refusals(snap, ship, args.master, args.dry_run)
    if errors:
        raise Refusal(errors)
    scn = new_scene(args.slug)
    report = build(scn, args.slug, snap, ship)
    if args.dry_run:
        report['mode'] = 'dry-run'
    else:
        bpy.ops.wm.save_as_mainfile(filepath=args.master)   # the only save, after every builder succeeded (T-43-21)
        report['mode'] = 'first-import'
    report['master'] = args.master
    print('SHIP_RESULT ' + json.dumps(report))


if __name__ == '__main__':
    try:
        main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    except Refusal as exc:
        for line in exc.errors:
            print('SHIP_ERROR ' + line)
        sys.exit(REFUSAL_EXIT)
