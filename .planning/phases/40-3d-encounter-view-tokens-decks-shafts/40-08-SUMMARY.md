---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 08
subsystem: ui
tags: [tokens, drag, camera-lock, picker, r3f, vitest, tdd, encounter]
requires:
  - phase: 40
    provides: "40-03 tokenDrag/tokenDrop/tokenSurface rules; 40-06 TokenSceneLayer and tokenContent; 40-07 token selection kind and card UI"
provides:
  - "ship3d/camera/dragLock.ts: createDragLock() -> {lock, unlock, isLocked, subscribe}, synchronous"
  - "CameraRig prop dragLock: controls.enabled and the twist hook follow the lock"
  - "ScenePicker props tokens, draggableIds, onTokenPress; ScenePick.kind 'token'; token priority over door, POI and room"
  - "tokenContent: setDragPreview, setPlacementPreview, clearPreview, TokenContentHandle, ORIGIN_DIM"
  - "ship3d/tokens/TokenDragLayer.tsx: forwardRef layer with press(id, pointerId, sample), SNAP_BACK_MS, COMMIT_SAFETY_MS"
  - "EncounterHologram wiring: one drag lock per hologram, token anchors and draggable ids by viewer, tap and drag-start to the selection store, tokensAllowed"
affects: [40-09, 40-10, 40-12, 40-13]
plan_head_before: 4ea5dfc00007a436e8809802ac2567894e6cf38c
plan_head_after: 97690903638c0397f222557f13392c1a40c6c207
actuals:
  tokens: 19600
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "A synchronous external lock store (not React state) disables camera-controls from inside the capture-phase press, before the controls read the same pointer-down"
    - "The drag controller is plain closures over a latest-props ref; React only forwards props and lifecycle, so a drag never re-renders the canvas children"
    - "Previews are hidden, not removed, scene objects built on first use: at most 2 extra draw calls while shown, none when cleared"
    - "Every drag exit path funnels through one endSession that removes listeners, releases pointer capture and unlocks"
key-files:
  created:
    - src/components/domain/ship3d/camera/dragLock.ts
    - src/components/domain/ship3d/camera/__tests__/dragLock.test.ts
    - src/components/domain/ship3d/tokens/TokenDragLayer.tsx
    - src/components/domain/ship3d/tokens/__tests__/TokenDragLayer.test.tsx
  modified:
    - src/components/domain/ship3d/camera/CameraRig.tsx
    - src/components/domain/ship3d/camera/__tests__/useTwistGesture.test.tsx
    - src/components/domain/ship3d/ui/ScenePicker.tsx
    - src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx
    - src/components/domain/ship3d/tokens/tokenContent.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenContent.test.ts
    - src/components/domain/ship3d/tokens/TokenSceneLayer.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx
key-decisions:
  - "The lock is applied from the lock's own subscription callback (controls.enabled = !isLocked()), never from a React state change, so the controls are off before they read the press (D-01, RESEARCH Conflict 12); a useSyncExternalStore mirror only feeds the twist hook"
  - "A drop on the token's own cell is treated as a refusal (ghost goes home, no onMove): a no-op server move would leave the ghost stuck for the 2 s safety clear"
  - "The hub passes the surface onMove to the canvas by identity and compares it in sameHologram and sameCanvasContent, following the existing callback pattern; surfaces must pass stable callbacks (plan 09)"
  - "TokenDragLayer is a forwardRef component with an imperative press(), so the picker's onTokenPress reaches it without adding state to the canvas children"
requirements-completed: []
coverage:
  - id: D1
    description: "Synchronous drag lock: notifies once per change, silent on repeats, isolated subscribers, state readable inside the notification; the rig disables controls and the twist hook while locked and restores them on unmount"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/dragLock.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/useTwistGesture.test.tsx"
        status: pass
    human_judgment: false
  - id: D2
    description: "Picker: a token within 22 px wins over door, POI and room; a press on a draggable token is claimed in the capture phase on the canvas parent and its release picks nothing; a non-draggable token is a normal tap; a second pointer is ignored"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx#ScenePicker tokens"
        status: pass
    human_judgment: false
  - id: D3
    description: "Previews: one ghost disc and one target marker (teal solid when valid, hazard dashed when not, 0.8), origin dimmed to 0.22 and restored to fade times dim, placement ghost at 0.6 with no dim, at most 2 extra draw calls, none when cleared"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenContent.test.ts#the drag preview"
        status: pass
    human_judgment: false
  - id: D4
    description: "Drag layer: 5 px starts a drag, a release before is an untimed tap, ground raycast and cell snap through resolveDrop, commit calls onMove with the room id, refusals (outside rooms, occupied, hidden room for a player, own cell) call nothing and slide home, Escape, pointer cancel, a second pointer, a view-key change, a vanished token and an unmount all end with no commit and the lock released"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/TokenDragLayer.test.tsx"
        status: pass
    human_judgment: false
  - id: D5
    description: "Hub: rig and drag layer share one lock; picker anchors and draggable ids by viewer (GM all, player own player tokens, none without a move callback, none for hidden-room tokens); tap selects, drag start closes; identical payload never re-renders the canvas; the view key changes with deck, projection and rotation; GM-only token callbacks never reach the layers"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#dragging tokens"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx#dragging tokens"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D6
    description: "A one-finger touch drag on a token leaves the camera still on a real device, a mouse drag snaps to cells in top-down and in orbit, and Escape and a rotation step cancel"
    requirement: TOKN-08
    human_judgment: true
    rationale: "camera-controls documents `enabled` without saying which inputs it covers (RESEARCH Conflict 12); jsdom has no camera-controls pointer handling or real touch, so this is the recorded real-browser check for the plan 13 human check"
