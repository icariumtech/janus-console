---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 10
subsystem: ui
tags: [tokens, card, placement, picker, initial-letters, dom-labels, r3f, vitest, tdd, encounter]
requires:
  - phase: 40
    provides: "40-03 resolveDrop, nextArmed, showEmptyDeckLine, EMPTY_DECK_LINE, shouldShowInitial, tokenInitial; 40-06 TokenSceneLayer and the content handle; 40-07 TokenCard and the overlay token props; 40-08 picker token priority, drag layer, handleRef; 40-09 the token surface from both consoles"
provides:
  - "EncounterHologram: token card anchors in TrackedSelection (disc centre lifted 0.1), tokenLookup (fog rule from tokenVisibleTo, own keys only), GM-only onTokenStatusToggle and onTokenRemove, placement, emptyLine"
  - "ScenePicker prop suspended: reports nothing and claims nothing while true"
  - "ship3d/tokens/TokenPlacementLayer.tsx: {root, centre, floorY, rooms, roomVisibility, tokens, armed, handleRef, onPlace, onDisarm}"
  - "ship3d/tokens/tokenScreenSize.ts: discScreenDiameterPx(centreWorld, radius, camera, size)"
  - "ship3d/tokens/TokenInitialLayer.tsx: {root, entries, centre, floorY, alphasRef?}, mounted from TokenSceneLayer (which now takes root)"
affects: [40-12, 40-13]
plan_head_before: 1ba85030798032b2aa827a0fdb61f406796666ea
plan_head_after: df736a264aa25927dd8526199be0d50c47dff300
actuals:
  tokens: 18900
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Defence in depth on the hub: the card controls and placement are gated on isGM at the hub AND the canvas subtree re-checks the viewer before mounting the placement layer"
    - "A pointer adapter that is a plain effect over latest-props refs (no per-move React state), previews through the content handle"
    - "DOM labels positioned each frame by writing style directly (RoomLabelLayer pattern), opacity read from a ref the fade owner keeps current"
key-files:
  created:
    - src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx
    - src/components/domain/ship3d/tokens/__tests__/TokenPlacementLayer.test.tsx
    - src/components/domain/ship3d/tokens/tokenScreenSize.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenScreenSize.test.ts
    - src/components/domain/ship3d/tokens/TokenInitialLayer.tsx
    - src/components/domain/ship3d/tokens/__tests__/TokenInitialLayer.test.tsx
  modified:
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/ui/ScenePicker.tsx
    - src/components/domain/ship3d/tokens/TokenSceneLayer.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx
    - src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx
key-decisions:
  - "The card anchor is the picker's disc anchor lifted by TOKEN_CARD_LIFT (0.1 world units) and comes from the same viewer-filtered list, so a token the viewer is not shown has no anchor and no lookup entry, and its card closes (D-08)"
  - "tokenLookup checks own keys, so an id such as `constructor` is never a token"
  - "Placement is on only for isGM AND an armed token AND onPlace; the hub passes armed/onPlace/onDisarm down only then, and SceneLayers re-checks viewer === gm before mounting the layer"
  - "The armed template is held by content (type, name, imageUrl), so a surface that builds a fresh armed object per render does not re-render the canvas"
  - "Initial letters read the disc alpha from a ref TokenSceneLayer keeps current, so a letter fades with its disc and follows the GM dim; no extra fade state"
requirements-completed: []
coverage:
  - id: D1
    description: "A token tap opens its card anchored at the disc; the lookup shows the token only to a viewer who is shown it (a player never gets a hidden-room or hidden-status token, so the card closes); unknown and inherited ids give nothing"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: the token card (Phase 40 plan 10, D-07, D-08, D-16)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Status and remove callbacks reach the overlay unchanged only on an isGM surface; a player surface (even with the callbacks on its object) gets a read-only card"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx#EncounterHologram GM: the token card controls (Phase 40 plan 10, D-07, D-16)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: the token card (Phase 40 plan 10, D-07, D-08, D-16)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Armed placement: a tap on a free room cell calls onPlace(type, name, x, y, imageUrl, roomId) then disarms; no room, an occupied cell, a drag, a long press, a second pointer or a right button place nothing and stay armed; hover shows the ghost and marker (valid or not) for a mouse only"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/TokenPlacementLayer.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "While armed the picker is suspended (no token press, no pick, no context-menu pick) so a placing tap never also opens a card; the layer and the placement overlay props exist only for an isGM surface with an armed token and onPlace; CANCEL PLACE disarms; a player surface cannot arm"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx#ScenePicker suspended (Phase 40 plan 10, D-04)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx#EncounterHologram GM: armed placement (Phase 40 plan 10, D-04, D-16, D-20)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: armed placement is GM only (Phase 40 plan 10, D-04, D-16)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The GM empty-state line shows only with zero tokens on the deck and nothing armed; a player never sees it"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx#EncounterHologram GM: armed placement (Phase 40 plan 10, D-04, D-16, D-20)"
        status: pass
    human_judgment: false
  - id: D6
    description: "On-screen disc diameter (36 px at radius 0.45 and 40 px per cell, doubles with zoom, shrinks with perspective distance, null behind the camera or non-finite, long axis when edge-on) and initial letters shown only at 24 CSS px or more as DOM labels with no draw call"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenScreenSize.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/TokenInitialLayer.test.tsx"
        status: pass
    human_judgment: false
  - id: D7
    description: "In a real browser: tap a token and see its card follow the camera, arm a palette token and tap a room cell, tap a status row, confirm a remove, and read the initial letters at a sensible size"
    requirement: TOKN-09
    human_judgment: true
    rationale: "jsdom has no WebGL, real pointer capture or real camera motion; the full round trip is the plan 13 human check"
