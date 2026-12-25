---
phase: 43-blender-authoring-pipeline
plan: 07
subsystem: tools/blender
tags: [blender, bpy, first-import, janus_id, root-rotation, hull-plates, starter-hull, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 01 shapes.py and janus_ids.py (loops_for, rect_loop, circle_loop, clean_loop, id constructors, PROP_* names)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 04 deckplan_splice.snapshot (<slug>.owned.json: items by janus_id, grid_center, rotation, rotation_errors, fingerprint)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 11 blender_harness (run_blender, to_native, ship_result, ship_errors) and holo_lib.REFUSAL_EXIT"
provides:
  - "tools/blender/deckplan_to_blend.py: first-import driver (CLI: <slug> --owned --json --master [--dry-run])"
  - "tools/blender/ship_builders.py: Ctx, root_rotation_z, deck_z, accent_for, slab_bm, mesh_from, new_obj, owned_mesh, mark, place_under, build_root, build_deck, build_room, build_door, build_plate, build_floor"
  - "tools/blender/starter_hull.py: build_starter_hull (the dispatch point plan 08 extends)"
  - "tools/blender/holo_lib.py: MASTER_FORMAT 2, Refusal, CIRCLE_SEGS re-exported from shapes"
  - "tools/blender/tests/scene_fixture.py (build_scene_json, write_inputs) and fixtures/deckplan_rot90.yaml"
affects: [43-08, 43-09, 43-12, 43-13, 43-14]

actuals:
  tokens: 14000
  tasks: 3
  commits: 6

plan_head_before: 58b64248a90df21ef7484db2f7bb49175094dd07
plan_head_after: 4b4a326b78d3aaebe466a10299ac42dd2f3872ce

tech-stack:
  added: []
  patterns:
    - "Builders are importable functions with no scene work at import time; a Ctx(center, mats) carries the grid frame, so import, re-import and export build every owned mesh the same way"
    - "The deck rotation lives only on the ship root (rotation_euler.z = -radians(rotation)); every child is built in the unrotated grid frame, deck children built in absolute z and parented with a -z parent inverse"
    - "Identity is data: every owned object gets janus_id, janus_type and a janus_baseline (compact JSON of the YAML values at import); derived and hull-side objects get none"
    - "One save, after every builder succeeded; a Refusal exits holo_lib.REFUSAL_EXIT with SHIP_ERROR lines before any file is written"
    - "Blender tests build their input in a temp dir from committed YAML (Python mirror of the Node JSON) and read the saved master back with a second harness run"

key-files:
  created:
    - tools/blender/ship_builders.py
    - tools/blender/starter_hull.py
    - tools/blender/tests/scene_fixture.py
    - tools/blender/tests/fixtures/deckplan_rot90.yaml
    - tools/blender/tests/test_blender_import.py
  modified:
    - tools/blender/deckplan_to_blend.py
    - tools/blender/holo_lib.py
    - src/components/domain/ship3d/scene/__tests__/parity.test.ts

key-decisions:
  - "A master that already exists is refused (REFUSAL_EXIT, file untouched); re-import by identity is plan 12"
  - "deck_spacing is read from the normalised JSON overrides with the literal default 3.2 kept in the driver, so the Phase 38 parity test still reads it there"
  - "Hull outlines and holes are placed in the SHIP_<slug>_Hull collection, parented to the root (shared) or the deck (deck hull); shared plates sit at z 0, the lowest deck floor"
  - "A room's janus_type is corridor for type corridor and room otherwise (the only OWNED_TYPES room kinds); door/hole accents follow the prototype rules"
  - "Builder signatures take a Ctx first (ctx, collection, deck_obj, z, ...) instead of module globals, so plans 09 and 12 can call them without a scene-wide centre"

patterns-established:
  - "owned_mesh(ctx, kind, values, z0, z1, mat, name): the one mesh builder for rect, polygon, circle and hull_polygon values"
  - "starter_hull.build_starter_hull(scn, root, ship, overrides, grid_center, helpers): helpers carries ctx, hull_collection and deck_objs {deck_id: (empty, z, collection)}"

requirements-completed: [BLND-01]

duration: ~11min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "First import of deckplan.yaml builds a saved master with the root, one deck empty per deck, one object per rect, polygon and circle room, a marker per door, hull outlines and holes, derived deck floors and an empty Props collection; every owned object has a unique janus_id and a janus_baseline equal to the snapshot values"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_import.py (FirstImportTest, EveryOwnedKindTest)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The ship root applies the deck rotation once (rotation_euler.z = -radians(rotation)), decks sit at local XY zero with no rotation, and the room vertices of a rotation-90 import equal those of a rotation-0 import"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_import.py#RotationTest"
        status: pass
    human_judgment: false
  - id: D3
    description: "The starter hull, deck-only hull modules and cylinder engines (with glow discs) are built on first import only, carry no janus_id, and a pod entry is left for plan 08"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_import.py#StarterHullTest"
        status: pass
    human_judgment: false
  - id: D4
    description: "Mixed rotations, structural door errors, a repeated owned id, an existing master, a malformed cylinder engine and an unreadable --owned path exit non-zero and save nothing; --dry-run reports the plan and saves nothing"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_import.py (RefusalTest, DryRunTest)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 07: First import of a ship master Summary

**deckplan.yaml now imports into a durable Blender master (`Ship_<slug>` scene) where every owned object has a stable `janus_id` and `janus_baseline`, the deck rotation is applied once on the root empty, and the starter hull, engines and Props collection are built on first import only; bad input is refused with nothing saved.**

## Performance

- **Duration:** ~11 min (666 s wall clock from the plan ledger)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto; all done test-first)
- **Files:** 5 created, 3 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `deckplan_to_blend.py` is a thin driver: it reads `--owned` (snapshot) and `--json` (normalised ship), refuses on `rotation_errors`, `door_errors`, a repeated or unknown owned id and an existing master, builds the scene in memory, and saves once with `save_as_mainfile`. The prototype's scene wipe and `libraries.write` are gone.
- Scene layout: root `Ship_<slug>` (`janus_type=ship`, `janus_format=2`, `slug`, `grid_center`, `rotation`, `janus_geometry_fingerprint`, `rotation_euler.z = -radians(rotation)`); `Deck_<id>` empties at local XY zero, no rotation, `janus_id=deck:<id>`; `Room_<id>[_<n>]` (one object per rect, no boolean union), `Door_<id>`, `HullPlate_shared_<i>` / `HullPlate_<deck>_<i>` and `HullHole_*` (all `hull_plate`, holes in the hazard material), derived `DeckFloor_<id>` (no identity), `SHIP_<slug>_Props` (empty).
- `starter_hull.build_starter_hull` builds the lofted `Hull`, deck-only `Hull_<deck>_<i>` modules and `kind: cylinder` engines with `Engine_<name>_Glow`; none carry an id. A `kind: pod` is skipped (plan 08); an unknown kind or a cylinder with missing fields is a refusal.
- Real ships dry-run clean through the same path (somnus: 15 rooms, 18 doors, 5 hull objects; demeter 70 rooms; patrol_gunboat 12 rooms), using Node for the JSON and the splicer for the snapshot.

