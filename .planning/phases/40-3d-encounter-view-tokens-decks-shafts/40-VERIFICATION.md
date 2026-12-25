---
phase: 40-3d-encounter-view-tokens-decks-shafts
verified: 2026-12-15T21:28:06Z
status: passed
score: 5/5 (SC4 target-deck-name clause passed by override) roadmap success criteria verified (1 failed: target deck name on shaft stubs; 0 present-but-behavior-unverified)
covered_files:
  - ".planning/PARITY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-01-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-01-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-02-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-02-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-03-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-03-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-04-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-04-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-05-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-05-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-06-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-06-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-07-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-07-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-08-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-08-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-09-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-09-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-10-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-10-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-11-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-11-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-12-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-12-SUMMARY.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-13-PLAN.md"
  - ".planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-13-SUMMARY.md"
  - "codemaps/frontend.md"
  - "core/encounter_state.py"
  - "core/tests/test_token_guard.py"
  - "core/token_guard.py"
  - "core/views/encounter.py"
  - "core/views/helpers.py"
  - "docs/schemas/schema-encounters.md"
  - "src/components/domain/encounter/EncounterView.tsx"
  - "src/components/domain/encounter/renderer/ShaftLayer.tsx"
  - "src/components/domain/encounter/renderer/mapColors.ts"
  - "src/components/domain/encounter/tokenConstants.ts"
  - "src/components/domain/encounter/tokenMoveState.ts"
  - "src/components/domain/ship3d/EncounterHologram.tsx"
  - "src/components/domain/ship3d/camera/CameraRig.tsx"
  - "src/components/domain/ship3d/camera/dragLock.ts"
  - "src/components/domain/ship3d/camera/poseStore.ts"
  - "src/components/domain/ship3d/camera/usePoseRestore.ts"
  - "src/components/domain/ship3d/scene/DeckFadeDriver.tsx"
  - "src/components/domain/ship3d/scene/ShaftStubLayer.tsx"
  - "src/components/domain/ship3d/scene/deckCrossfade.ts"
  - "src/components/domain/ship3d/scene/fadeMaterials.ts"
  - "src/components/domain/ship3d/scene/overlayContent.ts"
  - "src/components/domain/ship3d/scene/shaftAnchors.ts"
  - "src/components/domain/ship3d/scene/shaftInput.ts"
  - "src/components/domain/ship3d/scene/shaftStubContent.ts"
  - "src/components/domain/ship3d/scene/shaftStubs.ts"
  - "src/components/domain/ship3d/scene/useDeckFade.ts"
  - "src/components/domain/ship3d/tokens/TokenDragLayer.tsx"
  - "src/components/domain/ship3d/tokens/TokenInitialLayer.tsx"
  - "src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx"
  - "src/components/domain/ship3d/tokens/TokenSceneLayer.tsx"
  - "src/components/domain/ship3d/tokens/tokenCard.ts"
  - "src/components/domain/ship3d/tokens/tokenContent.ts"
  - "src/components/domain/ship3d/tokens/tokenDrag.ts"
  - "src/components/domain/ship3d/tokens/tokenDrop.ts"
  - "src/components/domain/ship3d/tokens/tokenPlacement.ts"
  - "src/components/domain/ship3d/ui/ScenePicker.tsx"
  - "src/components/domain/ship3d/ui/TokenCard.tsx"
  - "src/components/gm/views/EncounterView.tsx"
  - "src/entries/SharedConsole.tsx"
covered_digest: "v4:sha256:a99d20720521bb8217ff1a7bda0bfb8e8474264519f665827fb83d7f30e7a8ca"
behavior_unverified: 0
overrides_applied: 1
overrides:
  - must_have: "Ladder and elevator shafts appear as shaft markers on the active deck (a stub with an up or down marker and the target deck name)"
    reason: "UAT 2026-12-10 redesign removed the target deck label (commit d1ed4c0). The deck is reached by a GM tap on the stub, and the column reach shows up or down. Intentional, PARITY row 39."
    accepted_by: "Gabe Johnson"
    accepted_at: "2026-12-15T00:00:00Z"
