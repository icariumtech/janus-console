---
status: complete
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
source: [36-VERIFICATION.md]
started: 2026-11-29T23:56:52.867Z
updated: 2026-11-30T20:58:05.054Z
---

## Current Test

[testing complete]

## Tests

### 1. Prism look on the GM tactical map and the player encounter terminal (plan 36-13 D5, UI-SPEC G9): iso, Morrigan main_ladder and main_elevator, lower deck and main deck, on a phone and a desktop
expected: The shaft is a translucent glass box (SHAFT_COLUMN_OPACITY 0.3, SHAFT_FAINT_FACTOR 0.5, plus the 2026-11-29 shading: lit left face, shaded right face, top face, solid front edges, dashed back edges) filling the floor cell at each end. Columns under the active deck are hidden by its floors; columns rising from it draw over it. The outline cap on the active deck stays legible, and the column is not distracting. Note any width or opacity to tune
result: pass

### 2. Larger footprint (D-23, plans 36-13, 36-16): the campaign ship has only 1x1 shafts, so temporarily add `shafts: {main_ladder: {size: {w: 3, h: 2}}}` to a copy of a deckplan (or the campaign ship for UAT) and view it on the GM map and the player terminal
expected: The footprint is a 3 by 2 rectangle projected through the deck's own rotation, the prism and caps follow it, and it moves with the deck planes on a switch
result: pass

### 3. Hidden-end cap (CONTEXT D-13 amendment 2026-11-24): a player sees the hidden end of a revealed shaft with its diamond cap
expected: The cap is visible and reads as a stop. The user said they will judge it in UAT and may drop it later
result: pass

### 4. Editor header contrast (UI review WARNING): SHAFT WARNINGS (N) label on the GM pane
expected: Readable. Current #4a7070 on #0d1616 is about 3.4:1, below AA 4.5:1 for 11 px text. The UI review proposes #5a9b9b (about 5.8:1). This is the approved UI-SPEC colour, so a change needs a human decision
result: pass

### 5. Janus-skills prose (plan 36-18, human_judgment on all three tasks): read the Bigger shafts passages and the verbatim rule in janus-import-deckplan, janus-add-ship and janus-player-ship, then run one authoring session that edits a deckplan with an existing root shafts block
expected: The skill preserves the root shafts block unchanged on whole-file writes and writes a sized shaft only when asked. The worked examples pass validate_shafts (machine-checked by the verifier: no issues)
result: pass

### 6. Accepted-risk confirmation: AR-36-01 and AR-36-02 (public GM endpoints api_encounter_map_data and api_encounter_all_decks return hidden-room shaft stops), AR-36-04 (a revealed shaft's hidden end is sent as geometry to players), AR-36-03 (see decision 4)
expected: The user still accepts each accepted risk as written
result: pass

### 7. Editor warning strip live reaction (36-VERIFICATION truth 19, plans 36-05 and 36-17): in the GM console open data/campaign/ship/deckplan.yaml in the file editor. Change one `shaft: main_ladder` to `main_ladder_x` in Monaco, then revert it. Then add a `shafts:` block with `main_ladder: {size: {w: 3, h: 40}}`, then revert it
expected: Within about a second `SHAFT WARNINGS (N)` appears under the deck tabs with a row for each problem, the GM map keeps its pan and zoom, and reverting removes the strip
result: pass

### 8. Iso deck-switch slide with shafts on, on a phone (36-VERIFICATION truth 16, plan 36-08): switch decks in iso on the GM map several times (including quickly), then on a phone or narrow window; then enable OS reduced motion and switch again
expected: Shafts slide with the planes for 0.7 s without lagging or jumping (below-deck shafts included); rapid clicks settle on the last deck; with reduced motion the shafts cut to the final state. If the phone stutters, note it
result: pass

## Summary

total: 8
passed: 8
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps
