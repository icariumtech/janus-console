---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 11
subsystem: ui
tags: [shafts, stubs, labels, picker, deck-jump, r3f, vitest, tdd, encounter]
requires:
  - phase: 40
    provides: "40-04 deriveShaftStubs and buildShaftStubContent (fog-aware stub model, three-call content); 40-10 the picker suspended flag and the hub token wiring; 40-08 picker priority order"
provides:
  - "scene/shaftInput.ts: playerShaftInput(locationData, activeDeckId), gmShaftInput(allDecks, activeDeckId, shaftSizes), shaftInputKey(input), type ShaftSourceInput"
  - "scene/shaftAnchors.ts: jumpableStubs, shaftPickAnchors, shaftLabelAnchors, jumpTargetOf (pure picker and label anchors)"
  - "scene/ShaftStubLayer.tsx: {input, viewer, roomVisibility, centre, floorY, root}, mounts the stub content and one overlap-hidden DOM label per stub"
  - "ScenePicker prop shafts and pick kind 'shaft' (priority token, door, POI, shaft, room)"
  - "EncounterSurface.shafts and EncounterHologramProps.shafts: {input: ShaftSourceInput; onDeckJump?: (deckId) => void}"
  - "GM console: encounter.shafts.onDeckJump is handleDeckSelect itself while the bundle is current; player display: encounter.shafts with no jump"
affects: [40-12, 40-13]
plan_head_before: 1b6bc054ea56509a2b22e62484a644c0ebf855b9
plan_head_after: 00074253277645a3028ef12feb0e4f4d7e3dbd16
actuals:
  tokens: 21460
  tasks: 3
  commits: 7
tech-stack:
  added: []
  patterns:
    - "Adapters over the payload reuse the 2D stack sanitising (deckStackFromPayload, sanitizeShaftSizes) and return fresh lists on prototype-free name maps"
    - "A content key (shaftInputKey) keeps the canvas subtree memoised when a poll hands over an equal payload in a fresh object"
    - "The jump is the one existing deck-select call, passed down as a callback that exists only on an isGM surface with a current bundle"
key-files:
  created:
    - src/components/domain/ship3d/scene/shaftInput.ts
    - src/components/domain/ship3d/scene/shaftAnchors.ts
    - src/components/domain/ship3d/scene/ShaftStubLayer.tsx
    - src/components/domain/ship3d/scene/__tests__/shaftInput.test.ts
    - src/components/domain/ship3d/scene/__tests__/shaftAnchors.test.ts
    - src/components/domain/ship3d/scene/__tests__/ShaftStubLayer.test.tsx
  modified:
    - src/components/domain/ship3d/scene/shaftStubs.ts
    - src/components/domain/ship3d/ui/ScenePicker.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/gm/views/EncounterView.tsx
    - src/components/domain/encounter/EncounterView.tsx
    - src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts
    - src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx
    - src/components/domain/ship3d/ui/__tests__/roomToggle.tracer.test.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
    - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
key-decisions:
  - "The adapter result type is ShaftSourceInput (the plan called it ShaftStubInput, which already names plan 04's derivation input); it carries activeDeckId so it is self-contained and the layer needs no deck prop"
  - "A neighbouring deck's room-less shaft stop now counts for a player: the wire sends ghost stops as geometry only (no room key), already fog-judged server-side. A stop naming a hidden room is still removed, and the ACTIVE deck's own stop still needs a revealed room"
  - "The hub draws shafts only when the input's activeDeckId equals the drawn deck id; an input built for another deck is stale and draws nothing"
  - "Stubs are tappable only for a GM viewer with a jump callback, and only when the target deck is known and differs from the drawn deck; a shaft tap selects nothing and opens no card"
