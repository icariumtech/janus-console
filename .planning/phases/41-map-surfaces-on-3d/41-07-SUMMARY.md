---
phase: 41-map-surfaces-on-3d
plan: 07
subsystem: gm-console-encounter
tags: [react, react-three-fiber, ship3d, tdd, vitest, gm-console, tool-rail]
status: complete

requires:
  - phase: 41-map-surfaces-on-3d
    provides: "plan 04: ShipMapSurface (kind preview, gm callbacks, behaviour twist, memoised forwarding) and the WebGL lease"
  - phase: 41-map-surfaces-on-3d
    provides: "plan 02: useWebGLLease and useCanvasOccupancy"
provides:
  - "MapPreview as a thin wrapper: the 2D body (MapPreview2D, MapPreview2DProps) or ShipMapSurface when given scene3d (MapPreviewScene3D)"
  - "MapPreviewCard: the MAP PREVIEW card extracted from EncounterPanel, with a sized surface box for the 3D canvas and a truncating caption"
  - "The preview entry on the ENCOUNTER tool rail and its Map Preview slide-out panel, fed from the view's own bundle and gated callbacks"
  - "The tactical map canvas counted toward the WebGL budget (useCanvasOccupancy in EncounterView)"
affects: [41-08 parity row 45 and the device check]

actuals:
  tokens: 21000
  tasks: 3
  commits: 6
plan_head_before: 2f661fbbe73936a9a60b215a8f0e3b11568d812f
plan_head_after: 2bc7d526a61df792856e6a7158c28f6cb94c8ee4

tech-stack:
  added: []
  patterns:
    - "Thin wrapper keeps the old export name and path, so every import and vi.mock of the module keeps working"
    - "SlideOutPanel renders nothing when closed, so the canvas and its lease exist only while the panel is open"
    - "scene3d object and token surface memoised in the view; behaviour is one module constant"

key-files:
  created:
    - src/components/gm/MapPreview2D.tsx
    - src/components/gm/MapPreviewCard.tsx
    - src/components/gm/MapPreviewCard.css
    - src/components/gm/__tests__/MapPreview.surface.test.tsx
    - src/components/gm/__tests__/MapPreviewCard.test.tsx
    - src/components/gm/views/__tests__/EncounterView.preview.test.tsx
  modified:
    - src/components/gm/MapPreview.tsx
    - src/components/gm/EncounterPanel.tsx
    - src/components/gm/views/EncounterView.tsx

key-decisions:
  - "The preview is appended after JANUS in ENCOUNTER_TOOLS; existing entries keep their order"
  - "MapPreviewCard takes a fill prop: true (the tool rail) gives the 4 by 3 box the canvas and the 2D body fill; false (EncounterPanel) adds a --natural modifier so the 2D body keeps its own size exactly as before"
  - "The preview token surface omits armed, onPlace and onDisarm (D-09b); the 2D fallback still gets the spread mutation props the EncounterPanel card had"
  - "scene3d exists only while showShip3D is true, so with the dev switch off the card is the 2D preview and no scene code runs"

patterns-established:
  - "Two canvases of one view are told apart by pose key: the tactical map is the location slug, the preview is preview.<slug>"

requirements-completed: []

coverage:
  - id: D1
    description: "MapPreview without scene3d renders the unchanged 2D body with every prop; with scene3d it renders ShipMapSurface (GM preview, one lease) and the 2D body as fallback; dev3d false builds no scene model"
    requirement: "SURF-03"
    verification:
      - kind: unit
        ref: "src/components/gm/__tests__/MapPreview.surface.test.tsx"
        status: pass
    human_judgment: false
  - id: D2
    description: "The MAP PREVIEW card wraps MapPreview in a sized surface box, shows Loading preview while the map is absent, and EncounterPanel delegates to it with the same props"
    requirement: "SURF-03"
    verification:
      - kind: unit
        ref: "src/components/gm/__tests__/MapPreviewCard.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "The Map Preview tool-rail panel: entry, mount only while open, GM 3D surface with the caption, preview.<slug> pose key, no twist, no projection or rotate, no local mode"
    requirement: "SURF-03"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.preview.test.tsx#Test 1 to Test 3"
        status: pass
    human_judgment: false
  - id: D4
    description: "The preview has no placement affordance and shares the view's callbacks (same identity), orientation, door status, visibility, overlay and shafts; opening and closing makes no fetch or write"
    requirement: "SURF-03"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.preview.test.tsx#Test 4 to Test 6"
        status: pass
    human_judgment: false
  - id: D5
    description: "Dev switch off shows the 2D preview with no scene3d; the tactical canvas counts toward the budget (1, then 2 with the panel open, back to 1, then 0)"
    requirement: "SURF-03"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/EncounterView.preview.test.tsx#Test 7 and Test 8"
        status: pass
    human_judgment: false
  - id: D6
    description: "How the 3D preview, its 4 by 3 box and the truncating caption look and feel in the 300 px panel on a real GM display, and local pan and zoom"
    requirement: "SURF-03"
    verification: []
    human_judgment: true
    rationale: "A visual and gesture check jsdom cannot make; belongs to the plan 08 device check (parity row 45)"

