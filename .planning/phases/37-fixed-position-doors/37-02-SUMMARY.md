---
phase: 37-fixed-position-doors
plan: 02
subsystem: tooling
tags: [node, vite-ssr, deckplan, doors, snapshot, oracle]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "plan 37-01 door contract (not used by this plan's code)"
provides:
  - "tools/door_snapshot.mjs: record, verify-snapshot and compare subcommands driven by the app's own doorNormalizer via Vite SSR"
  - "core/tests/fixtures/doors/before_snapshots.json: per-door oracle of all 210 doors in the six shipped deckplans, taken before the normalizer drops along"
  - "core/tests/fixtures/doors/legacy/*.deckplan.yaml: six byte-identical frozen pre-conversion deckplans for converter tests"
affects: [37-03, 37-04, 37-05, 37-06, 37-08]

actuals:
  tokens: 25000
  tasks: 2
  commits: 2
plan_head_before: 7ac76b8b570ac8e181b15112cba1cae191abc567
plan_head_after: 6fdc1fa72b5872d93fdd7228453aafe84cf509bc
commits: 2

tech-stack:
  added: []
  patterns:
    - "Per-door try/catch around normalizeDoor so one bad door is recorded as known-bad instead of dropping a deck"
    - "Oracle recorded by the TypeScript code itself so the Python port is checked against an independent source"

key-files:
  created:
    - tools/door_snapshot.mjs
    - core/tests/fixtures/doors/before_snapshots.json
    - core/tests/fixtures/doors/legacy/campaign_ship.deckplan.yaml
    - core/tests/fixtures/doors/legacy/base_alpha.deckplan.yaml
    - core/tests/fixtures/doors/legacy/cronus.deckplan.yaml
    - core/tests/fixtures/doors/legacy/demeter.deckplan.yaml
    - core/tests/fixtures/doors/legacy/patrol_gunboat.deckplan.yaml
    - core/tests/fixtures/doors/legacy/somnus.deckplan.yaml
  modified: []

key-decisions:
  - "compare checks the id of an unpinned door against its legacy derived id only under --require-new-ids; by default it only requires a non-empty id, because on unchanged data an unpinned door's id IS the derived id and the plan's exit-0 requirement would otherwise be unsatisfiable"
  - "A snapshot door that was known-bad and now normalizes is reported as a mismatch (it must still fail), a known-bad door that still fails is listed but is not an error"

patterns-established:
  - "record is only valid against the pre-phase-37 normalizer; the script header says so and plan 37-08 must not re-record (T-37-04)"

requirements-completed: [DOOR-01]

coverage:
  - id: D1
    description: "Oracle snapshot of every door of the six shipped deckplans through the real normalizer, with counts matching the inventory"
    requirement: "DOOR-01"
    verification:
      - kind: command
        ref: "node tools/door_snapshot.mjs verify-snapshot core/tests/fixtures/doors/before_snapshots.json --expect-doors 210 --expect-along 117 --expect-unpinned 152"
        status: pass
    human_judgment: false
  - id: D2
    description: "Six legacy deckplans frozen byte-for-byte"
    requirement: "DOOR-01"
    verification:
      - kind: command
        ref: "cmp of each core/tests/fixtures/doors/legacy/<slug>.deckplan.yaml against its source"
        status: pass
    human_judgment: false
  - id: D3
    description: "compare is clean on the unchanged data and reports the one known-bad demeter door"
    requirement: "DOOR-01"
    verification:
      - kind: command
        ref: "node tools/door_snapshot.mjs compare --snapshots core/tests/fixtures/doors/before_snapshots.json"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 02: Door snapshot oracle Summary

**Node oracle that records every door of the six shipped deckplans through the app's own Vite-SSR-loaded doorNormalizer, plus six frozen legacy deckplans, so the Python converter port can be checked against an independent before-state.**

## Accomplishments

- `tools/door_snapshot.mjs` with `record`, `verify-snapshot` and `compare`. It loads `doorNormalizer.ts` through Vite SSR exactly as `tools/blender/deckplan_to_json.mjs` does, and normalizes each door in its own try/catch.
- `before_snapshots.json` holds 210 doors: campaign_ship 20, base_alpha 5, cronus 83, demeter 70, patrol_gunboat 14, somnus 18. 117 are `along`, 152 have no authored id, and one is known-bad (demeter deck_b door #4, rooms corridor_2_b twice, position (14.5, 66) not on a shared edge).
- Six deckplans copied byte-for-byte under `core/tests/fixtures/doors/legacy/` (verified with `cmp`).
- `compare` against the unchanged repo data reports 210 checked, 0 mismatches, 1 known-bad, exit 0.
- Tracer task: recorded and machine-verified for base_alpha only (5 doors, 3 along, 0 unpinned) before expanding to all six.

## Task Commits

1. Task 1 (tracer): oracle script, base_alpha only - `bfc133a`
2. Task 2: all six deckplans recorded and compare proven clean - `6fdc1fa`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] compare's "id different from derived_id" rule contradicts the exit-0-on-unchanged-data requirement**
- **Found during:** Task 1 (designing compare)
- **Issue:** The plan says an unpinned door's current id must be non-empty and different from the legacy derived id, and also that compare exits 0 on the unchanged data. On unchanged data an unpinned door's id equals the derived id, so both cannot hold.
- **Fix:** Default compare requires a non-empty id only. The different-from-derived check is available as `--require-new-ids` for use after plan 37-06 converts the data.
- **Files modified:** tools/door_snapshot.mjs
- **Commit:** bfc133a

**Note (not a deviation in outcome):** the plan's inventory text says cronus has 82 doors; the snapshot has 83 (82 `along` plus 1 `position` door with an authored id). The plan-level totals (210 / 117 / 152) are exact.

**Total deviations:** 1 auto-fixed (1 bug in plan wording). **Impact:** none on deliverables; plan 37-06 should run compare with `--require-new-ids`.

## Issues Encountered

None. The Vite CJS-API deprecation notice is printed on every run and is harmless (same as the Blender exporter).

## Known Stubs

None.

## Threat Flags

None. The script reads only repo YAML, no network, no new dependency.

## Next Phase Readiness

Plans 37-03 to 37-05 can port the geometry against `before_snapshots.json`; plan 37-06 converts the data and uses `compare --require-new-ids --print-id-map`. Do not re-run `record` after plan 37-08 changes the normalizer.

## Self-Check: PASSED
