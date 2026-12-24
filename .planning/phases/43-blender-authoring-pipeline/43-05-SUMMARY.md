---
phase: 43-blender-authoring-pipeline
plan: 05
subsystem: data/ships, docs/schemas, core
tags: [yaml, schema, engines, hull_profile, cronus, somnus, django-tests]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 02 hull_profile.py: parse_engines and the check command that gates the stations"
provides:
  - "data/ships/somnus/model.yaml: engines with kind: cylinder on both entries"
  - "data/ships/cronus/model.yaml: engines list of four kind: pod entries and a hull_profile that passes check"
  - "docs/schemas/schema-ships.md: one engines row (both kinds), hull_profile as first-import starter, P6 and P7 rewritten for import and export"
affects: [43-07, 43-08, 43-10, 44]

actuals:
  tokens: 4200
  tasks: 2
  commits: 2

plan_head_before: cb62bc3d5a59caf88fafc6ea264d30457f0c5ed8
plan_head_after: 856e5f9a6e6f663148ec160ce5558b940a807683

tech-stack:
  added: []
  patterns:
    - "Fix the data, never the rule: authored z values are raised to what the containment check prints, rounded outward at 3 decimals, and widths are never forced"

key-files:
  created: []
  modified:
    - data/ships/somnus/model.yaml
    - data/ships/cronus/model.yaml
    - docs/schemas/schema-ships.md
    - core/ship_scene.py
    - core/tests/test_model_settings.py

key-decisions:
  - "The legacy nacelles key is gone from data, schema, server docstring and server tests; engines is the only engine list and every entry has a kind (D-08)"
  - "Cronus panel deficits are applied to both named stations as the plan says, so the vehicle bay panel lowers station y=49.4 to -1.142 although only station y=41.9 needed to move; a later hand edit may restore -0.88 there"

patterns-established:
  - "A deficit printed rounded to 3 decimals can still leave a 0.0003 residue on a panel; add one more 0.001 outward step and re-run check"

requirements-completed: [GEN-03]

duration: ~5 min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "engines is the single engine list; every entry carries kind; nacelles is gone from data, schema, docstring and tests"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "python3 tools/blender/hull_profile.py check somnus and check cronus exit 0; core.tests.test_model_settings and core.tests.test_ship_scene (52 tests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The cronus hull_profile passes the containment check with authored z values raised only to the reported amounts"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "python3 tools/blender/hull_profile.py check cronus exits 0 and prints OK cronus; test_hull_profile.py (73 tests)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The ships schema describes the import and export workflow and keeps the Blender only and Read by the app labels the server conformance test reads"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "core/tests/test_model_settings.py SchemaDocModelSettingsTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "The server payload still holds only deck_spacing and accents"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "core/tests/test_model_settings.py test_blender_only_fields_are_never_returned"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 05: Engines unification and cronus hull fix Summary

**One `engines:` list with a required `kind` (cylinder or pod) replaces `nacelles` in data, schema, docstring and server tests, and the cronus hull_profile now contains its own floors by authored data instead of by silent growth.**

## Accomplishments

- Somnus: both engines carry `kind: cylinder`; header comment names `ship.sh import somnus`. `check somnus` exits 0 (`OK somnus: no hull_profile, 2 engines`).
- Schema (`docs/schemas/schema-ships.md`): `nacelles` row removed; `engines` row describes both kinds and says `kind` is required and a legacy `nacelles` key is refused; `hull_profile` row says first-import starter hull, a too-small profile is refused with deck, room and amount, never grown silently; intro line reads `ship.sh import`; the Blender only sentence lists `hull_profile`, `engines`, `hull_rings`, `room_height`; P6 describes the `ship.blend` master with `ship.sh import` and `ship.sh export` and the Phase 44 fingerprint; P7 says stations must already contain the floors plus margin.
- Server: `read_model_settings` docstring and the three field tuples in `test_model_settings.py` no longer name `nacelles` (the mutation test now expects the `hull_profile` and `engines` rows). The payload is unchanged (`deck_spacing`, `accents`).
- Cronus: four nacelles moved to `engines:` with `kind: pod`, other fields untouched. Three check rounds fixed the stations (all values authored at 3 decimals):

| Station y | Field | Was | Now | Reason |
|---|---|---|---|---|
| 3.0 | z_bottom, z_top | 6.6, 7.6 | 6.12, 9.72 | bridge |
| 41.9 | z_bottom | 0.1 | -0.162 | vehicle_bay panel (41.9 to 49.4) |
| 49.4 | z_bottom | 0.9 | -1.142 | vehicle_bay station and panel |
| 62.6 | z_bottom | 0.9 | -0.88 | vehicle_bay |
| 81.5 | z_top | 12.3 | 13.22 | cryo_1 |
| 92.8 | z_top | 10.9 | 13.357 | junction_a2 station and panel |
| 109.8 | z_top | 10.9 | 11.037 | junction_a2 panel (92.8 to 109.8) |

`margin`, `chamfer` and `ignore_rooms` are unchanged; no width was forced. `model.glb` and `deckplan.yaml` are untouched (A9d).

## Task Commits

1. Task 1 (tracer): `960c9ad` feat(43-05): one engines list with a kind for somnus, schema and server tests
2. Task 2: `856e5f9` feat(43-05): cronus engines list of pods and a hull_profile that contains its floors

The tracer feedback gate ran in auto mode: the tracer `<verify>` (check somnus plus the 52 server tests) was re-run and passed before task 2.

## Deviations from Plan

**1. [Process] Task 1 has no separate RED commit**
- The plan names the RED state as `check somnus` exiting 2 because the engines had no kind (confirmed at the start: `engine starboard has no kind`, exit 2). Dropping `nacelles` from the test tuples does not make any server test fail, so a test-only commit would not be a real RED; the test edit and the data fix are in one commit, together with the schema (Schema Sync).

**2. [Interpretation] Panel deficits applied to both stations, plus one 0.001 step**
- Round 2 followed the plan literally (deficit to both named stations). `check` then still printed `short by 0.000` for both panels because the printed deficit is rounded and the true residue was about 0.0003 and 0.0005. Round 3 added 0.001 outward on each of the four values. Minimal alternative not taken: lowering only station 41.9 to -0.88 would also satisfy the vehicle bay panel and leave 49.4 at -0.88; 49.4 now hangs 0.262 m lower than needed.

## Known Stubs

None.

## Threat Flags

None. No new endpoint or read path; `read_model_settings` still returns only `deck_spacing` and `accents` (T-43-14), the schema describes formats only (T-43-13).

## Verification

- `python3 tools/blender/hull_profile.py check cronus` -> `OK cronus: hull profile fits, 4 engines`, exit 0
- `python3 tools/blender/hull_profile.py check somnus` -> `OK somnus: no hull_profile, 2 engines`, exit 0
- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings core.tests.test_ship_scene -v 0` -> 52 tests OK
- `python3 -m unittest discover -s tools/blender/tests -p "test_hull_profile.py"` -> 73 tests OK
- Acceptance greps: `kind: cylinder` x2 in somnus, `kind: pod` x4 in cronus, no `^nacelles:`, no `ship.sh build` in the schema, no `nacelles` in `core/ship_scene.py` or `core/tests/test_model_settings.py`.

## Note for later plans

`tools/blender/hull_from_profile.py` (the legacy build script) and `tools/blender/README.md` still read or describe `nacelles`; they are outside this plan's files and are replaced by the import/export plans.

## Self-Check: PASSED
