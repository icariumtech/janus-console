---
phase: 37-fixed-position-doors
plan: 12
subsystem: phase-gate-and-hologram-models
tags: [doors, blender, glb, hologram, full-suite-gate, build]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "converted deckplans with explicit door ids (37-09), door documentation (37-11), exporter fail-fast (37-13)"
provides:
  - "Green full phase gate across typecheck, vitest, Django, SVG converter, convert_doors --check and the door_snapshot compare"
  - "cronus and demeter model.glb rebuilt so door nodes carry the explicit deckplan ids"
  - "Production bundle built for the end-of-phase visual check"
affects: []

requirements-completed: [DOOR-01, DOOR-04]

actuals:
  tokens: 1000
  tasks: 3
  commits: 1
plan_head_before: f6297e68811d55a7f0c9bec5f7d3382350b75f66
plan_head_after: bb10182cb7e7f9c1635a5ceb2cc6834e3e942088
commits: 1

tech-stack:
  added: []
  patterns:
    - "Hologram door status is keyed by the door_id glTF extra, so glb files must be rebuilt whenever deckplan door ids change"

key-files:
  created: []
  modified:
    - data/ships/cronus/model.glb
    - data/ships/demeter/model.glb

key-decisions:
  - "Rebuilt through the CLI path tools/blender/ship.sh (no --render) because the blender MCP server was not connected; no png files were written"
  - "Task 3 only builds the bundle; its visual check is queued for end-of-phase UAT per human_verify_mode, not returned as a mid-plan checkpoint"

coverage:
  - id: D1
    description: "Full automated gate green on the converted repo (typecheck, 1123 vitest tests, 657 Django tests, 31 SVG tests, convert_doors --check unchanged, door_snapshot compare 210 doors 0 mismatches)"
    requirement: DOOR-01
    verification:
      - kind: command
        ref: "pnpm run typecheck && pnpm vitest run && manage.py test core && python3 -m unittest tools.test_svg_to_map && manage.py convert_doors --check && node tools/door_snapshot.mjs compare"
        status: pass
    human_judgment: false
  - id: D2
    description: "cronus and demeter model.glb rebuilt with explicit door ids"
    requirement: DOOR-01
    verification:
      - kind: command
        ref: "tools/blender/ship.sh build cronus && tools/blender/ship.sh build demeter; grep -c -a muthur_door_0 cronus/model.glb = 1; grep -c -a janus_door_0 demeter/model.glb = 1"
        status: pass
    human_judgment: false
  - id: D3
    description: "Doors sit in the same place with the same state on the GM map, player display and hologram; broken editor buffer shows the GM warning and fault screen on every deck"
    requirement: DOOR-01
    human_judgment: true
    rationale: "Visual comparison of 2D and hologram rendering across ships cannot be asserted by a test; queued for end-of-phase UAT"
---

# Phase 37 Plan 12: Full Gate, Hologram Model Rebuild and Build Summary

Phase gate green on the converted repo, cronus and demeter hologram models rebuilt with the explicit door ids, and the production bundle built for the end-of-phase visual check.

## Tasks

| Task | Name | Commit | Result |
| ---- | ---- | ------ | ------ |
| 1 | Full automated gate across all layers | none (writes nothing) | All six gates exit 0 |
| 2 | Rebuild cronus and demeter model.glb | bb10182 | Both rebuilt; new ids present |
| 3 | Build the app and queue the visual check | none (dist is ignored) | pnpm run build exit 0 |

### Task 1 results
- `pnpm run typecheck`: exit 0
- `pnpm vitest run`: 40 files, 1123 tests passed
- `manage.py test core`: 657 tests OK (2 skipped)
- `python3 -m unittest tools.test_svg_to_map`: 31 tests OK
- `convert_doors --check`: TOTAL files=6 changed=0, RESULT unchanged
- `door_snapshot compare`: 210 doors checked, 0 mismatches, 1 known-bad (demeter deck_b door 4, the corridor_2_b twice door, pre-existing and expected)

### Task 2 results
- Blender precondition met (`/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe` is executable).
- cronus: 4 decks, 76 rooms, 83 doors, no errors, no warnings. demeter: 2 decks, 70 rooms, 69 doors, no errors; the one expected WARN for the corridor_2_b/corridor_2_b door, dropped as before.
- `grep -c -a muthur_door_0` on cronus/model.glb went 0 to 1; `grep -c -a janus_door_0` on demeter/model.glb went 0 to 1.
- Commit bb10182 touches exactly the two model.glb files. tools/blender/renders untouched (no --render).

### Task 3 results
- `pnpm run build` exit 0 (only the existing chunk-size warning).

## Human check queued for end-of-phase UAT

Start the server with `./start_server.sh`, hard refresh (Ctrl+Shift+R), open `/gmconsole/` and activate an encounter on cronus, somnus and the campaign ship. For each, compare door positions and states with the pre-conversion look (the oracle snapshot core/tests/fixtures/doors/before_snapshots.json lists the old positions). Open `/terminal/` as a player and check the same doors. Also check the cronus and demeter hologram: door status colors should apply to the same doors as before. Then in the GM deckplan editor open a ship deckplan and type an `along` line into one door entry without saving.

Expected: every door in the same place with the same state (LOCKED and SEALED still show) on GM and player; cronus exterior doors on the hull; with the edited buffer the preview shows the fault screen on every deck of that file (the deck holding the edited door lists the exact door for the GM, other decks show a fixed pointer line to the editor), and a door warning row names the door; the player view never shows door or room names on the fault screen; reverting the edit clears the warning.

## Deviations from Plan

None - plan executed exactly as written. (The blender MCP server was not connected, so the plan's own CLI path tools/blender/ship.sh was used, as the task action specifies.)

## Authentication Gates

None.

## Known Stubs

None.

## Threat Flags

None. No live icarium data or host was read, written or contacted.

## Self-Check: PASSED

- FOUND: data/ships/cronus/model.glb, data/ships/demeter/model.glb
- FOUND commit bb10182 on gsd/phase-37-fixed-position-doors
