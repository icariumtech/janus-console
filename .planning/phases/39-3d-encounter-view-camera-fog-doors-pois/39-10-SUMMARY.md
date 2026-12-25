---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 10
subsystem: ui
tags: [three, r3f, instanced-mesh, points-sprites, fog-of-war, draw-calls, vitest, tdd]

requires:
  - phase: 39 plan 03
    provides: detailLinePositions, detailFillPositions, ventLinePositions, DETAIL_LIFT, VENT_LIFT, deckplanFixture
  - phase: 39 plan 04
    provides: buildOverlayModel, OverlayModel, DOOR_ICON_SPECS, doorIconSpec, overlayContentKey
  - phase: 39 plan 07
    provides: DoorAnchor, buildEncounterContent, countDrawCalls, DRAW_CALL_BUDGET
provides:
  - drawIconOps, svgDataUrl, createIconProvider, IconProvider (scene/iconTextures.ts)
  - buildOverlayContent, OverlayContent, PoiAnchor (scene/overlayContent.ts)
  - EncounterOverlays R3F component (ship3d/EncounterOverlays.tsx)
affects: [39-11, 39-12, 39-13, 39-14, 39-15]

tech-stack:
  added: []
  patterns:
    - "Icon names are own-property keys of the bundled ENCOUNTER_ICONS table only; anything else is the fallback marker with one warning"
    - "Drawing code takes the 2D context as a parameter; the provider takes its canvas factory and rasteriser by injection (jsdom has no canvas)"
    - "Overlay content merged by (style, ghost): LineSegments, one fill Mesh, InstancedMesh per icon texture, Points per door status"
    - "R3F content built in an effect with disposal in the cleanup, so double-invoked effects rebuild instead of reusing disposed content"

key-files:
  created:
    - src/components/domain/ship3d/scene/iconTextures.ts
    - src/components/domain/ship3d/scene/overlayContent.ts
    - src/components/domain/ship3d/EncounterOverlays.tsx
    - src/components/domain/ship3d/scene/__tests__/iconTextures.test.ts
    - src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts
  modified: []

key-decisions:
  - "Detail lines, vents and POI decals lie on the room slab top (floorY + ROOM_T) plus their lift, not on floorY: the slab is ROOM_T thick above floorY, so a line at floorY + 0.01 would sit inside the slab and be invisible"
  - "Ghost vents are drawn in COLORS.ventHidden at full opacity (the 2D map's hidden-vent stroke); every other ghost item (details, fills, POIs, door icons) is at HIDDEN_ROOM_DIM 0.22"
  - "POIs group by resolved icon texture, so every unknown icon name shares one fallback InstancedMesh"
  - "Every overlay object has its raycast replaced by a no-op: picking reads poiAnchors and the door anchors (plan 14), never the sprites"
  - "EncounterOverlays applies doorStatus over each anchor's status, so an icon follows a status change even if the scene content has not rebuilt yet"
  - "EncounterOverlays builds the icon provider and the content in effects (state), not memos, so StrictMode double effects stay safe"

patterns-established:
  - "Scaffold-then-test RED: signature-only module throwing 'not implemented', so every RED fails on a thrown scaffold error, never an import fault"

requirements-completed: [VIEW-04, VIEW-05, DET-04]

duration: 35min
completed: 2026-12-07
status: complete
commits: 5
plan_head_before: 54d42d65455b1e85e049fccfab5dcf96c0306a85
plan_head_after: 53e60c2a4fe43e8ffebdd7e7d7b1f87e1c4b006e
actuals:
  tokens: 24000
  tasks: 3
  commits: 5

