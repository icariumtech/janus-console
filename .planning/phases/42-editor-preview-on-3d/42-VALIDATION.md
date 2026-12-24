---
phase: "42"
slug: editor-preview-on-3d
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-17"
---

# Phase 42 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 42-RESEARCH.md `## Validation Architecture`. Revised after plan-check iteration 1: the five plans were split into eleven plans in eight waves, so the task IDs below follow the new numbering. Revised after plan-check iteration 2: plan 08 now has three tasks (08-03 is new), plan 11 has a third task (11-03, the blocking end-of-phase device check), and the plan 06 outcome is a `gate:` line that plans 07 and 08 grep for.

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

Filled by the planner from each task's `<automated>` command. Every test file is created RED-first inside the task that owns it (`tdd="true"`), so no task has a missing automated verify and no separate Wave 0 plan is needed. "File Exists" is therefore false until the task's RED step runs. Plan 42-06 is a checkpoint-only gate plan with no automated command by design, and task 42-11-03 is a second `blocking-human` checkpoint (the end-of-phase device check) with no automated command by design.

| Task ID | Plan | Wave | Requirement | Threat Ref | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------|-------------------|-------------|--------|
| 42-01-01 | 01 | 1 | EDIT-07 | T-42-03 | unit + integration (mocked MapPreview and Ship3DView) | `pnpm run typecheck && pnpm vitest run src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts` | yes | green |
| 42-01-02 | 01 | 1 | EDIT-07 | T-42-10 | unit + Python golden | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene && pnpm vitest run src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts` | yes | green |
| 42-02-01 | 02 | 1 | EDIT-07 | T-42-05, T-42-08 | unit (goldens) | `pnpm vitest run src/components/domain/encounter/geometry/__tests__/roomMembership.test.ts src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts src/components/domain/ship3d/ui/__tests__/roomPick.test.ts && test "$(grep -c "from 'three'" src/components/domain/encounter/geometry/roomMembership.ts)" = 0` | yes | green |
| 42-02-02 | 02 | 1 | EDIT-08 | T-42-05, T-42-06, T-42-07 | unit (goldens) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` | yes | green |
| 42-02-03 | 02 | 1 | EDIT-08 | T-42-16 | unit (pure) | `pnpm vitest run src/components/domain/encounter/doors && pnpm run typecheck` | yes | green |
| 42-03-01 | 03 | 1 | EDIT-07 | T-42-02 | unit (pure camera action map) + surface test | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx` | yes | green |
| 42-03-02 | 03 | 1 | EDIT-07 | T-42-02, T-42-11 | typecheck + hologram and fault-screen suites + comparator grep | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d && test "$(grep -c "prev.editor === next.editor" src/components/domain/ship3d/EncounterHologram.tsx)" -ge 2` | yes | green |
| 42-04-01 | 04 | 2 | EDIT-07, EDIT-08 | T-42-01, T-42-04 | unit (pure pick rules incl. overlapping labels) + pane | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d/ui/__tests__/editorPick.test.ts src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx src/components/domain/ship3d/ui/__tests__/RoomLabelLayer.test.tsx && test "$(grep -c "export function labelBoxFor" src/components/domain/ship3d/ui/RoomLabelLayer.tsx)" = 1` | yes | green |
| 42-04-02 | 04 | 2 | EDIT-07, EDIT-08 | T-42-01 | unit (gesture boundaries 5 px, 10 px, 300 ms) | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan` | yes | green |
| 42-05-01 | 05 | 2 | EDIT-07 | T-42-12, T-42-19 | unit (verdict, edit plan, D-03 equality: same-room plan equals `[buildPositionEdit(...)]`, rotation goldens 0, 90, 270) | `pnpm vitest run src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts && test "$(grep -c "from 'three'" src/components/domain/ship3d/editor/editorDrag.ts)" = 0` | yes | green |
| 42-05-02 | 05 | 2 | EDIT-08 | T-42-24, T-42-19 | unit (door verdict, edit plan, rotation goldens 90, 270) | `pnpm vitest run src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts src/components/domain/encounter/doors` | yes | green |
| 42-05-03 | 05 | 2 | EDIT-07 | none | unit (ghost hold, slide-home, parse signal) | `pnpm vitest run src/components/domain/ship3d/editor` | yes | green |
| 42-06-01 | 06 | 4 | EDIT-07, EDIT-08 | T-42-21 | manual device gate (`blocking-human`) | none: GM touch screen and laptop pointer check with `?editorProbe=1`; outcome recorded in `42-06-SUMMARY.md` as one line `gate: approved`, `gate: adjusted` or `gate: failed`; plans 07 and 08 check it with `test "$(grep -Ecx 'gate: (approved\|adjusted\|failed)' <summary>)" = 1 && grep -Eqx 'gate: (approved\|adjusted)' <summary>` | n/a | manual-passed |
| 42-07-01 | 07 | 5 | EDIT-07 | T-42-09 | integration (mocked R3F: mount count, last good, lease refused) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts && pnpm run typecheck` | yes | green |
| 42-07-02 | 07 | 5 | EDIT-07 | T-42-01 | unit (overlay caption) + pane | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx && pnpm run typecheck` | yes | green |
| 42-08-01 | 08 | 6 | EDIT-07 | T-42-12, T-42-13, T-42-14 | layer (mocked useThree, rotated root 90 and 270; the drag reaches Monaco through today's `onPoiMove`) | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan` | yes | green |
| 42-08-02 | 08 | 6 | EDIT-07 | T-42-13 | layer (fake clock, controllable parse signal) + pane revision count | `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx && pnpm run typecheck` | yes | green |
| 42-08-03 | 08 | 6 | EDIT-07 | T-42-15 | pane wrapper boolean cases + `FileEditorView` through `planPoiMove` + probe removal | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan && test ! -e src/components/domain/ship3d/editor/EditorGestureProbe.tsx` | yes | green |
| 42-09-01 | 09 | 7 | EDIT-07 | T-42-14 | layer (pick, highlight, drawn-label proxies) + store unit | `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx && pnpm run typecheck` | yes | green |
| 42-09-02 | 09 | 7 | EDIT-07 | T-42-23, T-42-20 | layer (floor add, clear, Escape rules, rotated deck) + pane | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d src/components/gm/views/deckplan` | yes | green |
| 42-10-01 | 10 | 8 | EDIT-08 | T-42-25, T-42-17 | layer (door drag, rotated root 90 and 270, 2D exclusion) + pane | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan src/components/domain/encounter/doors` | yes | green |
| 42-10-02 | 10 | 8 | EDIT-08 | T-42-25 | layer (ghost bar and wall-run marker styles) | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d/editor` | yes | green |
| 42-11-01 | 11 | 9 | EDIT-07, EDIT-08 | T-42-18 | document grep (rows 48 to 53, glb lines, no schema change) | `for n in 48 49 50 51 52 53; do grep -q "^| $n |" .planning/PARITY.md || exit 1; done && test "$(grep -c "(Phase 42" .planning/PARITY.md)" -ge 3 && test -z "$(git diff --name-only -- docs/schemas)"` | yes | green |
| 42-11-02 | 11 | 9 | EDIT-07, EDIT-08 | T-42-18 | codemap note + full automated gate | `pnpm run typecheck && pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d src/components/domain/encounter/doors && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene core.tests.test_payload_builder core.tests.test_model_settings && pnpm run build` | yes | green |
| 42-11-03 | 11 | 9 | EDIT-07, EDIT-08 | T-42-22 | manual end-of-phase device check (`blocking-human`) | none: laptop pointer and GM touch screen drive the editor preview; outcome and devices recorded in `42-11-SUMMARY.md` | n/a | manual-passed |
| 42-12-01 | 12 | 3 | EDIT-07 | T-42-26 | unit (overlay input, pane passes it, last-good, memo, malformed POI) | `pnpm run typecheck && pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d/scene` | yes | green |
| 42-13-01 | 13 | 1 | EDIT-07, EDIT-08 | none | unit (same-room drag keeps the `z` key, end to end through `planPoiMove`) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts && pnpm run typecheck` | yes | green |
| 42-13-02 | 13 | 1 | EDIT-07, EDIT-08 | none | unit (door builder on the shared helper, refusal set) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanPositionEdit.test.ts src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts` | yes | green |
| 42-14-01 | 14 | 2 | EDIT-07 | none | unit (floor tap into an empty `poi:` key, through `planPoiAdd`) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanRoomPoiAdd.test.ts` | yes | green |
| 42-14-02 | 14 | 2 | EDIT-07 | none | unit (refusals, derived indent, non-finite add) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanRoomPoiAdd.test.ts` | yes | green |
| 42-15-01 | 15 | 3 | EDIT-07 | none | unit (cross-room move round-trip, quoted label, comma id) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanPoiMoveRoundTrip.test.ts` | yes | green |
| 42-15-02 | 15 | 3 | EDIT-07 | none | unit (block-list sources by every destination shape) | `pnpm vitest run src/components/gm/views/deckplan` | yes | green |
| 42-16-01 | 16 | 4 | EDIT-07 | none | unit (flow-room source delete keeps the room) | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanPoiMoveRoundTrip.test.ts` | yes | green |
| 42-16-02 | 16 | 4 | EDIT-07 | none | unit (flow lists, CRLF, source by destination matrix) | `pnpm vitest run src/components/gm/views/deckplan` | yes | green |
| 42-16-03 | 16 | 4 | EDIT-07 | none | doc grep + regression sweep | `pnpm vitest run src/components/gm src/components/domain/ship3d/editor src/components/domain/encounter/doors` | yes | green |

Requirement coverage targets (from research), each mapped above:

| Requirement | Behavior | Test Type | Task |
|-------------|----------|-----------|------|
| EDIT-07 | POI drop / add writes only that POI's text; a same-room drop is exactly `buildPositionEdit`'s edit and a cross-room drop is the move builder's pair (D-03); rect, circle, hole room membership; verdict and builder agree on edge cells | unit | 42-02-01, 42-05-01 |
| EDIT-07 | A drop and a floor tap on a deck rotated 90 or 270 degrees report the cell under the pointer in deck coordinates | unit + layer | 42-05-01, 42-08-01, 42-09-02 |
| EDIT-07 | Editor takes one lease, 2D fallback keeps callbacks, no Canvas remount on keystroke, fault gate | integration (mocked R3F) | 42-03-02, 42-07-01 |
| EDIT-07 | Client gridCentre equals `compute_grid_center` on shared vectors | unit + Python | 42-01-02 |
| EDIT-07 | Pan-only top-down camera, pick priority, drawn-label proxies, tap and drag thresholds | unit (pure) | 42-03-01, 42-04-01, 42-04-02 |
| EDIT-07 | Pick highlight lifetime (next pick, add, Escape, bare-space click, deck change, element gone) | layer | 42-09-01, 42-09-02 |
| EDIT-08 | `buildDoorPositionEdit` writes only x and y, keeps angle, comments, key order; refuses `along` | unit | 42-02-02 |
| EDIT-08 | Door clamp stays on its wall run, step, diagonal axis; door drag on rotated decks | unit (pure) + layer | 42-02-03, 42-05-02, 42-10-01 |

---

## Wave 0 Requirements

Each file is created RED-first inside the named task; there is no standalone Wave 0 plan.

- [x] `deckplanDoorEdit.test.ts` — `buildDoorPositionEdit` goldens (42-02-02)
- [x] `deckplanYamlEdits.test.ts` extensions — `buildPoiRoomMoveEdit`, rect/circle/hole membership (42-02-01)
- [x] `roomMembership.test.ts` — footprint membership (42-02-01)
- [x] `core/tests/fixtures/grid_center_vectors.json` + Python and TS tests (42-01-02)
- [x] `doors/__tests__/doorWall.test.ts` — wall-run clamp (42-02-03)
- [x] `ship3d/ui/__tests__/editorPick.test.ts` — pick priority, drawn-label proxies, gesture rules (42-04-01, 42-04-02)
- [x] `ship3d/editor/__tests__/editorDrag.test.ts` — verdicts, rotation goldens 90 and 270, ghost hold (42-05-01 to 42-05-03)
- [x] `ship3d/editor/__tests__/editorSignals.test.ts` — parse signal and highlight store (42-05-03, 42-09-01)
- [x] `ship3d/editor/__tests__/EditorInteractionLayer.test.tsx` — POI drag, pick, floor add, door drag layers (42-08-01 to 42-10-02)
- [x] `deckplanEditorActions.test.ts` — pure edit plans (42-05-01, 42-05-02)
- [x] `editorSceneInput.test.ts`, `DeckplanPreviewPane.3d.test.tsx` — scene3d, lease refusal, no remount, last good (42-01-01, 42-07-01)
- [x] `ship3d/camera/__tests__/cameraControls.actions.test.ts` extension — pan-only action map (42-03-01)
- [x] `.planning/PARITY.md` rows 48-53 and glb lines (42-11-01)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Touch picking and drag at 44 px proxies on the GM touch screen | EDIT-07, EDIT-08 | Real touch hardware needed; gated prototype | Task 42-06-01 (`blocking-human`): run with `?editorProbe=1`, record outcome in `42-06-SUMMARY.md` as the single line `gate: approved`, `gate: adjusted` or `gate: failed` |
| Door stays on wall visually; POI drag feel; ghost hold; Escape and bare-space clear; rotated deck drags; deck tab crossfade keeps pose; Ctrl+Z | EDIT-07, EDIT-08 | Visual WebGL | Task 42-11-03 (`blocking-human`): `pnpm run build`, hard refresh, drive editor with laptop pointer and GM touch screen; no workflow mode can approve or defer it |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (tasks 42-06-01 and 42-11-03 are human gates by design)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (each created RED-first in its task)
- [x] No watch-mode flags
- [x] Feedback latency < 90s (deckplan, ship3d and encounter suites: 154 files, 3126 tests in 25 s)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** validated 2026-12-24

---

## Manual Outcomes

Tests 1 to 4 of `42-UAT.md` passed. Two decisions were recorded there: a flow-style target room keeps the position-only fallback, and a flow-style room left as `poi: []` keeps the silent refusal.

## Validation Audit 2026-12-24

| Metric | Count |
|---|---|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
