---
phase: 38-scene-contract-and-3d-generation
verified: 2026-12-06T21:00:00Z
status: passed
score: 8/8 must-haves verified
verified_truths: 8
total_truths: 8
behavior_unverified: 0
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
  - core/encounter_shafts.py
  - core/encounter_utils.py
  - core/payload_builder.py
  - core/ship_scene.py
  - core/sse_broadcaster.py
  - core/tests/fixtures/deck_rotation_vectors.json
  - core/tests/fixtures/ship_scene_base_alpha.json
  - core/tests/gm_client.py
  - core/tests/test_deck_rotation.py
  - core/tests/test_deckplan_passthrough.py
  - core/tests/test_encounter_hologram.py
  - core/tests/test_model_settings.py
  - core/tests/test_ship_scene.py
  - core/tests/test_wire_json.py
  - core/views/active_view.py
  - core/views/encounter.py
  - core/views/gm_data_files.py
  - core/views/helpers.py
  - core/wire_json.py
  - docs/schemas/schema-encounters.md
  - docs/schemas/schema-ships.md
  - src/components/domain/encounter/EncounterMapRenderer.tsx
  - src/components/domain/encounter/EncounterView.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.rotationRefusal.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.wireNonFinite.test.tsx
  - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
  - src/components/domain/encounter/__tests__/deckplanFault.test.ts
  - src/components/domain/encounter/__tests__/wireNonFinite.test.ts
  - src/components/domain/encounter/deckplanFault.ts
  - src/components/domain/encounter/hull/hullNormalizer.ts
  - src/components/domain/encounter/wireNonFinite.ts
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
  - src/components/domain/ship3d/scene/sceneLog.ts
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
covered_digest: "v4:sha256:58d202932ddad448a2eb317d129fc22ef2e2bf5765ea921f3ffc81215bb5cc92"
re_verification:
  previous_status: human_needed
  previous_score: "8/8 truths verified; 1 behavior-unverified (phone fit, human)"
  gaps_closed:
    - "WR-05 (quick 261203-xbm): drawableOf is guarded by try/catch and the GM probe is gated on dev_3d"
    - "IN-01 (quick 261206-idu): the drawableOf probe builds quietly, so a fault logs once"
    - "IN-02 and the 38-15 advisory (quick 261204-cq4): every non-finite number on every browser-bound wire travels as a string, with no depth cap; the 2D map refuses a wire-spelled non-finite deck number"
    - "IN-03 (quick 261206-hrm): the all-decks listing requires a GM login; its only consumer is the GM bundle"
    - "Human checks 1 to 4 of the prior report: passed in a real browser (38-UAT.md, 4 of 4, 0 issues, 2026-12-06)"
  gaps_remaining: []
  regressions: []
human_verification_completed:
  - test: "Gap 1 on a real display: deck with rooms and no grid centre falls back to 2D (player and GM)"
    result: pass
    evidence: "38-UAT.md test 1"
  - test: "Gap 2 on a real display: rotation .nan shows DECKPLAN DATA CORRUPT (player) and the exact GM line, no JSON parse error"
    result: pass
    evidence: "38-UAT.md test 2"
  - test: "WR-04 repaint: accents-only change recolours the room, geometry unchanged"
    result: pass
    evidence: "38-UAT.md test 3"
  - test: "Carried-forward 3D checks: stacked decks, stepped hull with caps, doors, hidden rooms, rotation 90, mixed rotation fault screens, dev switch on and off, live hide-room and lock-door updates, glb path"
    result: pass
    evidence: "38-UAT.md test 4 (4a to 4e, 4g pass)"
deferred_followups:
  - item: "3D view cannot yet show or hide individual rooms or open or close doors (GM does that on the 2D view only)"
    note: "Observation from UAT test 4e. Not a Phase 38 gap: the goal is a generated, view-only 3D ship. Recorded in 38-UAT.md Deferred Follow-Ups."
---

# Phase 38: Scene Contract and 3D Generation Verification Report

**Phase Goal:** Any deckplan without a model renders as a 3D ship generated in the browser (stacked decks, rooms of every shape, doors, a default hull from the hull polygons), built on one headless-tested scene contract that Blender and the glb adapter later share.
**Verified:** 2026-12-06T21:00:00Z
**Status:** passed
**Re-verification:** Yes. The prior report (2026-12-04, human_needed) is stale because covered source files changed after it (four quick tasks, WR-05, IN-01, IN-02, IN-03). Every changed file was re-read and the changed behaviour re-tested.

## Verdict

All four roadmap success criteria and every plan must-have truth hold in the code, with tests, and the phase human checks were run in a real browser (38-UAT.md, 4 of 4 passed, 0 issues). The one open warning of the prior report (WR-05) and the non-rotation non-finite advisory are both closed. No gap, no blocker, no behavior-unverified truth. Phone-sized fit of the /terminal/ player display is not a requirement (project decision 2026-12-06, recorded in CLAUDE.md), so it is not listed as an open item.

## Scope Note: The Dev Switch

