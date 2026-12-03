---
phase: 38-scene-contract-and-3d-generation
verified: 2026-12-03T20:37:41Z
status: gaps_found
score: 4/4 roadmap success criteria verified; 2 plan must-have truths FAILED (BLOCKER)
verified_truths: 4
total_truths: 6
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
  - codemaps/backend.md
  - codemaps/frontend.md
  - config/settings.py
  - core/data_loader.py
  - core/deck_rotation.py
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
covered_digest: "v4:sha256:a42fa180638d419afc7322ee677549759a8b45855ba2db43072f52d44da854a6"
gaps:
  - truth: "With JANUS_DEV_3D on, a map that has decks but no usable ship centre falls back to the 2D map; the 2D branch stays the only content (plan 06 empty-state truth)"
    status: failed
    reason: "show3D ignores the centre, so with the switch on and one deck holding a room, the 2D map is suppressed. buildSceneModel then returns zero nodes (no centre) and Ship3DView returns null. Nothing is drawn on the player display or the GM tactical map. No test covers this combination: surfaceChoice tests pass only a deck count, and the dev3d component tests cover zero decks only."
    artifacts:
      - path: "src/components/domain/ship3d/surfaceChoice.ts"
        issue: "show3D({dev3d, modelUrl, deckCount}) returns true for deckCount >= 1 with no centre check"
      - path: "src/components/domain/encounter/EncounterView.tsx"
        issue: "showShip3D (L208) hides the 2D branch (`viewMode === 'map' && !showShip3D`) while Ship3DView (L244) can render null"
      - path: "src/components/gm/views/EncounterView.tsx"
        issue: "showShip3D (L490) hides MapPreview (`: currentDeckMapData ? <MapPreview>`) while Ship3DView (L499) can render null"
      - path: "src/components/domain/ship3d/scene/buildSceneModel.ts"
        issue: "returns finish(empty) with zero nodes and no fault when centre is null"
      - path: "src/components/domain/ship3d/Ship3DView.tsx"
        issue: "`if (!model || model.nodes.length === 0) return null;` leaves a blank pane"
    missing:
      - "Add hasCentre (settings.gridCenter != null) to Show3DArgs and require it in show3D's deck branch, or fall back to 2D when the model would have zero nodes (a fault still keeps the fault screen)"
      - "Pass hasCentre from both callers (player EncounterView and GM EncounterView)"
      - "Add a component test: dev switch on, one deck with a room, gridCenter null, no glb: the 2D map renders and no canvas mounts"
  - truth: "An invalid deck rotation (including NaN and infinity) is refused on every display: the fault screen reaches players and the GM (plan 05 'a single deck with an invalid rotation is refused'; plan 02 'so every display refuses the map')"
    status: failed
    reason: "The loader stamps the flag correctly, but the raw authored rotation still reaches the wire. json.dumps writes a bare NaN token (reproduced: json.dumps of a parsed .nan gives {\"rotation\": NaN}, which strict JSON.parse rejects). The browser's useSSE catches the parse error and logs it, so the activeview update is dropped and no fault screen appears. The GM all-decks listing has the same raw value. The invalid-rotation fault screen is therefore unreachable for non-finite values. This is the review's WR-02, verified. The failure predates Phase 38 at the wire layer, but the phase's refusal rule depends on this path."
    artifacts:
      - path: "core/views/encounter.py"
        issue: "all-decks listing passes d.get('rotation', 0) raw (L536)"
      - path: "core/encounter_utils.py"
        issue: "adjacent-deck entry passes deck.get('rotation', 0) raw (L239); build_deck_hulls (L286) already uses _finite_number"
      - path: "core/payload_builder.py"
        issue: "current_deck is the raw loader dict, so a NaN rotation rides in the SSE payload"
      - path: "core/deck_rotation.py"
        issue: "the rule is correct (normalized_rotation rejects NaN and infinity); the defect is only at the wire"
    missing:
      - "Coerce non-finite rotations at the raw sites to a JSON-safe value (for example pass the value through _finite_number, or send the string form that the TS normalizedRotation already rejects) while keeping the rotation_structure_fault flag"
      - "Add a payload test with rotation: .nan on a deck that asserts the response parses under a strict JSON parse and that the flag is set"