re_verification:
  previous_status: human_needed
  previous_score: 5/6
  gaps_closed:
    - "Players see each move live on every display (ROADMAP SC1 live half): UAT test 9 passed 2026-12-15 (GM move appears on a second player display without reload)"
    - "Token card scrollbar corner and highlighted strip (G-40-4): fixed in 0793036 and 8c4ed17, UAT test 4 re-test passed 2026-12-15"
    - "Browser-only checks (PARITY 33 to 36, 39 to 41, WebGL/touch, AR-40-02 is_staff on icarium): recorded as passed in 40-UAT.md, 10/10"
  gaps_remaining:
    - "ROADMAP SC4 and VIEW-06 target-deck-name clause on shaft stubs"
  regressions:
    - "Shaft stub target deck name: the 2026-12-10 report passed SC4 without checking the label. Commit d1ed4c0 (2026-12-10, after that report) removed the label, and the stale report did not catch it."
gaps:
  - truth: "Ladder and elevator shafts appear as shaft markers on the active deck (a stub with an up or down marker and the target deck name), and a player sees only what the fog-aware payload reveals (ROADMAP Phase 40 SC4; REQUIREMENTS VIEW-06)"
    status: failed
    reason: "The shipped stubs carry no target deck name. Commit d1ed4c0 removed the deck-name label after UAT, and 8a3efa8 removed the direction arrow and dashed box. PARITY row 39 records this as a redesign. The stub code states there are no text labels. ROADMAP SC4 and REQUIREMENTS VIEW-06 still require the target deck name, so the contract and the build disagree. The fog-aware and GM-jump parts of the truth still hold. The redesign looks intentional, so the fix is either an accepted override or an amended contract (see Gaps Summary)."
    artifacts:
      - path: "src/components/domain/ship3d/scene/shaftStubs.ts"
        issue: "Plan 40-04 artifact check fails: exports stubLabel and STUB_NAME_MAX_CHARS are missing (removed by d1ed4c0). The module header still says 'with the target deck name' and is stale."
      - path: "src/components/domain/ship3d/scene/ShaftStubLayer.tsx"
        issue: "Header states 'There are no text labels (UAT 2026-12-10)'. No target deck name is rendered."
    missing:
      - "Either record an override (see Gaps Summary) so the clause is PASSED (override), or amend ROADMAP SC4 and REQUIREMENTS VIEW-06 to the icon, reach and GM-jump design. Then re-verify."
      - "Update the stale 'target deck name' wording in the shaftStubs.ts header and the 40-04 artifact contract (stubLabel, STUB_NAME_MAX_CHARS) so the plan and the module agree."
---

# Phase 40: 3D Encounter View (Tokens, Decks, Shafts) Verification Report

**Phase Goal:** The 3D encounter view is complete: the GM places and moves tokens, switches decks with a crossfade of the selected deck only (no ghost decks), shaft markers on the active deck show where ladders and elevators lead, and a reconnecting player display returns to the same state.
**Verified:** 2026-12-15T21:28:06Z
**Status:** passed (SC4 clause accepted by override, Gabe Johnson, 2026-12-15)
**Re-verification:** Yes. The 2026-12-10 report (human_needed, 5/6) is stale. Covered source changed after it ran (7 commits, 2026-12-10 16:39 to 2026-12-15 11:18 CST). This report regenerates it.

## Verdict

