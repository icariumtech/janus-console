---
phase: 40-3d-encounter-view-tokens-decks-shafts
verified: 2026-12-10T04:48:13Z
status: human_needed
score: 5/6 must-haves verified (1 present but behavior unverified, 0 failed)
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
  - "core/encounter_state.py"
  - "core/tests/test_token_guard.py"
  - "core/token_guard.py"
  - "core/views/encounter.py"
  - "core/views/helpers.py"
  - "docs/schemas/schema-encounters.md"
  - "src/components/domain/encounter/EncounterView.tsx"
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
  - "src/components/domain/ship3d/scene/shaftInput.ts"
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
  - "src/components/gm/views/EncounterView.tsx"
  - "src/entries/SharedConsole.tsx"
covered_digest: "v4:sha256:1a213cc594255df4b3d410d6c273d9808937e165ca65f551ab134c28ec887250"
behavior_unverified: 1
overrides_applied: 0
behavior_unverified_items:
  - truth: "Players see each token move live on every player display (ROADMAP SC1, TOKN-08)"
    test: "On the GM console, drag a player token into a revealed room while a second player display (separate browser session) is open. Do not reload the second display."
    expected: "The token appears at the new cell on the second display after the SSE update. A refused move (occupied cell, or a player move into a hidden room) snaps back on the GM console and never appears on the player display."
    why_human: "The SSE push and cross-display rendering are runtime behaviour across two live sessions. The Vitest suites cover the reducers and components in jsdom, not two connected displays."
human_verification:
  - test: "Token drag on the GM console, mouse and touch (PARITY row 33)"
    expected: "Pressing a token and moving 5 px starts the drag. The camera does not move during the drag. The disc snaps to the grid cell. A drop outside every room or on an occupied cell slides back over about 200 ms."
    why_human: "Whether camera-controls stays still for every touch and mouse input needs a real browser. jsdom has no WebGL or pointer capture."
  - test: "Token placement round trip and the disarm rule (PARITY row 34)"
    expected: "Tap a palette template to arm it, tap a free room cell, and the token appears on a second display. Then decide the open question in WARNING W6: when the server refuses a placement, should the template stay armed? Record the decision on PARITY row 34."
    why_human: "The round trip needs two live displays. The disarm rule is a product decision that the code and plan 09 disagree on."
  - test: "Status glyphs and token discs on a real canvas (PARITY rows 35, 36; plan 07 font note)"
    expected: "WOUNDED (dot top-right), DEAD (X centred), STUNNED (bolt top-left) and PANICKED (dashed teal ring) are distinct shapes. None renders as a box glyph in Cascadia Code or the fallback font. Discs stay readable near the 80 degree orbit limit."
    why_human: "Glyph coverage and shader output on a real canvas are visual judgements."
  - test: "Token popup card (PARITY row 35)"
    expected: "The card shows the name at 16 px bold, the type, one line per status, and 44 px status and remove rows on the GM console. REMOVE needs a second tap within 3 s. A player's card is read-only."
    why_human: "Legibility and touch target size are visual judgements in a browser."
  - test: "Shaft stubs and the GM deck jump (PARITY row 39)"
    expected: "A GM tap on a stub switches the deck through the same control as the deck dropdown, and the player display follows. A player tap does nothing. Stub labels are readable and never overlap."
    why_human: "The cross-display follow and the label legibility need a live session and a real canvas."
  - test: "Deck crossfade (PARITY row 40; VIEW-07)"
    expected: "A deck switch fades the old deck out over about 400 ms while the new one fades in. The camera does not move. Reduced motion gives an instant cut. The DOM labels pop in and out during the fade, a known deviation recorded as W7."
    why_human: "Fade smoothness and frame behaviour are device properties."
  - test: "Reload and reconnect of a player display mid-session (PARITY row 41; VIEW-09)"
    expected: "Reloading a player display returns it to the same deck, camera mode, rotation and reveal state. The local pose is restored only when the slug, projection, rotation and deck still match. A new tab shows the shared pose."
    why_human: "A live reload needs a real SSE session."
  - test: "WebGL and touch on the GM console with tokens loaded (VALIDATION manual item)"
    expected: "With tokens, glyphs, shaft stubs and a deck switch on screen, the GM console keeps a stable WebGL context and stays responsive on a touch-capable device. This applies to the GM console only, not /terminal/."
    why_human: "Device-specific WebGL behaviour cannot be checked in jsdom."
  - test: "Live deploy check for the GM staff flag (plan 40-01, AR-40-02)"
    expected: "On icarium (ssh gjohnson@icarium, data in /opt/stacks/janus), every live GM account has is_staff=True. Command: python manage.py shell -c \"from django.contrib.auth import get_user_model as g; print([(u.username, u.is_staff) for u in g().objects.all()])\". A GM account without the flag gets 403 on every token write."
    why_human: "The live database is not reachable from the verifier. A GM account without the flag would lose all token writes."
