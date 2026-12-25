---
phase: quick-261203-xbm
plan: 01
subsystem: ship3d
tags: [wr-05, fail-closed, dev-switch, tdd]
requires: [38-16]
provides: [guarded-drawableOf, gm-drawable-gated-on-dev_3d]
affects: [src/components/domain/ship3d/surfaceChoice.ts, src/components/gm/views/EncounterView.tsx]
key-files:
  modified:
    - src/components/domain/ship3d/surfaceChoice.ts
    - src/components/gm/views/EncounterView.tsx
    - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
    - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
decisions:
  - "drawableOf fails closed (returns false, logs once with a ship3d: prefix) when buildSceneModel throws"
  - "GM gmDrawable memo is gated on activeView.dev_3d === true; the player view needed no change"
metrics:
  tasks: 3
  completed: 2026-12-04
status: complete
actuals:
  tasks: 3
  commits: 3
plan_head_before: 5ef0bde52c9320dd16dc52093996cf72b034858e
plan_head_after: ef0c0c1d5e91bdeb750cc1e58c01911ac7c1b20c
commits: 3
---

# Quick Task 261203-xbm: WR-05 guard drawableOf Summary

`drawableOf` now catches a `buildSceneModel` throw (an authored `polygon: [1, 2]`), logs once with a `ship3d:` prefix and returns `false`, so the 2D map stays. The GM `gmDrawable` memo only runs with `dev_3d` on.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | 333982b | test(quick-261203-xbm): add failing tests for guarded drawableOf and dev3d-gated GM probe |
| 2 GREEN | e4040fb | fix(quick-261203-xbm): guard drawableOf against buildSceneModel throws and gate GM drawable on dev_3d (WR-05) |
| 3 docs | ef0c0c1 | docs(quick-261203-xbm): mark Phase 38 WR-05 fixed in review disposition |

## What changed

- `surfaceChoice.ts`: try/catch around the builder call in `drawableOf`; doc comments state a throw means "2D map stays".
- GM `EncounterView.tsx`: `const gmDev3d = activeView?.dev_3d === true;` feeds both the memo `(gmDev3d ? drawableOf(gmInput, true) : false)` and `show3D`.
- Player `EncounterView.tsx`: unchanged (its `sceneInput` is already null with the switch off). A regression test pins zero `buildSceneModel` calls.
- 38-REVIEW-DISPOSITION.md: WR-05 `fixed`, `open: 3`, Source cell `quick 261203-xbm (e4040fb)`.

## Verification

- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views`: 60 files, 1519 tests pass.
- `pnpm run typecheck`: clean.
- Acceptance greps: `ship3d:` count 1, `gmDev3d` count 3, `drawableOf(gmInput, true)` count 1.

## Deviations from Plan

**1. [Rule 1 - Bug in test] GM malformed-deck test did not reach the throw**
- **Found during:** Task 2
- **Issue:** The RED GM switch-on case used the shared `deck()` helper, whose sample door trips the door structural fault gate (`sceneFault`) before `roomGeometry` runs, so the model returned a fault (3D surface kept) instead of throwing. Also, the builder only reaches the throw for a deck it iterates, so the malformed room sits on the first deck for the switch-on case (second deck for the switch-off case, per the plan wording).
- **Fix:** the test's `malformed()` helper builds decks with no doors. Verified the corrected test fails against the pre-fix `surfaceChoice.ts` and passes with the fix.
- **Files modified:** `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx` (committed with the GREEN commit e4040fb)

Otherwise the plan executed as written.

## Known Stubs

None.

## Threat Flags

None.

## Self-Check: PASSED

- surfaceChoice.ts, EncounterView.tsx, the three test files and 38-REVIEW-DISPOSITION.md modified and committed.
- Commits 333982b, e4040fb, ef0c0c1 present on gsd/phase-38-scene-contract-and-3d-generation.
