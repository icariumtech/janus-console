---
phase: 43-blender-authoring-pipeline
plan: 03
subsystem: core, tools/blender
tags: [python, fingerprint, golden-vectors, glb, extras-allowlist, validation, unittest, tdd]

requires:
  - phase: 38-ship-3d-scene-contract
    provides: core.deck_rotation, core.door_geometry and the shipRootRotationY rule in contract.ts
  - phase: 37-door-simplification
    provides: core.door_contract structural rules
provides:
  - "core/ship_fingerprint.py: canonical_geometry, geometry_fingerprint, fingerprint_ship_dir, FingerprintError"
  - "core/tests/fixtures/ship_fingerprint_vectors.json: 19 golden digests, 3 same pairs, 9 different pairs"
  - "tools/blender/ship_validate.py: slug_ok, allowlists, strip_to_allowlist, read_glb_json, extras_violations, root_rotation_quaternion, rotation_errors, door_structure_errors, identity_errors, door_wall_regressions"
affects: [43-02, 43-09, 44, 45, 46]

actuals:
  tokens: 21660
  tasks: 3
  commits: 6

plan_head_before: 2a3383422bd4f8e1b887bbdcae6a784b9f88076c
plan_head_after: e9557ba74b6909299a8373e981be9533d12a332f

tech-stack:
  added: []
  patterns:
    - "Canonical form: numbers as fixed 3-decimal strings, -0 as 0, sorted keys, compact JSON, SHA-256; a golden JSON file pins it for Python now and a JavaScript mirror later"
    - "Blender-side validators import the server's own rules (core.deck_rotation, core.door_contract, core.door_geometry) instead of re-typing them"
    - "Constants pinned against TypeScript text: a parity test reads contract.ts and fails if the root rotation sign changes"

key-files:
  created:
    - core/ship_fingerprint.py
    - core/tests/test_ship_fingerprint.py
    - core/tests/fixtures/ship_fingerprint_vectors.json
    - tools/blender/ship_validate.py
    - tools/blender/tests/test_validate.py
  modified: []

key-decisions:
  - "The stamp is a geometry-only fingerprint (A11): deck id, level, rotation, rooms (shape kind and data), doors (id, x, y, angle, width default 1, rooms in order, type), deck and shared hull (polygon, polygons, holes) and the model deck_spacing"
  - "The canonical form is FROZEN by the golden file: changing it is a contract change for Phase 44 and every stamped glb"
  - "Room shape priority is polygon, then circle, then rects (the deckplan_to_json.mjs order); a room with none of them reads shape 'none'"
  - "Invalid deck rotation is hashed as the string 'invalid' (read through core.deck_rotation.normalized_rotation)"
  - "Public glb allowlist per janus_type: ship root six keys (no decks), hull and engine three, engine_glow one, outline two, prop four; any extras on a mesh, material, scene or the other glTF collections is a violation"
  - "The glb root must be exactly one node with janus_type ship; its node rotation must equal the quaternion of a rotation about Y by minus the degrees extra (either sign), tolerance 1e-4"
  - "identity_errors reports a missing janus_id only on OWNED_TYPES; duplicates and prefix mismatches are checked for every entry that has an id"

patterns-established:
  - "RED stubs: a module with every public name returning a wrong value is committed with the failing tests, so RED fails on the planned assertions and not on an import error"

requirements-completed: [BLND-02, BLND-05]

duration: ~30min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "A geometry fingerprint that ignores renames, descriptions, POIs and door status and changes when a rect, door or deck_spacing changes"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "core/tests/test_ship_fingerprint.py (FingerprintIgnoresNonGeometryTests, FingerprintTracksGeometryTests, FingerprintShapeTests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The canonical form is pinned by golden digests so Python and a later JavaScript mirror agree"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "core/tests/test_ship_fingerprint.py#ShipFingerprintVectorTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "Malformed authored data never raises; fingerprint_ship_dir reads with safe_load, caps at 256 KB and raises FingerprintError naming the file"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "core/tests/test_ship_fingerprint.py (FingerprintMalformedInputTests, FingerprintShipDirTests)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Rotation, door structure, door-off-wall regression, identity and slug checks run as pure functions reusing the server's rules"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_validate.py (SlugTests, RotationTests, DoorStructureTests, IdentityTests, DoorWallTests)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The public glb carries only allowlisted extras and the ship rotation exactly once, checked from the glb JSON chunk"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_validate.py (AllowlistTests, ReadGlbTests, ExtrasViolationTests, RootRotationTests)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 03: Fingerprint and export validators Summary

**A geometry-only SHA-256 fingerprint of a deckplan pinned by golden vectors, plus a pure-Python validator module (slug, rotation, doors, identity, public-glb extras allowlist, root rotation quaternion) that imports the server's own rules.**

## Performance