---

# Phase 40: 3D Encounter View (Tokens, Decks, Shafts) Verification Report

**Phase Goal:** The 3D encounter view is complete: the GM places and moves tokens, switches decks with a crossfade of the selected deck only (no ghost decks), shaft markers on the active deck show where ladders and elevators lead, and a reconnecting player display returns to the same state.
**Verified:** 2026-12-10T04:48:13Z
**Status:** human_needed
**Re-verification:** No (initial verification; no prior VERIFICATION.md existed)

## Verdict

No must-have truth failed, no artifact is missing or a stub, every key link is wired, and no debt marker blocks. Every roadmap success criterion has code and passing tests behind it. The status is `human_needed` because the browser-only checks listed under Human Verification have not been recorded, and because PARITY rows 33 to 36, 39 to 41 are pending by design. Five code-review warnings and one open product decision (W6) are recorded below. None of them is a FAILED truth. W1 (concurrent move race) becomes a FAILED truth, and the status becomes `gaps_found`, if "answers 409 for every caller" is read as covering concurrent requests. That reading is the user's decision.

## Goal Achievement

### Observable Truths (Roadmap Success Criteria)

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|---|---|---|
| 1 | GM can place, select and move tokens in 3D (TOKN-08) | VERIFIED | Server guard in `core/token_guard.py` and `core/views/encounter.py`; `core/tests/test_token_guard.py` 14 tests OK. Drag and drop rules: `tokenDrop.test.ts` 16, `tokenDrag.test.ts` 22, `TokenDragLayer.test.tsx` 18, `TokenPlacementLayer.test.tsx` 11 all pass. GM surface wired in `gm/views/EncounterView.tsx` L499-506 through the mutation gate. |
| 2 | Players see each move live (TOKN-08) | PRESENT_BEHAVIOR_UNVERIFIED | The player path exists: `SharedConsole.tsx` L367-368 takes `encounter_tokens` from SSE unless a move is in flight, and the player surface gets `{tokens, onMove}` only (`encounter/EncounterView.tsx` L206-211). The live cross-display round trip is not exercised by any test. See behavior_unverified_items. |
| 3 | Token status indicators and token popup work in 3D (TOKN-09) | VERIFIED | `tokenGlyphs.test.ts`, `tokenGlyphContent.test.ts`, `tokenContent.test.ts` 23, `tokenCard.test.ts` 9, `TokenCard.test.tsx` 14, `EncounterOverlayUi.test.tsx` all pass. Visual read on a canvas is a human item (PARITY 35, 36). |
| 4 | Deck crossfade keeps camera pose, draws only the selected deck, no ghost decks; players follow (VIEW-07) | VERIFIED | `deckCrossfade.test.ts` 8 (switch during fade drops the outgoing deck, never more than two decks, reduced motion cut), `useDeckFade.test.tsx` 8, `fadeMaterials.test.ts` 9 all pass. `EncounterHologram.tsx` L956 `sharedKey={`${mode}|${yawDeg}`}` excludes deckId, so the camera does not move on a deck switch. `DeckFadeDriver` mounted at L688. Smoothness is a human item (PARITY 40). |
| 5 | Shaft markers on the active deck; player sees only what the fog-aware payload reveals (VIEW-06) | VERIFIED | `shaftStubs.test.ts` 27, `shaftStubContent.test.ts` 14, `ShaftStubLayer.test.tsx` 5, `shaftInput.test.ts` pass. `shaftStubs.ts` and `shaftInput.ts` contain no read of `hidden_shaft_stops`, and a room-less stop gets no player stub. GM jump goes through `onDeckJump` (`EncounterHologram.tsx` L322-338), passed only while the bundle is current (`gm/views/EncounterView.tsx` L572). |
| 6 | Reconnecting player display returns to the same deck, camera mode and reveal state (VIEW-09) | VERIFIED | `poseStore.test.ts` 25 (codec, malformed and mismatched entries, storage that throws), `usePoseRestore.test.tsx` 8 (restore on match once, no save on mount, clear) pass. `usePoseRestore` is wired in `CameraRig.tsx` L217. A live reconnect is a human item (PARITY 41). |

