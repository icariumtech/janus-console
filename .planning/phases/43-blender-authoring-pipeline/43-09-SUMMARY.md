---
phase: 43-blender-authoring-pipeline
plan: 09
subsystem: tools/blender
tags: [blender, bpy, export, glb, allowlist, write-back, root-rotation, ship-sh, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 03 ship_validate (EXPORT_TYPES, allowed_extras, read_glb_json, extras_violations, root_rotation_quaternion)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 06 ship_writeback (stage and commit, the geometry.json and stage.json contracts)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 07 first-import driver, ship_builders (Ctx, root_rotation_z)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 11 blender_harness, holo_lib.REFUSAL_EXIT"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 12 mesh_outline (outline_loops, door_raw, union_outline) and master_ops.convert_room"
provides:
  - "tools/blender/export_ship.py: modes extract (geometry.json) and glb (master copy that follows renamed rooms, stripped glb, read-back allowlist check)"
  - "tools/blender/ship.sh: the export command with --ship-dir, --work-dir and --render, slug and exit-code discipline"
  - "tools/blender/tests/test_blender_export.py and test_blender_reshape.py: Blender-gated export, round-trip, idempotence, refusal, allowlist, reshape, rotation and prop tests"
affects: [43-10, 43-13, 43-14]

actuals:
  tokens: 14500
  tasks: 3
  commits: 4

plan_head_before: b5a267f940dc56e22d5eca1711d088ac95c055a8
plan_head_after: 52927753fcd727f5d0b5457537770c019299e9c7

tech-stack:
  added: []
  patterns:
    - "Two Blender passes around a host step: extract (raw geometry, errors listed not fatal), stage (host validates and splices in memory), glb (copy of the master plus the public glb), commit (YAML, master, glb in that order)"
    - "The public glb is built from an in-memory strip after the master copy was saved, then read back through extras_violations; a finding deletes both outputs and exits REFUSAL_EXIT"
    - "One shell function runs Blender (always --background, --python-exit-code 1 before --python, --disable-autoexec), logs to a file and returns Blender's own status"

key-files:
  created:
    - tools/blender/tests/test_blender_export.py
    - tools/blender/tests/test_blender_reshape.py
  modified:
    - tools/blender/export_ship.py
    - tools/blender/ship.sh

key-decisions:
  - "ship.sh keeps only `export` in this plan; `import` and `check` print a 'not available yet (plan 43-13)' message and `build` a 'retired' message, both exit 2"
  - "Deck empties are listed in geometry.json items with raw null, so the host's identity check also catches a repeated deck id; a union outline is computed only for a multi-rect room with a piece that no longer reads as a rect"
  - "A prop whose parent is not itself exported (no parent, or a deck or room) is reparented to the root in memory with its world matrix kept, generalising A32 beyond 'no parent'"
  - "The A20 root check also refuses a tilted root, not only a changed Z rotation or a moved or scaled root"
  - "The new master and glb are written to <work-dir>/<slug>.new.* (outside the stage directory the commit removes) and deleted after a successful commit"

patterns-established:
  - "Refusal tests plant a sentinel model.glb and compare YAML, ship.blend, ship.blend1 and model.glb bytes before and after"
  - "Reshape tests compare the whole YAML text with the original text after one targeted replace, so a single-span change is exact"

requirements-completed: [BLND-01, BLND-02, BLND-05]

duration: ~45min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "ship.sh export runs two Blender passes around the host staging step and commits YAML, master and glb in that order; any failing step exits non-zero and writes nothing"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_export.py (TracerExportTest, WrapperExitCodeTest, RefusalTest)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The glb holds only the hull family and props with allowlisted node extras and no extras on meshes, materials or the scene; a leak canary on all four carriers never reaches it; the read-back refuses a violation"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_export.py#TracerExportTest"
        status: pass
      - kind: unit
        ref: "tools/blender/tests/test_blender_reshape.py#ProfileHullExportTest"
        status: pass
    human_judgment: false
  - id: D3
    description: "An unedited master leaves deckplan.yaml byte-identical; a moved rect, door, polygon vertex or hull vertex changes exactly one span; a second export changes nothing and moving back restores the original bytes"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_export.py#RoundTripTest"
        status: pass
    human_judgment: false
  - id: D4
    description: "Reshapes are exported: stretched circle, chamfered rect (uniform and unequal), moved corner, new chamfer, new hole, multi-rect move and multi-rect reshape, hull vertex and hull hole move; the master copy follows with the new ids and a re-import reports nothing"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_reshape.py (SingleRoomReshapeTest, MultiRectReshapeTest, HullReshapeTest)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The ship rotation is carried once by the glb root node and matches the contract's quaternion; no vertex is rotated; geometry reads back in the root frame so the YAML never sees the rotation; an unparented prop is exported relative to the root"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_reshape.py (RotationTest, PropPlacementTest)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Every refusal (duplicate id, no floor face, two outer loops, deleted room, new room, hull polygon missing in the YAML, moved deck, moved root, changed root rotation, door off its wall, rect taking a door's wall, YAML geometry change since the import, Python error in Blender) exits non-zero and leaves the three files as they were; a description-only YAML edit is accepted"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_export.py (RefusalTest, DescriptionEditTest, PythonErrorTest)"
        status: pass
    human_judgment: false
  - id: D7
    description: "The glb root carries janus_geometry_fingerprint equal to the fingerprint of the YAML written in the same export"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_export.py#TracerExportTest.test_the_root_carries_the_fingerprint_of_the_yaml_written_in_the_same_export"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 09: Two-pass export, allowlisted glb, round trip and reshapes Summary

