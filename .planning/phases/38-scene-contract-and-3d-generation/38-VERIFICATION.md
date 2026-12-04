---
phase: 38-scene-contract-and-3d-generation
verified: 2026-12-04T05:50:26Z
status: human_needed
score: 8/8 truths verified; 1 behavior-unverified (phone fit, human)
verified_truths: 8
total_truths: 8
behavior_unverified: 1
overrides_applied: 0
covered_files:
  - .planning/phases/38-scene-contract-and-3d-generation/38-01-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-01-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-02-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-02-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-03-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-03-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-04-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-04-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-05-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-05-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-06-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-06-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-07-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-07-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-08-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-08-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-09-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-09-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-10-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-10-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-11-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-11-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-12-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-12-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-13-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-13-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-14-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-14-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-15-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-15-SUMMARY.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-16-PLAN.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-16-SUMMARY.md
  - codemaps/backend.md
  - codemaps/frontend.md
  - config/settings.py
  - core/data_loader.py
  - core/deck_rotation.py
  - core/encounter_utils.py
  - core/payload_builder.py
  - core/ship_scene.py
  - core/tests/fixtures/deck_rotation_vectors.json
  - core/tests/fixtures/ship_scene_base_alpha.json
  - core/tests/test_deck_rotation.py
  - core/tests/test_deckplan_passthrough.py
  - core/tests/test_encounter_hologram.py
  - core/tests/test_model_settings.py
  - core/tests/test_ship_scene.py
  - core/views/encounter.py
  - docs/schemas/schema-encounters.md
  - docs/schemas/schema-ships.md
  - src/components/domain/encounter/EncounterMapRenderer.tsx
  - src/components/domain/encounter/EncounterView.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.rotationRefusal.test.tsx
  - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
  - src/components/domain/encounter/__tests__/deckplanFault.test.ts
  - src/components/domain/encounter/deckplanFault.ts
  - src/components/domain/hologram/HologramCanvas.tsx
  - src/components/domain/hologram/ShipHologram.tsx
  - src/components/domain/hologram/ShipHologramView.css
  - src/components/domain/hologram/ShipHologramView.tsx
  - src/components/domain/hologram/__tests__/HologramCanvas.boundary.test.tsx
  - src/components/domain/hologram/__tests__/hologramStyle.test.ts
  - src/components/domain/hologram/hologramStyle.ts
  - src/components/domain/ship3d/GeneratedShip.tsx
  - src/components/domain/ship3d/Ship3DView.tsx
  - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
  - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
  - src/components/domain/ship3d/scene/__tests__/areaGoldens.test.ts
  - src/components/domain/ship3d/scene/__tests__/buildParts.test.ts
  - src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts
  - src/components/domain/ship3d/scene/__tests__/contract.test.ts
  - src/components/domain/ship3d/scene/__tests__/deckPlate.test.ts
  - src/components/domain/ship3d/scene/__tests__/deckRotation.test.ts
  - src/components/domain/ship3d/scene/__tests__/doorGoldens.test.ts
  - src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts
  - src/components/domain/ship3d/scene/__tests__/hullShell.test.ts
  - src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts
  - src/components/domain/ship3d/scene/__tests__/parity.test.ts
  - src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts
  - src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts
  - src/components/domain/ship3d/scene/__tests__/sceneFault.test.ts
  - src/components/domain/ship3d/scene/__tests__/sceneInput.test.ts
  - src/components/domain/ship3d/scene/__tests__/tracer.test.ts
  - src/components/domain/ship3d/scene/buildSceneModel.ts
  - src/components/domain/ship3d/scene/contract.ts
  - src/components/domain/ship3d/scene/deckRotation.ts
  - src/components/domain/ship3d/scene/generate/buildParts.ts
  - src/components/domain/ship3d/scene/generate/doors.ts
  - src/components/domain/ship3d/scene/generate/floors.ts
  - src/components/domain/ship3d/scene/generate/hull.ts
  - src/components/domain/ship3d/scene/generate/rooms.ts
  - src/components/domain/ship3d/scene/generate/shapes.ts
  - src/components/domain/ship3d/scene/geometryKey.ts
  - src/components/domain/ship3d/scene/sceneFault.ts
  - src/components/domain/ship3d/scene/sceneInput.ts
  - src/components/domain/ship3d/scene/windingNormalise.ts
  - src/components/domain/ship3d/surfaceChoice.ts
  - src/components/gm/EncounterPanel.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
  - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
  - src/components/gm/views/deckplan/RotationWarningStrip.tsx
  - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.rotationWarnings.test.tsx
  - src/components/gm/views/deckplan/__tests__/rotationWarnings.test.ts
  - src/components/gm/views/deckplan/rotationWarnings.ts
  - src/components/gm/views/useLocationMapBundle.ts
  - src/entries/SharedConsole.tsx
  - src/services/encounterApi.ts
  - src/types/encounterMap.ts
  - src/types/gmConsole.ts
