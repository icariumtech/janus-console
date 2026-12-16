# Phase 41: Map Surfaces on 3D - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-16
**Phase:** 41-map-surfaces-on-3d
**Areas discussed:** WebGL context strategy, STATUS tab 3D backdrop, BRIDGE ship map in 3D, GM preview and thumbnails

---

## WebGL context strategy

| Option | Selected |
|--------|----------|
| Canvas per surface + loseContext | ✓ |
| One shared Canvas (drei View) | |
| Hybrid: shared for previews only | |

Limits: **Unmount + loseContext when hidden** (over hard cap of 2 / you decide).

## STATUS tab 3D backdrop

**Choice:** Passive backdrop, top-down, follows ship deck (over local orbit in gaps / ambient drift).

## BRIDGE ship map in 3D

**Choice:** Local orbit/zoom; location change re-frames (over passive / keep pose).

## GM preview and thumbnails

**Choice:** Live canvas for the single side-panel preview; thumbnails are snapshots (over all-live / 2D thumbnails).

## Claude's Discretion

Snapshot mechanism, wrapper API, STATUS sizing, device-test wording.

## Deferred Ideas

janus-skills default_view authoring todo (reviewed, not folded).
