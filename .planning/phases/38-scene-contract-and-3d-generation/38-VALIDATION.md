---
phase: "38"
slug: "scene-contract-and-3d-generation"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-03"
---

# Phase 38 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `38-RESEARCH.md` § Validation Architecture, plus CONTEXT D-09..D-14.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.1.9 (jsdom, `globals: false`) + Django `TestCase` |
| **Config file** | `vitest.config.ts` (include `src/**/__tests__/**/*.test.{ts,tsx}`) |
| **Quick run command** | `pnpm vitest run src/components/domain/ship3d` / `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_deck_rotation core.tests.test_model_settings core.tests.test_encounter_hologram` |
| **Full suite command** | `pnpm vitest run && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core && pnpm run typecheck && .venv/bin/ruff check <touched python files>` (ruff is not installed in `.venv`; see the phase gate table) |
| **Estimated runtime** | ~120 seconds (not measured) |

---

## Sampling Rate

- **After every task commit:** Run the quick command for the touched module
- **After every plan wave:** `pnpm vitest run src/components/domain/ship3d src/components/domain/hologram src/components/domain/encounter` + the Django hologram / deck-rotation / model-settings modules
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 120 seconds

---

## Per-Task Verification Map

Regenerated from the final plans' `<verify>` blocks (13 plans, 32 tasks). Task ids are `38-{plan}-{task}`. Test files for the scene contract live in `src/components/domain/ship3d/scene/__tests__/`; surface and fault-screen tests live beside the components they cover.

