---
phase: 42-editor-preview-on-3d
plan: 01
subsystem: ui
tags: [react, react-three-fiber, deckplan-editor, ship3d, vitest, django-tests]

requires:
  - phase: 41-3d-gm-surfaces
    provides: ShipMapSurface, MapPreview scene3d prop, gmSceneInput
  - phase: 38-ship-scene-contract
    provides: compute_grid_center server formula and the shared-vector test pattern
provides:
  - computeGridCentre, the client mirror of compute_grid_center
  - editorSceneInput(doc) and EDITOR_SCENE_DEV3D
  - DeckplanPreviewPane passing scene3d to MapPreview (3D top-down preview, 2D fallback kept)
  - grid_center_vectors.json read by a Django test and a Vitest test
affects: [42-02, 42-03, 42-04, 42-07, 42-08]

actuals:
  tokens: 7650
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "One golden JSON vector file read by both the Python and TypeScript suites (UI-2 client mirror)"
    - "Module-level frozen surface behaviour object (EDITOR_SURFACE_BEHAVIOUR) so scene3d memoises on input and deck only"

key-files:
  created:
    - src/components/domain/ship3d/scene/gridCentre.ts
    - src/components/gm/views/deckplan/editorSceneInput.ts
    - src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx
    - src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts
    - core/tests/fixtures/grid_center_vectors.json
  modified:
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - core/tests/test_ship_scene.py

key-decisions:
  - "A5: the editor passes the literal dev3d true from EDITOR_SCENE_DEV3D (3D always, 2D only as fallback)"
  - "UI-2: the editor computes its ship centre client-side; pinned to the server formula by shared vectors (T-42-10)"
  - "A14/D-09 seam: EDITOR_SURFACE_BEHAVIOUR is passive, roomLabels true, twist false, and has no localMode key (no ORBIT VIEW button)"
  - "mapId is the constant 'deckplan-editor' until plan 07 supplies the file identity"

requirements-completed: [EDIT-07]

coverage:
  - id: D1
    description: "The editor bottom pane draws the active deck as a 3D top-down preview through ShipMapSurface (via MapPreview scene3d), updating on re-parse, with a last-good scene on parse failure"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts"
        status: pass
    human_judgment: true
    rationale: "Tests stub MapPreview, so no WebGL canvas is exercised; the visible 3D render in the real editor is judged by a human at phase verification"
  - id: D2
    description: "Client computeGridCentre equals the server compute_grid_center on 15 shared golden vectors"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts"
        status: pass
      - kind: unit
        ref: "SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-18
status: complete
plan_head_before: bd612029028e24b88b6bd73384b926442e50da9c
plan_head_after: 307445a3d325cf3c69a69709f17c046a2c2046c1
commits: 3
---

# Phase 42 Plan 01: Editor 3D preview tracer Summary

**The deckplan editor's bottom pane now passes a parsed-buffer scene input (with a client-computed ship centre) to MapPreview's `scene3d`, so ShipMapSurface draws the active deck 3D top-down, and the client centre is pinned to the server formula by 15 shared golden vectors.**

## Performance

- **Duration:** about 15 min
- **Completed:** 2026-12-18
- **Tasks:** 2 (1 tracer, 1 auto)
- **Files:** 6 created, 2 modified

## Accomplishments

- `computeGridCentre` mirrors `core/ship_scene.py compute_grid_center` point for point and never throws.
- `editorSceneInput(doc)` wraps `gmSceneInput` with the parsed decks, hull and client centre; both fault flags false so the scene's own fault gate checks the decks.
- `DeckplanPreviewPane` keeps a `sceneInput` state set only on a successful parse (last-good rule), builds `scene3d` with `useMemo` over input and selected deck, and passes it to the existing `MapPreview`. The 2D fallback callbacks are untouched.
- `grid_center_vectors.json` (15 cases, including null cases) is read by `GridCenterVectorTests` (Django) and the `gridCentre` Vitest.

