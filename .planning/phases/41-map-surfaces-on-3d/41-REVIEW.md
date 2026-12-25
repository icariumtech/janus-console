---
phase: 41-map-surfaces-on-3d
reviewed: 2026-12-17T00:00:00Z
depth: quick
files_reviewed: 38
files_reviewed_list:
  - core/active_view_store.py
  - core/encounter_state.py
  - core/payload_builder.py
  - core/urls.py
  - core/views/__init__.py
  - core/views/encounter.py
  - src/components/domain/dashboard/BridgeView.tsx
  - src/components/domain/dashboard/sections/StatusSection.tsx
  - src/components/domain/dashboard/sections/statusMapGesture.ts
  - src/components/domain/encounter/EncounterView.tsx
  - src/components/domain/hologram/HologramCanvas.tsx
  - src/components/domain/hologram/ShipHologramView.tsx
  - src/components/domain/maps/GalaxyMap.tsx
  - src/components/domain/maps/OrbitMap.tsx
  - src/components/domain/maps/SystemMap.tsx
  - src/components/domain/maps/starMapMount.ts
  - src/components/domain/ship3d/EncounterHologram.tsx
  - src/components/domain/ship3d/Ship3DView.tsx
  - src/components/domain/ship3d/ShipMapSurface.tsx
  - src/components/domain/ship3d/camera/CameraRig.tsx
  - src/components/domain/ship3d/camera/poseStore.ts
  - src/components/domain/ship3d/camera/usePoseRestore.ts
  - src/components/domain/ship3d/scene/shipSceneInput.ts
  - src/components/domain/ship3d/surface/ContextGuard.tsx
  - src/components/domain/ship3d/surface/useWebGLLease.ts
  - src/components/domain/ship3d/surface/webglLease.ts
  - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
  - src/components/domain/ship3d/ui/ViewControls.tsx
  - src/components/gm/EncounterPanel.tsx
  - src/components/gm/MapPreview.tsx
  - src/components/gm/MapPreview2D.tsx
  - src/components/gm/MapPreviewCard.tsx
  - src/components/gm/PlayerViewCard.tsx
  - src/components/gm/views/BridgeView.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/entries/SharedConsole.tsx
  - src/services/encounterApi.ts
  - src/types/gmConsole.ts
findings:
  critical: 1
  warning: 6
  info: 6
  total: 13
status: issues_found
---

# Phase 41: Code Review Report

**Reviewed:** 2026-12-17
**Depth:** quick (pattern scan of all 38 files, plus a targeted read of everything new since `3e27b64`: the player-pose endpoint, the terminal pose reporting and the GM Player View card)
**Files Reviewed:** 38
**Status:** issues_found

## Summary

The pattern scan found no hardcoded secrets, `eval`, empty catch blocks or `@ts-ignore`.

The pose validator in `core/encounter_state.py` is sound on its own. It rejects bools, NaN, infinities, over-long strings and out-of-enum values. Python's lenient `json.loads` (`NaN`, `Infinity`) is covered by the `abs(value) <= 1e6` bound. The card has no write path and is fog-filtered, because it reads the same broadcast payload as `/terminal/`.

The new public, csrf-exempt `POST /api/encounter/player-pose/` has one blocking problem. A request the server judges stale is described as "nothing changes or broadcasts", but it still rewrites `active_view.json` and re-broadcasts the full payload to every SSE client.

The reporting protocol also has functional gaps:
- A deck switch silently orphans the stored pose.
- The server never clears a stale pose itself.
- Each gesture posts twice, with no ordering.
- Reporting is switched off whenever `sessionStorage` is unavailable.

The five earlier findings are all still present. They are re-reported below as WR-05, WR-06 and IN-01 to IN-03.

## Critical Issues

### CR-01: A stale or no-op pose POST still writes state to disk and broadcasts, contrary to its documented contract (anonymous amplification)

**File:** `core/encounter_state.py:164-203` (reached from `core/views/encounter.py:648-663`)
**Issue:** The docstring says a stale pose is dropped and "nothing changes or broadcasts". `schema-encounters.md:162` says the same ("drops it (`applied: false`)"). In fact the stale path runs `_sync_fn(_store)` with `_store` returning `{}`. `sync_state_fn` calls `update_state_fn`, which unconditionally does `_state.update({})` and `_write_to_disk(snapshot)`. It then calls `build_active_view_payload` and `broadcaster.announce(payload)` for every connected client.

The same applies to `pose: null` (`_sync(encounter_player_pose=None)`) and to a pose identical to the stored one. The endpoint is unauthenticated, csrf-exempt and has no rate limit or dedupe. One anonymous loop of `{"pose": null}` or a stale-but-well-formed pose therefore causes, per request:
- a deep copy of the state,
- an atomic file rewrite (temp file plus `os.replace`),
- a full payload rebuild (the ENCOUNTER payload carries the whole location, deck and fog data),
- an SSE push to every terminal and GM tab.

That floods all clients and the disk from a single unauthenticated caller. The same call can also forge or erase the pose that the GM card trusts as "what the players see". The `applied` flag compounds this. When the same pose is already stored but the wire has since moved on, `new_state.get('encounter_player_pose') == clean` is True, so the stale request reports `applied: true`.