The ROADMAP goal sentence does not mention the dev switch; CONTEXT.md D-07 and ROADMAP success criterion 4 lock 3D behind JANUS_DEV_3D with live play on 2D. "Renders" in the goal is read as "renders with the switch on". The UAT confirmed that reading in a browser (test 4d: dev switch on shows 3D PREVIEW (DEV), off shows 2D).

## Changes Since the Prior Report (re-verified)

| Change | Evidence in code | Status |
|--------|------------------|--------|
| WR-05: surface probe cannot take down the encounter view | surfaceChoice.ts drawableOf wraps buildSceneModel in try/catch, logs once, returns false. GM EncounterView.tsx L490-492 builds gmDrawable only when activeView.dev_3d === true. Tests in surfaceChoice.test.ts and the GM EncounterView.dev3d.test.tsx pass. | VERIFIED |
| IN-01: one log per fault | New scene/sceneLog.ts (consoleLog, quietLog, sceneLogFor). buildSceneModel takes an options argument with quiet; sceneFault, roomOutlines, hullShellOutlines and resolveDeckSpacing take the sink. drawableOf passes quiet true. The model and its key are unaffected. Tests in Ship3DView.test.tsx and buildSceneModel.test.ts pass. | VERIFIED |
| IN-02 and 38-15 advisory: no bare NaN on any wire | New core/wire_json.py: has_non_finite and wire_non_finite (iterative, cycle safe, no depth cap, never mutates), dumps_wire (strict first). Used by sse_broadcaster.py (all three announce methods), active_view.py (stream and JSON endpoint), helpers.WireJsonResponse (encounter map-data, all-decks, GM data-file field read), and payload_builder.py / encounter_utils.py at every deck site. Independent probe: dumps_wire of rotation NaN, unit_size inf, rect x -inf gives strings and strict-parses with parse_constant raising. wire_rotation and with_wire_rotation remain as delegates. | VERIFIED |
| Client refusal of wire-spelled non-finite numbers on the 2D map | EncounterMapRenderer.tsx L367-382 adds nonFiniteLines (wireNonFinite.ts) to the refusal gate; deckplanFault.ts carries the GM lines. wireNonFinite.test.ts and EncounterMapRenderer.wireNonFinite.test.tsx pass. | VERIFIED |
| IN-03: all-decks listing is GM-only | encounter.py api_encounter_all_decks is decorated with login_required. The only client consumer is encounterApi.ts, called from the GM bundle (useLocationMapBundle). Player displays use the SSE payload and never this endpoint. Tests in test_deckplan_passthrough.py (L443 onward) pass. | VERIFIED |

## Goal Achievement

### Roadmap Success Criteria

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | Switch on, no model.glb: deck plates, room floors, outlines and door markers for rect, chamfered, polygon-with-holes and circle rooms | VERIFIED | scene/generate shapes, floors, doors, buildParts wired into GeneratedShip.tsx. Pinned by areaGoldens, doorGoldens, deckPlate, nodeCount tests (all pass in the 64-file run). Visual: UAT 4a pass (stacked decks, doors, hidden rooms). |
| 2 | Stacked decks at level with spacing; rotation as one ship; mixed rotations refused (player fault screen, exact GM message) | VERIFIED | contract.ts floor Y and ship-root rotation, deckRotation.ts, sceneFault.ts, EncounterMapRenderer refusal. Rotation sign pinned by rotationGolden.test.ts. UAT 4b (rotation 90 matches 2D), 4c (mixed rotation fault screens) and test 2 (NaN rotation) pass. |
| 3 | Default hull of stacked shells with faint caps wrapping every floor | VERIFIED | generate/hull.ts hullShellOutlines and hullShellRange; hullShell.test.ts passes. UAT 4a pass (stepped hull with caps, uat_hull fixture). |
| 4 | GM 3D toggle gone; 3D only via dev switch; live play 2D (glb included while off); glb maps keep showing it when on | VERIFIED | surfaceChoice.show3D returns false unless dev3d is true and returns true for a glb URL first. Player and GM dev3d component tests pass. UAT 4d and 4g pass (on shows the 3D PREVIEW (DEV) caption; off shows 2D on both cronus and base_alpha). |

**Roadmap score:** 4/4.

### Plan Must-Have Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| A | Centre-less or empty deck map keeps the 2D branch (Gap 1, plan 06 empty state, plan 14) | VERIFIED | show3D requires hasCentre and drawable; both callers pass them; UAT test 1 pass in a browser. |
| B | Invalid or non-finite rotation is refused on every display with a JSON-safe wire (plans 02, 05, 15) | VERIFIED | wire_json.py plus all wire sites above; test_deck_rotation, test_deckplan_passthrough, test_wire_json pass; UAT test 2 pass. |
| C | The fault gate refuses a faulty deckplan on every path, including a throwing validator (plan 10, T-38-30) | VERIFIED | sceneFault.failClosed, now with a log sink; sceneFault.failClosed.test.ts passes. |
| D | An accents-only change repaints the generated ship (plan 11, 16, WR-04) | VERIFIED | The room key part includes the accent (buildSceneModel.ts); model and parts tests pass; UAT test 3 pass in a browser. |
| E | Live hide-room and lock-door updates reach both displays (plans 10, 11) | VERIFIED | UAT 4e pass. |