**Score:** 5/6 truths verified; 1 present but behavior unverified (truth 2); 0 failed.

### Plan Must-Haves (per plan, grouped)

Every plan's truths were checked against the artifacts, the wiring and the named tests above. A plan-level status is given here. The prohibitions were checked directly where they are grep-able.

| Plan | Scope | Status | Note |
|---|---|---|---|
| 40-01 | Server token guard (TOKN-08) | VERIFIED | `is_gm_request` is authenticated AND `is_staff`. Move order: 404, then player refusal (403), then occupancy (409). Place, remove, status and clear are `gm_only`. Docs state the 403 and 409 answers (`schema-encounters.md` L540-551). Prohibition "server does not load geometry" holds: the guard imports only `is_room_hidden`. See W1 and W2. |
| 40-02 | Constants, visibility, glyph specs (TOKN-08, TOKN-09) | VERIFIED | `Token.tsx` and `TokenPopup.tsx` import `tokenConstants.ts`. `tokenVisibility.ts`, `tokenDrag.ts`, `tokenDrop.ts`, `deckCrossfade.ts` and `poseStore.ts` import no React, three or clock. |
| 40-03 | Drop rules, drag state machine, placement (TOKN-08) | VERIFIED | `resolveDrop` order and the 5 px threshold are covered by `tokenDrop.test.ts` and `tokenDrag.test.ts`. Prohibition "no HTML5 drag onto canvas" holds: no `dataTransfer`, `onDrop` or `dragover` in the 3D token path. |
| 40-04 | Shaft stub derivation (VIEW-06) | VERIFIED | `shaftStubs.ts` reuses `validateShafts` and `shaftKind`. `hidden_shaft_stops` is not an input. `overlayContent.ts` exports `isShaftStopPoi` and suppresses the decal (`overlayContent.test.ts`). |
| 40-05 | Crossfade state, fade materials, pose codec (VIEW-07, VIEW-09) | VERIFIED | `deckCrossfade.ts` L12 imports `easeInOutCubic` from `rotationTween`, with no copy. `CROSSFADE_MS = 400`. |
| 40-06 | Token content, fade, images (TOKN-08, TOKN-09) | VERIFIED | `TokenSceneLayer` is mounted from `EncounterHologram.tsx` L429 and L518. `isSafeTokenImageUrl` and `MAX_TOKEN_IMAGES = 8` are exported. See W4 for the loose-file URL. |
| 40-07 | Card model, selection store (TOKN-08, TOKN-09) | VERIFIED | `buildCardModel` and `pressRemove` are covered by `tokenCard.test.ts`. The player card has no controls (`TokenCard.test.tsx`). |
| 40-08 | Drag lock, picker priority, drag layer (TOKN-08) | VERIFIED | `CameraRig.tsx` L102-122 subscribes controls to `dragLock`. `dragLock.test.ts` 4 and `TokenDragLayer.test.tsx` cover the lock, Escape, pointer cancel, mode change, unmount and the player-only-own-token rule. |
| 40-09 | Optimistic move and revert, surface callbacks (TOKN-08) | VERIFIED with W5 | Player surface gets only `onMove` (verified in code). GM surface gets the place, move, remove and status callbacks through `mapMutationProps`. Revert path exists in both consoles. Overlapping-move behaviour is W5. |
| 40-10 | Card wiring, armed placement, initial letters (TOKN-08, TOKN-09) | VERIFIED with W6 | `TokenPlacementLayer.test.tsx` 11 and `TokenInitialLayer.test.tsx` 5 pass. `onDisarm` runs after `onPlace` whatever the server answers (W6). |
| 40-11 | Shaft stub layer, GM jump (VIEW-06) | VERIFIED | `ShaftStubLayer.test.tsx` 5 passes. Player has no jump: `jumpOn = viewer === 'gm' && onDeckJump !== undefined`. |
| 40-12 | Camera kept on deck switch, two-deck fade, pose restore (VIEW-07, VIEW-09) | VERIFIED | `useDeckFade.test.tsx` 8 and `usePoseRestore.test.tsx` 8 pass. `sharedKey` is mode and yaw only. |
| 40-13 | Draw budget, PARITY, codemap (all) | VERIFIED | `drawBudgetPhase40.test.ts` 11 passes (peak 112 of 150 per SUMMARY). PARITY rows 37, 38, 42 are `done` with named tests. Rows 33 to 36, 39 to 41 are `pending` because they need a browser, as the rule requires. Codemap `codemaps/frontend.md` lists the phase 40 modules. |

