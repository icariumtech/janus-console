---
status: testing
phase: 35-stacked-deck-view-with-animated-transitions
source: [35-VERIFICATION.md]
started: 2026-10-30T14:01:58Z
updated: 2026-10-30T14:01:58Z
---

## Current Test

number: 1
name: Iso deck switch slide, GM map and player terminal
expected: |
  The stack slides as one 0.7 s motion: old active deck moves to its ghost slot and fades to about 0.5, new deck settles into the active slot and fades to opaque, camera does not pan
awaiting: user response

## Tests

### 1. Iso deck switch slide, GM map and player terminal
expected: The stack slides as one 0.7 s motion: old active deck moves to its ghost slot and fades to about 0.5, new deck settles into the active slot and fades to opaque, camera does not pan
result: [pending]

### 2. Ghost opacity ramp and spacing on real ship geometry
expected: +/-1 ghost clearly visible at 0.5, +/-2 fainter at 0.25, layers evenly spaced (STACK_STEP_UNITS = 3 grid units); acceptable on Demeter and the campaign ship
result: [pending]

### 3. Phone frame rate during the 700 ms slide (D-16)
expected: Smooth slide on a phone, including iOS Safari with GSAP writing y and opacity on SVG groups; no visible stutter
result: [pending]

### 4. Four-times SVG margin and clipping of a +/-1 stack (D-05)
expected: Ghost decks are not cut off inside the map container at real ship sizes; any clipping is at the container edge only
result: [pending]

### 5. Top-down deck switch fade (D-12)
expected: Fade out about 0.2 s, swap at opacity 0, fade in about 0.2 s, no flash of the old deck
result: [pending]

### 6. prefers-reduced-motion honoured in the OS setting (both projections)
expected: Deck switch is an instant cut in iso and top-down
result: [pending]

### 7. Hidden-room ghost read on a +/-1 deck (D-07)
expected: GM sees hidden ghost rooms dimmed; effective opacity about 0.125 is readable
result: [pending]

### 8. Live campaign data rename and level swap (D-19 / D-20 manual follow-up, outside the repo)
expected: On icarium at /opt/stacks/janus/data: ships/demeter/deckplan.yaml deck_b ids renamed with _b suffix (vac_suits_b, reactor_b, corridor_2_b, corridor_3_b, corridor_4_b, with door references); campaign/ship/deckplan.yaml lower_deck level 1, main_deck level 2. Until done, the D-22 collision drop is the only protection on the live data
result: [pending]

### 9. Judgment-tier prohibition flag: public endpoint build change (35-01 D-17 prohibition)
expected: Decide whether the additive rotation, unit_size and hull fields on api_encounter_all_decks (35-06) are acceptable under the 35-01 prohibition 'MUST NOT change how ... the public encounter-map endpoints are built or filtered in this phase (D-17)'. Non-authoritative judge verdict: no hidden geometry added and the filter is unchanged, so the intent holds, but the literal wording is contradicted
result: [pending]

### 10. WR-01 pre-existing unauthenticated endpoints (D-17 deferral)
expected: Decide whether to accept the D-17 deferral or add @login_required to api_encounter_all_decks and api_encounter_map_data now. Both views serve full hidden-room geometry with no auth (core/views/encounter.py ~L397 and ~L467). No backlog phase exists in ROADMAP.md to receive the deferral
result: [pending]

## Summary

total: 10
passed: 0
issues: 0
pending: 10
skipped: 0
blocked: 0

## Gaps
