---
phase: "35"
slug: "stacked-deck-view-with-animated-transitions"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-10-21"
---

# Phase 35 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 2.1.9 + jsdom (frontend, `vitest.config.ts`); Django `TestCase` (backend, `core/tests/`) |
| **Config file** | `vitest.config.ts` (environment: jsdom); backend via `manage.py` |
| **Quick run command** | `pnpm exec vitest run src/components/domain/encounter` / `.venv/bin/python manage.py test core.tests.test_payload_builder` |
| **Full suite command** | `pnpm exec vitest run && pnpm run typecheck && .venv/bin/python manage.py test core` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** Run the quick command for the touched area (frontend or backend)
- **After every plan wave:** Run the full suite command
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Filled by the planner/executor per task. Decision → test mapping (no REQ-IDs mapped; CONTEXT decisions D-01..D-20 are the requirement set):

| Decision | Behavior | Test Type | Automated Command | File Exists | Status |
|----------|----------|-----------|-------------------|-------------|--------|
| D-01 | ±2 decks by level order, only existing decks (client + server) | unit | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/deckStack.test.ts`; `.venv/bin/python manage.py test core.tests.test_payload_builder` | ❌ W0 | ⬜ pending |
| D-02 | Opacity falls off with distance; active = 1 | unit | deckStack.test.ts | ❌ W0 | ⬜ pending |
| D-03 / D-04 | Ghost = rooms + walls + hull (shared + own); no doors/POIs/tokens/labels/vents/details | component | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` | ❌ W0 | ⬜ pending |
| D-05 | Fit/viewBox and usePanZoom origin unchanged by ghosts | component | ghostDecks test | ❌ W0 | ⬜ pending |
| D-06 / D-18 | Player ghost excludes rooms with visibility `is False`, keeps missing-key rooms | unit (Python) | `.venv/bin/python manage.py test core.tests.test_payload_builder` | ❌ W0 | ⬜ pending |
| D-07 | GM ghost dims hidden rooms at ghost opacity | component | ghostDecks test | ❌ W0 | ⬜ pending |
| D-08 / D-17 | Ghost payload allowlisted (no doors/poi/details/vents; hidden rooms omitted) | unit (Python) | test_payload_builder | ❌ W0 | ⬜ pending |
| D-09..D-13 | planDeckSwitch: iso stack 0.7s, top-down fade, reduced motion cut, rapid settle, Phase 34 rules intact | unit | `pnpm exec vitest run src/components/domain/encounter/__tests__/viewTransition.test.ts` | ✅ file / ❌ new cases | ⬜ pending |
| D-15 | Ghost inert: no pointer handlers / pointer-events under `[data-ghost-deck]` | component | ghostDecks test | ❌ W0 | ⬜ pending |
| D-19 | Every repo deckplan has room ids unique across its decks | unit (Python) | `.venv/bin/python manage.py test core.tests.test_data_loader` (or new test module) | ❌ W0 | ⬜ pending |
| D-20 | Campaign ship lower_deck level 1 < main_deck level 2 | unit (Python) | same as D-19 | ❌ W0 | ⬜ pending |
| D-21 | `adjacent_decks` only on the encounter location path; `ship_deck_*` maps get no stack; BRIDGE components never receive `deckStack` | unit (Python) + grep gate | test_payload_builder (35-01 Task 1 test 5); `! grep -n "deckStack"` on the BridgeView/StatusSection files (35-06) | ❌ W0 | ⬜ pending |
| D-22 | Room ids repeated across decks dropped from ghosts on both the player (`colliding_room_ids` / `build_adjacent_decks`) and GM (`collidingRoomIds` / `buildGmDeckStack`) paths; active deck never filtered | unit (Python + vitest) | test_payload_builder Test B + Test E (colliding-id list on the payload, 35-01); `gmDeckStack` tests 2, 6–7 (35-06); exiting-ghost filter Test 4b (35-09) | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` — D-01, D-02
- [ ] `src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` — D-03, D-04, D-05, D-07, D-15
- [ ] `src/components/domain/encounter/__tests__/viewTransition.test.ts` — extend for `planDeckSwitch` (D-09..D-13)
- [ ] `core/tests/test_payload_builder.py` — adjacent-deck cases (D-01, D-06, D-08, D-18), with a colliding-id fixture
- [ ] Deckplan room-id uniqueness + level-order test (D-19, D-20)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Stack animation feel (~700ms slide + crossfade), ghost opacity, spacing | D-02, D-09, D-10 | Visual tuning | Switch decks in iso on GM + player; confirm slide direction matches level order and timing feels right |
| Smooth on a phone | D-16 | Requires physical device | Open player terminal on a phone, switch decks in iso on Demeter, confirm no stutter |
| Live data rename on icarium | D-19 | Data lives outside the repo | Apply the same Demeter room-id rename to `/opt/stacks/janus/data` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
