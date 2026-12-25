---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 17
subsystem: ui
tags: [react, three, r3f, picking, gm-tools, gap-closure, tdd]
status: complete

requires:
  - phase: 39-3d-encounter-view-camera-fog-doors-pois
    provides: ScenePicker, selectionStore, EncounterOverlayUi, DoorMenu and PoiCard chrome, EncounterHologram composition, the GM EncounterView mutation gate (plans 39-11 to 39-15)
provides:
  - roomPick (groundPointAt, roomAtGrid, roomAnchors, RoomPickInput), analytic ground-plane room picking for the orthographic and perspective cameras
  - RoomCard, the select-then-confirm card with one REVEAL or HIDE button
  - a 'room' pick kind (allowRoomPick, roomPick) and a 'room' selection kind (roomsAllowed) behind door and POI priority
  - roomsAllowed (isGM and a callback) gating picker data, store, card anchors and overlay in EncounterHologram, forwarded by Ship3DView
  - the GM console handing the mutation-gated onRoomToggle to the 3D surface
  - PARITY.md row 32
affects: [phase-40, phase-44-glb-parity, phase-47-gate, 39-verification]

actuals:
  tokens: 16300
  tasks: 4
  commits: 8
plan_head_before: f88879f39abb0d9409466fbe12347017840e5e70
plan_head_after: 7e60083487aeaf0e992f038d8a6221d7a7cb11b7

tech-stack:
  added: []
  patterns:
    - "analytic picking: camera ray through the NDC column (near and far unproject), into ship-root space, intersect the slab plane, inverse gridToWorld, footprint test; no mesh and no ray-caster (D-12)"
    - "one GM flag (roomsAllowed = isGM and a callback) gating five independent layers: picker data, store, card anchors, overlay props, card itself"
    - "gesture mark in the picker: a second pointer during a primary press blocks the room pick only, leaving door and POI picks and the null report unchanged"

key-files:
  created:
    - src/components/domain/ship3d/ui/roomPick.ts
    - src/components/domain/ship3d/ui/RoomCard.tsx
    - src/components/domain/ship3d/ui/__tests__/roomPick.test.ts
    - src/components/domain/ship3d/ui/__tests__/roomToggle.tracer.test.tsx
  modified:
    - src/components/domain/ship3d/ui/ScenePicker.tsx
    - src/components/domain/ship3d/ui/selectionStore.ts
    - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/gm/views/EncounterView.tsx
    - src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx
    - src/components/domain/ship3d/ui/__tests__/selectionStore.test.ts
    - src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
    - .planning/PARITY.md

key-decisions:
  - "Picking is analytic and reuses no scene content builder: groundPointAt unprojects the near and far points of the tap's NDC column, so the orthographic top-down and perspective orbit cameras share one code path; rejects t outside [0, 1] (behind the near point or beyond the far plane) as null"
  - "Overlapping rooms: the smaller floor area wins (largest of rect sum, circle, polygon shoelace), an equal area goes to the earlier room, so a small room inside a large one stays selectable"
  - "The card anchors at roomLabelGrid without label_offset (one anchor per room, nameless ones included); for a concave room the point can lie outside the floor, which the browser check watches"
  - "The room card button uses the idle ViewControls look (#7ab8b8 on a #4a6b6b border), so no new accent colour joins the UI-SPEC list"
  - "No server, wire, payload or YAML change: core/ and docs/schemas/ untouched, so CLAUDE.md Schema Sync is not triggered (U-04)"

patterns-established:
  - "GM-only write path on the 3D surface: a callback prop plus an isGM term, never the callback alone"

requirements-completed: [VIEW-03]

coverage:
  - id: D1
    description: "A GM tap or click on a room's floor (top-down and orbit, hidden ghost rooms included) selects it and opens a card with the name, REVEALED or HIDDEN and one REVEAL or HIDE button; only that button calls onRoomToggle(roomId, !visible)"
    requirement: "VIEW-03"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/roomToggle.tracer.test.tsx#Test 1 and Test 2"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx#ScenePicker rooms: orbit (Test 12)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Door and POI picks keep priority; a drag, pan, pinch or twist never selects a room; Escape and taps elsewhere close the card without a call; right-click selects a room"
    requirement: "VIEW-03"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx#ScenePicker rooms: priority, gestures, right-click"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/roomToggle.tracer.test.tsx#Test 3 and Test 4"
        status: pass
    human_judgment: false
  - id: D3
    description: "A player display has no room write path at any layer, even with a stray onRoomToggle on an isGM false surface"
    requirement: "VIEW-03"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#a player surface has no room write path"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx#passes no GM callback, for a player or for a GM-flagged view"
        status: pass
    human_judgment: false
  - id: D4
    description: "The GM console passes the mutation-gated onRoomToggle (the existing handleRoomToggle) to the 3D surface; PARITY row 32 records the behaviour"
    requirement: "VIEW-03"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#sends a room toggle to the existing endpoint"
        status: pass
    human_judgment: false
  - id: D5
    description: "On the Morrigan in a real browser: the card appears over the room the GM clicked, the reveal animation plays on the player display, orbit feels acceptable near walls, a pinch never opens a card"
    verification: []
    human_judgment: true
    rationale: "Picking depends on a live WebGL canvas, the real camera and pointer events and the card placement; jsdom proves the maths and the wiring with mocked cameras but not these"

