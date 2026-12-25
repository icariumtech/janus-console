---
phase: 38-scene-contract-and-3d-generation
plan: 12
subsystem: ui
tags: [react, ship3d, dev-switch, encounter-view, vitest, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 06 dev3d prop and shared canvas, plan 10 gmSceneInput and playerSceneInput adapters, plan 11 Ship3DView with the fault gate and glb routing
provides:
  - surfaceChoice.ts, the one rule (show3D, deckCountOf) for when a display shows 3D
  - player EncounterView routed through Ship3DView, payload-only input, no hologram prop
  - GM tactical map driven by the dev switch with no 3D HOLO / 2D MAP toggle
  - LocationMapBundle.modelSettings and ActiveView.dev_3d
affects: [38-13 phase gate and codemaps, 39 3D encounter view, 47 retire the 2D renderer]

actuals:
  tokens: 10200
  tasks: 2
  commits: 4

plan_head_before: bfcfdb054e438b90ae2bc1e4ada10d3cb536d5a8
plan_head_after: c2639ec2b16da13728b6ed23b6642be1f4926420

tech-stack:
  added: []
  patterns:
    - "One surface rule: show3D({dev3d, modelUrl, deckCount}) is true only for the exact boolean true plus a glb url or a deck with a room; both displays call it"
    - "Player path builds its scene input from the payload alone (playerSceneInput); GM path from the all-decks listing (gmSceneInput), only while the shown bundle is current"

key-files:
  created:
    - src/components/domain/ship3d/surfaceChoice.ts
    - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
  modified:
    - src/components/domain/encounter/EncounterView.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
    - src/entries/SharedConsole.tsx
    - src/components/gm/views/EncounterView.tsx
    - src/components/gm/views/useLocationMapBundle.ts
    - src/types/gmConsole.ts

key-decisions:
  - "show3D tests the dev flag with !== true, so 'True', 1 and 'true' all stay 2D; the server already sends a real boolean"
  - "The player EncounterView's own copy of GeneratedHologram (plan 06) is deleted; Ship3DView carries the content-memoised wrapper"
  - "The GM scene input is null until the bundle is current, so a ship is never drawn for another location while the new one loads (T-38-24)"
  - "REVEAL ALL, HIDE ALL and the deck select stay on the GM map in 3D mode; only the toggle button went"

patterns-established:
  - "Surfaces pass input, modelUrl, live roomVisibility, doorStatus, currentDeckId, isGM and label to Ship3DView and nothing else; the fault gate lives inside it"

requirements-completed: []

coverage:
  - id: D1
    description: "show3D is false unless the dev switch is exactly true, glb maps included; with the switch on it needs a glb url or a deck with a room"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/surfaceChoice.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Player display: 2D map for every map with the switch off (glb included), Ship3DView with glb url, dev caption, isGM and payload-only input with the switch on, 2D map for a zero-deck map"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "GM tactical map: no 3D HOLO or 2D MAP button, 2D with the switch off, Ship3DView over every deck with doors for glb-less maps, glb url for glb maps, no ship for a non-current bundle, captions System view, Orbit view, Map view"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Both displays show the generated ship and the Blender model in a real WebGL browser with the (DEV) caption, the multi-deck stack fits a phone-sized viewport, and with the variable unset only 2D shows"
    requirement: "GEN-01"
    verification: []
    human_judgment: true
    rationale: "WebGL rendering and on-device fit cannot be asserted in jsdom; this is the plan's human-check, left for the phase verifier under human_verify_mode end-of-phase."

duration: 8min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 12: Surfaces and removal of the GM toggle Summary

**One `show3D` rule now decides 3D for both the GM tactical map and the player display through `Ship3DView`, with the GM `3D HOLO` / `2D MAP` toggle and the client's use of `encounter_hologram` removed.**

## Performance

- **Duration:** about 8 min
- **Started:** 2026-12-03T20:11:00Z
- **Completed:** 2026-12-03T20:18:00Z
- **Tasks:** 2 (both TDD)
- **Files modified:** 9 (3 created, 6 modified)

## Accomplishments

- `surfaceChoice.ts`: `show3D` is false for anything but a boolean `true` dev flag, a glb url included (D-15), and with the flag on is true for a glb url or at least one deck with a room; `deckCountOf` counts decks with rooms and gives 0 for null.
- Player `EncounterView` lost the `hologram` prop, the legacy glb branch and its own `GeneratedHologram` copy. It builds `playerSceneInput(locationData)` (only when the switch is on and the view is a map), asks `show3D`, and mounts `Ship3DView` with the glb url, `current deck`, live visibility, door status, `isGM` and the label `<name> · 3D PREVIEW (DEV)`. The 2D map renders only when 3D does not. `SharedConsole` no longer passes `hologram`; `encounter_hologram` stays in the interface marked ignored until Phase 47.
- GM `EncounterView` lost `handleHologramToggle`, the hologram flag and the toggle button. It builds `gmSceneInput` over the bundle's all-decks listing (decks with doors, unfiltered accents via the new `LocationMapBundle.modelSettings`) only while the bundle is current, and mounts `Ship3DView` (`isGM` true, dev caption) when `show3D` says so. REVEAL ALL, HIDE ALL and the deck select are unchanged. Empty captions read `System view`, `Orbit view`, `Map view`.
- Types: `ActiveView.dev_3d` added; `encounter_hologram` kept with a comment that the client ignores it.

## Task Commits

1. **Task 1 RED:** `4e56a37` test(38-12): add failing tests for the surface rule and the player 3D display
2. **Task 1 GREEN:** `f155440` feat(38-12): add the one surface rule and route the player display through Ship3DView
3. **Task 2 RED:** `5252434` test(38-12): add failing tests for the GM 3D surface, the removed toggle and the captions
4. **Task 2 GREEN:** `c2639ec` feat(38-12): drive the GM tactical map from the dev switch and remove the 3D toggle

No REFACTOR commits were needed.

## Files Created/Modified

- `src/components/domain/ship3d/surfaceChoice.ts` - `show3D`, `deckCountOf`
- `src/components/domain/encounter/EncounterView.tsx` - player display through the rule and `Ship3DView`
- `src/entries/SharedConsole.tsx` - stops passing `hologram`; `encounter_hologram` documented as ignored
- `src/components/gm/views/EncounterView.tsx` - toggle removed, dev-driven 3D, new captions
- `src/components/gm/views/useLocationMapBundle.ts` - bundle carries `modelSettings`
- `src/types/gmConsole.ts` - `dev_3d`
- Tests: `surfaceChoice.test.ts` (10 cases), player `EncounterView.dev3d.test.tsx` (10), GM `EncounterView.dev3d.test.tsx` (10)

## Decisions Made

See `key-decisions` above. The orchestrator note on draw calls versus node counts (plan 10) did not apply: this plan asserts no node counts.

## Deviations from Plan

None - plan executed exactly as written.

Two clarifications, not deviations:

- The commit trailer names Claude Sonnet 5.5, the model that ran this plan, in place of the Opus 5.5 trailer the brief quoted (the harness attribution reminder says Sonnet 5.5).
- The headless stack-height / phone-fit assertion named in the plan's truths comes from earlier plans' tests (buildSceneModel, nodeCount); this plan adds none for it, and the on-device fit stays a human check (D4 in coverage).

## TDD Gate Compliance

- **Task 1 RED:** stub `surfaceChoice.ts` (always 2D, count 0). Target `is true with the switch on and a non-empty glb url, with or without decks` failed on `expected false to be true`; `RED_EVIDENCE_OK`. Second record for the player view: `mounts the 3D surface once, captioned, and hides the 2D map with the switch on` failed on `expected  to have a length of 1 but got +0`; `RED_EVIDENCE_OK`. Semantic assessment: the target ran and failed on the planned assertion because the stub rule never says 3D and the unchanged view mounted no Ship3DView.
- **Task 2 RED:** no stub needed (the view already existed). Target `draws the generated ship for a map with no glb` failed on `expected  to have a length of 1 but got +0` and `reads System view for a system` on `expected '3D system view for Sol' to be 'System view for Sol'`; both `RED_EVIDENCE_OK`. 8 of 10 failed; the two no-toggle guard cases for the switch-on and zero-deck paths passed as guards.
- **GREEN:** after the last commit the full suite is 64 files and 1526 tests green, `pnpm run typecheck` exits 0 and `pnpm run build` succeeds. Evidence records are under the ignored `.gsd/tdd-evidence/38-12/`.
- **Tracer gate:** not applicable (no `type="tracer"` task).

## Issues Encountered

- `.venv/bin/ruff` is not installed and this plan changes TypeScript only, so ruff was skipped. `jq` is not installed; JSON from `requirements.ready-ids` was read directly.
- The Task 2 `<human-check>` (real WebGL browser with `JANUS_DEV_3D=True`; phone-sized fit; off-switch shows 2D only with no 3D button) was not run. Under `human_verify_mode: end-of-phase` it is left for the phase verifier.
- Behaviour to know about: with the switch on, a map that has decks but no usable ship centre (a malformed deckplan, `grid_center` null) makes `Ship3DView` render nothing, so that display is blank rather than falling back to the 2D map. The earlier plan 06 branch fell back to 2D. It only affects dev mode with malformed data; plan 13 or the verifier may want a fallback.

## Known Stubs

None. The only stub was the temporary RED `surfaceChoice.ts`, replaced in the GREEN commit.

## Threat Flags

None. T-38-22 (dev switch exposing 3D in live play) is mitigated by the exact-boolean rule with a glb-with-switch-off case in `surfaceChoice.test.ts` and both component tests, and no UI control remains. T-38-23 (GM listing on a player display) is mitigated: the player view calls only `playerSceneInput` and the GM view only `gmSceneInput`. T-38-24 (stale bundle drawn for another location) is mitigated: the GM input is null until the bundle is current, with a test using a pending load for a second location. T-38-SC: no package was installed.

## User Setup Required

None - no external service configuration required. To see 3D, run the server with `JANUS_DEV_3D=True`, `pnpm run build`, and hard refresh (Ctrl+Shift+R).

## Requirements

GEN-01 and GEN-02 are shared with plan 13, which has no SUMMARY yet, so they are not marked complete here (see the state update step).

## Next Phase Readiness

- Plan 13 (phase gate and codemaps): the `EncounterPanel` captions and the client `setHologram` function are left for it, as the plan says; the server `encounter_hologram` field and endpoint remain until Phase 47.
- Verifier: WebGL look on both displays, on-device stack fit and the off-switch check remain human checks.

## Self-Check: PASSED

All 3 created files exist; commits 4e56a37, f155440, 5252434 and c2639ec are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