warnings:
  - id: WR-03
    truth: "Fault gate refuses a faulty deckplan on every path (plan 10 threat T-38-30)"
    status: UNCERTAIN (WARNING)
    detail: "sceneFault wraps the rotation and door validators in safe(false, ...), so a validator that throws reads as no fault and the model draws. The flag path cannot fail open (it does not call a validator). Reachability on real data was not demonstrated: the 2D wrapper calls the same validators unguarded, so a throw there would reach the error boundary. Fix: return a fault (or log) when a validator throws."
  - id: WR-04
    truth: "Accent changes repaint the generated ship (no must-have literal; visible staleness)"
    status: WARNING
    detail: "userData.accent is baked into part.extras at build time, but nodeGeometryKeyPart for rooms omits it and GeneratedShip and Ship3DView memoise on model.key alone. An accents-only change in model.yaml leaves the colours stale until geometry changes or reload. Fix: include the accent in the room key part."

deferred: []

behavior_unverified: 1
behavior_unverified_items:
  - truth: "The whole deck stack of a multi-deck ship stays inside a phone-sized viewport (plan 12 overflow backstop, plan 10 Bounds fit)"
    test: "With JANUS_DEV_3D=True, hard refresh (Ctrl+Shift+R), open a multi-deck ship (campaign/ship) on a phone-sized viewport in the player display"
    expected: "The whole deck stack is visible inside the view without clipping at the top or bottom"
    why_human: "The Bounds camera fit is a WebGL behaviour. The headless tests assert the stack height formula (maxLevel - lowestLevel + 1) * deckSpacing only, not the on-screen fit"

human_verification:
  - test: "Stacked decks, stepped hull shells, door bars and hidden-room treatment on campaign/ship and base_alpha (player and GM)"
    expected: "Decks stacked at their levels with spacing; hull shells step between decks with faint caps; door bars sit in doorways; hidden rooms are absent for the player and dimmed at 0.22 for the GM; other decks dim at 0.3"
    why_human: "Visual fidelity in a real WebGL context"
  - test: "Rotation orientation: copy a deckplan (uncommitted) with rotation: 90 on every deck and compare the 3D orientation with the 2D top-down map"
    expected: "The 3D ship turns the same way as the 2D map at 90 (the sign golden pins the math; the screen must agree)"
    why_human: "Screen orientation comparison across two renderers"
  - test: "Two decks with different rotations on 2D and 3D, plus the editor"
    expected: "The DECKPLAN DATA CORRUPT screen on the 2D map and the 3D surface; the GM sees the exact lines; the editor shows the ROTATION WARNING row"
    why_human: "Rendered fault screens and editor layout"
  - test: "Dev switch off, then on, on a location with a model.glb (and one without)"
    expected: "Switch off: every display shows the 2D map only, no canvas, no 3D control anywhere. Switch on: glb maps show the Blender model with the DEV caption; glb-less maps show the generated ship"
    why_human: "Live-display state across a server restart and hard refresh"
  - test: "Hide a room on the GM console, lock a door"
    expected: "The room disappears for the player and dims for the GM; the locked door bar turns the hazard colour, with no geometry rebuild"
    why_human: "Interactive live update across two displays"
  - test: "Phone-sized viewport fit (see behavior_unverified_items)"
  - note: "plan 06's human-check refers to the legacy GM 3D HOLO toggle, which plan 12 removed. It cannot be run as written. The equivalent check is the glb path on the player display under the dev switch (plan 12)."

coincidental_reliance_items: []
---

# Phase 38: Scene Contract and 3D Generation Verification Report

**Phase Goal:** Any deckplan without a model renders as a 3D ship generated in the browser (stacked decks, rooms of every shape, doors, a default hull from the hull polygons), built on one headless-tested scene contract that Blender and the glb adapter later share.
**Verified:** 2026-12-03T20:37:41Z
**Status:** gaps_found
**Re-verification:** No (initial verification)

## Verdict

