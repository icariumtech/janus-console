---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 12
subsystem: ui
tags: [camera, crossfade, sessionStorage, r3f, vitest, tdd, encounter, deck-switch]
requires:
  - phase: 40
    provides: "40-05 deckCrossfade state machine, applyFade, poseStore codec; 40-08 drag lock on the rig; 40-11 hub shaft wiring and ShaftStubLayer"
provides:
  - "camera/usePoseRestore.ts: usePoseRestore({controls, storage, wire, onRestored}) -> {clear}"
  - "CameraRig prop pose?: {storage, wire}; sharedKey is now mode|yawDeg (a deck switch no longer snaps the camera)"
  - "scene/useDeckFade.ts: useDeckFade({deckId, snapshot, reducedMotion}) -> {outgoing, fade, onDone(startMs?)} and type DeckSnapshot"
  - "scene/DeckFadeDriver.tsx: {fade, incomingRoot, outgoingRoot, onDone(startMs)}"
  - "EncounterCanvasContent mounts a passive outgoing EncounterScene plus the driver for the 400 ms of a deck switch"
  - "Shaft stub marker material carries a uOpacity uniform, so applyFade fades the stubs of a deck with it"
affects: [40-13]
plan_head_before: cb030014d4a1ce671fb3b12573726a25fb8d476a
plan_head_after: 92375bfe789de9766b15b77cf1543ba7f47bf600
actuals:
  tokens: 12664
  tasks: 3
  commits: 5
tech-stack:
  added: []
  patterns:
    - "The outgoing deck is a snapshot of the viewer's own previous render, kept in a ref and promoted by a layout effect on a deck id change; it is dropped by onDone, so at most two decks exist"
    - "onDone carries the startMs of the fade it belongs to, so a late notice never ends a newer fade"
    - "The restore runs after the shared rest pose: wire state is first paint, the matching local pose follows; the shared-key effect clears the stored pose on every run after the first"
key-files:
  created:
    - src/components/domain/ship3d/camera/usePoseRestore.ts
    - src/components/domain/ship3d/camera/__tests__/usePoseRestore.test.tsx
    - src/components/domain/ship3d/scene/useDeckFade.ts
    - src/components/domain/ship3d/scene/DeckFadeDriver.tsx
    - src/components/domain/ship3d/scene/__tests__/useDeckFade.test.tsx
  modified:
    - src/components/domain/ship3d/camera/CameraRig.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/scene/shaftStubContent.ts
    - src/components/domain/ship3d/scene/fadeMaterials.ts
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
    - src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts
    - src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts
    - src/components/domain/ship3d/scene/__tests__/shaftStubContent.test.ts
key-decisions:
  - "usePoseRestore is tested against a real camera-controls instance on a real orthographic camera instead of a hand-made fake, so the applied numbers are the ones the controls hold"
  - "The shared-key effect clears the stored pose by comparing with the previous key (a ref), not with a first-mount flag, so a StrictMode double run of the mount effect never clears it"
  - "The snapshot carries the location slug; a change of location is a cut, never a crossfade of one ship into another"
  - "The outgoing deck draws overlays and tokens only (plan text); it writes nothing into the anchor lookups, so the live deck's POI and door anchors are never clobbered"
  - "The driver is mounted only while a fade runs and after both scenes, so its frame callback runs after theirs and a content swap in the same frame is faded before it renders"
requirements-completed: []
coverage:
  - id: D1
    description: "A deck switch keeps the camera: deckId is out of the shared key, the key is mode and rotation only, and a GM mode or 90 degree change still snaps and clears the stored pose"
    requirement: VIEW-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: a deck switch keeps the camera (plan 12, D-19, VIEW-07, VIEW-09)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Reload restores the display's own look-around only on a full wire match; saved at gesture end, cleared by RESET VIEW and GM changes; hostile storage never throws"
    requirement: VIEW-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/usePoseRestore.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "The 400 ms two-deck crossfade: previous-deck snapshot with its own tokens, cut under reduced motion, no fade on first paint, switch during a fade keeps two decks, passive outgoing scene, stub markers fade with their deck"
    requirement: VIEW-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/useDeckFade.test.tsx"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: the two-deck crossfade in the canvas"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shaftStubContent.test.ts#deck crossfade (plan 12, D-09)"
        status: pass
    human_judgment: true
    rationale: "Smoothness of the fade, the unmoved camera and the reduced-motion cut are only observable in a real browser with WebGL (recorded for plan 13)"
  - id: D4
    description: "Only the selected deck is drawn: strict node, controller and Ship3DView tests that fail against broken narrowing variants"
    requirement: VIEW-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts#only the selected deck is drawn"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts#the scene controller draws one deck at a time"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#the player follows the wire deck"
        status: pass
    human_judgment: false