Four of five roadmap success criteria are VERIFIED. Each has code, passing tests, and a recorded UAT pass. The fifth, SC4 (shaft markers show the target deck name), is FAILED. The post-UAT redesign removed the target-deck label, and the contract still requires it. The status is `gaps_found` because of that one clause. The status moves to `passed` when the user either records an override for it or amends SC4 and VIEW-06 to the redesigned design. Nothing else is blocking. Human UAT (10/10) covers every browser-only check, so no human items remain open. Four advisory items are recorded below. The most important is the stale PARITY `pending` markers, which the UAT has now settled.

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|---|---|---|
| 1 | GM can place, select and move tokens in 3D and players see each move live (TOKN-08) | VERIFIED | Server guard: `core/token_guard.py` and `core/views/encounter.py` (no core commits since the 2026-12-10 pass). `core/tests/test_token_guard.py` ran 14 tests, OK. Drop and drag rules: `tokenDrop.test.ts` 16, `tokenDrag.test.ts` 22 pass. Live half: UAT test 9 (GM move appears on a second player display without reload) and UAT test 2 (placement round trip on two displays) passed on 2026-12-15. |
| 2 | Token status indicators and token popup work in 3D (TOKN-09) | VERIFIED | `tokenCard.test.ts` 9, `TokenCard.test.tsx` 14 pass. Glyph and content suites pass. UAT tests 3 (glyphs on a real canvas) and 4 (card legibility) passed. G-40-4 resolved. |
| 3 | Deck crossfade keeps camera pose, draws only the selected deck, no ghost decks; players follow (VIEW-07) | VERIFIED | `deckCrossfade.test.ts` 8 pass (switch during fade drops the outgoing deck; never more than two decks; reduced motion cuts). `EncounterHologram.tsx` `sharedKey` is mode and yaw only. UAT test 6 (crossfade) and UAT test 5 (GM stub tap switches every display) passed. |
| 4 | Shaft markers on the active deck show where ladders and elevators lead, a stub with an up or down marker and the target deck name; a player sees only what the fog-aware payload reveals (VIEW-06) | FAILED | Fog and GM jump hold: `shaftInput.ts` and `shaftStubs.ts` take no `hidden_shaft_stops`, a room-less stop gets no player stub, and the GM jump goes through `onDeckJump` (UAT test 5 passed). The target-deck-name clause does not hold: no deck name is rendered (see gaps). Plan 40-04's artifact check also fails on the removed exports. |
| 5 | A player display that reloads or reconnects comes back to the same deck, camera mode and reveal state (VIEW-09) | VERIFIED | `poseStore.test.ts` 25 and `usePoseRestore.test.tsx` 8 pass. `usePoseRestore` is wired in `CameraRig.tsx`. UAT test 7 (reload and reconnect) passed. |

**Score:** 4/5 success criteria verified; 1 failed (SC4, target deck name clause); 0 present-but-behavior-unverified.

### Plan Must-Haves (per plan)

| Plan | Scope | Status | Note |
|---|---|---|---|
| 40-01 | Server token guard (TOKN-08) | VERIFIED | Artifacts 4/4 and key links 2/2 pass now. Core unchanged since the 2026-12-10 pass. |
| 40-02 | Constants, visibility, glyph specs (TOKN-08, TOKN-09) | VERIFIED | Artifacts 3/3, links 1/1. |
| 40-03 | Drop rules, drag state machine, placement (TOKN-08) | VERIFIED | Artifacts 4/4, links 1/1. |
| 40-04 | Shaft stub derivation (VIEW-06) | FAILED | Artifact check: `shaftStubs.ts` missing exports `stubLabel` and `STUB_NAME_MAX_CHARS` (removed by d1ed4c0). Same root cause as SC4. Links 1/1. |
| 40-05 | Crossfade state, fade materials, pose codec (VIEW-07, VIEW-09) | VERIFIED | Artifacts 3/3, links 1/1. `fadeMaterials.ts` changed since, and its suite was not re-run individually in this pass; the full vitest run reported green. |
| 40-06 | Token content, fade, images (TOKN-08, TOKN-09) | VERIFIED | Artifacts 5/5, links 1/1. |
| 40-07 | Card model, selection store (TOKN-08, TOKN-09) | VERIFIED | Artifacts 3/3, links 1/1. `TokenCard.tsx` changed (see G-40-4 below). |
| 40-08 | Drag lock, picker priority, drag layer (TOKN-08) | VERIFIED | Artifacts 3/3, links 2/2. `ScenePicker.tsx` changed (14cc643, 3666b27); `ScenePicker.test.tsx` passes via the full run. |
| 40-09 | Optimistic move and revert, surface callbacks (TOKN-08) | VERIFIED | Artifacts 2/2, links 1/1. `tokenMoveState.test.ts` 4 and `EncounterView.locationChange.test.tsx` 24 pass. W5 carried forward. |
| 40-10 | Card wiring, armed placement, initial letters (TOKN-08, TOKN-09) | VERIFIED with W6 | Artifacts 3/3, links 1/1. `TokenPlacementLayer.test.tsx` 11 pass. W6 still open (see warnings). |
| 40-11 | Shaft stub layer, GM jump (VIEW-06) | VERIFIED | Artifacts 2/2, links 1/1. `ShaftStubLayer.test.tsx` 4 pass. |
| 40-12 | Camera kept on deck switch, two-deck fade, pose restore (VIEW-07, VIEW-09) | VERIFIED | Artifacts 3/3, links 1/1. `usePoseRestore.test.tsx` 8 pass. |
| 40-13 | Draw budget, PARITY, codemap (all) | VERIFIED with noted mismatch | Artifacts 2/2, links 1/1. `drawBudgetPhase40.test.ts` 11 pass. Plan truth says stub ceiling 3; the builder and the test both use 2, which is stricter and passes. Info only. |