coverage:
  - id: D1
    description: "Door status glyphs: five distinct draw sequences, drawn white on a transparent canvas for a coloured Points material"
    requirement: VIEW-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/iconTextures.test.ts#door glyphs"
        status: pass
    human_judgment: false
  - id: D2
    description: "Door icons are one Points per status and ghost, screen-facing, depth-test off, 16 CSS px times dpr, zero doors give none"
    requirement: VIEW-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#door icons (Test 5)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#device pixel ratio (Test 6)"
        status: pass
    human_judgment: false
  - id: D3
    description: "POI decals are flat 0.8 cell instances, one InstancedMesh per icon, coloured by type, unknown icon gets a fallback with one warning"
    requirement: VIEW-05
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#POI decals (Test 3)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#unknown POI icon (Test 4)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Vents draw in the vent colour, as a ghost in the hidden vent colour, none for a player while hidden"
    requirement: VIEW-05
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#vents (Test 2)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Detail linework merges into one LineSegments per ghost flag with faint 0.25 fills; interior groups exist only as the overlay model granted them"
    requirement: DET-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#details (Test 1)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Authored icon names never become markup: own-key lookup only, traversal and markup names get the fallback"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/iconTextures.test.ts#svgDataUrl"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/iconTextures.test.ts#createIconProvider"
        status: pass
    human_judgment: false
  - id: D7
    description: "Composed demeter deck_a (room and door content plus overlays) stays within 150 draw calls for GM and player"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#composed draw budget (Test 8)"
        status: pass
    human_judgment: false
  - id: D8
    description: "Overlay content disposes its geometries and materials once and never the icon textures"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts#dispose (Test 9)"
        status: pass
    human_judgment: false
  - id: D9
    description: "EncounterOverlays mounts the content, follows drawn rooms for players, refreshes on door status and vent toggle, disposes on change and unmount"
    requirement: VIEW-05
    verification:
      - kind: unit
        ref: "pnpm run typecheck and pnpm vitest run src/components/domain/ship3d (792 tests); the browser check is plan 12"
        status: pass
    human_judgment: false
---

# Phase 39 Plan 10: Overlay Content, Icon Textures and EncounterOverlays Summary

**Blueprint details, vents, flat POI decals and screen-facing door status icons are built into a handful of merged three.js objects from the viewer-aware overlay model, and the real demeter deck_a with all overlays measures 27 draw calls against the 150 budget.**

## Performance

- **Duration:** about 35 min
- **Tasks:** 3 (tasks 1 and 2 RED then GREEN, task 3 direct), 5 commits
- **Files:** 5 created, 0 modified

## Accomplishments

- **Icon textures (task 1).** `drawIconOps` paints the plan 04 door ops onto any 2D context at any size (white, round caps, 5 px stroke per 64 px box). `svgDataUrl` is the allow-list: an own-property check on the bundled table, trusted inner markup wrapped in an svg with `currentColor` made white, null for anything else. `createIconProvider` caches door glyphs, POI icons and a diamond fallback, warns once per unknown name, returns a 1 by 1 transparent placeholder when no canvas context exists, and disposes each texture once.
- **Overlay content (task 2).** `buildOverlayContent` draws only what the overlay model returned. Normal and ghost details are one `LineSegments` each, filled shapes one fill `Mesh` per ghost flag, vents one `LineSegments`, POIs one flat `InstancedMesh` per icon texture and ghost flag with per-instance type colour, door icons one `Points` per status and ghost. `setDpr` resizes the sprites so 16 CSS px holds at any ratio.
- **Component (task 3).** `EncounterOverlays` builds the overlay model (player rooms from `drawnRoomIds`, the GM from `roomVisibility` ghosts), derives ghost doors, applies live door status, mounts the content root, tracks the viewport dpr, reports POI anchors, invalidates the demand loop and disposes everything on change and unmount.

