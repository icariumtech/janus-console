# Blender ship authoring

A GM shapes a ship's 3D hologram in Blender, starting from the `deckplan.yaml` the 2D encounter
map already uses. `ship.sh import` builds (or updates) a durable master, `data/ships/<slug>/ship.blend`;
you edit it in Blender; `ship.sh export` writes what you changed back to `deckplan.yaml` and
delivers a `model.glb`. The optional `model.yaml` holds 3D-only starter settings (deck spacing, hull
side profile, engines, preview accents; documented in `docs/schemas/schema-ships.md`).

```
data/ships/<slug>/
  deckplan.yaml   source: decks, rooms, doors, POIs   (edit as text / GM console / skills; Blender may move shapes)
  model.yaml      first-import starter settings        (optional; hull_profile and engines are read once)
  ship.blend      the Blender master                   (gitignored: a personal authoring file, never committed)
  ship.blend1     backup of the previous master        (gitignored)
  model.glb       written by export, never edited      (served to the app)
  location.yaml   unchanged                            (model: model.glb)
```

## Commands

```bash
tools/blender/ship.sh import <slug> [--ship-dir DIR] [--work-dir DIR] [--dry-run]
tools/blender/ship.sh check  <slug> [--ship-dir DIR] [--work-dir DIR]
tools/blender/ship.sh export <slug> [--ship-dir DIR] [--work-dir DIR] [--render [FILE]]
```

| Command | What it does |
|---|---|
| `import` | First run: builds `ship.blend` from `deckplan.yaml` and `model.yaml`. Later runs: merges the YAML into the existing master (rooms and doors follow the YAML by `janus_id`; the hull, engines and props are never rebuilt). Prints every created, updated and removed id, every hand move the YAML overwrote and every hull conflict. `--dry-run` applies everything in memory, prints the same report and saves nothing |
| `check` | Previews `import` (a dry run) and, when a master exists, previews `export` too (Blender extract and the host validation). Writes nothing under the ship directory; prints `check ok <slug>` on success |
| `export` | Reads the master, validates it, writes the changed geometry back to `deckplan.yaml` (minimal text edits, comments and key order kept), replaces `ship.blend` by a copy that follows the write-back (the old one stays as `ship.blend1`), and rebuilds `model.glb` from the hull family and props only. `--render` also writes a preview PNG (default `renders/<slug>.png`) |

`--ship-dir` and `--work-dir` exist for testing: they point the commands at a temporary copy of a ship
(the work directory defaults to `tools/blender/out/`, which is gitignored). Every command exits 0 on
success, non-zero on any failure (the first failing step stops the run and an export then writes
nothing), and 2 for a usage error. Blender runs on Windows under WSL: set `BLENDER=...` to override the
exe path. The run log is `<work-dir>/<slug>.log`.

| File | Purpose |
|---|---|
| `ship.sh` | The one command line: `import`, `check`, `export` |
| `deckplan_to_json.mjs` | Import step 1 (Node): YAML -> normalised ship JSON, through the app's own `doorNormalizer` / `hullNormalizer`, so doors match the 2D map exactly |
| `deckplan_splice.py` | Pure Python: owned-value snapshot of the YAML, and the text splice that writes values back |
| `deckplan_to_blend.py` | Import step 2 (Blender): first import and re-import into the master |
| `starter_hull.py`, `hull_profile.py`, `hull_from_profile.py` | The first-import hull and engines (`hull_profile.py check <slug>` prints what a profile is missing) |
| `export_ship.py` | Export passes 1 and 2 (Blender): read the geometry out, build the master copy and the glb |
| `ship_writeback.py` | Export steps between the passes (host): validate, stage the YAML, commit YAML, master and glb in that order |
| `ship_validate.py`, `shapes.py`, `mesh_outline.py`, `janus_ids.py`, `upsert_plan.py`, `master_ops.py` | Rules and geometry shared by the steps above |
| `holo_lib.py`, `ship_builders.py` | Blender helpers: conventions (docstring), preview materials, builders |
| `renders/<slug>.png` | Preview renders (`export --render`) |

## The edit loop