**Fix:** Decide inside the lock whether anything changes, and skip the write and broadcast when nothing does.
```python
def set_player_pose(pose):
    ...
    def _store(state):
        if not _pose_wire_matches(clean, state) or state.get('encounter_player_pose') == clean:
            return {}   # nothing to change
        return {'encounter_player_pose': clean}
```
Have `update_state_fn` skip the disk write, and `sync_state_fn` skip the announce, when `fn` returns `{}`. Compute `applied` from what actually changed, not from re-comparing state. For `None`, skip when the stored pose is already `None`. Also add a cheap per-client throttle (for example a Django cache keyed on `REMOTE_ADDR`, about 10 requests per second) on this one anonymous write path.

## Warnings

### WR-01: A GM deck switch orphans the terminal's reported pose, so the card snaps back to the shared view while the player keeps theirs

**File:** `src/components/domain/ship3d/camera/usePoseRestore.ts:71-115` (with `core/encounter_state.py:145-153`)
**Issue:** `_pose_wire_matches` requires the stored pose's `deck_id` to equal the live `encounter_deck_id`. Per D-19, a deck switch keeps the terminal camera where it is, and `CameraRig` deliberately does not treat it as a `sharedKey` change. The terminal only reports at gesture end, after a restore, or on `clear()`, and the report effect depends on `[controls, storage]`, not on the wire.

After the GM changes deck, the terminal's camera is unchanged and nothing re-reports it. The server's stored `deck_id` no longer matches, so `visible_player_pose` returns `None`. The GM Player View card falls back to the shared rest pose while the players still look at their own. It stays wrong until the player's next gesture.

**Fix:** Re-report on a wire change. Add an effect in `usePoseRestore` keyed on `wire.deckId` (and projection and rotation) that captures the current pose and calls `onReport`, skipping the first run. Alternatively, drop `deck_id` from `_pose_wire_matches`. The pose is camera space and the camera is deliberately deck-independent, so the deck check adds nothing.

### WR-02: The server never clears a stale pose, so it resurfaces on the card when the wire matches again

**File:** `core/encounter_state.py:156-161`, `core/encounter_state.py:93-120`
**Issue:** Staleness is handled only by hiding at read time (`visible_player_pose`). `rotate_view`, `set_projection`, `switch_level` and a location change leave `encounter_player_pose` stored, and it is persisted to `active_view.json` across restarts. The terminal is expected to send `null` when it resets, but that fails when the terminal is closed, in another view or on another device.

The old pose reappears on the card when the wire matches again. Examples are four 90-degree rotations, returning to the same location, or a new terminal tab with an empty `sessionStorage`. The card then shows a camera the player is not looking at.

**Fix:** Clear `encounter_player_pose` in the same write as each wire-changing mutation. For example, `rotate_view._step` returns `{'encounter_rotation_offset': ..., 'encounter_player_pose': None}`. Do the same in `set_projection` and wherever `location_slug` changes. Keep the read-time check as a second line of defence.

### WR-03: Each gesture sends two unsequenced reports, and the earlier (mid-ease) one can overwrite the later

**File:** `src/components/domain/ship3d/camera/usePoseRestore.ts:91-99`, `src/entries/SharedConsole.tsx:184-186`
**Issue:** `onEnd` sets `pending = true` and calls `capture()`. The following `rest` event then sees `pending` still true and captures again. Every drag, pinch or wheel gesture therefore posts two reports, each of which broadcasts to every client (see CR-01). The comment in the hook says the first capture happens "while the camera is still easing", so it is the intermediate pose. Both requests are fire-and-forget with no sequence number, and the server runs `workers = 1` with threaded requests, so they can be processed out of order. The intermediate pose can then land last and leave the card slightly off until the next gesture.

**Fix:** Coalesce in `handlePoseReport`. Debounce trailing by about 150 ms and send only the latest report, or add a monotonically increasing `seq` that the server ignores when it is lower than the stored one. In the hook, skip the `controlend` capture for the wire pose and report only on `rest`.

### WR-04: Pose reporting silently stops when `sessionStorage` is refused

**File:** `src/components/domain/ship3d/camera/usePoseRestore.ts:56`, `src/components/domain/ship3d/camera/usePoseRestore.ts:72`
**Issue:** Both effects start with `if (!controls || !storage) return`. The report path is only the `onReport` call inside `capture` and the restore effect, but it is gated on storage availability. A terminal whose browser refuses `sessionStorage` (private mode and sandboxed frames, the case `sessionStorageOrNull` exists for) never reports. The GM card then silently shows the shared pose for that terminal. `clear()`, in contrast, does report without storage, so the behaviour is inconsistent. `capture` also reports when `savePose` was refused (for example with an empty slug), which the server rejects with a 400 that `handlePoseReport` swallows.

**Fix:** Gate only the storage calls, not the listeners:
```ts
if (!controls) return undefined;
...
if (storage) savePose(storage, wireRef.current, pose);
if (wireRef.current.slug !== '') onReportRef.current?.({ ... });
```

