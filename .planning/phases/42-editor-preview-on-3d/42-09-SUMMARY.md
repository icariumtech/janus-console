---
phase: 42-editor-preview-on-3d
plan: 09
subsystem: ui
tags: [deckplan-editor, ship3d, r3f, pick, highlight, floor-add, escape, monaco, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 04 editorPick (pickEditorTarget, labelProxyTargets, editorGesture), plan 05 planPoiAdd and the parse signal, plan 08 EditorInteractionLayer and the stable option wrappers, plan 12 editor overlay (POI decals)"
provides:
  - "createEditorHighlight (get, set, clear, subscribe): the editor's own mark store, separate from the stock selection store"
  - "EditorInteractionLayer: door, drawn-room-label and bare-floor presses as lock-free tap sessions decided by editorGesture; POI tap is a pick; floor add; clear outcome; the 2 px #7ab8b8 ring"
  - "Highlight lifetime: next pick, floor add, Escape (not in editable targets, not during a drag), quick click outside every room, deck change, unmount, and a good parse that shows the element gone"
  - "EditorSurfaceOptions gains onPick, onFloorAdd and highlight; FileEditorView.onEmptyCellClick goes through planPoiAdd and returns the new id or null"
affects: [42-10, 42-11]

requirements-completed: []

actuals:
  tokens: 18600
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Imperative ring: a DOM box placed from the marked element's current proxy in useFrame, on store change and on anchor change; the store change also invalidates the demand-driven canvas"
    - "Press sessions split in two: a POI press locks the camera and may become a drag; every other press is a tap session with no lock and no pointer capture, decided at release"
    - "Layer-local element-gone check two animation frames after a good parse, mirroring the ghost hold"
    - "One persistent window keydown listener owned by the controller (not per-session), so Escape ordering is decided in one place"

key-files:
  created: []
  modified:
    - src/components/domain/ship3d/editor/editorSignals.ts
    - src/components/domain/ship3d/editor/editorOptions.ts
    - src/components/domain/ship3d/editor/EditorInteractionLayer.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - src/components/gm/views/FileEditorView.tsx
    - src/components/domain/ship3d/editor/__tests__/editorSignals.test.ts
    - src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx

key-decisions:
  - "A floor press's cell is read where the press began (poiDropVerdict at press time), so a camera pan under a tap cannot move the ground under the pointer; a press whose ray misses the slab plane is neither an add nor a clear"
  - "The layer only treats a press as a scene press when its target is the canvas itself, so a button laid over the canvas can never add a POI"
  - "The parse revision the mark was set at is recorded by the layer from the store subscription (not by each caller), so a mark set from anywhere, including a test, carries the right revision"
  - "Element-gone is decided from the anchor props (doors, pois, labels), not from projection, so an element panned off screen keeps its mark"
  - "The mark is cleared when the layer unmounts, so a layer that mounts again starts clean"
  - "The pane's onFloorAdd maps an undefined (2D-style) result to null"

patterns-established:
  - "Escape cancels a drag and nothing else; with no drag it clears the mark unless the target is input, textarea, select or contenteditable (nearest [contenteditable] not 'false')"

coverage:
  - id: D1
    description: "A tap on a door, a POI or a drawn room label calls onPick once and marks the element; no lock is taken for a door or label press, a door dragged 5 px or more is ignored, a label press that moves over 10 px picks nothing"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: pick and highlight (plan 09, D-11, UI-8, UI-9)"
        status: pass
    human_judgment: false
  - id: D2
    description: "A label hidden by the overlap rule is not pickable (a tap at its anchor picks the drawn label's room or nothing); once the camera separates the labels both pick; a label off the canvas has no proxy"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#overlapping room labels (A15)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The ring is a 2 px solid #7ab8b8 box (never amber) sized to the element's proxy, following camera pans and zoom each frame and hidden while the element has no anchor"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#the ring (UI-8)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A quick floor tap inside a room calls onFloorAdd once with the integer cell (on decks rotated 0, 90, 180 and 270 degrees); a slow tap, a held 5 to 10 px press, a pan and a tap outside every room add nothing; the returned id is marked and a null return marks nothing"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: the floor-tap add (plan 09, D-02, UI-4, UI-9, A7)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The mark clears on a quick click outside every room, on Escape (not in an editable target, not during a drag), on a deck change, on unmount, and after a good parse that shows the element gone; a failed parse and a signal not newer than the mark never clear it; the Escape listener never prevents or stops the event and is removed on unmount"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: the highlight lifetime (plan 09, UI-SPEC Open Item 8, UI-8)"
        status: pass
    human_judgment: false
  - id: D6
    description: "The pane's onPick maps door, poi and room to onDoorClick, onPoiClick and onRoomClick; onFloorAdd maps to onEmptyCellClick(cell.x, cell.y) and returns its string result (null for null or nothing); both wrappers and the highlight store keep one identity across re-parses; the 2D fallback still gets the same handlers"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#onPick wrapper and highlight store (plan 09, D-11, UI-8)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#onFloorAdd wrapper (plan 09, D-02)"
        status: pass
    human_judgment: false
  - id: D7
    description: "End to end in a real browser: the floor tap adds a POI line in Monaco and jumps to it with the ring on the new decal, a tap on a door, POI and room label jumps Monaco, Escape on the canvas clears the ring and Escape typed in Monaco leaves it. FileEditorView.onEmptyCellClick (planPoiAdd, the live Monaco text, the rAF jump) has no test file by design; WebGL, Monaco and a real pointer are absent from jsdom"
    requirement: EDIT-07
    verification: []
    human_judgment: true
    rationale: "The plan's browser check (build, hard refresh, tap floor, door, POI, label, Escape on canvas and in Monaco) was not run by the executor; it is left for plan 11's end-of-phase device check"

plan_head_before: c23803aabdfb96d0a0820ceece065d45cc70eb1b
plan_head_after: 49fed7d094a8846f8b1238512771ce105367d281
commits: 4
duration: 9min
completed: 2026-12-21
---

# Phase 42 Plan 09: Pick, highlight and floor-tap add Summary

**Tapping a door, POI or drawn room label in the editor's 3D preview jumps Monaco and rings the element in teal; a quick floor tap inside a room adds a POI through planPoiAdd, jumps to it and marks it; the mark lives in its own store and follows the UI-SPEC lifetime (pick, add, Escape outside editable targets, bare-space click, deck change, unmount, element gone after a good parse).**

## Performance

- **Duration:** 9 min (2026-12-21T04:35:41Z to 04:44:15Z)
- **Tasks:** 2 (1 tracer, 1 auto, both `tdd`), 4 commits (a RED and a GREEN each)
- **Files:** 9 modified, none created or deleted; no file under `docs/schemas/` changed (no YAML shape change)

## Accomplishments

- `createEditorHighlight` in `editorSignals.ts`: imperative, identity-stable, copies its listener set before notifying and survives a throwing listener, like the parse signal. It is deliberately not the stock selection store, whose selection opens the PoiCard, DoorMenu and RoomCard (UI-8). No file under `editor/` imports `ui/selectionStore`.
- `EditorInteractionLayer` press handling is split in two. A POI press still locks the camera synchronously and can become a drag (a release under 5 px is now a pick). Every other press (door, drawn room label, bare floor) is a tap session: window `pointerup` and `pointercancel` listeners only, no lock, no capture, so the camera pans under it. `editorGesture` decides at release: pick, drag (a door drag is ignored until plan 10), floor-add, clear or dead.
- Room-label proxies are built at press time from the same projection, the same `labelBoxFor` boxes, the same off-canvas filter and the same overlap rule as `RoomLabelLayer` (through `labelProxyTargets`), so a culled label has no proxy (A15). A mutation check (an unbounded canvas passed to the helper) fails the off-canvas test.
- Floor add: `poiDropVerdict` at press time (ship root passed to `groundPointAt`, A7) gives the cell and the room rule (UI-4); `editor.onFloorAdd(cell)` is called once and the returned POI id becomes the mark. Rotated 0, 90, 180 and 270 degree decks report the cell under the pointer; a mutation check (root passed as null) fails the 90, 180 and 270 cases.
- The ring: a `data-editor-ring` DOM box (2 px solid `#7ab8b8`, border-box, pointer-events none) sized to the element's proxy (44 px square for doors and POIs, the label box wide and at least 44 px tall for rooms), placed in `useFrame`, on every store change (which also invalidates the demand-driven canvas) and whenever the anchors change; hidden while the element has no anchor or has no drawn proxy.
- Lifetime: Escape (one persistent window listener; cancels a drag only, otherwise clears; ignores input, textarea, select and contenteditable targets including children; never prevents or stops the event; removed on unmount), a quick click outside every room, a deck change (new `deckId` prop), unmount, and a good parse followed (two animation frames later, as the ghost hold waits) by a check that the element still has an anchor. A failed parse and a signal that is not newer than the mark never clear it.
- Pane: stable `onPick` (door to `onDoorClick`, poi to `onPoiClick`, room to `onRoomClick`) and `onFloorAdd` (to `onEmptyCellClick(cell.x, cell.y)`, result or null) wrappers over a latest-handler ref, and one highlight store, all in the single memoised editor option. `FileEditorView.onEmptyCellClick` now computes `planPoiAdd` from the live Monaco text at tap time (T-42-23), applies it, jumps on the next frame and returns the new id, or null for a null plan or an editor that is not ready.

## TDD record

- **Task 1 (tracer) RED `7c5e871`:** store cases, layer pick, overlapping-label and ring cases, pane `onPick` and highlight cases, a signature-only `createEditorHighlight` stub and the `labels` and `deckId` layer props (with the two props passed from `SceneLayers`); 25 failed. Classifier `RED_EVIDENCE_OK` (`target_test_failed`) for `a tap on a drawn room label calls onPick with the room, marks it and takes no lock` (`expected "spy" to be called 1 times, but got 0 times`). semanticAssessment: the target executed, was not skipped, and failed on the planned assertion because the layer ignored a label press. A first record named the target by its short name and the classifier found no match (`no_target_test_failure`); it was re-recorded with the qualified `file > suite > test` name the tap-flat reporter emits. **GREEN `ba3dd6a`.** Tracer gate (auto mode): re-ran the task verify (the `editor` suites, the pane 3D test and `pnpm run typecheck`) and the wider `ship3d` plus `deckplan` suites (114 files, 1884 tests), all passed, then expanded.
- **Task 2 RED `5a09d3f`:** floor-add, clear, Escape, deck-change, unmount, element-gone and pane `onFloorAdd` cases, the `onFloorAdd` option type and the widened prop type; 23 failed (the reject cases pass before and after, as they should). Classifier `RED_EVIDENCE_OK` for `a quick tap on bare floor inside a room calls onFloorAdd once with the integer cell and takes no lock` (spy called 0 times, expected 1). semanticAssessment: executed, failed on the planned assertion because the layer started no session for a floor press. **GREEN `49fed7d`.**
- **REFACTOR:** none needed.
- Mutation checks run on GREEN: removing the editable-target guard fails 5 tests; passing a null root fails 5 rotated-deck tests; removing the `rev <= highlightRev` guard fails the not-newer-than-the-mark test (the first draft of that test was vacuous, nothing was ever published after the mark, so it was rewritten to drive the captured listener directly).

## Task Commits

1. Task 1 RED `7c5e871`, GREEN `ba3dd6a` (pick, store, label proxies, ring, pane `onPick`)
2. Task 2 RED `5a09d3f`, GREEN `49fed7d` (floor add, Escape, lifetime, `planPoiAdd`, pane `onFloorAdd`)

## Decisions Made

See `key-decisions` above. Each refines a behaviour the plan left open; none changes a public contract.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `EncounterHologram.tsx` had to pass the new layer props**
- **Found during:** Task 1 RED (`pnpm run typecheck`)
- **Issue:** the layer needs the drawn label anchors and the deck id (the plan names the label proxies and the deck-change clear but lists neither the file nor the wiring); `SceneLayers` already holds both `labels` and `deckId`.
- **Fix:** passed `labels={labels}` and `deckId={deckId}` to `EditorInteractionLayer` (two lines).
- **Files modified:** `src/components/domain/ship3d/EncounterHologram.tsx` (not in the plan's `files_modified`)
- **Commit:** `7c5e871`

**2. [Rule 2 - Missing critical] A press on anything but the canvas is not a scene press**
- **Found during:** Task 2 GREEN, reasoning about the floor press
- **Issue:** the press listener sits on the canvas parent in the capture phase, so a click on a button laid over the canvas would have been read as a floor tap and could have added a POI.
- **Fix:** `onDown` returns unless `event.target` is the canvas; a test presses a button and expects no add.
- **Files modified:** `src/components/domain/ship3d/editor/EditorInteractionLayer.tsx`
- **Commit:** `ba3dd6a` (guard), `5a09d3f` (test)

**3. [Rule 2 - Missing critical] A second finger or a pointer cancel ends a tap session; a throwing handler is swallowed**
- **Found during:** Task 1 and Task 2 GREEN
- **Issue:** a pinch would otherwise complete as a floor tap; a throwing `onPick` or `onFloorAdd` would break press handling and, for the jump, drop the mark.
- **Fix:** the second-pointer rule of the drag session now covers tap sessions; both handlers are called inside try/catch, and the mark is set before the jump.
- **Files modified:** `src/components/domain/ship3d/editor/EditorInteractionLayer.tsx`
- **Commit:** `ba3dd6a`, `49fed7d`

**4. [Rule 1 - Bug] A plan 08 test counted the layer's parse-signal subscriptions**
- **Found during:** Task 2 GREEN
- **Issue:** `unsubscribes from the parse signal when the hold ends and on unmount` expected exactly one `subscribe` call; the layer now holds its own long-lived subscription for the element-gone check, so the count is two.
- **Fix:** the test now gives each subscription its own unsubscribe spy and asserts that the hold's subscription is added by the drop and removed on unmount, and that every subscription is released.
- **Files modified:** `src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx`
- **Commit:** `49fed7d`

**Total deviations:** 4 auto-fixed (1 blocking, 2 missing critical, 1 bug). **Impact:** none on scope or contracts.

Notes on interpretation (not deviations):
- `workflow.tdd_mode` requires a RED commit first, so each task is a `test` commit then a `feat` commit with signature-only stubs (the store in Task 1; option types in Task 2).
- The plan lists `editorSignals.test.ts`, `EditorInteractionLayer.test.tsx` and the pane test as the new cases; `useFrame` had to be added to the layer test's `@react-three/fiber` mock (the layer now uses it for the ring) and the harness gained `labels`, `deckId`, `onPick`, `onFloorAdd` and `highlight` defaults.
- The existing pane test that pins the editor option's keys now lists `highlight`, `onFloorAdd` and `onPick` as well.

## Issues Encountered

- The first RED evidence record named the target by its short test name and the classifier could not match it (the tap-flat reporter emits `file > suite > test`); fixed by using the qualified name.
- The browser check in the plan's `<verification>` (build, hard refresh, tap floor, door, POI and label, Escape on the canvas and in Monaco) was not run: WebGL, Monaco and a real pointer are not available to the executor. Coverage item D7 is marked `human_judgment: true`; it belongs to plan 11's end-of-phase device check, which should include a touch tap on the secondary touch screen (the tap path uses pointer events, so touch takes the same route).

## Authentication Gates

None.

## Known Stubs

None. The signature-only `createEditorHighlight` of Task 1's RED commit is replaced in its GREEN commit.

## Threat Flags

None. No new endpoint, auth path, file access or schema change. Both register entries are mitigated and tested: T-42-23 (`onEmptyCellClick` recomputes `planPoiAdd` from the live Monaco text at tap time; a null plan adds nothing and returns null), T-42-20 (the Escape handler ignores editable targets and their children, never calls `preventDefault` or `stopPropagation`, and is removed on unmount; all three are asserted).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 10 (door drag) can extend the tap session: a door press that moves 5 px or more is already classified `drag` by `editorGesture` and ignored; it needs to take the lock and start a session there instead.
- EDIT-07 is not marked complete: plans 10 and 11 still declare it.

## Self-Check: PASSED

- Files: all 9 modified files exist; no file was created or deleted.
- Commits `7c5e871`, `ba3dd6a`, `5a09d3f`, `49fed7d` are ancestors of HEAD; `git rev-list --count` from the recorded base gives 4.
- Verification: `pnpm run typecheck` passes; `pnpm vitest run src/components/domain/ship3d src/components/gm` passes (160 files, 3105 tests); `grep -c createEditorHighlight editorSignals.ts` is 1 or more, `grep -c onFloorAdd DeckplanPreviewPane.tsx` is 3, and no file under `editor/` imports `ui/selectionStore`.

---
*Phase: 42-editor-preview-on-3d*
*Completed: 2026-12-21*
