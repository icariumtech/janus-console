---
phase: 42-editor-preview-on-3d
plan: 08
subsystem: ui
tags: [deckplan-editor, ship3d, r3f, poi-drag, ghost, parse-signal, monaco, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 04 pick rules and probe, plan 05 poiDropVerdict / planPoiMove / ghost hold / parse signal, plan 06 gate approved, plan 07 editor lifecycle, plan 12 editor overlay (POI decals)"
  - phase: 40-3d-tokens
    provides: "tokenDrag machine, dragLock, groundPointAt with the ship root, the TokenDragLayer pointer-adapter pattern"
provides:
  - "EditorInteractionLayer: capture-phase POI press, synchronous camera lock, 5 px drag start, ghost ring and target-cell marker, one onPoiDrop per valid drop, every exit through endSession"
  - "Ghost lifecycle: 200 ms slide home on refusal (instant under reduced motion), hold at the written grid point until the re-parse lands, release two frames after the parse signal, slide home on a failed parse, 1000 ms backstop"
  - "FileEditorView.onPoiMove goes through planPoiMove and returns a boolean; the pane's stable onPoiDrop wrapper and per-parse signal publishing"
  - "EditorSurfaceOptions gains onPoiDrop and parseSignal and loses probe; poiColour exported; EditorGestureProbe deleted"
affects: [42-09, 42-10, 42-11]

requirements-completed: [EDIT-07]

actuals:
  tokens: 17100
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "Imperative editor layer: refs and DOM writes inside one drei Html fullscreen layer, no React state per pointer move"
    - "Layer-local frame loop that runs only while a slide or a hold is active (canvas stays frameloop=demand)"
    - "Parse signal published from a React effect on a per-parse counter, so subscribers see the committed scene input"
    - "Stable option wrappers over a latest-handler ref (the hologram memo compares the editor option by identity)"

key-files:
  created:
    - src/components/domain/ship3d/editor/EditorInteractionLayer.tsx
    - src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx
  modified:
    - src/components/domain/ship3d/editor/editorOptions.ts
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/scene/overlayContent.ts
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - src/components/gm/views/FileEditorView.tsx
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
    - src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx
  deleted:
    - src/components/domain/ship3d/editor/EditorGestureProbe.tsx

key-decisions:
  - "The layer reads the ship root through groundPointAt for every ground point (A7); a mutation check (root replaced by null) fails the 90 and 270 degree tests"
  - "A drop on the POI's own cell calls nothing and slides the ghost home, so no identical-text edit reaches Monaco (no spurious undo entry or dirty flag)"
  - "A handler that throws, or an absent onPoiDrop, is a refusal: the ghost slides home rather than hanging"
  - "The held ghost is re-projected every frame from the written grid point, so a pan during the hold keeps it on the point the decal will appear at"
  - "The layer takes doors and POIs only; a room-label press is a bare-floor press for this plan (plan 09 adds label picking), and room labels were dropped from the layer props"
  - "A view-key change also clears a held or sliding ghost, not only an active drag"

patterns-established:
  - "Pending drop revision is read from the parse signal BEFORE calling onPoiDrop, and re-checked right after subscribing"
  - "A new primary press clears any held or sliding ghost before the pick runs"

coverage:
  - id: D1
    description: "Dragging a POI in the 3D preview starts after 5 px, takes the camera lock synchronously, shows a ghost and a target-cell marker, and a release over a room cell calls onPoiDrop once with the integer cell (a drop outside every room or on the POI's own cell calls nothing)"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: the press and the lock"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: the drag and the drop"
        status: pass
    human_judgment: false
  - id: D2
    description: "On a deck rotated 90 or 270 degrees a release over a cell's projected centre reports that cell in deck coordinates"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#on a deck rotated %i degrees a release over the projected centre of cell (6, 1) reports that deck cell"
        status: pass
    human_judgment: false
  - id: D3
    description: "A drag is cancelled with no callback and the lock released by Escape, a pointer cancel, a second pointer, a change of camera mode, yaw, deck or ship centre, and an unmount"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: every exit path releases the lock and calls nothing"
        status: pass
    human_judgment: false
  - id: D4
    description: "Refusals slide the ghost home over 200 ms (instant under reduced motion); an applied drop holds the ghost at the written position until the re-parse lands, then releases it two frames later; a failed parse slides it home; the 1000 ms backstop releases it"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: the ghost after a drop"
        status: pass
    human_judgment: false
  - id: D5
    description: "The pane publishes one parse-signal revision per debounced parse (good or failed) after commit and none for a deck switch; the onPoiDrop wrapper returns false only for a false onPoiMove result; the editor option keeps one identity and carries no probe field"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#parse signal (plan 08, D-13)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#onPoiDrop wrapper (plan 08, D-01)"
        status: pass
    human_judgment: false
  - id: D6
    description: "FileEditorView.onPoiMove applies planPoiMove edits against the live Monaco text and returns a boolean; the end-to-end drag in a real browser (one POI line changes, Ctrl+Z restores it, a refused drop shows the ghost slide home) has not been exercised on a device"
    requirement: EDIT-07
    verification: []
    human_judgment: true
    rationale: "FileEditorView has no test file by design (a thin application of planPoiMove, whose cases are plan 05 unit tests) and WebGL, Monaco and a real pointer are absent from jsdom; the plan's browser check (build, hard refresh, drag a POI, Ctrl+Z, drag outside a room) is left for the end-of-phase device check of plan 11"

plan_head_before: 5da448e89db75c6d1faa2b6dcfec3a313d048827
plan_head_after: b9562e27a7f702c60d94829d2777b8d954e6044d
commits: 6
duration: 11min
completed: 2026-12-21
---

# Phase 42 Plan 08: POI drag layer Summary

**A real R3F drag layer for POIs in the editor's 3D preview: press locks the camera synchronously, a ghost and target-cell marker follow the pointer, and a drop becomes the same surgical planPoiMove edit in Monaco on rotated decks too, with a ghost that slides home on refusal and is held until the re-parse lands.**

## Performance

- **Duration:** 11 min (2026-12-21T04:20:55Z to 04:31:28Z)
- **Tasks:** 3 (1 tracer, 2 auto, all `tdd`), 6 commits (a RED and a GREEN each)
- **Files:** 2 created, 9 modified, 1 deleted; no file under `docs/schemas/` changed (no YAML shape change)

## Accomplishments

- `EditorInteractionLayer` promotes the plan 04 probe's press claim to the real layer: capture-phase `pointerdown` on the canvas parent, `pickEditorTarget` over projected door and POI anchors (a door wins over a POI under it but takes no lock; the camera pans), `dragLock.lock()` inside the handler, the Phase 40 `tokenDrag` machine for the 5 px start, window listeners, and one `endSession` that every exit goes through. Ground point uses `groundPointAt(..., root, floorY + ROOM_T)` with the ship root (A7).
- Ghost ring (24 px, 0.6 opacity, POI-type colour) and an SVG target-cell outline (solid `#7ab8b8` at 0.8 when the cell is a room floor, dashed `#8b5555` otherwise) in one drei `Html fullscreen`, written imperatively on pointer move.
- Ghost lifecycle: refusals slide home to the press point over 200 ms (`slideHomeProgress`, instant under reduced motion); an applied drop holds the ghost at the written integer grid point (A12), re-projected each frame, released two animation frames after a parse signal newer than the drop, slid home on a failed parse, and released at 1000 ms (`HOLD_SAFETY_MS`) if no signal arrives. The revision is read before `onPoiDrop` and re-checked after subscribing.
- Pane: a stable `onPoiDrop` wrapper over a latest-handler ref (false only for a false `onPoiMove` result), and one parse-signal publication per debounced parse from an effect on a per-parse counter. `FileEditorView.onPoiMove` now goes through `planPoiMove`, applies via `applyDeckplanEdit` and returns a boolean.
- `EditorGestureProbe.tsx`, the `probe` option field and the `editorProbe` URL flag are gone; `poiColour` is exported.

## TDD record

- **Task 1 (tracer) RED `c32c5a2`:** layer test file, pane wrapper cases and a render-null layer stub plus the `onPoiDrop` / `parseSignal` option fields; 23 failed. Classifier: `RED_EVIDENCE_OK` (`target_test_failed`) for `a release over a room cell calls onPoiDrop exactly once with the integer cell and unlocks` (expected one call, got 0). semanticAssessment: the target executed, was not skipped, and failed on the planned assertion because the stub renders nothing. **GREEN `898e01c`.** Tracer gate (auto mode): re-ran the task verify (typecheck plus `ship3d` and `deckplan` suites, 114 files, 1838 tests), passed, then expanded. A mutation check (root passed as null) made the 90 and 270 degree cases fail, so the root is load-bearing.
- **Task 2 RED `cc0749b`:** ghost lifecycle layer cases and pane parse-signal cases; 13 failed. Classifier: `RED_EVIDENCE_OK` for `a new press while a ghost is held removes it at once` (the hold precondition `expected false to be true`, because the Task 1 layer removed the ghost at pointer-up). semanticAssessment: executed, failed on the planned assertion for the intended reason. A first attempt at a target name containing parentheses was `INVALID_RED` (`nonzero_exit_without_test_failure`): vitest `-t` treats the name as a regex, matched zero tests and exited 0; the target was re-chosen without regex characters. **GREEN `f67618a`.**
- **Task 3 RED `f6e417d`:** pane assertions changed to expect no `probe` field and an inert `editorProbe` flag; 2 failed. Classifier: `RED_EVIDENCE_OK` for `passes one stable editor option with no probe field across a re-parse (T-42-02, plan 08)`. semanticAssessment: executed, failed on the planned key assertion. **GREEN `b9562e2`.**
- **REFACTOR:** none needed.

## Task Commits

1. Task 1 RED `c32c5a2`, GREEN `898e01c` (press and drag a POI into Monaco, mounted in place of the probe)
2. Task 2 RED `cc0749b`, GREEN `f67618a` (slide-home, hold until re-parse, parse signal publishing)
3. Task 3 RED `f6e417d`, GREEN `b9562e2` (`planPoiMove` boolean handler, probe deleted)

## Decisions Made

See `key-decisions` above. Each is a refinement inside the plan's behaviour list, none changes a public contract.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Two surface tests used `{ probe: true }` as a stand-in editor option**
- **Found during:** Task 3 GREEN (`pnpm run typecheck` after removing the `probe` field)
- **Issue:** `Ship3DView.test.tsx` and `ShipMapSurface.test.tsx` built their fixture editor option from `probe`, so removing the field broke typecheck; neither file is in the plan's `files_modified`.
- **Fix:** replaced `{ probe: true }` with `{ caption: 'test' }` (the tests only need a non-empty option object).
- **Files modified:** `src/components/domain/ship3d/__tests__/Ship3DView.test.tsx`, `src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx`
- **Commit:** `b9562e2`

**2. [Rule 2 - Missing critical] Same-cell drop and a throwing or absent handler are refusals**
- **Found during:** Task 1 and Task 2 GREEN
- **Issue:** a drop on the POI's own cell would send an identical-text edit to Monaco (a spurious undo entry and dirty flag), and a throwing `onPoiDrop` would leave the ghost hanging.
- **Fix:** a drop on the POI's own cell calls nothing and slides home; a handler that throws or is absent is treated as `false`. Both have tests.
- **Files modified:** `src/components/domain/ship3d/editor/EditorInteractionLayer.tsx`
- **Commit:** `898e01c`, `f67618a`

**3. [Rule 2 - Missing critical] Editor-not-ready guard also checks the Monaco instance**
- **Found during:** Task 3
- **Issue:** `applyDeckplanEdit` silently returns when the Monaco namespace is not set, so a bare `editorRef` guard could return true with nothing applied.
- **Fix:** the `onPoiMove` guard returns false when `monacoRef.current` is null too.
- **Files modified:** `src/components/gm/views/FileEditorView.tsx`
- **Commit:** `b9562e2`

**Total deviations:** 3 auto-fixed (1 blocking, 2 missing critical). **Impact:** none on scope or contracts.

Notes on interpretation (not deviations):
- The plan puts the two pane wrapper cases in Task 3's RED step, but the wrapper itself is Task 1's deliverable, so they cannot be RED in Task 3. They were written in Task 1's RED commit; Task 3's RED step is the no-probe assertion.
- `workflow.tdd_mode` requires a RED commit first, so each task is a `test` commit then a `feat` commit with a signature-only stub (Task 1) or an export (`poiColour`, Task 2).
- The layer does not take room labels as props (plan 09 adds label picking); a label press is a bare-floor press here, which takes no lock either way.

## Issues Encountered

- A TDD target name with parentheses matched zero tests under `vitest -t` (regex), which the evidence classifier correctly rejected as `INVALID_RED`; fixed by choosing a target name without regex characters.
- The browser check in the plan's `<verification>` (build, hard refresh, drag a POI, Ctrl+Z, drag outside a room) was not run: WebGL, Monaco and a real pointer are not available to the executor. It is covered for the whole phase by plan 11's end-of-phase device check; coverage item D6 is marked `human_judgment: true` for that reason.

## Authentication Gates

None.

## Known Stubs

None. The signature-only layer stub of Task 1's RED commit is replaced in its GREEN commit.

## Threat Flags

None. No new endpoint, auth path, file access or schema change. The three register entries are mitigated and tested: T-42-13 (a test changes each of mode, yaw, deck and centre mid-drag), T-42-14 (the layer mounts only when the GM-only `editor` option exists), T-42-15 (`onPoiMove` recomputes `planPoiMove` from the live Monaco text at drop time; a null plan is a refusal).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 09 (pick, highlight, click-to-jump, floor-tap add) and plan 10 (door drag) can extend `EditorInteractionLayer`: the door press branch is already recognised and takes no lock, and `editorSignals.ts` is ready for the highlight store.
- A cross-room POI drop re-emits the POI through the existing builder (display text under `label`, trailing comment dropped), as plan 05 noted; a POI with no `position` key is refused and its ghost slides home.

## Self-Check: PASSED

- Files: `EditorInteractionLayer.tsx` and `EditorInteractionLayer.test.tsx` exist; `EditorGestureProbe.tsx` is deleted.
- Commits `c32c5a2`, `898e01c`, `cc0749b`, `f67618a`, `f6e417d`, `b9562e2` are ancestors of HEAD; `git rev-list --count` from the recorded base gives 6.
- Verification: `pnpm run typecheck` passes; `pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan src/components/domain/encounter` passes (151 files, 2898 tests); the probe-absent, `planPoiMove`, `poiColour` and `createEditorParseSignal` acceptance greps hold.

---
*Phase: 42-editor-preview-on-3d*
*Completed: 2026-12-21*