1. `ship.sh import <slug>`: the first run builds the master. Open `data/ships/<slug>/ship.blend`.
2. In Blender: shape the hull, move or reshape rooms and doors, add props.
3. Save, then `ship.sh check <slug>`: it tells you everything `export` would refuse, without writing.
4. `ship.sh export <slug>`: writes `deckplan.yaml` and `model.glb`. A second export with no edits changes nothing.
5. Changed the YAML by hand (or in the GM console) since? Run `import` again; the master follows it (below).

New ship: write `data/ships/<slug>/deckplan.yaml` and `location.yaml` (for example traced from a map
image), add a `model.yaml` with a `hull_profile` for a better starting hull if you want one, run
`ship.sh import <slug>`, edit, `export`, then set `model: model.glb` in `location.yaml`.

## Who owns what

| | YAML owns | Blender owns |
|---|---|---|
| Decks, rooms, doors | names, ids, levels, descriptions, POIs, door type and status, which rooms a door joins, the rotation | the shape and position of existing rooms and doors (written back on export) |
| Hull | the starting outline | the hull outline and holes after the first import, the hull meshes, engines |
| Props | nothing | everything (a prop is any mesh you add) |

Blender never creates or deletes a room or door: rooms and doors always start (and end) in
`deckplan.yaml`. The glb holds **only the hull family and props**; deck plates, room slabs and door
markers stay in the master.

What a re-import does, by `janus_id`:

| Situation | Outcome |
|---|---|
| In the YAML, not in the master | created |
| In both, YAML values changed | updated: the same object takes the YAML shape |
| In both, same values | kept |
| In the master, gone from the YAML | removed |
| Moved or reshaped by hand in Blender | overwritten: YAML wins, the object goes back to the YAML shape and the report names its `janus_id` and the fields. To keep a hand move, run `export` instead of `import` |
| Hull outline, hull meshes, engines, props | never touched (see the hull-plate policy) |

A door the app does not draw (it is off its wall, or overlaps an earlier door; the import prints the
same warning the GM console shows) stays in `deckplan.yaml`, is not built in Blender, is listed in the
root property `janus_dropped_doors` and never stops an export. Fix it in the YAML when you want it drawn.

### Hull-plate policy

Each hull outline (and each hole in it) is a Blender object, `janus_type = hull_plate`, from the first
import on. Re-import never rewrites a hull outline. When the YAML hull and the Blender outline differ,
the report lists a **hull conflict** (not an overwrite), and Blender wins at export: the Blender outline
is written to the YAML. To pull a hull edit made in the YAML into Blender, delete the hull-plate object
and re-import; it is created again from the YAML. A hull object whose polygon is gone from the YAML is
kept with a warning, and export refuses until the object is deleted or the polygon is restored.

### Reshaping rooms

You may move, scale and reshape the room slabs. What the YAML ends up holding:

| What you did in Blender | Written to `deckplan.yaml` | Ids and comments |
|---|---|---|
| Moved a room or door, or scaled a room uniformly | the same kind (`rects`, `circle`, `polygon`), new numbers; a door gets new `position` and `width` | ids unchanged |
| Moved or reshaped a hull outline or hole | new hull points | ids unchanged |
| Stretched a circle room | a `polygon` room | the circle's id is replaced by `room:<id>:polygon`; comments kept |
| Chamfered a rect with unequal legs, moved one corner of a rect, or reshaped a multi-rect room | a `polygon` room | every rect id of the room is replaced by `room:<id>:polygon`; comments kept as comment-only lines |
| Chamfered a rect with equal legs | the rect with a `chamfer` value | ids unchanged |
| Added a hole to a polygon room, or removed one | a `holes` list that matches | hole loops align by shape; comments of a removed hole are kept |

After an export the master follows the new ids, so a re-import right after reports nothing.

## Rotation

A ship's decks share one `rotation` (0, 90, 180 or 270). The root empty `Ship_<slug>` carries it
**once**, as minus the degrees about the vertical axis; nothing inside it is baked, so every child is in
the unrotated grid frame and the YAML never sees the rotation. The exported glb root node carries the same
rotation as its own transform and repeats the degrees as the `rotation` extra. Change the rotation in
`deckplan.yaml` and re-import; never rotate or move the root in Blender (export refuses it).