## Task Commits

1. Task 1 RED: `8324b6f` test(43-07): add failing first-import and root rotation tests, scene fixture and rotation fixture
2. Task 1 GREEN (tracer): `d265a69` feat(43-07): first import of a ship master with a rotated root, decks and one object per rect
3. Task 2 RED: `b691ee9` test(43-07): add failing tests for polygon, circle, door, hull outline, floor and props import
4. Task 2 GREEN: `afb18e8` feat(43-07): import polygon and circle rooms, doors, hull outlines and holes, deck floors and the props collection
5. Task 3 RED: `bb19421` test(43-07): add failing tests for the starter hull, cylinder engines, refusals and dry-run
6. Task 3 GREEN: `4b4a326` feat(43-07): starter hull and cylinder engines on first import only, refusals and dry-run

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (5 tests, none skipped, real Blender 5.3.0) and passed before expansion.

## TDD Gate Compliance

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `RED_EVIDENCE_OK`, target `FirstImportTest.test_first_import_saves_a_master_with_a_root_decks_and_one_object_per_rect`, 5 of 5 failing | The prototype importer existed and ran; the target failed on the planned `returncode == 0` assertion (it exits 1 reading `out/<slug>.json`), not on a load error |
| 2 | 7 of 8 new tests failing (4 failures, 3 KeyErrors for ids missing from the master) | The master built, so the failures are the planned missing ids, hull plates, floors and Props collection |
| 3 | 4 failing (3 failures, 1 KeyError for the missing `Engine_port`) | Refusal and dry-run cases already passed on arrival (they exercise the task 1 driver); the hull, engine and `starter_hull.py` cases failed on their planned assertions |