covered_digest: "v4:sha256:3f13f4f3383c445015cc9c673161528af52b86d5288f22339e94b6e62af4d0bd"
re_verification:
  previous_status: gaps_found
  previous_score: "4/6 (4 roadmap success criteria verified; 2 plan must-have truths FAILED)"
  gaps_closed:
    - "Gap 1 (WR-01): with the dev switch on, a deck map with no usable ship centre, or with nothing to draw, falls back to the 2D map (surfaceChoice show3D now requires hasCentre and drawable; both EncounterView callers pass them)"
    - "Gap 2 (WR-02): a non-finite deck rotation reaches every payload and listing as the string NaN, Infinity or -Infinity (wire_rotation at all six raw sites), so a strict JSON parse succeeds and every client refuses the deckplan"
    - "WR-03: the 3D fault gate fails closed when a rotation or door validator throws (sceneFault failClosed)"
    - "WR-04: the room accent is part of the model key, so an accents-only change rebuilds and repaints the generated ship"
  gaps_remaining: []
  regressions: []
warnings:
  - id: WR-05
    status: WARNING
    truth: "Surface choice must never take down the encounter view (plan 14 probe; incremental review 38-REVIEW.md)"
    detail: "drawableOf(gmInput, true) is memoised in the GM EncounterView (src/components/gm/views/EncounterView.tsx:491) with no dev3d guard, and gmInput (L483-489) is built whenever the bundle is current. So buildSceneModel now runs on every GM bundle with the dev switch OFF. Before plan 14 the switch-off GM path never built a scene model. A throw there is not caught on that path. Probe (temporary test, removed): a room with polygon [1, 2] on any deck throws 'number 1 is not iterable' from drawableOf and buildSceneModel. The 2D renderer throws on the same polygon only when that deck is the active one (EncounterMapRenderer.tsx:899), so for a non-active deck this is a new failure on the live path. Needs malformed authored geometry, which the loader does not validate. Not a blocker. The orchestrator's note that this is 'not a new failure mode' holds for the dev-switch-on path only. Fix: wrap drawableOf in try/catch returning false (as the review suggests), and/or gate the GM drawable memo on activeView.dev_3d === true."
behavior_unverified_items:
  - truth: "The whole deck stack of a multi-deck ship stays inside a phone-sized viewport (plan 12 overflow backstop, plan 10 Bounds fit)"
    test: "With JANUS_DEV_3D=True, run pnpm run build, restart the server, hard refresh (Ctrl+Shift+R), open campaign/ship on a phone-sized viewport in the player display"
    expected: "The whole deck stack is visible inside the view without clipping at the top or bottom"
    why_human: "The Bounds camera fit is a WebGL behaviour. The headless tests assert the stack height formula (maxLevel - lowestLevel + 1) * deckSpacing only, not the on-screen fit"
coincidental_reliance_items: []
advisory:
  - finding: "Non-finite numbers other than rotation still reach the wire as bare NaN or Infinity: current_deck unit_size and level, room rect coordinates, and the generic GM field read (core/views/gm_data_files.py:254). core/sse_broadcaster.py serialises with json.dumps at its default allow_nan."
    category: other
    reason: "Outside the GEN-02 rotation rule that this phase's fix covers. The 38-15 must-have 'no active-view payload and no deck-listing response carries a bare NaN token' is worded for every field but is met only for rotation. An authored non-finite value would drop the SSE event for every viewer of that location. Resolution: a follow-up that applies the same string wire form to these fields, or a finite-only check at the SSE boundary."
    evidence_status: "code-read plus a json.dumps probe that emits a bare NaN for unit_size and rect x; not reproduced through the loader"
