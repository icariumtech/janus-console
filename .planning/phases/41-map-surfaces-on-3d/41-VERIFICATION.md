---
phase: 41-map-surfaces-on-3d
verified: 2026-12-16T20:18:51Z
status: human_needed
score: 14/16 must-haves verified
covered_files: [".planning/PARITY.md", ".planning/phases/41-map-surfaces-on-3d/41-01-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-01-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-02-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-02-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-03-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-03-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-04-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-04-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-05-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-05-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-06-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-06-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-07-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-07-SUMMARY.md", ".planning/phases/41-map-surfaces-on-3d/41-08-PLAN.md", ".planning/phases/41-map-surfaces-on-3d/41-08-SUMMARY.md", "core/payload_builder.py", "core/tests/test_payload_builder.py", "docs/schemas/schema-ships.md", "src/components/domain/dashboard/BridgeView.tsx", "src/components/domain/dashboard/sections/StatusSection.css", "src/components/domain/dashboard/sections/StatusSection.tsx", "src/components/domain/dashboard/sections/__tests__/StatusSection.gesture.test.tsx", "src/components/domain/dashboard/sections/__tests__/StatusSection.surface.test.tsx", "src/components/domain/dashboard/sections/__tests__/statusMapGesture.test.ts", "src/components/domain/dashboard/sections/statusMapGesture.ts", "src/components/domain/hologram/HologramCanvas.tsx", "src/components/domain/hologram/ShipHologramView.css", "src/components/domain/hologram/ShipHologramView.tsx", "src/components/domain/hologram/__tests__/HologramCanvas.transparent.test.tsx", "src/components/domain/maps/GalaxyMap.tsx", "src/components/domain/maps/OrbitMap.tsx", "src/components/domain/maps/SystemMap.tsx", "src/components/domain/maps/__tests__/starMapMount.test.ts", "src/components/domain/maps/starMapMount.ts", "src/components/domain/ship3d/EncounterHologram.tsx", "src/components/domain/ship3d/Ship3DView.tsx", "src/components/domain/ship3d/ShipMapSurface.tsx", "src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx", "src/components/domain/ship3d/__tests__/ShipSurfaceOptions.test.tsx", "src/components/domain/ship3d/camera/CameraRig.tsx", "src/components/domain/ship3d/scene/__tests__/shipDeckPayload.test.ts", "src/components/domain/ship3d/scene/__tests__/shipSceneInput.test.ts", "src/components/domain/ship3d/scene/__tests__/shipSurfaceDrawBudget.test.ts", "src/components/domain/ship3d/scene/shipSceneInput.ts", "src/components/domain/ship3d/surface/ContextGuard.tsx", "src/components/domain/ship3d/surface/__tests__/ContextGuard.test.tsx", "src/components/domain/ship3d/surface/__tests__/surfaceBudget.test.tsx", "src/components/domain/ship3d/surface/__tests__/surfaceLease.tracer.test.tsx", "src/components/domain/ship3d/surface/__tests__/useWebGLLease.test.tsx", "src/components/domain/ship3d/surface/__tests__/webglLease.test.ts", "src/components/domain/ship3d/surface/useWebGLLease.ts", "src/components/domain/ship3d/surface/webglLease.ts", "src/components/domain/ship3d/ui/EncounterOverlayUi.tsx", "src/components/domain/ship3d/ui/ViewControls.tsx", "src/components/domain/ship3d/ui/__tests__/ViewControls.local.test.tsx", "src/components/gm/EncounterPanel.tsx", "src/components/gm/MapPreview.tsx", "src/components/gm/MapPreview2D.tsx", "src/components/gm/MapPreviewCard.css", "src/components/gm/MapPreviewCard.tsx", "src/components/gm/__tests__/MapPreview.surface.test.tsx", "src/components/gm/__tests__/MapPreviewCard.test.tsx", "src/components/gm/views/BridgeView.tsx", "src/components/gm/views/EncounterView.tsx", "src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx", "src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx", "src/components/gm/views/__tests__/EncounterView.preview.test.tsx", "src/entries/SharedConsole.tsx", "src/types/gmConsole.ts"]
covered_digest: "v4:sha256:e4c9a80011ee30d8fa7e2fa7b443c999bfba623f5bc8563053b2995208aaef17"
behavior_unverified: 1
overrides_applied: 0
behavior_unverified_items:
  - truth: "Sustained cycling on real iPad and phone hardware never leaves a blank or lost canvas, and no too-many-contexts warning appears (ROADMAP Phase 41 criterion 4, SURF-04)"
    test: "Run the seven checks in 41-DEVICE-CHECK.md on an iPad (/gmconsole/ and /terminal/) and a phone (GM console only), with JANUS_DEV_3D=True"
    expected: "No blank or lost canvas on any surface across the cycles and reloads; any surface that cannot get a context shows its 2D map; the browser console shows no too-many-contexts warning"
    why_human: "Context exhaustion, context-loss recovery and the ordering of the synchronous release against R3F's own 500 ms teardown only occur in a real renderer on real hardware; jsdom cannot reproduce them"