duration: 14 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 10: Token Card, Armed Placement and Initial Letters Summary

**The hub now opens a token's floating card from a tap (read-only for a player, status rows and two-tap remove for the GM, gated on isGM), places a palette-armed token by tapping a room cell with a hover ghost and marker, shows the GM empty-state line, and draws a bold initial letter as a DOM label on imageless discs once they are 24 CSS px across.**

## Performance

- **Duration:** about 14 min (2026-12-09 21:48 to 22:03 local)
- **Tasks:** 3 (each `tdd="true"`: RED test commit, then GREEN feature commit)
- **Files:** 12 (6 created, 6 modified), about 1250 lines added

## Accomplishments

- **Card (Task 1):** `TrackedSelection` takes the viewer-filtered token anchors the picker already uses and resolves a `token` selection to the disc anchor lifted 0.1, so the card follows the camera. `OverlayHost` gets `tokenLookup` (built from the stable token map, the room visibility and the viewer through `tokenVisibleTo`, own keys only), and `onTokenStatusToggle` / `onTokenRemove` only when `isGM` is true, passed as the surface's own callbacks (identity). The overlay UI (plan 07) already closes a card whose lookup returns nothing, so a token that leaves the payload or is fogged out for a player closes its card (D-08).
- **Placement (Task 2):** `ScenePicker` gained `suspended`: while true the capture-phase token press, the pointer-up pick and the context-menu pick all do nothing (the menu is still default-prevented). `TokenPlacementLayer` is the pointer adapter: a hover (mouse or pen, no button held) raycasts to the slab plane, runs `resolveDrop` with viewer `gm` and no `movingId` and shows the ghost (0.6 opacity) and marker through `handleRef.setPlacementPreview`; a tap (`isTap`) that commits calls `onPlace(type, name, x, y, imageUrl, roomId)` then `onDisarm()`, and any refusal (no ground, no room, occupied) places nothing and stays armed. A press that included a second pointer, a right-button press and a pointer-cancel never place. The hub mounts it only when `isGM && armed && onPlace`, passes `suspended` and `placement={{armed, onCancel: onDisarm}}` only then, and computes `emptyLine` with `showEmptyDeckLine`.
- **Initial letters (Task 3):** `discScreenDiameterPx` projects four rim points with the picker's `projectToScreen` and returns the longest screen distance (null when any point fails or is non-finite). `TokenInitialLayer` renders one drei `Html` with a div per imageless disc (12 px bold, #d0d0d0, pointer-events none), positions it each frame by writing style directly, and shows it only when `shouldShowInitial(diameter)` holds; opacity follows the disc alpha. `TokenSceneLayer` mounts it for the discs with no loaded image (including one still loading).

## Task Commits

1. **Task 1 RED:** `70b1ed7` test(40-10): add failing token card wiring tests
2. **Task 1 GREEN:** `1913ce3` feat(40-10): open the token card from a tap, with GM-only controls
3. **Task 2 RED:** `9e4744e` test(40-10): add failing placement wiring tests
4. **Task 2 GREEN:** `cd04d0a` feat(40-10): place tokens by tapping a room cell once armed
5. **Task 3 RED:** `a348d4a` test(40-10): add failing token screen size tests
6. **Task 3 GREEN:** `df736a2` feat(40-10): show an initial letter on imageless token discs

## Verification

- `pnpm vitest run src/components/domain/ship3d`: 79 files, 1325 tests pass (last full run).
- `pnpm run typecheck`: exit 0 after each task.
- Acceptance greps: `tokenLookup` in the hub 3 (needs 2), `tokenVisibleTo` 2 (1), `suspended` in the picker 6 (3), `resolveDrop` in the placement layer 3 (1), `isGM && ` in the hub 2 (2), `shouldShowInitial` in the initial layer 3 (1), `TokenInitialLayer` in the scene layer 3 (1); `tokenScreenSize.test.ts` 8 tests pass (4).
- RED evidence: Task 1 RED failed 6 new hub cases on the planned assertions (missing `tokenLookup`, no token anchor, no GM-only controls) with all old cases green; Task 2 RED failed 7 (3 picker `suspended` cases that still reported or claimed, 4 hub placement cases); Task 3 RED failed on the missing `tokenScreenSize` module, as the plan specifies. The format-based `tdd-red-evidence` classifier applies to `type: tdd` plans; this plan is `type: execute`, so it was not run.

