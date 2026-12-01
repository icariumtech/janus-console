---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 09
subsystem: ui
tags: [react, gsap, svg, encounter-map, stacked-decks, tdd, phase-handoff]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "planStackTween (35-04), planDeckSwitch (35-05), GM deckStack with collidingRoomIds (35-06), displayed-deck transition owner (35-07), keyed GSAP-owned layer wrappers and layerEls registry (35-08), colliding_room_ids payload (35-01)"
provides:
  - "useDeckStackMotion: the iso deck-switch slide as one GSAP timeline `deck-stack-slide` (0.7 s, power2.inOut) planned from the wrappers' live y and opacity"
  - "Exiting layers: decks that leave the +/-2 window stay mounted until the slide ends; the previous ACTIVE deck is drawn as a ghost from the displayed map, filtered by DeckStackInput.collidingRoomIds (D-22)"
  - "Settle-to-rest on every non-slide change (cut, reduced motion, rotation snap, projection, location, data refresh) and kill on unmount"
  - "Phase 35 handoff: mount decisions (D-21), D-22 interim safeguard, deferred D-17 risk, manual icarium follow-ups, UAT checklist"
affects: []
status: complete
commits: 3
plan_head_before: 9f71e9b4f214b91ff11302fe72a6fb6e11dcaf1d
plan_head_after: fcc273db3b459725381713741bb946797d655b39
actuals:
  tokens: 7200
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Derived exit set: the exiting layers are computed during render (React render-phase state update), so their wrappers mount in the same commit that starts the slide; two React state changes per slide, none per frame"
    - "Slide planned from gsap.getProperty live values of the previously rendered layers (exiting ones included), after killing the running timeline: no jump on rapid switching"
    - "fromTo with lazy: false so the from values are on the element before paint, not on the next ticker tick"
key-files:
  created:
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx
  modified:
    - src/components/domain/encounter/useDeckStackMotion.ts
    - src/components/domain/encounter/useOrientationTransition.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
key-decisions:
  - "In iso the active wrapper is keyed by the REQUESTED deck id (displayed deck id otherwise), and the hook's orientation snapshot carries the same id. The transition hook exposes the displayed deck one layout pass after the request; keying by the displayed id made the first pass unmount the incoming deck's ghost wrapper and remount it as the active one, losing its live GSAP values (the slide would have started from y 0 / opacity 1)."
  - "The slide timeline is created with lazy: false on the tween vars. GSAP otherwise defers the immediate render of fromTo `from` values to the next ticker tick once the ticker has run, so a freshly mounted entering layer would show at opacity 1 for a frame."
  - "A commit that changes only stepY or the enabled flag while a slide runs leaves the slide alone; any change of layer set or displayed view settles or replans."
  - "decideStack (pure, exported from the hook module) is the single yes/no for sliding: enabled, layer set changed, and planDeckSwitch says `stack`."
requirements-completed: [D-09, D-10, D-11, D-13, D-16, D-21, D-22]
coverage:
  - id: D1
    description: "An iso deck switch runs one 0.7 s `deck-stack-slide` timeline that moves every layer wrapper to its new slot with crossfades; the old active deck slides to its ghost slot, the new one to slot 0"
    requirement: "D-09"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#deck-stack slide (D-09, D-10) > Test 1"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#deck-stack slide (D-09, D-10) > Test 2"
        status: pass
    human_judgment: true
    rationale: "Direction, timing feel and on-screen correctness of the slide are judged on GM and player screens (UAT checklist)."
  - id: D2
    description: "Entering layers fade in one shift behind their slot; leaving layers stay mounted, slide and fade out, and are unmounted at completion"
    requirement: "D-09"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#entering and leaving layers (D-09, D-22) > Test 4"
        status: pass
    human_judgment: false
  - id: D3
    description: "The exiting previous-active ghost omits room ids in the colliding set, on a player mount and a GM mount; both rooms stay when no set is supplied"
    requirement: "D-22"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#Test 4b: the exiting previous-active ghost is collision-filtered (D-22)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Reduced motion and top-down create no stack timeline; pan/zoom is untouched by the slide"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#reduced motion and projection (D-13)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#pan/zoom is untouched (D-05, D-09)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Rapid switching replans from live values with no jump; rotation, projection, location changes and unmount all end in rest values with no leaked timeline, no stuck opacity and no exiting wrapper"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx#races end in a clean rest state (D-13) > Tests 7 to 12"
        status: pass
    human_judgment: false
  - id: D6
    description: "Phone frame rate during the 700 ms slide, and iOS Safari behaviour of GSAP opacity and transform on svg groups"
    requirement: "D-16"
    verification: []
    human_judgment: true
    rationale: "Performance and Safari rendering are observable only on a real phone (backstop in the plan; UAT checklist)."