duration: 55 min
completed: 2026-12-16
---

# Phase 41 Plan 07: GM Map Preview on 3D Summary

**The GM ENCOUNTER tool rail gets a Map Preview panel that is one live 3D canvas through `ShipMapSurface`, fed from the view's own bundle and gated callbacks (no placement, no second fetch), with `MapPreview` reduced to a thin wrapper over the shared facade and the old 2D body moved unchanged into `MapPreview2D`.**

## Accomplishments

- `MapPreview.tsx` is now a wrapper taking `MapPreview2DProps` plus an optional `scene3d` (`MapPreviewScene3D`, the surface props without `fallback`). Without it the 2D element only; with it `ShipMapSurface` with that same 2D element as fallback. The 925-line body moved into `MapPreview2D.tsx` with the props interface exported; `DeckplanPreviewPane` and every mock of the module path are untouched and its three suites pass.
- `MapPreviewCard` extracts the MAP PREVIEW card: antd Card, Loading preview placeholder, and a `div.map-preview-card__surface` (position relative, 4 by 3, min height 240) that the absolutely placed canvas fills. The caption ellipsis rule is scoped to that box. `EncounterPanel` delegates to it with the same props (`fill` false keeps the 2D body at its natural size).
- `EncounterView` adds the `preview` tool and a `SlideOutPanel` holding `MapPreviewCard`, fed from `currentDeckMapData`, `shownMapInputs`, the spread `mapMutationProps`, the manifest hull and the bundle slug. `scene3d` exists only while `showShip3D`: GM, kind preview, `mapId` the location slug (pose key `preview.<slug>`), the same overlay, orientation, door status, visibility and shafts as the tactical map, caption `<name> · 3D PREVIEW (DEV)`, behaviour `{ twist: false }`, no projection or rotate callback and no local mode. The token surface has move, remove and status only.
- `useCanvasOccupancy(showShip3D)` counts the tactical canvas toward the page budget, so the preview lease sees the true count (1 plus 1, cap 3).

## TDD Gate Compliance

- **RED 1 (Task 1, tracer):** `MapPreview.surface.test.tsx`, TAP, exit 1, 4 of 5 failing on assertions (`expected null not to be null`: the old MapPreview ignored `scene3d` and never rendered the stubbed 2D body). `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK`. The first RED attempts crashed on a thin map fixture and a missing ResizeObserver; those were fixture faults, not RED, and were fixed before the RED commit. The RED commit carries a no-op `MapPreview2D` skeleton, since a missing module is `INVALID_RED` (the plan 04 approach). Semantic assessment: target `with scene3d draws the shared surface as a GM preview` ran and failed because no surface rendered.
- **GREEN 1:** `e48be01`, 5 of 5 plus the gm views suites (230 tests) pass, typecheck exit 0. Tracer gate: verify re-run end to end, passed, expansion continued.
- **RED 2 (Task 2):** `MapPreviewCard.test.tsx`, exit 1, 5 of 5 failing on assertions against a skeleton card. `RED_EVIDENCE_OK`. Test 4 (EncounterPanel) first failed for a harness reason (the mocked listing had no decks); fixed, then it failed on the delegation assertion (no surface box). Semantic assessment: target `renders the MAP PREVIEW card around MapPreview` failed on the missing title.
- **GREEN 2:** `598966c`, gm component tests 14 of 14 pass, typecheck exit 0.
- **RED 3 (Task 3):** `EncounterView.preview.test.tsx`, exit 1, 9 of 9 failing on assertions (no `preview` tool entry, tactical canvas count 0). `RED_EVIDENCE_OK`. Semantic assessment: target `the tool rail holds a Map Preview entry` failed because the entry was absent.
- **GREEN 3:** `2bc7d52`, `src/components/gm` 17 files, 248 tests pass; full suite 157 files, 2883 tests pass; typecheck exit 0.
- No REFACTOR commit.