human_verification:
  - test: "Gap 1 on a real display: with JANUS_DEV_3D=True, run pnpm run build, restart the server, hard refresh (Ctrl+Shift+R). Open a location whose deckplan has a deck with rooms and no grid centre (no model_settings grid_center, no model.glb). Check the player display and the GM tactical map."
    expected: "The 2D map draws on both displays. No WebGL canvas mounts and no blank pane appears. Restore the deckplan afterwards."
    why_human: "The component tests mock Ship3DView. Only a real browser shows that no canvas mounts and that the 2D map is what is drawn."
  - test: "Gap 2 on a real display: an uncommitted copy of a deckplan with rotation: .nan on one deck, with JANUS_DEV_3D on and off. Check the player display and the GM console."
    expected: "The player sees DECKPLAN DATA CORRUPT with fixed text only. The GM sees the line '<deck id>: rotation NaN' with the closing line. The browser console shows no JSON parse error, and the update is not dropped. Restore the deckplan afterwards."
    why_human: "The server-side strict parse is proven. The browser's SSE handling and the rendered fault screen need a live session."
  - test: "WR-04 repaint: with JANUS_DEV_3D=True on a map without model.glb that has a room accent, change only the accent in the deckplan's model settings and refresh."
    expected: "The room colour changes with no change to the room geometry."
    why_human: "The model key change and the part rebuild are unit-tested. The React memo and the WebGL repaint are a render path only a browser exercises."
  - test: "Carried forward from the prior report: stacked decks, stepped hull shells with caps, door bars and hidden rooms on campaign/ship and base_alpha (player and GM); rotation orientation at 90 on 3D against the 2D map; two decks with different rotations (fault screens on 2D and 3D, GM exact lines, editor ROTATION WARNING row); dev switch off and on for a map with model.glb and one without (DEV caption on the glb path); live hide-room and lock-door updates across two displays; phone-sized fit (see behavior_unverified_items)."
    expected: "As described in the phase's plan human-checks. Plan 06's human-check refers to the legacy GM 3D HOLO toggle that plan 12 removed. It cannot be run as written; use the glb path on the player display under the dev switch instead."
    why_human: "Visual fidelity, screen orientation, live multi-display state and WebGL layout cannot be checked headlessly."
---

# Phase 38: Scene Contract and 3D Generation Verification Report

**Phase Goal:** Any deckplan without a model renders as a 3D ship generated in the browser (stacked decks, rooms of every shape, doors, a default hull from the hull polygons), built on one headless-tested scene contract that Blender and the glb adapter later share.
**Verified:** 2026-12-04T05:50:26Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure (plans 38-14, 38-15, 38-16). HEAD fc6f3ab.

## Verdict

Both blockers from the prior verification are closed in the code, and each now has a test that fails on the old behaviour. The two review warnings that the gap plans targeted (WR-03, WR-04) are closed too. No must-have truth is FAILED, no artifact is missing or a stub, and every key link is wired. The status is `human_needed`, not `passed`, because the phase's own human checks (WebGL rendering, the browser fault screens, and the accent repaint) cannot be run headlessly. The one new warning, WR-05, is not a blocker, but it is a real live-path exposure on the dev-switch-off GM console (see Warnings).

## Scope Note: The Dev Switch

The ROADMAP goal sentence does not mention the dev switch. CONTEXT.md locks the 3D view behind a developer-only switch (D-07), keeps live play on 2D (D-15), and ROADMAP success criterion 4 is written to match. This report treats "renders" in the goal as "renders with the switch on", with live play unchanged. Please confirm this reading. If the goal means 3D for live play, that is a scope change, not a gap in this phase.

## Re-verification: Previous Gaps