# Metrics
duration: 11min
completed: 2026-12-08
---

# Phase 39 Plan 17: GM room select-then-confirm in 3D Summary

**A GM tap or click on a room's floor in the 3D encounter view (top-down and orbit, hidden ghost rooms included) selects it and opens a chamfered card with the name, REVEALED or HIDDEN and one REVEAL or HIDE button; only that button calls the existing onRoomToggle, and a player display has no pick, no card and no callback at any layer.**

## Performance

- **Duration:** about 11 min
- **Started:** 2026-12-08T16:47:06Z
- **Completed:** 2026-12-08T16:58Z
- **Tasks:** 4 of 4 automated (the Task 4 real-browser check is a queued human verification item, see below)
- **Files modified:** 18 (4 created, 14 modified)

## Accomplishments

- Analytic room picking on real camera maths: orthographic and perspective, with the yaw group's rotation honoured, no mesh, no ray-caster, so the 150 draw-call budget is untouched (D-12).
- Select-then-confirm card (RoomCard) with the PoiCard and DoorMenu chrome: 12 px chamfer, Cascadia Code, 44 px button, nothing under 12 px, authored names as React text only.
- Door and POI priority, the existing `isTap` rule, and a second-pointer gesture mark so pinch, twist and two-finger pan never pick a room; right-click picks a room too.
- Five independent GM-only layers (picker data, store, card anchors, overlay props, card), all keyed on `roomsAllowed = isGM && onRoomToggle`, with tests at every layer plus mutation checks.
- GM console hands the mutation-gated existing `handleRoomToggle` to the surface; PARITY row 32 added with rows 1 to 31 and the five pending-user-decision rows untouched.
- Plan verification: `pnpm vitest run src/components/domain/ship3d src/components/gm/views src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx` passes, 69 files and 1145 tests (baseline 67 and 1100); `pnpm run typecheck` clean; `pnpm run build` succeeds; `git rev-list --count 0c817bd..HEAD -- core docs/schemas` prints 0.

## Task Commits

1. **Task 1 (tracer): GM tap selects a room, card shows, REVEAL sends onRoomToggle**
   - RED `a65b52d` (test), GREEN `afbada4` (feat)
2. **Task 2: harden the room pick (shapes, overlap, perspective and yaw, gestures, right-click, anchors)**
   - RED `f6fdf1a` (test), GREEN `5897a0b` (feat)
3. **Task 3: compose the room pick on the 3D surface**
   - RED `c263f0e` (test), GREEN `7b9008a` (feat)
4. **Task 4: GM console wiring, player pin, PARITY row 32**
   - RED `8de861d` (test), GREEN `7e60083` (feat)

**Plan metadata:** committed separately (docs: complete plan).

## TDD Evidence

The plan is `type: execute` with `tdd="true"` tasks, so the RED evidence is recorded here rather than run through `check tdd-red-evidence`. Each RED run was `pnpm vitest run <target files>` with a non-zero exit.

- **Task 1 RED** (`roomToggle.tracer.test.tsx`): 6 of 6 failed, all on planned assertions: no card (`null` where a card was expected), `selection` null where `{ kind: 'room' }` was expected, store accepting a room selection it must refuse. No import or fixture fault. Semantic assessment: valid RED. Note: the standalone "RoomCard without onToggle renders nothing" case (Test 6b) was added with GREEN, because a static import of the not-yet-existing `RoomCard` would have made the whole file an import fault.
- **Task 2 RED** (`roomPick.test.ts`, `ScenePicker.test.tsx`): 8 failed on assertions: circle, concave polygon, hole, smaller-area overlap, multi-touch guard, right-click room pick, and two `roomAnchors` cases (`TypeError: roomAnchors is not a function`, the not-yet-implemented export). Characterisation tests that passed on the first run, as the plan allowed: the orthographic, perspective and yawed-root maths, `roomAtGrid` rects and gaps, tie order, corridors, malformed input, ScenePicker priority, fail-closed and orbit cases, and both selectionStore cases.
- **Task 3 RED** (`EncounterHologram.gm.test.tsx`, `EncounterHologram.test.tsx`, `Ship3DView.test.tsx`): 7 failed on assertions (`allowRoomPick` undefined where true or false was expected, `onRoomToggle` not forwarded, callback list mismatch).
- **Task 4 RED** (`EncounterView.dev3d.test.tsx`): 4 failed on assertions (callback list lacking `onRoomToggle`, `toggleRoom` never called). The player no-callback loop and the stale-bundle callback assertion are characterisation (see mutation note below).

## Mutation Checks

