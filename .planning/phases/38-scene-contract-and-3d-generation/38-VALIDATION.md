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
| **Full suite command** | `pnpm vitest run && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core && pnpm run typecheck` |
| **Estimated runtime** | ~120 seconds (not measured) |

---

## Sampling Rate

- **After every task commit:** Run the quick command for the touched module
- **After every plan wave:** `pnpm vitest run src/components/domain/ship3d src/components/domain/hologram src/components/domain/encounter` + the Django hologram / deck-rotation / model-settings modules
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 120 seconds

---

## Per-Task Verification Map

Filled in by the planner and executor once task IDs exist. Requirement → test mapping:

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| GEN-01 | Area goldens per shape kind (rect, chamfered, polygon-with-holes, circle@48) within 0.5% | unit golden | `pnpm vitest run src/components/domain/ship3d/__tests__/areaGoldens` | ❌ W0 | ⬜ pending |
| GEN-01 | Door bar placement/rotation goldens at 45° and 90° | unit golden | `pnpm vitest run src/components/domain/ship3d/__tests__/doorGoldens` | ❌ W0 | ⬜ pending |
| GEN-01 | Player scene omits hidden rooms and their doors; GM dims them at 0.22; node count asserted (D-09) | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/buildSceneModel` | ❌ W0 | ⬜ pending |
| GEN-02 | `deckFloorY = (level - lowest) * spacing`; 3.2 fallback with one warn | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/contract` | ❌ W0 | ⬜ pending |
| GEN-02 | Ship rotation sign goldens at 90 and 270 vs 2D projection | unit golden | `pnpm vitest run src/components/domain/ship3d/__tests__/rotationGolden` | ❌ W0 | ⬜ pending |
| GEN-02 | Mixed / invalid rotation refused (D-02, D-12); loader stamps rotation flag on every deck (D-13) | unit + Django | `pnpm vitest run src/components/domain/ship3d/__tests__/deckRotation` / `... manage.py test core.tests.test_deck_rotation` | ❌ W0 | ⬜ pending |
| GEN-02 | `model_settings` (deck_spacing, grid_center, accents filtered per viewer) via safe_load + containment (D-10, D-11) | Django | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings` | ❌ W0 | ⬜ pending |
| GEN-04 | Hull shells: mergeHulls per deck, wall to next distinct level, top deck = spacing, none without polygons, single-deck from current_deck.hull + manifest.hull | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/hullShell` | ❌ W0 | ⬜ pending |
| Parity | `CIRCLE_SEGMENTS` = `holo_lib.py` `CIRCLE_SEGS`; door statuses = `DOOR_STATUSES` | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/parity src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` | ❌ W0 / ✅ | ⬜ pending |
| D-07 | Dev switch `JANUS_DEV_3D=='True'` only; GM 3D button removed | Django + component | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_hologram` | ✅ (extend) | ⬜ pending |
| Schema | Schema docs pin one rotation, model_settings, JANUS_DEV_3D | Django pin | pattern of `SchemaDocDoorTests` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/components/domain/ship3d/__tests__/` with the goldens above
- [ ] Synthetic fixtures: circle rooms, holes, rotation 90/270, mixed rotations, mixed hulls
- [ ] `core/tests/test_deck_rotation.py`, `core/tests/test_model_settings.py`
- [ ] Shared golden JSON in `core/tests/fixtures/` for the rotation and centre rule (pattern: `shaft_vectors.json`)
- [ ] TS parity test reading `tools/blender/holo_lib.py` (pattern: `doorStatusParity.test.ts`)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Generated ship renders correctly on real glb-less maps | GEN-01, GEN-02, GEN-04 | WebGL visual | Set `JANUS_DEV_3D=True`; open `campaign/ship` and `base_alpha`; check deck stack, hull steps, door bars in doorways; use a temporary `rotation: 90` copy (not committed) to compare against 2D |
| Dev switch drives GM and player together | D-07 | Multi-display | With the switch on, both show 3D; with it off, no 3D control anywhere |
| On-device fit of the whole stack | UI-SPEC backstop | Device viewport | Open on a phone or tablet player display |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
