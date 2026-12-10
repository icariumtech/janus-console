---
phase: "40"
slug: "3d-encounter-view-tokens-decks-shafts"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-09"
---

# Phase 40 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.1.9 (jsdom) for the frontend; Django test runner (Django 5.2.7) for the backend |
| **Config file** | `vitest.config.ts`; Django settings need `SECRET_KEY` in the environment |
| **Quick run command** | `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter/geometry` (frontend) · `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_shafts core.tests.test_encounter_state core.tests.test_payload_builder` (backend) |
| **Full suite command** | `pnpm vitest run && pnpm run typecheck && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` |
| **Estimated runtime** | ~60 seconds for the quick runs; full suite not yet measured this phase (Phase 39 recorded 1623 Vitest tests) |

---

## Sampling Rate

- **After every task commit:** Run the quick run command for the directory the task touched
- **After every plan wave:** Run `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter`, plus the backend quick run when the backend changed
- **Before `/gsd-verify-work`:** Full suite must be green, then `pnpm run build`
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Filled in from the PLAN files once planning is done. The source is the requirement test map in `40-RESEARCH.md` § Validation Architecture.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 40-TBD | TBD | — | TOKN-08, TOKN-09, VIEW-06, VIEW-07, VIEW-09 | — | Player surface gets no token mutation callbacks | unit | see RESEARCH map | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/components/domain/ship3d/tokens/__tests__/tokenPick.test.ts`, `tokenDrag.test.ts`, `tokenDrop.test.ts`, `tokenPlacement.test.ts`, `tokenGlyphs.test.ts`: TOKN-08 and TOKN-09 pure rules
- [ ] `src/components/domain/ship3d/ui/__tests__/TokenCard.test.tsx`: card content and controls (template: `PoiCard.test.tsx`)
- [ ] `src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts`: VIEW-06 stub set, name rule, fog
- [ ] `src/components/domain/ship3d/scene/__tests__/deckCrossfade.test.ts`: VIEW-07 timing
- [ ] `src/components/domain/ship3d/camera/__tests__/poseStore.test.ts`: VIEW-09 codec and staleness
- [ ] Draw-call peak fixture (tokens, stubs, two-deck fade): reuse `scene/__tests__/helpers/deckplanFixture.ts` or add a larger fixture
- No framework install needed

---

## Manual-Only Verifications

Run after `pnpm run build` and a hard refresh. Skip phone-size checks on `/terminal/` (project rule).

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Camera stays still during a token drag (touch and mouse) | TOKN-08 | Whether camera-controls `enabled` covers every input needs a real browser | Drag a token on the GM display with touch and with a mouse; the camera must not move and the disc must snap to cells |
| Flat discs stay readable near the 80-degree orbit limit | TOKN-09 | Visual judgement | Orbit to the polar limit with tokens placed |
| Crossfade is smooth | VIEW-07 | Frame rate is a device property | Switch decks repeatedly on the GM display |
| Reload or reconnect restores state | VIEW-09 | Needs a live SSE session | Reload a player display mid-session; check deck, mode, rotation, reveal and local pose |
| iOS WebGL with tokens loaded | All | Device-specific | Open the GM view on the touch GM device |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