---

# Phase 41: Map Surfaces on 3D Verification Report

**Phase Goal:** The BRIDGE ship map, the ship STATUS tab and the GM map preview all use the 3D view, and several 3D surfaces on one page never exhaust WebGL contexts.
**Verified:** 2026-12-16T20:18:51Z
**Status:** human_needed
**Re-verification:** No (initial verification; no prior VERIFICATION.md existed)

Automated evidence is complete and passing. No must-have is FAILED. The phase is held at `human_needed` only by the device acceptance that the phase itself reserves for real iPad and phone hardware (D-03), and by one visual legibility check. The seven device checks are open by design and are listed under Human Verification Required.

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1 | BRIDGE SHIP VIEW renders the campaign ship in 3D, top-down by default, and the set-location change still moves it (SC1, SURF-01) | ✓ VERIFIED | `BridgeView.tsx` imports `ShipMapSurface` (line 31) and `shipSceneInput`/`shipOverlayInput` (line 32); `GmBridgeShipPanel` mounts `<ShipMapSurface>` (line 793) with `resetToken` derived from location slug and deck id (line 658). `BridgeView.ship3d.test.tsx` 13/13 pass. |
| 2 | With the dev switch off, S1 renders the 2D map and no scene code runs (T-38-41) | ✓ VERIFIED | `ShipMapSurface.tsx:122` gates on `dev3d === true` before any adapter or builder call. `config/settings.py:39` sets `JANUS_DEV_3D` to `'True'` only for the exact value. `ShipMapSurface.test.tsx` (26/26 pass) mocks `buildSceneModel` to observe calls. |
| 3 | BRIDGE star-map back navigation refocuses the previously selected system or planet after remount (ROADMAP SC1 detail) | ✓ VERIFIED | `SharedConsole.tsx:618,679` call `applyWhenMounted(() => ...)`; `starMapMount.ts` retries per frame for about 1.5 s. `starMapMount.test.ts` 26/26 pass with fake frames. Real start-up timing is confirmed on device (Check 3). |
| 4 | STATUS shows the 3D map as a top-down backdrop behind the dual panels with orbit, zoom, pan and deck-nav crossfade (SC2, SURF-02) | ✓ VERIFIED | `StatusSection.tsx` mounts `<ShipMapSurface>` (line 553) with `transparent`, passive, and no room labels (lines 44-49). `StatusSection.surface.test.tsx` 5/5, `StatusSection.gesture.test.tsx` 12/12 pass. |
| 5 | Tap versus gesture: under 10 px and 300 ms is a tap; a gesture suppresses one following click; the flag is one-shot; a second pointer counts as a gesture (T-41-21) | ✓ VERIFIED | `statusMapGesture.ts` exports `createTapGuard`; `statusMapGesture.test.ts` 17/17 pass; `StatusSection.gesture.test.tsx` 12/12 pass. |
| 6 | STATUS panels stay readable and every panel control stays tappable over the live 3D map (SC2 second clause) | ? UNCERTAIN | Structural rules are in place (wrapper z-index, panel propagation stop, `touch-action` on the canvas only), but legibility over a live map is a visual judgement with no automated check. Routed to Check 4. |
| 7 | The GM map preview is one live 3D canvas in a Map Preview tool-rail panel, with no thumbnail (SC3, SURF-03) | ✓ VERIFIED | `MapPreview.tsx` wraps `ShipMapSurface` with `MapPreview2D` as fallback (lines 20-23). `EncounterView.tsx:628` builds `previewScene3d`; the panel is a `SlideOutPanel` (line 816). No thumbnail or snapshot code exists in the preview files (grep empty). `EncounterView.preview.test.tsx` 9/9, `MapPreview.surface.test.tsx` 5/5, `MapPreviewCard.test.tsx` 5/5 pass. |
| 8 | The preview has no placement affordance; token callbacks are the gated move, remove and status set; opening it triggers no second fetch (D-09b) | ✓ VERIFIED | The `previewScene3d` object (`EncounterView.tsx:628-660`) passes no `armed` or `onPlace` value. Its data comes from the view's own `gmInput` and `gmOverlay`. `EncounterView.preview.test.tsx` covers the token surface and the no-second-fetch rule. |
| 9 | The preview canvas exists only while its panel is open, and its lease releases at close (D-02) | ✓ VERIFIED | `SlideOutPanel` renders its children only when open. `EncounterView.tsx:570` calls `useCanvasOccupancy(showShip3D)` for the tactical canvas. `surfaceBudget.test.tsx` reads 2, then 1, then 0 as the tactical and preview canvases close (6/6 pass). |
| 10 | At most 3 live canvases per page; release is synchronous and idempotent; the count returns to its prior value after every unmount (SURF-04, D-01) | ✓ VERIFIED | `webglLease.ts:8` `MAX_LIVE_CANVASES = 3`; `takeLease` returns null at the cap (line 31). `webglLease.test.ts` 5/5, `useWebGLLease.test.tsx` 8/8, `surfaceBudget.test.tsx` 6/6 (timers frozen and never advanced). The synchronous release is proved in jsdom by a mutation: deferring `release()` by 500 ms fails all six budget tests (per 41-08-SUMMARY). |
| 11 | A fourth surface shows its 2D map with exactly one console.warn and takes no lease; the retry happens on the next mount only (SURF-04, Open Item 12) | ✓ VERIFIED | `surfaceBudget.test.tsx` covers the fourth-surface case. `ShipMapSurface.test.tsx` covers fallback and lease behaviour. |
| 12 | A lost WebGL context shows the 2D map, frees its lease, and the next mount is granted; onLost fires once and never after unmount (plan 02 and 08) | ✓ VERIFIED | `ContextGuard.tsx` releases in a layout-effect cleanup with `gl.forceContextLoss` (synchronous). `ContextGuard.test.tsx` 5/5 and `surfaceBudget.test.tsx` 6/6 pass. Review finding WR-01 notes that recovery requires remount; this matches the plan 08 truth as written (see Gaps Summary and advisory findings). |
| 13 | Ship deck content for S1, S2 and S3 stays within the 150 phone draw-call budget on the real demeter and cronus decks, including the S2 two-deck crossfade peak (SURF-04, VIEW-08 carried forward) | ✓ VERIFIED | `shipSurfaceDrawBudget.test.ts` 5/5 pass. Measured: demeter deck_a 15, cronus deck_b 24, S2 crossfade peak 48, all against `DRAW_CALL_BUDGET` 150. Every room of the deck is drawn (no D-08 filtering). |
| 14 | `ship_deck_data.model_settings` is built per request after fog filtering and never sits in the 30 s TTL cache; `ship_deck_all_decks` gets no `model_settings` key; `docs/schemas/schema-ships.md` documents it (D-08, CLAUDE.md schema-sync rule) | ✓ VERIFIED | `core/payload_builder.py`: `_get_ship_model_settings` caches the raw settings (lines 58-67) and line 203 filters accents per request. `ShipDeckModelSettingsTests` is in `core/tests/test_payload_builder.py:1324`. `manage.py test core.tests.test_payload_builder core.tests.test_model_settings`: 168 tests OK. `schema-ships.md` has 8 `model_settings` references. |
| 15 | A set-location change snaps the camera to the shared view, clears the local pose and local mode, and makes no deck switch or backend change (D-06 amended) | ✓ VERIFIED | `BridgeView.tsx:658` builds `resetToken` from `[locationSlug, currentDeckId]`. `BridgeView.ship3d.test.tsx` covers the reset-token change and local-mode clearing (13/13 pass). Visual confirmation is Check 6. |
| 16 | Sustained cycling on real iPad and phone never leaves a blank or lost canvas, and no too-many-contexts warning appears (ROADMAP SC4) | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Lease, release and fallback code are present and wired (truths 10 to 12), and the tests exercise the transitions in jsdom. Real context exhaustion, recovery, and the release-versus-R3F-teardown ordering (assumption A2) need a real renderer. Routed to Checks 1 to 5 and 7. Counted in `behavior_unverified`, not in the score. |

