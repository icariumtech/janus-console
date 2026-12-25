# Phase 43: Blender Authoring Pipeline - Pattern Map

**Mapped:** 2026-12-24
**Files analyzed:** 14 (9 modified, 5 new)
**Analogs found:** 12 / 14

All analog paths below were checked with `git ls-files` and are tracked source. No gitignored mirror paths are used.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `tools/blender/deckplan_splice.py` (new, pure Python, D-03/D-04) | utility | transform (YAML text splice) | `core/door_contract.py` (pure, Django-free module) | role-match |
| `tools/blender/deckplan_to_blend.py` (modify: wipe to upsert, BLND-01) | service (build script) | batch | itself, lines 70-78 (wipe to replace) | exact (in-file) |
| `tools/blender/hull_from_profile.py` (modify: first-import only, refuse not grow, GEN-03/D-07) | service (build script) | transform | itself, `need_at` / `fits` (lines 91-115) | exact (in-file) |
| `tools/blender/export_ship.py` (modify: validate, stage, allowlist export, BLND-02/05) | service (export script) | batch / file-I/O | itself, validation loop and export block (lines 185-260) | exact (in-file) |
| `tools/blender/ship.sh` (modify: `--python-exit-code 1`, new commands) | config / CLI | request-response | itself, lines 1-40 | exact (in-file) |
| `tools/blender/holo_lib.py` (modify: shared rotation and grid helpers if needed) | utility | transform | itself, lines 25-26 and 93-96 | exact (in-file) |
| `tools/blender/tests/__init__.py` (new) | config | n/a | none in repo (no Python tests under `tools/`) | no analog |
| `tools/blender/tests/fixtures/*.yaml` (new, small two-deck pair) | config (fixture) | n/a | `data/ships/cronus/deckplan.yaml`, `data/ships/cronus/model.yaml` (shape only) | role-match |
| `tools/blender/tests/test_splice.py` (new, pure) | test | transform | `core/tests/test_door_contract.py` (`SimpleTestCase`, fixture-driven) | role-match |
| `tools/blender/tests/test_validate.py` (new, pure) | test | transform | `core/tests/test_door_contract.py` | role-match |
| `tools/blender/tests/test_build_blender.py` (new, Blender-gated) | test | batch | `core/tests/test_door_contract.py` (`TestCase` with temp dir); skip gate has no analog | partial |
| `data/ships/cronus/model.yaml` (modify: unify `nacelles:`, corrected station z-values, D-07/D-08) | config | n/a | `data/ships/somnus/model.yaml` (`engines:` block) | role-match |
| `data/ships/somnus/model.yaml` (modify: `engines:` unified shape) | config | n/a | itself | exact (in-file) |
| `docs/schemas/schema-ships.md` (modify: `model.yaml` shape, CLAUDE.md Schema Sync) | docs | n/a | itself, lines 106-129 | exact (in-file) |
| `core/ship_scene.py`, `core/tests/test_model_settings.py` (modify: drop `nacelles` references, lines 157, 61, 299, 338) | service / test | transform | itself | exact (in-file) |
| `.gitignore` / `tools/blender/.gitignore` (modify: `ship.blend`, `*.blend1`) | config | n/a | `tools/blender/.gitignore` (`out/`) | exact |

## Pattern Assignments

### `tools/blender/deckplan_splice.py` (utility, transform, pure Python)

**Analog:** `core/door_contract.py`

**Imports pattern** (`core/door_contract.py` lines 21-22). Keep the module Django-free and Blender-free so it can run under plain `python3`:
```python
import logging
from typing import NamedTuple
```

**Core pattern to copy:** pure functions over plain dicts/lists, a `NamedTuple` for issues, and a single error class for failures (`core/door_contract.py` lines 35, 120):
```python
class DoorIssue(NamedTuple):
    ...

class DoorStructureError(ValueError):
    ...
```

**Span splice pattern** (verified probe P6, research "Span-based splice"). Use `yaml.compose` with `SafeLoader` and replace only the scalar's byte span. Never call `yaml.dump` or `yaml.load`:
```python
import yaml

def span(src, node):
    return src[node.start_mark.index:node.end_mark.index]

root = yaml.compose(src, Loader=yaml.SafeLoader)
x_node = poly_node.value[0].value[0]
new = src[:x_node.start_mark.index] + "99.5" + src[x_node.end_mark.index:]
```

**Atomic write pattern** (no analog in repo; use research Pattern 6): write a temp file in the same directory, then `os.replace`.

