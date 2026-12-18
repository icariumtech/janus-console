---
phase: "42"
slug: editor-preview-on-3d
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-17"
---

# Phase 42 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 42-RESEARCH.md `## Validation Architecture`.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest ^2.1.9 + jsdom (frontend); Django test runner (grid-centre golden vectors) |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d` |
| **Full suite command** | `pnpm test && pnpm run typecheck` |
| **Python (if vectors change)** | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene core.tests.test_deckplan_passthrough` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** quick run command
- **After every plan wave:** full suite command (plus Python golden test if vectors changed)
- **Before `/gsd-verify-work`:** full suite green, browser checks done (`pnpm run build`, hard refresh)
- **Max feedback latency:** 90 seconds

---

## Per-Task Verification Map

Filled by the planner from each task's `<automated>` command. Every test file is created RED-first inside the task that owns it (`tdd="true"`), so no task has a missing automated verify and no separate Wave 0 plan is needed. "File Exists" is therefore false until the task's RED step runs.

| Task ID | Plan | Wave | Requirement | Threat Ref | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------|-------------------|-------------|--------|
| 42-01-01 | 01 | 1 | EDIT-07 | T-42-03 | unit + integration (mocked MapPreview and Ship3DView) | `pnpm run typecheck && pnpm vitest run src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx` | no (W0 in task) | pending |
| 42-01-02 | 01 | 1 | EDIT-07 | none | unit (pure) | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/editorPick.test.ts` | no (W0 in task) | pending |
| 42-01-03 | 01 | 1 | EDIT-07 | T-42-01, T-42-02 | typecheck + existing hologram and pane suites + comparator grep | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan && test "$(grep -c "prev.editor === next.editor" src/components/domain/ship3d/EncounterHologram.tsx)" -ge 2` | yes | pending |
| 42-01-04 | 01 | 1 | EDIT-07, EDIT-08 | none | manual device gate (`blocking-human`) | none: iPad and desktop check, outcome recorded in `42-01-SUMMARY.md` | n/a | pending |
| 42-02-01 | 02 | 1 | EDIT-07 | T-42-05, T-42-08 | unit (goldens) | `pnpm vitest run src/components/domain/encounter/geometry/__tests__/roomMembership.test.ts src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts src/components/domain/ship3d/ui/__tests__/roomPick.test.ts && test "$(grep -c "from 'three'" src/components/domain/encounter/geometry/roomMembership.ts)" = 0` | no (W0 in task) | pending |
| 42-02-02 | 02 | 1 | EDIT-08 | T-42-05, T-42-06, T-42-07 | unit (goldens) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` | no (W0 in task) | pending |
| 42-02-03 | 02 | 1 | EDIT-08 | T-42-16 | unit (pure) | `pnpm vitest run src/components/domain/encounter/doors && pnpm run typecheck` | no (W0 in task) | pending |
| 42-03-01 | 03 | 2 | EDIT-07 | T-42-09, T-42-11 | integration (mocked R3F) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx src/components/domain/ship3d/__tests__/Ship3DView.test.tsx src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts && pnpm run typecheck` | partial | pending |
| 42-03-02 | 03 | 2 | EDIT-07 | T-42-10 | unit + Python golden | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene && pnpm vitest run src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts` | no (W0 in task) | pending |
| 42-03-03 | 03 | 2 | EDIT-07 | T-42-01 | unit | `pnpm vitest run src/components/domain/ship3d/editor src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx && pnpm run typecheck` | partial | pending |
| 42-04-01 | 04 | 3 | EDIT-07 | T-42-12, T-42-14, T-42-15 | unit + layer (mocked useThree) | `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts` | no (W0 in task) | pending |
| 42-04-02 | 04 | 3 | EDIT-07 | T-42-13 | unit + layer (fake clock) | `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts` | partial | pending |
| 42-04-03 | 04 | 3 | EDIT-07 | T-42-14 | layer + pane + suite | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan && test ! -e src/components/domain/ship3d/editor/EditorGestureProbe.tsx` | partial | pending |
| 42-05-01 | 05 | 4 | EDIT-08 | T-42-16, T-42-17 | unit + layer | `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts src/components/domain/encounter/doors` | partial | pending |
| 42-05-02 | 05 | 4 | EDIT-08 | T-42-16 | layer + pane | `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts src/components/domain/encounter/doors` | partial | pending |
| 42-05-03 | 05 | 4 | EDIT-07, EDIT-08 | T-42-18 | full gate + end-of-phase human check | `pnpm run typecheck && pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d src/components/domain/encounter/doors && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene core.tests.test_payload_builder core.tests.test_model_settings && pnpm run build` | yes | pending |

Requirement coverage targets (from research), each mapped above:

| Requirement | Behavior | Test Type | Task |
|-------------|----------|-----------|------|
| EDIT-07 | POI drop / add writes only that POI's text; rect, circle, hole room membership; verdict and builder agree on edge cells | unit | 42-02-01, 42-04-01 |
| EDIT-07 | Editor takes one lease, 2D fallback keeps callbacks, no Canvas remount on keystroke, fault gate | integration (mocked R3F) | 42-03-01 |
| EDIT-07 | Client gridCentre equals `compute_grid_center` on shared vectors | unit + Python | 42-03-02 |
| EDIT-07 | Pan-only top-down camera, pick priority, tap and drag thresholds | unit (pure) | 42-01-01, 42-01-02 |
| EDIT-08 | `buildDoorPositionEdit` writes only x and y, keeps angle, comments, key order; refuses `along` | unit | 42-02-02 |
| EDIT-08 | Door clamp stays on its wall run, step, diagonal axis | unit (pure) | 42-02-03, 42-05-01 |

---

## Wave 0 Requirements

Each file is created RED-first inside the named task; there is no standalone Wave 0 plan.

- [ ] `deckplanDoorEdit.test.ts` — `buildDoorPositionEdit` goldens (42-02-02)
- [ ] `deckplanYamlEdits.test.ts` extensions — `buildPoiRoomMoveEdit`, rect/circle/hole membership (42-02-01)
- [ ] `roomMembership.test.ts` — footprint membership (42-02-01)
- [ ] `core/tests/fixtures/grid_center_vectors.json` + Python and TS tests (42-03-02)
- [ ] `doors/__tests__/doorWall.test.ts` — wall-run clamp (42-02-03)
- [ ] `ship3d/ui/__tests__/editorPick.test.ts` — pick priority and tap rules (42-01-02)
- [ ] `ship3d/editor/__tests__/editorDrag.test.ts`, `EditorInteractionLayer.test.tsx`, `editorSignals.test.ts` (42-04-01, 42-03-03)
- [ ] `deckplanEditorActions.test.ts` — pure edit plans (42-04-01, 42-05-01)
- [ ] `editorSceneInput.test.ts`, `DeckplanPreviewPane.3d.test.tsx` — scene3d, lease refusal, no remount, fault gate (42-01-01, 42-03-01)
- [ ] `ship3d/camera/__tests__/cameraControls.actions.test.ts` extension — pan-only action map (42-01-01)
- [ ] `.planning/PARITY.md` rows 48-53 and glb lines (42-05-03)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Touch picking and drag at 44 px proxies on a tablet | EDIT-07, EDIT-08 | Real touch hardware needed; gated prototype | Task 42-01-04 (`blocking-human`): run with `?editorProbe=1`, record outcome in `42-01-SUMMARY.md` |
| Door stays on wall visually; POI drag feel; ghost hold; deck tab switch; Ctrl+Z | EDIT-07, EDIT-08 | Visual WebGL | Task 42-05-03 `<human-check>`: `pnpm run build`, hard refresh, drive editor on desktop and iPad |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (task 42-01-04 is a human gate by design)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (each created RED-first in its task)
- [x] No watch-mode flags
- [ ] Feedback latency < 90s (confirm on first execution)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