duration: 10 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 08: Token Drag Summary

**Tokens are draggable in the 3D view: a synchronous drag lock disables camera-controls from the capture-phase press, a drag layer runs plan 03's pending/dragging machine and `resolveDrop` over a ground-plane raycast with a ghost disc and target marker, and the hub wires the move through the surface `onMove`.**

## Performance

- **Duration:** about 10 min (2026-12-10T03:39Z to 03:49Z)
- **Tasks:** 3 (each `tdd="true"`: RED test commit then GREEN feature commit)
- **Files:** 14 (4 created, 10 modified), about 1,800 lines added

## Accomplishments

- **Camera lock (Task 1):** `createDragLock` is a plain listener-set store: `lock()`/`unlock()` notify once per real change, copy the listener set before notifying and catch a throwing listener so the others still run. `CameraRig` subscribes in a layout effect keyed on the controls instance and sets `controls.enabled = !isLocked()` inside the subscription callback, so the controls are disabled before they read the press that took the lock. The effect re-applies for the fresh controls of a mode change and restores `enabled = true` on cleanup. A `useSyncExternalStore` mirror feeds `useTwistGesture({ enabled: !locked })` in place of the hard-coded `true`.
- **Picker (Task 2):** token anchors are picked first (a token within 22 px beats a door and POI that are also in range). A second pointer-down listener in the capture phase on the canvas parent claims a press on a draggable token and calls `onTokenPress` synchronously; the picker then marks the pointer as owned, so the matching release and cancel report nothing and a second pointer is ignored. A non-draggable token is a normal tap pick (read-only card for a player).
- **Previews (Task 2):** `tokenContent` gains `setDragPreview`, `setPlacementPreview` and `clearPreview`. The ghost disc (type colour, full opacity for a drag, 0.6 for placement) and two marker outlines (teal `#7ab8b8` solid, `COLORS.hazard` dashed, both 0.8) are built on first use and then only moved, recoloured and shown or hidden: at most 2 extra draw calls, none once cleared. The dragged origin is held at 0.22 and restored to its fade times dim, and a fade write during the drag cannot lift it.
- **Drag layer (Task 2):** `TokenDragLayer` renders nothing and exposes `press(id, pointerId, sample)`. It locks, captures the pointer and listens on the canvas and window; 5 px starts the drag and calls `onDragStart` once; each move casts the pointer to the slab plane with `groundPointAt` (one path for top-down and orbit), snaps through `resolveDrop` and updates the preview through the handle. Release commits through `onMove(id, x, y, roomId)` and keeps the ghost until the token content changes (2 s safety clear); every refusal calls nothing and slides the ghost home over 200 ms (instant under reduced motion). Escape, pointer cancel, a second pointer, a `viewKey` change, a vanished token and an unmount cancel with no commit. All exits go through one `endSession` (listeners off, capture released, `dragLock.unlock()`).
- **Hub (Task 3):** one lock per hologram goes to `CameraRig` and `TokenDragLayer`; `SceneLayers` builds picker anchors from `visibleTokens` (disc centre, `floorY + ROOM_T + 0.02`) and `draggableIds` from `canDragToken` (GM all, player own player tokens, none without `onMove`); a tap selects `{kind: 'token'}`, a drag start clears the selection, and the store takes `tokensAllowed: tokens !== undefined`. `TokenSceneLayer` keeps a shared `handleRef` on the current content. The memo keys carry the move callback, the lock, the handle ref and the view key.

## Task Commits

1. **Task 1 RED:** `ca98638` test(40-08): add failing drag lock tests
2. **Task 1 GREEN:** `4a01241` feat(40-08): lock the camera controls during a token drag
3. **Task 2 RED:** `4f1ec3f` test(40-08): add failing token pick and preview tests
4. **Task 2 GREEN:** `58a9488` feat(40-08): pick tokens, drag them and preview the drop
5. **Task 3 RED:** `3ad7c6b` test(40-08): add failing token drag hub tests
6. **Task 3 GREEN:** `9769090` feat(40-08): wire token dragging into the encounter hologram

## Verification

