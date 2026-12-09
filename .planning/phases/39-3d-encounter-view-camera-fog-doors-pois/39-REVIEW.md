---
phase: 39-3d-encounter-view-camera-fog-doors-pois
reviewed: 2026-12-09T00:00:00Z
depth: quick
files_reviewed: 4
files_reviewed_list:
  - src/components/domain/ship3d/EncounterOverlays.tsx
  - src/components/domain/ship3d/scene/buildEncounterContent.ts
  - src/components/domain/ship3d/scene/overlayModel.ts
  - src/components/domain/ship3d/scene/sceneController.ts
findings:
  critical: 0
  warning: 1
  info: 2
  total: 3
status: issues_found
---

# Phase 39: Code Review Report (incremental, plan 39-18 hide retention)

**Reviewed:** 2026-12-09
**Depth:** quick (pattern scan plus a read of the diff since f8d3935)
**Files Reviewed:** 4
**Status:** issues_found

## Summary

This is an incremental review of the plan 39-18 changes. They add `createOverlayRetention` (overlayModel.ts), retained door nodes (sceneController.ts and buildEncounterContent.ts) and the wiring in EncounterOverlays.tsx.

The pattern scan found no hardcoded secrets, dangerous functions, debug artifacts, empty catch blocks or `as any`. The only grep hit was a plain comment in buildEncounterContent.ts, which is not a finding.

I also traced these paths by hand:

- **Retention across GM/player and deck switches:** the GM branch clears stored state and a deck change resets it.
- **Idempotence of `apply` for equal inputs:** repeated calls give the same result, so a double-invoked memo does not change the output.
- **Fog safety of retained items:** retained POIs and detail groups come only from the last returned model, never from new wire data. A fog leak is therefore not possible.
- **Retained doors:** they are offered only while a retained room is drawn in the same build. `lastDoors` is pruned consistently with `lastKnown`.
- **Door `userData.rooms`:** it is filtered to revealed rooms for a player in buildSceneModel.ts:259, so the retained-door room test is consistent with the model.

I found no correctness or security defects. One robustness warning and two minor items follow.

## Warnings

### WR-01: Stateful retention mutated inside `useMemo` (render-phase side effect)

**File:** `src/components/domain/ship3d/EncounterOverlays.tsx:76-95`
**Issue:** `retention.apply` updates `stored` and `storedDeckId` inside a `useMemo` callback, so a render pass mutates a ref-held object. React treats `useMemo` as a performance hint and may re-run it, discard its cache, or evaluate it in a render that never commits (concurrent rendering, StrictMode double invoke).

The comment correctly argues that `apply` is idempotent for equal inputs, and I confirmed that. The idempotence does not hold across different inputs, though. A discarded render that carried newer inputs can advance `stored`. Examples are a room leaving the drawn set, which resets `stored` to `base`, or a deck switch. A later committed render with older inputs would then retain from, or lose, the wrong snapshot. In that case a POI or detail group could be dropped one frame early or kept one frame late during a hide. The effect is cosmetic, not a fog leak. The `eslint-disable react-hooks/exhaustive-deps` on the dependency list also hides the dependency on `overlay`. It is reachable only through `contentKey`.
**Fix:** Keep the pure derivation in the memo and move the retention bookkeeping into a commit-phase step. For example, compute `base` in the memo, run `retention.apply` in an effect that stores the result in state, or key the retention strictly on committed inputs. A smaller change is to leave the design as is and note in the file header that the retention must stay idempotent and monotonic. Add a test that applies newer inputs and then older ones.

## Info

### IN-01: Room-id parsing of `userData.rooms` is duplicated three times

**File:** `src/components/domain/ship3d/scene/buildEncounterContent.ts:308` and `:335`; `src/components/domain/ship3d/scene/sceneController.ts:100-102`
**Issue:** `(userData.rooms ?? '').split(',').filter(Boolean)` now exists in three places. The new `roomsOf` helper in sceneController.ts is not reused by buildEncounterContent.ts. If the encoding of `rooms` changes in buildSceneModel.ts:252, the copies can drift apart.
**Fix:** Export one helper, for example `doorRoomIds(door: SceneDoorNode): string[]`, from buildSceneModel.ts. Use it in all three places.

### IN-02: A retained room with no style still counts as "drawn" for door retention

**File:** `src/components/domain/ship3d/scene/buildEncounterContent.ts:200-204`
**Issue:** `drawnRetainedRoomIds.add(node.id)` runs before the `if (!style) continue;` check. A retained room that has no resolvable style is not actually drawn, but its doors are still retained and drawn. This is an edge case, because rooms normally always resolve a style, but the guard does not match its comment ("retained rooms that are drawn in this build").
**Fix:** Move `if (retained) drawnRetainedRoomIds.add(node.id);` to after the `style` null check.

---

_Reviewed: 2026-12-09_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