| Task ID | Plan | Wave | Requirement | Threat Ref | Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|----------|-----------|-------------------|-------------|--------|
| 38-01-01 | 01 | 1 | GEN-01, GEN-02 | T-38-01, T-38-03, T-38-04 | Tracer - base_alpha grid_center from the data directory to the payload and a committed fixture | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene` | W0 (created by this task) | pending |
| 38-01-02 | 01 | 1 | GEN-01, GEN-02 | T-38-01, T-38-03, T-38-04 | Dev switch on the server (JANUS_DEV_3D, exactly 'True') and the dev_3d payload field | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_hologram core.tests.test_payload_builder` | W0 (created by this task) | pending |
| 38-02-01 | 02 | 1 | GEN-02 | T-38-12, T-38-13, T-38-14 | Pure rotation rule, shared vectors and once-per-version logging | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_deck_rotation.RotationRuleTests core.tests.test_deck_rotation.RotationLogTests` | W0 (created by this task) | pending |
| 38-02-02 | 02 | 1 | GEN-02 | T-38-12, T-38-13, T-38-14 | Loader stamps rotation_structure_fault on every deck and the payload carries it | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_deck_rotation core.tests.test_door_contract core.tests.test_payload_builder` | W0 (created by this task) | pending |
| 38-02-03 | 02 | 1 | GEN-02 | T-38-12, T-38-13, T-38-14 | Schema doc states the rotation rule (and that 3D ignores default_view.rotation_offset until Phase 47) and a pin test guards it | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_deck_rotation core.tests.test_door_contract.SchemaDocDoorTests` | W0 (created by this task) | pending |
| 38-03-01 | 03 | 2 | GEN-01, GEN-02 | T-38-02, T-38-25 | Tracer - base_alpha from the committed payload fixture to a viewer-aware scene model | Vitest | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/tracer.test.ts` | W0 (created by this task) | pending |
| 38-03-02 | 03 | 2 | GEN-01, GEN-02 | T-38-02, T-38-25 | Room slab and outline geometry for rect rooms and the geometryKey property tests | Vitest | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-04-01 | 04 | 2 | GEN-02 | T-38-07, T-38-08, T-38-09, T-38-10, T-38-11 | Contained model.yaml reader and the per-viewer accents filter; absent model.yaml gives model_settings with grid_center and no deck_spacing | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings.ReadModelSettingsTests core.tests.test_model_settings.FilterAccentsTests` | W0 (created by this task) | pending |
| 38-04-02 | 04 | 2 | GEN-02 | T-38-07, T-38-08, T-38-09, T-38-10, T-38-11 | model_settings in the player payload, with the tracer fixture refreshed | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings core.tests.test_ship_scene core.tests.test_payload_builder` | W0 (created by this task) | pending |
| 38-04-03 | 04 | 2 | GEN-02 | T-38-07, T-38-08, T-38-09, T-38-10, T-38-11 | GM all-decks listing gains doors and model_settings; schema doc (JANUS_DEV_3D, glb maps included) and its pin | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings core.tests.test_deckplan_passthrough core.tests.test_door_contract` | W0 (created by this task) | pending |
| 38-05-01 | 05 | 2 | GEN-02 | T-38-15, T-38-16 | Pure TypeScript rotation check driven by the shared vectors, and the approved copy in the UI-SPEC | Vitest | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/deckRotation.test.ts` | W0 (created by this task) | pending |
| 38-05-02 | 05 | 2 | GEN-02 | T-38-15, T-38-16 | Shared fault-detail helper and the 2D live-map refusal for a mixed or invalid rotation | Vitest | `pnpm vitest run src/components/domain/encounter && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-06-01 | 06 | 3 | GEN-01 | T-38-26 | Shared dim rule (0.22 hidden, 0.3 other deck) and the hull cap style | Vitest | `pnpm vitest run src/components/domain/hologram && pnpm run typecheck` | existing | pending |
| 38-06-02 | 06 | 3 | GEN-01 | T-38-26 | Extract the shared HologramCanvas shell from ShipHologramView | Vitest | `pnpm run typecheck && pnpm vitest run src/components/domain/hologram` | existing | pending |
| 38-06-03 | 06 | 3 | GEN-01 | T-38-26 | First GeneratedShip and its mount on the player display behind dev_3d | Vitest | `pnpm run typecheck && pnpm vitest run src/components/domain src/components/gm` | W0 (created by this task) | pending |
| 38-07-01 | 07 | 3 | GEN-01, GEN-04 | T-38-05, T-38-18, T-38-19 | Room shapes (rect, chamfer, polygon with holes, circle@48), winding and outline segments with area goldens | Vitest | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/areaGoldens.test.ts src/components/domain/ship3d/scene/__tests__/tracer.test.ts` | W0 (created by this task) | pending |
| 38-07-02 | 07 | 3 | GEN-01, GEN-04 | T-38-05, T-38-18, T-38-19 | Default hull shells: mergeHulls per deck, wall to the next distinct level, top deck equals spacing, none without polygons | Vitest | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/hullShell.test.ts` | W0 (created by this task) | pending |
| 38-07-03 | 07 | 3 | GEN-01, GEN-04 | T-38-05, T-38-18, T-38-19 | Deck plate geometry from a list of outlines | Vitest | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-08-01 | 08 | 3 | GEN-01, GEN-02 | T-38-06, T-38-28 | Door bar placement goldens (45 and 90 degrees), ship-root rotation sign goldens at 90 and 270 against the 2D projection, deckFloorY and the 3.2 fallback | Vitest | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/doorGoldens.test.ts src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts src/components/domain/ship3d/scene/__tests__/contract.test.ts` | W0 (created by this task) | pending |
| 38-08-02 | 08 | 3 | GEN-01, GEN-02 | T-38-06, T-38-28 | Parity: CIRCLE_SEGMENTS equals holo_lib.py CIRCLE_SEGS, floor and door constants equal deckplan_to_blend.py, door statuses are one list (mutation-tested) | Vitest | `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` | W0 (created by this task) | pending |
| 38-09-01 | 09 | 3 | GEN-02 | T-38-29 | Pure rotation warning rows over a parsed deckplan | Vitest | `pnpm vitest run src/components/gm/views/deckplan/__tests__/rotationWarnings.test.ts` | W0 (created by this task) | pending |
| 38-09-02 | 09 | 3 | GEN-02 | T-38-29 | ROTATION WARNING strip and a refusing preview in the deckplan editor | Vitest | `pnpm vitest run src/components/gm/views/deckplan && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-10-01 | 10 | 4 | GEN-01, GEN-02, GEN-04 | T-38-17, T-38-30 | 3D fault gate: stamped flags on a one-deck player payload and local rotation and door checks over every deck held (D-13, D-17) | Vitest | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/sceneFault.test.ts && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-10-02 | 10 | 4 | GEN-01, GEN-02, GEN-04 | T-38-17, T-38-30 | Player scene omits hidden rooms, their doors and their plate footprint (D-16); GM dims them at 0.22; hull shells and stack height | Vitest | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-10-03 | 10 | 4 | GEN-01, GEN-02, GEN-04 | T-38-17, T-38-30 | Player and GM input adapters; node count asserted for demeter and cronus (D-09) | Vitest | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-11-01 | 11 | 5 | GEN-01, GEN-02, GEN-04 | T-38-20, T-38-21 | Headless parts, in-place style updates and the complete GeneratedShip | Vitest | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-11-02 | 11 | 5 | GEN-01, GEN-02, GEN-04 | T-38-20, T-38-21 | GM-only error hint in the shared canvas and the error boundary | Vitest | `pnpm vitest run src/components/domain/hologram && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-11-03 | 11 | 5 | GEN-01, GEN-02, GEN-04 | T-38-20, T-38-21 | Ship3DView refuses a one-deck player payload with the rotation flag or the door flag (no canvas, no deck id, same door copy as 2D) and routes glb versus generated | Vitest | `pnpm vitest run src/components/domain/hologram src/components/domain/ship3d && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-12-01 | 12 | 6 | GEN-01, GEN-02 | T-38-22, T-38-23, T-38-24 | One surface rule: dev switch off means 2D on every map including glb (D-15); player encounter display | Vitest | `pnpm vitest run src/components/domain && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-12-02 | 12 | 6 | GEN-01, GEN-02 | T-38-22, T-38-23, T-38-24 | GM tactical map without the 3D toggle, driven by the dev switch, with the live caption | Vitest | `pnpm vitest run src/components/gm && pnpm run typecheck` | W0 (created by this task) | pending |
| 38-13-01 | 13 | 7 | GEN-01, GEN-02, GEN-04 | T-38-31 | Live captions in the GM panel and removal of the dead hologram client call | Django + Vitest | `pnpm run typecheck && pnpm vitest run src/components/gm && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_hologram` | existing | pending |
| 38-13-02 | 13 | 7 | GEN-01, GEN-02, GEN-04 | T-38-31 | Dead-code check and codemaps | static | `test "$(pnpm run deadcode 2>&1 \| grep -c 'ship3d\\|HologramCanvas')" = 0 && grep -q "ship3d" codemaps/frontend.md && grep -q "ship_scene" codemaps/backend.md && grep -q "deck_rotation" codemaps/backend.md` | existing | pending |

