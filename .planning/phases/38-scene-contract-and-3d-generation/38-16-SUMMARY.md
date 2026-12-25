---
phase: 38-scene-contract-and-3d-generation
plan: 16
subsystem: ui
tags: [three.js, react, model-key, fault-gate, gap-closure, tdd]
status: complete

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 10 buildSceneModel and sceneFault, plan 11 generated parts (GeneratedShip rebuilds on model.key)
provides:
  - the room accent in the room part of the model key (nodeGeometryKeyPart), so an accents-only change rebuilds and repaints the generated ship
  - failClosed(label, compute) in sceneFault.ts, so a throwing rotation or door validator is a fault, never "no fault"
  - sceneFault.failClosed.test.ts (throwing-validator tests, module mocks isolated in their own file)
affects: [38-VERIFICATION re-check, 38-REVIEW WR-03 WR-04]

actuals:
  tokens: 6500
  tasks: 2
  commits: 4

plan_head_before: 3137d4469593f761e6b83d11aadbddb0fcd10741
plan_head_after: 0a0ccbd1d10bb02ad983d453ad7cbeff851e51ca

tech-stack:
  added: []
  patterns:
    - "The model key fingerprints everything baked into a part at build time (geometry plus room accent); fog, dim and door status stay prop-driven in-place updates"
    - "Fail-closed gate helper vs fail-soft detail helper: the gate treats a throw as a fault, the GM detail lines treat it as missing lines"

key-files:
  created:
    - src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts
  modified:
    - src/components/domain/ship3d/scene/buildSceneModel.ts
    - src/components/domain/ship3d/scene/sceneFault.ts
    - src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts
    - src/components/domain/ship3d/scene/__tests__/buildParts.test.ts

key-decisions:
  - "The accent joins the room key part as `accent: node.userData.accent`; geometryKey drops undefined entries, so unaccented ships hash exactly as before"
  - "A player model holds no node for a hidden room, so a hidden room's accent never reaches a player key (T-38-39) with no extra filtering"
  - "A thrown validator logs a ship3d: console.error and shows the existing fault screen; no new user-facing copy"

requirements-completed: [GEN-01, GEN-02]

duration: 4 min
completed: 2026-12-04
---

# Phase 38 Plan 16: Accent in the model key and a fail-closed fault gate Summary

**The room accent now joins the model key so an accents-only change in model.yaml rebuilds and repaints the generated ship (WR-04), and the 3D fault gate counts a throwing rotation or door validator as a fault instead of "no fault" (WR-03, T-38-38).**

## Accomplishments

- `buildSceneModel.ts`: `nodeGeometryKeyPart` returns `accent: node.userData.accent` for a room; the `SceneModel.key` doc comment now says the key covers geometry and the room accent and never `revealed` or door status. `GeneratedShip` already rebuilds its parts on `model.key`, so no other file changed.
- `sceneFault.ts`: private `failClosed(label, compute)` returns the check result, and on a throw writes a `ship3d:` `console.error` naming the check and returns true. `sceneFault` uses it for the rotation and door checks (the stamped-flag short circuit is unchanged). `safe` stays only for `rotationLinesOf` and `doorMessagesOf`, so the GM detail helpers never throw. No new copy, no new export.
- New tests: "the model key and accents" (three cases), "an accents-only change builds parts with the new accent colour", and `sceneFault.failClosed.test.ts` (7 cases: control, rotation throws, door throws, both throw, stamped flag skips its validator, detail helpers never throw, `buildSceneModel` returns the fault marker and zero nodes for both viewers).

## TDD

- **RED 1** (`a2d4ff6`): the amber-versus-none-versus-hazard key test failed on its planned assertion (`expected 1 to be 3`: all three keys equal). The hidden-room player key test and the unknown-id test passed (guards against over-keying), and the parts colour test passed, proving the build already follows the accent and the key was the only missing link. Semantic assessment: the target test executed and failed on the planned behaviour. `gsd check tdd-red-evidence` was not run (vitest console output read directly).
- **GREEN 1** (`ee6b9f7`, tracer): key, parts, geometryKey and nodeCount suites pass (68 tests). Tracer verified end-to-end (automated-only verify, end-of-phase mode), expansion continued.
- **RED 2** (`a611d1f`): four throwing-validator cases failed with `expected null to deeply equal {...}` (the gate failed open); the control, stamped-flag and detail-helper cases passed. Semantic assessment: the target tests executed and failed on the planned assertion.
- **GREEN 2** (`0a0ccbd`): `failClosed` added; `pnpm vitest run src/components/domain/ship3d` passes (18 files, 369 tests); `pnpm run typecheck` exits 0.

## Verification

- `pnpm vitest run src/components/domain/ship3d`: 18 files, 369 tests pass.
- `pnpm run typecheck`: exits 0.
- Acceptance greps: `accent: node.userData.accent` 1, `the model key and accents` 1, `accents-only change` 1, `safe(false` 0, `failClosed` 3 (definition and two uses), `sceneFault.failClosed.test.ts` present.
- Browser check (accent change repaints, a throwing validator shows the fault screen) was not performed here.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test spies recursed through the mock**
- **Found during:** Task 2 GREEN
- **Issue:** the new test file imported the real modules with a plain `import * as`, which resolves to the mock itself, so the default spy implementation recursed into a stack overflow. Fail-open hid this in RED; once the gate failed closed every case (including the clean control) reported a fault.
- **Fix:** the spies delegate to the unmocked modules through `vi.importActual` in `beforeEach`.
- **Files modified:** src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts
- **Verification:** all 7 cases and the whole ship3d suite pass.
- **Commit:** 0a0ccbd

**Total deviations:** 1 auto-fixed (1 bug in new test code). **Impact:** none on scope; the fix landed in the GREEN commit with the implementation.

## Known Stubs

None.

## Threat Flags

None. T-38-38 (fail-open gate) and T-38-39 (hidden accent in a player key) are mitigated and tested; T-38-SC: no package installed.

## Self-Check: PASSED

- Files: sceneFault.failClosed.test.ts, buildSceneModel.ts, sceneFault.ts, buildSceneModel.test.ts, buildParts.test.ts present.
- Commits a2d4ff6, ee6b9f7, a611d1f, 0a0ccbd are ancestors of HEAD.
