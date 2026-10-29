---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 07
subsystem: ui
tags: [react, gsap, encounter-map, deck-switch, transitions, tdd]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "planDeckSwitch / DisplayedDeckView / deck-aware buildViewKey (35-05); deckStack prop on the renderer (35-01); GM deckStack feed (35-06)"
provides:
  - "useOrientationTransition returns DisplayedDeckView (projection, rotationOffset, deckId) and executes planDeckSwitch: cut, iso stack-immediate, top-down fade, restore"
  - "Single GSAP timeline named view-transition (gsap.getById), the only owner of the fade wrapper opacity"
  - "useDisplayedDeckContent: holds the previous deck's mapData and tokens on screen until the swap"
  - "Fade wrapper data-displayed-deck / data-displayed-projection / data-displayed-offset attributes"
  - "Renderer view key includes the requested deck id (drag cancel on deck switch)"
affects: [35-08, 35-09]
status: complete
commits: 3
plan_head_before: aa16662958be19b8d1690c50d8f52b466ab706f1
plan_head_after: a0a2f6b4692e2601699b45f827464782462be1e3
actuals:
  tokens: 6800
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Transition hook is the single owner of the displayed view (orientation and deck) and of the wrapper opacity; plans stay pure in viewTransition.ts"
    - "Latest-request-at-execution-time: snap and swapDeck steps read latestRef, so rapid requests never queue stale steps"
    - "Lagging content hook: ref written in a dependency-less layout effect only when not lagging"
key-files:
  created:
    - src/components/domain/encounter/useDisplayedDeckContent.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx
  modified:
    - src/components/domain/encounter/useOrientationTransition.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
key-decisions:
  - "Old deck content is held in a ref (useDisplayedDeckContent) while displayed.deckId lags requestedDeckId; the ref is only written when not lagging, so the incoming deck's props never overwrite the snapshot"
  - "Iso deck switch ('stack') sets the displayed deck id in the same commit and neither kills nor starts a wrapper timeline; any running rotation fade continues"
  - "Deck swap resets pan/zoom only when the orientation actually changes (snapToLatest 'ifOrientationChanged'); Phase 34 snaps still always reset"
  - "Deck tests remove gsap.updateRoot from the ticker so timelines advance only through progress(), making the fade assertions deterministic"
requirements-completed: [D-09, D-11, D-12, D-13]
coverage:
  - id: D1
    description: "Top-down deck switch fades out over 0.2 s, swaps at opacity 0 with the old deck's map on screen until then, fades in over 0.2 s (D-12)"
    requirement: "D-12"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx#top-down: fades out, keeps the old deck on screen, swaps at opacity 0, fades in (D-12)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Iso deck switch changes the displayed deck in the same commit with no wrapper fade (D-09 plumbing)"
    requirement: "D-09"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx#iso: the displayed deck changes in the same commit with no wrapper fade (D-09 plumbing)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Reduced motion cuts in both projections; location change cuts; no timeline and no inline opacity left (D-13)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx#reduced motion: a top-down deck switch is a cut with no timeline (D-13)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Rapid switching and restore settle on the final deck with exactly one timeline and no stuck opacity (T-35-11)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx#rapid switching A to B to C settles on C with one timeline and no stuck opacity (T-35-11)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Pan/zoom survives a deck switch; a top-down switch during a rotation fade joins the same timeline; an iso switch leaves the rotation fade running"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx#a deck switch keeps pan/zoom (RESET VIEW stays after the swap, Phase 34 D-10)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Visual smoothness of the 0.4 s fade on real hardware and the GM/player parity (D-11) are observable only in a browser"
    requirement: "D-11"
    verification: []
    human_judgment: true
    rationale: "Tests assert state at timeline progress points, not perceived motion; both viewers run the same renderer code so parity is structural."
---

# Phase 35 Plan 07: Deck-aware transition owner Summary

**The Phase 34 transition hook now owns the displayed deck: top-down deck switches fade out, swap at opacity 0 and fade in over 0.4 s, iso switches change the displayed deck id immediately for the 35-09 slide, and reduced motion cuts.**