### WR-05: A transient WebGL context loss permanently downgrades the surface to 2D (earlier WR-01, still present)

**File:** `src/components/domain/ship3d/ShipMapSurface.tsx:133-145` (with `src/components/domain/ship3d/surface/ContextGuard.tsx:17-20`)
**Issue:** `ContextGuard` reports every `webglcontextlost` as terminal, and `ShipMapSurface.fail()` latches `failedRef` and `failed` for the life of the component. Nothing resets them and nothing listens for `webglcontextrestored`. On tablets, a context is routinely lost when the tab is backgrounded and may be restored by the browser. The surfaces stay mounted across SSE updates, so after one background and foreground cycle they show the 2D map until a full reload. The `fail` path also unmounts the Canvas, so the restore event can never be seen.
**Fix:** Call `event.preventDefault()` in `handleLost` so the browser may restore the context. Add a `webglcontextrestored` listener and an `onRestored` callback that clears `failed` and `failedRef`. Alternatively, reset them on a `resetToken` or `input` change instead of latching until remount.

### WR-06: A refused WebGL lease is never retried when capacity frees up (earlier WR-02, still present)

**File:** `src/components/domain/ship3d/surface/useWebGLLease.ts:15-30`
**Issue:** `takeLease()` runs once per `enabled` change. If the cap is full the state becomes `'refused'` and stays there. The cap is page-wide, so when another canvas releases a lease, an earlier refused surface keeps showing 2D until its own `enabled` toggles or it remounts.

This is more likely now. The GM ENCOUNTER view holds the tactical canvas and the new Player View card (`useCanvasOccupancy(showPlayerView)`) against a cap of 3, and the card is mounted and unmounted with `showShip3D`. The outcome depends on mount order.
**Fix:** Add a listener set to `webglLease.ts`, notified from `release()`. In `useWebGLLease`, re-attempt `takeLease()` on a release while the state is `'refused'`.

## Info

### IN-01: Debug `console.log` of the SSE payload, and an unguarded `fetch` in the same handler (earlier IN-01)

**File:** `src/entries/SharedConsole.tsx:432`
**Issue:** `console.log('[SSE] data-changed received', payload)` logs every event payload on the player display. In the same callback, `await fetch('/api/active-view/')` (line 436) is outside any `try`. A network error rejects the handler with no catch and skips `applyActiveView`.
**Fix:** Remove the log. Wrap the fetch in `try/catch` and log with `console.error`.

### IN-02: `any` types in `MapPreview2D` (earlier IN-02)

**File:** `src/components/gm/MapPreview2D.tsx:523-524`
**Issue:** `.filter((d: any) => ...)` and `.map((d: any) => ...)` bypass type checking on door data.
**Fix:** Type `d` as `AuthoredDoor` or the deck door type.

### IN-03: `ContextGuard` force-loses the context in an effect cleanup that also runs on re-run (earlier IN-03)

**File:** `src/components/domain/ship3d/surface/ContextGuard.tsx:21-29`
**Issue:** The cleanup calls `gl.forceContextLoss()` on every teardown, not only unmount. If `gl` ever changes identity, or under `StrictMode`, a live context is killed while the Canvas stays mounted, and the surface falls back to 2D (see WR-05). Latent, because no `StrictMode` is used outside tests.
**Fix:** Force the loss only on true unmount, for example behind a ref set by a separate mount-only effect.

### IN-04: Pose validation bounds are looser than any real pose

**File:** `core/encounter_state.py:127-136`, `core/encounter_state.py:180-187`
**Issue:** `view_height` and `zoom` accept any positive finite value. A tiny `view_height` (for example `1e-300`) makes the card compute `zoom * size.height / view_height` as `Infinity` and call `controls.zoomTo(Infinity)`, which relies on camera-controls clamping. `slug` is checked only for type and length, not against the live slug, until the `_pose_wire_matches` step. A position of magnitude 1e6 is accepted.
**Fix:** Bound `view_height` (for example 16 to 16384) and `zoom` (for example 0.01 to 1e4) at the server. Clamp the follow zoom in `CameraRig` before `zoomTo`.

### IN-05: `as never` cast on `locationData` in `PlayerViewCard`

**File:** `src/components/gm/PlayerViewCard.tsx:39`
**Issue:** `(activeView.location_data ?? null) as never` disables the type check at the boundary between the GM `ActiveView` and the player `EncounterView` props. A shape drift between the two types will not be caught by `pnpm run typecheck`.
**Fix:** Widen the GM `ActiveView.location_data` type to the shared one, or add a narrow adapter function with a runtime check, instead of casting to `never`.

### IN-06: `applied` reports a stale request as applied when an identical pose is already stored

**File:** `core/encounter_state.py:202-203`
**Issue:** `return new_state.get('encounter_player_pose') == clean, new_state` infers success by comparing the stored value to the request. When the stored pose already equals the request and the wire has since moved on, `_store` returns `{}` but the comparison is True. The caller is told `applied: true` for a dropped request.
**Fix:** Have `_store` record whether it wrote (see CR-01) and return that.

---

_Reviewed: 2026-12-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
