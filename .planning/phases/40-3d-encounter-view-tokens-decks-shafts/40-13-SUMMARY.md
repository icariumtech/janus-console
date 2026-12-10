---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 13
subsystem: testing
tags: [draw-call-budget, parity, codemap, vitest, tdd, encounter, phase-gate]
requires:
  - phase: 40
    provides: "40-01 server token guard; 40-02 to 40-12 token, shaft, crossfade and pose modules and their layers"
provides:
  - "scene/__tests__/drawBudgetPhase40.test.ts: worst-case Phase 40 draw-call peak on the real largest decks, a permanent regression gate"
  - "PARITY.md rows 33 to 42, rows 14 and 30 reworded (no ghost decks, row 30 deviation-accepted), five glb checklist lines"
  - "codemaps/frontend.md section '3D Encounter: tokens, shafts, decks (phase 40)' and the ship3d tree"
  - "the end-of-phase human-check list for the user (below), no phone-size check of /terminal/"
affects: [phase 44 glb parity, phase 47 2D renderer deletion gate, /gsd-verify-work 40]
plan_head_before: 0545e83f54c4f5a42a883b1028bcfb38614b6fa8
plan_head_after: eb189e08d69370dfcdd86e579831924e8d64dca2
actuals:
  tokens: 9100
  tasks: 3
  commits: 4
tech-stack:
  added: []
  patterns:
    - "Worst-case budget test composes the real builders (scene, overlay, tokens with a drag preview, glyphs, stubs) over the largest real decks and sums them, with a floor so a builder that draws nothing cannot pass"
    - "A browser-only PARITY row is never set done by an executor; it stays pending with the check named"
key-files:
  created:
    - src/components/domain/ship3d/scene/__tests__/drawBudgetPhase40.test.ts
  modified:
    - .planning/PARITY.md
    - codemaps/frontend.md
    - src/components/domain/ship3d/tokens/__tests__/TokenDragLayer.test.tsx
    - .planning/phases/40-3d-encounter-view-tokens-decks-shafts/deferred-items.md
key-decisions:
  - "PARITY rows 37, 38 and 42 are done (named passing tests); rows 33, 34, 35, 36, 39, 40 and 41 stay pending because each leaves a real-browser check open"
  - "Row 34 (placement) stays pending also because the plan 09 versus plan 10 disarm conflict is unresolved; plan 13 adds no production code, so it is recorded, not fixed"
  - "The flaky TokenDragLayer slide-home test was fixed (test only, fake clock) because it intermittently failed the plan's own gate, pnpm vitest run"
  - "No ceiling was raised and no builder changed: every count was already under its ceiling"
requirements-completed: [TOKN-08, TOKN-09, VIEW-06, VIEW-07, VIEW-09]
coverage:
  - id: D1
    description: "The phone draw-call budget holds at the worst Phase 40 load: largest real demeter and cronus decks with overlays, tokens (all types, statuses, 8 images, drag preview), glyphs and stubs, and a two-deck crossfade, all at or under 150"
    requirement: VIEW-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/drawBudgetPhase40.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Token, glyph and stub draw calls stay at their fixed ceilings (20, 4, 3) as tokens and stubs grow; the GM hidden-room dim costs no draw call"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/drawBudgetPhase40.test.ts#the token layers do not grow with the load (Test 3)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/drawBudgetPhase40.test.ts#the GM dim costs no draw call (Test 5)"
        status: pass
    human_judgment: false
  - id: D3
    description: "PARITY.md rows 14, 30 and 33 to 42 and five glb checklist lines record every Phase 40 surface, the three 2D divergences (D-09, D-16, D-17) and no ghost decks (D-10)"
    requirement: VIEW-06
    verification:
      - kind: command
        ref: "grep acceptance checks of plan 40-13 Task 2 (row count 10, checklist 15, no 'Ghost decks return', no 'pending-later-phase' on row 30, one deviation-accepted line)"
        status: pass
    human_judgment: true
    rationale: "The statuses are a judgement of what a test proves; a person reads the rows before the Phase 47 gate. Seven rows are pending on purpose until browser checks are recorded."
  - id: D4
    description: "codemaps/frontend.md names the Phase 40 token, shaft, crossfade, pose and server-guard modules"
    verification:
      - kind: command
        ref: "grep -c 'Phase 40|phase 40' codemaps/frontend.md (6), TokenSurface (1), dragLock (2)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Phase gate: full frontend suite, type check, build and the Django suite"
    verification:
      - kind: command
        ref: "pnpm vitest run (138 files, 2704 tests)"
        status: pass
      - kind: command
        ref: "pnpm run typecheck; pnpm run build; SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core (854 tests, OK, 2 skipped)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Camera stays still during a token drag (touch and mouse), flat discs and glyphs readable near the 80 degree orbit limit, crossfade smooth, reload restores state, iOS WebGL with tokens, plus the placement, shaft tap and label checks below"
    requirement: TOKN-08
    verification: []
    human_judgment: true
    rationale: "Needs a real browser with WebGL, real touch and a live SSE session; jsdom has none of these. Not claimed verified. The exact steps are in 'Human checks for the user'."
