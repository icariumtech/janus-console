# Blender ship models

A ship's 3D hologram is **built** from YAML in its data folder; nothing in Blender is edited by
hand. `deckplan.yaml` is the source of the layout (the same file the 2D encounter map uses), and
the optional `model.yaml` holds 3D-only settings (deck spacing, hull side profile, engines,
preview accents; documented in `docs/schemas/schema-ships.md`).

```
data/ships/<slug>/
  deckplan.yaml   source: decks, rooms, doors, POIs   (edit as text / GM console / skills)
  model.yaml      source: 3D build settings           (optional)
  model.glb       built by ship.sh, never edited      (served to the app)
  location.yaml   unchanged                           (model: model.glb)
```

## Commands

```bash
tools/blender/ship.sh build <slug> [--render]   # YAML -> out/<slug>.blend -> data/ships/<slug>/model.glb (+ renders/<slug>.png)
tools/blender/ship.sh check <slug>              # same build + validation, model.glb left alone
```

`build` runs four steps:

1. `deckplan_to_json.mjs`: reads the YAML (through the app's own `doorNormalizer` /
   `hullNormalizer`, so doors match the 2D map exactly) -> `out/<slug>.json`.
2. `deckplan_to_blend.py`: deck plates, room floor slabs, door markers, default lofted hull and
   engines -> `out/<slug>.blend`.
3. `hull_from_profile.py` (only if `model.yaml` has `hull_profile`): replaces the hull with a
   hard-surface one traced from a side profile (flat panels between stations, chamfered-box
   section, always wrapping every floor with a margin) plus `nacelles`.
4. `export_ship.py`: validates, computes the extras below, writes `model.glb`.

`tools/blender/out/` is gitignored. Open `out/<slug>.blend` in Blender to inspect a build, but
change the YAML and rebuild rather than editing the .blend. Blender runs on Windows
(`BLENDER=...` overrides the exe path).

| File | Purpose |
|---|---|
| `ship.sh` | Build entry point |
| `holo_lib.py` | Shared helpers: conventions (docstring), preview materials, preview camera/grid/bloom |
| `deckplan_to_json.mjs` | Step 1: YAML -> `out/<slug>.json` |
| `deckplan_to_blend.py` | Step 2: JSON -> `out/<slug>.blend` |
| `hull_from_profile.py` | Step 3: hard-surface hull + engine nacelles from a side-profile trace |
| `export_ship.py` | Step 4: validate, read outlines and door placement back from the meshes, export `model.glb`, optional render |
| `renders/<slug>.png` | EEVEE preview renders (`--render`) |

## New ship

1. Write `data/ships/<slug>/deckplan.yaml` (and `location.yaml`), e.g. traced from a map image.
2. `ship.sh build <slug> --render`, look at `renders/<slug>.png`.
3. For a better hull, add `model.yaml` with a `hull_profile` traced from a side view; rebuild.
4. Set `model: model.glb` in `location.yaml`.

## .blend conventions

- **1 Blender unit = 1 grid cell.** Grid (x right, y down) maps to Blender `X = x - cx`, `Y = cy - y`,
  with `[cx, cy]` in the root's `grid_center` property. Z is up.
- Objects are recognised by the custom property `janus_type`; names are for humans.
- Outlines: by default the app outlines creases sharper than 20 degrees. Per object, `edge_angle`
  (degrees) changes that and `edge_style = "none"` turns it off. For exact lines, add an edges-only
  mesh with `janus_type = "outline"`: its edges are exported as glTF lines and drawn as-is.
  `hull_from_profile.py` does this for the hull and pods (their quad seams, no triangulation diagonals).

```
Ship_<slug>            empty  janus_type=ship, slug, grid_center=[cx, cy]
├─ Hull, Hull_*        mesh   janus_type=hull          ghost shell (optional)
├─ Engine_*            mesh   janus_type=engine | engine_glow (optional)
└─ Deck_<id>           empty  janus_type=deck, deck_id  Z location = the deck's floor height
   ├─ DeckFloor_<id>   mesh   janus_type=deck_floor, deck_id     flat plate; outline = the 2D hull
   ├─ Room_<id>        mesh   janus_type=room | corridor, room_id, deck_id   flat floor slab
   └─ Door_<id>        mesh   janus_type=door, door_id, deck_id, rooms="a,b" ("a" = exterior door),
                              door_type, door_status; local X runs across the doorway, width = X size
```

Rules the exporter enforces (errors abort the build):

- ids unique; every room, door and deck floor names an existing `deck_id`;
- each room's top surface is flat and one connected piece (holes allowed);
- door `rooms` list one or two existing rooms on the door's own deck;
- `door_type` in standard | airlock | blast_door | emergency | open, `door_status` in OPEN | CLOSED |
  LOCKED | SEALED | DAMAGED.

## What the export adds to `model.glb`

Custom properties become glTF node extras. On top of the ones above, the exporter computes from the
meshes (in grid units, so the loader and the 2D map use them directly):

| Node | Extra |
|---|---|
| room / corridor | `outline` JSON `{"polygon": [[x, y]...], "holes": [...]}` (top face boundary) |
| deck_floor | `outline` JSON `{"polygons": [...], "holes": [...]}` |
| door | `x`, `y`, `angle` (degrees, grid convention), `width` |
| deck | `floor_z` |
| ship | `decks` (ids, bottom to top), `janus_format` |

The Blender materials are only a preview look; the app restyles everything from the extras.