**Rules to carry over:** quantise to 3 decimals, write only values whose quantised value differs from `janus_baseline`, render only finite numbers (never copy strings from Blender into YAML).

---

### `tools/blender/deckplan_to_blend.py` (build script, batch, upsert)

**Analog:** itself. Replace the wipe at lines 70-78.

**Current wipe to remove** (lines 70-78):
```python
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
```

**Replacement pattern:** keep the `scn = bpy.data.scenes.get(SCENE_NAME)` lookup, but key every room and door by `janus_id` (`room:<id>`, `room:<id>:rect:<i>`, `door:<id>`). Create when missing, otherwise replace mesh data in place. Compare against `janus_baseline` and add hand-moved overwrites to a report (D-05). Never touch objects with `janus_type` in `hull` or `prop`.

**Multi-rect pattern to replace** (lines 200-221): drop the boolean union. Use one object per rect (research Pitfall 5). The `rect_loop` helper (lines 181-186) and `circle_loop` (lines 189-190) stay and are reused for the object outlines.

**Room mesh helper to keep:**
```python
def room_mesh(room, z0, z1, mat):
    name = f"Room_{room['id']}"
    if room['shape'] == 'polygon':
        return mesh_from(name, lambda bm: slab_bm(bm, room['polygon'], room['holes'], z0, z1), mat)
    if room['shape'] == 'circle':
        return mesh_from(name, lambda bm: slab_bm(bm, circle_loop(room['circle']), [], z0, z1), mat)
```

---

### `tools/blender/hull_from_profile.py` (build script, transform, first-import only)

**Analog:** itself.

**Remove-every-hull pattern to gate behind first import** (lines 63-72):
```python
removed = 0
for ob in list(scn.objects):
    if ob.get('janus_type') in ('hull', 'engine', 'engine_glow', 'outline') or (
            is_preview(ob) and ob.parent and ob.parent.get('janus_type') in ('hull', 'engine')):
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
```
Target: run only when no `hull:*` object exists (D-07). Hull objects are never removed by this script.

**Containment helpers to keep as the refusal rule** (lines 91-115). Reuse `need_at`, `fits` as pure functions and drop `grow`:
```python
def need_at(y_grid):
    """(half width, z_bottom, z_top) the hull needs at this grid y, or None if no floor."""
    ...

def fits(a, zb, zt, need):
    """Does a chamfered box (half width a, z zb..zt) contain the floors' bounding corners?"""
    hw, nb, nt = need
    if hw > a + 1e-6 or nb < zb - 1e-6 or nt > zt + 1e-6:
        return False
```

**Refusal pattern to replace `grow`** (lines 118-126 and the push-out at 153-171). Instead of growing, collect a deficit per deck/room and per interpolated panel, then exit 1 with the message from research Pitfall 4 (for example "deck_a/room_x sticks out 0.4 m above the hull between y=41.9 and y=49.4").

**Station loop anchor:** `st = sorted(PROF['stations'], key=lambda s: s[0])` (line 129) stays. Check interpolated panels between stations (research Pitfall 4).

---

### `tools/blender/export_ship.py` (export script, batch / file-I/O)

**Analog:** itself.

**Validation loop pattern** (lines 185-199 region). Errors accumulate into `errors` and warnings into `warnings`, and the report is written at the end:
```python
if not decks:
    errors.append('no decks (empties with janus_type=deck)')
for did, d in decks.items():
    if not any(r.get('deck_id') == did for r in rooms.values()):
        warnings.append(f'deck {did}: no rooms')
```
Add: `janus_id` presence, rotation validity via `core/deck_rotation.py`, door rules via `core/door_contract.py`, and `source_sha256` precondition (research Pattern 6).

**Door validation pattern** (lines 242-256 region) keeps the existing `door_type` and `door_status` checks against `DOOR_TYPES` and `DOOR_STATUSES`:
```python
if ob.get('door_type', 'standard') not in DOOR_TYPES:
    errors.append(f"{ob.name}: door_type {ob.get('door_type')!r} not one of {sorted(DOOR_TYPES)}")
```

**Export gate pattern to replace** (lines 291-292 and the `exportable` helper):
```python
def exportable(ob):
    return not is_preview(ob) and ob.type in ('MESH', 'EMPTY') and ob.get('janus_type')

if not errors and not CHECK_ONLY:
    ...
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_extras=True,
        export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
        export_materials='EXPORT', use_mesh_edges=True)
```
Change: `exportable` returns only `hull` and `prop` objects plus the ship root (D-02). Strip every non-allowlisted custom property on temporary copies before export, because `export_extras=True` writes all custom properties (probe P4). Write to a temp path and `os.replace` after the YAML is staged (research Pattern 6). Keep `export_yup=True` because it matches `contract.ts:7` (probe P5).