**Score:** 14/16 truths verified (1 PRESENT_BEHAVIOR_UNVERIFIED, 1 UNCERTAIN; both route to human verification, neither is FAILED)

### Deferred Items

None. Deferred-items filtering (Step 9b) was run. No gap is addressed by a later phase, because no gap exists.

### Required Artifacts

Artifact checks were run through `verify.artifacts` across all eight PLAN files: **31 of 31 passed** (exists, substantive, no stub patterns).

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `core/payload_builder.py` | `_get_ship_model_settings` | ✓ VERIFIED | Present, cached, per-request filter at line 203 |
| `src/components/domain/ship3d/surface/webglLease.ts` | `MAX_LIVE_CANVASES`, `takeLease`, `occupyLease`, `liveCanvasCount` | ✓ VERIFIED | Exports present, cap 3 |
| `src/components/domain/ship3d/surface/ContextGuard.tsx` | synchronous release and context-lost listener | ✓ VERIFIED | Used by `HologramCanvas` when `contextGuard` is set |
| `src/components/domain/ship3d/ShipMapSurface.tsx` | the 2D/3D switch | ✓ VERIFIED | Imported by BridgeView, StatusSection, MapPreview |
| `src/components/domain/maps/starMapMount.ts` | mount predicates and `applyWhenMounted` | ✓ VERIFIED | Used by `SharedConsole.tsx` |
| `.planning/PARITY.md` | rows 43 to 47 and three glb lines | ✓ VERIFIED | Rows 43 to 47 present, all `pending`, no thumbnail row. Three Phase 41 glb checklist lines (lines 90 to 92) |
| `.planning/phases/41-map-surfaces-on-3d/41-DEVICE-CHECK.md` | seven-check run sheet | ✓ VERIFIED | Present. Results tables are blank, as expected until the human run |