Prohibitions (plan 13, `backstop` tier) checked directly: no PARITY row is `done` without a named test or recorded browser check. Rows 37, 38 and 42 are `done` and their tests pass; rows 33 to 36, 39 to 41 are still `pending` (see advisory A1). Ghost decks are excluded (`deckCrossfade` tests pass; PARITY row 30 carries the 'deviation-accepted' record, 12 matches in the file).

### Required Artifacts

Mechanical check (`verify.artifacts`) across all 13 plans: 38 of 39 declared artifacts pass. The one failure is `shaftStubs.ts` in plan 40-04 (missing `stubLabel`, `STUB_NAME_MAX_CHARS`). Every other artifact exists, is substantive, and is wired.

### Key Link Verification

Mechanical check (`verify.key-links`) across all 13 plans: all declared links verified (all_verified true in every plan). Notable manual links:

| From | To | Status | Details |
|---|---|---|---|
| `EncounterHologram.tsx` | `ShaftStubLayer` / `TokenSceneLayer` / `TokenDragLayer` | WIRED | Mounted at L413 and L432 and in the drag path. |
| `EncounterHologram.tsx` | `shaftAnchors.ts` | WIRED | Imported (new module, not in the 2026-12-10 covered list). |
| `CameraRig.tsx` | `usePoseRestore`, `dragLock` | WIRED | L40 and L102. |
| `gm/views/EncounterView.tsx` | deck jump | WIRED | `onDeckJump` only while the bundle is current (carried from the 2026-12-10 pass; the file changed once since). |

### Data-Flow Trace (Level 4)

Carried from the 2026-12-10 pass. Token, shaft stub and deck-fade sources still read real state (`encounter_tokens_by_location`, `shaft_continuations`, `adjacent_decks`, `deck_hulls`, the previous render). No new dynamic-data path was added since, other than the stub reach change, which does not alter the data source.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Server guard: 403, 409, 404, GM and player rules | `.venv/bin/python manage.py test core.tests.test_token_guard` | Ran 14 tests, OK | PASS |
| Named phase 40 suites: move revert, crossfade, drag lock, pose restore, drop and drag rules, card, stubs, placement, draw budget | `pnpm exec vitest run` on 14 files | 14 files, 180 tests passed | PASS |
| Full vitest run (orchestrator-reported) | Not re-run here | 138 files, 2702 tests green | PASS (reported) |

### Probe Execution

Not applicable. Phase 40 declares no probe scripts.

### Requirements Coverage