**Phase 44 hand-off:** the exported glb root node already carries the ship rotation (its own transform
plus the `rotation` extra). The Phase 44 adapter must not apply the Phase 38 ship-root rotation to it a
second time.

## Hull profile and engines (first import only)

`hull_profile` and `engines` in `model.yaml` build the **starter** hull and the engines when the master is
first created. After that the master is the source: editing `model.yaml` later changes nothing. To rebuild
the starter hull, move `ship.blend` aside and import again (the hand-shaped hull and the props are lost).

A `hull_profile` must already contain every floor with its margin. A profile that is too small is
**refused** at import (nothing is written), with one line per fault naming the deck, the room, the place
along the hull and by how much it falls short; raise the stations (or lower the margin, or move the room).
`python3 tools/blender/hull_profile.py check <slug>` prints the same lines without Blender. A ship with no
`hull_profile` gets a default lofted hull from the floors. See `docs/schemas/schema-ships.md` for the
fields (`stations`, `chamfer`, `margin`, `ignore_rooms`, and the `engines` list).

## Props

A prop is any mesh you add (conventionally in the `SHIP_<slug>_Props` collection) with the custom property
`janus_type = prop`. Nothing about a prop is written to the YAML; it survives re-imports and
goes into the glb. Only these custom properties reach the glb: `janus_type`, `janus_id`, `edge_style`,
`edge_angle`. Every other property, on the object, its mesh, its material or the scene, is stripped. A prop
parented outside the ship root is exported relative to the root so the rotated ship carries it. An object
with no `janus_type` is left out of the export with a warning.

## .blend conventions

- **1 Blender unit = 1 grid cell.** Grid (x right, y down) maps to Blender `X = x - cx`, `Y = cy - y`,
  with `[cx, cy]` in the root's `grid_center` property. Z is up.
- Objects are recognised by the custom property `janus_type`; names are for humans. Owned objects also
  carry `janus_id` (`room:<id>:rect:0`, `room:<id>:polygon`, `room:<id>:circle`, `door:<id>`, `deck:<id>`,
  `hull:...`) and `janus_baseline` (the YAML values as of the last import or export; do not edit either).
- The root also carries `janus_format`, `slug`, `grid_center`, `rotation`, `janus_geometry_fingerprint` and
  `janus_dropped_doors`.
- Outlines: by default the app outlines creases sharper than 20 degrees. Per object, `edge_angle`
  (degrees) changes that and `edge_style = "none"` turns it off. For exact lines, add an edges-only
  mesh with `janus_type = "outline"`: its edges are exported as glTF lines and drawn as-is.

```
Ship_<slug>            empty  janus_type=ship, janus_format, slug, grid_center, rotation, janus_geometry_fingerprint
├─ Hull, Hull_*        mesh   janus_type=hull          ghost shell
├─ Engine_*            mesh   janus_type=engine | engine_glow
├─ HullPlate_*         mesh   janus_type=hull_plate, janus_id        Blender-owned hull outline / hole
├─ <props>             mesh   janus_type=prop                         anything you add
└─ Deck_<id>           empty  janus_type=deck, janus_id               Z location = the deck's floor height
   ├─ DeckFloor_<id>   mesh   janus_type=deck_floor                   derived plate; rebuilt on every import
   ├─ Room_<id>[_<n>]  mesh   janus_type=room | corridor, janus_id     one floor slab per rect, one per polygon or circle
   └─ Door_<id>        mesh   janus_type=door, janus_id                local X runs across the doorway, width = X size
```

## What `model.glb` contains

Only the hull family (`hull`, `engine`, `engine_glow`, `outline`), props and the ship root. Node extras are
an allowlist and nothing else survives:

| Node | Extras |
|---|---|
| ship (root) | `janus_type`, `janus_format`, `slug`, `grid_center`, `rotation`, `janus_geometry_fingerprint` |
| hull, engine | `janus_type`, `edge_style`, `edge_angle` |
| engine_glow | `janus_type` |
| outline | `janus_type`, `outline_of` |
| prop | `janus_type`, `janus_id`, `edge_style`, `edge_angle` |

