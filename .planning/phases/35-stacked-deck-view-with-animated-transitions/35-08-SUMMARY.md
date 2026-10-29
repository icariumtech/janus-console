---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 08
subsystem: ui
tags: [react, gsap, svg, encounter-map, stacked-decks, tdd]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "restValues / stackStepY / StackLayer (35-04); displayed deck id and deck-aware transition owner (35-07); GhostDeckLayer and ghost layer mounting (35-01, 35-03)"
provides:
  - "One keyed <g data-stack-layer data-stack-slot> wrapper per deck (ghosts farthest first, active deck last) directly inside the rotation group"
  - "useDeckStackMotion: GSAP-owned rest values (gsap.set of restValues) on the layer wrappers; clears them when the stack unmounts"
  - "Layer element registry (layerEls Map plus stable ref callbacks) and ACTIVE_LAYER_KEY in EncounterMapRenderer"
  - "GhostDeckLayer without offsetY / opacity props and without root transform / opacity attributes"
affects: [35-09]
status: complete
commits: 3
plan_head_before: abe5fd75fa18022ef7387263c54efc8b3b022428
plan_head_after: b76fccae4850c521ea93071422c44bead5209803
actuals:
  tokens: 9000
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "GSAP is the sole writer of a stack layer wrapper's y and opacity; React sets neither (research P6)"
    - "Active wrapper keyed by the displayed deck id, so projection toggles never remount interactive layers"
    - "Ref callbacks cached per key so the layer registry does not churn on every render"
key-files:
  created:
    - src/components/domain/encounter/useDeckStackMotion.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx
  modified:
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/renderer/GhostDeckLayer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
key-decisions:
  - "The 35-01 stub (React-owned ghost transform and opacity) is removed: GhostDeckLayer takes no offsetY / opacity and its root carries neither attribute; the keyed wrapper around it is positioned and faded by GSAP alone"
  - "The active wrapper's key is displayed.deckId (ACTIVE_LAYER_KEY when unknown); a ghost whose deck id equals that key is dropped from the layers so React never sees a duplicate key while the displayed deck and the requested stack disagree"
  - "useDeckStackMotion clears transform and opacity only on the enabled to disabled edge (tracked with a ref), so a single-deck or top-down render carries no inline residue and nothing is cleared while ghosts are mounted"
requirements-completed: [D-02, D-09, D-13, D-15, D-16]
coverage:
  - id: D1
    description: "Every deck of the iso stack is a keyed wrapper with GSAP-written rest y and opacity per slot (0.5 at +/-1, 0.25 at +/-2, stepY 3 x unit size, higher slots higher)"
    requirement: "D-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#GSAP-owned rest values on keyed stack layers (D-02, D-16) > writes y and opacity per slot with gsap.set (stepY 90 at unit size 30)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx#5-deck stack (zero-one-many, populated) > mounts four ghost wrappers with rest values looked up per slot (stepY 90)"
        status: pass
    human_judgment: false
  - id: D2
    description: "React sets no transform or opacity attribute on a wrapper or ghost root; wrappers are direct children of the rotation group in descending-|slot| order with the active wrapper last"
    requirement: "D-16"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#GSAP-owned rest values on keyed stack layers (D-02, D-16) > React sets no transform or opacity attribute on a wrapper or on a ghost root"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#keyed stack-layer structure (D-09)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Only the active deck is interactive: a player tap on the active named room reaches onRoomClick once, ghost floor and wall events reach nothing (T-35-12)"
    requirement: "D-15"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx#only the active deck is interactive (D-15, T-35-12)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Top-down unmounts the ghosts and leaves no inline y or opacity; the active .encounter-map__rooms node survives iso, top-down, iso; a deck switch re-keys the active wrapper"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#top-down leaves no residue (D-13)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx#active wrapper continuity (D-13)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx#single deck (no stack)"
        status: pass
    human_judgment: false
  - id: D5
    description: "In a real browser GSAP writes the wrapper transform as an SVG attribute (jsdom writes inline style), and the rest values read correctly on screen"
    requirement: "D-09"
    verification: []
    human_judgment: true
    rationale: "jsdom has no SVG CTM, so GSAP treats the wrapper as a plain element; the on-screen offset and the clearProps cleanup of the transform attribute are observable only in a browser and are exercised visually with the 35-09 slide."
duration: 14min
completed: 2026-10-29
---

# Phase 35 Plan 08: Keyed GSAP-owned stack layers Summary

**Every deck of the iso stack is now one keyed `<g data-stack-layer data-stack-slot>` wrapper whose y and opacity only GSAP writes (`useDeckStackMotion` applying `restValues`), the active deck's interactive content is wrapped without being remounted by projection toggles, and the 35-01 React-owned ghost transform/opacity stub is gone.**

## Performance