| Prior item | Prior status | Now | Evidence |
|------------|--------------|-----|----------|
| Gap 1 / WR-01: blank pane with the dev switch on and no usable centre (plan 06 empty-state truth) | FAILED (BLOCKER) | VERIFIED | `surfaceChoice.ts` L27-31: `show3D` returns `deckCount >= 1 && hasCentre === true && drawable === true` for a deck map (a glb map still returns true first, D-08/D-15). `hasCentreOf` (L40-42) is `Array.isArray(gridCenter)`, the same truthiness `buildSceneModel` uses. `drawableOf` (L49-57) builds the model `Ship3DView` would build for this viewer, so a faulted map or one with a node counts. Both callers pass both fields: player `src/components/domain/encounter/EncounterView.tsx` L208-215 and GM `src/components/gm/views/EncounterView.tsx` L491-497. `hasCentre` and `drawable` are required booleans, so tsc rejects an omitted check. Component tests: player `EncounterView.dev3d.test.tsx` L156 ("falls back to the 2D map ... no usable centre"), GM `EncounterView.dev3d.test.tsx` L234. Unit tests: `surfaceChoice.test.ts` L51 "is false for a deck map with no usable centre (Gap 1)". All pass in the targeted run below. |
| Gap 2 / WR-02: non-finite deck rotation sent as bare NaN or Infinity, so the browser drops the SSE event and no fault screen appears (plans 02 and 05 refusal rule) | FAILED (BLOCKER) | VERIFIED | `core/deck_rotation.py` L158-180: `wire_rotation` and `with_wire_rotation` spell each non-finite float as 'NaN', 'Infinity' or '-Infinity'. They return the same object when nothing is non-finite, and copy otherwise (the loader dict is never mutated). Applied at every raw site: `payload_builder.py` L100 (`current_deck`, default deck), L106 (`ship_deck_all_decks`), L232 (`current_deck` on the ship deck path), `encounter_utils.py` L241 (adjacent ghost), `views/encounter.py` L477 (GM map-data `current_deck`) and L537 (GM all-decks listing). `data_loader.py` is unchanged and still stamps `rotation_structure_fault` on every deck (L810-816). Independent probe in this verification: `json.dumps` of the wire form strict-parses (`parse_constant` raising), the wired decks classify as `invalid` under `rotation_fault_kind`, and the input decks are unchanged. The string form is invalid on the client too: `deckRotation.ts` `normalizedRotation` returns null for a non-number. The 2D wrapper `EncounterMapRenderer.tsx` L327-351 refuses before the inner renderer (and its rotation arithmetic) mounts. |
| WR-03: fault gate fails open when a validator throws (T-38-30) | WARNING | VERIFIED | `sceneFault.ts` L94-101 `failClosed(label, compute)` returns true on a throw and logs `ship3d:` via `console.error`. The rotation and door checks now run through it (L116-117). The fail-soft `safe` helper is kept only for the GM detail lines (L85-91, L105-110), so the fault screen never loses its text. `sceneFault.failClosed.test.ts` (7 cases, the module mocks isolated in their own file) passes. |
| WR-04: accents-only change does not repaint (model key omits accent) | WARNING | VERIFIED | `buildSceneModel.ts` L138-142: the room key part includes `accent: node.userData.accent`. Hidden rooms never reach a player's model (T-38-39), so their accents cannot move a player key. Tests: `buildSceneModel.test.ts` "the model key and accents" (L205-...) and `buildParts.test.ts` "an accents-only change builds parts with the new accent colour" both pass. The React repaint path (`GeneratedHologram` memo compares `model.key`, `HologramCanvas resetKey={model.key}`, `GeneratedShip` `useMemo` on `model.key`) is code-read, and its browser check is listed under human verification. |

## Goal Achievement

### Roadmap Success Criteria (roadmap contract)

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | With the dev switch on, a deckplan with no model.glb shows deck plates, room floors, outlines and door markers for rect, chamfered, polygon-with-holes and circle rooms | VERIFIED (regression) | `scene/generate/shapes.ts` builds all four kinds; `floors.ts` and `doors.ts` are wired through `buildParts.ts` into `GeneratedShip.tsx`. Pinned by `areaGoldens`, `doorGoldens`, `deckPlate`, `nodeCount` (demeter 143, cronus 167, base_alpha). In the targeted run these suites are within the ship3d directory. |
| 2 | Stacked decks at their levels with configured spacing; `rotation` honoured as one ship; mixed rotations refused (player fault screen, exact GM message) | VERIFIED | Mixed rotations: unchanged and passing (`deckRotation`, `rotationWarnings`, `EncounterMapRenderer.rotationRefusal`). Non-finite rotations: now closed (Gap 2 above). |
| 3 | A map with hull polygons gets a default hull of stacked shells that wraps every floor | VERIFIED (regression) | `generate/hull.ts` `hullShellOutlines` and `hullShellRange`; `hullShell` tests pass. Visual check pending (human). |
| 4 | GM 3D toggle gone; 3D reachable only via dev switch; live play 2D (glb maps included while off); glb maps keep ShipHologram when on | VERIFIED (regression) | `show3D` returns false for dev3d off. The player `sceneInput` is null with the switch off (`EncounterView.tsx` L197-199). See WR-05 for a switch-off exposure on the GM side, which affects the exception path only and not the rendered surface. Dev-switch component tests pass. |

**Roadmap score:** 4/4 verified.