- **Duration:** ~30 min (start time was not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 5 created, 0 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `core/ship_fingerprint.py` (stdlib plus `yaml`, no Django): `canonical_geometry` builds the geometry subset, `geometry_fingerprint` hashes it, `fingerprint_ship_dir` reads `deckplan.yaml` and the optional `model.yaml` `deck_spacing` with `yaml.safe_load`, a 256 KB cap and `FingerprintError` naming the file. A malformed deckplan never raises.
- Golden vectors: 19 cases (rects, chamfer, polygon with hole, circle, shared hull polygon, hull polygons with hull hole, deck hull, rotation 90, door width default and explicit, deck_spacing omitted and 3.5, 24 / 24.0 / 24.0004, -0 / 0 / -0.0004, two decks), 3 same pairs, 9 different pairs. Each digest was generated once and its canonical JSON read back against the rules before it was pinned; the equal-spelling cases and the omitted-width and omitted-spacing cases share a digest by design.
- `tools/blender/ship_validate.py`: `slug_ok` (full-match pattern), per-type extras allowlists and `strip_to_allowlist`, `read_glb_json` (magic, version, declared length, first chunk JSON, size cap), `extras_violations` over nodes plus every other glTF collection, `root_rotation_quaternion` and the root rotation check, `rotation_errors` (heading plus one `deck: rotation N` line per deck), `door_structure_errors` (the `core.door_contract` messages), `identity_errors`, and `door_wall_regressions` (shared runs via `find_all_shared_edges`, exterior via `exterior_polyline`, tested with `distance_to_wall` and `ON_WALL_TOLERANCE`).
- Checked against real data: `data/ships/somnus` yields no rotation or door-structure errors, and all 18 doors resolve on their wall.

## Task Commits

1. Task 1 RED: `5f62b25` test(43-03): add failing tests for the geometry fingerprint
2. Task 1 GREEN (tracer): `075fd12` feat(43-03): canonical geometry fingerprint for ship deckplans
3. Task 2 RED: `cd00591` test(43-03): add failing golden vectors for the geometry fingerprint
4. Task 2 GREEN: `563684e` feat(43-03): pin the canonical fingerprint form with golden digests
5. Task 3 RED: `d850a6e` test(43-03): add failing tests for the export validators
6. Task 3 GREEN: `e9557ba` feat(43-03): export validators reusing the server rules

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (17 tests) and passed before expansion.

## Canonical form is frozen

The canonical geometry form is now pinned by `core/tests/fixtures/ship_fingerprint_vectors.json`. Any change to it (key set, number format, door width default, room shape priority, hull handling) changes the digest of every ship and is a contract change for Phase 44 and every stamped glb. A JavaScript mirror must read the same file.

## TDD Gate Compliance

RED then GREEN for every task, in commit order (no REFACTOR commit needed).

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `RED_EVIDENCE_OK`, target `test_moving_a_rect_changes_the_digest`, 15 failures and 3 errors | A stub module returned an empty digest, so the target failed on `'' == ''` for the planned assertion; the tests that expect a 64-hex digest or an exception failed too. Not an import or load failure |
| 2 | `RED_EVIDENCE_OK`, target `test_every_case_digest_matches`, 29 failing subTests | Every `expect` was the string `PENDING`, so each case failed on a digest mismatch with the function working |
| 3 | `RED_EVIDENCE_OK`, target `test_per_type_allowlists`, 80 failures and 2 errors | A stub module with every public name returning a wrong value; failures are the planned assertions, not import errors |

RED records live under the self-ignoring `.gsd/tdd-evidence/43-03/` and are not committed.

## Deviations from Plan

### Auto-fixed / interpretation choices

**1. [Rule 2 - Missing critical functionality] Root node completeness checks**
- **Found during:** Task 3
- **Issue:** The plan lists the allowed root keys and the value rules for `rotation`, `grid_center` and the fingerprint, but a glb with no root, two roots, or a root with no stamp would pass silently, defeating the stale check and the rotation-once rule.
- **Fix:** `extras_violations` also reports a count of ship roots other than one, a missing or invalid `slug` (via `slug_ok`), a non-integer `janus_format`, a missing `grid_center` and a missing fingerprint.
- **Files modified:** `tools/blender/ship_validate.py`, `tools/blender/tests/test_validate.py`
- **Commit:** `e9557ba`

**2. [Interpretation] `rotation_errors` returns a heading line first**
- The plan asks for lines naming each deck and value. The result is the same heading text the golden rotation fixture uses, then one `deck: rotation N` line per deck, so the caller can print it as is. Empty exactly when the fixture `kind` is `none`.

**3. [Interpretation] Stub modules in the RED commits**
- To make RED fail on the planned assertions rather than on an import error (#3770), each RED commit carries a stub of the module under test. The GREEN commit replaces it.

**4. [Interpretation] "Same" pair authored as equal dicts**
- The third `same` pair compares a dict with its JSON round trip, since a fixture JSON file cannot carry YAML comments or whitespace.

Otherwise the plan was executed as written. `ruff` is not installed in this environment, so lint was not run; the modules import cleanly and every test passes.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or file write was added; `fingerprint_ship_dir` only reads, and `ship_validate.py` writes nothing.

## Verification

- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_fingerprint core.tests.test_ship_scene core.tests.test_door_contract core.tests.test_deck_rotation` passes (169 tests).
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"` passes (158 tests).
- `python3 -c "import sys; sys.path.insert(0, 'tools/blender'); import ship_validate"` and `import core.ship_fingerprint` both exit 0 without Blender or Django.
- `grep -c PENDING core/tests/fixtures/ship_fingerprint_vectors.json` is 0.

## Self-Check: PASSED