### Key Link Verification

`verify.key-links` reported 0 of 19 links. This is a tool limitation, not a wiring failure. The tool searches for the literal target path, but the Python link uses module syntax (`core.ship_scene`) and the TypeScript links use the `@/` and `@components/` aliases. Each link was verified by reading the actual import or usage line:

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `core/payload_builder.py` | `core/ship_scene.py` | `from core.ship_scene import ...` (line 24) | ✓ WIRED | Manual |
| `src/components/domain/ship3d/scene/sceneInput.ts` | `model_settings` type | reads `location.model_settings` (line 127) | ✓ WIRED | Manual |
| `HologramCanvas.tsx` | `ContextGuard.tsx` | import (line 14), mounted under `contextGuard` | ✓ WIRED | Manual |
| `useWebGLLease.ts` | `webglLease.ts` | `takeLease`, `occupyLease` import (line 7) | ✓ WIRED | Manual |
| `SharedConsole.tsx` | `starMapMount.ts` | import (lines 16 to 20), predicates at lines 987 to 1019 | ✓ WIRED | Manual |
| `GalaxyMap.tsx` (and `SystemMap`, `OrbitMap`) | `useWebGLLease.ts` | `useCanvasOccupancy(true)` (line 68) | ✓ WIRED | Manual |
| `ShipMapSurface.tsx` | `useWebGLLease.ts` | `useWebGLLease(active)` (line 149) | ✓ WIRED | Manual |
| `ShipMapSurface.tsx` | `Ship3DView.tsx` | import (line 15), render (line 207) | ✓ WIRED | Manual |
| `EncounterHologram.tsx` | `HologramCanvas.tsx` | import (line 33) | ✓ WIRED | Manual |
| `gm/views/BridgeView.tsx` | `ShipMapSurface.tsx` and `shipSceneInput.ts` | imports (lines 31 to 32), render (line 793) | ✓ WIRED | Manual |
| `dashboard/BridgeView.tsx` | `StatusSection.tsx` | render with `dev3d` (line 170) | ✓ WIRED | Manual |
| `SharedConsole.tsx` | `dashboard/BridgeView.tsx` | import (line 8), `dev3d` prop (line 978) | ✓ WIRED | Manual |
| `MapPreview.tsx` | `ShipMapSurface.tsx` | import (line 10), `scene3d` branch (line 23) | ✓ WIRED | Manual |
| `EncounterView.tsx` and `EncounterPanel.tsx` | `MapPreviewCard.tsx` | imports and render | ✓ WIRED | Manual |
| `surfaceBudget.test.tsx` | `ShipMapSurface.tsx` | import (line 16) | ✓ WIRED | Manual |
| `shipSurfaceDrawBudget.test.ts` | `shipSceneInput.ts` | adapter import and use | ✓ WIRED | Manual |

