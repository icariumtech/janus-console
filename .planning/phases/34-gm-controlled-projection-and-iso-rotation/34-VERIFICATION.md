---
phase: 34-gm-controlled-projection-and-iso-rotation
verified: 2026-11-20T18:56:20Z
status: human_needed
score: 11/13 must-haves verified
covered_files:
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-01-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-01-SUMMARY.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-02-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-02-SUMMARY.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-03-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-03-SUMMARY.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-04-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-04-SUMMARY.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-05-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-05-SUMMARY.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-06-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-06-SUMMARY.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-07-PLAN.md"
  - ".planning/phases/34-gm-controlled-projection-and-iso-rotation/34-07-SUMMARY.md"
  - "codemaps/frontend.md"
  - "core/active_view_store.py"
  - "core/data_loader.py"
  - "core/encounter_state.py"
  - "core/encounter_utils.py"
  - "core/encounter_view.py"
  - "core/payload_builder.py"
  - "core/tests/test_active_view_store.py"
  - "core/tests/test_data_loader.py"
  - "core/tests/test_encounter_state.py"
  - "core/tests/test_encounter_view_state.py"
  - "core/tests/test_payload_builder.py"
  - "core/urls.py"
  - "core/views/__init__.py"
  - "core/views/active_view.py"
  - "core/views/encounter.py"
  - "core/views/navigation.py"
  - "data/ships/somnus/deckplan.yaml"
  - "docs/schemas/schema-encounters.md"
  - "src/components/domain/dashboard/BridgeView.tsx"
  - "src/components/domain/dashboard/sections/StatusSection.tsx"
  - "src/components/domain/encounter/EncounterMapDisplay.tsx"
  - "src/components/domain/encounter/EncounterMapRenderer.css"
  - "src/components/domain/encounter/EncounterMapRenderer.tsx"
  - "src/components/domain/encounter/EncounterView.tsx"
  - "src/components/domain/encounter/TokenLayer.tsx"
  - "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx"
  - "src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx"
  - "src/components/domain/encounter/__tests__/EncounterMapRenderer.viewControls.test.tsx"
  - "src/components/domain/encounter/__tests__/viewTransition.test.ts"
  - "src/components/domain/encounter/geometry/__tests__/gridProjection.test.ts"
  - "src/components/domain/encounter/geometry/__tests__/viewOrientation.test.ts"
  - "src/components/domain/encounter/geometry/deckStack.ts"
  - "src/components/domain/encounter/geometry/gridProjection.ts"
  - "src/components/domain/encounter/geometry/viewOrientation.ts"
  - "src/components/domain/encounter/renderer/GhostDeckLayer.tsx"
  - "src/components/domain/encounter/renderer/PoiLayer.tsx"
  - "src/components/domain/encounter/useDeckStackMotion.ts"
  - "src/components/domain/encounter/useDisplayedDeckContent.ts"
  - "src/components/domain/encounter/useOrientationTransition.ts"
  - "src/components/domain/encounter/viewTransition.ts"
  - "src/components/gm/EncounterPanel.tsx"
  - "src/components/gm/MapPreview.tsx"
  - "src/components/gm/views/BridgeView.tsx"
  - "src/components/gm/views/EncounterView.tsx"
  - "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx"
  - "src/components/gm/views/deckplan/DeckplanPreviewPane.tsx"
  - "src/components/gm/views/gmDeckStack.ts"
  - "src/components/gm/views/useLocationMapBundle.ts"
  - "src/entries/SharedConsole.tsx"
  - "src/hooks/__tests__/usePanZoom.test.tsx"
  - "src/hooks/usePanZoom.ts"
  - "src/hooks/useTokenPlacement.ts"
  - "src/services/encounterApi.ts"
  - "src/types/encounterMap.ts"
  - "src/types/gmConsole.ts"
  - "src/utils/__tests__/svgCoordinates.test.ts"
  - "vitest.config.ts"
covered_digest: "v4:sha256:6a1e98f25340808cba3821874762387ce8cbf5083e37098c12d6a13a9ee74ad8"
behavior_unverified: 2
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 11/13
  gaps_closed: []
  gaps_remaining: []
  regressions: []
behavior_unverified_items:
  - truth: "Rotation fades, snaps and resets pan/zoom once at opacity 0; projection and location changes cut; reduced motion cuts the rotation; unmount never leaves opacity 0 (ISO-07)"
    test: "On the GM map press rotate-cw several times, then switch projection, then repeat with prefers-reduced-motion enabled; leave and re-enter the encounter view"
    expected: "Short fade on each rotation with pan/zoom re-fitting at the snap; instant cut on projection change and under reduced motion; the map is never left invisible"
    why_human: "The planner (viewTransition.test.ts) and one renderer DOM test (EncounterMapRenderer.deckSwitch.test.tsx, 'a deck switch during a rotation fade') cover the fade-snap-fade ordering and final opacity. No DOM test covers the pan/zoom reset at the snap, a reduced-motion cut for an offset-only change, a projection cut at DOM level, or unmount clearing opacity. The October UAT pass (34-UAT.md test 4) was recorded before Phase 35 changed the renderer."
  - truth: "Every map element renders correctly at every projection x rotation, and a pending or active token/POI drag is cancelled when a broadcast projection or offset change arrives"
    test: "Two consoles open; cycle the GM map through all 8 projection x rotation combinations; drag a token and a POI in one window while rotating or switching projection in the other"
    expected: "Elements stay on their grid cells; the dragged token or POI snaps back with no move and no toast; no ghost remains"
    why_human: "EncounterMapRenderer.dragCancel.test.tsx (Phase 35) passes and exercises the same viewKey cancel path, but only for deck-only changes. No DOM test drives a projection or offset change through the cancel, and SVG paint is not checked by jsdom. The October UAT pass (34-UAT.md test 3) predates Phase 35."
