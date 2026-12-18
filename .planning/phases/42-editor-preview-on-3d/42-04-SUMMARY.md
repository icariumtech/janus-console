---
phase: 42-editor-preview-on-3d
plan: 04
subsystem: ui
tags: [deckplan-editor, ship3d, touch-picking, gesture-probe, r3f, vitest, tdd]

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 01 editor surface and pane; plan 03 panOnly behaviour flag and EditorSurfaceOptions"
  - phase: 39-3d-encounter-view
    provides: "gestures.ts tap and pick constants, labelOverlap placeLabels, ScenePicker projectToScreen"
  - phase: 40-3d-tokens
    provides: "tokenDrag state machine and DRAG_THRESHOLD_PX, dragLock, tokenDrop cellFromGround"
provides:
  - "editorPick.ts: pickEditorTarget, labelProxyTargets, editorGesture and the proxy and tap constants (production, kept)"
  - "labelBoxFor exported from RoomLabelLayer, the one label box estimate shared by the drawn labels and the editor proxies"
  - "the editor pane runs the pan-only top-down camera and passes one stable GM-only editor option"
  - "EditorGestureProbe, a throwaway touch-picking probe behind ?editorProbe=1 for the plan 06 device gate (deleted by plan 08)"
affects: [42-06, 42-08, 42-09]

actuals:
  tokens: 6355
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Box (44 px square) proxy test with kind priority door, POI, room instead of the circular pickNearest"
    - "Label proxies derived from placeLabels output, so a label the greedy overlap rule culls has no proxy"
    - "Throwaway probe is an R3F null-render child that talks to the DOM only (capture-phase press, textContent readout)"

key-files:
  created:
    - src/components/domain/ship3d/ui/editorPick.ts
    - src/components/domain/ship3d/ui/__tests__/editorPick.test.ts
    - src/components/domain/ship3d/editor/EditorGestureProbe.tsx
  modified:
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/ui/RoomLabelLayer.tsx
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx

key-decisions:
  - "A15: label proxies come from the labels that are drawn (greedy overlap rule); a culled label is not pickable and a pointer on it resolves to the label that culled it"
  - "UI-9: door or POI under 5 px is a pick with no time limit, from 5 px a drag; room label within 10 px is a pick; bare floor within 10 px and under 300 ms is floor-add inside a room and clear outside every room; a held floor press is dead"
  - "Proxy half extent is EDITOR_PROXY_HALF_PX, the same number as PICK_RADIUS_PX, so plan 06 can change the proxy size in one place"
  - "The pane builds the editor option with useMemo over nothing and reads editorProbe=1 once, so the object is stable for the hologram memo (T-42-02)"

requirements-completed: [EDIT-07, EDIT-08]

coverage:
  - id: D1
    description: "The editor pane turns the pan-only camera on (panOnly true, no localMode key) and passes one stable GM-only editor option whose probe flag follows ?editorProbe=1"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#the behaviour turns the pan-only camera on (D-09)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#passes one stable editor option, probe off, across a re-parse (T-42-02)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#editorProbe=1 in the URL turns the probe on"
        status: pass
    human_judgment: false
  - id: D2
    description: "The pure pick rule resolves door over POI over room label with 44 px square proxies, and room-label proxies exist only for labels the overlap rule keeps"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/editorPick.test.ts#pickEditorTarget priority (D-04, D-11)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/editorPick.test.ts#labelProxyTargets (A15: a culled label is not pickable)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The gesture rule maps a finished press to pick, drag, floor-add, clear or dead at the 5 px, 10 px and 300 ms boundaries"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/editorPick.test.ts#editorGesture (UI-9)"
        status: pass
    human_judgment: false
  - id: D4
    description: "On the GM touch screen and with the laptop pointer the probe resolves presses as expected, a door or POI press never pans the camera and a pan never picks, and the 44 px proxy and 5 and 10 px thresholds feel right under a finger"
    requirement: EDIT-08
    verification: []
    human_judgment: true
    rationale: "The probe is device-checked by design (plan 06 gate); no unit test can assert how a touch feels or that camera-controls yields to the capture-phase lock on iOS"

duration: 6min
completed: 2026-12-18
status: complete
plan_head_before: 7283a6e7023506786ddad51c1b3f9c2030fb8a83
plan_head_after: fc0418cba5e1385c9205d2f18b3c7f04ff507584
commits: 4
---

# Phase 42 Plan 04: Pick rules, pan-only pane and the gesture probe Summary

**The deckplan editor pane now runs the pan-only top-down camera with a stable GM-only option, a tested pure module decides what a press means (door over POI over placed room label, 44 px proxies, 5 px drag, 10 px and 300 ms taps), and a throwaway `?editorProbe=1` probe prints every resolved press for the plan 06 device gate.**

## Performance

- **Duration:** about 6 min (start 2026-12-18T18:10Z)
- **Tasks:** 2 (1 tracer, 1 auto), 4 commits (a RED and a GREEN each)
- **Files:** 3 created, 4 modified

## Accomplishments