### Requirements Coverage

Cross-reference: PLAN frontmatter requirement IDs (01: SURF-01, SURF-02; 02: SURF-04; 03: SURF-04; 04: SURF-01, SURF-02, SURF-03; 05: SURF-01; 06: SURF-02; 07: SURF-03; 08: SURF-01 to SURF-04) form the set {SURF-01, SURF-02, SURF-03, SURF-04}. REQUIREMENTS.md maps Phase 41 to exactly SURF-01 to SURF-04 (lines 132 to 135). **No orphaned requirements. Every ID is accounted for.**

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| SURF-01 | 01, 04, 05, 08 | The BRIDGE ship map uses the 3D view | ✓ SATISFIED (dev-gated) | Truths 1, 2, 15. Gated by `JANUS_DEV_3D`, see Gaps Summary note. Device confirmation: Checks 1, 6 |
| SURF-02 | 01, 04, 06, 08 | The STATUS tab shows the 3D map behind its panels | ✓ SATISFIED (dev-gated) | Truths 4, 5. Legibility is UNCERTAIN (truth 6), Check 4 |
| SURF-03 | 04, 07, 08 | The GM map preview uses the 3D view | ✓ SATISFIED (dev-gated) | Truths 7, 8, 9 |
| SURF-04 | 02, 03, 08 | Several 3D surfaces on one page do not exhaust WebGL contexts on iPad or phone | ✓ SATISFIED (automated); device acceptance pending | Truths 10 to 13 are automated and pass. Truth 16 is the device acceptance |

### Anti-Patterns Found

Debt-marker scan (`TBD`, `FIXME`, `XXX`) over all phase-changed non-test source files: **no matches**. Stub-marker scan (`TODO`, `HACK`, `PLACEHOLDER`, "coming soon") over the phase's ship3d, dashboard, hologram, maps and gm components: **no matches**.

Code review (`41-REVIEW.md`, depth quick): 0 critical, 2 warning, 3 info. The user has classed these as **advisory**. None is a must-have failure and none blocks the phase. Each is recorded here so it is not lost.