### Plan Must-Have Truths

| # | Truth (source) | Status | Evidence |
|---|----------------|--------|----------|
| A | Plan 06 empty-state, and plan 14 truths 1, 2, 3, 5, 6: a centre-less or empty deck map keeps the 2D branch; a faulty map with no centre keeps the 2D refusal; the GM is never affected by hidden rooms (D-09) | VERIFIED | Gap 1 above. `surfaceChoice.test.ts` (30 tests), player `EncounterView.dev3d.test.tsx` (16 tests), GM `EncounterView.dev3d.test.tsx` (14 tests) pass in the targeted run. |
| B | Plans 02 and 05: an invalid rotation (not 0, 90, 180 or 270; NaN and infinity invalid) is refused on every display, with the JSON-safe wire | VERIFIED | Gap 2 above. Python: `test_deck_rotation`, `test_deckplan_passthrough`, `test_ship_scene`, `test_encounter_hologram`, `test_model_settings` (158 tests, OK). Includes `NonFiniteRotationWireTests` with strict parsing on the encounter payload, the adjacent ghost, the ship-deck fields on every view type, the all-decks listing and the map-data endpoint. |
| C | Plan 10 T-38-30: the gate refuses a faulty deckplan on every path, including a throwing validator | VERIFIED | WR-03 above. |
| D | Plan 11 / 16 WR-04: an accents-only change repaints the generated ship | VERIFIED (model and parts); browser repaint human | WR-04 above. |

### Other Load-Bearing Truths (regression check)

| Truth (source) | Status | Evidence |
|----------------|--------|----------|
| JANUS_DEV_3D on only for exactly 'True' (plan 01) | VERIFIED (regression) | `config/settings.py`: `os.environ.get('JANUS_DEV_3D', 'False') == 'True'`. Not in the gap diff. |
| dev_3d true in every view type's payload (plan 01) | VERIFIED (regression) | `payload_builder.py` `dev_3d` in the shared `build()`. `test_dev_3d_true_for_every_view_type` passes in the targeted run (`test_encounter_hologram`). |
| grid_center is two numbers, null on empty or malformed input (plan 01) | VERIFIED (regression) | `core/ship_scene.py` `compute_grid_center`; `test_ship_scene` including the committed base_alpha fixture comparison, passing. |
| Rotation rule and loader flag on every deck (plan 02) | VERIFIED (regression) | `core/deck_rotation.py` `rotation_fault_kind`, `normalized_rotation`; `data_loader.py` L810-816 stamps the flag. `test_deck_rotation` (56 tests) passes. |
| model.yaml read safely (plan 04) | VERIFIED (regression) | Not in the gap diff; `test_model_settings` passes. |
| GM all-decks listing carries doors and model_settings, no fault flag (plan 04) | VERIFIED (regression) | `core/views/encounter.py` L528-546, now with `wire_rotation` on the rotation (L537). Passing. |
| Player fault gate cannot fail open on a stamped flag, with or without deck_hulls (plan 10) | VERIFIED (regression) | `sceneFault` reads `faultFlags` first (L116). `Ship3DView.test.tsx` (17 tests) passes. |
| Geometry keyed on content, not on revealed or door status (plan 03, 11) | VERIFIED (regression) | `geometryKey.test.ts` and `buildSceneModel.test.ts` pass. The key now includes the room accent (WR-04), which is the intended change. |
| Geometry disposed on key change or unmount (plan 11) | VERIFIED (regression) | `buildParts.test.ts` "disposes every geometry and material exactly once" passes. |
| Error boundary shows HOLOGRAM SIGNAL LOST, with the GM-only hint (plan 11) | VERIFIED (regression) | `HologramCanvas.boundary.test.tsx` passes (in the ship3d run). |
| Rotation sign matches the 2D projection at 90 (plan 08) | VERIFIED (test) | `rotationGolden.test.ts` passes. On-screen comparison is a human item. |
| Blender constants pinned (plan 08) | VERIFIED (regression) | `parity.test.ts` and `doorGoldens.test.ts` pass. |
| Schema docs updated (plans 02, 04, 15) | VERIFIED | `docs/schemas/schema-encounters.md` now has the wire-form paragraph, pinned by `SchemaDocRotationTests` (in the 779-test core run reported by the orchestrator). |
| GM edit row never blocks a save (plan 09) | VERIFIED (regression) | `RotationWarningStrip` is display-only; `rotationWarnings` tests pass. |

