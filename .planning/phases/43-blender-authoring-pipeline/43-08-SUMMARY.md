---
phase: 43-blender-authoring-pipeline
plan: 08
subsystem: tools/blender
tags: [blender, bpy, hull-profile, engines, pods, first-import, refusal, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 02 hull_profile.py (solve_profile, parse_engines, HullTooSmall, ProfileError)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 05 fixed cronus (profile and four pods) and somnus (two cylinders) model.yaml"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 07 deckplan_to_blend.py, starter_hull.build_starter_hull dispatch point, scene_fixture"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 11 blender_harness (run_blender, ship_errors, ship_result)"
provides:
  - "tools/blender/hull_from_profile.py as a library: section, loft, add, build_profile_hull, build_engines (no module-level work, no wipe, no save)"
  - "tools/blender/starter_hull.py: plan_hull (solve and parse before anything is built) and the profile and engine branches of build_starter_hull"
  - "tools/blender/tests/test_blender_hull.py with fixtures model_profile.yaml and model_profile_small.yaml"
affects: [43-09, 43-12, 43-13]

actuals:
  tokens: 12000
  tasks: 3
  commits: 6

plan_head_before: 962ef2df5b1ef98661723619f4757782602956d2
plan_head_after: 81507829f427530ed14fafde9c7efe4e9cc45aa5

tech-stack:
  added: []
  patterns:
    - "The same pure solver the check command runs gates the Blender import: starter_hull.plan_hull solves the profile and parses the engines first and raises Refusal, so a too-small profile saves nothing in a real import and in a dry-run"
    - "One engine builder by kind (cylinder with optional glow disc, pod with outline and optional ring), with or without a hull_profile"
    - "Hull-side objects carry janus_type hull / engine / engine_glow / outline and no janus_id or baseline; they are built once"

key-files:
  created:
    - tools/blender/tests/test_blender_hull.py
    - tools/blender/tests/fixtures/model_profile.yaml
    - tools/blender/tests/fixtures/model_profile_small.yaml
  modified:
    - tools/blender/hull_from_profile.py
    - tools/blender/starter_hull.py
    - tools/blender/tests/test_blender_import.py
    - docs/schemas/schema-ships.md

key-decisions:
  - "A profile hull replaces both the lofted default hull and the deck-only hull modules (A19, as the prototype removed every hull object); cylinder and pod engines are built either way"
  - "plan_hull runs first in build_starter_hull, so a refusal happens before one hull-side object exists; the importer's single save is never reached"
  - "build_engines takes an extra chamfer keyword (default 0.3); with a profile the pods use the profile chamfer exactly as the prototype did"
  - "starter_hull reloads hull_profile and hull_from_profile itself, so deckplan_to_blend.py was not edited (it is shared with plan 12)"

patterns-established:
  - "plan_hull(ship, overrides) -> (engines, solved): every fault that can refuse the hull side is found before building"

requirements-completed: [GEN-03]

coverage:
  - id: D1
    description: "A ship with a hull_profile gets a station-loft Hull with an edges-only Hull_Lines outline on first import, built from the solver the check command runs"
    requirement: GEN-03
    verification:
      - kind: integration
        ref: "tools/blender/tests/test_blender_hull.py#ProfileHullTest"
        status: pass
    human_judgment: false
  - id: D2
    description: "A first import whose profile is too small exits REFUSAL_EXIT with SHIP_ERROR lines (room, deficit with three decimals) and saves no master, in a real import and in --dry-run"
    requirement: GEN-03
    verification:
      - kind: integration
        ref: "tools/blender/tests/test_blender_hull.py#SmallProfileRefusalTest"
        status: pass
    human_judgment: false
  - id: D3
    description: "Every engine is built from the one engines list by kind: cylinder with optional glow disc, pod with outline and optional ring, with or without a hull_profile"
    verification:
      - kind: integration
        ref: "tools/blender/tests/test_blender_hull.py#EnginesTest"
        status: pass
    human_judgment: false
  - id: D4
    description: "The hull and pods are built once and a later import never rebuilds them"
    verification:
      - kind: integration
        ref: "tools/blender/tests/test_blender_hull.py#FirstImportOnlyTest"
        status: pass
    human_judgment: false
  - id: D5
    description: "The committed cronus (profile, four pods with rings) and somnus (two cylinders) import on temporary copies of their data with data/ untouched"
    requirement: GEN-03
    verification:
      - kind: integration
        ref: "tools/blender/tests/test_blender_hull.py#CommittedShipsTest"
        status: pass
    human_judgment: false

duration: 40min
completed: 2026-12-24
status: complete
---

# Phase 43 Plan 08: Profile Hull and Engines Summary

**The first import now builds the hull from the pure containment solver (station loft, chamfered 8-sided sections, edges-only outline), refuses a too-small profile before anything is built or saved, and builds every engine by kind (cylinders with glow discs, pods with outlines and rings) from one builder.**

## Performance

- **Duration:** about 40 min
- **Tasks:** 3 (1 tracer, 2 auto), all TDD with a RED commit before GREEN where behavior was added
- **Files modified:** 7

## Accomplishments

- `hull_from_profile.py` is a library: `section`, `loft`, `add`, `build_profile_hull`, `build_engines`. The prototype's module-level execution, scene lookup, old-object removal, JSON read and save are gone; `import bpy` stays at module top.
- `starter_hull.plan_hull` runs the same `solve_profile` and `parse_engines` the `check` command runs and turns `HullTooSmall` and `ProfileError` into a `holo_lib.Refusal`. The driver of plan 07 prints the lines as `SHIP_ERROR` and exits `REFUSAL_EXIT`; the one save is never reached, in a real import and in a dry-run.
- Pods build the prototype's tapered loft (`min(r * 0.8, length / 3)`, four sections at the prototype's scales), an `Engine_<name>_Lines` outline and an optional upright 48 by 10 ring; cylinders build the 24-segment body and the 32-segment glow disc. The cylinder code left `starter_hull.py` (`grep -c create_cone` is 0).
- cronus (profile, four pods with rings, five outlines) and somnus (two cylinders with glow, default lofted hull) import on temporary copies with `git status --short data` unchanged.
- Full suite: `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"` runs 534 tests, OK. `hull_profile.py check cronus` and `check somnus` exit 0.

