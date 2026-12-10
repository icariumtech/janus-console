---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 09
subsystem: ui
tags: [tokens, optimistic-revert, palette, arming, gm-console, player-display, vitest, tdd, encounter]
requires:
  - phase: 40
    provides: "40-03 TokenSurface type and drop rules; 40-06 hologram token layer; 40-08 token drag layer (needs a stable onMove)"
provides:
  - "domain/encounter/tokenMoveState.ts: applyTokenMove, revertTokenMove, positionOf, TokenPosition (pure, same map when nothing changes)"
  - "GM EncounterView and SharedConsole move handlers revert to the captured previous position on any failure"
  - "TokenPalette props armedTemplate and onArmTemplate; TokenTemplate exported; TokenPalettePanel passes both"
  - "GM EncounterView: armed state, gated encounter.tokens TokenSurface for Ship3DView, palette closes on arming"
  - "Domain EncounterView: encounter.tokens = {tokens, onMove} for a player"
affects: [40-10, 40-12, 40-13]
plan_head_before: ec208387f5430c0d18c184e2edc62894134a3569
plan_head_after: 720e1d21f78c4d43176c93e27d9907f9bd16cfb9
actuals:
  tokens: 10500
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Capture the pre-move value from a ref that mirrors state, never from inside a state updater, so the revert has a true previous value"
    - "The token surface is memoised on the gated callbacks, so a frozen bundle yields a surface with no write callbacks by construction"
    - "A controlled-or-local selection: the palette uses the lifted armedTemplate when supplied and its own state otherwise"
key-files:
  created:
    - src/components/domain/encounter/tokenMoveState.ts
    - src/components/domain/encounter/__tests__/tokenMoveState.test.ts
    - src/components/gm/__tests__/TokenPalette.test.tsx
  modified:
    - src/components/gm/views/EncounterView.tsx
    - src/entries/SharedConsole.tsx
    - src/components/gm/TokenPalette.tsx
    - src/components/gm/panels/TokenPalettePanel.tsx
    - src/components/domain/encounter/EncounterView.tsx
    - src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
key-decisions:
  - "Both move handlers capture the previous position from a ref mirroring encounterTokens and revert in the catch; their identity stays stable (deps messageApi / none) as plan 08's hub requires"
  - "TokenPalette tracks the armed template by name and type; a second tap on it calls onArmTemplate(null). Without onArmTemplate it behaves as before (no toggle)"
  - "Arming closes the slide-out only when a template is armed; disarming from the palette keeps it open"
  - "A successful placement disarms (one armed token places one token); a failed placement keeps it armed"
  - "The player surface is built as {tokens, onMove} with no other keys; remove and status are added only for a GM-flagged view; place, armed and onDisarm never appear in the domain view"
requirements-completed: []
coverage:
  - id: D1
    description: "A refused or failed token move puts the token back (GM console and player display); success replaces the state with the server map; the payload sync stays suppressed while a move is in flight; the GM move handler keeps its identity across token changes"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/tokenMoveState.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx#GM EncounterView token move revert"
        status: pass
    human_judgment: false
  - id: D2
    description: "Palette tap arms with {type, name, imageUrl}, a second tap disarms, the armed template drives the highlight, local selection and the 2D drag data are unchanged, and the panel passes both props"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/gm/__tests__/TokenPalette.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "GM surface: shown-bundle tokens and the place, move, remove, status callbacks only through the mutation gate (none on a frozen bundle); arming sets armed and closes the slide-out; onDisarm, a successful placement and a location change clear it; the deck dropdown still switches level once"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#GM EncounterView token surface"
        status: pass
    human_judgment: false
  - id: D4
    description: "Player surface: live tokens and only onMove for a player; no surface without tokens; a new tokens value passes through and an equal one keeps its surface; never remove, status, place or armed for a player; a GM-flagged view gets remove and status but never place or armed"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx#the token surface (Phase 40 plan 09, D-05, D-16)"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D5
    description: "A token move refused on a real GM or player display snaps back visibly, tapping a palette token then a 3D cell places it, and a move shows live on a second display"
    requirement: TOKN-08
    human_judgment: true
    rationale: "jsdom has no WebGL or real SSE; the full placement and live-move round trip is the plan 13 human check"
duration: 8 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 09: Token Surface Wiring Summary

**Both consoles now feed the 3D token surface through their existing gates: a refused or failed move snaps the token back on the GM console and the player display, the GM palette arms placement with a tap (and disarms with a second tap), and the player surface receives the live tokens with a move callback only.**

## Performance

- **Duration:** about 8 min (2026-12-10T03:46Z to 03:54Z)
- **Tasks:** 3 (each `tdd="true"`: RED test commit then GREEN feature commit)
- **Files:** 11 (3 created, 8 modified), about 640 lines added

## Accomplishments