## TDD record

- **RED (`e3acaa8`):** three test files plus signature-only stubs of `gridCentre.ts` and `editorSceneInput.ts` (so targets fail on assertions, not on import). 17 of 22 tests failed on assertions (for example `expected null to deeply equal [9, 6]`, `expected false to be true` for `EDITOR_SCENE_DEV3D`, absent `scene3d` on the stubbed MapPreview props). The 5 that passed already held by construction (null-on-garbage cases and the unchanged 2D callbacks).
  - Classifier: `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`) for target `editorSceneInput > EDITOR_SCENE_DEV3D is the boolean true (3D always, A5)` using `--reporter=tap-flat`, one test, scalar expected/actual. The gridCentre target first produced `INVALID_RED / invalid_record` because vitest's TAP output for a multi-line array diff is rejected by the TAP adapter ("Non-TAP data in report"); that was a reporter limitation, not a test fault, so the scalar-valued target was used for the machine verdict.
  - semanticAssessment: the target executed, was not skipped, and failed on the planned assertion for the intended reason (stub value `false` versus planned `true`). The other failing tests fail on their planned assertions too (stub returned null, empty input, no `scene3d`).
- **GREEN (`0740d2a`):** real `computeGridCentre`, `editorSceneInput` and pane wiring; the 22 tests and `pnpm run typecheck` pass. The wider `src/components/gm` and `src/components/domain/ship3d` suites also pass (116 files, 1768 tests).
- **REFACTOR:** none needed.
- **Task 2 (`307445a`)** is a `test(...)` commit only: both implementations already existed, so the vectors cannot be RED first; they were verified green on both runners with hand-computed expected values (not generated from either implementation).

Tracer gate (auto mode): re-ran the task verify (typecheck plus the three vitest files) after GREEN, passed, then expanded to task 2.

## Task Commits

1. Task 1 RED: `e3acaa8` test(42-01): add failing tests for the editor 3D preview tracer
2. Task 1 GREEN: `0740d2a` feat(42-01): editor preview draws the active deck as a 3D top-down scene
3. Task 2: `307445a` test(42-01): pin the client grid centre to the server formula with golden vectors

## Deviations from Plan

None - plan executed exactly as written. No mirror difference surfaced from the golden vectors, so `gridCentre.ts` needed no fix after task 2.

Notes on interpretation (not deviations): the plan said "committing the whole slice as one tracer" while `workflow.tdd_mode` requires a RED commit first, so task 1 is two commits (RED, GREEN). The RED commit includes two signature-only source stubs, replaced in GREEN.

## Authentication Gates

None.

## Known Stubs

None. (The RED-phase stubs were replaced in the GREEN commit.) `mapId: 'deckplan-editor'` is an intentional constant that plan 07 replaces with the file identity.

## Threat Flags

None. The only new surface is client-side parsing of the existing buffer into scene input, covered by T-42-03 (`computeGridCentre` never throws; ShipMapSurface falls back to 2D on an unbuildable deck) and T-42-10 (shared vectors).

## Issues Encountered

- `.venv/bin/ruff` is not present in this worktree, so Ruff was not run on the 13-line `core/tests/test_ship_scene.py` addition (the Django suite for that module passes: 14 tests OK).
- Interim state as planned: the camera is still the stock top-down map (left-drag yaws) until plans 03 and 04; ORBIT VIEW does not appear because `localMode` is not passed.
- Schema sync: no `docs/schemas/*` change (no YAML shape or loader change).

## Next Phase Readiness

Ready for plan 42-02 and the later plans that build on `EDITOR_SURFACE_BEHAVIOUR` (pan-only camera, plans 03 and 04) and `scene3d` (pick layer, plans 04 and 08).

## Self-Check: PASSED

Files verified present, commits `e3acaa8`, `0740d2a`, `307445a` verified ancestors of HEAD.