duration: 13min
completed: 2026-12-09
status: complete
---

# Phase 40 Plan 13: Phase 40 exit gate Summary

**A permanent worst-case draw-call test (largest real demeter and cronus decks with tokens, glyphs, stubs and a two-deck crossfade peaks at 112 of 150 calls), PARITY rows 33 to 42 with browser-only rows left pending, the no-ghost-decks decision recorded, and the frontend codemap updated.**

## Performance

- **Duration:** about 13 min (start time was not captured; estimated from the first tool call)
- **Completed:** 2026-12-09
- **Tasks:** 3
- **Files modified:** 5 (1 created, 4 modified)

## Accomplishments

- **Draw-call peak (Task 1).** `drawBudgetPhase40.test.ts` (11 tests) builds the real scene, a real overlay, tokens through `visibleTokens` (all four types, every status set, eight shared images, a drag preview showing), glyphs and shaft stubs (12 stubs from 6 shafts, derived through `gmShaftInput` and `deriveShaftStubs`) on the largest real decks, and sums them with `countDrawCalls`. Measured (GM, 60 tokens, 6 shafts per deck): demeter deck_a 49, cronus deck_b 56; the two-deck crossfade peak is 97 on demeter and 112 on cronus, against the budget of 150. Token layer 15 (14 for a player), glyphs 4, stubs 3. 200 tokens cost the same as 20; 1 to 40 shafts stay at 3 or fewer calls; the GM dim adds no call. Every assertion has a floor so a builder that draws nothing cannot pass.
- **PARITY (Task 2).** Row 14's closing sentence and row 30 now say no ghost decks are drawn (D-10); row 30 is `deviation-accepted (User accepted 2026-12-09: no ghost decks, D-10)`. Rows 33 to 42 cover token drag, placement, card, glyphs, fog, server move rules, shaft stubs, deck crossfade, reconnect restore and the draw-call budget. The three 2D divergences are written down: no stub for a shaft stop in a room a player has not revealed where 2D draws it (D-17, row 39), a player drags only player tokens as in 2D (D-16, row 33), the stacked transition is a crossfade (D-09, row 40). Five glb checklist lines added. The D-10 wording changes to `REQUIREMENTS.md` and `ROADMAP.md` were already applied in commit `bf6d95e`; neither file was edited here.
- **Codemap (Task 3).** The ship3d tree line and a new section "3D Encounter: tokens, shafts, decks (phase 40)" name the `TokenSurface` prop path, the pure modules, the builders, the R3F layers, the camera drag lock and the mode-plus-rotation shared key, the crossfade and pose modules, `core/token_guard.py`, the ceilings (20, 4, 3) and the memo rule.
- **Phase gate.** `pnpm vitest run` 138 files and 2704 tests pass, `pnpm run typecheck` and `pnpm run build` pass, `manage.py test core` 854 tests OK (2 skipped).

## PARITY statuses (what is done and what is pending)

| Row | Surface | Status | Why |
|-----|---------|--------|-----|
| 30 | no ghost decks | deviation-accepted | user decision 2026-12-09 (D-10) |
| 33 | token drag | pending | camera stays still for touch and mouse is a browser check |
| 34 | token placement | pending | arm, tap, second-display round trip is a browser check; disarm-on-refusal conflict open |
| 35 | token card | pending | 80 degree legibility judgement |
| 36 | glyphs, colours, initial | pending | 80 degree legibility judgement, shader output on a real canvas |
| 37 | token fog | done | `tokenVisibility`, `tokenFade`, `tokenContent` and hologram tests |
| 38 | server move rules | done | `core/tests/test_token_guard.py`, `tokenMoveState.test.ts` |
| 39 | shaft stubs | pending | chevron look, GM tap switching every display, label overlap while orbiting |
| 40 | deck switch crossfade | pending | smoothness, still camera, label pop, reduced-motion cut |
| 41 | reconnect restore | pending | live reload with SSE |
| 42 | draw-call budget | done | `drawBudgetPhase40.test.ts` (an upper bound on built content) |

