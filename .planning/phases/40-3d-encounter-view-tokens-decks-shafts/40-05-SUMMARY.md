---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 05
subsystem: ui
tags: [crossfade, deck-switch, sessionStorage, three, vitest, tdd, encounter]
requires:
  - phase: 39
    provides: rotationTween.ts (cubic ease-in-out for the 90 degree yaw, now exported and shared)
provides:
  - "ship3d/camera/rotationTween.ts: easeInOutCubic now exported"
  - "ship3d/scene/deckCrossfade.ts: CROSSFADE_MS, DeckFade, initialDeckFade, switchDeck, tickDeckFade, deckCount"
  - "ship3d/scene/fadeMaterials.ts: applyFade(root, factor)"
  - "ship3d/camera/poseStore.ts: POSE_KEY_PREFIX, StorageLike, PoseWire, StoredPose, savePose, loadPose, clearPose"
affects: [40-12, 40-13]
plan_head_before: 33c5f06d963ac78dc9263b736754d473eb806443
plan_head_after: 2e396fe1592c8ad3c9e90df543fef3b98490bb91
actuals:
  tokens: 8000
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Time is always a parameter: the crossfade state machine and its ticks never read a clock"
    - "Fade writes base * factor from a base stored once in material.userData.fadeBase, so baked dims survive and a factor of 1 restores exactly"
    - "Injected StorageLike plus a strict untrusted-input decoder (version, exact keys, finite bounded numbers, size cap) that discards bad entries and never throws"
key-files:
  created:
    - src/components/domain/ship3d/scene/deckCrossfade.ts
    - src/components/domain/ship3d/scene/__tests__/deckCrossfade.test.ts
    - src/components/domain/ship3d/scene/fadeMaterials.ts
    - src/components/domain/ship3d/scene/__tests__/fadeMaterials.test.ts
    - src/components/domain/ship3d/camera/poseStore.ts
    - src/components/domain/ship3d/camera/__tests__/poseStore.test.ts
  modified:
    - src/components/domain/ship3d/camera/rotationTween.ts
    - src/components/domain/ship3d/camera/__tests__/rotationTween.test.ts
key-decisions:
  - "deckCrossfade imports easeInOutCubic from rotationTween (one curve for the yaw and the crossfade); out = 1 - e, in = e"
  - "Stored pose key is janus.ship3d.pose.<slug>; the stored JSON is {v:1, wire:{slug,projection,rotationOffset,deckId}, pose:{position,target,zoom}} with exact keys"
  - "A malformed entry is removed; a well formed entry whose wire differs is kept and reads as no pose (the next save overwrites it)"
  - "applyFade leaves a ShaderMaterial without a uOpacity uniform completely untouched (no opacity, no transparent change)"
requirements-completed: [VIEW-07, VIEW-09]
coverage:
  - id: D1
    description: "400 ms deck crossfade on the shared cubic ease, at most two decks, switch-during-fade rule, reduced-motion cut, no fade on first paint"
    requirement: VIEW-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/deckCrossfade.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/rotationTween.test.ts#easeInOutCubic"
        status: pass
    human_judgment: false
  - id: D2
    description: "applyFade multiplies each material's base opacity or uOpacity, keeps the 0.22 ghost dim, fades shared materials once, picks up new meshes, restores exactly at 1"
    requirement: VIEW-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/fadeMaterials.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "sessionStorage pose codec: per-slug, loaded only on a four-value wire match, malformed or oversized values discarded, throwing storage tolerated"
    requirement: VIEW-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/poseStore.test.ts"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D4
    description: "How the crossfade looks and feels on a real canvas, and the pose restore after a real reload (wiring is plan 12)"
    requirement: VIEW-07
    human_judgment: true
    rationale: "Pure modules only; visual smoothness and the reload behaviour are judged once plan 12 wires them"
duration: 6 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 05: Deck crossfade, material fade and pose codec Summary

**A 400 ms two-deck crossfade state machine on the shared cubic ease, a base-opacity-preserving material fade, and a strict sessionStorage pose codec keyed on four wire values, all as pure tested modules ready for plan 12.**

## Performance

- **Duration:** 6 min (2026-12-10T03:20:17Z to 03:26Z)
- **Tasks:** 3 (all `tdd="true"`: RED test commit then GREEN feature commit each)
- **Files:** 8 (6 created, 2 modified)

## Accomplishments

- `easeInOutCubic` is exported from `rotationTween.ts` with no other edit; `deckCrossfade.ts` imports it, so the crossfade and the 90 degree yaw share one curve (the `Math.pow(-2` grep is 0).
- `deckCrossfade.ts`: `switchDeck` is a no-op for the current deck, a cut under reduced motion, and during a fade demotes the incoming deck to outgoing and drops the one fading out, so `deckCount` never exceeds 2. `tickDeckFade` returns `out = 1 - e`, `in = e`, clamped, and the settled one-deck state at 400 ms. `initialDeckFade` is one deck with no fade (first paint, reconnect).
- `fadeMaterials.ts`: `applyFade(root, factor)` walks the subtree once per distinct material, stores the base in `userData.fadeBase` the first time it is seen, writes `base * factor` and restores `transparent` at 1. It never creates a material, so the baked 0.22 ghost dim survives (Pitfall 3).
- `poseStore.ts`: `savePose`, `loadPose`, `clearPose` over an injected `StorageLike`, key `janus.ship3d.pose.<slug>`. Loading checks version 1, exact keys, finite numbers within 1e6, a 2000 character cap and all four wire values; a malformed entry is removed; every storage call is guarded.