## How the old deck is held during the top-down fade

Props describe the new deck from the first commit, so `useDisplayedDeckContent` returns the previously captured `{ mapData, tokens }` while `displayed.deckId` lags `requestedDeckId` (both defined, different, and the captured snapshot belongs to the displayed deck in the same location). The snapshot is refreshed in a dependency-less `useLayoutEffect` only when not lagging, so the incoming deck never overwrites it. When the `swapDeck` step runs at opacity 0, `displayed.deckId` equals the request, lag ends and the new deck's props render. The LevelIndicator reads the live `currentLevel` / `deckName` props and therefore changes at t = 0, as specified. Iso never lags because the displayed deck id changes in the request's commit.

## Accomplishments

- `useOrientationTransition` plans orientation changes first (`planTransition`), then deck-only changes (`planDeckSwitch`): `cut` kills the timeline and snaps, `stack` only sets the displayed deck id, `fade` / `restore` run steps on one `gsap.timeline({ id: 'view-transition' })`.
- `snapToLatest('always' | 'ifOrientationChanged')` reads the latest request at execution time; a deck swap resets pan/zoom only if the orientation changed, Phase 34 snaps keep always resetting.
- Renderer: props renamed to `mapDataProp` / `tokensProp`, displayed content derived after the hook, `effectiveHull` / `unitSize` moved below it, `viewKey` carries the requested deck id, wrapper exposes `data-displayed-*` attributes.
- 10 renderer-level tests drive the timeline through `gsap.getById('view-transition')` / `progress(1, false)`. A mutation check (removing the kill on the deck path) fails 3 of them, so they are discriminating.

## TDD Gate Compliance

Plan type is `execute` with `tdd="true"` tasks. RED commit `f8250ac` (3 tests failing on the missing `data-displayed-deck` attribute, i.e. the planned assertion), GREEN commit `0be1214`, Task 2 tests commit `a0a2f6b`. Task 2 tests passed on first run (the Task 1 implementation already covered the race cases), so there was no separate RED for them; the mutation check above confirmed they can fail.

## Task Commits

1. Task 1 RED: `f8250ac` test(35-07): failing deck switch tests
2. Task 1 GREEN: `0be1214` feat(35-07): deck-aware transition owner with lagging deck content
3. Task 2: `a0a2f6b` test(35-07): rapid switching, restore, location cut, rotation interplay

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Deterministic timeline control in the test file**
- **Found during:** Task 1 GREEN
- **Issue:** Test 1 saw the swap already done right after the act: real time spent on the cold first render advanced the GSAP ticker, running the 0.4 s timeline to completion.
- **Fix:** `beforeAll` removes `gsap.updateRoot` from the ticker (restored in `afterAll`), so timelines only move via `progress()`.
- **Files modified:** `src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx`
- **Commit:** `0be1214`

**Total deviations:** 1 auto-fixed (1 blocking test-harness). **Impact:** none on production code; no scope change. `viewTransition.ts` and `deckStack.ts` untouched.

## Known Stubs

None.

## Threat Flags

None. T-35-11 mitigated: every request kills the running timeline, fadeIn clears inline opacity on completion, unmount cleanup kept; asserted by the rapid-switching and restore tests.

## Verification

- `pnpm exec vitest run src/components/domain/encounter`: 16 files, 430 tests pass
- `pnpm run test`: 23 files, 541 tests pass
- `pnpm run typecheck`: exit 0
- Greps: one `gsap.timeline({ id: 'view-transition' })`, 4 `planDeckSwitch`, 2 `deckId: requestedDeckId`, 1 `data-displayed-deck`

## Next Phase Readiness

Ready for 35-08 (keyed layer wrappers) and 35-09 (iso slide): `displayed.deckId` is available from the hook and changes in the request's commit in iso; the `stack` step is deliberately ignored by `runSteps` for 35-09 to execute.

## Self-Check: PASSED

- FOUND: useDisplayedDeckContent.ts, EncounterMapRenderer.deckSwitch.test.tsx
- FOUND commits: f8250ac, 0be1214, a0a2f6b