requirements-completed: []
coverage:
  - id: D1
    description: "Player and GM adapters turn the payload (current and adjacent decks, continuations, sizes, adjacent names) and the all-decks listing into the stub input; hidden_shaft_stops is never read; malformed data is dropped without throwing"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shaftInput.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "A real wire payload (room-less ghost stops on adjacent decks) gives a player a stub per direction with the target name only for adjacent decks; a stop in an unrevealed room gives none"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts#player ghost stops from the wire (plan 11)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shaftInput.test.ts#playerShaftInput: fog (Test 2)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The picker reports kind shaft within 22 px of a stub anchor, below token, door and POI and above room, nothing while suspended, never from a right-click"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx#ScenePicker shafts (Phase 40 plan 11, D-11)"
        status: pass
    human_judgment: false
  - id: D4
    description: "The hub gives the picker shaft anchors and calls onDeckJump(target) only on an isGM surface with the callback, for a known target other than the drawn deck; a player surface (even with a stray callback) gets no anchor and no jump; a pick selects nothing"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx#EncounterHologram GM: shaft stubs and the deck jump (Phase 40 plan 11, D-11, D-18, T-40-36, T-40-37)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: shaft stubs on a player surface (Phase 40 plan 11, D-11, D-17, T-40-36)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Stub labels are one DOM label per stub (inert text, title attribute, 0.22 dim in a hidden room) and an overlapping label is hidden each frame through placeLabels"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/ShaftStubLayer.test.tsx"
        status: pass
    human_judgment: false
  - id: D6
    description: "The GM console passes the GM adapter input and handleDeckSelect as the jump while the bundle is current (one switchLevel call with the deck level and id, the dropdown's call); a frozen bundle gets no jump; the player display passes the payload input and never a jump"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx#GM EncounterView shaft stubs (Phase 40 plan 11, D-11, D-18, T-40-37)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx#player EncounterView shaft stubs (Phase 40 plan 11, D-11, D-17, T-40-35, T-40-36)"
        status: pass
    human_judgment: false
  - id: D7
    description: "In a real browser: a two-deck ship shows a stub column with a chevron and a label on both decks, the GM tap switches the deck on every display, a player sees no stub for an unrevealed room, and labels never overlap while the camera moves"
    requirement: VIEW-06
    human_judgment: true
    rationale: "jsdom has no WebGL, real projection or camera motion; the stub look, the tap and the broadcast follow are the plan 13 human check"
duration: 14 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 11: Shaft Stubs on Both Consoles Summary

**Ladder and elevator stops now draw as short stub columns with an up or down chevron and a non-overlapping deck-name label on the 3D encounter view, fed from the payload for a player (fog rules, no hidden ends) and from the loaded decks for the GM, whose tap on a stub calls the very `handleDeckSelect` the dropdown uses.**

## Performance

- **Duration:** about 14 min (2026-12-09 22:04 to 22:18 local)
- **Tasks:** 3 (each `tdd="true"`: RED test commit, then GREEN feature commit; the hub tests got their own RED commit)
- **Files:** 20 (6 created, 14 modified), about 1300 lines added

## Accomplishments

- **Adapters (Task 1):** `playerShaftInput` reads `location_data.map` only. The current deck and the adjacent decks become rules decks (new poi lists, level from the manifest then the deck), continuations and sizes come out of `deckStackFromPayload`, and names are taken from the current and the adjacent decks only. `hidden_shaft_stops` is never touched (D-17). `gmShaftInput` takes the unique decks of the all-decks listing with every name, the bundle's sizes and no continuations. Both return null for nothing usable, never throw and never mutate; names live on prototype-free objects. `shaftInputKey` fingerprints only what the stubs depend on.
- **Layer, picker and hub (Task 2):** `ShaftStubLayer` derives the stubs, builds the three-call content in an effect (safe disposal under double-invoked effects), applies the pixel ratio through `setDpr`, and renders one drei Html with a div per stub, positioned by writing style each frame and run through `placeLabels` so an overlapping label is hidden. `ScenePicker` gained `shafts` and the pick kind `'shaft'`. `EncounterHologram` mounts the layer, derives the same stubs for anchors and builds picker anchors only for an isGM surface with `onDeckJump` and only for a stub with a known target other than the drawn deck; a shaft pick calls `onDeckJump(target)` and selects nothing. The shafts input and the callback are part of both memo comparisons, by content for the input. `Ship3DView` forwards `encounter.shafts`.
- **Consoles (Task 3):** the GM console computes `gmShaftInput(bundle.allDecks, bundleDeckId, bundle.shaftSizes)` and passes `{input, onDeckJump: bundleIsCurrent ? handleDeckSelect : undefined}`; the player display passes `{input: playerShaftInput(locationData, currentDeckId)}` and nothing else. No second deck-switch path and no new endpoint.

## Task Commits

1. **Task 1 RED:** `79f5d05` test(40-11): add failing shaft input adapter tests
2. **Task 1 GREEN:** `fa77fea` feat(40-11): add shaft stub input adapters
3. **Task 2 RED (picker):** `e3b7fce` test(40-11): add failing shaft pick tests
4. **Task 2 RED (hub):** `e7d3e70` test(40-11): add failing shaft hub wiring tests
5. **Task 2 GREEN:** `c07b8c6` feat(40-11): draw shaft stubs with labels and make them tappable for the GM
6. **Task 3 RED:** `57f0dff` test(40-11): add failing shaft surface wiring tests
7. **Task 3 GREEN:** `0007425` feat(40-11): feed shaft stubs from the GM console and the player display

## Verification

- `pnpm vitest run src/components/gm src/components/domain` : 132 files, 2618 of 2619 tests pass; the one failure is `TokenDragLayer.test.tsx` "slides the ghost home over 200 ms", the timing-sensitive case already logged in `deferred-items.md`, which passes alone (18 of 18). A full `pnpm vitest run` gave 134 of 135 files with the same single case.
- `pnpm run typecheck`: exit 0 after each task.
- Acceptance greps: `hidden_shaft_stops` in non-comment lines of `shaftInput.ts` 0 (needs 0); `sanitizeShaftSizes` in it 4 (1); `ShaftStubLayer` in the hub 2 (2); `placeLabels` in the layer 3 (1); `shafts?` in `Ship3DView.tsx` 1 (1); `onDeckJump` in the GM view 1 (1) and in the player view 0 (0); `shaftInput.test.ts` 16 tests (5).
- RED evidence: Task 1 RED failed on the missing module and, for the new `shaftStubs` case, on the real wire shape (`expected [] to have a length of 1`); Task 2 RED failed 2 new picker cases and 7 hub and Ship3DView cases with every old case green; Task 3 RED failed 5 of the new console cases with every old case green. The format-based `tdd-red-evidence` classifier applies to `type: tdd` plans; this plan is `type: execute`, so it was not run.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A player never got a stub from a real payload (plan 04 rule vs the wire)**
- **Found during:** Task 1 (reading `payload_builder.py` and `encounter_shafts.py` against `shaftStubs.ts`)
- **Issue:** `playerDecks` in `shaftStubs.ts` removed every shaft entry without a room string from EVERY deck. The server sends an adjacent deck's stops as geometry only (`GHOST_POI_KEYS` = shaft, icon, position; no `room`), so every neighbouring stop was dropped, the active stop became a single-stop shaft and a player got no stub at all (plan 04's tests all gave neighbours a room key).
- **Fix:** a stop with no `room` key on a deck other than the active one is kept (the server already fog-judged it); a stop naming a hidden room is still removed; the active deck's own stop must still name a revealed room. Two new cases pin both halves.
- **Files modified:** `src/components/domain/ship3d/scene/shaftStubs.ts`, `src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts`
- **Commits:** `79f5d05` (test), `fa77fea` (fix)

**2. [Rule 3 - Blocking] Existing tracer test no longer type-checked**
- **Found during:** Task 2
- **Issue:** adding `'shaft'` to `ScenePick.kind` made `roomToggle.tracer.test.tsx` pass a kind the selection store does not accept.
- **Fix:** its test `onPick` now selects only non-shaft picks (mirrors the hub).
- **Files modified:** `src/components/domain/ship3d/ui/__tests__/roomToggle.tracer.test.tsx`
- **Commit:** `c07b8c6`

### Design adjustments

