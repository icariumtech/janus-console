---
phase: "42"
slug: editor-preview-on-3d
status: draft
nyquist_compliant: false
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

Filled by the planner from each task's `<automated>` command. Requirement coverage targets (from research):

| Requirement | Behavior | Test Type | Command |
|-------------|----------|-----------|---------|
| EDIT-07 | POI drop / add writes only that POI's text; rect, circle, hole room membership; verdict and builder agree on edge cells | unit | `pnpm vitest run src/components/gm/views/deckplan` |
| EDIT-07 | Editor takes one lease, 2D fallback keeps callbacks, no Canvas remount on keystroke, fault gate | integration (mocked R3F) | `pnpm vitest run src/components/gm/views/deckplan` |
| EDIT-07 | Client gridCentre equals `compute_grid_center` on shared vectors | unit + Python | vitest + `manage.py test core.tests.test_ship_scene` |
| EDIT-07 | Pan-only top-down camera, pick priority, tap and drag thresholds | unit (pure) | `pnpm vitest run src/components/domain/ship3d` |
| EDIT-08 | `buildDoorPositionEdit` writes only x and y, keeps angle, comments, key order; refuses `along` | unit | `pnpm vitest run src/components/gm/views/deckplan` |
| EDIT-08 | Door clamp stays on its wall run, step, diagonal axis | unit (pure) | `pnpm vitest run src/components/domain/encounter/doors` |

---

## Wave 0 Requirements

- [ ] `deckplanDoorEdit.test.ts` — `buildDoorPositionEdit` goldens
- [ ] `deckplanYamlEdits.test.ts` extensions — `buildPoiRoomMoveEdit`, rect/circle/hole membership
- [ ] `core/tests/fixtures/grid_center_vectors.json` + Python and TS tests
- [ ] `doors/__tests__/doorWall.test.ts` — wall-run clamp
- [ ] `ship3d/ui/__tests__/editorPick.test.ts` — pick priority and tap rules
- [ ] `ship3d/editor/__tests__/editorDrag.test.ts`, `EditorDragLayer.test.tsx`
- [ ] `DeckplanPreviewPane.3d.test.tsx` — scene3d, lease refusal, no remount, fault gate
- [ ] `ship3d/camera/__tests__/` — pan-only action map
- [ ] `.planning/PARITY.md` rows 48-53 and glb lines

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Touch picking and drag at 44 px proxies on a tablet | EDIT-07, EDIT-08 | Real touch hardware needed; gated prototype | Run the prototype task, record outcome in its SUMMARY |
| Door stays on wall visually; POI drag feel; deck tab switch | EDIT-07, EDIT-08 | Visual WebGL | `pnpm run build`, hard refresh, drive editor on desktop |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