## Material coverage (Task 2 listing)

| Material class | Where | Faded through |
|---|---|---|
| ShaderMaterial (holo) | `createHoloMaterial` (buildEncounterContent, buildParts, ShipHologram) | `uniforms.uOpacity` |
| LineBasicMaterial | `createEdgeMaterial`, overlay lines, shaft stub edges | `opacity` |
| MeshBasicMaterial | overlay decals, shaft stub fill | `opacity` |
| PointsMaterial | door icons (overlayContent) | `opacity` |
| ShaderMaterial (shaft stub marker) | `shaftStubContent.ts` line 211 | UNFADEABLE: no `uOpacity` uniform (dim is per vertex via `aDim`), left unchanged |

The shaft stub marker chevrons therefore stay at full strength during a deck fade. Plan 12 either gives that shader a `uOpacity` uniform (a one-line addition to `shaftStubContent.ts`, multiplied into its alpha) or accepts the chevrons popping with the deck swap. This is flagged for plan 12, not fixed here (it is plan 04's file).

## Task Commits

1. **Task 1 RED:** `36fd215` test(40-05): add failing crossfade tests
2. **Task 1 GREEN:** `6fb2024` feat(40-05): add the deck crossfade state machine
3. **Task 2 RED:** `7657fe5` test(40-05): add failing fade material tests
4. **Task 2 GREEN:** `addf65d` feat(40-05): add the material fade helper
5. **Task 3 RED:** `cf3e9e6` test(40-05): add failing pose store tests
6. **Task 3 GREEN:** `2e396fe` feat(40-05): add the local pose storage codec

## Verification

- `pnpm vitest run src/components/domain/ship3d/camera src/components/domain/ship3d/scene`: 47 files, 810 tests pass.
- Task tests: rotationTween 25, deckCrossfade 8, fadeMaterials 9, poseStore 25 (all above the plan minimums of 6, 6 and 7).
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `export function easeInOutCubic` 1, `easeInOutCubic` in deckCrossfade 2, `Math.pow(-2` in deckCrossfade 0, `fadeBase` in fadeMaterials 3, `new THREE.*Material` in fadeMaterials 0, DOM-global words in poseStore code 0, `POSE_KEY_PREFIX` 2.

## Deviations from Plan

### Auto-fixed / hardening additions

**1. [Rule 2 - Missing critical] Reject a non-positive zoom in the pose codec**
- **Found during:** Task 3
- **Issue:** The plan bounds every number by 1e6 in absolute value, which admits a zoom of 0 or a negative zoom; restored onto the orthographic camera that is a degenerate or inverted view.
- **Fix:** `savePose` refuses and `loadPose` discards a pose whose zoom is not greater than 0 (tests: a zero zoom is discarded).
- **Files modified:** `src/components/domain/ship3d/camera/poseStore.ts`, its test.
- **Commit:** `2e396fe` (tests in `cf3e9e6`)

**2. [Additive API] `savePose` returns a boolean**
- The plan lists `savePose(storage, wire, pose)` without a return type; it returns `true` when stored and `false` when refused or the storage throws, which the tests assert. Callers may ignore it.

**Total deviations:** 2 (1 Rule 2, 1 additive). **Impact:** none on the planned contract; both are stricter or additive.

## Flagged assumptions (from the plan, as built)

- VIEW-07: a switch to the deck already current returns the same state object (no-op).
- VIEW-09: no stored entry loads as `null`, so the shared pose applies.
- A ShaderMaterial without `uOpacity` is left unchanged (recorded by a test); see the shaft marker note above.

## Known Stubs

None. All three modules are complete pure code; they are not yet imported by the scene or the camera rig (plan 12 wires them).

## Threat Flags

None. The only new surface is per-tab sessionStorage access through an injected interface, covered by T-40-15 (strict decode), T-40-16 (guarded storage) and T-40-17 (only slug, short wire strings and numbers stored).

## Next Phase Readiness

Ready for plan 12 to wire `switchDeck` and `tickDeckFade` into the scene controller (calling `applyFade` per frame and once with 1 at the end), to save the pose at the end of a gesture, and to call `clearPose` on RESET VIEW and on a GM mode or 90 degree change. Plan 13 counts the two-deck draw peak (D-15). Open item for plan 12: the shaft stub marker material cannot fade (above).

## Self-Check: PASSED

- All 8 files exist; commits `36fd215`, `6fb2024`, `7657fe5`, `addf65d`, `cf3e9e6`, `2e396fe` are ancestors of HEAD; plan-level verification and typecheck pass.