coincidental_reliance_items:
  - truth: "ISO-06: an authored default_view applies on location change (the Somnus example used in UAT tests 6 and 9)"
    reason: undeclared-precondition
    harden: "data/ships/somnus/deckplan.yaml:4 (default_view: {projection: iso, rotation_offset: 90}) is an uncommitted working-tree edit; the committed file has no default_view (git status shows ' M'). The UAT Somnus checks passed against it. The automated tests do not depend on it: test_encounter_view_state.py (default view applied on first entry, BRIDGE round trip, different location reset, hostile default normalized) and test_data_loader.py use fixtures. Commit the Somnus line, or declare it as a test fixture, so the Somnus UAT check is reproducible."
human_verification:
  - test: "Rotation fade and pan/zoom snap on the current build. On the GM map press rotate-cw several times, switch projection, then repeat with prefers-reduced-motion enabled. Leave and re-enter the encounter view."
    expected: "Each rotation fades briefly and pan/zoom re-fits at the snap. Projection change and reduced motion cut instantly. The map is never left invisible."
    why_human: "Pan/zoom reset at the snap, the reduced-motion rotation cut and unmount opacity have no DOM test (truth 6 residual). The Phase 35 margin and pan-origin change is on this path."
  - test: "Drag cancel on a broadcast change. Open two consoles. Drag a token and a POI in one window while rotating or switching projection in the other, for top-down and iso at offsets 0, 90, 180 and 270."
    expected: "The dragged token or POI snaps back to its cell with no move, no toast and no ghost."
    why_human: "The DOM drag-cancel test covers deck-only changes. Projection and offset changes reach the same cancel path but are not driven by a DOM test (truth 5 residual)."
  - test: "Location-change paint on the current build. With DevTools network throttling, switch between a top-down ship and an iso/90 ship in both directions, run A to B to C quickly, and switch decks inside one ship."
    expected: "No top-down flash, no re-projected copy of the previous ship, no mixed rooms or hull. One cut to the new map. Requires the Somnus default_view line (see coincidental_reliance_items)."
    why_human: "The 18 render-recording tests in EncounterView.locationChange.test.tsx pass, but paint timing is not testable in jsdom. The October UAT pass (test 9) predates Phase 35, which changed the input path to the map."
  - test: "Freeze-window controls on the current build. Under throttling, switch to a new location, then switch deck inside a ship. While the new map loads, check the rotate and projection buttons, REVEAL ALL / HIDE ALL, the deck picker and the token palette."
    expected: "Rotate and projection controls are absent. REVEAL ALL, HIDE ALL and the deck picker are disabled and the token palette is hidden. Tokens cannot be dragged. Everything returns when the new map appears. A failed deck refetch shows a toast and does not leave the controls disabled."
    why_human: "Phase 35 added a deck-mismatch condition to bundleIsCurrent. Render tests pass. Whether the controls read as inert on screen is visual. The October UAT pass (test 10) predates this change."
  - test: "Rotate glyph legibility and the 360px cluster fit (optional re-look)."
    expected: "The cluster reads [⟲][ISO VIEW or TOP DOWN][⟳]. Glyphs render as glyphs, not boxes (if boxes, switch ROTATE_CCW_LABEL and ROTATE_CW_LABEL in EncounterMapRenderer.tsx to 'CCW' and 'CW'). Every button is at least 44x44. At 360px the cluster fits and the legend is hidden."
    why_human: "The October UAT pass (test 8) predates Phase 35. The cluster code has not changed since the Phase 34 completion commit (5addc51), confirmed by diff, so this is a low-priority re-look."
advisory: []
---

# Phase 34: GM-Controlled Projection and Iso Rotation Verification Report

**Phase Goal:** Make the map view (top-down vs. isometric, and iso rotation) a GM-owned setting broadcast to players, and let the GM rotate the iso view in 90 degree steps. The goal text is in ROADMAP.md (Phase 34 Goal line) and matches the four success criteria below.
**Verified:** 2026-11-20T18:56:20Z
**Status:** human_needed
**Re-verification:** Yes. This is a regression re-check after Phase 35 (stacked deck view) merged on the same branch. The prior report (2026-10-16, 11/13, human_needed) predates Phase 35.

## Verification Basis