Prohibitions checked directly: the player surface never gets place, remove or status callbacks (VERIFIED); the server guard never reads geometry (VERIFIED); no ghost decks are drawn outside the 400 ms outgoing fade (VERIFIED by `deckCrossfade` and the budget test); the tokens, deck-fade, pose and drag modules contain no React, three or clock reads (VERIFIED by grep); no HTML5 drag enters the 3D path (VERIFIED by grep). The status of the `must_haves.prohibitions` items in PLAN frontmatter is `unresolved` in the source and is verified here by these checks.

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `core/token_guard.py` | Guard rules: `cell_occupied`, `player_move_refusal`, `is_gm_request` | VERIFIED | All three exported; used by `encounter.py` and `helpers.py`. |
| `core/views/helpers.py` | `gm_only` decorator | VERIFIED | `def gm_only` at L29, returns 403 JSON. |
| `core/tests/test_token_guard.py` | HTTP guard tests | VERIFIED | 14 tests, all pass. |
| `core/tests/gm_client.py` | Staff GM client | VERIFIED | Present; used by the guard tests. |
| `tokenConstants.ts` | Shared colours and status list | VERIFIED | Imported by `Token.tsx` L11 and `TokenPopup.tsx` L10. |
| `tokenVisibility.ts` | Fog rule and content key | VERIFIED | `tokenVisibleTo`, `visibleTokens`, `tokenContentKey` exported; purity checked. |
| `tokenDrop.ts`, `tokenDrag.ts`, `tokenPlacement.ts`, `tokenSurface.ts` | Drop, drag, placement, surface contract | VERIFIED | All exports present. |
| `shaftStubs.ts`, `shaftStubContent.ts`, `overlayContent.ts`, `shaftInput.ts`, `ShaftStubLayer.tsx` | Shaft stubs and their inputs | VERIFIED | All exports present; `isShaftStopPoi` present. |
| `deckCrossfade.ts`, `fadeMaterials.ts`, `poseStore.ts` | Crossfade, fade, pose codec | VERIFIED | `CROSSFADE_MS`, `switchDeck`, `tickDeckFade`, `applyFade`, `savePose`, `loadPose`, `clearPose` exported. |
| `usePoseRestore.ts`, `useDeckFade.ts`, `DeckFadeDriver.tsx` | Restore hook, fade hook, driver | VERIFIED | Mounted from `CameraRig.tsx` and `EncounterHologram.tsx`. |
| `tokenContent.ts`, `TokenSceneLayer.tsx`, `tokenFade.ts`, `tokenGlyphContent.ts`, `tokenImages.ts` | Token 3D content | VERIFIED | `buildTokenContent`, `createTokenFade`, `buildGlyphContent`, `isSafeTokenImageUrl`, `MAX_TOKEN_IMAGES` exported. |
| `dragLock.ts`, `TokenDragLayer.tsx`, `ScenePicker.tsx` | Drag lock, drag adapter, picker | VERIFIED | `createDragLock` exported; picker `onTokenPress` present. |
| `TokenCard.tsx`, `tokenCard.ts`, `selectionStore.ts` | Token card and selection | VERIFIED | `buildCardModel`, `pressRemove` exported. The plan path `ui/tokenCard.ts` does not exist. The model lives at `tokens/tokenCard.ts`, which is the path that was checked. |
| `tokenMoveState.ts` | Optimistic move helpers | VERIFIED | `applyTokenMove`, `revertTokenMove` exported; used by both consoles. |
| `drawBudgetPhase40.test.ts`, `drawBudget.ts` | Draw-call budget | VERIFIED | `DRAW_CALL_BUDGET = 150`, `countDrawCalls` exported; 11 tests pass. |
| `.planning/PARITY.md` | Phase 40 rows | VERIFIED | Rows 33 to 42 present. |

### Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| `core/views/encounter.py` | `core/token_guard.py` | move and place call the guard before `enc.move_token` and `enc.place_token` | WIRED | Import present; order checked in code. |
| `core/views/helpers.py` | `core/token_guard.py` | `gm_only` calls `is_gm_request` | WIRED | Single definition of the GM role. |
| `Ship3DView.tsx` | `TokenSceneLayer.tsx` | `encounter.tokens` through `EncounterHologram` | WIRED | `Ship3DView.tsx` L200 passes `tokens`; `EncounterHologram` L429 and L518 mount the layer. |
| `EncounterHologram.tsx` | `CameraRig.tsx` | `sharedKey` is mode and yaw; `dragLock` passed | WIRED | L956-958. |
| `TokenDragLayer.tsx` | `tokenDrop.ts` | `resolveDrop` on every move and release | WIRED | Import present; the verdict is shared with the placement layer. |
| `gm/views/EncounterView.tsx` | `Ship3DView.tsx` | `tokens: tokenSurface` built from `shownMapInputs.encounterTokens` and `mapMutationProps` | WIRED | L499-506 and L604. |
| `EncounterHologram.tsx` / `gm/views/EncounterView.tsx` | `handleDeckSelect` | `shafts.onDeckJump` only while the bundle is current | WIRED | `gm/views/EncounterView.tsx` L564-573. |
| `Token.tsx`, `TokenPopup.tsx` | `tokenConstants.ts` | imports the shared colours and statuses | WIRED | L11 and L10. |
| `SharedConsole.tsx` | live token state | SSE `encounter_tokens` sets state unless a move is in flight | WIRED (runtime unproven) | L367-368. See W5 and behavior_unverified_items. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|---|---|---|---|---|
| `TokenSceneLayer` | `tokens` | Server `encounter_tokens` (SSE on player; `activeView.encounter_tokens` on GM) | Yes, from server state store `encounter_tokens_by_location` | FLOWING |
| `ShaftStubLayer` | stub set | `playerShaftInput` / `gmShaftInput` from location payload | Yes, from `shaft_continuations`, `adjacent_decks`, `deck_hulls` | FLOWING |
| `DeckFadeDriver` | outgoing deck | `useDeckFade` snapshot of the previous render | Yes, from the real previous render | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Server guard: 403, 409, 404, GM and player rules | `SECRET_KEY=... .venv/bin/python manage.py test core.tests.test_token_guard` | Ran 14 tests, OK | PASS |
| Phase 40 frontend behaviour (21 files) | `pnpm vitest run` on the drag, drop, card, fade, pose, shaft, budget and visibility suites | 21 files, 308 tests passed | PASS |
| Full suite, typecheck, build, Django core tests | Run by the orchestrator (plan 13 gate and the vitest rerun) | Reported green: vitest 138 files / 2704 tests, `manage.py test core` 854 OK | PASS (orchestrator-reported, not rerun here) |

