---
phase: 41-map-surfaces-on-3d
plan: 05
subsystem: gm-console-bridge
tags: [react, react-three-fiber, ship3d, tdd, vitest, gm-console]

requires:
  - phase: 41-map-surfaces-on-3d
    provides: "plan 04: ShipMapSurface, shipSceneInput, shipOverlayInput and the passive, localMode and resetToken options"
  - phase: 41-map-surfaces-on-3d
    provides: "plan 03: GmBridgeMapPanel export and the unmount-on-change star map pattern in BridgeView"
provides:
  - "GmBridgeShipPanel and GmBridgeDashboard as named exports of BridgeView.tsx"
  - "The GM BRIDGE SHIP VIEW tab (S1) drawn through ShipMapSurface behind dev_3d, read-only, with local camera mode and RESET VIEW"
  - "resetToken from ship location_slug and current deck id: the set-ship-location camera snap"
affects: [41-08 parity and device check (row 43)]

actuals:
  tokens: 4400
  tasks: 2
  commits: 4
plan_head_before: f33ddaee82d82877050fd91e4cabb997eb133244
plan_head_after: e7dafb6f2acb795e656149552bd264bf8c2feb30

tech-stack:
  added: []
  patterns:
    - "Scene input and overlay built in a useMemo gated on dev3d === true, so the 2D path runs no scene code"
    - "Wire orientation memoised on its two wire values before it reaches the surface (stable identity between polls)"
    - "Reset token joins only the shared-view fields with a unit separator, never the whole status object"

key-files:
  created:
    - src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx
  modified:
    - src/components/gm/views/BridgeView.tsx

key-decisions:
  - "S1 passes no gm field and no roomVisibility: read-only, no tokens or shafts, and every ship room shown (D-05, D-08)"
  - "The caption is 3D PREVIEW (DEV) alone; the ship name stays in the identity row (UI-SPEC Copywriting)"
  - "resetToken is locationSlug and current_deck_id joined with U+001F, memoised on both; no other shipData field is in it, so a poll cannot snap the camera"
  - "Orientation passed to the surface falls back to DEFAULT_VIEW_ORIENTATION, and the dashboard memoises toViewOrientation on the two wire values"

patterns-established:
  - "Plan-level wiring tests stub only Ship3DView and the 2D map and use the real ShipMapSurface, adapters and WebGL lease"
  - "Api isolation tested with a Proxy that makes every property read a spy, so any call the local mode might make is caught by name"

requirements-completed: []

coverage:
  - id: D1
    description: "With dev_3d true the SHIP VIEW tab draws the campaign ship in 3D, top-down by default, read-only (passive, no GM callbacks, tokens or shafts), pose key bridge.campaign_ship, caption 3D PREVIEW (DEV), local camera mode on"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx#draws the campaign ship read-only with the local camera: top-down, no GM callbacks, dev caption alone"
        status: pass
    human_judgment: false
  - id: D2
    description: "With dev_3d false or absent the tab renders the same 2D EncounterMapDisplay props as before the plan, Ship3DView is never rendered and buildSceneModel is called zero times"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx#renders the 2D map with the props it had before, no scene code for dev_3d"
        status: pass
    human_judgment: false
  - id: D3
    description: "No deck, no ship, a deck with no usable centre and a deck with zero rooms keep DECK MAP UNAVAILABLE, No ship data available or the 2D map"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx (fallbacks)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A change of ship location_slug or current deck id changes the reset token and snaps the camera, clearing any local pose and mode; a routine poll with other status fields changed leaves the token alone"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx (set-ship-location snap, Tests 1 to 4 and 6)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The local camera mode and RESET VIEW make no gmConsoleApi, encounterApi or fetch call"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx#Test 5: the local mode and RESET VIEW never call an api or fetch"
        status: pass
    human_judgment: false
  - id: D6
    description: "How the S1 ship view reads on a real display: camera feel, RESET VIEW placement and the set-ship-location snap seen live"
    verification: []
    human_judgment: true
    rationale: "jsdom has no WebGL; the real look and camera behaviour are the plan 08 parity and device check"

duration: 10min
completed: 2026-12-16
status: complete
---

# Phase 41 Plan 05: GM BRIDGE ship tab on 3D Summary

**The GM BRIDGE SHIP VIEW tab (S1) now draws the campaign ship through `ShipMapSurface` behind `dev_3d`, read-only with local orbit, zoom, pan, camera-mode and RESET VIEW, and a set-ship-location or deck change snaps the camera through a `resetToken` built from `location_slug` and `current_deck_id`.**

## Performance

- **Duration:** about 10 min
- **Completed:** 2026-12-16T19:23Z
- **Tasks:** 2 (a tracer and a TDD auto task)
- **Files modified:** 2 (one source, one new test)

## Accomplishments

