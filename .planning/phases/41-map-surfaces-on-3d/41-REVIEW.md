---
phase: 41-map-surfaces-on-3d
reviewed: 2026-12-16T00:00:00Z
depth: quick
files_reviewed: 28
files_reviewed_list:
  - core/payload_builder.py
  - src/components/domain/dashboard/BridgeView.tsx
  - src/components/domain/dashboard/sections/StatusSection.tsx
  - src/components/domain/dashboard/sections/statusMapGesture.ts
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
  - src/components/gm/views/BridgeView.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/entries/SharedConsole.tsx
  - src/types/gmConsole.ts
findings:
  critical: 0
  warning: 2
  info: 3
  total: 5
status: issues_found
---

# Phase 41: Code Review Report

**Reviewed:** 2026-12-16
**Depth:** quick (pattern scan of all 28 files, plus a targeted read of the new surface, lease, guard, gesture, payload and star-map mount code and the phase diff against `e64b986`)
**Files Reviewed:** 28
**Status:** issues_found

## Summary

The pattern scan found no hardcoded secrets, `eval`, empty catch blocks or `@ts-ignore`. The only `dangerouslySetInnerHTML` (StatusSection.tsx:96) injects constants from the bundled `ENCOUNTER_ICONS` table, not wire or user data, so it is not an injection vector.

The new Python payload code fails closed. `grid_center_for` swallows malformed decks, so the `except Exception` fallbacks in `_load_ship_model_settings` cannot re-raise. `build` creates a new dict per request and never writes into the cached settings. Player accents are filtered through the same fog map as the rest of the ship deck.

The 3D surface is gated on the strict boolean `dev3d === true`. The lease counter's `release()` is idempotent and cannot go negative.

The findings are two degraded-experience bugs in the failure and lease handling and three minor quality items.

## Warnings

### WR-01: A transient WebGL context loss permanently downgrades the surface to 2D

**File:** `src/components/domain/ship3d/ShipMapSurface.tsx:133-145` (with `src/components/domain/ship3d/surface/ContextGuard.tsx:17-20`)
**Issue:** `ContextGuard` reports every `webglcontextlost` as a terminal failure, and `ShipMapSurface.fail()` latches `failedRef` and `failed` for the life of the component. Nothing resets them and nothing listens for `webglcontextrestored`. On iPad and phone browsers, which the phase targets, a context is routinely lost when the tab is backgrounded or the screen locks, and the browser can restore it. The STATUS and BRIDGE surfaces stay mounted across SSE updates. After one background and foreground cycle they show the 2D map until a full reload or a tab switch, even though the context is recoverable. The `fail` path also unmounts the Canvas, so the restore event can never be observed.
**Fix:** Treat a lost context as recoverable:
- Call `event.preventDefault()` in `handleLost` so the browser may restore it.
- Add a `webglcontextrestored` listener that calls an `onRestored` callback.
- Have the surface clear `failed` and `failedRef` on a `resetToken` or `input` change, or on restore, instead of latching until remount.
- At minimum, show the 2D map only while the context is actually lost.

### WR-02: A refused WebGL lease is never retried when capacity frees up

**File:** `src/components/domain/ship3d/surface/useWebGLLease.ts:15-30`
**Issue:** `takeLease()` runs once per `enabled` change. If the cap is full the state becomes `'refused'` and stays there. The cap is shared page-wide, so when another canvas releases (the GM closes the Map Preview panel, the BRIDGE map tab unmounts), a surface that was refused earlier keeps showing 2D until its own `enabled` toggles or it remounts. The 3D map then depends on mount order, not on current availability.
**Fix:** Add a subscribe mechanism to `webglLease.ts` (a listener set notified from `release()`). In `useWebGLLease`, re-attempt `takeLease()` when a release fires while the state is `'refused'`. Alternatively, document that refusal is sticky per mount and make sure every caller remounts the surface when capacity can change.

## Info

### IN-01: Leftover debug `console.log` of the full SSE payload

**File:** `src/entries/SharedConsole.tsx:426`
**Issue:** `console.log('[SSE] data-changed received', payload)` logs every data-changed event payload on the player display. This line predates the phase but sits in a file in scope. In the same callback, `await fetch('/api/active-view/')` (line 430) is outside any `try`. A network error rejects the async handler with no catch, producing an unhandled promise rejection and skipping `applyActiveView`.
**Fix:** Remove the log, or gate it behind a debug flag. Wrap the fetch in `try/catch` and log with `console.error`.

### IN-02: `any` types in the extracted `MapPreview2D`

**File:** `src/components/gm/MapPreview2D.tsx:523-524`
**Issue:** `.filter((d: any) => ...)` and `.map((d: any) => ...)` bypass type checking on door data. The code moved verbatim from the old `MapPreview`, so it is not a regression, but the file is new in this diff.
**Fix:** Type `d` as `AuthoredDoor` (already imported in `gmConsole.ts`) or the deck door type.

### IN-03: `ContextGuard` force-loses the context in an effect cleanup, which is unsafe if the effect re-runs

**File:** `src/components/domain/ship3d/surface/ContextGuard.tsx:21-29`
**Issue:** The cleanup calls `gl.forceContextLoss()`. It runs on every effect teardown, not only on unmount. The effect depends on `[gl]`. Under React `StrictMode` dev double-invocation, or if `gl` ever changes identity, the live context is killed while the Canvas stays mounted. The `webglcontextlost` event is dispatched asynchronously, after the effect has re-subscribed, so the surface then falls back to 2D (see WR-01). The app does not use `StrictMode` today (`grep` finds none outside tests), so this is latent. `useWebGLLease.ts` documents StrictMode safety, but this sibling does not honour it.
**Fix:** Do the forced loss only on true unmount. For example, defer it with `queueMicrotask` and skip it if the effect has re-run, or move the force-loss to a ref-tracked `useEffect` cleanup that checks `mountedRef`.

---

_Reviewed: 2026-12-16_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
