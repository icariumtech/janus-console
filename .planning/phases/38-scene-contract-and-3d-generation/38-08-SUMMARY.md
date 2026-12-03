---
phase: 38-scene-contract-and-3d-generation
plan: 08
subsystem: ui
tags: [typescript, three, door-bar, rotation-golden, parity, vitest, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 03 scene contract (gridToWorld, deckFloorY, shipRootRotationY, resolveDeckSpacing, layer constants) and SceneDoorNode
provides:
  - generate/doors.ts (doorBarPlacement and doorBarGeometry, fail-soft)
  - doorGoldens, rotationGolden, contract and parity tests pinning the contract against independent oracles
affects: [38-10 viewer-aware model, 38-11 generated-ship renderer, 43 Blender rotation rule adoption]

actuals:
  tokens: 4834
  tasks: 2
  commits: 3

plan_head_before: daa3b2e8d55d0cb21053c8bae835eee13fa7d5cd
plan_head_after: 3e1bde9834ec1e53751ab9d7f548bc4e99bd625f

tech-stack:
  added: []
  patterns:
    - "Sign proof by oracle: ship-root rotation checked against topDownProjection at 90 and 270, with a reversed-sign negative control that must disagree there and agree at 0 and 180"
    - "Source-text parity with mutation-tested Python parsers (changed value, removed line, commented line)"

key-files:
  created:
    - src/components/domain/ship3d/scene/generate/doors.ts
    - src/components/domain/ship3d/scene/__tests__/doorGoldens.test.ts
    - src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts
    - src/components/domain/ship3d/scene/__tests__/contract.test.ts
    - src/components/domain/ship3d/scene/__tests__/parity.test.ts
  modified: []

key-decisions:
  - "doorBarPlacement validates floorY as well as x, y, angle and width; any unusable number gives null plus exactly one console.warn naming the door"
  - "rotationY is the plain -angle in radians (the Blender -radians(angle) sign); the bar's local +x then lands on (cos a, 0, sin a), the 2D along-wall vector"
  - "contract.ts needed no change: every golden passed against the plan 03 implementation"

patterns-established:
  - "Door bar: BoxGeometry(width, DOOR_H, DOOR_T) at gridToWorld(x, y) with Y = floorY + DOOR_H / 2, rotated -angle about Y"

requirements-completed: []

coverage:
  - id: D1
    description: "Door bar geometry and placement: width by 0.3 by 0.35 box centred 0.15 above the floor, long axis along (cos a, sin a) at 0, 45 and 90 degrees, [4.5, 0.15, -4.5] and -pi/2 for the (14, 1.5) angle 90 door"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/doorGoldens.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Ship-root rotation sign equals the 2D top-down projection at 90, 180 and 270 for three corners; the reversed sign disagrees at 90 and 270 and agrees at 0 and 180"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Deck height (level - lowest) * spacing and the 3.2 spacing fallback: one warning for 0, -1, NaN, Infinity, true and '3.5', none for undefined; DOOR_STATUSES is the very same array object as the types file list"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/contract.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "CIRCLE_SEGMENTS, FLOOR_T, ROOM_T, DOOR_H, DOOR_T and the 3.2 default equal the numbers parsed from holo_lib.py and deckplan_to_blend.py; parsers are mutation-tested"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/parity.test.ts"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 08: Door bars and Blender-parity goldens Summary

**Fail-soft door bar generator at the Blender marker size, plus headless goldens that pin the ship-root rotation sign to the 2D top-down projection (with a reversed-sign negative control) and every contract constant to the Blender source text.**

## Performance

- **Duration:** about 6 min
- **Started:** 2026-12-03T19:38:30Z
- **Completed:** 2026-12-03T19:45:00Z
- **Tasks:** 2 (both TDD)
- **Files modified:** 5 (all created)

## Accomplishments

- `doors.ts`: `doorBarPlacement(node, centre)` returns `{position, rotationY, size}` with `position = [X, floorY + DOOR_H / 2, Z]` from `gridToWorld`, `rotationY = -angle` in radians and `size = [width, 0.3, 0.35]`; a door with a non-finite x, y, angle or floor, or a non-positive width, gives `null` with one `console.warn` and never throws. `doorBarGeometry` returns the matching `BoxGeometry`, or `null`.
- Direction and height are pinned to the 2D `mapView.doorTransform` along-wall vector and the Blender marker (`deckplan_to_blend.py` lines 325-336): the (14, 1.5) angle 90 door with centre (9.5, 6) lands at `[4.5, 0.15, -4.5]` with `rotationY` -pi/2, and the local +x axis equals `(cos a, 0, sin a)` at 0, 45 and 90 within 1e-9.
- `rotationGolden.test.ts` applies `Matrix4.makeRotationY(shipRootRotationY(deg))` to the world offset and matches `topDownProjection({unitSize: 1, rotation: deg})` at 90, 180 and 270 for three corners. The reversed sign disagrees at 90 and 270 and is indistinguishable at 0 and 180, so the proof rests on the quarter turns (D-01). A live mutation (flipping the sign in `contract.ts`) failed 5 tests; the file was restored afterwards.
- `parity.test.ts` reads `CIRCLE_SEGS`, `FLOOR_T`, `ROOM_T`, `DOOR_H`, `DOOR_T` and the `deck_spacing` default from the Blender sources. Live mutations of `CIRCLE_SEGMENTS`, `ROOM_T`, `DEFAULT_DECK_SPACING` and `DOOR_T` in `contract.ts` each failed the parity file; the file was restored afterwards. No Blender file was touched (D-03).

## Task Commits

1. **Task 1 RED:** `a2bf8bb` test(38-08): add failing door bar goldens, rotation sign goldens and contract tests
2. **Task 1 GREEN:** `dd91bb8` feat(38-08): build door bars across doorways at the Blender marker size
3. **Task 2:** `3e1bde9` test(38-08): pin scene contract constants to the Blender source text

No REFACTOR commits were needed.

## TDD Gate Compliance

- **Task 1 RED:** a stub `doors.ts` (returns null, never warns) was committed with the tests. 14 of 37 tests failed; the rotation, contract and 23 other tests passed because `contract.ts` from plan 03 already satisfies them. Target `door bar failing soft > skips a door with a bad zero width using exactly one warning` failed on `expected "warn" to be called 1 times, but got 0 times`. `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`tap-flat`, qualified target name). Semantic assessment: the target ran and failed on the planned assertion for the intended reason (no implementation).
- **Task 1 GREEN:** 37 tests pass; one test I wrote initially compared Float32 geometry bounds at 1e-9 and failed at 1.2e-8, so the test precision was relaxed to 6 digits (test defect, not an implementation defect).
- **Task 2:** no RED commit exists. The parser helpers live inside the test file and the constants already equal the Blender text, so the file passes on first run; there is no implementation to be missing. The tests were instead proven able to fail by four live mutations of `contract.ts` (see above) and the in-file mutation checks. This is a gate gap flagged here rather than a fabricated RED.
- **Plan verification:** `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` passes (11 files, 221 tests); the two parity files run 29 tests; the full suite passes (53 files, 1371 tests); `pnpm run typecheck` exits 0. Acceptance greps: `makeRotationY` appears 2 times and `270` 4 times in `rotationGolden.test.ts`.

## Files Created/Modified

- `src/components/domain/ship3d/scene/generate/doors.ts` - door bar placement and geometry
- `src/components/domain/ship3d/scene/__tests__/doorGoldens.test.ts` - 15 tests
- `src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts` - 9 tests
- `src/components/domain/ship3d/scene/__tests__/contract.test.ts` - 13 tests
- `src/components/domain/ship3d/scene/__tests__/parity.test.ts` - 17 tests

## Decisions Made

See `key-decisions`. `contract.ts` was left unchanged: no golden exposed a defect in it.

## Deviations from Plan

None - plan executed exactly as written. The one latitude taken: `doorBarPlacement` also rejects a non-finite `floorY`, which the plan does not list but which would otherwise produce a NaN position.

## Issues Encountered

- `.venv/bin/ruff` is not installed, so ruff was skipped; this plan changes TypeScript only.
- The tap-flat RED evidence needed the fully qualified test name as the target (`file > describe > test`) before the classifier matched it.

## Known Stubs

None. The RED stub `doors.ts` was replaced in the GREEN commit.

## Threat Flags

None. T-38-06 is mitigated (rotation goldens against the 2D projection, parity tests against the Blender text, both mutation-tested) and T-38-28 is mitigated (finite and positive checks, one warning, never throws, asserted). T-38-SC: no package installed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plans 10 and 11 can place door bars with `doorBarPlacement` and rotate the ship root once with `shipRootRotationY`; both are now pinned to independent oracles.
- `requirements.ready-ids` reports GEN-01 and GEN-02 as blocked (sibling plans still pending), so they were not marked complete.
- Nothing in `ShipHologram` or the glb render path changed, and no Blender script was touched. The `<human-check>` items needing a real WebGL browser are left to the phase verifier.

## Self-Check: PASSED

All 5 created files exist; commits a2bf8bb, dd91bb8 and 3e1bde9 are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
