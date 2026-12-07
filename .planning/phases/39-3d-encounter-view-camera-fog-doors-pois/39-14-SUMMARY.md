---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 14
subsystem: ui
tags: [ship3d, picking, labels, r3f, drei-html, vitest]
requires: ["39-06"]
provides:
  - "ui/ScenePicker.tsx: ScenePicker, projectToScreen, PickableAnchor, ScenePick, ScenePickerProps"
  - "ui/labelAnchors.ts: roomLabelAnchors, LabelAnchor, LabelAnchorOptions"
  - "ui/RoomLabelLayer.tsx: RoomLabelLayer, LABEL_COLOUR, LABEL_GHOST_OPACITY"
affects: [39-12, 39-15]
tech-stack:
  added: []
  patterns: ["screen-space picking by projected anchor, no proxy meshes", "one imperative DOM label layer written from useFrame"]
key-files:
  created:
    - src/components/domain/ship3d/ui/ScenePicker.tsx
    - src/components/domain/ship3d/ui/labelAnchors.ts
    - src/components/domain/ship3d/ui/RoomLabelLayer.tsx
    - src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx
    - src/components/domain/ship3d/ui/__tests__/labelAnchors.test.ts
    - src/components/domain/ship3d/ui/__tests__/RoomLabelLayer.test.tsx
  modified: []
key-decisions:
  - "A right-button contextmenu picks a door on movement alone (isTap with time ignored), because Windows fires contextmenu on release and elapsed time says nothing about a drag"
  - "Html is anchored at the canvas centre via calculatePosition with a no-op onOcclude, so fullscreen covers the canvas and the layer never hides itself when the ship origin is behind the camera"
  - "ghost is only ever true for the GM (presentRoomIds null); a player build has no ghost labels"
requirements-completed: [VIEW-04, VIEW-05, VIEW-08]
duration: 25min
completed: 2026-12-07
status: complete
actuals:
  tokens: 14000
  tasks: 2
  commits: 4
plan_head_before: ec44fae4b7d9c45cef43c5d6bb22c5df1bf69381
plan_head_after: c7376e51e52afdbcdd2181fa7e74f6b236a8ba04
---

# Phase 39 Plan 14: ScenePicker and room labels Summary

**Screen-space door and POI picking by projected anchor (22 px, tap under 10 px and 300 ms, no proxy geometry) plus a single imperative DOM room-label layer with the greedy y-ascending overlap rule.**

## Accomplishments

- `ScenePicker` renders nothing; it listens on `gl.domElement`, projects anchors with the exported `projectToScreen` and uses plan 06's `isTap` and `pickNearest`. A drag or a press of 300 ms or more never picks; a tap on nothing reports `null`. Door anchors take part only when `allowDoorPick` is true (T-39-31). `contextmenu` is always default-prevented and picks a door only after a right-button tap, so a right-drag pan does not open the menu (Pitfall 18). Only the primary pointer is tracked and listeners are removed on unmount.
- `projectToScreen` returns null for a point behind a perspective camera or more than 20 percent outside the clip volume; exported for plan 15's anchor tracker.
- `roomLabelAnchors` places a label at `roomLabelGrid` plus `label_offset` via `gridToWorld`, at floor Y + `ROOM_T` + 0.02; nameless rooms get none; a player gets only present rooms; the GM gets all, with `ghost` for rooms where `roomVisibility` is false.
- `RoomLabelLayer` is one drei `Html` (fullscreen, pointer-events none) with one div per label, created once per label set; `useFrame` projects, runs `placeLabels` and writes `transform` and `display` directly. Style is 12 px uppercase Cascadia Code, 1 px spacing, `#7ab8b8`, ghost opacity 0.22. Names are text children only (T-39-30). A label-set or size change invalidates once so the demand frameloop positions new labels.

## Task Commits

| Task | Commit | What |
|------|--------|------|
| 1 RED | 7146379 | failing ScenePicker tests |
| 1 GREEN | f3e84a7 | ScenePicker and projectToScreen |
| 2 RED | 9c893e7 | failing labelAnchors and RoomLabelLayer tests |
| 2 GREEN | c7376e5 | labelAnchors and RoomLabelLayer |

## TDD Gate Compliance

Both tasks were done RED then GREEN. The RED runs failed at import resolution ("Failed to resolve import ../ScenePicker" and "../labelAnchors", "../RoomLabelLayer") because the modules did not exist, so there is no TAP assertion diff for `tdd-red-evidence`; this is a manual semantic RED record. GREEN: 19 tests pass (ScenePicker 10, labelAnchors 5, RoomLabelLayer 4); `pnpm run typecheck` is clean.

Mutation check (T-39-31): changing `kinds.doors && allowDoorPick` to `kinds.doors || allowDoorPick` turned "never reports a door when allowDoorPick is false" red (1 failed, 9 passed); reverted and green again.

## Acceptance greps

- `Raycaster|raycast` in ScenePicker.tsx: 0
- `allowDoorPick` in ScenePicker.tsx: 5
- `buildEncounterContent|overlayContent` in ScenePicker.tsx: 0
- `dangerouslySetInnerHTML|innerHTML` in RoomLabelLayer.tsx: 0
- `placeLabels`: 2, `useFrame`: 3 in RoomLabelLayer.tsx

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base**
- **Found during:** startup
- **Issue:** HEAD (68289cc) was an ancestor of the expected base with a clean tree and no commits of its own, so the phase plan files were absent.
- **Fix:** `git merge --ff-only ec44fae` in this worktree; symlinked `node_modules` (ignored).
- **Files modified:** none tracked.

**2. [Rule 1 - Bug] Test used Array.prototype.at**
- **Found during:** Task 1 typecheck
- **Issue:** the tsconfig lib target lacks `.at`.
- **Fix:** replaced with index access in ScenePicker.test.tsx (same commit as the GREEN change).

**3. [Rule 2 - Missing critical] Html self-hiding and offset**
- **Found during:** Task 2 reading drei `Html.js`
- **Issue:** with `fullscreen`, Html is offset by its group's projected origin and hides itself when that origin is behind the camera, which would blank or shift every label.
- **Fix:** `calculatePosition` pins it to the canvas centre and a no-op `onOcclude` stops the display toggle; `zIndexRange=[5,0]` keeps labels under the floating DOM cards.

## Known Stubs

None.

## Threat Flags

None. T-39-30 (text-only names, img payload test) and T-39-31 (door anchors gated on `allowDoorPick`, mutation-checked) are mitigated as planned.

## Notes for downstream plans

- Plan 12 must pass `allowDoorPick={false}` on the player surface and mount `ScenePicker` and `RoomLabelLayer` inside the canvas with the ship root ref.
- The real drei Html and real WebGL are not exercised in jsdom; positioning against a live canvas is left to UAT.

## Self-Check: PASSED

All six files exist, commits 7146379, f3e84a7, 9c893e7 and c7376e5 are ancestors of HEAD, and the full `ui` test directory and typecheck pass.
