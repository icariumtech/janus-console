---
phase: 37-fixed-position-doors
plan: 07
subsystem: backend-write-paths
tags: [deckplan, doors, safe_write_yaml, mcp, map-edit, schema-sync]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "core/door_contract.check_deckplan_data and DoorStructureError (37-01), converted repo deckplans (37-06), convert_doors command (37-05)"
provides:
  - "safe_write_yaml(path, text, *, validate_doors=True): one structural door check for any file named deckplan.yaml"
  - "_door_error_response: HTTP 400 with error text naming each door and a door_errors list"
  - "PUT, PATCH, list-append and map-edit all refuse a structurally invalid deckplan with 400 and write nothing"
  - "map-edit addresses doors by explicit id only (_derive_door_id removed)"
  - "mcp_server._json_or_raise: write_file, patch_yaml, append_list_item return the 4xx body"
affects: [37-08, 37-09, 37-11]

requirements-completed: [DOOR-02, DOOR-04]

actuals:
  tokens: 46000
  tasks: 3
  commits: 6
plan_head_before: 4f7aa640cbf5a4b587d70bf5d4f2405736d1196c
plan_head_after: 988797faf7482a83c0e23c9414916b5d65f8b2c8
commits: 6

tech-stack:
  added: []
  patterns:
    - "One validation point in the shared writer, gated on file name, with a keyword bypass used by a single caller stage"
    - "Handlers map DoorStructureError to 400 before the generic ValueError branch (it subclasses ValueError)"
    - "Schema doc text lands in the same commit as the behavior it describes"

key-files:
  created:
    - core/tests/test_gm_data_files.py
    - core/tests/test_mcp_server_errors.py
  modified:
    - core/views/gm_data_files.py
    - core/views/gm_data_mapedit.py
    - core/management/commands/convert_doors.py
    - mcp_server.py
    - docs/schemas/schema-encounters.md
    - core/tests/test_gm_api.py
    - core/tests/test_convert_doors_command.py

key-decisions:
  - "The refusal is a 400 with {error, door_errors}; no save path converts, invents or aliases anything (prohibition resolved by test)"
  - "No geometry check in Python (D-12); only the five structural faults from door_contract"
  - "A door without an explicit id is not an addressable map-edit element (D-03)"
  - "convert_doors passes validate_doors=(stage != 'pin'); only the pin stage may write along doors"

requirements: [DOOR-02, DOOR-04]
---

# Phase 37 Plan 07: Strict Deckplan Save Refusal Summary

**One structural door check inside safe_write_yaml now refuses an invalid deckplan.yaml with a 400 naming the door on the data PUT, PATCH, list-append and map-edit paths, map-edit drops the derived door id, and the MCP write tools return the refusal body.**

## Accomplishments

- **safe_write_yaml refusal (Task 1, tracer):** keyword-only `validate_doors=True`; when the file is named `deckplan.yaml` the parsed YAML goes through `check_deckplan_data` and a `DoorStructureError` is raised before anything is written. The PUT branch returns `_door_error_response(e)` ahead of the generic `ValueError` branch. A refused PUT leaves the existing file byte-identical or absent. Non-deckplan files are not checked.
- **All four paths answer 400 (Task 2):** PATCH, list-append and map-edit had mapped any `ValueError` to a generic 500 "Could not write file"; each now has a `DoorStructureError` branch first. A map-edit of any element on a deckplan that has an id-less door elsewhere is refused too (strict save), naming that door.
- **Explicit ids only (Task 2):** `_derive_door_id` is deleted; `_index_map_elements` skips a door without a non-blank string id, and the `set` protection message no longer says ids are derived from room ids.
- **MCP error bodies (Task 3):** module-level `_json_or_raise` returns the parsed body for 2xx and 4xx (text fallback `{'error': first 500 chars}`) and raises on 5xx. `write_file`, `patch_yaml` and `append_list_item` use it. `find_map_element` and `edit_map_element` docstrings describe explicit ids and the refusal body; the five-word status group is unchanged so the parity tests still pass.
- **Schema Sync:** `docs/schemas/schema-encounters.md` updated in each task's own commit: save refusal ("is refused and writes nothing", HTTP 400 on all four paths, no geometry check), explicit-id examples and addressing sentence, and the MCP refusal body.

## Task Commits

| Task | Commit | Type | Description |
|------|--------|------|-------------|
| 1 RED | 6c168c8 | test | failing PUT and safe_write_yaml refusal tests |
| 1 GREEN | 997eae0 | feat | safe_write_yaml door check, PUT 400, convert_doors pin bypass, doc |
| 2 RED | 37974ad | test | failing PATCH/list-append/map-edit tests, explicit-id fixtures |
| 2 GREEN | 7b49f7e | feat | 400 mapping on three paths, derived id removed, doc |
| 3 RED | 8e07565 | test | failing MCP helper tests |
| 3 GREEN | 988797f | feat | `_json_or_raise`, MCP docstrings, doc |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Existing convert_doors tests mocked safe_write_yaml with a two-argument signature**
- **Found during:** Task 1
- **Issue:** `flaky_write(path, text)` in `core/tests/test_convert_doors_command.py` broke once the command passes `validate_doors=`.
- **Fix:** the two mocks accept and forward `**kwargs`. Added `test_only_the_pin_stage_skips_the_door_check_on_write` there (T-37-20 coverage: pin passes False, convert and all pass True).
- **Files modified:** core/tests/test_convert_doors_command.py
- **Commit:** 997eae0

**Total deviations:** 1 auto-fixed (1 blocking). **Impact:** test-only, one file outside the plan's `files_modified` list.

## Issues Encountered

None.

## Verification

`SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` passes (648 tests, 2 skipped). The three doc gates pass: `is refused and writes nothing` count 1, `refusal body` count 1, and no `mess_hall__main_corridor__0` or `roomA` left in the schema doc.

## Known Stubs

None.

## Threat Flags

None. T-37-17 and T-37-20 are mitigated and tested; T-37-18, T-37-19 accepted as planned.

## Next Phase Readiness

Ready for 37-08 (TypeScript mirror of the structural rules). Server saves now match the contract that 37-08 mirrors client-side.

## Self-Check: PASSED