No browser-only row was set done by this executor.

## Task Commits

1. **Task 1: The worst-case draw-call count** - `80ebbbf` (test). No production code was needed: the test passed on its first run (11 of 11), so there is no RED commit and no GREEN commit. The plan allowed this ("if everything already passes, record that and keep the test as the regression gate").
2. **Task 2: Bring the parity checklist up to date** - `4ecebab` (docs)
3. **Task 3: Update the codemap, run the phase gate** - `eb189e0` (docs)
4. **Deviation: flaky slide-home test** - `b0f8e5d` (test)

**Plan metadata:** the SUMMARY and state commit follows this file.

## Files Created/Modified

- `src/components/domain/ship3d/scene/__tests__/drawBudgetPhase40.test.ts` - the worst-case budget test (new)
- `.planning/PARITY.md` - rows 14 and 30 edited, rows 33 to 42 and five glb lines added
- `codemaps/frontend.md` - ship3d tree and the Phase 40 section
- `src/components/domain/ship3d/tokens/__tests__/TokenDragLayer.test.tsx` - the slide-home test now uses a fake clock
- `.planning/phases/40-3d-encounter-view-tokens-decks-shafts/deferred-items.md` - marks the flaky test resolved

## Decisions Made

- Statuses follow the plan's rule: `done` only with a named passing test, browser-only rows pending (T-40-43). Row 34 is pending for a second reason, the open disarm conflict.
- No builder was touched and no ceiling raised; every count was already under its ceiling.
- The shaft stubs in the test are synthetic stops placed on real cells of the real decks, because none of the real ship deckplans contains a `shaft:` entry (grep count 0 in all four). The decks, rooms, vents, hull and the scene builders are real; the stub stops, the 20 details, 12 POIs and one door icon per status are composed like `overlayContent.test.ts`'s composed budget test.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Flaky `TokenDragLayer` slide-home test failed the plan's own gate**
- **Found during:** Task 3 (the full `pnpm vitest run`)
- **Issue:** the 200 ms slide-home test waited 350 ms of wall clock for real `requestAnimationFrame` frames and failed in a loaded full run (the item logged in `deferred-items.md` by plan 40-10, also seen in plan 40-12).
- **Fix:** test only. `vi.useFakeTimers({ toFake: [requestAnimationFrame, cancelAnimationFrame, performance, setTimeout, clearTimeout] })` before the pointer-up, then `advanceTimersByTimeAsync(350)` inside `act`. No production code changed.
- **Verification:** 3 of 3 isolated runs pass (18 of 18), the full suite then passed (2704 of 2704), and a mutation check (advance cut to 100 ms) makes it fail, so the test still detects an unfinished slide.
- **Files modified:** `src/components/domain/ship3d/tokens/__tests__/TokenDragLayer.test.tsx`, `deferred-items.md`
- **Commit:** `b0f8e5d`

### Plan wording not followed literally

- Task 1 RED/GREEN: the test passed on first run and no production change was needed, so one commit (`test(40-13)`) instead of `test` then `feat`. The plan anticipates this.
- The plan said PARITY rows 35 and 36 stay pending "until the user records the result" and 33, 40 and 41 pending; I also left 34 and 39 pending (reasons in the table above), which is stricter than the plan's list and follows its rule that a browser-only row is never done.

**Total deviations:** 1 auto-fixed (Rule 3). **Impact:** test-only, makes the phase gate deterministic.

## Open items carried forward (not fixed here)