## Task Commits

1. **Task 1: tracer, profile hull and refusal** - RED `f767643` (test), GREEN `599d6bf` (feat). Tracer verified end-to-end, then expanded.
2. **Task 2: engines by kind, hull first-import-only** - RED `fd2318f` (test), GREEN `6c5d973` (feat)
3. **Task 3: committed ships import** - `1437870` (test; passes on first run because tasks 1 and 2 already built the behavior)
4. **Schema note** - `8150782` (docs)

**Plan metadata:** the docs commit that carries this SUMMARY, STATE.md and ROADMAP.md.

## Files Created/Modified

- `tools/blender/hull_from_profile.py` - importable profile hull and engine builders
- `tools/blender/starter_hull.py` - `plan_hull`, profile branch, engine dispatch to `build_engines`
- `tools/blender/tests/test_blender_hull.py` - pure fixture checks, source contract, profile hull, refusal, engines, first-import-only, committed ships
- `tools/blender/tests/fixtures/model_profile.yaml`, `model_profile_small.yaml` - fitting and too-small profile with a pod (ring) and a cylinder
- `tools/blender/tests/test_blender_import.py` - two plan-07 tests that asserted the old state (pod not built, `create_cone` in `starter_hull.py`) now assert the new
- `docs/schemas/schema-ships.md` - profile replaces the deck-only modules; pods work with or without a profile

## Decisions Made

See frontmatter `key-decisions`. The profile branch skips the deck-only hull modules as well as the lofted shell (A19 read as the prototype behaved: it removed every hull object).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Plan-07 tests asserted behavior this plan changes**
- **Found during:** Task 2
- **Issue:** `test_blender_import.py` asserted `Engine_wing` (a pod) is not built and that `create_cone` is in `starter_hull.py`; both are now false by design.
- **Fix:** Updated the two tests to assert the new behavior (pod built; `create_cone` in `hull_from_profile.py` and absent from `starter_hull.py`).
- **Files modified:** tools/blender/tests/test_blender_import.py
- **Committed in:** 6c5d973

**2. [Rule 3 - Blocking] cronus deckplan uses YAML anchors, which the splicer refuses**
- **Found during:** Task 3
- **Issue:** `scene_fixture.write_inputs` on a copy of `data/ships/cronus` raises `SpliceError` (anchors `&id001`, `&id002`; the open item in deferred-items.md).
- **Fix:** The cronus test writes its temporary copy through a YAML dumper that expands aliases (content unchanged, only the copy). The tracked file is never written.
- **Files modified:** tools/blender/tests/test_blender_hull.py
- **Committed in:** 1437870

**3. [Rule 3 - Blocking] No re-import exists yet, so the first-import-only test cannot assert a merge**
- **Found during:** Task 2
- **Issue:** The plan's "a re-import run" depends on plan 12. Today a second run on an existing master is refused.
- **Fix:** The test hand-edits the master (sentinel on `Hull` and the pod), changes model.yaml to a different profile, runs the importer again and accepts exit 0 or `REFUSAL_EXIT`; it asserts the sentinels, the vertex counts and the `Hull` vertices are unchanged. It keeps its meaning when plan 12 lands.
- **Files modified:** tools/blender/tests/test_blender_hull.py
- **Committed in:** fd2318f

**4. [Rule 2 - Missing critical] A chamfer of 0 would repeat corner points**
- **Found during:** Task 1
- **Issue:** The prototype `section` emits 8 points even when the chamfer is 0 (allowed by the solver: 0 to below 1), giving duplicate corners.
- **Fix:** `section` emits the 4 corners when the cut is zero.
- **Files modified:** tools/blender/hull_from_profile.py
- **Committed in:** 599d6bf

**5. [Docs] Schema note**
- `docs/schemas/schema-ships.md` updated per CLAUDE.md (profile replaces deck-only modules, pods valid without a profile).

---

**Total deviations:** 5 (3 Rule 3, 1 Rule 2, 1 docs)
**Impact on plan:** All needed to keep the suite green or the data model accurate. No scope creep.

## Issues Encountered

- `ship.sh` still runs `hull_from_profile.py` as a script for a `hull_profile` ship; as a library it now does nothing there. Plan 13 rewrites `ship.sh`, so this was left alone.

## Known Stubs

None.

## Threat Flags

None. T-43-40 (partial master after a refusal) is covered by the refusal tests asserting no master file; T-43-22 by `solve_profile` and `parse_engines` guarding counts and finiteness before any builder runs.

## Next Phase Readiness

Plan 12 (re-import) must keep the hull-side objects untouched; `FirstImportOnlyTest` already pins that. The cronus de-alias open item remains for plan 12 or 13 if cronus is to go through the real splicer.

## Self-Check: PASSED

- FOUND: tools/blender/hull_from_profile.py, tools/blender/starter_hull.py, tools/blender/tests/test_blender_hull.py, tools/blender/tests/fixtures/model_profile.yaml, tools/blender/tests/fixtures/model_profile_small.yaml
- FOUND commits: f767643, 599d6bf, fd2318f, 6c5d973, 1437870, 8150782