## Task Commits

1. `94072fa` test(41-07): failing tests for the MapPreview wrapper over ShipMapSurface
2. `e48be01` feat(41-07): MapPreview becomes a thin wrapper over ShipMapSurface
3. `3e3a652` test(41-07): failing tests for the extracted MapPreviewCard
4. `598966c` feat(41-07): extract the MAP PREVIEW card into MapPreviewCard
5. `1030281` test(41-07): failing tests for the Map Preview tool-rail panel
6. `2bc7d52` feat(41-07): Map Preview tool-rail panel with a live 3D canvas

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RED commits carry no-op skeletons**
- **Found during:** Tasks 1 and 2 (RED)
- **Issue:** A failing import of a not-yet-existing module is `INVALID_RED`.
- **Fix:** Committed API-shape skeletons of `MapPreview2D.tsx` and `MapPreviewCard.tsx` with the tests; GREEN overwrote them.
- **Files modified:** `MapPreview2D.tsx`, `MapPreviewCard.tsx`
- **Commits:** `94072fa`, `3e3a652`
- **Consequence:** the plan asked for `git mv` so history follows the body. Because the skeleton was committed first, `git log --follow` on `MapPreview2D.tsx` starts at the GREEN commit; the old history stays on `MapPreview.tsx`. The body itself is unchanged apart from the rename of the function and props interface and a header comment.

**2. [Rule 1 - Bug avoided] `fill` modifier on the card**
- **Found during:** Task 2
- **Issue:** The plan's surface box has a 240 px minimum height, but the 2D body at its natural size has a 550 px minimum, so inside the box it would overflow the EncounterPanel card.
- **Fix:** `MapPreviewCard` takes `fill`; false adds `map-preview-card__surface--natural` (auto aspect ratio, no minimum), true (the tool rail) uses the sized box and passes `fill` to the 2D body. EncounterPanel's card therefore looks as before.
- **Files modified:** `MapPreviewCard.tsx`, `MapPreviewCard.css`
- **Commit:** `598966c`

**Total deviations:** 2 auto-fixed (1 blocking, 1 bug avoided). **Impact:** none on scope.

## Authentication Gates

None.

## Known Stubs

None. The "Loading preview..." placeholder is the real pre-load state, moved from EncounterPanel unchanged.

## Threat Flags

None. No endpoint, auth path or file access was added. T-41-24 (same gated callbacks, identity and no-fetch tests), T-41-25 (canvas unmounts at close, count falls), T-41-26 (no armed, place or disarm, test) and T-41-27 (wrapper stays 2D without scene3d, three DeckplanPreviewPane suites pass) are mitigated and tested.

## Issues Encountered

None blocking. jsdom prints a "getContext not implemented" error from the existing `TokenPalette` test; it predates this plan and is unrelated.

## Verification Results

- `pnpm vitest run src/components/gm`: 17 files, 248 tests passed
- `pnpm vitest run` (full suite): 157 files, 2883 tests passed
- `pnpm run typecheck`: exit 0
- Acceptance: `MapPreview2D.tsx` tracked and `export function MapPreview2D` count 1; `MapPreviewCard` in `EncounterPanel.tsx` 2; `map-preview-card__surface` in the CSS 3; `key: 'preview'` in `EncounterView.tsx` 1; `useCanvasOccupancy` 2

## Next Phase Readiness

Ready for plan 08 (parity row 45 and the device check of the preview box, caption truncation and local pan and zoom). SURF-03 is not marked complete: `requirements.ready-ids` reports it blocked by sibling plans.

## Self-Check: PASSED

- FOUND: MapPreview2D.tsx, MapPreviewCard.tsx, MapPreviewCard.css, MapPreview.surface.test.tsx, MapPreviewCard.test.tsx, EncounterView.preview.test.tsx
- FOUND commits: 94072fa, e48be01, 3e3a652, 598966c, 1030281, 2bc7d52
