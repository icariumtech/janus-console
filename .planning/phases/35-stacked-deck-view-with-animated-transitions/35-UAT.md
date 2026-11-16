---
status: complete
phase: 35-stacked-deck-view-with-animated-transitions
source: [35-VERIFICATION.md]
started: 2026-10-30T14:01:58Z
updated: 2026-11-16T20:05:21.366Z
---

## Current Test

[testing complete]

## Tests

### 1. Iso deck switch slide, GM map and player terminal
expected: The stack slides as one 0.7 s motion: old active deck moves to its ghost slot and fades to about 0.5, new deck settles into the active slot and fades to opaque, camera does not pan
result: pass

### 2. Ghost opacity ramp and spacing on real ship geometry
expected: +/-1 ghost clearly visible at 0.5, +/-2 fainter at 0.25, layers evenly spaced (STACK_STEP_UNITS = 3 grid units); acceptable on Demeter and the campaign ship
result: pass
retest: "pass (2026-11-16 re-run after G-35-1 closure plans 35-11/12/13)"
original_report: "I think spacing between levels needs to be so they don't overlap" (after comparing against an exploded-deck poster; prototyped on scratch/35-ghost-depth-proto)

### 3. Phone frame rate during the 700 ms slide (D-16)
expected: Smooth slide on a phone, including iOS Safari with GSAP writing y and opacity on SVG groups; no visible stutter
result: skipped
reason: "Not applicable: nobody runs this on a phone"

### 4. Four-times SVG margin and clipping of a +/-1 stack (D-05)
expected: Ghost decks are not cut off inside the map container at real ship sizes; any clipping is at the container edge only
result: pass

### 5. Top-down deck switch fade (D-12)
expected: Fade out about 0.2 s, swap at opacity 0, fade in about 0.2 s, no flash of the old deck
result: pass

### 6. prefers-reduced-motion honoured in the OS setting (both projections)
expected: Deck switch is an instant cut in iso and top-down
result: pass

### 7. Hidden-room ghost read on a +/-1 deck (D-07)
expected: GM sees hidden ghost rooms dimmed; effective opacity about 0.125 is readable
result: pass

### 8. Live campaign data rename and level swap (D-19 / D-20 manual follow-up, outside the repo)
expected: On icarium at /opt/stacks/janus/data: ships/demeter/deckplan.yaml deck_b ids renamed with _b suffix (vac_suits_b, reactor_b, corridor_2_b, corridor_3_b, corridor_4_b, with door references); campaign/ship/deckplan.yaml lower_deck level 1, main_deck level 2. Until done, the D-22 collision drop is the only protection on the live data
result: skipped
reason: "Deferred follow-up: later follow-up (live data has no ships/demeter; campaign/ship/deckplan.yaml is root-only, level swap unchecked)"

### 9. Judgment-tier prohibition flag: public endpoint build change (35-01 D-17 prohibition)
expected: Decide whether the additive rotation, unit_size and hull fields on api_encounter_all_decks (35-06) are acceptable under the 35-01 prohibition 'MUST NOT change how ... the public encounter-map endpoints are built or filtered in this phase (D-17)'. Non-authoritative judge verdict: no hidden geometry added and the filter is unchanged, so the intent holds, but the literal wording is contradicted
result: pass

### 10. WR-01 pre-existing unauthenticated endpoints (D-17 deferral)
expected: Decide whether to accept the D-17 deferral or add @login_required to api_encounter_all_decks and api_encounter_map_data now. Both views serve full hidden-room geometry with no auth (core/views/encounter.py ~L397 and ~L467). No backlog phase exists in ROADMAP.md to receive the deferral
result: pass

## Summary

total: 10
passed: 8
issues: 0
pending: 0
skipped: 2
blocked: 0

## Gaps

- gap_id: G-35-1
  truth: "Stacked decks read as separate levels without any part of a ghost deck overlapping the active deck"
  status: resolved
  resolved_by: 35-13-PLAN.md
  resolved_at: 2026-11-16
  reason: "User reported: I think spacing between levels needs to be so they don't overlap"
  severity: major
  test: 2
  root_cause: "Design change from UAT, not a defect. The fixed step (STACK_STEP_UNITS = 3 x unitSize, UI-SPEC decision #3) is about 14% of the ship's on-screen length, so in iso every ghost slab overlaps the active deck and its rooms. A scratch prototype (scratch/35-ghost-depth-proto, commit 41d7548) showed a non-overlapping step reads well. Upper decks are already filled ghosts on this branch; the outline style was prototype-only and is not wanted."
  artifacts:
    - path: "src/components/domain/encounter/geometry/deckStack.ts"
      issue: "stackStepY(unitSize) returns the fixed STACK_STEP_UNITS * unitSize"
    - path: "src/components/domain/encounter/EncounterMapRenderer.tsx"
      issue: "stackStepY(unitSize) feeds useDeckStackMotion stepY; GRID_MARGIN_MULTIPLIER = 4 sizes the svg box from the active deck bbox, which a non-overlapping +/-2 stack (about 2 deck heights each way) would exceed and clip"
    - path: ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-UI-SPEC.md"
      issue: "Vertical placement (STEP = 3 x active unitSize) and decision #3"
  missing:
    - "Pure verticalClearance(polygons) in deckStack.ts: the tallest vertical slice through projected outlines (the smallest y shift at which a slab clears a copy of itself); prototype version in 41d7548"
    - "Stack step = verticalClearance of the union of every stacked deck's projected hull (manifest hull plus each deck's own hull) + 1 cell margin, computed per displayed view, identical whichever deck is active; fall back to projected room outlines when there is no hull, then to the old fixed step"
    - "Keep the existing paint order (descending |slot|, active last) and ghost treatment; no outline mode"
    - "Unit tests for verticalClearance (convex, concave, multi-polygon, empty, narrow spike) and for the step being independent of the active deck; update tests that pin STACK_STEP_UNITS"
    - "svg box / viewBox margin must cover the stack extent so a +/-2 stack is not clipped by the svg element (UAT test 4); keep contentOrigin to usePanZoom in sync and keep fit/RESET VIEW framed on the active deck (D-05)"
    - "Define behaviour when the step changes on a rotation (snap with the Phase 34 rotation fade; no visible jump)"
    - "Update 35-UI-SPEC.md vertical placement and decision #3"
    - "User decision 2026-11-15 (plan-check blocker on 35-11): the step must be identical for every active deck on the player terminal too, at any deck count. Send every deck's hull (hull outline only; never room geometry) to players so the player union matches the GM union. This knowingly amends the D-17 'do not change how the public encounter-map endpoints are built' rule for this one additive, non-room field; hidden-room geometry must still never reach players (D-06/D-08)."
  debug_session: ""

## Deferred Follow-Ups

- test: 8
  idea: "later follow-up — apply D-20 level swap (lower_deck level 1, main_deck level 2) to live /opt/stacks/janus/data/campaign/ship/deckplan.yaml on icarium (root-only file); D-19 Demeter rename n/a on live (no ships/ dir)"
  deferred_at: 2026-11-16