- Plan `must_haves` (truths, artifacts, key_links, prohibitions) from plans 34-01 through 34-07, read from the PLAN frontmatter.
- ROADMAP Phase 34 success criteria 1 to 4, and requirements ISO-04, ISO-05, ISO-06, ISO-07 (REQUIREMENTS.md lines 40-43, traceability lines 81-84).
- SUMMARY.md claims were treated as hypotheses. Every must-have below was checked against the current source.
- Regression scope: `git diff 5addc51 HEAD` over the covered implementation files (Phase 34 completion commit, then all of Phase 35 and two post-completion fixes). Changed covered files and the Phase 35 commit count per file:
  - `EncounterMapRenderer.tsx` (11 commits, +711/-, Phase 35 deck stack, ghost layers, margin)
  - `payload_builder.py` (3), `test_payload_builder.py` (4), `views/encounter.py` (1, all-decks endpoint only)
  - `TokenLayer.tsx` (1, unmount releases touch lock), `EncounterMapDisplay.tsx` (1), `MapPreview.tsx` (1)
  - `useOrientationTransition.ts` (2), `viewTransition.ts` (2), `viewTransition.test.ts` (2)
  - `gm/views/EncounterView.tsx` (3), `useLocationMapBundle.ts` (1), `EncounterView.locationChange.test.tsx` (2)
  - `encounterApi.ts` (1), `docs/schemas/schema-encounters.md` (1)
  - Post-completion Phase 34 fixes not in the prior covered list: `usePanZoom.ts` (commits 89397e9, d86d4a9 on 2026-10-20, anchor at the cursor on the offset svg)
  - Unchanged since completion: `core/encounter_state.py`, `core/active_view_store.py`, `core/encounter_view.py`, `core/views/navigation.py`, `core/data_loader.py`, `core/urls.py`, `viewOrientation.ts`, `gridProjection.ts`, `useTokenPlacement.ts`, `DeckplanPreviewPane.tsx`, `SharedConsole.tsx`, `gmConsole.ts`, `vitest.config.ts`.
- Targeted tests run by the verifier this session, one named file or module each (no full suite):
  - vitest, 9 files, 248/248 pass: `EncounterMapRenderer.viewControls.test.tsx` (9), `EncounterMapRenderer.dragCancel.test.tsx` (5), `EncounterMapRenderer.deckSwitch.test.tsx` (10), `viewTransition.test.ts` (66), `viewOrientation.test.ts` (77), `gridProjection.test.ts` (43), `svgCoordinates.test.ts` (18), `usePanZoom.test.tsx` (2), `EncounterView.locationChange.test.tsx` (18).
  - Django, 5 modules, 160 OK: `test_encounter_state`, `test_encounter_view_state`, `test_active_view_store`, `test_data_loader`, `test_payload_builder`.
- Orchestrator-reported, not re-run here: vitest 644 across all files, `pnpm run typecheck` clean, Django `core` 233 OK (3 skipped), 34-VALIDATION.md green (`nyquist_compliant: true`), 34-SECURITY.md `threats_open: 0`.
- The fingerprint was recomputed with `gsd-tools.cjs query verification.fingerprint` over the implementation files above (exit 0). The planning files are included automatically.

## Re-verification Delta

Prior report: 11/13 with truths 5 and 6 behavior-unverified and human items open. Current result: no must-have regressed. The same 11 truths are VERIFIED, and the same two remain PRESENT_BEHAVIOR_UNVERIFIED.

- Evidence that improved: Phase 35 added a DOM drag-cancel test (deck-key cancel) and deck-switch fade tests, including one that drives a rotation fade to completion. Truth 5 and 6 residuals are narrower than before.
- Evidence that did not change: The October UAT passes (tests 1 to 10) were recorded before Phase 35 changed the renderer and GM map input path. Phase 35's own UAT (35-UAT.md) re-checked deck-switch fade, reduced motion and ghost layers. It did not re-check Phase 34 rotation feel, glyph legibility, location-change paint, or the freeze window.
- Two areas changed under Phase 34 contracts and were checked against them:
  1. The renderer margin and pan origin (`EncounterMapRenderer.tsx:563-567`, svg `top` and `height` at lines 1085-1092). The svg `top` uses the same `svgTopOffset` as `panOrigin.y`, so the Phase 34 anchor fix still holds.
  2. The GM freeze gate (`EncounterView.tsx:422-424`). Phase 35 added a deck-mismatch term. The slug term from Phase 34 is intact, and the gate still withholds every mutating callback and the rotate and projection callbacks.

## Goal Achievement

### Observable Truths