duration: 30min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 12: Deck Switch Crossfade and Pose Restore Summary

**A deck switch now leaves the camera alone and crossfades the old deck (its own snapshot of tokens and props) into the new one over 400 ms with at most two decks, and a reloaded display restores its own look-around from sessionStorage only on a full wire match.**

## Performance

- **Duration:** about 30 min (start time was not captured at spawn, so this is an estimate)
- **Completed:** 2026-12-10
- **Tasks:** 3 (all `tdd="true"`)
- **Files modified:** 14 (5 created, 9 modified)

## Accomplishments

- `CameraRig`'s `sharedKey` is `mode|yawDeg`; `deckId` is gone from it (D-19). A deck change leaves the controls where they are; a GM mode or 90 degree change still snaps every display to the shared pose and now also clears the stored pose; RESET VIEW clears it too. The first run of the key effect (mount, reload, reconnect) never clears.
- `usePoseRestore` restores a stored pose when the controls appear (and for the fresh controls of a mode change), only when `loadPose` accepts it against slug, projection, rotation and deck; saves on `controlend` only (never per frame, never on mount); `clear()` wraps `clearPose`; every storage call is guarded. The rig re-evaluates divergence after a restore so RESET VIEW shows.
- `useDeckFade` keeps the last committed snapshot and, on a deck id change after first mount, promotes it to `outgoing` through `switchDeck` in a layout effect. Reduced motion and a change of location are cuts. A late `onDone(startMs)` for an older fade is ignored.
- `DeckFadeDriver` (mounted only during a fade, after both scenes) ticks `tickDeckFade` once per frame and applies `applyFade` to both yaw groups; at the end it writes 1 to the incoming and 0 to the outgoing root and calls `onDone`. The hub renders a passive outgoing `EncounterScene` (its own controller and geometry cache) with overlays and tokens only: no picker, labels, tracker, drag, placement or shaft layer, and no write into the anchor lookups.
- Shaft stub markers now have a `uOpacity` uniform (default 1, fragment alpha `vDim * uOpacity`), so `applyFade` fades them with their deck and the GM ghost dim stays in the vertex data (the plan 05 and 11 note).
- Task 3 evidence: every deck of demeter and cronus narrows to exactly its own nodes (deck ids, room ids, exact single-deck tally, the decks partition the full model), the real controller draws each deck inside its own floor band with bounded content and a repeat switch leaves nothing behind, and `Ship3DView` hands the hologram deck A then B then A with the matching model and rooms and falls back to the first deck for an unknown id. The strict cases fail against two deliberately broken `narrowToActiveDeck` variants (keep all decks; fall back to the last deck), then the file was restored.

## Task Commits