---

### `tools/blender/ship.sh` (CLI, request-response)

**Analog:** itself.

**Run wrapper to fix** (line 14). It has no exit-code flag, so a Python exception still exits 0:
```bash
run() { "$BLENDER" "$@" 2>&1 | grep -E '^(SHIP_RESULT|Error|Traceback)|Error:|^  File ' ; return "${PIPESTATUS[0]}"; }
```
Change: add `--python-exit-code 1` before the first `--python` in every call (probe P2). Keep the `PIPESTATUS` return so the grep filter does not mask failure.

**Step sequence to keep** (lines 27-40):
```bash
VITE_CJS_IGNORE_WARNING=1 node "$here/deckplan_to_json.mjs" "$slug"
run --background --factory-startup --python "$(wslpath -w "$here/deckplan_to_blend.py")" -- "$slug"

steps=()
model_yaml="$repo/data/ships/$slug/model.yaml"
if [[ -f "$model_yaml" ]] && grep -q '^hull_profile:' "$model_yaml"; then
  steps+=(--python "$(wslpath -w "$here/hull_from_profile.py")")
fi
steps+=(--python "$(wslpath -w "$here/export_ship.py")")
```

**Slug guard to add:** validate `$slug` against an existing directory under `data/ships/` before any path join (research Security table). The current `"$slug"` quoting stays.

**Blender exe default** (line 11) stays. Keep `BLENDER` as the override.

---

### `tools/blender/holo_lib.py` (utility, transform)

**Analog:** itself.

**Constants to keep** (lines 25-26): `CIRCLE_SEGS = 48` is used for the glb tessellation only. Write-back must use the exact `{cx, cy, r}`, not the 48-gon (research Pitfall 6).

**Preview and helper functions** (lines 93-96) are shared by the build and export scripts. Add the rotation and grid helpers here only if both scripts need them, and import the server rules instead of re-typing them (research "Don't Hand-Roll").

---

### `tools/blender/tests/test_splice.py` (test, pure)

**Analog:** `core/tests/test_door_contract.py`

**Test-file header pattern** (lines 1-30). A docstring names the phase and decision IDs, then imports the module under test and `os`, `tempfile`, `Path`, and `yaml`:
```python
"""
Door contract tests (Phase 37 plan 01: D-04, D-05, D-06, D-07, D-08, D-09).
...
"""
import json
import os
import tempfile
from pathlib import Path

import yaml
from django.test import SimpleTestCase, TestCase
```
For this phase use stdlib `unittest` (research A6). Name the file docstring with Phase 43 decision IDs (D-03, D-04). Load fixtures from `tools/blender/tests/fixtures/`, never from `data/ships/`.

**Golden-vector pattern:** `core/tests/test_door_contract.py` pins the rules to a JSON golden file shared with TypeScript. Reuse the same idea for `core/tests/fixtures/deck_rotation_vectors.json` and `grid_center_vectors.json` (research Validation Architecture, Parity rows).

**Test cases to write:** idempotent (no edits gives byte-identical output), quantise (3 decimals, rounding noise is not an edit), comments and key order preserved, only allowlisted spans change.

---

### `tools/blender/tests/test_validate.py` (test, pure)

**Analog:** `core/tests/test_door_contract.py` (same structure as `test_splice.py`).

**Targets:** containment deficit message (GEN-03, D-07), rotation refusal against `core/deck_rotation.py`, door rules against `core/door_contract.py` (`structural_errors`, `check_deckplan_data`). Tests call the pure functions directly and assert on the issue list, as the Django test does with `DoorIssue`.

---

### `tools/blender/tests/test_build_blender.py` (test, batch, Blender-gated)

**Analog:** `core/tests/test_door_contract.py` for the `tempfile` build pattern. No existing `skipUnless` gate in the repo; create it per research:
```python
import os
import unittest

BLENDER = os.environ.get('BLENDER', '/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe')

@unittest.skipUnless(os.path.isfile(BLENDER), 'Blender exe not found')
class BlenderBuildTests(unittest.TestCase):
    ...
```
Cases: re-import keeps hand-moved hull and prop, extras keys are a subset of the allowlist (parse the glb JSON chunk: 12-byte header plus 8-byte chunk header, probe P4), validation error gives exit 1 with no glb and no YAML, Python exception gives non-zero exit.

---

### `tools/blender/tests/fixtures/` (fixture, config)

