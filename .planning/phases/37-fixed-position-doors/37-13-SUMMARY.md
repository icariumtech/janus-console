---
phase: 37-fixed-position-doors
plan: 13
subsystem: blender-exporter
tags: [doors, blender, exporter, parity, vitest, fail-fast]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "doorValidator.ts, normalizeDoorsLenient, DOOR_STATUSES, DOOR_ALERT_STATUSES (37-08)"
provides:
  - "deckplan_to_json.mjs refuses structural door errors (ERROR door ... on stderr, exit 1, no output) and places doors through normalizeDoorsLenient"
  - "--src PATH flag for the exporter input step"
  - "overlap_pair.deckplan.yaml frozen exporter fixture"
  - "doorStatusParity.test.ts: set-equality guard across core/door_contract.py, TypeScript, export_ship.py and DoorStatusPopup, with parser mutation tests"
affects: [37-12]

requirements-completed: [DOOR-02, DOOR-04]

actuals:
  tokens: 6000
  tasks: 2
  commits: 2
plan_head_before: 98b747a04be83b286b7aa35ffd5f0d0f361326d4
plan_head_after: 0068f78195dee5cccd1542c42489d4e8af646717
commits: 2

tech-stack:
  added: []
  patterns:
    - "Build tool loads the app's own validator and lenient normalizer through vite.ssrLoadModule so the exporter and the 2D renderer share one rule"

key-files:
  created:
    - core/tests/fixtures/doors/exporter/overlap_pair.deckplan.yaml
    - src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts
  modified:
    - tools/blender/deckplan_to_json.mjs
    - tools/blender/export_ship.py

key-decisions:
  - "The exporter drops the later of two overlapping doors with a WARN line, via the same normalizeDoorsLenient the renderer uses; the overlap rule is not re-implemented in the script"
  - "Structural errors close the Vite server and exit 1 before any scene is built, so no output JSON is left behind"

coverage:
  - id: D1
    description: "Exporter input step exits non-zero naming each structural door error and writes no JSON; four shipped ships still export"
    requirement: DOOR-02
    verification:
      - kind: other
        ref: "node tools/blender/deckplan_to_json.mjs base_alpha --src core/tests/fixtures/doors/legacy/base_alpha.deckplan.yaml (exit 1, ERROR door command_center_door_0, no JSON); somnus, patrol_gunboat, cronus, demeter exit 0"
        status: pass
    human_judgment: false
  - id: D2
    description: "Exporter draws exactly the doors the renderer draws: overlap fixture keeps overlap_a and overlap_c, warns on overlap_b; no shipped ship loses a door"
    requirement: DOOR-04
    verification:
      - kind: other
        ref: "node tools/blender/deckplan_to_json.mjs overlap_pair --src core/tests/fixtures/doors/exporter/overlap_pair.deckplan.yaml"
        status: pass
    human_judgment: false
  - id: D3
    description: "One door status list guarded across Python, TypeScript, exporter and popup, and the parser itself mutation-tested"
    requirement: DOOR-04
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts"
        status: pass
      - kind: unit
        ref: "core.tests.test_door_contract"
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-12-02
---

# Phase 37 Plan 13: Exporter Fail-Fast and Status Parity Summary

**The Blender exporter input step now refuses structural door errors the way a save does and places doors through the renderer's own `normalizeDoorsLenient` (overlap dropped with a WARN), and a vitest parity guard keeps the five door statuses identical across Python, TypeScript, the exporter and the popup.**

## Performance

- **Duration:** about 8 min
- **Completed:** 2026-12-02T17:12Z
- **Tasks:** 2
- **Files modified:** 4 (2 created, 2 modified)

## Accomplishments

- `deckplan_to_json.mjs` takes an optional `--src PATH` (old two-argument form still works), runs `validateDoorStructure` before building the scene, prints `ERROR door <name> ...` per fault, closes Vite and exits 1 with no output file.
- Per deck it calls `normalizeDoorsLenient(deck.doors, deck.rooms)`; dropped entries become `WARN` lines (geometry drops and the later of an overlapping pair). The old per-door normalizer import and try/catch loop are gone; the header no longer mentions relational doors or position overrides.
- Verified end to end: somnus, patrol_gunboat, cronus and demeter exit 0 with no overlap warning (demeter's corridor_2_b/corridor_2_b door is a WARN, not an error); the frozen legacy base_alpha fixture exits 1 naming `command_center_door_0` and writes nothing; the `overlap_pair` fixture builds exactly `overlap_a,overlap_c` and warns about `overlap_b`; a missing `--src` file exits 1 with the no-deckplan message.
- `doorStatusParity.test.ts` (12 tests): set equality of `core/door_contract.py`, `export_ship.py` literal and `DoorStatusPopup` STATUS_OPTIONS against TypeScript `DOOR_STATUSES`, `DOOR_ALERT_STATUSES` subset, retired sixth word absent from the three TypeScript files, at-least-five-words guard, and parser mutation tests (sixth word added, one dropped, comments ignored). Changing the `export_ship.py` literal was confirmed to fail the test.
- `export_ship.py` gains one guard comment line above `DOOR_STATUSES`; the value is unchanged.

## Task Commits

1. **Task 1: exporter refuses structural door errors and drops what the renderer drops** - `f2135db` (feat)
2. **Task 2: parity test and guard comment** - `0068f78` (test)

Task 1 was a tracer; in auto mode its `<verify>` commands were re-run and passed before Task 2 started.

## Files Created/Modified

- `tools/blender/deckplan_to_json.mjs` - `--src`, fail-fast structural check, lenient door placement
- `core/tests/fixtures/doors/exporter/overlap_pair.deckplan.yaml` - frozen two-room fixture with three position doors, one overlapping pair
- `src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` - TypeScript half of the status list guard
- `tools/blender/export_ship.py` - guard comment only

## Decisions Made

- Overlap handling stays solely in the normalizer (37-08); the exporter reports what it returns.
- Schema Sync: no docs/schemas change (build tool input step and a test only), as the plan states.

## Deviations from Plan

**1. [Process] Task 2 had no RED commit.** The parity test guards behavior that already holds (statuses already equal), so it passes immediately and cannot fail first without breaking a source file. Its value was demonstrated instead by a mutation run (an extra word in the `export_ship.py` literal made the exporter parity test fail) and by the parser mutation tests. Test and guard comment were committed together as one `test` commit.

**Total deviations:** 0 auto-fixed, 1 process note. **Impact on plan:** none.

## Issues Encountered

None. The full vitest suite (1123 tests), `pnpm run typecheck` and `core.tests.test_door_contract` all pass.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plan 37-12 (Blender builds) can run the exporter input step; it now fails loudly on a structurally bad deckplan and builds exactly the doors the map draws.

## Self-Check: PASSED

Created files exist (overlap_pair fixture, doorStatusParity.test.ts); commits f2135db and 0068f78 are ancestors of HEAD.

---
*Phase: 37-fixed-position-doors*
*Completed: 2026-12-02*