| #   | Truth | Source | Status | Evidence |
| --- | ----- | ------ | ------ | -------- |
| 1 | Player terminal has no view controls and mirrors the GM's projection live (SC1, ISO-04) | ROADMAP SC1; 34-05 truth 1 | VERIFIED | `SharedConsole.tsx:918` builds `viewOrientation` from `activeView.encounter_projection` and `encounter_rotation_offset`, and passes it at lines 960 and 1063. The mount audit finds no non-readonly mode there. `EncounterMapRenderer.viewControls.test.tsx` "read-only mount renders no cluster" passes. Server keys present at `payload_builder.py:101-102`. |
| 2 | GM rotates in 90 degree steps; the server computes each step from its own state, and players follow (SC2, ISO-05) | ROADMAP SC2; 34-01/02 | VERIFIED | `encounter_state.rotate_view` (`core/encounter_state.py:82-100`) accepts only int ±90 and computes `(current + delta) % 360` inside `_sync_fn` (lines 18-22). `api_encounter_rotate_view` (`core/views/encounter.py:99-116`) has `@login_required` and `@post_json`. The client `handleRotate` (`EncounterView.tsx:231-238`) sends only a delta and has no optimistic update. |
| 3 | iso keeps true 30 degree axes at all 16 offset x authored-rotation combinations; top-down quarter turns are exact (ISO-05) | 34-03 truths 2-4, 6 | VERIFIED | `viewOrientation.test.ts` (77 tests, passing) covers the 16-combination lattice and the exact top-down values. `viewOrientation.ts` and `gridProjection.ts` are unchanged since completion. |
| 4 | Pointer-to-cell hit-testing returns the drawn cell at every projection x offset x authored combination (SC3 hit-test, ISO-07) | 34-03 truth 5 | VERIFIED | `svgCoordinates.test.ts` (18 tests, passing) composes `buildProjection`, `screenRotationFor` and `getGridCellViaView`. The runtime path is `useTokenPlacement.ts:56` (inverse rotate by `mapRotation`), and `TokenLayer` and `PoiLayer` use the same inverse. |
| 5 | Every element renders correctly at every rotation, and a pending or active drag is cancelled on a broadcast projection or offset change (SC3 render, ISO-07) | ROADMAP SC3; 34-04 truths 9, 14 | PRESENT_BEHAVIOR_UNVERIFIED | Present and wired: `shouldCancelDrag` is called at `TokenLayer.tsx:200` and `PoiLayer.tsx:74`, keyed on `viewKey` (`EncounterMapRenderer.tsx:337`). The background grid, doors, POIs and tokens all project through `view` (`EncounterMapRenderer.tsx:604-635`, 895, 989). `EncounterMapRenderer.dragCancel.test.tsx` (5 tests, passing) covers the same cancel path for a deck-only change. No DOM test drives a projection or offset change through the cancel, and SVG paint is not checked. Routed to human verification, not counted in `verified_truths`. |
| 6 | Rotation fades, snaps and resets pan/zoom once at opacity 0; projection and location changes cut; reduced motion cuts; unmount never leaves opacity 0 (ISO-07) | ISO-07; 34-03 truths 8, 9, 11; 34-04 truths 10-13, 15 | PRESENT_BEHAVIOR_UNVERIFIED | The pure planner is unchanged in its orientation branch and passes (`viewTransition.test.ts`, 66 tests). `classifyChange` (`viewTransition.ts:36-44`) returns cut for projection or location and cut under reduced motion. The executor `useOrientationTransition.ts:91-164` does fade-out, snap, fade-in with `snapToLatest` reading the latest request. The unmount cleanup is at lines 166-176. `EncounterMapRenderer.deckSwitch.test.tsx` "a deck switch during a rotation fade joins the same timeline" passes and checks the fade end state (opacity cleared, displayed offset 90). Not covered at DOM level: pan/zoom reset at the snap, reduced-motion cut for an offset-only change, projection cut, unmount clearing opacity. Routed to human verification. |
| 7 | Deckplan editor preview is a private local mode with no server calls and no broadcast (ISO-04) | ISO-04; 34-05 truth 5 | VERIFIED | `DeckplanPreviewPane.tsx:236` passes `viewControl={{ mode: 'local' }}`. The file imports no service module (grep finds no `encounterApi` or `@/services` import). Local state only. |
| 8 | Server validation: strict ±90 delta, enum-checked projection, non-object body is 400, login and CSRF enforced, state unchanged on rejection (ISO-05) | 34-01 truth 3; 34-02 truths 1, 3 | VERIFIED | `rotate_view` rejects bool, float, string, null, 0, 45 and 180 (`encounter_state.py:84-87`). `set_projection` checks `PROJECTIONS` (`encounter_view.py:13`). Non-dict body returns 400 (`views/encounter.py:106-107`). `test_encounter_view_state.py` has `test_csrf_token_is_required` (CSRF-enforcing client) and login tests, all passing. |
| 9 | Race edge: two GM clients or a double click each apply exactly one step (ISO-05) | 34-01 truth 2 | VERIFIED | `rotate_view` computes the step inside the store lock: `_sync_fn` → `sync_state_fn` (`core/views/active_view.py:41-50`) → `update_state_fn` (`core/active_view_store.py`). `test_step_is_computed_inside_the_store_lock` (`test_encounter_state.py:164`) passes. `core/encounter_state.py` and `active_view_store.py` are unchanged since completion. |
| 10 | An authored `default_view` applies on location change only; deck switches and BRIDGE/STANDBY round trips keep the live view; the default is applied in one store update (ISO-06, SC4) | ISO-06; 34-02 truths 4-8; 34-05 truth 8 | VERIFIED | `core/views/navigation.py:83-87` applies `normalize_default_view(...)` only when `encounter_view_location_slug` differs. Projection, offset and marker are written in one `sync_state` call. `switch_level` (`encounter_state.py:28`) does not touch view keys. Passing tests: `test_first_entry_applies_authored_default_view_and_marker`, `test_returning_via_bridge_keeps_the_gms_live_view`, `test_different_location_without_default_view_resets_to_defaults`, `test_hostile_default_view_is_normalized_defensively`, `test_switch_level_leaves_projection_and_rotation_untouched`. Schema doc `docs/schemas/schema-encounters.md:81-94` and P3 (lines 233-236) are present. |
| 11 | The broadcast view persists across a server restart (ISO-06, SC4) | 34-02 truth 9 | VERIFIED | `active_view_store.py:38-44` defines the defaults, and lines 63-68 normalize stored values on load. `test_rotated_value_survives_store_reload` and `test_projection_survives_store_reload` (`test_encounter_view_state.py`) pass. |
| 12 | G-34-5: rotate buttons flank the projection toggle, glyphs are 18px, targets are 44px, and the cluster fits 360px (ISO-04, ISO-05) | 34-06 truths 1-5, 8 | VERIFIED (code and automated tests) | `EncounterMapRenderer.tsx:1224-1268`: order `encounter-map__rotate-ccw` → `encounter-map__projection-toggle` → `encounter-map__rotate-cw`. `ROTATE_BUTTON_STYLE` (lines 178-210) sets 18px glyph, 8px padding, and inherits 44px minWidth and minHeight from `OVERLAY_BUTTON_STYLE` (lines 185-196). Nine DOM tests pass (order, direction, glyph size, 44px, mode gating). `git diff 5addc51 HEAD` shows no change to these lines. The October UAT pass (test 8) predates Phase 35; the 360px and glyph check is an optional re-look (human item 5). |
| 13 | G-34-6: the GM map, hull and view are one location-bound unit; a location change never paints one location's map with another's view or hull; late responses are discarded (ISO-06, ISO-07) | 34-07 truths 1-10 | VERIFIED (code and automated tests) | `useLocationMapBundle.ts`: deck map and manifest load together via `Promise.all` (line ~111), commit as one unit, and each run is guarded by a `cancelled` flag. `EncounterView.tsx:493-495` renders `MapPreview` from the bundle with `locationKey={bundle?.slug}`. Map-scoped inputs are latched while the bundle is frozen (lines 434-438). The mutation gate is at lines 445-457 (callbacks withheld) and 467-472 (`viewControl` has no callbacks when frozen). Phase 35 extended `bundleIsCurrent` with a deck-mismatch term (lines 422-424); the slug term is intact. `EncounterView.locationChange.test.tsx` (18 tests, passing) covers A→B, B→A, A→B→C with late responses, failure, and deck-switch freeze. Real-paint flicker: human item 3. |