- `pnpm vitest run src/components/domain/ship3d/camera`: 13 files, 183 tests pass (dragLock 4 new, twist +1).
- `pnpm vitest run src/components/domain/ship3d/ui src/components/domain/ship3d/tokens`: 23 files, 325 tests pass.
- `pnpm vitest run src/components/domain/ship3d`: 76 files, 1277 tests pass. Full `pnpm vitest run`: 127 files, 2538 tests pass.
- `pnpm run typecheck`: exit 0 after each task.
- Acceptance greps: `enabled: true` in CameraRig 0, `dragLock` in CameraRig 11, `capture` in ScenePicker 5, `resolveDrop` in TokenDragLayer 3, `dragLock.unlock` in TokenDragLayer 2, `canDragToken` / `createDragLock` / `tokensAllowed` in EncounterHologram 2 / 2 / 3.
- RED evidence: each RED run failed on the intended cause (missing `../dragLock` module; assertion failures for the picker, preview and hub cases) while every existing test passed. The format-based `tdd-red-evidence` classifier is for `type: tdd` plans; this plan is `type: execute`, so it was not run.

## Deviations from Plan

### Auto-fixed / design adjustments

**1. [Rule 2 - Missing critical] Added a `TokenDragLayer` test file**
- **Found during:** Task 2
- **Issue:** The plan's `files_modified` lists no test for the drag layer, but T-40-27 (stuck lock) says every exit path is "asserted in the layer tests".
- **Fix:** Added `tokens/__tests__/TokenDragLayer.test.tsx` (18 tests) with `useThree` mocked like the picker suite: lock and capture on press, tap, snap and commit, 2 s safety clear, refusals, hidden room, animated snap-back, and every exit path asserting the lock is released.
- **Commit:** `58a9488`

**2. [Design] A drop on the token's own cell is a refusal**
- **Issue:** `resolveDrop` returns `commit` for the token's own cell (its own id is excluded from occupancy). Calling `onMove` for it would be a no-op server write and leave the ghost stuck until the 2 s clear.
- **Fix:** The layer treats it as a refusal: no `onMove`, the ghost goes home.
- **Commit:** `58a9488`

**3. [Rule 2 - Hardening] Picker clears a stale owned press**
- **Issue:** If the drag layer ended a press and the picker never saw its release (a pointer that left the window), the picker would ignore every later press.
- **Fix:** A new primary pointer-down clears the owned pointer before the token hit test.
- **Commit:** `58a9488`

**4. [Interface extension] Preview `showMarker` option and `TokenContentHandle`**
- The snap-back slide needs the ghost without the marker, so the preview args take an optional `showMarker` (default true), and the preview cell may be fractional. `TokenContentHandle` is the three-method `Pick` of the content that `handleRef` points at.
- **Commit:** `58a9488`

**5. [Process] Task 3 implementation written before its tests**
- I wrote the hub wiring first, saved the diff, reverted it, wrote the six-behaviour tests, confirmed 16 new cases fail with the old ones green, committed RED, then re-applied the saved diff for GREEN. No code changed between the first draft and the GREEN commit.

**6. [Task 1 note] The twist test already passed at RED**
- `useTwistGesture` already honoured `enabled` (and re-bound on a flip), so the extra twist case passed before the change; the RED for Task 1 is the missing `dragLock` module, as the plan expects for the lock cases.

**Total deviations:** 6 (2 hardening, 1 added test file, 1 design choice, 1 interface extension, 1 process note). **Impact:** none on scope or the plan's decisions.

## Known Limits

- **One-finger touch on a real device is unverified.** camera-controls documents `enabled` without saying which inputs it covers; the lock is applied synchronously from the capture-phase press, which is the strongest option available in code. The plan 13 human check must confirm a one-finger drag on a token leaves the camera still, a mouse drag snaps in top-down and orbit, and Escape and a rotation step cancel (RESEARCH Conflict 12).
- A second finger placed during a drag cancels it (flagged assumption, kept).
- The drag layer clears its ghost 2 s after a commit if the token content did not change; a surface that reverts a refused move (plan 09) therefore sees the token snap back at that point.
- The surface must pass a stable `onMove` (plan 09): the hub compares its identity to decide whether to re-render.
- The token card anchor and placement are not wired here (plan 10). A token selection currently has no tracked anchor, so nothing renders for it yet beyond the store state.
- No stubs: no hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry.

## Threat Flags

None. The surfaces added are the plan's own T-40-25 (draggable ids from `canDragToken`, empty set without `onMove`, tested for GM and player), T-40-26 (`resolveDrop` refuses a hidden room for a player; the GM bypass is tested as by design), T-40-27 (every exit path unlocks, tested) and T-40-28 (previews are imperative; identical payload never re-renders the canvas, tested), all mitigated.

## Next Phase Readiness

- Plan 09 can pass `onMove` (stable identity) on the GM and player surfaces and revert on a server error; the layer already ignores a player drag without it.
- Plan 10 can mount the card from the existing `{kind: 'token'}` selection, add the token anchor to `TrackedSelection`, and call `setPlacementPreview` through `handleRef`.
- Requirement TOKN-08 stays open: siblings 09, 10 and 13 still deliver parts of it.

## Self-Check: PASSED

Created files `dragLock.ts`, `dragLock.test.ts`, `TokenDragLayer.tsx` and `TokenDragLayer.test.tsx` exist; commits `ca98638`, `4a01241`, `4f1ec3f`, `58a9488`, `3ad7c6b` and `9769090` are ancestors of HEAD; `git rev-list --count` from the recorded plan head gives 6.