**Phase gate (run once, after the last task; per-task commands above are scoped to the touched modules):**

| Gate | Command | Notes |
|------|---------|-------|
| TypeScript | `pnpm run typecheck` | |
| Frontend suite | `pnpm vitest run` | |
| Backend suite | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` | |
| Python lint | `.venv/bin/ruff check core/ship_scene.py core/deck_rotation.py core/data_loader.py core/payload_builder.py core/views/encounter.py config/settings.py core/tests/test_ship_scene.py core/tests/test_deck_rotation.py core/tests/test_model_settings.py core/tests/test_deckplan_passthrough.py core/tests/test_encounter_hologram.py` | UNVALIDATABLE here: ruff is not installed in `.venv` or on PATH; install it first or run the CI lint |

*Status: pending · green · red · flaky*

---

## Wave 0 Requirements

Each of these is created by the task that first needs it (tracer tasks and `tdd="true"` tasks write the test before the code), so there is no separate Wave 0 plan.

- [ ] `src/components/domain/ship3d/scene/__tests__/` with the goldens above (`tracer`, `geometryKey`, `areaGoldens`, `hullShell`, `deckPlate`, `doorGoldens`, `rotationGolden`, `contract`, `parity`, `deckRotation`, `sceneFault`, `buildSceneModel`, `sceneInput`, `nodeCount`, `buildParts`)
- [ ] Synthetic fixtures: circle rooms, holes, rotation 90/270, mixed rotations, mixed hulls
- [ ] `core/tests/test_ship_scene.py`, `core/tests/test_deck_rotation.py`, `core/tests/test_model_settings.py`
- [ ] Shared golden JSON in `core/tests/fixtures/` for the rotation rule and the tracer payload (`deck_rotation_vectors.json`, `ship_scene_base_alpha.json`; pattern: `shaft_vectors.json`)
- [ ] TS parity test reading `tools/blender/holo_lib.py` and `deckplan_to_blend.py` (pattern: `doorStatusParity.test.ts`)
- [ ] Component tests: `Ship3DView.test.tsx`, `HologramCanvas.boundary.test.tsx`, both `EncounterView.dev3d.test.tsx` files, `DeckplanPreviewPane.rotationWarnings.test.tsx`, `EncounterMapRenderer.rotationRefusal.test.tsx`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Generated ship renders correctly on real glb-less maps | GEN-01, GEN-02, GEN-04 | WebGL visual | Run `pnpm run build`, restart the server with `JANUS_DEV_3D=True`, then hard refresh (Ctrl+Shift+R). Open `campaign/ship` and `base_alpha`; check deck stack, hull steps, door bars in doorways; use a temporary `rotation: 90` copy (not committed) to compare against 2D |
| Dev switch drives GM and player together, glb maps included | D-07, D-15 | Multi-display | Run `pnpm run build`, restart the server with `JANUS_DEV_3D=True`, then hard refresh (Ctrl+Shift+R). Both displays show 3D, a glb ship through the Blender model and a glb-less ship through the generated one. Then restart without the variable and hard refresh: both show only 2D (glb ship included) and no 3D control exists |
| Hidden rooms never reach a player display | D-16 | Multi-display | Run `pnpm run build`, restart the server with `JANUS_DEV_3D=True`, then hard refresh (Ctrl+Shift+R). Hide a room on the GM console: the GM sees it dimmed at 0.22, the player display shows no slab, outline or plate footprint for it |
| Faulty deckplans refuse in 3D and 2D | D-02, D-12, D-17, D-18 | Multi-display | Run `pnpm run build`, restart the server with `JANUS_DEV_3D=True`, then hard refresh (Ctrl+Shift+R). With two decks on different rotations the player display shows the corrupt-data screen with no detail on 2D and 3D, the GM sees the rotation lines, and the deckplan editor shows one ROTATION WARNING row |
| On-device fit of the whole stack | UI-SPEC backstop | Device viewport | Run `pnpm run build`, restart the server with `JANUS_DEV_3D=True`, then hard refresh (Ctrl+Shift+R). Open a multi-deck ship on a phone or tablet player display and confirm the whole stack fits the view |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