The phase's core deliverable exists and is wired end to end: the server `grid_center`, `dev_3d` and `model_settings` payloads; the loader rotation stamp; a pure scene contract; the room, door, deck-plate and hull generators; the Ship3DView/GeneratedShip renderer; and the dev-switch surfaces on the GM and player displays. The phase's own tests pass, and the typecheck is clean. Four roadmap success criteria are met on the code paths they name.

Two plan must-have truths fail, and both are reproduced in code. Each is narrow, and each has a small, specific fix. Per the rubric, both are BLOCKERS, so the status is `gaps_found`, not `passed`. Neither blocker touches the rect, chamfer, polygon, circle, door, or stacking paths on well-formed data.

## Scope Note: The Dev Switch

The ROADMAP goal sentence does not mention the dev switch. However, CONTEXT.md locks the 3D view behind a developer-only switch (D-07), keeps live play on 2D (D-15), and ROADMAP success criterion 4 is written to match. The delivered behaviour follows those locked decisions. This report treats "renders" in the goal as "renders with the switch on", with live play unchanged. Please confirm this reading. If the goal means 3D for live play, that is a scope change, not a gap in this phase.

## Goal Achievement

### Roadmap Success Criteria (roadmap contract)

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | With the dev switch on, a deckplan with no model.glb shows deck plates, room floors, outlines and door markers for rect, chamfered, polygon-with-holes and circle rooms | VERIFIED | `scene/generate/shapes.ts` builds all four kinds (chamfer via `roomChamferedPolygon`, holes via `ringFromPairs`, circle at `CIRCLE_SEGMENTS = 48`); `floors.ts` (deck plate) and `doors.ts` (door bars) are wired through `buildParts.ts` into `GeneratedShip.tsx`. Tests: `areaGoldens` (every footprint kind within 0.5% of analytic area), `doorGoldens`, `deckPlate`, `nodeCount` (pinned demeter 143, cronus 167, base_alpha). |
| 2 | Stacked decks at their levels with configured spacing; `rotation` honoured as one ship; mixed rotations refused (player fault screen, exact GM message) | VERIFIED | `contract.ts` `deckFloorY = (level - lowestLevel) * spacing`; `resolveDeckSpacing` fallback to 3.2 with one warn; `GeneratedShip` applies `shipRootRotationY(model.rotationDeg)` to one root group; `core/deck_rotation.py` and `deckRotation.ts` share `core/tests/fixtures/deck_rotation_vectors.json`; `sceneFault` and `Ship3DView` refuse mixed rotations. Note: the non-finite rotation sub-case fails (see Gap 2). |
| 3 | A map with hull polygons gets a default hull of stacked shells (shared outline plus each deck's additions, side walls with faint caps) that wraps every floor | VERIFIED | `generate/hull.ts` `hullShellOutlines` (`mergeHulls` shared plus deck hull) and `hullShellRange` (floor to next distinct level, top deck rises by spacing); caps use group 0 with the `hull_cap` style (`hologramStyle.ts` case `hull_cap`, fill only). Tests: `hullShell` (group 0 caps, group 1 walls, area and perimeter checks). Visual check pending (human). |
| 4 | GM 3D toggle gone; 3D reachable only via dev switch; live play 2D (glb maps included while off); glb maps keep ShipHologram when on | VERIFIED | No `showHologram`, `HOLO MAP` or `3D HOLO` string remains in `src/**` (non-test). `show3D` returns false for dev3d off. Player and GM `EncounterView.dev3d.test.tsx` cover switch off, glb with switch off, and glb routed to ShipHologramView with the switch on. Server `encounter_hologram` field and endpoint retained (plan 01/12/13 requirement). |

**Roadmap score:** 4/4 verified.

### Plan Must-Have Truths (failed)

| # | Truth (source) | Status | Evidence |
|---|----------------|--------|----------|
| A | Plan 06, empty-state: a null ship centre never mounts the 3D canvas and the 2D branch stays the only content | FAILED (BLOCKER 1) | See Gap 1. Code verified in `surfaceChoice.ts`, both `EncounterView` callers, `buildSceneModel.ts`, `Ship3DView.tsx`. |
| B | Plans 02 and 05: an invalid rotation (not exactly 0, 90, 180 or 270; NaN and infinity are invalid per the rule) is refused on every display | FAILED (BLOCKER 2) | See Gap 2. Reproduced: `json.dumps` writes a bare `NaN`; `useSSE.ts` catches the parse error and drops the update. |

### Other Load-Bearing Truths (verified)

| Truth (source) | Status | Evidence |
|----------------|--------|----------|
| JANUS_DEV_3D on only for exactly 'True' (plan 01) | VERIFIED | `config/settings.py`: `os.environ.get('JANUS_DEV_3D', 'False') == 'True'`. |
| dev_3d true in every view type's payload (plan 01) | VERIFIED | `payload_builder.py` L134 sets `dev_3d` in the shared `build()`. Test `test_dev_3d_true_for_every_view_type` passes. |
| grid_center is two numbers, null on empty or malformed input, base_alpha = [9.5, 6] (plan 01) | VERIFIED | `core/ship_scene.py` `compute_grid_center`, `_finite`, `_points`; `test_ship_scene` and the committed fixture comparison `test_base_alpha_payload_matches_committed_fixture`. |
| The rotation rule and the flag stamped on every deck (plan 02) | VERIFIED | `core/deck_rotation.py` `rotation_fault_kind`, `normalized_rotation`; `data_loader.py` stamps `rotation_structure_fault` on every deck; `log_rotation_issue` dedupes per file version. Test run: `test_deck_rotation` passes. |
| model.yaml read safely (plan 04) | VERIFIED | `read_model_settings` uses `yaml.safe_load` only, a containment check on the resolved path, a symlink refusal, and a 256 KB cap; no `yaml.load(` exists in `core/`. Hidden room ids filtered by `filter_accents_for_player`. |
| GM all-decks listing carries doors and model_settings, no fault flag (plan 04) | VERIFIED | `core/views/encounter.py` L528-546. |
| Player fault gate cannot fail open on a stamped flag, with or without deck_hulls (plan 10) | VERIFIED | `sceneFault` reads `faultFlags` first; `Ship3DView.test.tsx` "a one-deck player payload with a stamped flag never reaches a canvas". |
| Fault gate cannot fail open when a validator throws (plan 10, threat T-38-30) | WARNING | See WR-03. `safe(false, ...)` in `sceneFault.ts`. |
| Geometry keyed on content, not on revealed or door status (plan 03, 11) | VERIFIED | `geometryKey.test.ts` (stable across parses, changes on edge move, no Web Crypto). Key parts exclude `revealed` and door status. |
| Geometry disposed on key change or unmount (plan 11) | VERIFIED | `buildParts.test.ts` "disposes every geometry and material exactly once"; `GeneratedShip` `useEffect` cleanup. |
| Error boundary shows HOLOGRAM SIGNAL LOST, with the GM-only hint (plan 11) | VERIFIED | `HologramCanvas.boundary.test.tsx` (suite passes). |
| Rotation sign matches the 2D projection at 90 (plan 08) | VERIFIED (test) | `rotationGolden.test.ts` "turns grid +x toward screen +y at 90 degrees, as the 2D map does". On-screen comparison is a human item. |
| Blender constants pinned (plan 08) | VERIFIED | `parity.test.ts` and `doorGoldens.test.ts` read `tools/blender/holo_lib.py` and `deckplan_to_blend.py`. `CIRCLE_SEGS`, `DOOR_H`, `DOOR_T`, `FLOOR_T`, `ROOM_T`, and the 3.2 default match `contract.ts`. |
| Schema docs updated (plans 02, 04) | VERIFIED | `docs/schemas/schema-encounters.md` (single rotation rule, rotation_offset deferral); `docs/schemas/schema-ships.md` (model.yaml read by the app, hull_profile and nacelles Blender-only, dev switch wording). |
| GM edit row never blocks a save (plan 09) | VERIFIED | `RotationWarningStrip` is display-only; the rotation check is not in any save path. |

## Requirements Coverage

Requirement IDs declared across all 13 plans: GEN-01, GEN-02, GEN-04 (no others). REQUIREMENTS.md maps exactly these three to Phase 38. GEN-03 (Phase 43) and GEN-05 (Phase 44) are correctly out of scope and are not claimed by any Phase 38 plan. No orphaned requirements.

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| GEN-01 | 01, 03, 06, 07, 08, 10, 11, 12, 13 | Deckplan without a model shows generated deck plates, room floors, outlines and door markers (rect, chamfered, polygon with holes, circle) | SATISFIED (dev-switch surface; visual check pending) | Criterion 1 above. Caveat: Gap 1 (blank pane on the dev surface with a null centre). |
| GEN-02 | 01, 02, 03, 04, 05, 08, 09, 10, 11, 12, 13 | Decks stack at level with spacing; rotation honoured as one; different rotations refused | SATISFIED (mixed and valid cases); PARTIAL for non-finite rotations | Criterion 2 above. Caveat: Gap 2 (NaN and infinity not refused on displays). |
| GEN-04 | 07, 10, 11, 13 | A map without a hull profile gets a default hull from its hull polygons | SATISFIED | Criterion 3 above. |

REQUIREMENTS.md currently marks GEN-01, GEN-02 and GEN-04 as Complete. This verification supports Complete only after Gaps 1 and 2 are closed.

## Required Artifacts

All phase artifacts listed in the plans exist, are substantive (not stubs), and are imported by their consumers:

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `core/ship_scene.py` | grid_center, model_settings, read_model_settings | VERIFIED | Imported by `payload_builder.py` and `views/encounter.py` |
| `core/deck_rotation.py` | One Python rotation rule | VERIFIED | Imported by `data_loader.py` |
| `config/settings.py` | JANUS_DEV_3D | VERIFIED | Read by `payload_builder.py` |
| `core/tests/fixtures/ship_scene_base_alpha.json` | Committed payload projection | VERIFIED | Compared with the live payload every run |
| `core/tests/fixtures/deck_rotation_vectors.json` | Shared golden | VERIFIED | Read by Python and TS tests |
| `src/components/domain/ship3d/scene/contract.ts` | Pure contract | VERIFIED | Imported by buildSceneModel, generators, GeneratedShip |
| `src/components/domain/ship3d/scene/buildSceneModel.ts` | Viewer-aware model | VERIFIED | Imported by Ship3DView and GM and player adapters |
| `src/components/domain/ship3d/scene/generate/*.ts` | Shapes, floors, rooms, doors, hull, buildParts | VERIFIED | `buildParts` imports all of them; `GeneratedShip` imports `buildParts` |
| `src/components/domain/ship3d/GeneratedShip.tsx` | R3F renderer | VERIFIED | Rendered by Ship3DView inside HologramCanvas |
| `src/components/domain/ship3d/Ship3DView.tsx` | One 3D surface with the fault gate | VERIFIED (with Gap 1) | Used by both EncounterView callers |
| `src/components/domain/ship3d/surfaceChoice.ts` | show3D | VERIFIED (with Gap 1) | Used by both callers; missing centre check |
| `src/components/domain/hologram/HologramCanvas.tsx` | Shared canvas, bloom, boundary | VERIFIED | Used by ShipHologramView and GeneratedHologram |
| `src/components/gm/views/deckplan/RotationWarningStrip.tsx` | Editor row | VERIFIED | Used by DeckplanPreviewPane |

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| payload_builder.py | ship_scene.model_settings_for_player | call in `_add_encounter_location` | WIRED | Try/except with a fallback to the centre |
| payload_builder.py | settings.JANUS_DEV_3D | `dev_3d` in `build()` | WIRED | Every view type |
| data_loader.py | deck_rotation.rotation_fault_kind | loader stamp | WIRED | Stamps every deck |
| views/encounter.py all-decks | ship_scene.model_settings_for_gm | `model_settings` key | WIRED | |
| sceneInput.ts | payload `model_settings`, `current_deck` flags | `readGridCenter`, `faultFlags` | WIRED | |
| EncounterView (player) | Ship3DView | `showShip3D` branch | WIRED | Gap 1 at the centre check |
| EncounterView (GM) | Ship3DView | `showShip3D` branch | WIRED | Gap 1 at the centre check |
| Ship3DView | GeneratedShip via HologramCanvas | `GeneratedHologram` | WIRED | |
| GeneratedShip | buildParts | `useMemo` on `model.key` | WIRED | Geometry rebuilt on key change only |
| DeckplanPreviewPane | RotationWarningStrip | render | WIRED | |
| useSSE.ts | payload JSON | `JSON.parse` in try/catch | PARTIAL | Non-finite rotation drops the whole event (Gap 2) |

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| GeneratedShip | model nodes | buildSceneModel from the payload or the all-decks listing | Yes (base_alpha, demeter, cronus pinned counts) | FLOWING |
| Ship3DView | grid centre | `model_settings.grid_center` from `compute_grid_center` | Yes; null for an unusable deckplan | FLOWING, with Gap 1 on the null case |
| Room accent colour | `userData.accent` | `model_settings.accents` | Yes at build; stale after an accents-only change | WARNING (WR-04) |

## Behavioral Spot-Checks

Run in this verification (targeted, not the full suite; the orchestrator's full-suite run is recorded separately):

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase-38 Python modules (ship_scene, deck_rotation, model_settings, encounter_hologram, deckplan_passthrough) | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.<5 modules>` | 140 tests, OK | PASS |
| Ship3D, hologram, encounter, GM deckplan and dev3d Vitest suites | `pnpm vitest run` on those directories | 59 files, 1437 tests, all pass | PASS |
| Typecheck | `pnpm run typecheck` | `tsc --noEmit` clean | PASS |
| NaN JSON emission | `python3 -c` `json.dumps({'rotation': yaml.safe_load('rotation: .nan')['rotation']})` | Emits `{"rotation": NaN}`; strict parse fails | FAIL (confirms Gap 2) |
| Null centre with the dev switch on | Code path trace through show3D, Ship3DView, buildSceneModel | Blank pane; no test covers it | FAIL (confirms Gap 1) |

## Anti-Patterns

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/components/domain/ship3d/scene/sceneFault.ts` | 75-94 | `safe(false, ...)` fails open on validator throw | WARNING | WR-03 |
| `src/components/domain/ship3d/scene/buildSceneModel.ts` | 127-143 | Room key omits accent | WARNING | WR-04 |
| `src/components/domain/ship3d/scene/contract.ts` and `generate/shapes.ts` | - | Console warnings repeat each build and poll | INFO | IN-01 |
| `src/components/domain/ship3d/scene/sceneInput.ts` | 150-155 | Ghost deck id falls back to active deck id | INFO | IN-02 (theoretical) |
| `core/views/encounter.py` | 528-546 | All-decks listing now exposes doors and unfiltered accents to every client | INFO | IN-03 (extends accepted AR-35-01) |

Debt-marker scan (TBD, FIXME, XXX, TODO, HACK, PLACEHOLDER) over all phase-modified implementation files: none found. The stub scan was limited to reading the rendering path (GeneratedShip, Ship3DView, the generators) and found no static return or placeholder there. The `return null` in Ship3DView is the intended empty-model case, but it is the cause of Gap 1 when the model is empty for a non-empty deckplan.

### Code Review Disposition

38-REVIEW.md reports 0 critical, 4 warning, 3 info. All seven are still `open` in 38-REVIEW-DISPOSITION.md. Verification outcome:

| Finding | Verification outcome |
|---------|----------------------|
| WR-01 | CONFIRMED and promoted to Gap 1 (plan 06 must-have fails) |
| WR-02 | CONFIRMED and promoted to Gap 2 (plan 02/05 refusal fails for non-finite rotation) |
| WR-03 | CONFIRMED in code; reachability unproven; kept as WARNING |
| WR-04 | CONFIRMED in code; kept as WARNING |
| IN-01, IN-02, IN-03 | Informational; no must-have affected |

## Prohibitions

The 13 plans declare 56 prohibitions as plain statements. None carries a `verification:` tier, so they are not routed by tier. They were checked as follows; no violation was found:

- `yaml.safe_load` only, no `yaml.load(` in `core/`
- No Web Crypto digest in any ship3d or hologram file (the only mentions are in tests and comments that pin the rule)
- No pointer or click handlers in ship3d
- No crease-angle edge extraction (mentions are in comments and a pinning test)
- No package change (`package.json`, lockfile, and Python requirements unchanged in the phase diff)
- `encounter_hologram` retained on the server (`core/views/encounter.py`, `core/payload_builder.py`) and removed from the GM UI
- No Blender script change (`tools/blender` unchanged in the phase diff)

Unverified-prohibition flag: the remaining judgment-style statements (for example "no save is blocked by the editor row", "the GM hint never renders for a player") were checked by reading the code and the tests, not by an enforcing test. They are non-authoritative LLM-judge results. Human review is recommended.

## Human Verification Required

These items were deferred during execution (human_verify_mode end-of-phase). Run them after the gaps are closed, starting from `pnpm run build`, a server restart, and a hard refresh (Ctrl+Shift+R).

1. **Stacked decks, hull shells, door bars and hidden rooms** on `campaign/ship` and `base_alpha`, on both the player and GM displays. Expect stacked levels with spacing, stepped shells with faint caps, door bars in doorways, hidden rooms absent for players and dimmed at 0.22 for the GM, other decks dimmed at 0.3.
2. **Rotation orientation.** Use an uncommitted copy of a deckplan with `rotation: 90` on every deck. Compare the 3D orientation with the 2D top-down map.
3. **Fault screens** with two decks of different rotations: DECKPLAN DATA CORRUPT on 2D and 3D, exact lines for the GM, and the ROTATION WARNING row in the deckplan editor.
4. **Dev switch off and on**, on a location with `model.glb` and one without. Off: 2D only everywhere, no canvas, no 3D control. On: glb maps show the Blender model; glb-less maps show the generated ship; DEV caption visible.
5. **Live update**: hide a room on the GM console (the player loses it, the GM dims it); lock a door (the bar turns the hazard colour, with no geometry rebuild).
6. **Phone-sized fit** (see behavior_unverified_items): the whole stack of `campaign/ship` stays inside the view.
7. **Stale check**: plan 06's human-check refers to the legacy GM 3D HOLO toggle, which plan 12 removed. It cannot be run as written. Use the glb path on the player display under the dev switch instead.

## Gaps Summary

**Gap 1 (BLOCKER): blank pane with the dev switch on and no usable centre.** `show3D` decides on deck count alone. A map with a deck holding a room but no finite coordinates (or a payload fallback) suppresses the 2D map and draws nothing. Plan 06's empty-state truth explicitly requires the 2D branch to stay. The fix is small: add a centre check to `show3D` and pass it from both callers, then add a component test for the combination. This does not affect the live 2D path, and it cannot happen on base_alpha, campaign/ship, demeter or cronus.

**Gap 2 (BLOCKER): invalid non-finite rotations are not refused on displays.** The server rule is correct. The raw `rotation` value still reaches the activeview and all-decks JSON, where `NaN` and `Infinity` are not valid JSON. The browser drops the event, so no fault screen appears, and the update is lost for every display of that location (live 2D play included). The defect predates this phase at the wire layer, but the phase's refusal rule now depends on this path. The fix: sanitise the rotation at the raw sites in `core/views/encounter.py` (L536), `core/encounter_utils.py` (L239) and `core/payload_builder.py` (the current_deck dict), keeping the fault flag, and add a `.nan` payload test that strict-parses.

**Warnings (not blocking on their own):** WR-03 (fault gate fails open on validator exception, a threat-register mitigation T-38-30 partially unmet, reachability unproven) and WR-04 (accent-only changes do not repaint the ship). Both are for the user to decide whether to close in this phase or in gap closure.

**Recommended path:** close Gaps 1 and 2 with a small gap-closure plan, plus a decision on WR-03 and WR-04. Then rerun the phase tests and the human checks. REQUIREMENTS.md should keep GEN-01, GEN-02 and GEN-04 as Complete only after the gaps close.

---

_Verified: 2026-12-03T20:37:41Z_
_Verifier: Claude (gsd-verifier)_