- `editorPick.ts` (pure, no React or three): `pickEditorTarget` box-tests the 44 px square proxies and chooses by kind priority then nearest anchor (earlier entry on a tie); `labelProxyTargets` drops off-canvas labels, runs `placeLabels` and returns one `room` target per drawn label, at least 44 px tall; `editorGesture` returns `pick | drag | floor-add | clear | dead` per assumption UI-9. `EDITOR_PROXY_HALF_PX` is the imported `PICK_RADIUS_PX`, the drag start is the imported Phase 40 `DRAG_THRESHOLD_PX`, and the tap limits are re-exports of the camera tap constants, so each number lives in one place.
- `RoomLabelLayer` exports `labelBoxFor` (the former private `boxFor`, no logic change); its test stays green.
- `DeckplanPreviewPane` sets `panOnly: true` (still no `localMode`) and passes `scene3d.editor` from a `useMemo` with no dependencies, so the identity is stable across re-parses; `probe` is true only with `?editorProbe=1`.
- `SceneLayers` destructures `editor` (left undestructured by plan 03) and mounts `EditorGestureProbe` only when `editor.probe === true`.
- `EditorGestureProbe`: capture-phase press on the canvas parent, projects doors, POIs and placed labels, prints `PRESS ...`, takes the drag lock synchronously on a door or POI press, drives the Phase 40 `tokenDrag` machine for element presses (`DRAG-START`, `TAP`, `DRAG-END ... moved Npx`, 24 px ring) and `editorGesture` plus `cellFromGround` and `roomAtGrid` for label and floor presses (`PICK room`, `ADD floor (room X)`, `CLEAR (outside rooms)`, `DEAD`). Every gesture line ends with `CAMERA MOVED yes|no`. Escape, pointer cancel and a second pointer cancel and unlock. Readout is one `pre` written through `textContent` only.

## TDD record

- **Task 1 (tracer) RED `e70ce6c`:** 9 `editorPick` cases and 3 pane cases; the `editorPick.ts` stub (real constants, `pickEditorTarget` returning null, `labelProxyTargets` returning an empty list) was committed with the tests so the cases fail on assertions, not on a missing import. Result: 12 failed, 5 passed (the five pre-existing pane tests). **GREEN `aa52b7e`.** Tracer gate (auto mode): re-ran the task verify (typecheck, the three vitest files, the `labelBoxFor` grep) and also `src/components/domain/ship3d` plus `src/components/gm` (118 files, 1839 tests), all passed; logged "Tracer verified end-to-end - expanding".
- **Task 2 RED `2fe1cf9`:** 9 `editorGesture` cases with the function stubbed to always return `dead`; 5 failed on assertions (pick, drag, floor-add, clear, boundaries), the dead-expecting cases passed by construction. **GREEN `fc0418c`.** Verify: typecheck, `src/components/domain/ship3d` and `src/components/gm/views/deckplan` (109 files, 1719 tests).
- RED evidence is the vitest failure output named above; the `gsd_run check tdd-red-evidence` classifier was not run for this plan.
- **REFACTOR:** none needed.

## Task Commits

1. Task 1 RED `e70ce6c`, GREEN `aa52b7e` (pan-only pane, pick rules, probe press)
2. Task 2 RED `2fe1cf9`, GREEN `fc0418c` (gesture rules, full probe readout)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Narrowing type for the probe's element check**
- **Found during:** Task 2 GREEN (`pnpm run typecheck`)
- **Issue:** the first `isElement` type predicate narrowed a room hit to `never` in the else branch (TS2339).
- **Fix:** the predicate narrows to `EditorPickTarget & { kind: 'door' | 'poi' }`.
- **Files modified:** `src/components/domain/ship3d/editor/EditorGestureProbe.tsx`
- **Commit:** `fc0418c`

**Total deviations:** 1 auto-fixed (blocking). **Impact:** none on scope.

## Authentication Gates

None.

## Known Stubs

None. `EditorGestureProbe` is intentionally throwaway; plan 08 deletes it and replaces it with the real interaction layer, which imports the kept `editorPick.ts`.

## Threat Flags

None. T-42-01: the probe readout is set through `textContent` only and no `innerHTML` exists in the new code (`grep` clean). T-42-02: the pane is the only producer of the editor option and `ShipMapSurface` forwards it only for a GM surface (plan 03). T-42-04 accepted: the probe shows only ids the GM authored.

## Issues Encountered

None. `jq` and ruff are not installed here; no Python and no `docs/schemas/*` file changed.

## Next Phase Readiness

Plan 06 can open the editor with `?editorProbe=1` on the GM touch screen and with the laptop pointer and read the `PRESS`, `TAP`, `DRAG-*`, `PICK`, `ADD`, `CLEAR`, `DEAD` and `CAMERA MOVED` lines to decide the 44 px proxy and the 5 px and 10 px thresholds (change points: `EDITOR_PROXY_HALF_PX`, `EDITOR_TAP_MAX_MOVE_PX`, `EDITOR_FLOOR_TAP_MAX_MS`). Plan 08 deletes the probe and builds the real layer on `editorPick.ts`.

## Self-Check: PASSED

`editorPick.ts`, `editorPick.test.ts`, `EditorGestureProbe.tsx` present; commits `e70ce6c`, `aa52b7e`, `2fe1cf9`, `fc0418c` are ancestors of HEAD; `pnpm run typecheck` clean; `pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan` passes (109 files, 1719 tests); `grep -c "export function labelBoxFor"` is 1, `grep -c "export function pickEditorTarget"` is 1, `grep -c "export function editorGesture"` is 1; `editorPick.ts` imports neither `three` nor `react`; `docs/schemas` unchanged.