## Deviations from Plan

### Auto-fixed / design adjustments

**1. [Rule 2 - Missing critical] Tests for the two new pointer and DOM layers**
- **Found during:** Tasks 2 and 3
- **Issue:** The plan's tests cover the hub wiring, the picker flag and the pure size function, but nothing exercised the commit and refusal rules of `TokenPlacementLayer` (truth 4) or the 24 px rule, the markup-inert text and the alpha in `TokenInitialLayer` (T-40-33).
- **Fix:** Added `TokenPlacementLayer.test.tsx` (11 tests) and `TokenInitialLayer.test.tsx` (5 tests). They were written after the implementation (new modules, no RED-first commit), so for these two files the red step is not in history.
- **Commits:** `cd04d0a`, `df736a2`

**2. [Design] Signatures grew by what the code needed**
- `TokenInitialLayer` takes `root` (to place a disc centre in world space, as `RoomLabelLayer` does) and an optional `alphasRef` (so a letter fades with its disc and follows the GM dim) beside the planned `{entries, centre, floorY}`; `TokenSceneLayer` therefore takes `root`, and the hub passes the ship root.
- `TokenPlacementLayer` omits the planned `reducedMotion?` prop: it has no animation, so the prop would never be read.
- `OverlayHost` has no separate `onCancelPlace`: the overlay UI (plan 07) already wires CANCEL PLACE and Escape from `placement.onCancel`.

**3. [Design] The two plans disagree on a failed placement**
- Plan 09 decided that a failed placement keeps the token armed (only success disarms). This plan's text says a commit calls `onPlace` and then `onDisarm()`. I followed this plan, so the layer disarms right after calling `onPlace`, before the server answers. A server refusal (for example a 409 on an occupied cell the client did not know about) therefore leaves the GM disarmed and shows the existing failure message. See Known Limits.

**4. [Test infra] Task 1 and Task 2 RED tests were split**
- I wrote the hub tests together, then separated the placement ones into the Task 2 RED commit so each RED commit holds only its own task's failing tests.

**Total deviations:** 4 (1 hardening, 3 design notes). **Impact:** none on scope or the plan's decisions.

## Known Limits

- A failed placement is not retried while armed (deviation 3). If plan 13's human check wants "stay armed on a server refusal", the layer should disarm from the surface's success path only (plan 09's `handleTokenPlace` already does) and drop its own `onDisarm` call.
- On touch there is no hover, so the ghost and marker appear only on a mouse or pen; a touch user sees the placement hint and places by tapping (the flagged assumption in the plan).
- A tap exactly between two rooms resolves by `roomAtGrid`'s smallest-area rule; the initial letter uses the first character of the trimmed name and skips an empty name (flagged assumptions, unchanged).
- While armed, the picker is suspended, so existing tokens cannot be dragged or tapped until the GM disarms (CANCEL PLACE, Escape, or one placement).
- The real-browser check (arm, tap a cell, tap a status row, confirm remove, read the initials) is recorded for plan 13; jsdom has no WebGL.
- `TokenDragLayer.test.tsx` "slides the ghost home over 200 ms" is timing-sensitive and failed twice when run inside a large parallel run, yet passes alone (18 of 18, twice) and the file is untouched by this plan. Logged in `deferred-items.md`.
- Requirements TOKN-08 and TOKN-09 stay open: sibling plans (12, 13) still declare them, so they are not marked complete here.
- No stubs: no hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry.

## Threat Flags

None. T-40-32 (callbacks pass only when `isGM`; a player surface cannot arm, place or open controls; tested in both hologram suites), T-40-33 (the initial is one React text character; a name containing markup renders as inert text, tested) and T-40-34 (`resolveDrop` refuses an occupied or non-room cell client-side; tested in the layer suite) are mitigated. No new endpoints or trust boundaries were added.

## Next Phase Readiness

- Plan 12 and 13 can rely on the hub composing the card, placement, empty line and initials from the surface the consoles already pass. Plan 13 owns the real-browser round trip (arm, place, status, remove, initials) and the decision in Known Limits about disarm-on-failure.

## Self-Check: PASSED

- Created files exist: `TokenPlacementLayer.tsx`, `TokenPlacementLayer.test.tsx`, `tokenScreenSize.ts`, `tokenScreenSize.test.ts`, `TokenInitialLayer.tsx`, `TokenInitialLayer.test.tsx`.
- Commits `70b1ed7`, `1913ce3`, `9e4744e`, `cd04d0a`, `a348d4a`, `df736a2` are ancestors of HEAD.
