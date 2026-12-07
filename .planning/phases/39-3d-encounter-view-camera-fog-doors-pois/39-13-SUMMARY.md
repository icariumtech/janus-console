---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 13
subsystem: ui
tags: [gm-console, encounter-view, react-three-fiber, parity, vitest]
requires:
  - phase: 39-3d-encounter-view-camera-fog-doors-pois
    provides: "EncounterHologram and the encounter surface (12), selection store, overlay UI and show3DEncounter (15), picker (14), gmOverlayInput (04), door menu and view controls (11)"
provides:
  - "GM EncounterView wiring: active-deck gate through show3DEncounter, overlay from the loaded deck map, four location-gated GM callbacks"
  - "EncounterOverlayUi.gm and EncounterHologram.gm test files proving the GM-only paths"
  - "PARITY.md with an outcome for every Phase 39 row and rows 25 to 31 added"
affects: [phase-40, phase-47]
tech-stack:
  added: []
  patterns:
    - "The GM surface receives mutation callbacks only from the already location-gated mapMutationProps and viewControl, with no second gate"
key-files:
  created:
    - src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.gm.test.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx
  modified:
    - src/components/gm/views/EncounterView.tsx
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - .planning/PARITY.md
key-decisions:
  - "The surface deck id is the displayed map's deck id (activeDeckIdOf(bundle.mapData)), falling back to the activeView deck id, so the surface follows the geometry on screen like the deck stack does"
  - "buildable is false without the dev switch, so the scene model is never built with the switch off (WR-05); drawableOf and show3D stay defined for other callers but the GM view no longer uses them"
  - "PARITY rows 18 and 19 (continuous walls, instant switching of doors, POIs, vents and details) moved to pending-user-decision, because no locked decision or accepted UI-SPEC default covers them"
requirements-completed: [VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-08, DET-04]
actuals:
  tokens: 15000
  tasks: 3
  commits: 4
plan_head_before: 93aae9881d0af14813db927fc3dc4c69717bb576
plan_head_after: 4531c1da1d3c86a536cc081856057a0ac12998dd
commits: 4
coverage:
  - id: D1
    description: "The GM console draws the 3D encounter surface for the displayed deck with the broadcast view, vents flag, overlay and all four GM callbacks"
    requirement: VIEW-01
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#passes the active deck, the broadcast view, the vents flag, the overlay and all four GM callbacks"
        status: pass
    human_judgment: false
  - id: D2
    description: "The overlay comes from the active deck map (vents, details, POIs the listing does not carry)"
    requirement: DET-04
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#builds the overlay from the active deck map"
        status: pass
    human_judgment: false
  - id: D3
    description: "Door status, vents, rotate and projection reach the existing endpoints with the same arguments"
    requirement: VIEW-04
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#forwards the GM callbacks to the existing encounter endpoints with the same arguments"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.gm.test.tsx#sends the negation of the live ventsVisible"
        status: pass
    human_judgment: false
  - id: D4
    description: "A zero-room active deck, no centre, a malformed deck, zero decks and the switch off keep the 2D path; the model is never built with the switch off"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#keeps the 2D map when the active deck has no rooms even though another deck does"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#never builds the scene model with the switch off"
        status: pass
    human_judgment: false
  - id: D5
    description: "GM ghosts through the real overlay model, viewer gm on the canvas content, door pick only with the callback"
    requirement: VIEW-05
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx"
        status: pass
    human_judgment: false
  - id: D6
    description: "Fluid frame rate on the GM touch device with a fully revealed deck, and iOS WebGL without context loss (VIEW-08)"
    requirement: VIEW-08
    verification: []
    human_judgment: true
    rationale: "Backstop: no touch device or browser in the sandbox, so no automated measurement exists."
duration: 35min
completed: 2026-12-07
status: complete
---

# Phase 39 Plan 13: GM encounter surface and PARITY finalisation Summary

**The GM console now draws the 3D encounter view for the displayed deck, with the overlay taken from the deck map it already holds and the door, vents, projection and rotate callbacks passed straight from the existing location-gated props. PARITY.md carries an outcome for every Phase 39 row, with five rows left for the user.**

## Accomplishments

- GM `EncounterView.tsx`: `show3DEncounter` replaces `show3D` for the GM (deck count of the narrowed active deck, centre from the full input, `buildable` false without the dev switch). `Ship3DView` receives `encounter={{ viewOrientation, activeDeckId, overlay, ventsVisible, mapIdentity, onDoorStatusChange, onVentsToggle, onProjectionChange, onRotate }}`. The orientation and vents flag come from the latched `shownMapInputs`, the callbacks from `mapMutationProps` and `viewControl` (already memoised, so `EncounterHologram`'s identity comparison holds). The handlers, the 2D `MapPreview` path and the captions are untouched.
- `gmOverlayInput(currentDeckMapData)` supplies details, vents and POIs for the active deck.
- Task 2 proved the GM-only paths with the real `ViewControls`, `DoorMenu`, selection store and `buildOverlayModel`; no production fix was needed in plan 12 or 15 code.
- PARITY.md finalised (below).

## Task Commits

| Task | Commit | What |
|------|--------|------|
| 1 RED | 7e047be | six GM surface tests, Ship3DView stub echoes `encounter` |
| 1 GREEN | 3ee5009 | GM EncounterView wiring |
| 2 | 10b4d9d | EncounterOverlayUi.gm and EncounterHologram.gm tests (no production change) |
| 3 | 4531c1d | PARITY.md |

## TDD Gate Compliance

- **Task 1 RED (7e047be):** 6 of 24 tests failed on assertions (`expected null to be 'cronus-d1'`, `expected null to be '2'`, `Cannot read properties of null (reading 'onDoorStatusChange')`, the zero-room deck still drew the 3D surface). The stub received no `encounter` prop yet. This is a manual semantic RED check; `gsd-tools check tdd-red-evidence` was not run (plan type is `execute`). Not an import or fixture fault: after one fixture correction in GREEN (the orientation field is `rotationOffset`, not `rotation`, in my stub) all 24 passed.
- **Task 2:** the code under test already satisfied the behaviours (plan 12 and 15 built them), so the new tests were green on first run and there is no RED commit. Instead the tests were checked by mutation. One of the 9 hologram tests (labels every room) first failed because my expectation counted unnamed rooms; `roomLabelAnchors` skips rooms with no name by design, so the test was corrected to named rooms.

## Mutation checks (restored byte-identical after each)

| Mutation | Result |
|---|---|
| `onVentsToggle?.(!ventsVisible)` changed to `onVentsToggle?.(ventsVisible)` in EncounterOverlayUi.tsx | both VENTS tests red (plan acceptance) |
| `const viewer = isGM ? 'gm' : 'player'` forced to `'player'` in EncounterHologram.tsx | 2 GM hologram tests red (viewer gm, labels) |
| `onDoorStatusChange: handleDoorStatusChange` passed directly in the GM EncounterView | **not caught, 24 of 24 green** (see deviation 2) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- HEAD (68289cc) was an ancestor of the expected base with a clean tree and no own commits. Fast-forwarded with `git merge --ff-only 93aae98`; symlinked the main checkout's gitignored `node_modules`. No tracked change.

**2. [Plan claim not achievable] The GUARD MUTATION for the bundle-not-current test**
- **Issue:** the plan says passing `handleDoorStatusChange` directly turns the bundle-not-current test red. It does not: while the shown bundle belongs to the previous location, `gmInput` is null and `modelUrl` is undefined, so `Ship3DView` is not mounted at all, and there is no render in which a callback could be forwarded.
- **Resolution:** the test asserts what is observable (no surface and no callback-bearing render while stale, all four callbacks once the new bundle is current). The `mapMutationProps` and `viewControl` gate stays as defence in depth for T-39-28, which is satisfied because the surface itself is withheld. The mutation above is therefore not a valid guard at this layer; recorded rather than hidden.

**3. [Rule 1 - Test fixture] Stub field name and a label expectation**
- My stub typed the orientation field as `rotation`; the real field is `rotationOffset`. Fixed before the GREEN commit. The label test expectation (see Task 2 above) was corrected.

**4. [Plan wording] PARITY rows 18 and 19 are now pending-user-decision, not done**
- The plan says any difference not covered by a locked decision, a D-R decision or an accepted UI-SPEC default becomes pending-user-decision. Continuous walls (row 18) and instant switching of doors, POIs, vents and details (row 19) were seeded as "Claude's discretion", but `39-CONTEXT.md` lists only colours, icon art, ghost opacity, easing and the controls swap as discretion. They need the user. The three originally owned rows (17, 20, 21) are unchanged.
- The plan's "add a row" items that already existed were not duplicated: the VENTS button row is row 15, the hidden-room POI row is row 24, and the instant-switch row is row 19. New rows 25 to 31: room label overlap (done), hidden vents withheld (done), player empty state and the Phase 38 rule change (done), GM zero-room deck keeps 2D (deviation-accepted, UI-SPEC Open Item 17, 2026-12-07), LOCKED amber on the glb hologram (deviation-accepted, D-08, D-R5), ghost decks (pending-later-phase, Phase 40), CameraControls swap (pending, see below).

**Total deviations:** 4, none architectural.

## PARITY.md outcome

| Status | Rows |
|---|---|
| done | 1, 2, 4 to 13, 16, 24, 25, 26, 27 |
| deviation-accepted | 14, 15, 22, 23, 28, 29 |
| pending-user-decision | 17, 18, 19, 20, 21 |
| pending-later-phase | 30 (Phase 40) |
| pending (needs the browser) | 3 (reveal flicker and merge-strategy hitch), 31 (CameraControls swap) |

**For the user to accept or reject before the Phase 47 gate (4b):**

1. Row 17: no Shift + left-drag yaw (camera-controls 3.1.2 has no Shift binding); in top-down, left-drag yaws and right-drag pans.
2. Row 20: the exterior-door spatial fallback (`DoorsLayer`) is not reproduced.
3. Row 21: the level indicator and legend panel are not carried into the 3D view.
4. Row 18 (new): walls are continuous, doorways marked by the door bar and icon only.
5. Row 19 (new): doors, POIs, vents and detail lines switch with their room instantly; only floor and walls animate.

Rows 3 and 31 stay `pending` because they depend on a real browser; the `pending` rule of the Phase 47 gate keeps them visible.

## Human browser check (NOT performed; sandbox has no browser, device or Django)

Build with `pnpm run build`, hard refresh (Ctrl+Shift+R), run with `JANUS_DEV_3D=True` on a deck-map location. Skip phone-size checks of `/terminal/` (project memory).

1. **GM touch device (iPad or phone, VIEW-08):** open the GM console 3D encounter view. Orbit by one finger, pan and pinch by two, twist to yaw, tap a door to open SET DOOR STATUS with comfortable 44 px rows, change a status and watch the player display update. The page must not scroll while touching the map and iOS WebGL must render without context loss. Record device, browser and result. (backstop)
2. **Frame rate:** a fully revealed deck feels fluid on that device; if not, the DPR then bloom ladder should absorb it without layout change. (backstop)
3. **Merge-strategy check:** reveal and hide several rooms in a row. If a reveal or hide hitches in a way the ladder does not absorb, record it as the trigger to move from merge strategy M1 to M2 (RESEARCH Open Question 6) and raise a follow-up plan; do not edit plan 07. Also watch a vanishing room for the one-frame flicker described in 39-09 and 39-12.
4. **Two displays:** GM rotate and camera changes snap the player display to the shared pose within a second; a player's local orbit does not affect the GM.
5. **CameraControls swap (PARITY row 31):** toggle top-down and orbit repeatedly; if the keyed swap misbehaves use the fallback of remounting the rig with `key={mode}`; confirm the bloom composer survives (it rebuilds once on the camera change by design).
6. **Stacked decks gone (D-R3, already decided):** the Phase 38 stacked all-decks view no longer appears on the encounter surface; it returns as ghost decks in Phase 40.
7. Verify the player display on a desktop browser only.

## Verification

- `pnpm vitest run` (full): 105 files, 2145 tests pass (baseline before the phase: 67 files, 1623 tests)
- Scoped: `src/components/gm/views` 11 files 188 tests; `src/components/domain/ship3d` 55 files 889 tests
- `pnpm run typecheck`: clean
- `SECRET_KEY=ci-test-secret-key manage.py test core` (main checkout's venv): 830 tests OK (2 skipped, pre-existing)
- PARITY greps: `| pending-user-decision |` at end of line 5 (at least 3), table lines 33 (at least 28), `pending` 12 (at least 3)
- Acceptance greps: `gmOverlayInput` in GM EncounterView.tsx 2, `show3DEncounter` 2, `mapMutationProps.onDoorStatusChange` 1

## Known Stubs

None. `drawableOf` and `show3D` remain exported in `surfaceChoice.ts` (the GM view no longer calls them), which may be flagged by a knip run.

## Threat Flags

None. T-39-28 holds because the surface is not mounted while the bundle is stale and the callbacks come only from the gated props; T-39-29 accepted (the GM already holds the unfiltered deck map; the player path never uses `gmOverlayInput`).

## Self-Check: PASSED

- Created: both new GM test files and this SUMMARY; modified: GM `EncounterView.tsx`, its dev3d test, `PARITY.md`
- Commits 7e047be, 3ee5009, 10b4d9d, 4531c1d are ancestors of HEAD
- `STATE.md` and `ROADMAP.md` untouched
