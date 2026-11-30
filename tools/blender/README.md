# Blender ship models (prototype)

Builds a 3D hologram-style model of any ship from its `deckplan.yaml` and exports a GLB
for the frontend to load later.

| File | Purpose |
|---|---|
| `deckplan_to_json.mjs` | WSL side: `data/ships/<slug>/deckplan.yaml` -> `out/<slug>.json`. Doors and hulls go through the app's own `doorNormalizer` / `hullNormalizer` (via Vite SSR), so door positions, angles and ids match the 2D map |
| `build_ship.py` | Blender side: builds scene `Ship_<slug>` from that JSON, optionally exports the GLB and renders a preview |
| `build_ship.sh` | Runs both steps, with Windows Blender in headless mode |
| `ships/<slug>.json` | Optional per-ship extras the deckplan can't express (`engines`, `hull_rings`, `accents`, `deck_spacing`, `room_height`, `corridor_height`) |
| `renders/<slug>.png` | EEVEE preview renders |
| `out/` | Generated JSON (gitignored) |

Supported deckplan input: rooms with `rects` (multiple rects are boolean-unioned, `chamfer` respected),
`circle` (48-gon) and `polygon` with `holes`. Doors can be B-rel (`along`, `width`, exterior) or B-pos.
Top-level hull (`polygon`/`polygons`, `holes`) and per-deck hulls. Decks of any count are stacked by `level`.

## Build

```bash
tools/blender/build_ship.sh <slug> --export --render      # headless; BLENDER=... overrides the exe path
```

Or, in the live Blender session (MCP), run the JSON step in WSL first, then:

```python
R = r"\\wsl.localhost\Ubuntu\home\gjohnson\src\janus-console-samus"
ns = {"SLUG": "<slug>", "REPO": R, "EXPORT": True, "RENDER": True}
exec(open(R + r"\tools\blender\build_ship.py", encoding="utf-8").read(), ns)
ns["result"]
```

Output: `data/ships/<slug>/model.glb`. The export skips `*_Edges` wireframes, the camera and the
`SHIP_<slug>_Preview_Env` collection, and includes custom properties as glTF extras.

## Conventions

- 1 grid unit = 1 m = 1 Blender unit. The model is centred on the bounds of the hull and rooms:
  grid (x, y) -> Blender (x - cx, -(y - cy), z), with `[cx, cy]` stored as `grid_center` on the root.
  glTF export converts to Y-up, so in three.js that is (x - cx, z, y - cy).
- Floor of the lowest deck is z = 0. Each deck's floor is `(level - lowest_level) * deck_spacing` (default 3.2).
  Rooms are 2.4 high, corridors 2.0, doors 2.0.
- Deck `rotation` is NOT baked into the geometry. It is stored on the deck node for the app to apply.

### Hierarchy and names

```
Ship_<slug>                 janus_type=ship, slug, ship_name, grid_center, deck_spacing, decks, default_view (JSON)
├─ Hull, Hull_<n>           janus_type=hull   (shared hull loft, spans every deck)
├─ Engine_<name>[_Glow]     janus_type=engine | engine_glow   (from ships/<slug>.json)
└─ Deck_<deck_id>           janus_type=deck, deck_id, deck_name, level, rotation, default, floor_z
   ├─ DeckFloor_<deck_id>   janus_type=deck_floor
   ├─ Hull_<deck_id>_<n>    janus_type=hull   (deck-only modules: pods, superstructure)
   ├─ Room_<room_id>        janus_type=room|corridor, room_id, room_name, deck_id, accent
   └─ Door_<door_id>        janus_type=door, door_id, door_type, door_status, rooms ("a,b"), deck_id
```

`door_id` is the normalizer's id (explicit `id:` or `<roomA>__<roomB|exterior>__<index>`), the same id
the door-status runtime uses.

- `accent` (`room`, `corridor`, `amber`, `hazard`) is a preview guess from room id/name keywords, overridable
  per ship. The Blender materials are only for preview. In the app, color by `extras` with a hologram shader
  (additive, fresnel, `EdgesGeometry` for outlines) using `src/components/domain/encounter/renderer/mapColors.ts`.