**Score:** 8/8 (4 roadmap criteria plus the plan truths A to D, with E covered by the UAT).

### Load-Bearing Truths (regression)

JANUS_DEV_3D on only for exactly True (config/settings.py); dev_3d in every view payload; grid_center two numbers or null; rotation rule and loader flag on every deck (data_loader.py); model.yaml read safely; geometry key on content, not on revealed or door status; geometry disposed on key change; HOLOGRAM SIGNAL LOST boundary; Blender constants pinned (parity.test.ts, doorGoldens.test.ts); schema docs updated (schema-encounters.md wire-form paragraph now describes core/wire_json.py); GM edit row never blocks a save. All covered by tests that pass in this run.

## Requirements Coverage

IDs declared in the 16 plans: GEN-01, GEN-02, GEN-04 (plan 14: GEN-01, GEN-04; plan 15: GEN-02; plan 16: GEN-01, GEN-02). REQUIREMENTS.md maps exactly GEN-01, GEN-02 and GEN-04 to Phase 38 (traceability L115 to L119, all marked Complete). GEN-03 (Phase 43) and GEN-05 (Phase 44) are out of scope and no Phase 38 plan claims them. No orphaned requirement; every ID accounted for.

| Requirement | Status | Evidence |
|-------------|--------|----------|
| GEN-01 | SATISFIED | Criterion 1; UAT 1 and 4a |
| GEN-02 | SATISFIED | Criterion 2; UAT 2, 4b, 4c |
| GEN-04 | SATISFIED | Criterion 3; UAT 4a |

## Required Artifacts and Key Links

All artifacts from the prior report still exist, are substantive and wired. New: core/wire_json.py (imported by helpers.py, sse_broadcaster.py, active_view.py, payload_builder.py, encounter_utils.py, encounter.py, deck_rotation.py), core/views/helpers.py WireJsonResponse (used by active_view.py, encounter.py, gm_data_files.py), src/components/domain/ship3d/scene/sceneLog.ts (imported by buildSceneModel.ts, sceneFault.ts, shapes.ts, hull.ts, contract.ts), src/components/domain/encounter/wireNonFinite.ts (imported by EncounterMapRenderer.tsx and hullNormalizer.ts). Key links hold: payload to wire form to useSSE JSON.parse; surfaceChoice to buildSceneModel (quiet); EncounterView (player and GM) to Ship3DView; model.key to GeneratedShip rebuild.

## Data-Flow Trace

Scene model nodes flow from the payload (player) or all-decks listing (GM) through buildSceneModel to GeneratedShip (counts pinned for base_alpha, demeter, cronus). Grid centre flows from compute_grid_center to model_settings to the surface choice. Accent flows from model_settings.accents to userData.accent to the key. A non-finite authored number flows to the browser as a string and the client refuses it. All FLOWING; confirmed visually in UAT.

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Ship3d, encounter, gm views, hologram Vitest dirs | pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views src/components/domain/hologram | 64 files, 1580 tests pass | PASS |
| Python rotation, passthrough, ship scene, hologram, model settings, wire json | SECRET_KEY=test-only .venv/bin/python manage.py test core.tests.test_deck_rotation core.tests.test_deckplan_passthrough core.tests.test_ship_scene core.tests.test_encounter_hologram core.tests.test_model_settings core.tests.test_wire_json | 201 tests OK | PASS |
| Wire form strict parse | dumps_wire on rotation NaN, unit_size inf, nested rect x -inf, parsed with parse_constant raising | Strings NaN, Infinity, -Infinity; strict parse OK | PASS |
| Typecheck | pnpm run typecheck | clean | PASS |
| Full regression gate (orchestrator, reported) | typecheck; vitest 67 files, 1623 tests; Django 822 tests OK (2 skipped) | green | PASS (reported) |

## Probe Execution

No probes declared by this phase. SKIPPED.

## Anti-Patterns

Debt-marker scan (TBD, FIXME, XXX, TODO, HACK, PLACEHOLDER) over the non-test files changed since the prior report: none. No stubs, hollow props or static returns found in the changed files. Code review disposition (38-REVIEW-DISPOSITION.md): 8 of 8 findings fixed, 0 open.

## Human Verification

None open. All four human checks of the prior report were completed by the user in a real browser on 2026-12-06 (38-UAT.md: status complete, 4 passed, 0 issues). Phone fit is not required (project decision 2026-12-06).

## Deferred Follow-Up (not a gap)

The 3D view cannot yet show or hide individual rooms or open or close doors; only the 2D view can (38-UAT.md Deferred Follow-Ups, observed in 4e). It is outside the Phase 38 goal, which is a generated, view-only 3D ship.

## Gaps Summary

No gaps. The phase goal is achieved: a deckplan without a model renders as a generated 3D ship (stacked decks, every room shape, doors, a default hull) on a headless-tested scene contract, with rotation and fault handling fail-closed and a JSON-safe wire, confirmed in a real browser.

---

_Verified: 2026-12-06T21:00:00Z_
_Verifier: Claude (gsd-verifier)_