RED records live under the self-ignoring `.gsd/tdd-evidence/43-07/` (task 1 classified `RED_EVIDENCE_OK`) and are not committed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Phase 38 parity test read constants from the moved files**
- **Found during:** Task 1
- **Issue:** `src/components/domain/ship3d/scene/__tests__/parity.test.ts` reads `CIRCLE_SEGS` from `holo_lib.py` and `FLOOR_T`, `ROOM_T`, `DOOR_H`, `DOOR_T` from `deckplan_to_blend.py`. The plan moves them (`CIRCLE_SEGS` is re-exported from `shapes`, the thicknesses live in `ship_builders`), so the test would have failed.
- **Fix:** Pointed the parity test at `shapes.py` and `ship_builders.py` (the `deck_spacing` default stays in the driver as `overrides.get('deck_spacing', 3.2)`); kept its mutation checks. 17 of 17 pass.
- **Files modified:** `src/components/domain/ship3d/scene/__tests__/parity.test.ts` (outside the plan's `files_modified`)
- **Commit:** `d265a69`

### Interpretation choices

**2. [Interpretation] A master that already exists is refused**
- The plan describes first import as "no master file" and leaves re-import to plan 12. The driver exits `REFUSAL_EXIT` and leaves the file byte-identical; plan 12 replaces this branch with the merge.

**3. [Interpretation] Builder signatures carry a `Ctx`**
- The plan listed `owned_mesh(kind, values, z0, z1, mat)`; the grid centre and material table cannot be module globals in a library shared by three scripts, so every builder takes `ctx` first (`owned_mesh(ctx, kind, values, z0, z1, mat, name)`, `build_room(ctx, collection, deck_obj, z, name, jid, kind, values, room, deck_id, accent)`, and so on).

**4. [Interpretation] `door_errors` in the normalised JSON**
- `deckplan_to_json.mjs` exits 1 on door errors and never writes them, so the importer's refusal on "structural door errors in the JSON" reads an optional `door_errors` list. `scene_fixture.build_scene_json` fills it from `ship_validate.door_structure_errors`; the test injects one into the JSON.

**5. [Interpretation] Extra refusals beyond the plan list**
- An unknown snapshot `format`, a missing deck rotation, an id in the JSON that is not in the snapshot, a hull id naming a deck the JSON does not have, and an engine with an unknown `kind` or missing cylinder fields all raise `Refusal` (T-43-19, T-43-20).

Otherwise the plan was executed as written. `ruff` is not installed here, so lint was not run.

## Issues Encountered

- **`ship.sh build` is broken until plan 13.** `ship.sh` still calls `deckplan_to_blend.py -- <slug>` and `export_ship.py` expects the old `out/<slug>.blend`; the new CLI needs `--owned`, `--json` and `--master`. Plan 13 rewrites `ship.sh`, so it was left alone. The tools README still describes the old flow.
- **cronus** still cannot be imported: its deckplan has YAML aliases the splicer refuses (see `deferred-items.md`). Not touched here.

## Known Stubs

None.

## Threat Flags

None. T-43-18 (every Blender call goes through `blender_harness.blender_cmd`, so `--python-exit-code 1` and `--disable-autoexec` are always present; the tests build no command by hand), T-43-19 (a repeated owned id refuses), T-43-20 (loop guards of `shapes` apply; engine fields validated) and T-43-21 (single save after every builder; the refusal tests assert no master file) are mitigated with tests. `git status --short data` is clean.

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_blender_import.py" -v`: 23 tests, OK, none skipped (Blender 5.3.0 present).
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 360 tests, OK.
- `npx vitest run src/components/domain/ship3d/scene/__tests__/parity.test.ts`: 17 tests, OK.
- Dry-run of somnus, demeter and patrol_gunboat through the real Node JSON and snapshot: exit 0 with a `SHIP_RESULT` line.

## Next Phase Readiness

Plan 12 replaces the existing-master refusal with merge-by-identity and reads geometry back in the root's local frame (rotation is invisible there). Plan 08 extends `starter_hull.build_starter_hull` with the `hull_profile` branch and `kind: pod`. Plan 09 reuses `ship_builders` and the identity props. Plan 13 must rewrite `ship.sh` for the new CLI (`--owned`, `--json`, `--master`) and may add a Node parity test of `scene_fixture` (a `door_errors` key is an extra the Node output lacks by design).

## Self-Check: PASSED

- FOUND: tools/blender/ship_builders.py, tools/blender/starter_hull.py, tools/blender/deckplan_to_blend.py, tools/blender/tests/scene_fixture.py, tools/blender/tests/fixtures/deckplan_rot90.yaml, tools/blender/tests/test_blender_import.py
- FOUND commits: 8324b6f, d265a69, b691ee9, afb18e8, bb19421, 4b4a326