duration: 16min
completed: 2026-10-29
---

# Phase 35 Plan 09: Deck-stack slide and phase handoff Summary

**An iso deck switch now slides the whole stack as one 0.7 s `deck-stack-slide` GSAP timeline planned from the layers' live values (crossfading, entering and leaving layers included, the exiting previous-active ghost collision-filtered), and every cut, reduced-motion, rotation, projection, location or unmount path ends in clean rest values.**

## Performance

- **Duration:** about 16 min (2026-10-29 19:13Z to 19:29Z)
- **Tasks:** 2
- **Files:** 4 (1 created, 3 modified)

## Accomplishments

- `useDeckStackMotion({ enabled, layers, decks, stepY, layerEls, orientation })` returns `{ exiting }`. On a layer-set or displayed-view change it calls the pure `decideStack` (which wraps `planDeckSwitch`); a `stack` decision kills the running timeline, reads each previously rendered wrapper's live `y` and `opacity` with `gsap.getProperty`, calls `planStackTween`, and adds one `fromTo` per layer to `gsap.timeline({ id: 'deck-stack-slide' })`. Duration and ease come only from the plan (0.7 s, `power2.inOut`). Anything else calls `settle()`: kill, `gsap.set(restValues)`, clear exit set.
- `EncounterMapRenderer` builds `layerDecks` (ghost decks plus the displayed active deck converted to a ghost-shaped record), passes the orientation snapshot, and merges the exiting items into the drawn layers sorted by descending |slot| with the active layer last. Each exiting item first goes through `dropCollidingRooms` with the CURRENT `deckStack.collidingRoomIds`; it returns the deck object and its rooms array unchanged by reference when nothing collides, so `GhostDeckLayer`'s memo holds.
- `prefersReducedMotion` is exported from `useOrientationTransition.ts` (no behavior change); the hook has no `matchMedia`, viewport or device branch, no `onUpdate`, and never touches pan/zoom.
- 15 new tests in `EncounterMapRenderer.stackMotion.test.tsx` (Tests 1 to 12 plus 4b on a player and a GM mount and a control).

## Task Commits

1. **Task 1 RED:** `4a9146f` test(35-09): failing slide tests (5 failed on missing timeline / exiting wrapper, the planned assertions; Tests 2, 3, 5, 6 are guards that already held)
2. **Task 1 GREEN:** `30d2854` feat(35-09): slide the deck stack with one GSAP timeline
3. **Task 2:** `fcc273d` test(35-09): race guards, Tests 7 to 12 (passed on first run; two mutations confirmed they can fail: replanning without live values fails Test 7, ignoring a view change while a slide runs fails Test 8; source restored after each)

## TDD Gate Compliance

Task 1: RED `4a9146f` precedes GREEN `30d2854`. Task 2 added race guards over the Task 1 implementation, as the plan anticipated; no defect needed fixing there. No REFACTOR commit.

## Phase 35 handoff

What shipped per plan:

| Plan | Shipped |
|------|---------|
| 35-01 | Player path: fog-filtered, allowlisted `adjacent_decks` payload key, window-scoped `colliding_room_ids` list, ghost layer tracer (D-01, D-03, D-04, D-06, D-08, D-15, D-17, D-18, D-21, D-22) |
| 35-02 | Five colliding Demeter deck_b room ids renamed with a `_b` suffix, campaign ship lower_deck/main_deck levels swapped (higher level = higher on screen), repo-wide deckplan integrity test, authoring rules in `docs/schemas/schema-encounters.md` (D-14, D-19, D-20) |
| 35-03 | `GhostDeckLayer`: player visibility predicate, GM dimming at 0.25, malformed-room sanitiser, inert/memo/paint-order guards (D-05, D-06, D-07, D-13, D-15, D-16, D-18) |
| 35-04 | Stack model guards and pure `planStackTween` (D-01, D-02, D-09, D-10, D-11, D-13) |
| 35-05 | Pure `planDeckSwitch` and deck-aware `buildViewKey` (D-09 to D-13) |
| 35-06 | GM `deckStack` from the loaded all-decks listing, hidden rooms kept, colliding ids dropped from ghosts, location-wide colliding set (D-07, D-08, D-11, D-21, D-22) |
| 35-07 | Transition hook owns the displayed deck: top-down fade-swap-fade, iso immediate, reduced-motion cut (D-09, D-11, D-12, D-13) |
| 35-08 | Keyed GSAP-owned stack-layer wrappers, `layerEls` registry, rest values (D-02, D-09, D-13, D-15, D-16) |
| 35-09 | The slide: one `deck-stack-slide` timeline, exiting layers, D-22 filter on the exiting ghost, settle on cut, races (D-09, D-10, D-11, D-13, D-16, D-21, D-22) |

Verification at hand-off: `pnpm run test` 25 files / 567 tests passed; `pnpm run typecheck` exit 0; `.venv/bin/python manage.py test core` 210 tests OK (3 skipped); `git diff --stat main...HEAD -- docs/schemas data` lists only `data/campaign/ship/deckplan.yaml`, `data/ships/demeter/deckplan.yaml` and `docs/schemas/schema-encounters.md` (D-14: no schema field added).

## Known deferred risks (D-17)

The pre-existing hidden-room geometry exposure is NOT fixed by this phase and is deferred to its own backlog phase: players still receive the full `current_deck` (including rooms the GM has hidden) on the active-view stream and the get-active-view endpoint, `ship_deck_all_decks`, and the unauthenticated `/api/encounter-map/<slug>/` and `/all-decks/` endpoints. Phase 35 only guarantees that the NEW ghost-deck data (`adjacent_decks`) is fog-filtered and allowlisted (D-08, D-17).

## Manual follow-ups

Not yet performed; they are manual work on the deployed data directory (`ssh gjohnson@icarium`, `/opt/stacks/janus/data`):

1. Rename the Demeter deck_b rooms there to match the repo (`vac_suits_b`, `reactor_b`, `corridor_2_b`, `corridor_3_b`, `corridor_4_b`) plus every door reference to them.
2. Apply the campaign ship level swap (lower_deck / main_deck) so higher level means higher on screen.

Reveal state for the renamed rooms resets. Until the rename is done on icarium, the D-22 safeguard hides the colliding rooms from ghost decks on both the GM and the player maps.

## Mount decisions

Per D-21 (user-approved plan-check decision 2026-10-26, locked): the stack and its slide run on the encounter maps only, the GM tactical map and the player encounter terminal. The GM Bridge ship panel (`src/components/gm/views/BridgeView.tsx`, which passes `shipDeckData`), the player StatusSection thumbnail, the deckplan editor preview and the unmounted EncounterPanel do not stack. D-21 overrides the UI-SPEC mount-table rows for the BridgeView thumbnail and the GM side panel. The BRIDGE ship maps stay single-deck in iso on the `ship_deck_*` path and keep following projection and rotation. This is a locked user decision, not Claude's discretion.

## D-22 interim safeguard

Room ids that appear on more than one deck of a location are dropped from ghost decks on BOTH paths: the player path (35-01 server `colliding_room_ids`, scoped to the decks its payload sends, mapped by `deckStackFromPayload`) and the GM path (35-06 `buildGmDeckStack`, location-wide `collidingRoomIds`). This plan extends it to the transient exiting ghost of the previous active deck, which the renderer filters with `DeckStackInput.collidingRoomIds` from the current stack (Test 4b). It is a user-approved, deliberate exception to D-18's exact-match rule, no ghost layer is exempt (clarified 2026-10-27), and it never triggers once ids are unique (D-19 in the repo, plus the manual icarium rename above).

