---
phase: 38-scene-contract-and-3d-generation
plan: 14
subsystem: ui
tags: [react, ship3d, dev-switch, surface-choice, gap-closure, vitest, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 12 surfaceChoice.ts and both EncounterView callers, plan 11 Ship3DView fault gate and glb routing, plan 10 scene adapters
provides:
  - show3D with required hasCentre and drawable arguments (a caller cannot omit them; tsc rejects it)
  - hasCentreOf(input) and drawableOf(input, isGM, roomVisibility) exported from surfaceChoice.ts
  - player and GM EncounterView keep the 2D map for a deck map with no usable centre or an empty model
affects: [38-15, 38-16, 38-VERIFICATION gap 1 re-check, 39 3D encounter view]

actuals:
  tokens: 5700
  tasks: 2
  commits: 4

plan_head_before: c363bf8ac1b0d4e17609634e6f38591bf9f10a42
plan_head_after: 6f57a85e1186eda609c1a6305a5861a84c70867d

tech-stack:
  added: []
  patterns:
    - "Surface choice asks the real model builder: drawableOf makes the same buildSceneModel call Ship3DView makes, so the fog rules are never copied"
    - "Fail-closed arguments: hasCentre and drawable are required booleans on Show3DArgs, so an omitted check is a compile error"

key-files:
  created: []
  modified:
    - src/components/domain/ship3d/surfaceChoice.ts
    - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
    - src/components/domain/encounter/EncounterView.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
    - src/components/gm/views/EncounterView.tsx
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - codemaps/frontend.md

key-decisions:
  - "A glb map needs neither a centre nor drawable nodes (D-08, D-15); the fault gate in Ship3DView still runs first"
  - "drawableOf counts a fault as drawable, because Ship3DView shows the fault screen for it, so a faulted deckplan with a centre keeps the 3D surface and its refusal"
  - "A faulted deckplan with no centre and no glb falls to the 2D map, which refuses it with its own DeckplanFaultScreen (D-02, D-12, D-17)"
  - "Ship3DView and buildSceneModel are untouched: the fix is at the surface choice, they stay the safety net"

requirements-completed: [GEN-01, GEN-04]

duration: 6 min
completed: 2026-12-03
---

# Phase 38 Plan 14: Surface rule needs a centre and something to draw Summary

**`show3D` now takes required `hasCentre` and `drawable` arguments, so with the dev switch on a deck map with no usable ship centre, or a player map whose model would hold nothing, keeps the 2D map instead of a blank pane (Gap 1, WR-01).**

## Accomplishments

- `surfaceChoice.ts`: `Show3DArgs.hasCentre` and `Show3DArgs.drawable` (required), `hasCentreOf` (true only when `settings.gridCenter` is an array, the same truthiness `buildSceneModel` uses) and `drawableOf` (builds the model `Ship3DView` would build for this viewer, true for a fault or at least one node). The glb branch is unchanged.
- Both `EncounterView`s pass the new arguments; `drawable` is memoized beside the scene input (player: on `sceneInput`, `isGM`, `roomVisibility`; GM: on `gmInput`).
- Second blank-pane route closed: a player map with a centre, every room unrevealed (how every new encounter starts) and no hull has zero nodes and now stays 2D until the first room is revealed. A hull shell alone keeps 3D (GEN-04); the GM keeps hidden rooms and is never affected (D-09).
- Tests on all three levels: unit (`show3D`, `hasCentreOf`, `drawableOf`), both EncounterView surfaces, and `Ship3DView` (fault before centre, glb without centre, empty safety net).
- `codemaps/frontend.md` dev-switch bullet updated.

## TDD record

- **RED** (`b7d2a02`): 16 new tests failed. The target player test "falls back to the 2D map when the map has a deck with rooms but no usable centre" failed on its planned assertion (`expected <div data-testid="ship3d"> to have a length of +0 but got 1`), which reproduces Gap 1. The two new `show3D` cases failed with `expected true to be false`. The `hasCentreOf` and `drawableOf` cases failed with `... is not a function` (missing export), which is the intended RED for a new symbol. Semantic assessment: every failing test names the planned behaviour and none failed on a syntax, import or fixture fault. The formal `check tdd-red-evidence` classifier was not run: the plan is `type: execute` with `tdd="true"` tasks, not `type: tdd`, and the evidence is recorded here.
- **GREEN** (`fb5db22`): all 41 tests in the two target files pass, `pnpm run typecheck` exits 0.
- **Task 2 tests** (`cf1f6e1`) needed no source change, as the plan states. GUARD MUTATION: reverting the deck branch to `deckCount >= 1` alone turned 5 tests red (player "no usable centre", player fault with no centre, player "nothing revealed", GM "no usable centre" and GM absent `model_settings`); restored afterwards.

## Task Commits

1. Task 1 (tracer) RED: `b7d2a02` test(38-14)
2. Task 1 (tracer) GREEN: `fb5db22` fix(38-14)
3. Task 2 tests: `cf1f6e1` test(38-14)
4. Task 2 codemap: `6f57a85` docs(38-14)

Tracer gate: verify is automated-only; re-run at end of Task 1 (surfaceChoice and player dev3d tests plus typecheck) passed, so expansion went ahead.

## Verification

- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views`: 59 files, 1494 tests pass.
- `pnpm run typecheck`: exits 0.
- Acceptance greps: `hasCentre` 5 in surfaceChoice.ts, `hasCentreOf` 2 in each EncounterView, `drawable` 5, `drawableOf` 2 in each EncounterView and 11 in the unit test, "no usable centre" 3 (GM), 3 (player), 4 (Ship3DView), "nothing revealed" 3, "every room hidden" 1, codemap `hasCentre` 2 and `drawable` 2.

## Deviations from Plan

None - plan executed exactly as written. One note: the plan's wording "manifest hull set to a polygon" was implemented as `{ polygon: [[-1,-1],[20,-1],[20,12],[-1,12]] }`, the `HullDef` shape the loader accepts.

## Known Stubs

None.

## Threat Flags

None. T-38-32 (blank pane) and T-38-33 (fault with no centre) are mitigated as planned.

## Issues Encountered

None. The `<human-check>` in Task 2 (build, restart with `JANUS_DEV_3D=True`, hard refresh, check a centre-less map and a new encounter on the player display) was not run by the executor; it is a manual step for the phase re-verification.

## Self-Check: PASSED

All four commits resolve in `git log`, and all eight modified files are present.
