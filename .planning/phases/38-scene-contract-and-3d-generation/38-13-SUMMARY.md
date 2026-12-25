---
phase: 38-scene-contract-and-3d-generation
plan: 13
subsystem: ui
tags: [codemaps, dead-code, captions, phase-gate, knip, vitest, django]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 09 editor rotation warning, plan 12 surfaces with the GM toggle removed
provides:
  - live GM panel captions System view, Orbit view and Map view with no 3D wording
  - client without setHologram (server endpoint, encounter_hologram field and tests untouched)
  - ship3d, hologram canvas and dev-switch section in codemaps/frontend.md
  - ship_scene, deck_rotation and dev_3d / all-decks doors / model_settings entries in codemaps/backend.md
  - whole-phase gate result (typecheck, vitest, Django suite)
affects: [39 3D encounter view, 40, 47 retire the 2D renderer and the hologram endpoint]

actuals:
  tokens: 4200
  tasks: 2
  commits: 2

plan_head_before: b5fc9e9e2bc4f7d127e2ad55158be8a07df3790c
plan_head_after: bd02caf3365050fd4ad3accc75205b32a020ce50

tech-stack:
  added: []
  patterns:
    - "Dead-code gate scoped to the phase's own paths: knip already fails on the unmodified tree, so only ship3d and HologramCanvas findings count"

key-files:
  created: []
  modified:
    - src/components/gm/EncounterPanel.tsx
    - src/services/encounterApi.ts
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - src/components/domain/ship3d/scene/contract.ts
    - codemaps/frontend.md
    - codemaps/backend.md

key-decisions:
  - "Two unused exports in ship3d/scene/contract.ts (JanusType, USERDATA_KEYS) were deleted rather than wired: nothing reads them and the real key list lives in the consumers"
  - "The blank-display gap with the dev switch on and a deckplan with no usable grid_center is recorded as an open item, not fixed: this plan forbids new behaviour and does not touch surface routing"

patterns-established: []

requirements-completed: [GEN-01, GEN-02, GEN-04]

coverage:
  - id: D1
    description: "The GM panel captions read System view, Orbit view and Map view with no 3D prefix"
    requirement: "GEN-02"
    verification:
      - kind: other
        ref: "grep -c '3D system view|3D orbit view|3D view' src/components/gm/EncounterPanel.tsx prints 0; pnpm vitest run src/components/gm (174 tests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The client has no setHologram and no caller; the server hologram endpoint tests still pass"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core.tests.test_encounter_hologram (21 tests)"
        status: pass
      - kind: other
        ref: "grep -rn setHologram src prints nothing; pnpm run typecheck exits 0"
        status: pass
    human_judgment: false
  - id: D3
    description: "pnpm run deadcode names nothing under ship3d or HologramCanvas"
    requirement: "GEN-01"
    verification:
      - kind: other
        ref: "pnpm run deadcode | grep -c 'ship3d|HologramCanvas' prints 0"
        status: pass
    human_judgment: false
  - id: D4
    description: "Both codemaps describe the phase's modules"
    requirement: "GEN-04"
    verification:
      - kind: other
        ref: "grep ship3d codemaps/frontend.md; grep ship_scene and deck_rotation codemaps/backend.md"
        status: pass
    human_judgment: false
  - id: D5
    description: "Whole-phase gate: full vitest suite, full Django suite and typecheck pass"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "pnpm vitest run (64 files, 1526 tests); manage.py test core (761 tests, 2 skipped); pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D6
    description: "Manual WebGL checks of the phase: desktop stack, rotation parity with 2D, hidden rooms, phone fit, fault screens on 2D and 3D, editor ROTATION WARNING row"
    requirement: "GEN-01"
    verification: []
    human_judgment: true
    rationale: "WebGL rendering, on-device fit and visual parity with the 2D map cannot be asserted in jsdom; left for the phase verifier under human_verify_mode end-of-phase (the human-check below)."

duration: 9min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 13: Phase gate, captions, dead client call and codemaps Summary

**The live GM panel no longer says "3D", the client's dead `setHologram` call is gone, both codemaps map the new ship3d, scene and rotation modules, and the whole-phase gate (1526 vitest, 761 Django, typecheck) is green.**

## Performance

- **Duration:** about 9 min
- **Started:** 2026-12-03T20:14:00Z
- **Completed:** 2026-12-03T20:24:00Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments

- `EncounterPanel.tsx` view names changed to `System view`, `Orbit view`, `Map view` (orbit shared by planet and moon, as before). The test mock in the GM `EncounterView.dev3d.test.tsx` lost its `setHologram` stub so the `setHologram` grep is zero across `src`.
- `encounterApi.setHologram` and its export entry deleted. `core.tests.test_encounter_hologram` (21 tests) still passes; the endpoint, the `encounter_hologram` field and the tests are unchanged until Phase 47.
- `pnpm run deadcode` reported two findings in this phase's paths, both in `ship3d/scene/contract.ts` (`USERDATA_KEYS`, `JanusType`). Both had no reader anywhere and were removed. After that the count for `ship3d|HologramCanvas` is 0 (the remaining findings are older and unrelated).
- `codemaps/frontend.md`: tree entries for `hologram/` and `ship3d/` plus a "3D Ship Surface" section (dev switch and the `show3D` rule, scene contract and adapters, fault gate and the shared rotation and fault-copy helpers, generators, `GeneratedShip`, the glb path, surfaces, local testing). `codemaps/backend.md`: `ship_scene.py` and `deck_rotation.py` in the core tree and a "3D Scene Payload" section (`JANUS_DEV_3D`, `dev_3d`, player and GM `model_settings`, all-decks `doors`, loader fault flags, retained hologram endpoint).
- Phase gate run once at the end: `pnpm run typecheck` exit 0; `pnpm vitest run` 64 files, 1526 tests; `manage.py test core` 761 tests OK (2 skipped).