- **Duration:** about 14 min
- **Completed:** 2026-10-29T19:18Z
- **Tasks:** 2
- **Files modified:** 5 (2 created, 3 modified)

## Accomplishments

- `EncounterMapRenderer` builds `renderLayers` (ghosts farthest first, active last) and renders one keyed wrapper per layer; the active wrapper holds the unchanged hull, exterior details, rooms, vents, doors, POIs and tokens (collected in a local `activeLayerContent` fragment, order unchanged), a ghost wrapper holds one `GhostDeckLayer`. `view.bbox`, `effectiveHull`, usePanZoom and all handlers are untouched.
- `useDeckStackMotion({ enabled, layers, stepY, layerEls })` runs in a layout effect (before paint): `gsap.set(el, restValues(slot, stepY))` per registered layer, and `clearProps: 'transform,opacity'` only on the enabled to disabled edge.
- `GhostDeckLayer` lost `offsetY` / `opacity` and the root `transform` / `opacity` attributes; no new prop was added. It is still `React.memo`.
- Rest values at unit size 30 (stepY 90): slot -2 y +180 / 0.25, -1 y +90 / 0.5, 0 y 0 / 1, +1 y -90 / 0.5, +2 y -180 / 0.25. DOM paint order is slot -2, +2, -1, +1, 0.

## Task Commits

1. **Task 1 RED:** `46e9bbe` test(35-08): ghostDecks assertions moved to the wrapper (5 failing on missing `data-stack-layer`, the planned assertion; no INVALID_RED causes)
2. **Task 1 GREEN:** `4a00848` feat(35-08): keyed GSAP-owned stack-layer wrappers, `useDeckStackMotion`, GhostDeckLayer prop removal
3. **Task 2:** `b76fcca` test(35-08): interactivity, continuity and 5-deck guards (7 tests)

## TDD Gate Compliance

Task 1: RED `46e9bbe` then GREEN `4a00848`, in order. Task 2 tests passed on the first run (they are guards over the Task 1 wiring, as the plan states). Two mutations confirmed they can fail: suffixing the active key when ghosts are mounted fails the continuity test, and skipping `gsap.set` for slot -2 fails the 5-deck rest-value test. Sources were restored after each mutation.

## Verification

- `pnpm exec vitest run src/components/domain/encounter`: 16 files, 434 tests passed after Task 1.
- `pnpm run test`: 24 files, 552 tests passed (run before the one-line `.at(-1)` typing fix in the new test file; the new file re-ran green afterwards).
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `data-stack-layer` present in the renderer, exactly one `useDeckStackMotion(` call, `restValues` appears in import and use in the hook, GhostDeckLayer diff shows the two props removed and none added.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `Array.prototype.at` rejected by the project TS lib target**
- **Found during:** Task 2 (typecheck)
- **Issue:** `layers(c).at(-1)` failed `tsc` (TS2550) because the lib target predates es2022.
- **Fix:** indexed with `layers(c)[layers(c).length - 1]`.
- **Files modified:** `src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx`
- **Committed in:** `b76fcca`

**2. [Rule 2 - Missing critical] Duplicate React key guard**
- **Found during:** Task 1
- **Issue:** ghosts are computed from the requested active deck while the active wrapper is keyed by the displayed deck id; if the two ever disagree, a ghost could share the active key and React would warn and mis-reconcile.
- **Fix:** ghost layers whose deck id equals the active layer key are filtered out of `renderLayers`.
- **Files modified:** `src/components/domain/encounter/EncounterMapRenderer.tsx`
- **Committed in:** `4a00848`

**Total deviations:** 2 auto-fixed (1 bug, 1 missing critical). **Impact:** no scope change.

## Issues Encountered

None. The existing Phase 34 view-control, 35-03 ghost and 35-07 deck-switch suites passed unchanged except for the intended wrapper-based rest-value assertion in ghostDecks.

## Known Stubs

None. The 35-01 stub (React-owned ghost `transform` and `opacity` props) has been removed.

## Threat Flags

None. T-35-12 is mitigated by the stackLayers interactivity test; wrappers add no handlers and ghost roots keep `pointer-events: none`.

## Next Phase Readiness

Ready for 35-09: each deck is a stable DOM element registered in `layerEls` whose y and opacity only GSAP writes, and the hook is the place to add the slide tween (`planStackTween`, leaving and entering layers, settle rules). Note for 35-09: on deck switch the wrapper that was a ghost becomes the active one by key (and vice versa); `useDeckStackMotion` currently snaps such wrappers to their new rest values, and 35-09 must tween from the live values instead.

## Self-Check: PASSED

- FOUND: src/components/domain/encounter/useDeckStackMotion.ts
- FOUND: src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx
- FOUND commits 46e9bbe, 4a00848, b76fcca (ancestors of HEAD)

---
*Phase: 35-stacked-deck-view-with-animated-transitions*
*Completed: 2026-10-29*