### Probe Execution

Not applicable. Phase 40 declares no probe scripts.

### Requirements Coverage

Every requirement ID declared in PLAN frontmatter is accounted for. The union across plans 01 to 13 is {TOKN-08, TOKN-09, VIEW-06, VIEW-07, VIEW-09}. The same five IDs are mapped to Phase 40 in REQUIREMENTS.md traceability, and none is orphaned.

| Requirement | Source Plans | Description | Status | Evidence |
|---|---|---|---|---|
| TOKN-08 | 01, 02, 03, 06, 07, 08, 09, 10, 13 | GM places, selects and moves tokens in 3D; players see moves live | SATISFIED (human items open) | Server guard, drop rules, drag lock and surfaces verified by tests. Live cross-display check is a human item. |
| TOKN-09 | 02, 06, 07, 10, 13 | Token status indicators and popup work in 3D | SATISFIED (human items open) | Glyph, card and content suites pass. Visual check is a human item (PARITY 35, 36). |
| VIEW-06 | 04, 11, 13 | Shaft markers on the active deck, fog-aware for players | SATISFIED | Stub derivation, layer and input suites pass. GM jump is wired. |
| VIEW-07 | 05, 12, 13 | Deck crossfade, camera kept, no ghost decks | SATISFIED (human items open) | Crossfade state machine and wiring verified. Smoothness is a human item (PARITY 40). |
| VIEW-09 | 05, 12, 13 | Reconnect returns to the same deck, camera mode and reveal state | SATISFIED (human items open) | Pose codec and restore hook suites pass. Live reconnect is a human item (PARITY 41). |

REQUIREMENTS.md marks all five as Complete. This verification agrees for the code and tests. It does not close the browser-only checks, which stay under Human Verification.

### Anti-Patterns Found

