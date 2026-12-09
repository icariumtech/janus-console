---
phase: "39"
slug: 3d-encounter-view-camera-fog-doors-pois
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-06"
---

# Phase 39 — Validation Strategy

> Per-phase validation contract. The full requirement-to-test map is in `39-RESEARCH.md` § Validation Architecture; plans must cite it.

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.1.9 (jsdom) frontend; Django TestCase backend |
| **Config file** | `vitest.config.ts`; `config/settings.py` |
| **Quick run command** | `pnpm vitest run src/components/domain/ship3d` |
| **Full suite command** | `pnpm vitest run && pnpm run typecheck && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` |
| **Estimated runtime** | ~90 seconds |

## Sampling Rate

- **After every task commit:** quick run for changed test files
- **After every plan wave:** `pnpm vitest run` (baseline 1623 passing) plus the Django suite after backend changes
- **Before `/gsd-verify-work`:** full suite, typecheck and build green
- **Max feedback latency:** 90 seconds

## Per-Task Verification Map

Populated by the planner from `39-RESEARCH.md` § Phase Requirements → Test Map (VIEW-01..05, VIEW-08, DET-04). One row per task; every task has an `<automated>` command and a `<fails_when>` signal. Manual rows also carry a `<human-check>`.

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | Task |
|---------|------|------|-------------|-----------|-------------------|------|
| 39-01-01 | 01 | 1 | VIEW-01,VIEW-02 | unit + manual | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts src/components/domain/ship3d/scene/__tests__/tracer.test.ts src/components/domain/hologram/__tests__/HologramCanvas.boundary.test.tsx && pnpm run typecheck` | Tracer - wire orientation to camera mode and ship yaw on the active deck, player path only |
| 39-01-02 | 01 | 1 | VIEW-01,VIEW-02 | unit | `pnpm vitest run src/components/domain/ship3d/camera src/components/domain/ship3d/__tests__/Ship3DView.test.tsx && pnpm run typecheck` | Camera modes hardened - rest pose, limits, orientation golden and per-mode control actions |
| 39-02-01 | 02 | 1 | VIEW-03,VIEW-05 | integration | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_encounter_shafts` | Withhold hidden-room POIs and hidden vents from the player current_deck |
| 39-02-02 | 02 | 1 | VIEW-03,VIEW-05 | static/doc | `test "$(grep -c "encounter_vents_visible" docs/schemas/schema-encounters.md)" -ge 2` | Schema Sync - document vent toggle, hidden-room POI withholding and 3D default_view behaviour |
| 39-02-03 | 02 | 1 | VIEW-03,VIEW-05 | static/doc | `test "$(grep -c "^\|" .planning/PARITY.md)" -ge 20` | Seed .planning/PARITY.md, the 2D to 3D parity checklist (D-15) |
| 39-03-01 | 03 | 1 | VIEW-03,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/walls.test.ts && pnpm run typecheck` | Room walls - side-only quads from outline segments |
| 39-03-02 | 03 | 1 | VIEW-03,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/details.test.ts && pnpm run typecheck` | Detail linework and fill positions (DET-04) |
| 39-03-03 | 03 | 1 | VIEW-03,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/vents.test.ts src/components/domain/ship3d/scene/__tests__/details.test.ts src/components/domain/ship3d/scene/__tests__/walls.test.ts && pnpm run typecheck` | Vent polyline positions (VIEW-05, D-R1) |
| 39-04-01 | 04 | 1 | VIEW-03,VIEW-04,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/overlayInput.test.ts && pnpm run typecheck` | EncounterOverlayInput and the player and GM extractors |
| 39-04-02 | 04 | 1 | VIEW-03,VIEW-04,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/overlayModel.test.ts && pnpm run typecheck` | Viewer-aware overlay model (details, vents, POIs with ghost flags) |
| 39-04-03 | 04 | 1 | VIEW-03,VIEW-04,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/doorIcons.test.ts src/components/domain/hologram/__tests__/hologramStyle.test.ts src/components/domain/ship3d/scene/__tests__/buildParts.test.ts src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts && pnpm run typecheck` | Door icon table, and LOCKED doors turn amber |
| 39-05-01 | 05 | 1 | VIEW-02,VIEW-03,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/revealState.test.ts && pnpm run typecheck` | Reveal state - progress, present rooms, retained hiding rooms |
| 39-05-02 | 05 | 1 | VIEW-02,VIEW-03,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/rotationTween.test.ts src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts && pnpm run typecheck` | Yaw tween - shortest path, retarget, reduced motion, composed-yaw golden |
| 39-05-03 | 05 | 1 | VIEW-02,VIEW-03,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/degradeLadder.test.ts && pnpm run typecheck` | Degrade ladder for the phone budget |
| 39-06-01 | 06 | 1 | VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/gestures.test.ts && pnpm run typecheck` | Tap detection, nearest-anchor picking and the twist tracker |
| 39-06-02 | 06 | 1 | VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/labelOverlap.test.ts && pnpm run typecheck` | Greedy room-label overlap rule |
| 39-06-03 | 06 | 1 | VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/camera && pnpm run typecheck` | Floating card and menu placement (clamp, flip, anchor-left-viewport) |
| 39-07-01 | 07 | 2 | VIEW-03,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/nodeGeometryCache.test.ts src/components/domain/ship3d/scene/__tests__/mergeParts.test.ts src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts && pnpm run typecheck` | Node geometry cache and the geometry merge helper |
| 39-07-02 | 07 | 2 | VIEW-03,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts src/components/domain/ship3d/scene/__tests__/buildParts.test.ts && pnpm run typecheck` | buildEncounterContent - merged settled buckets, transient rooms, plate and hull parts, door anchors |
| 39-07-03 | 07 | 2 | VIEW-03,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts && pnpm run typecheck` | Draw budget - count draw calls and hold demeter deck_a to 150 |
| 39-08-01 | 08 | 2 | VIEW-01,VIEW-02,VIEW-08 | unit | `pnpm vitest run src/components/domain/hologram src/components/domain/ship3d/camera/__tests__/DegradeMonitor.test.tsx && pnpm run typecheck` | HologramCanvas phoneBudget profile - coarse DPR, demand loop, canvas touch-action, degrade ladder |
| 39-08-02 | 08 | 2 | VIEW-01,VIEW-02,VIEW-08 | unit + manual | `pnpm vitest run src/components/domain/ship3d/camera && pnpm run typecheck` | Twist gesture hook - two fingers yaw the view |
| 39-08-03 | 08 | 2 | VIEW-01,VIEW-02,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/camera src/components/domain/ship3d/__tests__/Ship3DView.test.tsx && pnpm run typecheck` | Local look-around, divergence report and RESET VIEW with a 0.5 s return |
| 39-09-01 | 09 | 3 | VIEW-02,VIEW-03,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/sceneController.test.ts && pnpm run typecheck` | Scene controller - partition, retention, content swap, transient progress |
| 39-09-02 | 09 | 3 | VIEW-02,VIEW-03,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/yawDriver.test.ts && pnpm run typecheck` | Yaw driver - the ship turns through the shortest eased path |
| 39-09-03 | 09 | 3 | VIEW-02,VIEW-03,DET-04 | unit | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d` | EncounterScene - the R3F glue with demand-loop invalidation and an overlay slot |
| 39-10-01 | 10 | 3 | VIEW-04,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/iconTextures.test.ts && pnpm run typecheck` | Icon textures - door glyph drawing, POI icon rasterising, fallback |
| 39-10-02 | 10 | 3 | VIEW-04,VIEW-05,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts && pnpm run typecheck` | buildOverlayContent - merged details, vents, POI decals, door icon sprites |
| 39-10-03 | 10 | 3 | VIEW-04,VIEW-05,DET-04 | unit | `pnpm run typecheck && pnpm vitest run src/components/domain/ship3d` | EncounterOverlays - R3F component for the active deck |
| 39-11-01 | 11 | 2 | VIEW-01,VIEW-02,VIEW-04,VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/PoiCard.test.tsx src/components/domain/ship3d/ui/__tests__/DoorMenu.test.tsx && pnpm run typecheck` | PoiCard and DoorMenu - floating, text-safe, 44 px, bespoke chrome (approved exception) |
| 39-11-02 | 11 | 2 | VIEW-01,VIEW-02,VIEW-04,VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/ViewControls.test.tsx src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx && pnpm run typecheck` | ViewControls on the shared overlay button styles - rotate, camera mode, VENTS and RESET VIEW buttons |
| 39-14-01 | 14 | 2 | VIEW-04,VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx && pnpm run typecheck` | ScenePicker - screen-space tap picking of doors and POIs |
| 39-14-02 | 14 | 2 | VIEW-04,VIEW-05,VIEW-08 | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/labelAnchors.test.ts src/components/domain/ship3d/ui/__tests__/RoomLabelLayer.test.tsx src/components/domain/ship3d/ui/__tests__/ScenePicker.test.tsx && pnpm run typecheck` | labelAnchors and RoomLabelLayer - the single room label layer |
| 39-15-01 | 15 | 3 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05 | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/selectionStore.test.ts src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx && pnpm run typecheck` | Selection store, anchor tracker and the DOM overlay UI |
| 39-15-02 | 15 | 3 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05 | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/surfaceChoice.test.ts && pnpm run typecheck` | Encounter surface rule - show3DEncounter and buildableOf |
| 39-12-01 | 12 | 4 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05,VIEW-08,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | EncounterHologram composition and the Ship3DView encounter branch |
| 39-12-02 | 12 | 4 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05,VIEW-08,DET-04 | unit + manual | `pnpm vitest run src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx src/components/domain/ship3d && pnpm run typecheck` | Player EncounterView wiring and the player browser check |
| 39-13-01 | 13 | 5 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05,VIEW-08,DET-04 | unit | `pnpm vitest run src/components/gm/views && pnpm run typecheck` | GM EncounterView wiring - gate, overlay input and the mutation callbacks |
| 39-13-02 | 13 | 5 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05,VIEW-08,DET-04 | unit | `pnpm vitest run src/components/domain/ship3d && pnpm run typecheck` | GM behaviours proven - door menu, VENTS, rotate, ghosts |
| 39-13-03 | 13 | 5 | VIEW-01,VIEW-02,VIEW-03,VIEW-04,VIEW-05,VIEW-08,DET-04 | integration + manual | `pnpm vitest run src/components/gm/views src/components/domain/ship3d src/components/domain/hologram src/components/domain/encounter && pnpm run typecheck` (scoped quick gate), then `pnpm vitest run && pnpm run typecheck && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` | Finalise PARITY.md, run the whole suite, record the device checks |

## Wave 0 Requirements

See `39-RESEARCH.md` § Wave 0 Gaps. No separate Wave 0 plan is needed: every gap file (camera, walls, details, vents, overlay model, doorIcons, touch-action and phone profile tests, payload test extension) is created by the task that adds the code it tests, test first (`workflow.tdd_mode`), so each task's automated command exists when the task runs.

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Two displays see a door change live | VIEW-04 | Needs two browser windows over SSE | `JANUS_DEV_3D=True`, change a door in the GM view, watch the player display |
| GM tablet frame rate, iOS WebGL | VIEW-08 | Device only | GM console on tablet, 30 s orbit on demeter `deck_a`. The /terminal/ display is never phone-tested. Recorded in plan 39-13 task 3 and plan 39-08 task 2. |
| Camera swap, reveal and fog on the player display | VIEW-01, VIEW-02, VIEW-03, VIEW-05 | Needs WebGL | Plan 39-12 task 2 human-check (build, hard refresh, `JANUS_DEV_3D=True`); also records the CameraControls ortho to perspective swap result (plan 39-01 task 1) |

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending

## Validation Audit 2026-12-09

| Metric | Count |
|---|---|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