Every requirement ID declared in PLAN frontmatter is accounted for. Union across plans 01 to 13: TOKN-08, TOKN-09, VIEW-06, VIEW-07, VIEW-09. The same five are mapped to Phase 40 in REQUIREMENTS.md traceability (lines 126 to 131). None is orphaned.

| Requirement | Source Plans | Description | Status | Evidence |
|---|---|---|---|---|
| TOKN-08 | 01, 02, 03, 06, 07, 08, 09, 10, 13 | GM places, selects and moves tokens; players see moves live | SATISFIED | Server guard tests, drop and drag suites, UAT tests 1, 2, 9 passed. |
| TOKN-09 | 02, 06, 07, 10, 13 | Token status indicators and popup work in 3D | SATISFIED | Glyph, card and content suites pass. UAT tests 3, 4 passed. G-40-4 resolved. |
| VIEW-06 | 04, 11, 13 | Shaft markers on the active deck, fog-aware for players | BLOCKED | Fog-aware reveal, GM jump and stub derivation pass (UAT test 5). The target-deck-name clause in the requirement text is not met (see SC4 and gaps). REQUIREMENTS.md still shows it as complete. |
| VIEW-07 | 05, 12, 13 | Deck crossfade, camera kept, no ghost decks | SATISFIED | `deckCrossfade` and `useDeckFade` suites pass. UAT test 6 passed. |
| VIEW-09 | 05, 12, 13 | Reconnect returns to the same deck, camera mode and reveal state | SATISFIED | Pose codec and restore suites pass. UAT test 7 passed. |

### Anti-Patterns Found

Debt-marker gate (TBD, FIXME, XXX in phase 40 source and test files changed since 2026-12-09): none found. Passes.

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| `src/components/domain/ship3d/scene/shaftStubs.ts` | header | Stale comment: "with the target deck name" | WARNING | Contradicts the shipped design. Part of the gap. |
| `core/views/encounter.py` | 207-226, 248-257 | W1: `isinstance(x, int)` accepts `bool`, so `{"x": true}` is stored. Not re-read in this pass; core unchanged since 2026-12-10. | WARNING | Integrity. Not a must-have text failure. |
| `core/views/encounter.py` | 231-233, 262-276 with `core/encounter_state.py` | W2: occupancy check is read-then-write; `move_token` and `place_token` use plain `_sync`. Two overlapping requests to one cell can both succeed. | WARNING (decision needed) | Breaks D-20 under concurrent requests only. See the decision note below. |
| `core/views/encounter.py` | 379-380 | W3: `api_encounter_token_images` has `@csrf_exempt` and no `gm_only`. Anonymous callers list crew and NPC names and portraits. Pre-existing. | WARNING (security, pre-existing) | Outside the phase must-haves. Fix: add `@gm_only`. |
| `core/views/encounter.py` | 425 | W4: loose-file portraits return `campaign/...` with no `/data/` prefix, so `isSafeTokenImageUrl` refuses them. | WARNING | Image loss only. |
| `SharedConsole.tsx`, `gm/views/EncounterView.tsx` | n/a | W5: `tokenMoveInFlight` is one boolean; overlapping moves can clear it early. | WARNING | Snap-back and staleness under overlapping drags. Carried forward. |
| `src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx` | 123-129 | W6: `onDisarm()` runs after `onPlace` on the commit verdict, before the server answers. A server refusal still disarms. The UAT asked for this decision (test 2 passed) but the decision is not recorded in PARITY row 34. | WARNING (product decision) | The GM loses the armed template after a server refusal. |
| `src/components/domain/ship3d/scene/*` (DOM labels) | n/a | W7: room labels and token initials do not fade with the crossfade. Recorded in PARITY row 40. | WARNING (cosmetic, documented) | Labels pop during the 400 ms fade. |
| `src/components/domain/ship3d/ui/TokenCard.tsx` | 159 | G-40-4 fix removed the scroll container instead of the suggested `overflowX:'hidden'`. The regression test the gap asked for (asserting no scroll container or hidden overflow) is absent from `TokenCard.test.tsx`. | INFO | The fix holds (UAT test 4 re-test passed). Nothing guards it from regressing. |
| `src/components/domain/ship3d/EncounterHologram.tsx` and four other files | several | Review IN-01: nine `eslint-disable react-hooks/exhaustive-deps` suppressions with no per-line justification (quick-depth review, 0 critical, 0 warning, 1 info). | INFO | Stale-closure risk not assessed at quick depth. |
| `core/views/encounter.py` | 190-193, 283-285, 309-311, 340-342 | IN-04: `csrf_exempt` on token writes that depend on the session cookie. | INFO | Not exploitable with `SameSite=Lax`. |
| `src/components/gm/TokenPalette.tsx` | 130-132, 287 | IN-01 (2026-12-10 review): palette identity ignores `imageUrl`. | INFO | Tile highlight for same-name tokens. |
| `src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx` | 129 | IN-02 (2026-12-10 review): the `refused` branch cannot reach `onDisarm` as written. | INFO | Dead branch. |