- **(a) Plan 09 versus plan 10 on a failed placement.** `TokenPlacementLayer` (plan 10) calls `onDisarm()` right after `onPlace`, before the server answers, so a server refusal (for example a 409 on a cell another client just filled) leaves the GM disarmed. Plan 09 made `handleTokenPlace` disarm only on success and keep the template armed on a failure, which the layer's early disarm defeats. Not fixed: plan 13 lists no production file and says it adds no production code, and the right behaviour is a product decision (stay armed after refusal, or disarm after one attempt). The fix, if wanted, is small: drop the `onDisarm()` call in `TokenPlacementLayer` and let the surface's success path disarm. Recorded in PARITY row 34, which stays pending for this reason.
- **(b) Flaky slide-home test.** Fixed as deviation 1 above.
- **(c) DOM labels do not fade with the deck crossfade.** Room labels, shaft stub labels and token initials appear and vanish during the 400 ms; the outgoing deck also draws no stubs. Recorded in PARITY row 40 (pending). A fix would read the fade factor from the yaw group's `userData` in each label layer's frame loop. Judge it in the browser check below.
- **(d) Browser-only checks are recorded as human_judgment, not verified** (next section).
- **Deploy check from plan 40-01 (AR-40-02), not run by any executor:** on the live instance, `python manage.py shell -c "from django.contrib.auth import get_user_model as g; print([(u.username, u.is_staff) for u in g().objects.all()])"`. The GM account must print `True`, or the 3D GM token writes (non-player moves, place, remove, status, clear) answer 403 there. Fix is to tick Staff status in `/admin/`.

## Human checks for the user

Not run, not claimed verified. Run after `pnpm run build` and a hard refresh (Ctrl+Shift+R). Do not check phone size on `/terminal/` (project rule). Record each result in PARITY rows 33, 35, 36, 40 and 41 (and 34, 39 for the extra checks).

From the validation manual table:
1. **Camera still during a token drag (TOKN-08, row 33).** On the GM display drag a token with a mouse and with touch, in top-down and in orbit. The camera must not move and the disc must snap to cells.
2. **Flat discs and glyphs readable near the 80 degree orbit limit (TOKN-09, rows 35 and 36).** Orbit to the polar limit with tokens placed (include WOUNDED, DEAD, PANICKED, STUNNED).
3. **Crossfade is smooth (VIEW-07, row 40).** Switch decks repeatedly on the GM display; also note the label pop (open item c) and that reduced motion cuts.
4. **Reload restores state (VIEW-09, row 41).** Reload a player display mid-session; check deck, mode, rotation, reveal and its own camera pose.
5. **iOS WebGL with tokens loaded (all).** Open the GM view on the touch GM device with tokens, glyphs and stubs showing.

Extra checks raised by plans 04, 08 to 12 (not in the validation table, so they need your call on whether to run them):
6. **Placement round trip (row 34).** Arm a palette token, tap a cell, confirm it appears on a second display; try an occupied cell and decide the disarm-on-refusal behaviour (open item a).
7. **Shafts (row 39).** On a two-deck ship, tap a stub as GM and confirm every display switches; confirm a player sees no stub for an unrevealed room and that labels never overlap while orbiting.

## Known Stubs

None. No hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry (the open items above are product decisions and browser checks, recorded here and in PARITY).

## Threat Flags

None. This plan adds a test, documentation and a test-only fix; no endpoint, auth path or trust boundary. T-40-43 is mitigated (browser-only rows pending), T-40-44 is mitigated (the peak test is a permanent regression gate).

## Next Phase Readiness

Phase 40 plans are complete. Before the Phase 47 gate, rows 33 to 36, 39, 40 and 41 need a recorded browser check, and the plan 09 versus plan 10 disarm decision needs an owner. `/gsd-verify-work 40` can run against the human-check list above.

## Self-Check: PASSED

- FOUND: `src/components/domain/ship3d/scene/__tests__/drawBudgetPhase40.test.ts`
- FOUND commits `80ebbbf`, `4ecebab`, `b0f8e5d`, `eb189e0` on `feature/3d-ships-and-encounters`
- Acceptance: drawBudgetPhase40 11 tests pass with `drawBudget.test.ts` (24 of 24); `DRAW_CALL_BUDGET` count 6 (needs 2); `FLOOR` count 4 (needs 1); PARITY row count 10, checklist 15, 'Ghost decks return in Phase 40' 0, row 30 'pending-later-phase' 0, deviation-accepted line 1; codemap 'Phase 40' 6, `TokenSurface` 1, `dragLock` 2
- Plan verification: `pnpm vitest run` 2704 passed, `pnpm run typecheck` ok, `pnpm run build` ok, `manage.py test core` 854 OK