**Score:** 11/13 truths verified (2 present but behavior-unverified: truths 5 and 6).

Score is unchanged from the prior report. The two behavior-unverified truths now have narrower residuals and DOM evidence for part of each.

### Plan Prohibitions (judgment tier)

The prior report recorded 11 judgment-tier prohibitions (plans 34-01 to 34-05), with human UAT test 7 (2026-10-16) resolving them as a batch. Plans 34-06 and 34-07 declare none. Spot-check against the current code, since Phase 35 touched some of these surfaces:

| Plan | Prohibition (abridged) | Current-code spot check | Resolution |
|------|------------------------|-------------------------|------------|
| 01 | No optimistic local rotation before server echo | `handleRotate` and `handleProjectionChange` hold no state (EncounterView.tsx:231-250) | Human UAT 7 pass; holds |
| 01 | No absolute rotation accepted from a client | Only `delta` is sent and `rotate_view` accepts ±90 only | Human UAT 7 pass; holds |
| 02 | No re-apply of authored default on return to same location | Marker `encounter_view_location_slug`, navigation.py:83 | Human UAT 7 pass; holds |
| 02 | No malformed default_view blocks load or reaches store unvalidated | `normalize_default_view` never raises; hostile-input test passes | Human UAT 7 pass; holds |
| 03 | No change to top-down output at offset 0 | `gridProjection.ts` and `viewOrientation.ts` unchanged; top-down margin still `GRID_MARGIN_MULTIPLIER` (no ghosts in top-down) | Human UAT 7 pass; holds |
| 03 | No screen-space SVG rotation of the GM offset under iso | `screenRotationFor('iso', …)` is 0 (`mapRotation` at EncounterMapRenderer.tsx:546) | Human UAT 7 pass; holds |
| 04 | No view control, badge or cue on read-only mounts | Mount audit: only `broadcast` and `local` set a mode; readonly renders no cluster | Human UAT 7 pass; holds |
| 04 | No server call or broadcast change from the editor's local state | `DeckplanPreviewPane` imports no service | Human UAT 7 pass; holds |
| 04 | No pan/zoom reset or fade on unrelated updates | Hook keyed on primitives only (useOrientationTransition.ts:164); token moves and room toggles do not change the key | Human UAT 7 pass; holds |
| 05 | No projection, rotation or orientation control on player terminal, side panel or thumbnails | `viewControl` is not passed by SharedConsole, EncounterPanel, BridgeView, StatusSection or EncounterMapDisplay | Human UAT 7 pass; holds |
| 05 | No server endpoint called from the deckplan editor preview | Same as 04 | Human UAT 7 pass; holds |

