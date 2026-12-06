---
phase: "39"
slug: 3d-encounter-view-camera-fog-doors-pois
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-06"
---

# Phase 39 — Validation Strategy

> Per-phase validation contract. The full requirement-to-test map is in `39-RESEARCH.md` § Validation Architecture; plans must cite it.

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.1.9 (jsdom) frontend; Django TestCase backend |
| **Config file** | `vitest.config.ts`; `config/settings.py` |
| **Quick run command** | `pnpm vitest run src/components/domain/ship3d` |
| **Full suite command** | `pnpm vitest run && pnpm run typecheck && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` |
| **Estimated runtime** | ~90 seconds |

## Sampling Rate

- **After every task commit:** quick run for changed test files
- **After every plan wave:** `pnpm vitest run` (baseline 1623 passing) plus the Django suite after backend changes
- **Before `/gsd-verify-work`:** full suite, typecheck and build green
- **Max feedback latency:** 90 seconds

## Per-Task Verification Map

Populated by the planner from `39-RESEARCH.md` § Phase Requirements → Test Map (VIEW-01..05, VIEW-08, DET-04).

## Wave 0 Requirements

See `39-RESEARCH.md` § Wave 0 Gaps (camera, walls, visibility, doorIcons, details, touchAction tests; payload test extension).

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Two displays see a door change live | VIEW-04 | Needs two browser windows over SSE | `JANUS_DEV_3D=True`, change a door in the GM view, watch the player display |
| GM tablet frame rate, iOS WebGL | VIEW-08 | Device only | GM console on tablet, 30 s orbit on demeter `deck_a`. The /terminal/ display is never phone-tested. |

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