- `GmBridgeShipPanel` and `GmBridgeDashboard` are named exports. The panel reads `dev3d` and `resetToken` props, builds the scene input and overlay in a `useMemo` only when `dev3d === true`, and passes the existing `EncounterMapDisplay` element unchanged as the `fallback` of `ShipMapSurface` (kind bridge, mapId campaign_ship, activeDeckId from `current_deck_id`, behaviour `{ passive: true, localMode: true }`, no `gm` field).
- The dev-off path is untouched: the 2D element receives the same props it did before, `Ship3DView` never renders and `buildSceneModel` is called zero times (T-38-41, T-41-19).
- The set-ship-location snap (D-06, amended) is a memoised string of `shipData.location_slug` and `shipDeckData.current_deck_id`; a poll that changes only a resource value or crew count leaves it alone (T-41-18). Local mode and RESET VIEW are isolated from every api and `fetch` (T-41-17).

## Task Commits

1. **Task 1 (tracer): GM SHIP VIEW tab through ShipMapSurface**
   - RED `7c62ca7` (test)
   - GREEN `a7014f6` (feat)
2. **Task 2: set-ship-location snap and local-mode isolation**
   - RED `6b7ab07` (test)
   - GREEN `e7dafb6` (feat)

**Plan metadata:** the docs commit that follows this file.

## TDD Gate Compliance

- **RED 1:** target `draws the campaign ship read-only with the local camera: top-down, no GM callbacks, dev caption alone`; command `pnpm exec vitest run --reporter=tap .../BridgeView.ship3d.test.tsx`, exit 1, `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK`. All 7 tests failed with `Element type is invalid ... got: undefined` because `GmBridgeDashboard` was not exported and nothing was wired, which is the planned RED named in the plan. Semantic assessment: the target executed and failed for the intended reason (the missing export and wiring). A first run failed earlier on a hoisted-mock fixture fault (a top-level helper used in a `vi.mock` factory); that was INVALID_RED, fixed in the test and re-run before the commit.
- **RED 2:** target `Test 1: a different ship location_slug changes the reset token the surface receives`, exit 1, `RED_EVIDENCE_OK`. Tests 1, 2 and 4 failed on assertions (`camera.resetToken` was undefined). Tests 3, 5 and 6 already passed, 3 vacuously (undefined equals undefined) and 5 and 6 because plan 04 already owns local mode and the wire-key clear; they became meaningful guards once the token existed. Semantic assessment recorded in the evidence file.
- **GREEN:** `a7014f6` and `e7dafb6`, both after their RED commits. No REFACTOR commit was needed.
- Evidence records are kept under the self-ignoring `.gsd/tdd-evidence/41-05/` and are not committed.

## Files Created/Modified

- `src/components/gm/views/BridgeView.tsx` - exports `GmBridgeDashboard` and `GmBridgeShipPanel`; `dev3d` and `resetToken` wiring; `ShipMapSurface` with the 2D map as its fallback.
- `src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx` - 13 tests: S1 wiring, dev-off regression, fallbacks, reset token, local mode, api isolation.

## Decisions Made

- No `roomVisibility` and no `gm` field on S1: it is a read-only mirror of the player payload, every room shown (D-05, D-08).
- `resetToken` joins the two fields with U+001F, which cannot occur in a slug, and is memoised on both values.
- The dashboard memoises `toViewOrientation` on `encounter_projection` and `encounter_rotation_offset`, so the surface and its comparators see a stable orientation object between polls (plan 04 note).

## Deviations from Plan

None - plan executed exactly as written. Tests 4 to 6 of Task 2 passed against plan 04's behaviour, so `ShipMapSurface.tsx` was not touched and plan 04 does not need re-opening.

**Finding to flag (D-06):** as the plan states, `api_set_ship_location` only writes `location_slug` (a galactic position) and the server always sends the default deck as `current_deck`. The snap is therefore camera only: the deck is not switched and no backend change was made. In practice the snap fires on a location change and on a deck change; deck changes crossfade through the existing deck fade.

## Issues Encountered

- First RED run failed on a hoisted `vi.mock` factory that referenced a top-level helper. Moved the api proxy into `vi.hoisted`; not counted as RED.
- Phase-level and unrelated checks: `pnpm vitest run src/components/gm/views/__tests__ src/components/domain/ship3d` (99 files, 1592 tests) and `pnpm run typecheck` both exit 0.

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path or file access; S1 reads the existing player-shaped `ship_deck_data` only.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 08 can check parity row 43 (the GM ship tab) on a real display: camera feel, RESET VIEW, and the snap after Set Ship Location.
- `requirements.ready-ids` reports SURF-01 blocked by sibling plans, so it was not marked complete here.

## Self-Check: PASSED

- Files: `src/components/gm/views/BridgeView.tsx` FOUND, `src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx` FOUND.
- Commits: 7c62ca7, a7014f6, 6b7ab07, e7dafb6 all ancestors of HEAD.
- Acceptance: `grep -c ShipMapSurface` 2, `grep -c dev_3d` 1, `grep -c resetToken` 5; verify commands exit 0.

---
*Phase: 41-map-surfaces-on-3d*
*Completed: 2026-12-16*