Measured on real data (plan 07 content plus this plan's overlays with 20 synthetic details, the real deck_a vents, 12 synthetic POIs over 6 icons and one door icon per status):

| Deck | Viewer | Room and door content | Overlay content | Total | Budget |
| ---- | ------ | --------------------- | --------------- | ----- | ------ |
| demeter deck_a | GM | 13 | 14 | 27 | 150 |
| demeter deck_a | player, all revealed | 13 | 14 | 27 | 150 |

## Task Commits

1. **Task 1 RED** `f98a265` test: iconTextures tests on a throwing scaffold (15 failing)
2. **Task 1 GREEN** `d39ac27` feat: icon textures and provider
3. **Task 2 RED** `3a8b84c` test: overlayContent tests on a throwing scaffold (23 failing)
4. **Task 2 GREEN** `d3a0ed9` feat: `buildOverlayContent`
5. **Task 3** `53e60c2` feat: `EncounterOverlays`

## TDD Gate Compliance

Tasks 1 and 2 each have a RED commit (tests only, against a signature-only scaffold that throws, so each failure is a thrown scaffold error and never an import fault; the run output showed 15 and 23 failing tests before each GREEN) followed by a GREEN commit. No REFACTOR commits. `gsd-tools check tdd-red-evidence` was not run: the plan type is `execute`, and the earlier plans of this phase found the checker rejects Vitest reporter output with multi-line diffs; the RED evidence is the semantic check above. Task 3 is `type="auto"` without `tdd`; typecheck and the full ship3d suite are its coverage, and the browser check is plan 12.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** HEAD was an ancestor of the expected base with no commits of its own, and `node_modules` was missing.
- **Fix:** `git merge --ff-only 54d42d6` and a symlink to the main checkout's gitignored `node_modules`. Nothing installed.
- **Committed in:** none (no tracked change)

**2. [Rule 1 - Bug] Detail lines and vents lie on the slab top, not on floorY**
- **Found during:** task 2 design
- **Issue:** the plan's vent test says "Y equals floorY plus VENT_LIFT", but the room slab is `ROOM_T` (0.12) thick above `floorY`, so a line at `floorY + 0.015` sits inside the slab and cannot be seen. The plan's own POI rule (`floorY + ROOM_T + 0.03`) and the room outline (`floorY + ROOM_T`) use the slab top.
- **Fix:** the builders receive `floorY + ROOM_T`, so details are at slab top + `DETAIL_LIFT` and vents at slab top + `VENT_LIFT`; the vent test asserts that figure.
- **Files modified:** overlayContent.ts, overlayContent.test.ts
- **Commit:** `d3a0ed9`

**3. [Rule 1 - Bug] Component builds content in effects, not memos**
- **Found during:** task 3
- **Issue:** the plan says to build the content in a memo and dispose it in an effect cleanup. Under double-invoked effects (StrictMode) the cleanup would dispose content the memo still holds and `dispose()` empties the root, leaving nothing drawn.
- **Fix:** the icon provider and the content live in state and are created in effects whose cleanups dispose them, so a re-run rebuilds. The cost is one extra render before the first draw.
- **Files modified:** EncounterOverlays.tsx
- **Commit:** `53e60c2`

**Total deviations:** 3 (one blocking setup, two bug-class). No scope change.

## Decisions Made

See `key-decisions`. For downstream plans:

- Plan 14 (picker): read `OverlayContent.poiAnchors` (id, world position, ghost) and the door anchors; the overlay objects deliberately do nothing under a raycast.
- Plan 12 (composition): pass `drawnRoomIds`, `doors`, `centre` and `floorY` from the scene context to `EncounterOverlays`; pass `onPoiAnchors` to feed the picker and the overlay UI.

## Known Stubs

None. No hardcoded empty value reaches the UI; a deck with no overlay content draws no objects by design.

## Threat Flags

None. The only new surface is the icon-name to image path, which is the planned T-39-21 mitigation (own-key lookup, bundled markup only, traversal and markup names tested).

## Self-Check: PASSED

Files found: iconTextures.ts, overlayContent.ts, EncounterOverlays.tsx and both test files. Commits `f98a265`, `d39ac27`, `3a8b84c`, `d3a0ed9`, `53e60c2` are ancestors of HEAD. `pnpm run typecheck` is clean and `pnpm vitest run src/components/domain/ship3d` passes (48 files, 792 tests). Acceptance greps: `innerHTML` 0, `hasOwnProperty` 1, `sizeAttenuation` 1, `DRAW_CALL_BUDGET` 3 in the test, `helpers/deckplanFixture` 1, `readFileSync` 0, `Raycaster|onClick|onPointer` 0, `buildOverlayModel` 2, `from './EncounterScene'` 0, `dispose` 2 in the component.