The export reads the glb back and deletes both the glb and the new master when anything outside the
allowlist is found. The root's `janus_geometry_fingerprint` is the fingerprint of the `deckplan.yaml` and
`model.yaml` written in the same export, so the app can tell when a glb is stale. The Blender materials
are only a preview look; the app restyles everything.

## Refusals and their fixes

Every refusal exits non-zero and writes nothing (not the YAML, not the master, not the glb). Each line
names the object or id.

| Message (starts with / contains) | Cause | Fix |
|---|---|---|
| `Mixed deck rotation: every deck must share one rotation.` / `Invalid deck rotation` | decks in `deckplan.yaml` disagree, or a rotation is not 0, 90, 180 or 270 | give every deck the same valid `rotation` |
| `<id>: missing in the scene; rooms and doors are removed in deckplan.yaml` | a room or door object was deleted in Blender | restore the object (undo, or re-import); remove it in the YAML if you meant to delete it |
| `<id>: not in deckplan.yaml; rooms and doors are added in deckplan.yaml` | an owned object was added or duplicated in Blender | delete it; add rooms and doors in `deckplan.yaml`, then re-import |
| `the object has no floor face, so no outline was found` | a room outline lost its flat top face | model a flat top face again, or restore from the last import |
| `the object has N separate outer outlines` | a room is two pieces | join them in Blender, or add the other area as its own room in the YAML |
| `door <id> ...: lay on its wall before the change, now off it` | a door was moved off its wall | put it back on the wall between its two rooms |
| `<deck>: the deck was moved, rotated or scaled` / `the ship root was moved or scaled` / `the ship root rotation was changed` | a deck empty was moved in XY, or the root was moved or rotated | move decks in Z only; keep the root at XY 0 and scale 1; change the rotation in `deckplan.yaml` |
| `deckplan.yaml changed since the master was written` | the YAML geometry changed after the master was last imported or exported | run `ship.sh import <slug>` first (edits not yet exported from Blender are lost), then redo the edit |
| `<id>: the hull object has no polygon in deckplan.yaml` | a hull outline object has no YAML polygon | delete the object, or restore the polygon in the YAML |
| `hull ... must reach ... (short by ...)` | `hull_profile` too small for the floors (import) | raise the profile stations; `hull_profile.py check <slug>` lists every fault |
| `<name>: it has no janus_type and is excluded from the export` (warning) | an untagged object | give it `janus_type = prop` if it should be in the glb |
| `<name>: <type> object has no janus_id` | an owned object lost its id | delete it or re-import the master |
| `the file uses a YAML anchor or alias; they are not supported, write the values out` | `deckplan.yaml` uses `&anchor` / `*alias` | write the repeated values out |
| `the id door:<id> is in the owned snapshot but not in the normalised ship` | the import inputs came from different YAML files | run `import` again |
| `not a valid ship slug` | the slug is not lowercase letters, digits, `_` and `-` | rename the folder |

## Tests

```bash
python3 -m unittest discover -s tools/blender/tests -p "test_*.py"     # the Blender authoring tests
python manage.py test core                                             # the Django tests (SECRET_KEY must be set)
```

Tests that need Blender skip without it ("Blender not installed"). Tests that run the Node converter skip when
`node` or `node_modules` is missing ("node not installed", "node_modules not installed"; `pnpm install` fixes the
second). CI installs the Node dependencies and sets `JANUS_REQUIRE_NODE=1`, which turns that skip into a run, so a
broken install fails the job instead of passing with the Node tests skipped. The splicer, shape, validation and
real-deckplan splice tests are pure Python and run in CI on every push and pull request. `test_real_ships.py` runs `import`, `check` and `export` on temporary copies of
cronus, somnus, demeter and patrol_gunboat; no test writes under `data/`.

## Known limits and Phase 46 blockers

- `import` needs Node and the project dependencies (it runs the app's door and hull normalizers through
  Vite); `export` and the pure tests need only Python.
- The host Python needs the repository's `core/` package on its path, so the tools run from a checkout.
- Masters are not shared through git. A second machine re-imports from the YAML to get a master; the hull
  side is lost unless `ship.blend` is copied by hand.
- The committed `model.glb` files are earlier output. They are regenerated by Phase 44, when the app
  consumes the new glb.