**Decision for the user (W2).** The must-have "answers HTTP 409 for every caller" is verified for every sequential request. It is not guaranteed under two simultaneous requests to one cell. The fix is small: run the occupancy test inside `_sync_fn`, as rotation already does, and map the conflict to 409. Not changed by this verifier, because the phase goal (single GM, a few devices) does not depend on the race.

**Decision for the user (W6).** Should a server-refused placement keep the template armed? UAT test 2 passed, but the decision itself was not written into PARITY row 34. Record it there.

### Gaps Summary

**Gap 1 (BLOCKER): target deck name on shaft stubs (SC4, VIEW-06).** This is a deliberate post-UAT redesign, not a regression in the build. Commit d1ed4c0 removed the label, 8a3efa8 removed the arrow and dashed box, and PARITY row 39 records the change. The contract text was not updated. Two ways to close it:

1. Accept the redesign as an override. Add this to this file's frontmatter, with the real values filled in:

```yaml
overrides:
  - must_have: "Ladder and elevator shafts appear as shaft markers on the active deck (a stub with an up or down marker and the target deck name)"
    reason: "UAT 2026-12-10 redesign removed the target deck label (commit d1ed4c0). The deck is reached by a GM tap on the stub, and the column reach shows up or down. Intentional, PARITY row 39."
    accepted_by: "{name}"
    accepted_at: "{ISO timestamp}"
```

   Then re-run verification. The truth becomes PASSED (override), and the status moves to `passed`.

2. Amend ROADMAP SC4 and REQUIREMENTS VIEW-06 to the icon, reach and GM-jump design, and fix the stale wording in `shaftStubs.ts` and the 40-04 artifact contract. Then re-verify.

The verifier does not accept the override itself, since that decision belongs to the user. Note that the arrow was also removed, so the user should confirm that the column reach alone counts as the "up or down marker".

**Not gaps, but to act on:**

- **A1 (advisory): PARITY rows still say `pending`.** Rows 33 to 36 and 39 to 41 are still `pending`, although UAT tests 1 to 7 and 9 passed on 2026-12-15 and recorded those browser checks. The PARITY rule allows `done` once a recorded browser check exists. Flip them, and cite 40-UAT.md. ROADMAP's Phase 40 checkbox is still `[ ]`. Neither was changed by this verifier.
- **A2 (advisory): UAT test 5 wording.** Its expected text still says "labels readable", which describes the pre-redesign build. The test passed against the label-free build, so the expected wording should be corrected.
- **A3 (advisory): stub ceiling.** Plan 13 truth says a stub ceiling of 3. The builder and the test use 2. Update the plan text or leave it. The truth still holds.
- **A4 (advisory): G-40-4 regression test.** Add the test that the gap asked for, or a test that the card root has no scroll container.

Deferred items (Step 9b): none. No later phase in the roadmap names the shaft deck label or the target-deck clause.

---

_Verified: 2026-12-15T21:28:06Z_
_Verifier: Claude (gsd-verifier)_