| # | Severity | File | Finding | Relation to the plans |
| - | -------- | ---- | ------- | --------------------- |
| WR-01 | Warning (advisory) | `ShipMapSurface.tsx:133-145`, `ContextGuard.tsx:17-20` | `webglcontextlost` latches the surface to 2D with no `webglcontextrestored` listener and no `preventDefault`. Confirmed in code: `fail()` sets `failedRef` and never resets. | Matches the plan 08 truth "next mount is granted", so this is a UX gap, not a spec violation. Relevant to Checks 4 and 7. |
| WR-02 | Warning (advisory) | `useWebGLLease.ts:15-30`, `webglLease.ts` | A refused lease is sticky until remount. Confirmed: no subscribe or listener in `webglLease.ts`. | Matches the plan 08 truth "a lease freed while it stays mounted does not flip it to 3D (no retry loop)" and UI-SPEC Open Item 12. Deliberate, but worth a product decision. |
| IN-01 | Info (pre-existing) | `src/entries/SharedConsole.tsx:426,430` | Debug `console.log` of the SSE payload, and an unguarded `fetch` with no `try` | Predates the phase; not a phase 41 must-have |
| IN-02 | Info | `src/components/gm/MapPreview2D.tsx:523-524` | `d: any` on door data, carried over unchanged from the old `MapPreview` | Not a regression |
| IN-03 | Info (latent) | `ContextGuard.tsx:21-29` | `forceContextLoss` runs in every effect teardown, not only on unmount. Latent because the app does not use `StrictMode`. | Not triggered today |

The review disposition file (`41-REVIEW-DISPOSITION.md`) marks all five as `open`. This report does not change those dispositions.

### Behavioral Spot-Checks

Test runs in this verification (the phase's own suites, one invocation each):

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| 21 phase 41 vitest files: surface, lease, budget, gesture, star-map mount, preview, BridgeView, StatusSection, EncounterView preview | `pnpm exec vitest run <21 phase 41 test files>` | 21 files, 192 tests passed | ✓ PASS |
| Payload model_settings and schema pins | `.venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_model_settings` | 168 tests OK | ✓ PASS |
| Lease cap value | `grep MAX_LIVE_CANVASES webglLease.ts` | `= 3` | ✓ PASS |
| Parity rows 43 to 47 present and pending | `grep '^| 4[3-7] |' .planning/PARITY.md` | 5 rows, all `pending` | ✓ PASS |

The full workspace test suite was not run. The phase's targeted suites were run once each.

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) are declared or implied by this phase. Not applicable.

### Human Verification Required

The seven device checks come from `41-DEVICE-CHECK.md`. They require real iPad and phone hardware and are open by design (D-03). They are listed here, not failed. `/terminal/` is never tested at phone size (project rule); the phone run covers the GM console only.

### 1. GM BRIDGE SHIP VIEW and MAP MIRROR cycling (iPad, `/gmconsole/`)

**Test:** With `JANUS_DEV_3D=True`, switch SHIP VIEW to MAP MIRROR and back 20 times, with 3 hard reloads. Include one drag, one pinch and the camera-mode button each cycle.
**Expected:** Every SHIP VIEW shows the 3D ship (or the 2D map if the lease was refused). Every MAP MIRROR shows exactly one star map. No blank, black or lost canvas. SHIP VIEW opens top-down and RESET VIEW appears only after a local gesture.
**Why human:** WebGL context exhaustion on iPad Safari is hardware and browser behaviour (SURF-04, D-03).

### 2. GM ENCOUNTER, Map Preview panel (iPad, `/gmconsole/`)

**Test:** ENCOUNTER on a location with a deckplan. Open and close the Map Preview panel 20 times, switch decks and locations while open, and hard-reload 3 times.
**Expected:** The preview canvas appears on open and is gone on close. The tactical map never goes blank. Caption reads the location name, a middle dot and `3D PREVIEW (DEV)`, with an ellipsis if long. Local pan and zoom work.
**Why human:** Two canvases on one iPad page is the budget case; only a device shows context loss.

### 3. Player BRIDGE, STATUS and MAP tabs (iPad, `/terminal/`)

**Test:** On a BRIDGE view, switch the STATUS and MAP tabs 20 times with 3 hard reloads. On the MAP tab, navigate galaxy to system to orbit and back several times.
**Expected:** No blank or lost canvas on either tab. Each star-map mode shows exactly one star map (two only during a transition). After going back, the camera focuses on the previously selected system or planet.
**Why human:** Star-map remount timing and back-navigation focus depend on real scene start-up time.

