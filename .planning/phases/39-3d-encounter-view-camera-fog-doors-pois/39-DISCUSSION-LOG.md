# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-06
**Phase:** 39-3d-encounter-view-camera-fog-doors-pois
**Areas discussed:** Camera modes and sync, Reveal/fog/GM dimming, Door status and GM control, POIs/vents/phone feel, Player-first sequencing, Parity checklist

---

## Camera modes and sync
User asked for plain-language rewording (first draft too technical).
- Local orbit for players, GM snaps everyone back: **selected** (vs locked to GM)
- Rotation step: **smooth ~0.5 s** (vs instant)
- Sync mechanism left to Claude: reuse `encounter_projection`

## Reveal, fog and GM dimming
- Reveal: **grow up from the floor** (vs fade in, instant)
- GM hidden rooms: **dim ghost** (vs outline only)
- Linework: **same as 2D** (vs dimmer)

## Door status and GM control
- Look: **colour + icon**; GM change: **tap door, pick from menu**

## POIs, vents and phone feel
- Markers: **flat icons on floor**
- POI popup: **floating card in 3D** (chosen over the recommended screen overlay)
- Gestures (after user clarified touch matters and pan is required): **1 finger orbit, 2 fingers pan + pinch zoom**
- Perf fallback, build order, PARITY.md location: defaults offered in plain language; user raised no objection

## Claude's Discretion
Colours, icon art, easing, camera-swap technique, Canvas ownership.

## Deferred Ideas
Phase 40 items; screen-overlay POI popup as fallback.