Net: 11 resolved by human UAT, 0 new flags from this re-run, 0 failed. The Phase 35 prohibition about the all-decks endpoint (35-01 D-17) is out of scope here and was resolved in Phase 35 UAT test 9.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `core/encounter_state.py` | `rotate_view` atomic and validated; `set_projection` enum-checked | VERIFIED | Lines 82-109. Unchanged since completion. |
| `core/views/active_view.py` | `sync_state_fn` atomic helper | VERIFIED | Lines 41-50. Unchanged. |
| `core/active_view_store.py` | `update_state_fn` under lock; normalization on load | VERIFIED | Defaults at 38-44; normalization at 63-68. Unchanged. |
| `core/encounter_view.py` | Enums, `normalize_default_view` | VERIFIED | Lines 13-22. Unchanged. |
| `core/views/navigation.py` | Default applied on location change, single store update | VERIFIED | Lines 83-91. Unchanged. |
| `core/data_loader.py` | `default_view` on both return paths | VERIFIED | Lines 699-719. Unchanged. |
| `core/payload_builder.py` | Projection and offset keys in the activeview payload | VERIFIED | Lines 101-102; `get_active_view_json` (`core/views/active_view.py:84-91`) uses `build_active_view_payload`. Phase 35 added ghost and hull map fields in the same file without touching these keys. |
| `docs/schemas/schema-encounters.md` | `default_view` table, deck `rotation` row, P3 (CLAUDE.md Schema Sync) | VERIFIED | Lines 81-94, 108, 233-236. Phase 35 edited the same file; Phase 34 content is intact. |
| `src/components/domain/encounter/geometry/viewOrientation.ts` | Normalizers, `buildProjection`, `screenRotationFor` | VERIFIED | 77 tests pass. Unchanged. |
| `src/components/domain/encounter/viewTransition.ts` | Pure planner and predicates | VERIFIED | 66 tests pass. Orientation branch unchanged; Phase 35 added `planDeckSwitch` and `buildViewKey` deck term. |
| `src/components/domain/encounter/useOrientationTransition.ts` | GSAP fade, cut and reset executor | VERIFIED (wiring) / PRESENT_BEHAVIOR_UNVERIFIED (runtime) | Called at `EncounterMapRenderer.tsx:311`. Phase 35 generalized it to deck changes; the rotation branch is still driven by `planTransition`. |
| `src/components/domain/encounter/EncounterMapRenderer.tsx` | Modes, cluster `[ccw][proj][cw]`, `ROTATE_BUTTON_STYLE`, legend CSS hook | VERIFIED | Cluster and style lines unchanged since 5addc51. Legend hidden below 480px by the media query in `EncounterMapRenderer.css` (lines 79-89). |
| `src/components/domain/encounter/TokenLayer.tsx`, `renderer/PoiLayer.tsx` | Drag cancel on view change | VERIFIED (wiring) / PRESENT_BEHAVIOR_UNVERIFIED (projection and offset trigger) | `shouldCancelDrag` at `TokenLayer.tsx:200`, `PoiLayer.tsx:74`. Phase 35 added an unmount touch-lock release (`TokenLayer.tsx`, commit 82ba533). |
| `src/hooks/usePanZoom.ts` | Pan/zoom reset (`resetView`) and anchor at the cursor | VERIFIED | `resetView` at line 65 unchanged. Post-completion Phase 34 fixes (d86d4a9, 89397e9) changed anchor math; `usePanZoom.test.tsx` passes. |
| `src/components/gm/views/useLocationMapBundle.ts` | Slug-bound stale-guarded unit | VERIFIED | Each run is guarded by a `cancelled` flag. Phase 35 added `deckMapSettled` and a deck-refetch error toast. |
| `src/components/gm/views/EncounterView.tsx` | Renders from bundle, latches inputs, mutation gate | VERIFIED | Lines 103-104, 231-250, 422-438, 445-472, 493-495. |
| `src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx` | Render-recording regression (34-07) | VERIFIED | 18 tests pass (15 in the Phase 34 original; Phase 35 added deck-switch cases). |
| `src/components/domain/encounter/__tests__/EncounterMapRenderer.viewControls.test.tsx` | First renderer DOM test (34-06) | VERIFIED | 9 tests pass. |
| `vitest.config.ts` | `@components`, `@hooks`, `@services` aliases | VERIFIED | Unchanged. |
| `codemaps/frontend.md` | Hook and bind-and-freeze entry | VERIFIED | Present (unchanged). |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `gm/views/EncounterView.tsx` | `services/encounterApi.ts` | `handleProjectionChange` → `setProjection`; `handleRotate` → `rotateView` | WIRED | `EncounterView.tsx:231-250` |
| `gm/views/EncounterView.tsx` | `useLocationMapBundle.ts` | `useLocationMapBundle({...})` | WIRED | `EncounterView.tsx` (bundle destructuring including Phase 35 `deckMapSettled`) |
| `useLocationMapBundle.ts` | `services/encounterApi.ts` | `Promise.all([getAllDecks, getMapData])` with cancelled-flag guard | WIRED | `useLocationMapBundle.ts` |
| `gm/views/EncounterView.tsx` | `gm/MapPreview.tsx` | `viewControl={{mode:'broadcast',...}}`, `locationKey={bundle?.slug}`, `deckStack` | WIRED | `EncounterView.tsx:467-495` |
| `SharedConsole.tsx` | `EncounterMapDisplay.tsx` | `toViewOrientation(activeView.encounter_projection, …)` → `viewOrientation` prop | WIRED | `SharedConsole.tsx:918, 960, 1063` |
| `EncounterMapRenderer.tsx` | `useOrientationTransition.ts` | `useOrientationTransition({...requested, locationKey, deckId}, fadeRef, handleResetView)` | WIRED | `EncounterMapRenderer.tsx:311-315` |
| `EncounterMapRenderer.tsx` | `geometry/viewOrientation.ts` | `buildProjection(displayed.projection, displayed.rotationOffset, unitSize, authoredRotation)` and `screenRotationFor` | WIRED | `EncounterMapRenderer.tsx:355, 546` |
| `EncounterMapRenderer.tsx` | `TokenLayer.tsx`, `PoiLayer.tsx` | `viewKey` and `view` props drive drag cancel | WIRED | `EncounterMapRenderer.tsx:968, 1026` |
| `core/views/encounter.py` | `core/encounter_state.py` | `enc.rotate_view(delta)`, `enc.set_projection(...)` | WIRED | `views/encounter.py:99-136` |
| `core/views/navigation.py` | `core/encounter_view.py` | `normalize_default_view(deckplan.get('default_view'))` | WIRED | `navigation.py:83-87` |
| `core/encounter_state.py` | `core/active_view_store.py` | `_sync_fn` → `sync_state_fn` → `update_state_fn` (lock held) | WIRED | `encounter_state.py:18-22` |
| `DeckplanPreviewPane.tsx` | `EncounterMapRenderer.tsx` | `viewControl={{mode:'local'}}` | WIRED | `DeckplanPreviewPane.tsx:236` |

### Mount Audit (viewControl)