**Analog:** `data/ships/cronus/deckplan.yaml` and `data/ships/cronus/model.yaml` for shape only. Copy the key names, not the full file. Required fields: `rooms[].id`, `rooms[].rects` (flow mappings in a block sequence), `doors[].id` and `position` (flow style `{x, y, angle}`), `hull`, `hull_profile` with `stations`. Keep it to two decks. Do not commit a `.blend`.

---

### `data/ships/cronus/model.yaml` and `data/ships/somnus/model.yaml` (config)

**Analog:** `data/ships/somnus/model.yaml` (`engines:` block, 2 entries) for the unified shape. Cronus `nacelles:` (4 entries) moves into the same list with `kind: pod` (research Open Q9, recommended). Cronus `hull_profile.stations` z-values are recomputed at full precision so the containment rule passes (research Pitfall 4, P7). Do not round to 1 decimal.

---

### `docs/schemas/schema-ships.md` (docs)

**Analog:** itself, lines 106-129 (`model.yaml` shape and `model_settings` payload). Update in the same commit as the YAML change (CLAUDE.md Schema Sync). Do not edit `janus-skills/resources/schema-*.md`.

---

### `core/ship_scene.py` and `core/tests/test_model_settings.py` (service / test)

**Analog:** itself. Remove or update `nacelles` references at `core/ship_scene.py:157` (docstring) and `core/tests/test_model_settings.py` lines 61, 299, 338 when the list is unified (research Pitfall 12). Keep `compute_grid_center` (`core/ship_scene.py` lines 77-102) unchanged. It is the shared centre rule (Phase 38 D-10).

---

### `.gitignore` entries

**Analog:** `tools/blender/.gitignore` (contains `out/` only). Add `*.blend1` and `ship.blend` patterns (research Pitfall 10 and Runtime State). `data/ships/*/ship.blend` belongs in the root `.gitignore` because the master lives under `data/`.

---

## Shared Patterns

### Validate before write (BLND-05, D-09)
**Source:** `tools/blender/export_ship.py` lines 185-199 (accumulate `errors`, `warnings`, report dict)
**Apply to:** `export_ship.py`, `hull_from_profile.py`, `deckplan_splice.py`
```python
report = {'slug': SLUG, 'decks': len(decks), 'rooms': len(rooms), 'doors': len(doors),
          'errors': errors, 'warnings': warnings}
```
Any non-empty `errors` exits 1 and writes neither `model.glb` nor any YAML.

### Exit code on every Blender call (BLND-05)
**Source:** `tools/blender/ship.sh` line 14
**Apply to:** every `run` call in `ship.sh`
```bash
"$BLENDER" --python-exit-code 1 "$@"
```
Note: the flag must precede `--python` (research Code Examples).

### Shared server rules (no re-typing)
**Source:** `core/door_contract.py` (`structural_errors`, `check_deckplan_data`), `core/deck_rotation.py` (`rotation_fault_kind`, `normalized_rotation`), `core/ship_scene.py` (`compute_grid_center`)
**Apply to:** `export_ship.py`, `deckplan_splice.py`, `hull_from_profile.py`
Import these; do not copy them into Blender code.

### Extras allowlist (D-02, public glb)
**Source:** `tools/blender/export_ship.py` lines 242-256 (door and room properties written today)
**Apply to:** the export block only. Allowlist keys: ship root `janus_format`, `slug`, `grid_center`, `rotation`, `source_sha256`; plus hull and prop objects' allowlisted keys. Enforce in code.

### Atomic write
**Source:** none in repo (no analog). Use research Pattern 6: temp file in the same directory, then `os.replace`.
**Apply to:** `deckplan_splice.py` (YAML) and `export_ship.py` (glb)

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `tools/blender/tests/__init__.py` | config | n/a | No Python tests exist under `tools/` today. Use the `core/tests/` layout as the model. |
| Blender skip gate (`skipUnless`) | test | batch | No Blender-gated test exists. Use research Validation Architecture. |
| Atomic temp-file write | utility | file-I/O | No atomic write in the repo. Use research Pattern 6. |
| Stable `janus_id` upsert | service | CRUD | No `janus_id` exists in `src`, `core` or `tools` (research Pattern 1). Keys today are `room_id` / `door_id` / `deck_id`. |

## Metadata

**Analog search scope:** `tools/blender/`, `core/door_contract.py`, `core/deck_rotation.py`, `core/ship_scene.py`, `core/tests/`, `data/ships/`
**Files scanned:** 14 tracked analogs read or grepped
**Pattern extraction date:** 2026-12-24
