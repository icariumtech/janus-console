---
phase: "41"
slug: "map-surfaces-on-3d"
status: draft
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-16"
---

# Phase 41 — Validation Strategy

> Per-phase validation contract. The per-requirement test map lives in 41-RESEARCH.md "Validation Architecture".

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2 (jsdom, no global WebGL stub) + Django `manage.py test` |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `pnpm vitest run <file>` |
| **Full suite command** | `pnpm test && pnpm run typecheck && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` |
| **Estimated runtime** | ~120 seconds |

## Sampling Rate

- **After every task commit:** the single test file for the task
- **After every plan wave:** `pnpm vitest run src/components/domain/ship3d src/components/gm src/components/domain/dashboard src/components/domain/hologram` plus the matching Django suite
- **Before `/gsd-verify-work`:** full suite green
- **Max feedback latency:** 120 seconds

## Per-Task Verification Map

Filled by the planner. Every task carries an `<automated>` command and a `<fails_when>` signal; each test file is written RED-first inside its own task (TDD), so no separate Wave 0 scaffold task exists.

| Plan | Task | Requirement | Test Type | Automated Command | Status |
|------|------|-------------|-----------|-------------------|--------|
| 41-01 | 1 tracer | SURF-01, SURF-02 | unit (Django) | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_model_settings` | ⬜ pending |
| 41-01 | 2 | SURF-01, SURF-02 | unit (Django) | same command | ⬜ pending |
| 41-01 | 3 | SURF-01, SURF-02 | typecheck + unit | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d/scene/__tests__/shipDeckPayload.test.ts` | ⬜ pending |
| 41-02 | 1 tracer | SURF-04 | unit | `pnpm vitest run src/components/domain/ship3d/surface/__tests__/surfaceLease.tracer.test.tsx src/components/domain/hologram/__tests__` | ⬜ pending |
| 41-02 | 2 | SURF-04 | unit | `pnpm vitest run src/components/domain/ship3d/surface/__tests__` | ⬜ pending |
| 41-02 | 3 | SURF-02, SURF-04 | unit | `pnpm vitest run src/components/domain/hologram/__tests__ src/components/domain/ship3d/__tests__/Ship3DView.test.tsx && pnpm run typecheck` | ⬜ pending |
| 41-03 | 1 tracer | SURF-04 | unit | `pnpm vitest run src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx && pnpm run typecheck` | ⬜ pending |
| 41-03 | 2 | SURF-04 | unit | `pnpm vitest run src/components/domain/maps/__tests__/starMapMount.test.ts` | ⬜ pending |
| 41-03 | 3 | SURF-04 | typecheck + unit | `pnpm run typecheck && pnpm vitest run src/components/domain/maps/__tests__/starMapMount.test.ts src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx` | ⬜ pending |
| 41-04 | 1 tracer | SURF-01..03 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/shipSceneInput.test.ts src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx && pnpm run typecheck` | ⬜ pending |
| 41-04 | 2 | SURF-01..03 | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__ src/components/domain/ship3d/camera/__tests__ && pnpm run typecheck` | ⬜ pending |
| 41-04 | 3 | SURF-01..03 | unit | `pnpm vitest run src/components/domain/ship3d && pnpm vitest run src/components/domain/hologram src/components/gm/views/__tests__ && pnpm run typecheck` | ⬜ pending |
| 41-05 | 1 tracer | SURF-01 | unit | `pnpm vitest run src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx && pnpm run typecheck` | ⬜ pending |
| 41-05 | 2 | SURF-01 | unit | `pnpm vitest run src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx && pnpm run typecheck` | ⬜ pending |
| 41-06 | 1 tracer | SURF-02 | unit | `pnpm vitest run src/components/domain/dashboard/sections/__tests__/StatusSection.surface.test.tsx && pnpm run typecheck` | ⬜ pending |
| 41-06 | 2 | SURF-02 | unit | `pnpm vitest run src/components/domain/dashboard/sections/__tests__ && pnpm run typecheck` | ⬜ pending |
| 41-07 | 1 tracer | SURF-03 | unit | `pnpm vitest run src/components/gm/__tests__/MapPreview.surface.test.tsx src/components/gm/views && pnpm run typecheck` | ⬜ pending |
| 41-07 | 2 | SURF-03 | unit | `pnpm vitest run src/components/gm/__tests__ && pnpm run typecheck` | ⬜ pending |
| 41-07 | 3 | SURF-03 | unit | `pnpm vitest run src/components/gm/views/__tests__ && pnpm run typecheck` | ⬜ pending |
| 41-08 | 1 tracer | SURF-04 | integration + unit (draw calls, phone budget 150) | `pnpm vitest run src/components/domain/ship3d/surface/__tests__/surfaceBudget.test.tsx src/components/domain/ship3d/scene/__tests__/shipSurfaceDrawBudget.test.ts` | ⬜ pending |
| 41-08 | 2 | SURF-01..04 | doc gate | `test "$(grep -c '^| 4[3-7] |' .planning/PARITY.md)" = "5" && test "$(grep -c 'Phase 41' .planning/PARITY.md)" -ge "8"` | ⬜ pending |
| 41-08 | 3 | SURF-04 | typecheck + device | `pnpm run typecheck` plus seven `<human-check>` blocks harvested into the end-of-phase UAT | ⬜ pending |

## Wave 0 Requirements

None outstanding. Every test file below is created inside the task that owns it, RED-first (TDD mode), so no `MISSING` sentinel remains:

- [x] `webglLease.test.ts`, `useWebGLLease.test.tsx`, `ContextGuard.test.tsx`, `surfaceLease.tracer.test.tsx` (SURF-04, plan 41-02)
- [x] `HologramCanvas.transparent.test.tsx` (SURF-02, plan 41-02; replaces the earlier `HologramCanvas.test.tsx` idea because boundary and phoneBudget suites already exist)
- [x] `BridgeView.starMaps.test.tsx`, `starMapMount.test.ts` (SURF-04, plan 41-03)
- [x] `shipSceneInput.test.ts`, `ShipMapSurface.test.tsx`, `ShipSurfaceOptions.test.tsx`, `ViewControls.local.test.tsx` (SURF-01..03, plan 41-04)
- [x] `BridgeView.ship3d.test.tsx` (SURF-01, plan 41-05)
- [x] `StatusSection.surface.test.tsx`, `StatusSection.gesture.test.tsx`, `statusMapGesture.test.ts` (SURF-02, plan 41-06)
- [x] `MapPreview.surface.test.tsx`, `MapPreviewCard.test.tsx`, `EncounterView.preview.test.tsx` (SURF-03, plan 41-07)
- [x] `surfaceBudget.test.tsx` and `shipSurfaceDrawBudget.test.ts` (SURF-04, plan 41-08; the second counts draw calls of the S1, S2 and S3 ship deck content against the 150 phone budget)
- [x] new payload tests in `core/tests/test_payload_builder.py` (SURF-01, SURF-02, plan 41-01)

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| No blank or lost canvas after repeated switching | SURF-04 | Real iOS WebGL context limits | Cycle BRIDGE ship, star map, ENCOUNTER with preview open, STATUS 20 times each with reloads on iPad; 5 each on phone (GM). Run sheet: 41-DEVICE-CHECK.md (plan 41-08 task 3); recorded through the end-of-phase UAT and 41-VERIFICATION.md |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