- **Revert (Task 1):** `tokenMoveState.ts` holds the pure `applyTokenMove` / `revertTokenMove` (plus `positionOf` and `TokenPosition`), returning the same map when nothing changes. The GM `handleTokenMove` and `SharedConsole.handleTokenMove` read the previous position from a ref that mirrors `encounterTokens`, apply the optimistic move, and in `catch` restore the previous position before the existing `Failed to move token` message (GM) or log (player). Because the GM handler also serves the 2D map, a refused move now snaps back in 2D too (flagged and accepted in the plan). The `tokenMoveInFlight` suppression of the payload sync and the success path are unchanged, and both handlers keep a stable identity.
- **Palette arming (Task 2):** `TokenTemplate` is exported; `TokenPalette` takes `armedTemplate` and `onArmTemplate`. A tap calls `onArmTemplate(template)`, a second tap on the armed template calls it with `null`; when `armedTemplate` is supplied it drives the highlight and the SELECTED indicator. Without the props the palette keeps its old local selection and the 2D HTML5 drag path (`application/json` drag data) is untouched. `TokenPalettePanel` passes both props through.
- **Surfaces (Task 3):** GM `EncounterView` owns `armed` (cleared on a location change and after a successful placement), builds the `TokenSurface` `{tokens: shownMapInputs.encounterTokens, onMove/onPlace/onRemove/onStatusToggle from mapMutationProps, armed, onDisarm}` and passes it as `encounter.tokens`; a frozen previous-location bundle has no callbacks, and in practice no surface is mounted then. Arming closes the palette slide-out. The domain `EncounterView` memoises `{tokens, onMove}` for a player (remove and status added only for a GM-flagged view) and never builds a place callback or armed token. `handleDeckSelect` and the dropdown are untouched.

## Task Commits

1. **Task 1 RED:** `942e6ce` test(40-09): add failing token revert tests
2. **Task 1 GREEN:** `2796851` feat(40-09): revert a refused token move
3. **Task 2 RED:** `86dfc4a` test(40-09): add failing palette arming tests
4. **Task 2 GREEN:** `572cd50` feat(40-09): lift palette selection to arm 3D placement
5. **Task 3 RED:** `8dbd105` test(40-09): add failing token surface wiring tests
6. **Task 3 GREEN:** `720e1d2` feat(40-09): pass the token surface from the GM console and the player display

## Verification

- `pnpm vitest run src/components/gm src/components/domain/encounter src/entries`: 47 files, 1213 tests pass.
- `pnpm run typecheck`: exit 0 after each task.
- Acceptance greps: `revertTokenMove` in GM view 2 / SharedConsole 2; `onArmTemplate` in TokenPalette 9 / TokenPalettePanel 3; `application/json` in TokenPalette 1; `onPlace` in the domain `EncounterView` 0; `armedTemplate` in the GM view 1.
- RED evidence: each RED run failed on the intended cause (missing `tokenMoveState` module and a rejected move that kept its optimistic position; the palette tests failing on the missing props; the surface tests failing on the missing `encounter.tokens`) while the existing tests stayed green. Format-based `tdd-red-evidence` applies to `type: tdd` plans; this plan is `type: execute`, so it was not run.

## Deviations from Plan

### Auto-fixed / design adjustments

**1. [Rule 2 - Missing critical] The palette also arms on CREATE and disarms on CLEAR ALL**
- **Found during:** Task 2
- **Issue:** With `armedTemplate` controlling the highlight, a custom token created in the palette would be locally "selected" but not armed, and CLEAR ALL would leave a stale armed template in the GM view.
- **Fix:** `handleCreateCustom` calls `onArmTemplate(customTemplate)` and `handleClearAll` calls `onArmTemplate(null)` (both optional-chained, so the 2D path is unchanged).
- **Commit:** `572cd50`

**2. [Design] A failed placement keeps the token armed**
- **Issue:** The plan says "a successful 3D placement disarms" but not what a failure does.
- **Fix:** Only the success path of `handleTokenPlace` disarms; a failure leaves the template armed so the GM can retry. Tested.
- **Commit:** `720e1d2`

**3. [Test infra] Test 3 (deck dropdown) passes before and after the change**
- It asserts behaviour that must not change (the dropdown still calls `switchLevel(2, 'cronus-d2')` once), so it is green at RED by design.

**Total deviations:** 3 (1 hardening, 1 design choice, 1 note). **Impact:** none on scope or the plan's decisions.

## Known Limits

- A refused move reverts the local state, but a payload that arrives while the move is in flight is dropped by the existing in-flight suppression and not re-applied until the next payload (existing behaviour, unchanged).
- The armed template is not cleared by a deck switch inside one location, only by a location change, after a successful placement, or by CANCEL (the surface's `onDisarm`). Plan 13's human check should confirm this feels right.
- The live round trip (tap a palette token, tap a cell, see it on a second display) and a visible snap-back on a real display are not exercised in jsdom; they are the plan 13 human check.
- Requirement TOKN-08 stays open: siblings 10 and 13 still deliver parts of it, so it is not marked complete.
- No stubs: no hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry.

## Threat Flags

None. T-40-29 (the player path builds only `{tokens, onMove}`; tested for a player and a GM-flagged view), T-40-30 (callbacks come only from `mapMutationProps`; tested on a frozen bundle) and T-40-31 (`revertTokenMove` on both consoles; tested on the GM console) are mitigated. No new endpoints or trust boundaries were added.

## Next Phase Readiness

- Plan 10 can mount the card; the surfaces already pass `onRemove` and `onStatusToggle` (GM, gated).
- Plan 12 and 13 can rely on `armed` / `onDisarm` reaching the hologram from the GM console and on `onMove` identity being stable on both consoles.

## Self-Check: PASSED

- Created files exist: `tokenMoveState.ts`, `tokenMoveState.test.ts`, `TokenPalette.test.tsx`.
- Commits `942e6ce`, `2796851`, `86dfc4a`, `572cd50`, `8dbd105`, `720e1d2` are ancestors of HEAD.