## Requirements Coverage

Requirement IDs declared across the 16 plans: GEN-01, GEN-02, GEN-04 (no others). Plan 14 declares GEN-01 and GEN-04; plan 15 declares GEN-02; plan 16 declares GEN-01 and GEN-02. REQUIREMENTS.md maps exactly these three to Phase 38 in its traceability table. GEN-03 (Phase 43) and GEN-05 (Phase 44) are out of scope and no Phase 38 plan claims them. No orphaned requirements.

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| GEN-01 | 01, 03, 06, 07, 08, 10, 11, 12, 13, 14, 16 | Deckplan without a model shows generated deck plates, room floors, outlines and door markers (rect, chamfered, polygon with holes, circle) | SATISFIED (dev-switch surface; visual check pending) | Criterion 1 above. Gap 1 (blank pane) is closed. |
| GEN-02 | 01, 02, 03, 04, 05, 08, 09, 10, 11, 12, 13, 15, 16 | Decks stack at level with spacing; rotation honoured as one; different rotations refused, including non-finite values | SATISFIED | Criterion 2 above. Gap 2 (non-finite rotation on the wire) is closed. The advisory item below concerns non-rotation fields and does not change this requirement. |
| GEN-04 | 07, 10, 11, 13, 14 | A map without a hull profile gets a default hull from its hull polygons | SATISFIED (visual check pending) | Criterion 3 above. Plan 14 keeps a hull-only player map on 3D (pinned by a test). |

REQUIREMENTS.md already marks GEN-01, GEN-02 and GEN-04 as Complete. The prior report said they could be Complete only after Gaps 1 and 2 closed; those gaps are now closed in code and tests, so no change to REQUIREMENTS.md is needed. The browser confirmation listed under human verification is still outstanding.

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `core/deck_rotation.py` | One Python rotation rule plus the wire form | VERIFIED | `wire_rotation`, `with_wire_rotation` (L158-180), imported by `payload_builder.py`, `encounter_utils.py` and `views/encounter.py`. |
| `core/encounter_utils.py` | Adjacent ghost with a wire rotation | VERIFIED | L241 uses `wire_rotation`. |
| `core/payload_builder.py` | Payload with wire rotation on every deck field | VERIFIED | L100, L106, L232 use `with_wire_rotation`. |
| `core/views/encounter.py` | GM listing and map-data with wire rotation | VERIFIED | L477, L537. |
| `src/components/domain/ship3d/surfaceChoice.ts` | show3D with required hasCentre and drawable | VERIFIED | Used by both EncounterView callers. |
| `src/components/domain/ship3d/scene/sceneFault.ts` | Fail-closed gate | VERIFIED | `failClosed` at L94-101, used at L116-117. |
| `src/components/domain/ship3d/scene/buildSceneModel.ts` | Accent in the room key | VERIFIED | L138-142. |
| `src/components/domain/ship3d/scene/contract.ts` and `generate/*.ts` | Shapes, floors, rooms, doors, hull, buildParts | VERIFIED | Unchanged by the gap plans; regression tests pass. |
| `src/components/domain/ship3d/GeneratedShip.tsx` | R3F renderer keyed on `model.key` | VERIFIED | `useMemo` on `model.key` (L35-39). |
| `src/components/domain/ship3d/Ship3DView.tsx` | One 3D surface with the fault gate | VERIFIED | The `return null` at L114 is now reachable only for a non-deck, centre-less or empty glb-less model, which `show3D` no longer routes to 3D. |
| `src/components/domain/encounter/EncounterView.tsx` | Player surface choice | VERIFIED | Passes `hasCentre` and `drawable` (L208-215). |
| `src/components/gm/views/EncounterView.tsx` | GM surface choice | VERIFIED (with WR-05) | Passes `hasCentre` and `drawable` (L491-497). `gmDrawable` is not gated on the dev switch (see WR-05). |

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| payload_builder.py | deck_rotation.with_wire_rotation | `current_deck`, `ship_deck_all_decks`, ship `current_deck` | WIRED | L100, L106, L232. |
| encounter_utils.py | deck_rotation.wire_rotation | adjacent ghost rotation | WIRED | L241. |
| views/encounter.py | deck_rotation | all-decks listing and map-data `current_deck` | WIRED | L477, L537. |
| payload_builder.py | settings.JANUS_DEV_3D | `dev_3d` in `build()` | WIRED | Every view type. |
| data_loader.py | deck_rotation.rotation_fault_kind | loader stamp | WIRED | Stamps every deck; not changed in the gap plans. |
| sceneInput.ts | payload `model_settings`, `current_deck` flags | `readGridCenter`, `faultFlags` | WIRED | |
| EncounterView (player) | Ship3DView | `showShip3D` branch | WIRED | Centre and drawable checks now in `show3D` (Gap 1 closed). |
| EncounterView (GM) | Ship3DView | `showShip3D` branch | WIRED | As above. `gmDrawable` runs with the switch off (WR-05). |
| surfaceChoice.ts | buildSceneModel.ts | `drawableOf` builds the model Ship3DView builds | WIRED | Same call and same viewer kind. |
| Ship3DView | GeneratedShip via HologramCanvas | `GeneratedHologram` | WIRED | Memo compares `model.key`. |
| buildSceneModel.ts room key | GeneratedShip rebuild | `model.key` as the `useMemo` dependency | WIRED | Accent now in the key (WR-04). |
| sceneFault.ts | Ship3DView | `model.fault` into `DeckplanFaultScreen` | WIRED | |
| EncounterMapRenderer (2D) | rotation refusal | `rotationFaultLines` before the inner renderer | WIRED | A string `rotation` refuses the map (L327-351). |
| useSSE.ts | payload JSON | `JSON.parse` | WIRED | Non-finite rotation now arrives as a parseable string (Gap 2 closed). Non-rotation non-finite numbers still do not (advisory). |
| DeckplanPreviewPane | RotationWarningStrip | render | WIRED | |

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| GeneratedShip | model nodes | buildSceneModel from the payload or the all-decks listing | Yes (base_alpha, demeter, cronus pinned counts) | FLOWING |
| Ship3DView / surface choice | grid centre | `model_settings.grid_center` from `compute_grid_center` | Yes; null for an unusable deckplan, which now routes to 2D | FLOWING (Gap 1 closed) |
| Ship3DView / surface choice | drawable | `drawableOf` over the same model | Yes | FLOWING |
| Room accent colour | `userData.accent` | `model_settings.accents` | Yes at build, and now in the key | FLOWING (WR-04 closed) |
| 2D refusal | rotation string | `current_deck.rotation` on the wire | `'NaN'` for a non-finite authored value | FLOWING (Gap 2 closed) |

