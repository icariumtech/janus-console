---
phase: 43-blender-authoring-pipeline
plan: 12
subsystem: tools/blender
tags: [blender, bpy, re-import, janus_id, upsert, root-frame, grid-centre, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 01 shapes.py (values_from_raw, same_shape, shape_fields, loops_equivalent) and janus_ids.py"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 07 first-import driver, ship_builders (Ctx, owned_mesh, build_room, build_door, build_plate, build_floor) and scene_fixture"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 11 blender_harness and holo_lib.REFUSAL_EXIT"
provides:
  - "tools/blender/mesh_outline.py: to_grid, local_matrix, outline_loops, door_raw, owned_values, union_outline (plus the ported top_outline, nest, simplify)"
  - "tools/blender/upsert_plan.py: plan_upsert and UpsertPlan (create, update, keep, remove, overwritten, hull_conflicts, warnings)"
  - "tools/blender/master_ops.py: swap_mesh, convert_room, shift_owned, follow_root, delete_object"
  - "tools/blender/deckplan_to_blend.py: re-import path (opened master merged by janus_id), shared deck_layout, room_pieces and build_hull_plate"
  - "tools/blender/ship_builders.py: door_mesh (the door marker mesh, shared by build_door and swap_mesh)"
affects: [43-09, 43-13, 43-14]

actuals:
  tokens: 23000
  tasks: 3
  commits: 6

plan_head_before: 15d46226df795d4eee61b5e14254264e61f9cec9
plan_head_after: 3bc724ef0e7ef75796e0980aa44e6781f522aada

tech-stack:
  added: []
  patterns:
    - "Every reader works on M = root.matrix_world.inverted() @ ob.matrix_world, so the deck rotation on the root is invisible and a rotation-90 ship reads back to its YAML values"
    - "The merge policy is a pure function (plan_upsert) fed by the scene read-back; the Blender driver only applies its answer"
    - "Re-import applies everything in memory and saves once at the end; refusals and --dry-run never reach the save"
    - "Materials are built lazily on re-import, so a re-import that creates nothing never rewrites a material the GM tuned"

key-files:
  created:
    - tools/blender/mesh_outline.py
    - tools/blender/upsert_plan.py
    - tools/blender/master_ops.py
    - tools/blender/tests/test_mesh_outline.py
    - tools/blender/tests/test_upsert_plan.py
    - tools/blender/tests/test_blender_reimport.py
  modified:
    - tools/blender/deckplan_to_blend.py
    - tools/blender/ship_builders.py

key-decisions:
  - "Hull conflict is three-way: a hull object that differs from its YAML polygon is a hull_conflicts entry only when the YAML polygon was also edited (it differs from the stored baseline, or there is no baseline); a Blender-only hull edit is kept without a report"
  - "master_ops functions take a Ctx first (swap_mesh(ctx, ob, kind, values, z0, z1), convert_room(ctx, scn, old_ids, new_id, values)) because owned_mesh needs the grid centre and materials"
  - "swap_mesh resets the object's own transform (location, rotation, scale of a room; scale of a door) because the new mesh is built in absolute grid coordinates, and keeps the old mesh's materials"
  - "A moved grid centre moves every child of the root or a deck, and every unparented object, by (-dx, +dy) in the root's local frame, kept rooms and doors included; updated and created objects are then built at the new centre"
  - "A changed root rotation re-registers unparented objects (follow_root), so a prop that is not parented to the ship stays at the same place in the ship"
  - "A master that exists but is not the file Blender opened is refused (REFUSAL_EXIT), so the old existing-master refusal still holds for a harness run without the master"

patterns-established:
  - "scene_items entry: {kind, shape, baseline, error}; shape is a shapes.Shape, or None with error set (decks read back as their baseline, they are placed from the level)"
  - "Re-import report keys: mode, dry_run, created, updated, kept, removed, overwritten, hull_conflicts, warnings"

requirements-completed: [BLND-01]

duration: ~70min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "Geometry is read back from an owned object in the ship root's local frame: an unmoved room, door or hull outline of a rotation-90 ship reads back to its YAML values; a reshaped object reads back as the same kind or as a polygon"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_mesh_outline.py (UnmovedRoundTripTest, ReshapeReadBackTest, UnionOutlineTest)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Re-import matches by janus_id; YAML wins for rooms and doors with each overwritten hand move reported by id and field; hull outlines, holes, starter hull, engines and props are never rebuilt, moved or removed"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_upsert_plan.py (RoomsAndDoorsTest, HullTest, OwnershipAndOrderTest)"
        status: pass
      - kind: unit
        ref: "tools/blender/tests/test_blender_reimport.py (UntouchedReimportTest, HullSideSurvivesTest, YamlWinsTest)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A hull whose YAML polygon was edited and differs from the Blender object keeps the Blender shape and is reported as a conflict with its id and fields; a Blender-only hull edit is kept without a conflict"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_upsert_plan.py#HullTest"
        status: pass
      - kind: unit
        ref: "tools/blender/tests/test_blender_reimport.py#HullSideSurvivesTest"
        status: pass
    human_judgment: false
  - id: D4
    description: "Rooms and doors in the YAML are created, those removed from the YAML are removed, Blender never adds one by itself"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_reimport.py (test_a_room_added_to_the_yaml_is_created_and_one_removed_is_removed, test_blender_never_adds_a_room_by_itself)"
        status: pass
    human_judgment: false
  - id: D5
    description: "A grid-centre change moves the Blender-owned objects by exactly the difference, so every object still reads back at its grid coordinates; a rotation change sets the root and is no hand edit; a deck level change moves the deck and its rooms together"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_reimport.py#FrameChangeTest"
        status: pass
    human_judgment: false
  - id: D6
    description: "A structural error, a wrong master format, a wrong slug, a repeated owned id, a mixed rotation or an unopened master refuses with REFUSAL_EXIT and the master bytes unchanged; --dry-run reports the same plan and saves nothing; a real run leaves a .blend1 backup"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_reimport.py (RefusalAndDryRunTest, UntouchedReimportTest.test_the_save_leaves_a_backup_next_to_the_master)"
        status: pass
    human_judgment: false
  - id: D7
    description: "convert_room turns a circle room or a three-rect room into one polygon object with the new id, the polygon baseline and no old ids, keeping every other property"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_reimport.py#MasterOpsTest"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 12: Read geometry back and re-import into an existing master Summary

**An existing ship master now merges a changed deckplan by `janus_id`: YAML wins for rooms and doors with every overwritten hand move reported by id and field, the hand-shaped hull, engines and props are never touched, and geometry is read back through the ship root's local frame so a rotated ship changes nothing.**

## Performance

- **Duration:** ~70 min (start time was not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto; all test-first)
- **Files:** 6 created, 2 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `mesh_outline.py` ports the prototype exporter's outline walk (`top_outline`, `nest`, `simplify`) with the grid centre and the ship root as parameters. Every point goes through `root.matrix_world.inverted() @ ob.matrix_world` before `to_grid` (`(cx + x, cy - y)`), so the rotation-90 master reads back exactly like a rotation-0 one. `owned_values` hands the raw loops (or the door transform) to `shapes.values_from_raw`. `union_outline` is the exact boolean union of room pieces on temporary objects, removed afterwards (the test asserts no `_union` object or mesh remains).
- `upsert_plan.py` is the pure merge policy: rooms, doors and decks are created, updated, kept or removed with YAML winning, and an update of a hand-moved object is listed in `overwritten` with `fields` (`['shape']` for a change of kind) and the `from` and `to` values; hull outlines and holes are created when missing and otherwise only kept, with conflicts and warnings. Ids that are not owned never appear.
- The re-import path of `deckplan_to_blend.py` opens the master (host passes it as the file argument), checks format, slug, structural errors and repeated ids, reads every owned object, runs `plan_upsert` and applies it, then saves once (with a `.blend1` backup). It sets the root rotation from the YAML, shifts Blender-owned objects when the grid centre moved, places deck empties at `(level - lowest) * spacing`, rebuilds the derived `DeckFloor_*` objects and prints the `SHIP_RESULT` report.
- `master_ops.py`: `swap_mesh` (keeps the object, parent, custom properties and materials), `convert_room` (several room objects to one polygon object, for the exporter's master copy in plan 09), `shift_owned`, `follow_root` and `delete_object`.
- 24 Blender-run re-import tests plus 13 read-back tests and 20 pure policy tests, all passing against Blender 5.3.0 with none skipped.

## Task Commits

1. Task 1 RED: `12db9c0` test(43-12): add failing tests for reading owned geometry back in the root's local frame
2. Task 1 GREEN (tracer): `3c1b7d7` feat(43-12): read owned geometry back in the ship root's local frame
3. Task 2 RED: `5d0e6c8` test(43-12): add failing tests for the re-import merge policy
4. Task 2 GREEN: `2c4eb1d` feat(43-12): pure re-import plan with the hand-moved report and hull conflicts
5. Task 3 RED: `fba9682` test(43-12): add failing re-import tests and a master_ops stub
6. Task 3 GREEN: `3bc724e` feat(43-12): re-import a changed deckplan into an existing master by janus_id

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (13 tests, none skipped, real Blender 5.3.0) and passed before expansion.

## TDD Gate Compliance

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | 4 failures and 8 errors; every Blender-run case failed with `NotImplementedError` from the committed `mesh_outline.py` stub | The stub existed, so the failures are on the missing read-back behaviour, not a missing module. The two pure source-contract tests also failed until the functions were ported |
| 2 | 20 errors, all `NotImplementedError` from the `upsert_plan.py` stub | Planned failure of every policy case |
| 3 | 21 of 24 failing (exit status of the re-import was `REFUSAL_EXIT` because the old driver refused any existing master); the 3 that passed on arrival test refusals the old driver already made (mixed rotation, not-opened master) and the `master_ops` function names | The `convert_room` cases failed through the `master_ops.py` stub. `gsd_run check tdd-red-evidence` was not run (RED output was classified by hand from the failing assertions) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `ship_builders.door_mesh` extracted**
- **Found during:** Task 3
- **Issue:** `swap_mesh` must rebuild a door's mesh at a new width, and the door cube was built inline in `build_door`; copying it would duplicate the builder.
- **Fix:** Extracted `door_mesh(name, width)` in `ship_builders.py`; `build_door` calls it (no behaviour change; the 23 first-import tests and the Phase 38 parity test still pass).
- **Files modified:** `tools/blender/ship_builders.py` (outside the plan's `files_modified`)
- **Commit:** `3bc724e`

### Interpretation choices

**2. [Interpretation] Hull conflicts are three-way, not "any difference"**
- The behaviour spec says a hull id in both with a different scene shape is a conflict. The task 3 test says a hand-moved hull outline "is in `hull_conflicts` only when the YAML hull polygon was also edited". Read two-way, a Blender-only hull move would be reported on every re-import until the next export. `plan_upsert` therefore reports a conflict only when the scene differs from the YAML and the YAML differs from the stored baseline (or there is no baseline). Both statements of the plan and the T-43-33 mitigation hold (a YAML hull edit is never lost silently; a Blender hull edit is never overwritten).

**3. [Interpretation] `master_ops` signatures take a `Ctx`**
- The plan listed `swap_mesh(ob, kind, values, z0, z1)` and `convert_room(scn, old_ids, new_id, values)`. `owned_mesh` needs the grid centre and materials (plan 07 made them `Ctx`, not globals), so both take `ctx` first. Plan 09 calls `Ctx(grid_center, holo_lib.materials())`.

**4. [Interpretation] Kept objects follow a grid-centre change too**
- The plan says derived floors, rooms and doors "are rebuilt and need no shift". Only updated and created rooms and doors are rebuilt; a kept one is not, so it would drift by the centre difference. `shift_owned` moves every child of the root or a deck (and every unparented object), kept rooms and doors included, then updates and creations are built at the new centre. A test reads every owned object back after the centre change and compares it with the YAML.

**5. [Interpretation] Extra re-import behaviour beyond the plan list**
- A root rotation change also re-registers unparented objects (`follow_root`), a removed deck re-parents its remaining children (hull plates) to the root, an update of a non-mesh object rebuilds it, the master must be the file Blender opened, and materials are built lazily. Each has a test or is exercised by one.

Otherwise the plan was executed as written. `ruff` is not installed here, so lint was not run.

## Issues Encountered

- **`ship.sh build` and the tools README still describe the old flow** (plan 13 rewrites them); the re-import is driven through the harness only for now.
- **`materials()` rewrites the node tree of an existing material** when a re-import creates an object (it clears and rebuilds the nodes by name). The lazy table limits this to re-imports that create something; a GM-tuned material node tree is lost in that case. Fixing it belongs in `holo_lib.holo` (not in this plan's files).
- Reading a door width uses `ob.dimensions.x`, which includes the object's scale but not a scaled parent; the importer never scales a parent.

## Known Stubs

None.

## Threat Flags

None. T-43-37 (every Blender call goes through `blender_harness`, which always adds `--python-exit-code 1` and `--disable-autoexec`; the tests build no command by hand), T-43-38 (a master with two objects sharing an owned id is refused, tested), T-43-39 (every outline read goes through the `shapes` loop guards; a refusal exits before any save) and T-43-33 (hull objects are never rewritten; conflicts are reported; both directions are tested) are mitigated. `git status --short data` is clean. No `docs/schemas/` change was needed (no data shape changed).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_mesh_outline.py"`: 13 tests, OK, none skipped.
- `python3 -m unittest discover -s tools/blender/tests -p "test_upsert_plan.py"`: 20 tests, OK (no Blender).
- `python3 -m unittest discover -s tools/blender/tests -p "test_blender_reimport.py"`: 24 tests, OK, none skipped.
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 591 tests, OK (Blender 5.3.0 present).
- `npx vitest run src/components/domain/ship3d/scene/__tests__/parity.test.ts`: 17 tests, OK.

## Next Phase Readiness

Plan 09 (the exporter) can call `mesh_outline.owned_values`, `union_outline` and `master_ops.convert_room(ctx, scn, old_ids, new_id, values)` (build `ctx` as `ship_builders.Ctx(grid_center, holo_lib.materials())`). Plan 13 must rewrite `ship.sh` for the CLI (`--owned`, `--json`, `--master`, with the master opened for a re-import) and print the `overwritten` and `hull_conflicts` lists to the GM. cronus still cannot be imported until its YAML aliases are written out (see `deferred-items.md`).

## Self-Check: PASSED

- FOUND: tools/blender/mesh_outline.py, tools/blender/upsert_plan.py, tools/blender/master_ops.py, tools/blender/deckplan_to_blend.py, tools/blender/tests/test_mesh_outline.py, tools/blender/tests/test_upsert_plan.py, tools/blender/tests/test_blender_reimport.py
- FOUND commits: 12db9c0, 3c1b7d7, 5d0e6c8, 2c4eb1d, fba9682, 3bc724e