`mode: 'broadcast'` is set only in `gm/views/EncounterView.tsx:470-471`. `mode: 'local'` is set only in `gm/views/deckplan/DeckplanPreviewPane.tsx:236`. The player terminal, GM side panel, bridge and dashboard thumbnails pass no `viewControl` and take the default `readonly`, which renders no cluster. This is unchanged from the prior report.

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| GM `EncounterView` map | `bundle.mapData` | `encounterApi.getMapData` via `useLocationMapBundle` | Yes | FLOWING |
| GM `EncounterView` orientation | `viewOrientation` | `activeView.encounter_projection` and `encounter_rotation_offset` from SSE | Yes | FLOWING |
| Rotate cluster | `handleRotate(delta)` | POST to `rotate-view`; map follows the SSE echo only | Yes | FLOWING |
| Player terminal map | `viewOrientation` | SSE `activeView` → `toViewOrientation` | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Cluster order, direction, 44px, mode gating | `pnpm exec vitest run …/EncounterMapRenderer.viewControls.test.tsx` | 9 passed | PASS |
| Drag cancel on deck-key change (renderer level) | `pnpm exec vitest run …/EncounterMapRenderer.dragCancel.test.tsx` | 5 passed | PASS |
| No mixed frame on location change; freeze gate; deck-switch freeze | `pnpm exec vitest run …/EncounterView.locationChange.test.tsx` | 18 passed | PASS |
| Transition planner, orientation lattice, grid projection, hit-test | `pnpm exec vitest run` on `viewTransition.test.ts`, `viewOrientation.test.ts`, `gridProjection.test.ts`, `svgCoordinates.test.ts` | 66 + 77 + 43 + 18 passed | PASS |
| Pan/zoom anchor after post-completion fix | `pnpm exec vitest run src/hooks/__tests__/usePanZoom.test.tsx` | 2 passed | PASS |
| Rotation-fade timeline end state, deck-switch fade, reduced-motion cut, rapid switching | `pnpm exec vitest run …/EncounterMapRenderer.deckSwitch.test.tsx` | 10 passed | PASS |
| Rotate step under lock; default_view; store atomicity; loader; payload | `manage.py test core.tests.test_encounter_state core.tests.test_encounter_view_state core.tests.test_active_view_store core.tests.test_data_loader core.tests.test_payload_builder` | 160 OK | PASS |
| Full suites (vitest 644, Django core 233, typecheck) | Orchestrator-reported, not re-run | OK | PASS (reported) |

### Probe Execution

No probes declared. `scripts/*/tests/probe-*.sh` does not exist in this repository (count 0), and this is not a migration or tooling phase. Skipped.

### Requirements Coverage

Requirement IDs declared in plan frontmatter: ISO-04, ISO-05, ISO-06, ISO-07. Each was checked against REQUIREMENTS.md (lines 40-43 and traceability 81-84, all marked Complete for Phase 34). The union of plan `requirements:` fields (01: ISO-04, ISO-05; 02: ISO-04, ISO-05, ISO-06; 03: ISO-05, ISO-07; 04: ISO-04, ISO-05, ISO-07; 05: ISO-04, ISO-05, ISO-06, ISO-07; 06: ISO-04, ISO-05; 07: ISO-06, ISO-07) covers all four. No orphaned requirement is mapped to Phase 34. ISO-02 is superseded by ISO-04 and mapped to Phase 33, so it is out of scope.

| Requirement | Source Plans | Description (REQUIREMENTS.md) | Status | Evidence |
|-------------|--------------|-------------------------------|--------|----------|
| ISO-04 | 34-01, 34-02, 34-04, 34-05, 34-06 | Projection is a single GM-owned setting broadcast live; player terminal has no controls; editor keeps a private view | SATISFIED | Truths 1, 7, 12; mount audit |
| ISO-05 | 34-01, 34-02, 34-03, 34-04, 34-05, 34-06 | GM rotates in 90 degree steps as an offset on the authored rotation; iso keeps true 30 degree axes at every step | SATISFIED | Truths 2, 3, 8, 9, 12 |
| ISO-06 | 34-02, 34-05, 34-07 | `default_view` applies on location change only; deck switches keep the view; broadcast view persists | SATISFIED | Truths 10, 11, 13. Somnus UAT depends on an uncommitted fixture (coincidental_reliance_items) |
| ISO-07 | 34-03, 34-04, 34-05, 34-07 | Every element renders and hit-tests at every projection and rotation; rotation fades; projection cuts; drag cancelled | SATISFIED in code; paint-level behavior routed to human | Truths 4, 5, 6, 13. Truths 5 and 6 are PRESENT_BEHAVIOR_UNVERIFIED |

### Anti-Patterns Found