**`ship.sh export <slug>` now validates a Blender master, writes its changes (reshapes included) back to `deckplan.yaml` as minimal diffs, replaces the master with a copy that follows them and delivers a `model.glb` that holds only the hull family and props with allowlisted extras and the ship rotation once on the root node, and every failing step stops everything with a truthful exit code.**

## Performance

- **Duration:** ~45 min (start time was not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto)
- **Files:** 2 created, 2 modified
- **Commits:** 4 (measured from the plan ledger)

## Accomplishments

- `export_ship.py` is now a two-mode script. `extract` reads every owned object (rooms, corridors, doors, hull plates, deck empties) in the ship root's local frame through `mesh_outline`, lists its findings in `errors` and exits 0 so the host reports all of them, and refuses (`REFUSAL_EXIT`) only a master of the wrong format or slug. It checks the A20 frame rules (root XY, scale and Z rotation, root tilt, deck empties moved in XY or rotated or scaled) and computes a union outline only for a multi-rect room with a piece that no longer reads as a rect.
- `glb` mode rebases baselines and the fingerprint from `stage.json` in memory, follows every renamed room with `master_ops.convert_room`, saves a copy of the master (`copy=True`; the opened master is never saved), reparents props under the root (A32), strips every custom property outside the allowlist from exported objects, their meshes and materials and the scene, writes the glb, reads it back through `extras_violations` and deletes both outputs on a finding.
- `ship.sh export` validates the slug and every option before use (exit 2), requires the master (exit 2, "run ship.sh import first"), and runs extract, stage, glb, commit. One shell function runs Blender with `--background --python-exit-code 1 --disable-autoexec`, logs everything to `<work>/<slug>.log`, prints the key lines and returns Blender's own status.
- 48 Blender-gated and wrapper tests across two files: export, round trip, idempotence, twelve refusals, description-only edit, Python error, nine reshape cases, rotation, prop placement and the profile hull.

## Task Commits

1. Task 1 RED: `b0381c7` test(43-09): add failing export tests for the tracer slice
2. Task 1 GREEN (tracer): `bedfe1c` feat(43-09): two-pass export through ship.sh with an allowlisted glb
3. Task 2: `e875de8` test(43-09): export round trip, idempotence and every refusal
4. Task 3: `5292775` test(43-09): reshape, rotation, prop placement and profile hull exports

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (13 tests, none skipped, real Blender 5.3.0) and passed before expansion.

## TDD Gate Compliance

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | 10 failures and 1 error; every export case failed with exit 2 "unknown command export" from the prototype `ship.sh`, the source-contract tests failed on the missing `--python-exit-code 1` and `copy=True` | `export_ship.py` and `ship.sh` existed, so the failures are on the missing behaviour, not a missing module |
| 2 | None: the tests passed on arrival | Task 1's extract mode already read every owned object and the host stage already enforced every refusal (plan 06), so the round-trip and refusal behaviour existed; the tests pin it. No `export_ship.py` change was needed |
| 3 | None: the tests passed on arrival | Same reason: the splicer (plans 01, 04, 14), `mesh_outline`, `master_ops.convert_room` and the export slice of task 1 already carried every reshape, rotation and prop case. The tests pin them |

`gsd_run check tdd-red-evidence` was not run (RED output was classified by hand from the failing assertions).

## Deviations from Plan

### Interpretation choices

**1. [Interpretation] Tasks 2 and 3 have no RED commit**
- Task 1's tracer implemented both passes in full and the host-side rules already existed, so the task 2 and task 3 tests were green when first run (after fixing two defects in the tests themselves: a YAML cut at `total_decks:` instead of the `decks:` key, and a file truncated by `open('w')` before its content was read). Each assertion compares exact YAML text, so a pass is not vacuous.

**2. [Interpretation] "The master file is unchanged by the export" (prop test)**
- `ship.sh export` replaces `ship.blend` with a saved copy by design (new baselines, new fingerprint, a `.blend1` backup). The prop test therefore asserts that the backup holds the pre-export master bytes and that the exported master still has the prop unparented; the reparenting to the root exists only in the in-memory scene that is written to the glb.

**3. [Interpretation] `ship.sh` other commands**
- `import` and `check` print "not available yet (plan 43-13)" and `build` "retired", all exit 2. The old `build` could not survive the rewrite of `export_ship.py`.

**4. [Interpretation] A32 generalised**
- A prop whose parent is not exported (a deck, a room) is also reparented to the root keeping its world matrix, because the glTF exporter would otherwise write it at the top level with a world transform and the rotated root would not carry it.

Otherwise the plan was executed as written. No file outside `files_modified` was changed and no bug in plan 12's modules turned up. `ruff` is not installed here, so lint was not run.

## Issues Encountered

- A first draft of the reshape test file was lost when a heredoc closed on an inner triple quote; it was rewritten with the editor instead. No effect on the delivered files.

## Known Stubs

None.

## Threat Flags

None. T-43-23 is mitigated and tested (hull family plus props only, strip on objects, meshes, materials and scene, read-back deletes the outputs; the canary `gm_secret` on all four carriers never reaches the glb). T-43-24 (slug regex before any path, every expansion quoted, options parsed explicitly; a bad slug and an unknown option exit 2 before Blender runs). T-43-25 (`--disable-autoexec` on every Blender call; source and command-line tests). T-43-26 (log file then filter, Blender's status returned; a fake Blender exiting 7 makes `ship.sh` exit 7). T-43-34 (reads in the root frame; unedited rotated export leaves the YAML bytes and glb vertex bounds equal to the rotation-0 ship).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_blender_export.py"`: 32 tests, OK, none skipped.
- `python3 -m unittest discover -s tools/blender/tests -p "test_blender_reshape.py"`: 16 tests, OK, none skipped.
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 639 tests, OK (Blender 5.3.0 present), none skipped.
- `git status --short data`: prints nothing (every export ran in a temporary ship directory).

## Next Phase Readiness

Plan 13 adds `import` and `check` to the same `ship.sh` (reuse its `native`, `blender_run` and option loop) and must keep the `export` section as is; the README (plan 10) should state that a glb root node already carries the ship rotation, so Phase 44 must not rotate it again. The committed `model.glb` files are not regenerated in this phase (A21).

## Self-Check: PASSED

- FOUND: tools/blender/export_ship.py, tools/blender/ship.sh, tools/blender/tests/test_blender_export.py, tools/blender/tests/test_blender_reshape.py
- FOUND commits: b0381c7, bedfe1c, e875de8, 5292775