## UAT checklist

Human, end of phase:

- [ ] Slide direction and timing feel on GM and player (D-09, D-10): going to a higher-level deck moves the whole stack down on screen over about 0.7 s with crossfades.
- [ ] Ghost opacity 0.5 and 0.25 and the stack step of 3 x unit size on Demeter (D-02).
- [ ] The old active deck's doors, tokens and POIs vanish at t = 0 of the slide (expected: only hull and rooms are ghost-drawn).
- [ ] The 4x svg margin covers a +/-1 stack at real ship sizes (else overflow is visible on the svg).
- [ ] iOS Safari: GSAP opacity and transform on svg groups (research A1; fallback is a nested group per layer).
- [ ] Phone smoothness during the slide on Demeter, worst case one ghost of about 55 rooms (D-16); if slow, the fallback is a cut, no reduced mode added pre-emptively.
- [ ] Hidden-room dimming on GM ghosts (about 0.125 effective).
- [ ] The GM Bridge ship panel and the player StatusSection thumbnail still show only their own active deck in iso and still follow projection and rotation (D-21).
- [ ] On data with a colliding room id (icarium before the rename) the colliding room is absent from ghost decks on both the GM and the player map, so the two match (D-22).
- [ ] The exiting-ghost case (a jump of 3 or more decks) needs a 4-deck location, so it is covered by the automated Test 4b only.
- [ ] Reduced motion (OS setting): a deck switch is a cut, no slide.
- [ ] Switching decks rapidly, then rotating mid-slide, leaves the stack at rest with no ghost stuck half-faded.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Incoming deck's wrapper remounted mid-switch, losing its live values**
- **Found during:** Task 1 (design of the live-value read; confirmed by reasoning over the 35-07/35-08 render sequence)
- **Issue:** The active wrapper was keyed by the displayed deck id, which the transition hook updates one layout pass AFTER the request. The first pass dropped the incoming deck's ghost wrapper (duplicate-key guard) and the second remounted it as the active one, so its y and opacity would have been read as 0 / 1 instead of its slot's rest values.
- **Fix:** In iso the active wrapper key and the hook's orientation deck id use the requested deck id; otherwise the displayed id (35-08 behavior). Every wrapper element now persists across the switch.
- **Files modified:** `src/components/domain/encounter/EncounterMapRenderer.tsx`
- **Commit:** `30d2854`

**2. [Rule 1 - Bug] Entering layer rendered at opacity 1 until the next ticker tick**
- **Found during:** Task 1 (Test 4 failed only in the full file run; passed alone)
- **Issue:** GSAP defers the immediate render of `fromTo` start values to the next tick once its ticker has run, so a newly mounted entering layer would flash at full opacity for a frame.
- **Fix:** `lazy: false` on the tween vars.
- **Files modified:** `src/components/domain/encounter/useDeckStackMotion.ts`
- **Commit:** `30d2854`

**Total deviations:** 2 auto-fixed (2 bugs). **Impact:** no scope change; the hook argument list matches the plan.

## Issues Encountered

None open.

## Known Stubs

None.

## Threat Flags

None. T-35-13 is mitigated: the exiting previous-active deck is drawn by `GhostDeckLayer` (visibility predicate, Test 4 asserts a hidden room is absent from the leaving wrapper) and additionally collision-filtered (Test 4b). No packages installed (T-35-SC).

## Next Phase Readiness

Phase 35 is complete. Next: `/gsd-verify-work 35` (the UAT checklist above), then the two manual icarium follow-ups.

## Self-Check: PASSED

- FOUND: src/components/domain/encounter/useDeckStackMotion.ts
- FOUND: src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx
- FOUND commits 4a9146f, 30d2854, fcc273d (ancestors of HEAD)
- Acceptance greps: `deck-stack-slide` once in the hook, `planStackTween` and `planDeckSwitch` present, no `onUpdate`, no device/matchMedia branch in the hook, `collidingRoomIds` read in the renderer; the Task 2 commit lists none of viewTransition.ts, deckStack.ts, core/ or data/.

---
*Phase: 35-stacked-deck-view-with-animated-transitions*
*Completed: 2026-10-29*