No debt markers (`TBD`, `FIXME`, `XXX`) and no `TODO`, `HACK` or `PLACEHOLDER` in any covered implementation file. The debt-marker gate passes.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/components/gm/views/useLocationMapBundle.ts` | ~124-130 | WR-01 (Phase 34 review): failed location load clears the unit and toasts; no retry | Warning | Matches the plan's specified failure behavior, so not a must-have failure. Review disposition still `open` |
| `src/components/gm/views/useLocationMapBundle.ts` | deck-map catch | WR-02 (Phase 34 review): deck-map refetch failure only logged | Warning (partly addressed) | The catch now reports through `onError` and settles the deck gate (Phase 35 WR-01 fix, commit b9132b7). Disposition still `open` in 34-REVIEW-DISPOSITION.md; developer should close it |
| `src/components/gm/views/EncounterView.tsx` | ~434-438 | WR-03: `latchedMapInputsRef` written in an effect and read during render | Warning | Works in the synchronous test harness. Not a must-have failure. Disposition `open` |
| `src/components/gm/views/EncounterView.tsx` | ~500-520 | IN-01: no visual frozen or loading indicator | Info | Disposition `open` |
| `src/components/domain/encounter/EncounterMapRenderer.tsx` | ~183-187 | IN-02: comment says padding keeps 44px; the inherited min-size does | Info | Disposition `open` |
| `src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx` | — | IN-03: no test for map-fail-first or deck-only refetch failure | Info | Partly covered by the Phase 35 deck-refetch tests. Disposition `open` |
| `data/ships/somnus/deckplan.yaml` | 4 | Uncommitted `default_view` line in the working tree | Info | Feeds the UAT Somnus checks. See coincidental_reliance_items |
| `.planning/ROADMAP.md` | Phase 34 header (line 135) | Status reads "Not started" while all seven plans are checked off | Info | Stale roadmap status; not a code defect |
| `data/test_stub.md`, `.planning/phases/36-…/` | — | Untracked | Info | Not part of this phase |

No new-scope 🛑 Blocker was found in the Phase 35 changes. Nothing was downgraded to advisory, so the `advisory:` list is empty.

## Human Verification Required

Items 1 to 3 are needed for the two behavior-unverified truths (5 and 6). Item 4 is the freeze gate, which Phase 35 changed. Item 5 is an optional glyph re-look.

### 1. Rotation fade and pan/zoom snap on the current build

**Test:** On the GM map press rotate-cw several times, switch projection, then repeat with `prefers-reduced-motion` enabled. Leave and re-enter the encounter view.
**Expected:** Each rotation fades briefly and pan/zoom re-fits at the snap. Projection change and reduced motion cut instantly. The map is never left invisible.
**Why human:** Pan/zoom reset at the snap, the reduced-motion rotation cut and unmount opacity have no DOM test. The October UAT pass (test 4) predates Phase 35.

### 2. Drag cancel on a broadcast change

**Test:** Open two consoles. Drag a token and a POI in one window while rotating or switching projection in the other. Repeat for top-down and iso at offsets 0, 90, 180 and 270.
**Expected:** The dragged token or POI snaps back to its cell with no move, no toast and no ghost.
**Why human:** The DOM drag-cancel test covers deck-only changes. Projection and offset changes reach the same cancel path but are not driven by a DOM test. The October UAT pass (test 3) predates Phase 35.

### 3. Location-change paint on the current build

**Test:** With DevTools network throttling, switch between a top-down ship and an iso/90 ship in both directions. Run A to B to C quickly. Switch decks inside one ship.
**Expected:** No top-down flash, no re-projected copy of the previous ship, no mixed rooms or hull. One cut to the new map. Requires the Somnus `default_view` line (see coincidental_reliance_items).
**Why human:** The render-recording tests pass, but paint timing is not testable in jsdom. The October UAT pass (test 9) predates Phase 35, which changed the path into the map.

### 4. Freeze-window controls on the current build

**Test:** Under throttling, switch to a new location, then switch deck inside a ship. While the new map loads, look at the rotate and projection buttons, REVEAL ALL / HIDE ALL, the deck picker and the token palette. Try to drag a token.
**Expected:** Rotate and projection controls are absent. REVEAL ALL, HIDE ALL and the deck picker are disabled. The token palette is hidden and tokens cannot be dragged. Everything returns when the new map appears. A failed deck refetch shows a toast and does not leave the controls disabled.
**Why human:** Phase 35 added the deck-mismatch term to `bundleIsCurrent`. Render tests pass. Whether the controls read as inert on screen is visual. The October UAT pass (test 10) predates this change.

### 5. Rotate glyph legibility and 360px cluster fit (optional re-look)

**Test:** Open `/gmconsole/`, start an ENCOUNTER with a grid deckplan, and read the bottom-left cluster.
**Expected:** The cluster reads `[⟲][ISO VIEW or TOP DOWN][⟳]`. Glyphs render as glyphs, not boxes; if they are boxes, switch `ROTATE_CCW_LABEL` and `ROTATE_CW_LABEL` in `EncounterMapRenderer.tsx` to `CCW` and `CW`. Every button is at least 44x44. At 360px the cluster fits and the legend is hidden.
**Why human:** Glyph legibility depends on the GM's font stack. The October UAT pass (test 8) predates Phase 35. The cluster code is unchanged since 5addc51.

## Gaps Summary

No must-have truth FAILED. No artifact is MISSING or STUB. No key link is NOT_WIRED. No blocker. Phase 35 did not regress any Phase 34 contract that was checked.

The phase goal is achieved in the current code. The status is `human_needed` because two must-have truths (5 and 6) are present and wired but not behaviorally proven at the paint and pointer level. Their residuals are listed as human items 1 to 3.

Notes for the orchestrator:
- The brief said the ROADMAP Goal field is empty. The current ROADMAP.md (line 136) has a populated Goal, and it matches the success criteria used here. The Phase 34 header still says "Not started" (line 135), which is stale.
- The Somnus `default_view` line is still uncommitted. Commit it or declare it a fixture before the UAT Somnus checks are re-run.
- Phase 34 review items WR-01, WR-02 (partly addressed), WR-03 and IN-01 to IN-03 remain `open` in `34-REVIEW-DISPOSITION.md`. They are triage items, not gap-closure blockers.

---

_Verified: 2026-11-20T18:56:20Z_
_Verifier: Claude (gsd-verifier)_