**3. The adapter type is `ShaftSourceInput`, not `ShaftStubInput`.** `ShaftStubInput` already names plan 04's derivation input in `shaftStubs.ts`, so reusing it would have shadowed it. `ShaftSourceInput` is that type without `viewer` and `roomVisibility` (the layer adds them) and with `activeDeckId` kept, so the layer needs no separate deck prop.

**4. Extra module `scene/shaftAnchors.ts` and extra tests.** The picker anchors, label anchors and jump target are pure and had to survive the hub tests, which mock `ShaftStubLayer`; they live in their own module with a test file. `ShaftStubLayer.test.tsx` (5 tests, written after the layer) covers labels, inert text, the title, the dim and the overlap rule, which the plan left untested.

**5. Hub tests were written with Task 2.** The plan listed the hologram forwarding test (Task 3, test 5) in Task 3, but the hub change is Task 2's, so its RED commit (`e7d3e70`) belongs there. The console tests stayed in Task 3.

**6. The hub also compares by content and drops a stale input.** The plan said to compare the shafts input identity; a payload is a fresh object every poll, which would rebuild the bloom pass, so the hub keys the input by `shaftInputKey` (as it does for tokens and overlays) and draws nothing when the input's `activeDeckId` is not the drawn deck.

**Total deviations:** 6 (1 bug fix, 1 blocking type fix, 4 design notes). **Impact:** none on scope; deviation 1 is what makes VIEW-06 work for a player on a real payload.

## Known Limits

- The wire ships shaft fields only when the deck has adjacent decks (`payload_builder.py`), so a single-deck location shows no stubs to a player; the GM, who holds every deck, still sees them (flagged assumption of the plan).
- A GM tap on a stub whose target is the drawn deck, or on a continuation stub (no target), does nothing; such a stub has no picker anchor.
- The stub is derived twice per change (the hub for anchors and the jump target, the layer for drawing). Both are cheap pure calls over a handful of stops; passing the stubs down would have changed the planned layer signature.
- The marker `ShaderMaterial` has no `uOpacity`, so plan 12's `applyFade` cannot fade it, and the DOM labels follow no fade either. Plan 12 owns that if the deck crossfade should include the stubs.
- Plan 10's layer disarms after `onPlace` regardless of the server result, against plan 09's keep-armed-on-failure; this plan does not touch it, plan 13 decides.
- Real-browser check (two-deck ship, GM tap switching every display, player seeing no stub for an unrevealed room, labels never overlapping while orbiting) is recorded for plan 13; jsdom has no WebGL.
- PARITY for plan 13: the 2D map draws the hidden ends of a drawn shaft (`hidden_shaft_stops`); the 3D player view deliberately does not (D-17), and a stub is also withheld for a stop with no room id (the 2D gap is not copied).
- Requirement VIEW-06 stays open: plans 04 (done) and 13 still declare it, so `requirements.ready-ids` blocks it.
- No stubs in the placeholder sense: no hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry.

## Threat Flags

None. T-40-35 (the player adapter never reads `hidden_shaft_stops`, a stop in an unrevealed room gives no stub; tests in `shaftInput.test.ts` and the player console suite), T-40-36 (anchors and the callback exist only for isGM plus a callback, the player display passes none; tests in both hologram suites and the player console suite), T-40-37 (the jump is withheld unless `bundleIsCurrent`; GM console suite) and T-40-38 (sanitising reused, adapters never throw; adapter suite) are mitigated. No new endpoint or trust boundary was added.

## Next Phase Readiness

- Plan 12 can rely on `EncounterHologram` mounting `ShaftStubLayer` inside the yaw group with the content group and the label layer; the stub marker material has no `uOpacity` (see Known Limits).
- Plan 13 owns the real-browser round trip and the PARITY rows above.

## Self-Check: PASSED

- Created files exist: `shaftInput.ts`, `shaftAnchors.ts`, `ShaftStubLayer.tsx`, `shaftInput.test.ts`, `shaftAnchors.test.ts`, `ShaftStubLayer.test.tsx`.
- Commits `79f5d05`, `fa77fea`, `e3b7fce`, `e7d3e70`, `c07b8c6`, `57f0dff`, `0007425` are ancestors of HEAD.