### 4. Player STATUS map gestures and panels (iPad, `/terminal/`)

**Test:** STATUS tab with the dev switch on. Drag to orbit, pinch to zoom, two-finger drag to pan, twist to rotate. Tap a stat row to open a detail panel, then tap empty map to dismiss it. Drag the map while a panel is open. Use the deck nav on a multi-deck ship. Scroll the page.
**Expected:** The page never scrolls or bounces under a map gesture. A drag never dismisses an open detail panel; a tap does. Panels stay readable and every panel control stays tappable over the live map. The deck nav crossfades and the camera holds. RESET VIEW appears only after a local gesture. The crisis tint does not block gestures.
**Why human:** Touch gesture versus page scroll, and legibility over a live map, are tactile and visual (truths 4 to 6, truth 6 UNCERTAIN).

### 5. Phone, GM console only

**Test:** On a phone (GM console only): SHIP VIEW to MAP MIRROR 5 cycles, and open and close the Map Preview panel 5 times on an ENCOUNTER location, with one hard reload. Do not test `/terminal/` at phone size.
**Expected:** No blank or lost canvas. Any surface that cannot get a context shows its 2D map.
**Why human:** The phone has the tightest GPU budget; this is the only phone-size target for this phase.

### 6. Set-location snap and routine refresh (GM console)

**Test:** With GM SHIP VIEW open, orbit and pan locally, then set the ship location from the Locations panel. Also change the broadcast projection from an ENCOUNTER view and return.
**Expected:** The set-location change snaps SHIP VIEW back to the shared view and clears the local pose and mode. A routine status refresh does not move the camera.
**Why human:** The snap is a visual effect over real polling and the GM flow.

### 7. No too-many-contexts warning after cycling

**Test:** After the cycling above, check the browser console (Safari Web Inspector on the iPad, or Chrome DevTools with the same cycling) for any message about too many active WebGL contexts.
**Expected:** No such warning during or after the cycling. This confirms the synchronous release runs before R3F's 500 ms teardown (assumption A2).
**Why human:** Cleanup ordering between the guard and R3F's teardown is observable only in a real renderer.

After all seven checks pass, the PARITY rows 43 to 47 move from `pending` to `done`. This is a human step and was not done here.

## Gaps Summary

**No gaps.** No must-have is FAILED, no artifact is MISSING or STUB (31 of 31 pass), and no key link is broken (all 19 links verified by reading the import or usage line). No `must_haves.prohibitions` are declared in any PLAN, so no prohibition routing applies.

Observations for the human reviewer, none of which blocks:

1. **The 3D surfaces are dev-gated.** SURF-01 to SURF-03 are satisfied only when `JANUS_DEV_3D=True` (exact value). The default is off, so production displays keep the 2D map. This matches the documented design: `STATE.md` records that `encounter_hologram` stays untouched until Phase 47, and UI-SPEC defines the dev switch as the mount rule. A human should confirm that the dev gate is meant to stay in place for the whole v4.0 milestone.
2. **Advisory code-review warnings WR-01 and WR-02** are described above. WR-01 is a recovery UX gap after a lost context. WR-02 is a product decision about refused leases. Neither contradicts a plan truth as written.
3. **The key-link tool returned 0 of 19.** This is a string-matching limitation with module syntax and path aliases, not a wiring failure. The links were verified manually.

## Verification Metadata

- **Commit base:** `e64b986`, 53 commits to HEAD; 55 implementation, test and planning files changed in the phase (71 covered files including the phase PLAN and SUMMARY files).
- **Fingerprint:** computed with `gsd_run query verification.fingerprint` (`covered_digest` above).
- **Test runs:** 21 vitest files, 192 tests passed. Python `core.tests.test_payload_builder` and `core.tests.test_model_settings`, 168 tests OK.

---

_Verified: 2026-12-16T20:18:51Z_
_Verifier: Claude (gsd-verifier)_