| Check | Result |
|---|---|
| Remove the `roomsAllowed` guard in `selectionStore.select` | tracer Test 6 red |
| Remove the `allowRoomPick` check in `ScenePicker` | tracer Test 6 red |
| Remove the multi-touch mark | ScenePicker Test 10 red |
| Larger area wins instead of smaller | roomPick overlap test red |
| Drop the hole test | roomPick hole test red |
| Drop the `isGM` term in `EncounterHologram` | player stray-callback test red |
| Pass `roomPick` data when rooms are not allowed | GM Test 2 and both player tests red |
| Remove `onRoomToggle` from the GM encounter prop | GM Tests 1, 2, 3 (list) and 4 red |
| Build the callback outside `mapMutationProps` | **not detectable, see Deviations** |

All mutated files were restored after each run (the working tree was clean apart from the planned commits).

## Decisions Made

See the `key-decisions` frontmatter. The two worth repeating: the smaller floor area wins where rooms overlap, and the card anchors at the room's label point without `label_offset`.

## Deviations from Plan

### Auto-fixed Issues

None.

### Plan expectation that cannot be met

**1. [Plan check not achievable] Task 4 mutation "building the callback outside mapMutationProps turns Test 3 red"**
- **Found during:** Task 4
- **Issue:** While the shown bundle is stale, `gmInput` is null, so `show3DEncounter` is false and the 3D surface is not mounted at all (the existing stale test already asserts `surface()` has length 0). No render of the surface can carry any callback in that state, so moving `onRoomToggle` outside `mapMutationProps` leaves every test green. The gate is therefore a redundant second line behind the surface gate, exactly as for the existing `onDoorStatusChange`.
- **Action:** Added the `onRoomToggle` stale-bundle assertion as planned (it holds), kept the `mapMutationProps.onRoomToggle` acceptance grep (count 1) as the structural pin, and did not weaken the design to make the mutation detectable.
- **Files:** `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx`

### Small additions inside the plan's intent

- `groundPointAt` also returns null when the ray meets the plane beyond the far plane (t above 1), not only behind the near point: a ground point that is never drawn must not be pickable.
- The `contextmenu` path now returns early only when both door and room picking are off (it used to return when door picking was off), so a right-click on a room works on a surface that has room picking but no door callback; the browser menu is still always prevented.
- Test 6b (standalone `RoomCard` without `onToggle`) was added with GREEN, see TDD Evidence.

**Total deviations:** 0 auto-fixed, 1 unachievable plan check (documented), 3 small additions.
**Impact:** none on behaviour or scope.

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path, file access or schema surface; the toggle goes through the existing room-visibility endpoint.

## Human Verification (open item, U-06)

The real-browser check on the Morrigan is queued, not done. `pnpm run build` succeeds; per the project note, run it and hard refresh (Ctrl+Shift+R) the GM console, because runserver serves the unhashed Vite build. With the dev 3D switch on and a player display (`/terminal/`) open beside it:

1. Top-down: click a revealed room floor (card shows name, REVEALED, one HIDE button), press HIDE; click the now hidden ghost room, press REVEAL.
2. Click a door (door menu opens, not the room card), click a POI marker (POI card opens).
3. Left-drag to yaw or pan: no card. Escape with a card open, click empty floor, click a room then another room: card closes or replaces, nothing changes.
4. Switch to orbit and repeat, including a room seen behind a wall (a wall-face click may pick the floor behind it, the known limit of floor-plane picking: judge acceptable or report).
5. Right-click a room. On a touch device, if one is at hand, tap a room and try a pinch (no card). The `/terminal/` display is never phone-tested.
6. Expected: the card opens over the clicked room at its label point (a concave room's label point can lie outside its floor, watch for that), nothing changes until the button is pressed, pressing it reveals or hides on the player display with the normal reveal animation, and the player display never shows a card or accepts a click.

## Issues Encountered

None.

## Next Phase Readiness

Plan 39-17 is the last gap-closure plan in the phase; the human check above is the one open item for it. PARITY row 32 is `done`, and the glb parity checklist line for the room card already exists (added with the Phase 44 gate). Phase 40 token and deck interaction can reuse the picker's priority order and the `roomsAllowed` pattern.

## Self-Check: PASSED

- Created files exist: `roomPick.ts`, `RoomCard.tsx`, `roomPick.test.ts`, `roomToggle.tracer.test.tsx` (checked).
- All eight task commits are ancestors of HEAD (`a65b52d`, `afbada4`, `f6fdf1a`, `5897a0b`, `c263f0e`, `7b9008a`, `8de861d`, `7e60083`).
- Acceptance greps: no `Raycaster` or `raycast` in ScenePicker or roomPick; `allowRoomPick` 4 in ScenePicker; `roomsAllowed` 3 in selectionStore and 9 in EncounterHologram; `onRoomToggle` 5 in the overlay, 7 in EncounterHologram, 2 in Ship3DView, 2 in the GM EncounterView; `isGM && onRoomToggle` 1; no raw-markup insertion in RoomCard; PARITY has row 32 once, 32 rows, 5 pending-user-decision rows; `core` and `docs/schemas` untouched.