1. **Task 1 RED** `f399c28` test: deck-switch camera and pose restore tests
2. **Task 1 GREEN** `32299ea` feat: keep the camera across a deck switch and restore the local pose
3. **Task 2 RED** `2ed46e1` test: deck crossfade wiring tests
4. **Task 2 GREEN** `6d1a21d` feat: crossfade the old deck into the new one on a deck switch
5. **Task 3** `92375bf` test: pin the one-deck-only and wire-follow behaviour (no production defect found, so no GREEN fix commit)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Shaft stub marker could not fade**
- **Found during:** Task 2 (known issue from plans 05 and 11)
- **Issue:** The marker `ShaderMaterial` had no `uOpacity`, so `applyFade` left stub markers at full opacity while their deck faded; the plan says stubs fade with their deck.
- **Fix:** Added a `uOpacity` uniform (1) and multiplied it into the fragment alpha; updated the `fadeMaterials.ts` header comment; added a test in `shaftStubContent.test.ts`.
- **Files modified:** `scene/shaftStubContent.ts`, `scene/fadeMaterials.ts`, `scene/__tests__/shaftStubContent.test.ts` (the last three are outside the plan's file list)
- **Commit:** `6d1a21d`

**2. [Rule 2 - Missing critical functionality] A change of location must not crossfade two ships**
- **Found during:** Task 2
- **Issue:** The snapshot compared deck ids only, so switching the encounter to another location whose deck id differs would fade the old ship into the new one.
- **Fix:** `DeckSnapshot` carries `mapIdentity`; a differing location is a cut. Test added.
- **Commit:** `6d1a21d`

**3. [Rule 1 - Bug prevention] A late done notice could end a newer fade**
- **Issue:** `onDone` with no fade identity could clear a fade started by a switch during a fade.
- **Fix:** `onDone(startMs?)` ignores a notice whose `startMs` differs from the running fade; the driver passes it. Test added.
- **Commit:** `6d1a21d`

### Plan wording not followed literally

- The plan asked to add the outgoing identity to `sameHologram`. The outgoing deck is internal hook state, not a prop, so `sameHologram` has nothing to compare; `sameCanvasContent` compares `outgoing`, `fade` and `onFadeDone`.
- Hub test mocks (picker, labels, tracker, drag, placement, overlays, token and shaft layers) now render a marker div so the passive outgoing scene can be asserted by count; `data-map` was added to the scene mock.
- `usePoseRestore` tests use a real camera-controls instance rather than a hand-made fake controls object.
- Task 3 had no real defect to fix, so its two planned commits are one.

**Total deviations:** 3 auto-fixed (2 Rule 2, 1 Rule 1). **Impact:** small, all inside the crossfade path; no scope growth beyond the stub marker uniform.

## Known Limits

- DOM labels do not follow the fade: room labels, shaft stub labels and token initials are drawn by DOM overlays outside `applyFade`'s reach. During the 400 ms the incoming labels show at full opacity and the outgoing deck has none (plan text: overlays and tokens only), so labels appear and vanish instead of fading. Plan 13 to judge in the browser; a fix would read the fade factor from the yaw group's `userData` in each label layer's frame loop.
- The outgoing deck draws no shaft stubs (the plan's passive variant has no stub layer; its labels could not fade), so a stub of the old deck disappears at the start of the fade while the new deck's stubs fade in.
- The pose is saved on `controlend` only (as planned); a deck change after the last gesture leaves a stored pose whose deck no longer matches, so a reload then shows the shared pose (UI-SPEC Open Item 9, kept as written). The restore also applies on the GM console display.
- A switch to a deck missing from the loaded decks falls back to the first deck in `Ship3DView`, so the drawn deck id does not change and no fade runs (flagged assumption of the plan).
- Real-browser checks recorded for plan 13: GM deck switch on a hard-refreshed build leaves the camera still and fades smoothly (including on a phone); a player reload returns to deck, mode, rotation, reveal and own pose; reduced motion cuts; the two-deck draw peak is counted.
- Pre-existing flaky test, not touched: `TokenDragLayer` "slides the ghost home over 200 ms" fails intermittently in large parallel runs and passes in isolation (18 of 18); it failed in two of the full runs here and passes on its own (see `deferred-items.md`).
- Requirements VIEW-07 and VIEW-09 stay open: sibling plans (04 done, 13) still declare them, so `requirements.ready-ids` blocks them.
- No stubs in the placeholder sense; the WINDOWS ledger gets no entry.

## Threat Flags

None. The stored pose is read only through `loadPose` (T-40-39), the outgoing snapshot is the viewer's own previous render and is dropped when the fade ends (T-40-40), at most two decks exist (T-40-41), and the hook state changes only on a deck change (T-40-42).

## Self-Check: PASSED

- Created files exist: `usePoseRestore.ts`, `usePoseRestore.test.tsx`, `useDeckFade.ts`, `DeckFadeDriver.tsx`, `useDeckFade.test.tsx`.
- Commits `f399c28`, `32299ea`, `2ed46e1`, `6d1a21d`, `92375bf` are ancestors of HEAD.
- `pnpm vitest run src/components/domain/ship3d`: 1398 of 1399 pass; the one failure is the known flaky TokenDragLayer slide test (passes alone). `pnpm run typecheck` exits 0.
- Acceptance greps: old shared key count 0, `usePoseRestore` in CameraRig 2, `controlend` in the hook 3, `applyFade` in the driver 4, `useDeckFade` in the hub 2, `useDeckFade.test.tsx` 8 tests.