Debt-marker gate (TBD, FIXME, XXX in any phase 40 file): none found. Passes.

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| `core/views/encounter.py` | 207-226, 248-257 | W1: `isinstance(x, int)` accepts `bool`, so `{"x": true}` is stored. The 2D renderer and `hasCell` drop the token. The anonymous move endpoint can corrupt a player's own token. | WARNING | Integrity. Not a must-have text failure. |
| `core/views/encounter.py` | 231-233, 262-276 with `core/encounter_state.py` 170-177 | W2 (review WR-02): occupancy check is read-then-write, and `move_token` and `place_token` write through plain `_sync`, not `_sync_fn`. Two overlapping requests to one cell can both succeed. Confirmed by reading the code. | WARNING (decision needed) | Breaks D-20 under concurrent requests. Sequential behaviour is correct and tested. See the decision note below. |
| `core/views/encounter.py` | 379-380 | W3 (review WR-03): `api_encounter_token_images` has `@csrf_exempt` and no `gm_only`, and the route (`core/urls.py` L89) is not gated by any middleware. Anonymous callers list every crew and NPC name and portrait path. Pre-existing: it was introduced before Phase 40 (commit `c38ead8`, views refactor). | WARNING (security, pre-existing) | Outside the phase must-haves. Fix: add `@gm_only`. |
| `core/views/encounter.py` | 425 | W4 (review WR-04): loose-file portraits return `campaign/...` with no `/data/` prefix. `isSafeTokenImageUrl` refuses them, so those creature tokens always draw a disc in 3D. | WARNING | Image loss only. TOKN-09 does not name images. |
| `src/entries/SharedConsole.tsx` L171, L367-369; `src/components/gm/views/EncounterView.tsx` L103, L206, L338-349 | n/a | W5 (review WR-05): `tokenMoveInFlight` is one boolean. An earlier move's `finally` can clear it while a later move is pending. SSE token payloads are discarded and never replayed. A failed move can leave a stale display. | WARNING | Snap-back and staleness under overlapping drags. |
| `src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx` L123-129 | 125, 129 | W6: `onDisarm()` runs after `onPlace` on the `placed` verdict, whatever the server answers. Plan 09 says "a successful 3D placement disarms", which implies a refused one should not. Plan 10 says "then disarms". The 40-13 SUMMARY and PARITY row 34 record this as open. | WARNING (product decision) | The GM loses the armed template after a server refusal. |
| `src/components/domain/ship3d/...` (DOM labels) | n/a | W7: room labels, shaft stub labels and token initials are DOM and do not fade with the crossfade. Recorded in PARITY row 40. | WARNING (cosmetic, documented) | Labels pop in and out during the 400 ms fade. |
| `core/views/encounter.py` | 190-193, 283-285, 309-311, 340-342 | Info (review IN-04): `csrf_exempt` on token writes that now depend on the session cookie. Not exploitable with the default `SameSite=Lax`. | INFO | Defence in depth. |
| `src/components/gm/TokenPalette.tsx` | 130-132, 287 | Info (review IN-01): palette identity ignores `imageUrl`. | INFO | Tile highlighting for same-name tokens. |
| `src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx` | 129 | Info (review IN-02): the `refused` branch cannot reach `onDisarm`. | INFO | Dead branch. |

**Decision for the user (W2).** The must-have "answers HTTP 409 for every caller" is verified for every sequential request. It is not guaranteed under two simultaneous requests to one cell. If that concurrent case counts, this becomes a FAILED truth and the status becomes `gaps_found`. The fix is small: run the occupancy test inside `_sync_fn`, as rotation already does, and map the conflict to 409. The verifier has not changed the status for this, because the phase goal (single GM, a few devices) does not depend on the race.

### Advisory (New Scope, Unevidenced)

Not applicable. This is an initial verification, not a re-verification.

### Human Verification Required

The ten items are in the `human_verification` frontmatter above. In short: drag with touch and mouse (PARITY 33); placement round trip and the W6 decision (PARITY 34); glyphs and discs on a canvas (PARITY 35, 36); the token card (PARITY 35); shaft stubs and the GM jump (PARITY 39); the crossfade (PARITY 40); reload and reconnect (PARITY 41); WebGL and touch on the GM console; the live `is_staff` check on icarium (AR-40-02); and the live SSE round trip (behavior_unverified_items). No phone-size check of `/terminal/` is listed, per the project rule.

After these checks are recorded, update PARITY rows 33 to 36, 39 to 41 from `pending` to `done`, and flip ROADMAP's Phase 40 row to Complete. The ROADMAP still shows `In Progress` with `[ ]`.

### Gaps Summary

No gaps. Nothing is FAILED, so no `gaps:` entries are needed. The open items are browser checks, one product decision (W6), and the concurrency and validation warnings (W1 to W5). Two of the warnings are worth fixing before Phase 41 builds on these endpoints: W1 (bool coordinates) and W2 (non-atomic occupancy). W3 is a pre-existing auth gap on token images that the review flagged.

---

_Verified: 2026-12-10T04:48:13Z_
_Verifier: Claude (gsd-verifier)_
