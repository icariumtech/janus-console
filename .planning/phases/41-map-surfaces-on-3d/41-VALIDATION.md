---
phase: "41"
slug: "map-surfaces-on-3d"
status: draft
nyquist_compliant: false
wave_0_complete: false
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

Filled by the planner per task; requirement coverage:

| Requirement | Test Type | Automated Command | Status |
|-------------|-----------|-------------------|--------|
| SURF-01 | unit | `pnpm vitest run src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx` | ⬜ pending |
| SURF-02 | unit | `pnpm vitest run src/components/domain/dashboard/sections/__tests__/StatusSection.gesture.test.tsx` | ⬜ pending |
| SURF-03 | unit | `pnpm vitest run src/components/gm/views/__tests__/EncounterView.preview.test.tsx` | ⬜ pending |
| SURF-04 | unit | `pnpm vitest run src/components/domain/ship3d/surface/__tests__/webglLease.test.ts` | ⬜ pending |

## Wave 0 Requirements

- [ ] `webglLease.test.ts`, `useWebGLLease.test.tsx` (SURF-04)
- [ ] `BridgeView.ship3d.test.tsx`, `BridgeView.starMaps.test.tsx` (SURF-01, SURF-04)
- [ ] `StatusSection.gesture.test.tsx`, `HologramCanvas.test.tsx` (SURF-02)
- [ ] `EncounterView.preview.test.tsx` (SURF-03)

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| No blank or lost canvas after repeated switching | SURF-04 | Real iOS WebGL context limits | Cycle BRIDGE ship, star map, ENCOUNTER with preview open, STATUS 20 times each with reloads on iPad; 5 each on phone (GM). Record in 41-VERIFICATION.md |

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