## Task Commits

1. **Task 1: live captions and removal of the dead hologram client call** - `8f54065` (feat)
2. **Task 2: dead-code check and codemaps** - `bd02caf` (docs; includes the two unused-export removals)

**Plan metadata:** the commit that adds this SUMMARY, STATE.md, ROADMAP.md and REQUIREMENTS.md (docs: complete plan).

## Files Created/Modified

- `src/components/gm/EncounterPanel.tsx` - captions without the 3D prefix
- `src/services/encounterApi.ts` - `setHologram` removed
- `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx` - dropped the `setHologram` stub
- `src/components/domain/ship3d/scene/contract.ts` - removed unused `JanusType` and `USERDATA_KEYS`
- `codemaps/frontend.md`, `codemaps/backend.md` - phase 38 module maps

## Decisions Made

See `key-decisions` above. No schema file changed: this plan changes no model, loader behaviour or YAML shape, so the CLAUDE.md Schema Sync rule did not apply (the earlier plans already updated `docs/schemas/`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Removed `setHologram` stub from a test mock**
- **Found during:** Task 1
- **Issue:** the plan's acceptance criterion `grep -rn "setHologram" src` must print 0, but plan 12's GM test mock still named `setHologram` (3 hits at HEAD: definition, export, and this stub).
- **Fix:** deleted the stub from the `vi.hoisted` function map.
- **Files modified:** `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx`
- **Verification:** `pnpm vitest run src/components/gm` 174 tests pass; grep prints nothing.
- **Committed in:** `8f54065`

**2. [Rule 1 - Dead code in scope] Removed `JanusType` and `USERDATA_KEYS`**
- **Found during:** Task 2 (the plan expects this: act on reports under ship3d)
- **Fix:** deleted both unused exports from `ship3d/scene/contract.ts`; typecheck, vitest and deadcode re-run clean.
- **Committed in:** `bd02caf`

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 plan-expected dead-code removal)
**Impact on plan:** none beyond the plan's own scope.

## Issues Encountered

- `.venv/bin/ruff` is not installed (and `ruff` is not on PATH), so the ruff step of the phase gate was skipped. No Python file was touched by this plan; earlier plans' Python files were not lint-checked here. `jq` is not installed; JSON was read directly.
- The Task 2 `<human-check>` was not run (it needs a real WebGL browser). Under `human_verify_mode: end-of-phase` it is left for the verifier; the full list is below.
- The "GUARD MUTATION" in the Task 2 acceptance (append an unused export and see the count become 1) was not repeated: reverting the probe needed a `git checkout` that the auto-mode classifier denied while the real removals were uncommitted. The guard is evidenced instead by the real run, where knip named `USERDATA_KEYS` and `JanusType` under `ship3d/scene/contract.ts` before the removal and nothing after.
- The orchestrator's note on a possible blank display (see Open Items) was not fixed here.

## Open Items

- **Blank 3D display on a malformed deckplan (from plan 12, for the verifier):** with `JANUS_DEV_3D` on, a map that has decks but no usable `grid_center` makes `Ship3DView` render nothing, so the display is blank where plan 06's earlier branch fell back to 2D. This plan does not touch `surfaceChoice.ts` or `show3D`, and the plan forbids new behaviour, so the fix (fall back to 2D when the scene model has zero nodes and no fault, with a test) was left undone. It only affects dev mode with malformed data.

## Human Check (end of phase, for the verifier)

Each starting from `pnpm run build`, a server restart with `JANUS_DEV_3D=True`, and a hard refresh (Ctrl+Shift+R):

1. campaign/ship and base_alpha: stacked decks, stepped hull shells, door bars in doorways; hidden rooms dimmed for the GM and absent for the player.
2. A temporary uncommitted deckplan copy with `rotation: 90` on every deck: orientation matches the 2D map.
3. Player display on a phone or tablet: the whole stack fits the view.
4. Two decks with different rotations: the fault screen on 2D and 3D, and the ROTATION WARNING row in the deckplan editor.
5. With the variable unset: only 2D shows, no 3D button on the GM tactical map, and captions read System view, Orbit view, Map view.
6. The blank-display case under Open Items, if a malformed deckplan is at hand.

## Known Stubs

None.

## Threat Flags

None. T-38-31 (removing client code a hidden caller still uses) is mitigated: the `setHologram` grep is empty, typecheck and the full vitest suite pass, and the server hologram endpoint tests pass. T-38-SC: no package was installed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Phase 38 plans are all executed. The verifier owns the WebGL checks above and the open item. Phase 47 removes the server hologram endpoint, the `encounter_hologram` field and `core/tests/test_encounter_hologram.py`.

## Self-Check: PASSED

Modified files exist and commits 8f54065 and bd02caf are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
