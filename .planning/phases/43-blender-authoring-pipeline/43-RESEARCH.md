# Phase 43: Blender Authoring Pipeline - Research

**Researched:** 2026-12-24
**Domain:** Headless Blender 5.3 build pipeline, YAML text-splice write-back, geometry contracts shared with server and browser
**Confidence:** MEDIUM overall. Blender mechanics are HIGH (probed on the pinned 5.3.0 binary, see Verified Findings). The design choices in Open Questions are MEDIUM until the user decides them.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** YAML owns topology (rooms, doors, names, POIs); Blender owns the hand-shaped hull and props. Blender may move or reshape existing rooms/doors/hull footprint and write those values back; it never creates rooms or doors.
- **D-02:** The exported `model.glb` contains **only hull and props**. Deck plates, room slabs and door markers stay in the `.blend` (reference and write-back) and are excluded from export. This replaces the prototype behaviour (it exported every `janus_type` object). Interactive data stays out of the glb via an explicit extras allowlist. — **Reversibility:** costly — Phase 44's glb adapter is built against this.
- **D-03:** Write-back is a **host Python text splice** (no Node needed on the GM machine). Python finds each allowlisted value by stable `janus_id` and replaces only that text; never `yaml.dump`. Allowlist: `rooms[].rects/polygon/circle/holes`, `doors[].position/width`, `hull`. World-space transforms, 3-decimal quantisation. Names, descriptions, POIs, comments and key order untouched; a second export with no edits yields no diff.
- **D-04:** Splicer must be pure Python and unit-testable without Blender.
- **D-05:** On re-import **YAML wins** for rooms and doors. Re-import rebuilds them from YAML and **reports every hand-moved room/door it overwrote**. The hull and props are never touched. Objects are matched by stable `janus_id`.
- **D-06 (Claude's discretion, user delegated):** The real master lives at `data/ships/<slug>/ship.blend`, gitignored. The user's constraint: **everything in git must be able to test each feature.** So tests use small committed fixture deckplans and build `.blend` files on the fly (no committed binary `.blend`); the splicer, validator and geometry maths are tested in plain Python; Blender-dependent tests are gated and skipped when Blender is absent (it is not installed in WSL; the prototype calls the Windows `blender.exe`). The dev data dir is dev-only; the deployed data dir is fresh. Committed `model.glb` files are prototype output to regenerate, not a contract.
- **D-07:** A `hull_profile` too small to wrap its floors is **refused**: non-zero exit, message naming the deck/room and by how much it sticks out, nothing written. Fix cronus's `model.yaml` if it relies on growth. `hull_profile` is a first-import starter block only; after hand-shaping, the `.blend` is the source for the hull mesh.
- **D-08:** Blender applies the contract's ship-root `rotation` rule (Phase 38 D-01/D-03). Unify `engines:` and `nacelles:`. GEN-03 (profile hull and nacelles built by Blender) lives here.
- **D-09:** Any validation error exits non-zero with a clear message and writes neither `model.glb` nor any YAML (BLND-05). `--python-exit-code 1` behaviour in Blender 5.x is only medium-confidence: start with a test-export spike.

### Claude's Discretion

- Command surface and naming (evolution of `ship.sh`), Blender exe discovery, geometry stamp format, how props are identified in the `.blend`.

### Deferred Ideas (OUT OF SCOPE)

- Creating/reshaping room topology in Blender (BLND-F1) — decks authored in Blender are not supported this phase.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BLND-01 | Import a deckplan into `ship.blend`; re-import later without losing the hand-edited hull or props | Upsert import keyed by `janus_id` instead of the prototype's scene wipe (Pattern 2, Pitfall 3). Prototype wipe at `deckplan_to_blend.py:70-78`. |
| BLND-02 | Export produces `model.glb` and writes room/door/hull geometry back to `deckplan.yaml`, leaving names, descriptions, POIs and comments untouched | Text splice verified on a copy of cronus (Verified P6). Baseline snapshot so unedited values are never rewritten (Pattern 3). |
| BLND-05 | A Blender build with validation errors fails loudly and writes nothing | `--python-exit-code 1` verified (P2). `ship.sh` passes no such flag (`ship.sh:30`), so today a Python exception exits 0. |
| GEN-03 | Profile hull and nacelles built by Blender from `hull_profile` / `nacelles` | `hull_from_profile.py` exists but grows the hull instead of refusing (`hull_from_profile.py:118-126`). Cronus relies on growth at 7 stations (P7). |
</phase_requirements>

## Summary

The prototype is further along than the phase wording suggests. `tools/blender/` already holds `deckplan_to_json.mjs`, `deckplan_to_blend.py`, `hull_from_profile.py`, `export_ship.py`, `holo_lib.py` and `ship.sh`. The `feat/somnus-3d-model` ref named in the task does not resolve locally or on `origin`. Its commits are ancestors of the current branch, with the latest `tools/blender` change at `b7c6fa1`. The gap is not the pipeline shape. It is four behaviours that contradict the phase: the scene is wiped on every build (`deckplan_to_blend.py:70-78`), the hull is deleted and rebuilt on every build (`hull_from_profile.py:63-72`), a too-small profile is silently grown (`hull_from_profile.py:118-126`, `153-171`), and nothing passes `--python-exit-code` (`ship.sh:30`), so a Python exception still exits 0.

Probes on the pinned Blender 5.3.0 binary settle the medium-confidence items in CONTEXT. `--python-exit-code 1` works and `sys.exit` propagates. The glTF exporter writes every custom property into the extras, so the allowlist has to be enforced by the script. `export_yup` maps Blender (x, y, z) to glTF (x, z, -y), which matches the browser contract. PyYAML's composed nodes carry character spans, so a splicer can change one scalar and leave the rest of the file byte-identical. Blender 5.3.0 is installed on this machine at the path `ship.sh` uses, so the Blender-gated tests can run here even though CONTEXT says Blender is absent from WSL.

Several decisions cannot be made from the code alone and are listed under Open Questions. The most consequential is that the import step still needs Node (`deckplan_to_json.mjs` loads Vite and the app's normalizers), and D-03 only removes Node from write-back. Others: whether the glb carries rotation as data (`contract.ts:8` says it should, unbaked), what the hull write-back maps to, how multi-rect rooms and circles round-trip, and what "too small" means for a `hull_profile`.

**Primary recommendation:** Build import as an upsert keyed by `janus_id`. Build export as validate, then stage (splice in memory, export glb to a temp path), then atomically replace the YAML and the glb. Snapshot a baseline per owned object so unedited values are never rewritten. Run every Blender call with `--python-exit-code 1`, and enforce the extras allowlist in the script, not by convention.

## Project Constraints (from CLAUDE.md)

- **Schema Sync:** changing YAML shape under `data/ships/**` requires updating `docs/schemas/schema-ships.md` in the same commit. Unifying `engines:` and `nacelles:` is such a change. Do not edit `janus-skills/resources/schema-*.md` directly.
- **Linting:** CLAUDE.md names Ruff for Python. No ruff config exists at the repo root (`ruff.toml`, `.ruff.toml` and `pyproject.toml` are all absent), so do not assume a configured rule set.
- **Persona:** create reusable functions and avoid duplication. This applies to the grid-centre and rotation rules, which already exist server-side and must not be re-typed.
- **Mothership guidelines:** players are read-only. The glb is publicly fetchable (see Pitfall 2), so extras are a player-visible surface.
- **Phone-size checks** are not required for this phase (CLAUDE.md).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Read YAML and normalise doors/hulls for import | Node step (`deckplan_to_json.mjs`) | Blender build | Reuses the app's `normalizeDoorsLenient` and `normalizeHull` so Blender matches the 2D map. Python equivalents do not exist (Open Q1). |
| Upsert rooms/doors from YAML; keep hull and props | Blender (bpy) | none | The `.blend` is the master for hull and props (D-07). |
| Validate before any write (BLND-05) | Blender export step | host Python validators | `export_ship.py` already exits 1 on errors. Door structure has a pure Python rule set (`core/door_contract.py`). |
| Text splice of allowlisted YAML values | Host Python (pure) | none | D-03/D-04. Must not need Node or Blender. |
| Ship-root rotation rule | Browser and server contract (`contract.ts`, `core/deck_rotation.py`) | Blender reads degrees and refuses mixed rotations | Phase 38 D-01/D-03 and `contract.ts:8`. |
| Ship centre `grid_center` | Server (`core/ship_scene.py` `compute_grid_center`) | Blender root property | Phase 38 D-10. One centre for every viewer. |
| glb extras allowlist (public file) | Blender exporter | Phase 44 consumer | D-02. Anything not allowlisted is public. |

## Verified Findings (probe log)

All probes ran in this session. Blender runs were launched from WSL against `/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe`. Scratch scripts and outputs live under the session scratchpad, not the repo.

| # | Question | Probe | Result |
|---|----------|-------|--------|
| P1 | Blender version and bundled Python | `blender.exe --version`; `--python-expr` printing `sys.version`, `find_spec('yaml')`, `find_spec('mathutils')` | Blender 5.3.0 (build date 2026-11-10). Bundled Python 3.13.13. `yaml` module **absent**. `mathutils` present. |
| P2 | Exit codes on Python failure | (a) `--python raise.py`, no flag; (b) same with `--python-exit-code 1`; (c) `--python` script calling `sys.exit(1)`; (d) `--python-expr` raising, no flag | (a) exit **0** with the traceback printed. (b) exit **1**. (c) exit **1**. (d) exit **0**. |
| P3 | Exporter parameters used by `export_ship.py` | `bpy.ops.export_scene.gltf.get_rna_type().properties.keys()` | All 11 present: `filepath, export_format, use_selection, use_active_scene, export_extras, export_yup, export_apply, export_cameras, export_lights, export_materials, use_mesh_edges`. |
| P4 | Selection and extras behaviour | Three-object scene, select two, export with `export_extras=True` | Unselected object **absent** from the glb. Every custom property on an exported object is written to `extras`, including a GM-only note. No external buffer `uri`. No `extensionsUsed`. |
| P5 | Axis mapping for the browser contract | One cube at Blender (1, 2, 3), `export_yup=True` | glTF node translation **[1, 3, -2]**. With Blender `X = x - cx`, `Y = cy - y`, this gives glTF `X = x - cx`, `Y = height`, `Z = y - cy`, matching `contract.ts:7`. |
| P6 | Text-splice spans | `yaml.compose` (SafeLoader) on a scratch copy of `data/ships/cronus/deckplan.yaml`; replace one scalar | Node start and end indices recovered. Replacing `21` with `99.5` changed **exactly one line** (one `-`, one `+`) and the file re-parses. Door `position` is flow style `{x: 26, y: 32, angle: 0}`. Room `rects` are flow mappings inside a block sequence. Room `polygon` is a block sequence. |
| P7 | Does cronus rely on hull growth? | Ran `hull_from_profile.py` (unchanged) on a copy of `tools/blender/out/cronus.blend`; compared emitted stations with `model.yaml` | **7 of 15 stations** change their z-range. y=3.0 (z_bottom 6.6 to 6.1, z_top 7.6 to 9.7); y=41.9 (z_bottom 0.1 to -0.2); y=49.4 (0.9 to -1.1); y=62.6 (0.9 to -0.9); y=81.5 (z_top 12.3 to 13.2); y=92.8 (z_top 10.9 to 13.4); y=109.8 (z_top 10.9 to 11.0). The script rounds to one decimal, so the exact corrected values must be recomputed at full precision. |
| P8 | Django test runner works from the venv | `.venv/bin/python manage.py test core.tests.test_door_contract -v 0` | "Ran 60 tests ... OK". |

Cleanup: an exploratory export left a stray `spike.glb` in the repo root. It was deleted. The repo has no other changes from this research.

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Blender | 5.3.0 (dev pin) | `bpy` build and glTF export | The prototype target. Probed (P1-P5). |
| `bpy`, `bmesh`, `mathutils` | bundled with 5.3.0 (Python 3.13.13) | Scene build and geometry | Only Python available inside Blender. No PyYAML (P1). |
| `bpy.ops.export_scene.gltf` | 5.3.0 | `model.glb` | Parameter names verified (P3). |
| PyYAML | 6.0.3 on host (P6); already a Python dependency (CONTEXT code_context) | Splicer parse via `yaml.compose` node marks | Node spans verified (P6). The host Python already has it. |
| `hashlib` (stdlib) | n/a | `source_sha256` stamp and write-back precondition | Standard library. Not verified beyond use. |
| Node + Vite + `yaml` | Node v24.19.0 on this machine; `"yaml": "^2.9.0"` and `"vite": "^5.4.21"` in `package.json` devDependencies | Existing import step, `deckplan_to_json.mjs` | Still needed for import (Open Q1). |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Python text splice (D-03) | Node `yaml` CST patch | Needs Node on the GM machine. D-03 chose Python. |
| Node-span splice via `yaml.compose` marks | Regex on the text | Breaks on flow versus block style and on quoted scalars. Not recommended. |
| Hand-written YAML writer | `yaml.dump` | Forbidden by D-03. Drops comments and reorders keys. |
| Blender 5.x `--python-exit-code 1` | Checking `SHIP_RESULT` in stdout only | Works only if the script prints on every path. The exit code is the reliable signal. |

**Installation:** none. This phase adds no external packages.

**Version verification:** Blender 5.3.0 verified by `--version` (P1). PyYAML 6.0.3 verified by import on the host. Node v24.19.0 from `node` on PATH.

## Package Legitimacy Audit

This phase installs no external packages. PyYAML (Python) and `yaml` (npm devDependency) are already in the project. No registry gate is required. If the planner adds a package, run `gsd-tools query package-legitimacy check` before listing it.

## Architecture Patterns

### System Architecture

```
data/ships/<slug>/deckplan.yaml  +  model.yaml
        |  import: deckplan_to_json.mjs (Node + Vite SSR) -> out/<slug>.json
        v
ship.blend  <- upsert by janus_id: rooms/doors rebuilt from YAML (YAML wins, report overwrites)
        |                          hull and props never touched; hull built once from hull_profile
        |  GM hand-edits: hull shape, props, room/door moves
        v
export:  refuse if sha(deckplan.yaml) != recorded  ->  validate (any error: exit 1, nothing written)
        |  diff each owned object against its baseline  ->  splice plan (allowlisted spans only)
        v
host Python splicer: render new YAML bytes in memory, write temp, os.replace  -> deckplan.yaml
        v
glb export (extras allowlist, source_sha256 stamp, rotation as data) -> temp -> os.replace -> model.glb
```

### Recommended Project Structure

```
tools/blender/
  ship.sh                  # build/check/export entry point (command surface is discretionary)
  deckplan_to_json.mjs     # import step (Node) - kept for now (Open Q1)
  deckplan_to_blend.py     # upsert import into ship.blend (no wipe)
  hull_from_profile.py     # first-import starter hull + nacelles; refuses instead of growing
  export_ship.py           # validate, stage, export glb (allowlist), stamp
  holo_lib.py              # shared conventions, materials, preview
  splice/ or deckplan_splice.py   # PURE PYTHON: plan + splice + atomic write (D-04)
  tests/
    fixtures/              # small committed deckplan.yaml + model.yaml pairs (no committed .blend)
    test_splice.py         # pure, no Blender
    test_validate.py       # pure, no Blender (hull containment, rotation, door rules)
    test_build_blender.py  # Blender-gated (skip when exe absent)
```

Naming of the splicer module and the tests folder is discretionary. Keep the splicer importable without Blender (D-04).

### Pattern 1: `janus_id` on every owned object

- **Value:** the YAML `id` for rooms, doors and decks. Rooms and doors already carry a required `id` (`data/ships/cronus/deckplan.yaml` door entries carry `id: muthur_door_0`, verified P6).
- **Hull polygons:** per polygon, `hull:shared:<i>` for the top-level hull and `hull:<deck_id>:<i>` for deck hull additions. A per-polygon id is needed because `DeckFloor` merges shared and deck polygons (`deckplan_to_blend.py:296-297`).
- **Multi-rect rooms:** one object per rect, `room:<room_id>:rect:<i>` (Open Q3).
- **Props:** `prop:<id>` (new; discretionary per CONTEXT).
- **Matching key:** `janus_id` is the match key everywhere. The prototype keys on `room_id`, `door_id`, `deck_id` custom properties, and on object names in `export_ship.py` (`ob.name` in errors only). No `janus_id` exists in `src`, `core` or `tools` today (grep returned zero files). The PITFALLS research says to refuse write-back for any object without one (Pitfall 5).

### Pattern 2: Upsert import, never wipe

The prototype deletes every object in the ship scene before rebuilding (`deckplan_to_blend.py:72-76`):

```python
    for ob in list(scn.objects):
        data = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
```

Replace with a keyed upsert:
- Rooms and doors: find by `janus_id`. Create if missing, otherwise replace mesh data in place, keeping the object name and identity. Remove only when the id has left the YAML, and report the removal.
- Before overwriting a room or door, compare its current canonical values with its baseline. If they differ, the GM hand-moved it: add it to the overwrite report (D-05).
- Hull and props: never removed or rebuilt by import.
- `hull_from_profile` runs only when no `hull:*` object exists (first import), because D-07 makes `hull_profile` a starter block only. The current script removes every hull object unconditionally (`hull_from_profile.py:65-72`).

### Pattern 3: Baseline snapshot for diffing

Write-back and re-import both need to know what the YAML said last time. Store the canonical values on each owned object as a JSON custom property (`janus_baseline`) and the YAML fingerprint on the ship root (`janus_source_sha256`):

- Baselines must come from the **raw authored YAML numbers**, not from the normalised JSON. The normalisers do not round or snap door or hull values in the paths read (`doorNormalizer.ts` has only key-building `toFixed`, `hullNormalizer.ts` has no rounding), but raw values are the safer contract.
- Export writes a field only if its 3-decimal value differs from the baseline. No edits means no splice, so the file stays byte-identical. This is the mechanism behind "a second export with no edits yields no diff" (criterion 2).
- A rounding-noise change (for example `24.0` to `24.0004`) quantises to the same 3-decimal value and is not an edit.

### Pattern 4: Rotation stays out of geometry

`contract.ts` says it directly: "Rotation is never baked into vertices: the model carries rotation degrees and the ship root rotates once." Recommended reading of D-08 ("Blender applies the contract's ship-root rotation rule"):

- The ship root carries `rotation` (degrees, from the validated deckplan) as a custom property and as a glb root extra.
- The root object stays unrotated, so Blender world coordinates equal grid coordinates. The baseline, splice and grid-centre logic then need no inverse rotation.
- Mixed or invalid rotations are refused by the same rule as the server (`core/deck_rotation.py`, golden `core/tests/fixtures/deck_rotation_vectors.json`).
- If the planner instead rotates the Blender root, every write-back must un-rotate first. Open Q2 records this as a choice.

### Pattern 5: Explicit extras allowlist, enforced by the script

P4 showed that every custom property on an exported object becomes extras, including `gm_note`. The glb is public (PITFALLS Pitfall 2). The allowlist must therefore be enforced in code:

- Before export, hide or strip any custom property not in the allowlist, or export a temporary copy carrying only allowlisted properties, then delete the copies.
- Export only hull and prop objects plus the ship root (D-02). Doors, rooms, deck floors and deck empties are excluded, which removes `door_status`, `door_type`, `rooms`, `room_id`, `outline` and `floor_z` from the public file.
- The ship root's `decks` list (deck ids, including any hidden decks) is a leak candidate. Recommend not exporting it unless Phase 44 needs it (Open Q8).
- Add a test that parses the glb JSON chunk and asserts every extras key is on the allowlist (PITFALLS Pitfall 2). P4 shows the JSON chunk parses with the standard 12-byte header plus an 8-byte chunk header.

### Pattern 6: Stage, then commit

Export must satisfy D-09 ("writes neither model.glb nor any YAML") and must not leave the YAML and glb disagreeing:

1. Refuse if `sha256(deckplan.yaml)` differs from `janus_source_sha256` (someone edited the YAML since import). Report a conflict. Write nothing (PITFALLS Pitfall 6).
2. Validate everything: ids unique, `janus_id` present, rotation valid, door rules, hull containment (see Pitfall 4), `grid_center` present. Any error: exit 1, nothing written.
3. Build the splice plan and render the new YAML bytes in memory. Compute the new hash.
4. Export the glb to a temp path with `source_sha256` set to the new YAML hash. Any failure: exit 1, no YAML written.
5. `os.replace` the YAML temp file over the target, then `os.replace` the glb temp file. Update `janus_source_sha256` and save the `.blend`.

If the process dies between steps 5a and 5b, the glb is stale against the YAML, which the Phase 44 stale warning (BLND-04) will catch by hash. If it dies before 5a, nothing changed.

### Anti-Patterns to Avoid

- **Scene wipe on rebuild:** `deckplan_to_blend.py:70-78` destroys hand-shaped hulls and placed props. Replace with upsert (Pattern 2).
- **Hull regenerated on every build:** `hull_from_profile.py:65-72` deletes hull objects unconditionally. Make it first-import only.
- **Growing a too-small hull:** `grow()` (`hull_from_profile.py:118-126`) and the step-3 push-out (`hull_from_profile.py:153-171`) silently change the authored hull. D-07 forbids this.
- **Relying on exit codes without the flag:** `ship.sh:30` passes no `--python-exit-code`. P2 shows exit 0 on a Python exception.
- **Key by object name:** names change on rename and gain `.001` on duplicate (PITFALLS Pitfall 5). Key by `janus_id`.
- **Writing a stamp into `deckplan.yaml`:** a new `model:` block adds keys to the YAML diff, which breaks "a diff shows only geometry values changed". Put the stamp in the glb extras and the `.blend` (Pattern 6).
- **`yaml.dump` anywhere in write-back:** forbidden (D-03).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Locating a value in YAML text | Regex over the file | `yaml.compose` (SafeLoader) node `start_mark.index` and `end_mark.index` (P6) | Works on flow and block style and quoted scalars. |
| Door structure validation | A new Python door checker | `core/door_contract.py`: `structural_errors(decks)` and `check_deckplan_data(data)`, pure Python, Django-free imports (`import logging`, `from typing import NamedTuple`) | Same rules as the save path and the server. Pinned by `core/tests/test_door_contract.py` (60 tests, P8). |
| Door wall snapping | New geometry | `core/door_geometry.py` `snap_to_wall(x, y, wall)` (line 493, grep). It is a Django-free port of the relational door geometry | Reuse. It is not the lenient fixed-position normaliser (Pitfall 9). |
| Deck rotation validity | New rotation checks | `core/deck_rotation.py` `rotation_fault_kind` and `normalized_rotation`, with `core/tests/fixtures/deck_rotation_vectors.json` | One definition, shared with the server. |
| Ship centre | Re-deriving the bounds | `core/ship_scene.py` `compute_grid_center` (lines 77-102) and `core/tests/fixtures/grid_center_vectors.json` | Phase 38 D-10. Blender's `grid_center` must match the server. |
| Atomic file write | Direct overwrite | Write to a temp file in the same directory, then `os.replace` | Atomic on the same filesystem. Prevents torn writes (PITFALLS Pitfall 6). |
| glTF custom export | A bespoke writer | `bpy.ops.export_scene.gltf` with `use_selection=True` and a stripped property set (Pattern 5) | Verified parameters (P3). |

**Key insight:** the server already owns the door, rotation and centre rules in pure Python. The Blender side should import or pin those rules, not re-implement them, so drift is caught by the existing golden files.

## Common Pitfalls

### Pitfall 1: Silent success on a Python exception

**What goes wrong:** `ship.sh` runs Blender with `--python` scripts and no `--python-exit-code`. An uncaught exception prints a traceback and exits 0. `run()` then reports success and the previous `model.glb` stays in place, looking fresh.

**Evidence:** P2(a) exit 0 with traceback; `ship.sh:14` `run()` and `ship.sh:30`.

**How to avoid:** Pass `--python-exit-code 1` on every Blender invocation (P2(b) exit 1). Check the glb mtime or hash after export. Keep `SHIP_RESULT` as a secondary signal only.

### Pitfall 2: The public glb leaks GM data through extras

**What goes wrong:** `export_extras=True` writes every custom property into the public file (P4). The current exporter also writes `door_status`, `door_type`, `rooms`, `room_id`, `outline` and deck ids.

**Why it matters:** `/data/` serves `.glb` files without login (`PITFALLS.md` Pitfall 2, CITED). Any extras key not on the allowlist is public.

**How to avoid:** Pattern 5. Add a test that parses the glb JSON chunk and asserts the extras keys.

### Pitfall 3: The scene wipe destroys hand work

**What goes wrong:** `deckplan_to_blend.py:70-78` removes every object and unlinks child collections on every build. A hand-shaped hull or placed prop disappears.

**How to avoid:** Upsert by `janus_id` (Pattern 2). The phase success criterion 1 is exactly this failure.

### Pitfall 4: The hull grows silently, and the grow rule is not "too small"

**What goes wrong:** `grow()` and the step-3 push-out change authored values, so the glb can differ from `model.yaml` with no error (P7 shows 7 stations change on cronus today).

**What "too small" must mean (decision needed, recommended below):** An unforced station's half-width is derived from the floors, so it cannot be "too small" by the author. The authored inputs that can be too small are:

- the station's `z_bottom` and `z_top` against the floors it spans, and
- a forced half-width (the optional 4th element of a station).

Panels between stations are linear interpolations, so the containment must also be checked between stations, not only at them.

**Recommended rule:** derive unforced widths from floors as today, but remove the z-range growth and the step-3 push-out. Check authored z-ranges, forced widths and every sampled interpolated panel against the floors (`need_at` / `fits` logic, `hull_from_profile.py:91-115`, can be reused as a pure function). On failure, exit 1 with the deck id, room id and the deficit in metres, for example "deck_a/room_x sticks out 0.4 m above the hull between y=41.9 and y=49.4". The GM then adds a station. Fix cronus's `model.yaml` by writing the corrected z-values (recomputed at full precision, not the 1-decimal values from P7).

**Warning sign:** the emitted `hull` stations in `SHIP_RESULT` differ from the authored stations (P7 shows this today).

### Pitfall 5: Multi-rect rooms cannot round-trip from a union

**What goes wrong:** `deckplan_to_blend.py:200-221` boolean-unions a room's rects into one mesh. The rect decomposition is lost, so `rooms[].rects` cannot be recovered from the mesh.

**Recommendation:** one object per rect (`room:<id>:rect:<i>`), with no boolean union. Rooms are not exported in the glb (D-02), so seams in the preview are cosmetic and cost nothing. A rect object may be translated and scaled, which writes back `x`, `y`, `w`, `h`. Reshaping it into a non-rect outline is a validation error, and the GM must convert the room to `polygon` in YAML deliberately.

### Pitfall 6: Circles and chamfered rects are not polygons

**What goes wrong:** a circle room is tessellated to 48 segments (`holo_lib.py:26` `CIRCLE_SEGS = 48`). A 48-gon cannot be written back as `{cx, cy, r}` exactly, and a second export would show a diff.

**Recommendation:** write back a circle only as a uniform translate and scale of its baseline (exact `cx`, `cy`, `r`). Any other reshape is a validation error naming the room. The same applies to chamfered rects (`rect_loop`, `deckplan_to_blend.py:181-186`), which have 8 corners.

### Pitfall 7: The hull write-back has no single target

**What goes wrong:** `DeckFloor` merges the shared and per-deck hull polygons (`deckplan_to_blend.py:296-297`). The write-back allowlist names `hull` but not which YAML block (top-level `hull:` or `decks[].hull:`) receives a change. After hand-shaping, the 3D hull's footprint no longer equals the 2D polygon, because `hull_from_profile` builds chamfered box sections.

**Recommendation:** the write-back target for `hull` is the **deck floor plate outline** (what `export_ship.py` already reads as the deck's 2D hull, `export_ship.py:192-199`). Each polygon carries its `janus_id` (`hull:shared:<i>` or `hull:<deck>:<i>`), so the splicer writes it into the right block. The 3D hull's shape is never written back. This is Open Q5.

### Pitfall 8: Rotation is ignored today

**What goes wrong:** the prototype does not read `rotation` at all. The browser applies it at the ship root (`contract.ts:8`), so a Blender-built glb with a rotated ship would be wrong if the rule were applied twice or not at all.

**How to avoid:** Pattern 4. Refuse mixed rotations with the server rule (`core/deck_rotation.py`). Put `rotation` in the root extras. Test against `core/tests/fixtures/deck_rotation_vectors.json`.

### Pitfall 9: Door write-back can create doors the 2D map drops

**What goes wrong:** the 2D map and the import drop an off-wall or overlapping fixed door through the TypeScript lenient normaliser (`deckplan_to_json.mjs:97` calls `normalizeDoorsLenient`; the normaliser file is 791 lines). Python has `snap_to_wall` (`core/door_geometry.py:493`) but **no port of the lenient drop rule**. A door moved off its wall in Blender would be written to YAML and silently dropped by the map.

**How to avoid:** validate moved doors before the splice. Either port the wall and overlap rule to Python (scope call, Open Q1-adjacent) or refuse any door whose written position is off its wall, using `snap_to_wall` as the test. Do not rely on the import step to catch it, because the export does not run Node.

### Pitfall 10: Blender writes `.blend1` backups and opens embedded scripts

**What goes wrong:** Blender saves `.blend1` backups next to the file. `out/cronus.blend1` already exists (`ls` output). The root `.gitignore` has no `blend` pattern (grep returned no match), and `tools/blender/.gitignore` contains only `out/`. Separately, a `.blend` can carry Python that runs on open.

**How to avoid:** add `data/ships/*/ship.blend`, `data/ships/*/*.blend1` and `tools/blender/out/*.blend1` to `.gitignore`. Open the master with `--disable-autoexec` (or `-Y`, which P2's help output lists as "-Y or --disable-autoexec"). PITFALLS Pitfall 9 covers the embedded-script risk.

### Pitfall 11: Write-back races the GM editor

**What goes wrong:** the GM can edit `deckplan.yaml` in the editor, console or MCP while an export runs. The later write silently wins (PITFALLS Pitfall 6).

**How to avoid:** the sha256 precondition in Pattern 6, step 1. The write is atomic (`os.replace`).

### Pitfall 12: `nacelles` and `engines` are separate shapes

**What goes wrong:** `nacelles` (box prisms, `{name, x, y0, y1, z, r, ring?}`) and `engines` (cylinders, `{name, x, y, z, radius, length, nozzle_y}`) are read by different code paths (`hull_from_profile.py:226` and `deckplan_to_blend.py:260`). Both are Blender-only.

**References to update when unifying:** `docs/schemas/schema-ships.md:123-124` and `:127`; `core/ship_scene.py:157` (docstring listing the Blender-only fields); `core/tests/test_model_settings.py:61`, `:299`, `:338`; `tools/blender/README.md:31`, `:44`; `data/ships/cronus/model.yaml` (`nacelles:` block, 4 entries); `data/ships/somnus/model.yaml` (`engines:` block, 2 entries).

## Code Examples

### Exit-code behaviour (verified P2)

```bash
B="/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
"$B" --background --factory-startup --python raise_script.py                 # exit 0  (traceback printed)
"$B" --background --factory-startup --python-exit-code 1 --python raise_script.py   # exit 1
```

`raise_script.py` contained `raise RuntimeError("PROBE_RAISE")`. The flag must precede `--python`.

### Span-based splice (verified P6)

```python
import yaml

def span(src, node):
    return src[node.start_mark.index:node.end_mark.index]

root = yaml.compose(src, Loader=yaml.SafeLoader)          # never yaml.load / yaml.dump
x_node = poly_node.value[0].value[0]                      # first x of a polygon
new = src[:x_node.start_mark.index] + "99.5" + src[x_node.end_mark.index:]
# only the line containing that scalar changes; the rest is byte-identical
```

Verified output: `PROBE_REPLACED_SCALAR '21'`, `PROBE_DIFF_LINES 2 ['-    - [21, 4]', '+    - [99.5, 4]']`, `PROBE_REPARSE_X [99.5, 4]`.

### Axis mapping (verified P5)

```
Blender location (1.0, 2.0, 3.0)  ->  glTF translation [1, 3, -2]   (export_yup=True)
Contract world X = x - cx, world Y = height, world Z = y - cy        (contract.ts:7)
Blender X = x - cx, Blender Y = cy - y  =>  glTF Z = -Blender Y = y - cy   consistent
```

### Shared ship centre (existing, reuse)

```python
# core/ship_scene.py:101-102 - the Blender grid_center must equal this for every golden case
center = [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2]
return center if all(math.isfinite(v) for v in center) else None
```

## State of the Art (prototype versus target)

| Prototype behaviour | Target behaviour | Where |
|---------------------|------------------|-------|
| Wipe scene on every build | Upsert by `janus_id` | `deckplan_to_blend.py:70-78` |
| Regenerate hull on every build | First-import starter only | `hull_from_profile.py:63-72` |
| Grow a too-small profile | Refuse with deficit | `hull_from_profile.py:118-126, 153-171` |
| No exit flag | `--python-exit-code 1` on every call | `ship.sh:14, 30` |
| Export every `janus_type` object with every custom property | Hull and props only; allowlisted extras | `export_ship.py:242-243, 251-256` |
| No rotation handling | Rotation as root data; refuse mixed | `contract.ts:8`; `core/deck_rotation.py` |
| `room_id`/`door_id`/`deck_id` keys | `janus_id` match key | Pattern 1 |
| `engines:` and `nacelles:` | One unified list | Pitfall 12 |
| Node for every step | Node for import only (Open Q1); none for write-back | D-03 |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Exporter parameter names and exit behaviour hold on Blender versions other than 5.3.0 (GM machines may run 4.x). P1-P4 cover 5.3.0 only. | Standard Stack; Pitfall 1 | `--python-exit-code` or export kwargs fail on a GM's Blender. Mitigate with a version gate (PITFALLS Pitfall 8). |
| A2 | `hashlib` sha256 is fit for the stamp and precondition. | Standard Stack | Low. Integrity only, not secrecy. |
| A3 | The "too small" rule in Pitfall 4 (authored z-range, forced width, interpolated panels) is what D-07 intends. | Pitfall 4 | If the user means something else, the refusal messages and cronus fix change. Confirm in discuss-phase. |
| A4 | `core/door_geometry.snap_to_wall` is sufficient as the wall test for a moved door (no lenient drop port). | Pitfall 9 | A door could pass the splicer and still be dropped by the 2D map. |
| A5 | Blender `bpy.data.libraries.write` (prototype) versus `save_as_mainfile` for the `ship.blend` master is not yet tested for upsert. | Pattern 2 | Upsert may lose data on save. Test in Wave 0. |
| A6 | `python3 -m unittest discover -s tools/blender/tests` runs the pure tests without Django. | Validation Architecture | Low. Test in Wave 0. |
| A7 | Axis mapping holds for rotated objects and doors (only translation was probed). | Pattern 4; Pitfall 8 | Door angles could be mirrored. Probe door rotation in Wave 0. |
| A8 | Blender root extras `rotation` and `source_sha256` survive `export_extras` with the allowlist. | Pattern 5 | Stamp missing from the glb. P4 showed root extras survive. |
| A9 | Engines and nacelles can be unified into one list without losing `ring` or the cylinder fields. | Pitfall 12 | Schema shape choice; needs user sign-off (Open Q9). |
| A10 | Phase 46 will ship the splicer and its `core` imports to GM machines. | Open Q6 | Pure splicer imports `core.door_contract`, which will need packaging. |

## Open Questions

1. **Does a GM machine still need Node for import?**
   - What we know: `deckplan_to_json.mjs` loads Vite's SSR loader and the app's `doorNormalizer.ts` (791 lines), `doorValidator.ts` (119 lines) and `hullNormalizer.ts` (154 lines) (`deckplan_to_json.mjs:59-61`). `door_geometry.py` says it exists so the converter can run "without Node (the app image holds no Node)", but it is a port of the **relational** rules only.
   - What's unclear: D-03 removes Node from write-back. CONTEXT's note says the write-back choice "decides whether GM machines need Node", but the prototype import needs Node too.
   - Recommendation: **keep Node for import in this phase**, document it as a Phase 46 blocker, and make the planner say so explicitly. A Python port of the lenient door and hull rules is a separate, larger task. The user should confirm.

2. **Is the glb rotated or unrotated?**
   - Recommendation: unrotated geometry plus a `rotation` degrees extra on the ship root (Pattern 4), following `contract.ts:8`. Confirm before Phase 44 is planned, because the glb adapter reads it.

3. **Multi-rect rooms: per-rect objects or union?**
   - Recommendation: per-rect objects, no union in the `.blend` (Pitfall 5). Confirm.

4. **Circle and chamfered-rect write-back: uniform transform only, or convert?**
   - Recommendation: uniform translate and scale only; other reshapes refused (Pitfall 6). Confirm.

5. **What does `hull` write back to?**
   - Recommendation: the deck floor plate outline, per polygon, with `janus_id`. The 3D hull's shape is never written back (Pitfall 7). Confirm.

6. **Which Python does the splicer import?**
   - The splicer should import `core.door_contract` and `core.deck_rotation` (pure) for validation, so it can run on the repo's Python. Phase 46 must decide how janus-skills gets them. Record this for Phase 46.

7. **Props: how are they identified?**
   - Recommendation: `janus_type = "prop"` plus `janus_id = "prop:<id>"`. Untagged mesh objects found at export are a **warning**, not an error, and are excluded from the glb. Discretionary per CONTEXT. Props are never written to YAML this phase (Phase 45 owns prop storage per STATE.md).

8. **Which ship-root extras are exported?**
   - Recommendation: `janus_format`, `slug`, `grid_center`, `rotation`, `source_sha256`. Exclude `decks` (deck ids can include hidden decks, Pitfall 2) unless Phase 44 needs deck order.

9. **Engines and nacelles unified shape.**
   - Options: one list whose entries take either the cylinder fields or the box fields with a `kind`, or box-only with `engines` as the name. Recommend one list named `engines` with a required `kind: cylinder | pod`. Confirm.

10. **Stamp location.**
    - Resolved by recommendation: `source_sha256` in glb root extras and the `.blend`, never in `deckplan.yaml` (criterion 2). Discretionary per CONTEXT.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Blender 5.3.0 | Build, export, Blender-gated tests | Yes, at `/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe` | 5.3.0 (P1) | `BLENDER` env override (already in `ship.sh:13`) |
| Blender on other OS / versions | GM machines (Phase 46) | Not tested | n/a | Version gate; **[ASSUMED]** behaviour (A1) |
| Python 3 (host) | Splicer, tests | Yes | 3.14.4 | none needed |
| PyYAML | Splicer parse | Yes | 6.0.3 (P6) | none needed |
| Project venv (`.venv`) | Django tests | Yes | runs `manage.py test` (P8) | none |
| Node | Import step (`deckplan_to_json.mjs`) | Yes | v24.19.0 | none this phase (Open Q1) |
| `yaml` npm package | Import step | Yes | `^2.9.0` devDependency | none |
| `pytest` (system Python) | Not needed | No | n/a | Django / `unittest` runner |

**Missing dependencies with no fallback:** none for this phase.

**Missing dependencies with fallback:** none. Blender-gated tests should skip (not fail) when `BLENDER` is not an existing file.

## Runtime State Inventory

This phase reworks the prototype scripts and changes a YAML shape, so all five categories are answered.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | No database rows. `tools/blender/out/*.blend` and `*.blend1` (`cronus`, `demeter`, `patrol_gunboat`, `somnus`) are build products. No `ship.blend` exists yet. | Build products may be regenerated. Add `.blend` and `.blend1` to `.gitignore`. |
| Live service config | None in the repo. The deployed data dir on icarium (`/opt/stacks/janus/data`, CLAUDE.md) is out of scope; D-06 says it is fresh. | None this phase. Phase 46 owns distribution. |
| OS-registered state | None. | None. |
| Secrets and env vars | `BLENDER` env override only (`ship.sh:13`). No secrets. | Keep the override. |
| Build artifacts | Four committed `data/ships/*/model.glb` (`cronus`, `demeter`, `patrol_gunboat`, `somnus`; confirmed with `git ls-files`) are prototype output, per D-06. `tools/blender/renders/*.png` are tracked prototype renders. Untracked cronus renders exist. | Regenerate glbs with the new pipeline; committed glbs are not a contract. Regenerate or leave the preview renders; the phase text says to regenerate. |

Data migration needed: `data/ships/cronus/model.yaml` (`nacelles:` to unified shape, and corrected `hull_profile` stations per Pitfall 4). Schema doc update in the same commit (CLAUDE.md Schema Sync).

## Validation Architecture

Nyquist validation is enabled (`.planning/config.json` `workflow.nyquist_validation: true`).

### Test Framework

| Property | Value |
|----------|-------|
| Python (pure splicer, validator, geometry) | `unittest` (stdlib); runner shape to confirm in Wave 0 (A6) |
| Python (core rules, schema, model settings) | Django test runner, verified: `.venv/bin/python manage.py test core.tests.test_door_contract -v 0` ran 60 tests, OK (P8) |
| Blender-dependent | `unittest` with `skipUnless` on the Blender exe; exe present here (P1) |
| TypeScript | `vitest run` (`package.json` `"test": "vitest run"`), only if TS changes; none are expected this phase |
| Quick run command | `python3 -m unittest discover -s tools/blender/tests -t tools/blender -v` (A6) |
| Full suite command | `.venv/bin/python manage.py test core.tests.test_ship_scene core.tests.test_model_settings core.tests.test_door_contract -v 0` plus the quick command plus the Blender-gated module |

### Phase Requirements to Test Map

| Req ID | Behaviour | Test Type | Automated Command | File exists? |
|--------|-----------|-----------|-------------------|--------------|
| BLND-01 | Re-import keeps a hand-moved hull and a placed prop; YAML change appears | integration (Blender) | `BLENDER=... python3 -m unittest tools.blender.tests.test_build_blender -k reimport` | No: Wave 0 |
| BLND-01 | Upsert plan: ids to create, update, remove, report | unit (pure) | `python3 -m unittest ... test_plan` | No: Wave 0 |
| BLND-02 | Splice changes only allowlisted spans; comments and key order preserved | unit (pure) | `... test_splice` | No: Wave 0 |
| BLND-02 | Second export with no edits produces no diff (byte-identical YAML) | unit (pure) + integration | `... test_splice -k idempotent` and Blender round trip | No: Wave 0 |
| BLND-02 | Quantisation to 3 decimals; unchanged values never rewritten | unit (pure) | `... test_splice -k quantise` | No: Wave 0 |
| BLND-02 | glb extras keys are a subset of the allowlist (parse JSON chunk) | integration (Blender) | `... test_build_blender -k extras` | No: Wave 0 |
| BLND-05 | Validation error: exit 1, no glb, no YAML written | integration (Blender) | `... test_build_blender -k refuses` | No: Wave 0 |
| BLND-05 | Python exception surfaces as non-zero exit | integration (Blender) | `... test_build_blender -k exit_code` (uses `--python-exit-code 1`) | No: Wave 0 |
| GEN-03 | Under-sized `hull_profile` refused, deficit named | unit (pure) | `... test_validate -k containment` | No: Wave 0 |
| GEN-03 | Cronus `model.yaml` passes the refusal rule | integration | `tools/blender/ship.sh check cronus` | Existing script, updated |
| GEN-03 | `engines`/`nacelles` unified shape parses | unit | `.venv/bin/python manage.py test core.tests.test_model_settings` | Existing, updated |
| D-07/D-08 | Mixed deck rotation refused; rotation extra on root | unit | `... test_validate -k rotation` and `core.tests.test_deck_rotation` | Existing tests exist for rotation; Blender side new |
| Parity | Blender `grid_center` equals server golden vectors | unit (Node-gated) | run `deckplan_to_json.mjs` on fixtures, compare with `core/tests/fixtures/grid_center_vectors.json` | No: Wave 0 |
| Parity | Door rules match server (`door_contract`) | unit | `... test_validate -k door` | No: Wave 0 |

### Sampling Rate

- **Per task commit:** the pure `unittest` run (under 30 seconds).
- **Per wave merge:** the pure run plus the Django module run for core tests.
- **Phase gate:** full suite green, Blender-gated module run on this machine, `ship.sh check` for `cronus`, `somnus`, `demeter` and `patrol_gunboat`, and a manual Blender edit round trip recorded in the verification artifact.

### Wave 0 Gaps

- [ ] `tools/blender/tests/` with `__init__.py` and `fixtures/` (small committed two-deck deckplan and `model.yaml` pair; no committed `.blend`)
- [ ] `tools/blender/tests/test_splice.py`: pure splicer tests
- [ ] `tools/blender/tests/test_validate.py`: pure containment, rotation and door-rule tests
- [ ] `tools/blender/tests/test_build_blender.py`: Blender-gated; `skipUnless` on the exe
- [ ] `.gitignore` entries for `data/ships/*/ship.blend`, `*.blend1`
- [ ] Confirm the `unittest` discovery command (A6) and the upsert save method (A5)
- [ ] Update `core/tests/test_model_settings.py` (lines 61, 299, 338) and `core/ship_scene.py:157` when `nacelles` is removed

*If no gaps: none. The gaps above are the Wave 0 list.*

## Security Domain

Required: `security_enforcement` is not set to false in `config.json` (absent means enabled).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Trusted-network local tool, no login path added |
| V3 Session Management | no | None |
| V4 Access Control | no | Local data directory; GM-only editing is out of scope |
| V5 Input Validation | yes | `yaml.compose` / `safe_load` only; finite, bounded numerics; the existing validators in `core/door_contract.py` and `core/deck_rotation.py` |
| V6 Cryptography | no | sha256 for integrity only (stamp and precondition), not secrecy. Never hand-roll anything secret. |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Arbitrary YAML construct or tag on load | Tampering | `yaml.SafeLoader` only; never `yaml.load` or `yaml.dump` (D-03) |
| Splicer writing attacker-chosen text into YAML | Tampering | Splice only numeric scalars and flow lists rendered from validated, finite, 3-decimal floats; never copy strings from Blender into YAML |
| Path traversal via ship slug | Tampering | Validate the slug against an existing directory under `data/ships/` before any path join; quote every shell variable (`ship.sh` already quotes `"$slug"`) |
| Public glb leaking GM data | Information disclosure | Extras allowlist enforced in code; test on the JSON chunk (Pattern 5, Pitfall 2) |
| Embedded Python in a `.blend` running on open | Elevation of privilege | Open the master with `--disable-autoexec` (Pitfall 10) |
| Lost update from a concurrent editor | Tampering / integrity | sha256 precondition and atomic `os.replace` (Pattern 6, Pitfall 11) |
| Oversized or malformed glb | Denial of service | Out of scope this phase (Phase 44 serves the file); note for Phase 44 |

## Sources

### Primary (in-repo, read this session)

- `.planning/phases/43-blender-authoring-pipeline/43-CONTEXT.md` - decisions D-01 to D-09, discretion, deferred (Read)
- `.planning/REQUIREMENTS.md` - BLND-01, BLND-02, BLND-05, GEN-03 and BLND-F1 (Read)
- `.planning/STATE.md` - Phase 43 open questions and Phase 38 notes (Read)
- `.planning/phases/43-blender-authoring-pipeline/43-DISCUSSION-LOG.md` (Read)
- `tools/blender/deckplan_to_blend.py` lines 70-78, 181-221, 242-247, 296-297, 333, 342 (Read)
- `tools/blender/hull_from_profile.py` lines 63-72, 91-171, 259 (Read)
- `tools/blender/export_ship.py` lines 37-39, 192-199, 242-256, 291-292 (Read)
- `tools/blender/holo_lib.py` lines 25-26, 93-96 (Read)
- `tools/blender/deckplan_to_json.mjs` lines 59-61, 67-72, 97, 115-124 (Read)
- `tools/blender/ship.sh` lines 13-14, 30 (Read)
- `src/components/domain/ship3d/scene/contract.ts` lines 7-8 (Read)
- `core/door_contract.py` lines 20-28 (Read)
- `core/ship_scene.py` lines 77-102 (Read)
- `core/door_geometry.py` lines 1-12 (Read); `snap_to_wall` at line 493 (grep, CITED)
- `docs/schemas/schema-ships.md` lines 106-129 (Read)
- `data/ships/cronus/model.yaml` lines 20-37 (Read)
- `data/ships/cronus/deckplan.yaml` lines 200-240 (Read)
- `package.json` lines 47-62 (Read)

### Primary (probes, this session)

- Blender 5.3.0 `--version`, `--python-expr`, `--help` (P1, P2(e)); exit-code probes (P2); exporter parameter probe (P3); export spike (P4); axis probe (P5). Scratch scripts and outputs under the session scratchpad.
- PyYAML `compose` splice probe on a scratch copy of cronus (P6).
- Hull script run on a scratch copy of `tools/blender/out/cronus.blend` (P7).
- `.venv/bin/python manage.py test core.tests.test_door_contract -v 0` (P8).

### Secondary (project research, CITED)

- `.planning/research/PITFALLS.md` - Pitfall 2 (glb leak), Pitfall 5 (write-back ownership, `janus_id`), Pitfall 6 (race), Pitfall 7 (exit code and stamp), Pitfall 8 (Blender portability), Pitfall 9 (embedded Python), Pitfall 10 (serve path).
- `.planning/research/SUMMARY.md` line 49 (write-back fix summary).

### Tertiary

- None. No web search was used. Every Blender behaviour claim comes from a probe on the 5.3.0 binary.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH for Blender 5.3.0 and PyYAML (probed); MEDIUM for other Blender versions (A1).
- Architecture: MEDIUM. Patterns follow from D-01 to D-09 and probes, but several recommendations are decisions for the user (Open Q1 to Q10).
- Pitfalls: HIGH for the prototype behaviours (read from source, reproduced by probes). MEDIUM for the design fixes (for example the "too small" rule, Pitfall 4).

**Research date:** 2026-12-24
**Valid until:** 2026-01-23 (30 days). Re-check if Blender is upgraded or `deckplan_to_json.mjs` changes.