## Behavioral Spot-Checks

Targeted runs in this verification. The orchestrator's full-suite runs are cited separately and were not repeated here.

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Gap-closure Vitest files (deckRotation, surfaceChoice, player and GM dev3d, sceneFault.failClosed, Ship3DView, buildSceneModel, buildParts) | `pnpm vitest run <8 files>` | 8 files, 197 tests, all pass | PASS |
| Python rotation, passthrough, ship scene, encounter hologram and model settings modules | `SECRET_KEY=test-only .venv/bin/python manage.py test core.tests.test_deck_rotation core.tests.test_deckplan_passthrough core.tests.test_ship_scene core.tests.test_encounter_hologram core.tests.test_model_settings` | 158 tests, OK | PASS |
| Wire form strict parse | Inline `json.dumps` of `with_wire_rotation` on `.nan`, `.inf`, `-.inf`, `90`, with `json.loads(parse_constant=...)` | Strict parse OK; wired decks classify `invalid`; input decks unchanged; finite deck is the same object | PASS |
| Malformed polygon throw (WR-05 probe) | Temporary Vitest file calling `drawableOf` and `buildSceneModel` on a polygon `[1, 2]`; file removed afterwards | Both throw `number 1 is not iterable` | CONFIRMS WARNING |
| TypeScript typecheck | `pnpm run typecheck` | No errors | PASS |
| Debt-marker scan | grep for TBD, FIXME, XXX over the phase's implementation files | None | PASS |
| Orchestrator (reported, not re-run here) | `pnpm run build`; `pnpm vitest run` (65 files, 1574 tests); `SECRET_KEY=test-only python manage.py test core` (779 OK, 2 skipped) | Reported as passing on HEAD 6d164c5 plus docs commits | PASS (reported) |

## Anti-Patterns

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/components/gm/views/EncounterView.tsx` | 483-491 | `drawableOf` runs on the GM bundle with the dev switch off, unguarded | WARNING | WR-05. Narrow: needs malformed room geometry on a non-active deck. |
| `src/components/domain/ship3d/surfaceChoice.ts` | 49-57 | `drawableOf` has no try/catch | WARNING | WR-05 (same). |
| `src/components/domain/ship3d/Ship3DView.tsx` and `surfaceChoice.ts` | 52 and 84-93 | The model is built twice per render path, so warnings and errors log twice | INFO | Review IN-01. Cosmetic. |
| `core/deck_rotation.py` | 119-148 | `_has_non_finite` and `_wired` stop at depth 8 | INFO | Review IN-02. Unreachable for a real rotation, which is a scalar. The advisory item covers the wider wire gap. |
| `core/views/encounter.py` | 528-546 | The all-decks listing exposes `doors` and unfiltered accents to every client | INFO | Review IN-03. Extends the accepted AR-35-01 exposure. |
| `core/views/gm_data_files.py` | 254 | Generic `?field=` read can return a non-finite value as bare NaN | INFO | Advisory item; GM-only read, not on a display path. |

Debt markers (TBD, FIXME, XXX, TODO, HACK, PLACEHOLDER) over the phase's implementation files: none.

### Code Review Disposition

The incremental review (38-REVIEW.md, commit 2c9793d) confirms WR-01 to WR-04 resolved. It raises WR-05, IN-01 and IN-02. IN-03 is carried from the first review. The disposition file (38-REVIEW-DISPOSITION.md) records WR-05, IN-01, IN-02 and IN-03 as open. This verification agrees with the review on WR-01 to WR-04, and adds the switch-off detail to WR-05 (see Warnings).

## Human Verification Required

These items are open. Run them from `pnpm run build`, a server restart, and a hard refresh (Ctrl+Shift+R). Each comes from a gap plan's manual check or from the prior report.

1. **Gap 1 on real displays.** With `JANUS_DEV_3D=True`, open a location whose deckplan has a deck with rooms and no grid centre, and no model.glb. Check the player display and the GM tactical map. Expected: the 2D map draws on both, no canvas mounts, no blank pane. Restore the deckplan afterwards.
2. **Gap 2 on real displays.** Use an uncommitted copy of a deckplan with `rotation: .nan` on one deck, with the dev switch on and off. Expected: the player sees DECKPLAN DATA CORRUPT with fixed text only. The GM sees `<deck id>: rotation NaN` and the closing line. The browser console shows no JSON parse error and the update is not dropped. Restore the deckplan afterwards.
3. **WR-04 repaint.** With the dev switch on, on a map without model.glb that has a room accent, change only the accent in the deckplan's model settings and refresh. Expected: the room colour changes with no change to the room geometry.
4. **Carried forward from the prior report.** Stacked decks, stepped hull shells with caps, door bars and hidden rooms on `campaign/ship` and `base_alpha` (player and GM). Rotation orientation at 90 on 3D against the 2D map. Two decks with different rotations: fault screens on 2D and 3D, GM exact lines, editor ROTATION WARNING row. Dev switch off and on for a map with model.glb and one without. Live hide-room and lock-door updates across two displays. Phone-sized fit of `campaign/ship` (behavior_unverified_items). Note: plan 06's human-check refers to the legacy GM 3D HOLO toggle that plan 12 removed; use the glb path on the player display instead.

## Gaps Summary

**No blocking gaps remain.** Gap 1 (blank pane with no usable centre) and Gap 2 (non-finite rotation reaching the wire) are closed in code, and each has a test that fails on the old behaviour. WR-03 and WR-04 are closed.

**Warning (not blocking):** WR-05. `drawableOf` runs on the GM bundle with the dev switch off (`src/components/gm/views/EncounterView.tsx:491`). A malformed room polygon on a non-active deck would now throw out of the GM view on the live path, which the prior code did not do. Recommended fix before ship: wrap `drawableOf` in a try/catch that returns false (the review's suggestion), and/or gate the GM `gmDrawable` memo on `activeView.dev_3d === true`. Either change is small and does not affect the 3D path.

**Advisory (not blocking):** non-rotation non-finite numbers still reach the wire bare (see the advisory item in the frontmatter). The 38-15 must-have is worded for every field and is met only for rotation. This needs a decision on whether to widen the wire form in this phase or a follow-up.

**Recommended path:** fix WR-05 (small), run the four human checks above, then mark the phase passed. REQUIREMENTS.md can keep GEN-01, GEN-02 and GEN-04 as Complete.

---

_Verified: 2026-12-04T05:50:26Z_
_Verifier: Claude (gsd-verifier)_
