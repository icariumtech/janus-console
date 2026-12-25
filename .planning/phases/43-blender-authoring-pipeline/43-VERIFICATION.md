---
phase: 43-blender-authoring-pipeline
verified: 2026-12-25T02:28:34Z
status: gaps_found
score: 8/10 must-haves verified
covered_files: [".github/workflows/docker-publish.yml",".gitignore",".planning/phases/43-blender-authoring-pipeline/43-01-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-01-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-02-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-02-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-03-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-03-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-04-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-04-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-05-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-05-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-06-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-06-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-07-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-07-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-08-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-08-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-09-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-09-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-10-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-10-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-11-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-11-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-12-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-12-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-13-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-13-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-14-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-14-SUMMARY.md","core/ship_fingerprint.py","core/ship_scene.py","core/tests/fixtures/ship_fingerprint_vectors.json","core/tests/test_model_settings.py","core/tests/test_ship_fingerprint.py","data/ships/cronus/deckplan.yaml","data/ships/cronus/model.yaml","data/ships/somnus/model.yaml","docs/schemas/schema-ships.md","tools/blender/README.md","tools/blender/deckplan_splice.py","tools/blender/deckplan_to_blend.py","tools/blender/deckplan_to_json.mjs","tools/blender/export_ship.py","tools/blender/holo_lib.py","tools/blender/hull_from_profile.py","tools/blender/hull_profile.py","tools/blender/janus_ids.py","tools/blender/master_ops.py","tools/blender/mesh_outline.py","tools/blender/shapes.py","tools/blender/ship.sh","tools/blender/ship_builders.py","tools/blender/ship_validate.py","tools/blender/ship_writeback.py","tools/blender/starter_hull.py","tools/blender/tests/SPIKE_EXIT_CODES.md","tools/blender/tests/__init__.py","tools/blender/tests/blender_harness.py","tools/blender/tests/fixtures/deckplan_reshape.yaml","tools/blender/tests/fixtures/deckplan_rot90.yaml","tools/blender/tests/fixtures/deckplan_two_deck.yaml","tools/blender/tests/fixtures/model_profile.yaml","tools/blender/tests/fixtures/model_profile_small.yaml","tools/blender/tests/fixtures/model_two_deck.yaml","tools/blender/tests/scene_fixture.py","tools/blender/tests/test_blender_exit_codes.py","tools/blender/tests/test_blender_export.py","tools/blender/tests/test_blender_hull.py","tools/blender/tests/test_blender_import.py","tools/blender/tests/test_blender_reimport.py","tools/blender/tests/test_blender_reshape.py","tools/blender/tests/test_hull_profile.py","tools/blender/tests/test_janus_ids.py","tools/blender/tests/test_mesh_outline.py","tools/blender/tests/test_real_ships.py","tools/blender/tests/test_shapes.py","tools/blender/tests/test_ship_sh.py","tools/blender/tests/test_splice.py","tools/blender/tests/test_splice_reshape.py","tools/blender/tests/test_upsert_plan.py","tools/blender/tests/test_validate.py","tools/blender/tests/test_writeback.py","tools/blender/upsert_plan.py"]
covered_digest: "v4:sha256:e7f1dbb970f49f9685a4755759927cf43d8183a807ce82f6d5e9cdd24664e4e8"
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "The Python test folder runs in CI on every push and pull request without Blender, and the phase's CI wiring leaves the pipeline green (plan 43-10 must-have; D-06)"
    status: failed
    reason: "The backend-test job runs `python -m unittest discover -s tools/blender/tests` on ubuntu-latest, where node is preinstalled but node_modules is never installed. The Node-gated tests (test_ship_sh.py NodeConverterOptionsTest and the parity class; test_real_ships.py requires_node cases) therefore run and fail: deckplan_to_json.mjs has static imports of 'yaml' and 'vite' (lines 29-30) and exits 1 with ERR_MODULE_NOT_FOUND before any argument parsing, where the tests expect exit 2 for a bad slug or option. Reproduced by running a copy of the converter outside the repo. build-and-push needs backend-test, so publishing on main is blocked. This is the known open finding CR-01 in 43-REVIEW.md, still open in 43-REVIEW-DISPOSITION.md."
    artifacts:
      - path: ".github/workflows/docker-publish.yml"
        issue: "backend-test job has a 'Blender authoring tool tests' step with no pnpm install and no Node dependency install"
      - path: "tools/blender/tests/test_ship_sh.py"
        issue: "requires_node (lines 41-42) gates only on shutil.which('node'); tests at lines 227, 263, 452 need node_modules"
      - path: "tools/blender/tests/test_real_ships.py"
        issue: "requires_node (lines 47-48) gates only on shutil.which('node'); test at line 275 needs node_modules"
      - path: "tools/blender/deckplan_to_json.mjs"
        issue: "static imports of 'yaml' and 'vite' (lines 29-30) fail without node_modules"
    missing:
      - "Either install the Node dependencies in backend-test (setup pnpm and node, then pnpm install --frozen-lockfile before the Blender authoring test step), or move the Node-dependent tests to the typecheck job, which already installs them"
      - "Or make the skip gate check the dependencies, e.g. skip unless node_modules/vite resolves (os.path.isdir(os.path.join(REPO_ROOT, 'node_modules', 'vite')))"
deferred:
  - truth: "Committed model.glb files for the real ships match the new pipeline output"
    addressed_in: "Phase 44"
    evidence: "Phase 44 goal: 'Blender-built models show in 3D with YAML-driven rooms and doors, a stale-model warning'; 43-13 and deferred-items.md record that the committed model.glb files are not regenerated in Phase 43 (A21) and that Phase 44 regenerates them"
human_verification:
  - test: "GUI hand-edit loop on a rotated ship (roadmap success criterion 1, BLND-01). Make a temporary copy of data/ships/somnus, run `tools/blender/ship.sh import somnus --ship-dir <tmp>`, open the ship.blend in Blender GUI, check the ship stands rotated as the Phase 38 rule shows it, move a few vertices of a hull outline, add a mesh object and set its custom property janus_type to prop, move one room slab by hand, stretch one rectangular room's edge into a trapezoid in edit mode. Save, run `ship.sh import somnus --ship-dir <tmp>` again, then `ship.sh export somnus --ship-dir <tmp>`. Read the import output and the YAML diff."
    expected: "The ship root is rotated and its rooms are not baked; the re-import report lists the hand-moved room by its janus_id and resets it to the YAML position, lists no overwrite for the hull outline and reports it as a hull conflict only if the YAML hull was also edited; the hull edits and the prop survive the re-import; the export writes model.glb containing the edited hull and the prop and no rooms or doors, with the root node rotated once; the stretched room appears in deckplan.yaml as a polygon room in the unrotated frame with its comments kept; a second export prints no YAML change; a room moved by hand and then exported without a re-import appears as a one-value change in deckplan.yaml."
    why_human: "Interactive GUI sculpting, the look of the rotated scene and the feel of the report cannot be asserted by a test; the scripted tests drive the same code paths with scripted edits. Recorded in 43-10-PLAN.md task 3 <human-check> and 43-10-SUMMARY.md 'Pending human items' as pending; no verdict recorded."
---

# Phase 43: Blender Authoring Pipeline Verification Report

**Phase Goal:** A GM can build a detailed ship in Blender from a deckplan: import it into a `ship.blend`, shape the hull by hand, re-import after YAML changes without losing that work, and export a `model.glb` with the geometry written back into `deckplan.yaml`.
**Verified:** 2026-12-25T02:28:34Z
**Status:** gaps_found
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1 | SC1: import, hand-edit hull and place an object, change YAML, re-import; YAML change appears and hand edits survive | ? UNCERTAIN (automated parts VERIFIED; GUI loop routed to human_verification) | `test_blender_import.py` (23 tests) and `test_blender_reimport.py` (30 tests) ran here against Blender 5.3 (`/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe`) and passed with none skipped. `test_blender_reimport` covers a hull outline moved in Blender surviving a re-import, YAML winning for rooms and doors, and an overwrite report. The GUI hand-edit loop itself is a human check (deferred to end-of-phase UAT per orchestrator note). |
| 2 | SC2: export writes model.glb and room/door/hull geometry to deckplan.yaml; diff shows only geometry values; second export with no edits yields no diff | VERIFIED | `test_blender_export.py::test_a_master_nobody_edited_changes_no_byte_of_the_yaml` and `::test_a_moved_rect_changes_one_scalar_a_second_export_nothing...`; `test_splice.py::test_no_edits_returns_the_same_string` and `::test_second_run_after_an_edit_changes_nothing`; `test_splice_reshape.py::test_name_description_and_poi_lines_are_byte_identical` and `::test_a_second_export_after_the_conversion_writes_nothing`; `test_real_ships.py::test_a_no_edit_splice_is_identical`. Full blender suite: 706 tests OK, none skipped. Real-ship pipeline (demeter and others) round-trips with YAML byte-identical. |
| 3 | SC3: a Blender build with validation errors exits non-zero with a clear message and writes neither model.glb nor YAML | VERIFIED | `test_writeback.py::test_after_a_refusal_the_work_dir_is_empty_and_the_yaml_bytes_are_unchanged`, `::test_a_refusal_exits_one_with_each_error_on_its_own_stderr_line`, `::test_every_error_is_collected_into_one_refusal`; `test_blender_export.py` refusal cases; `test_blender_hull.py` too-small profile refused with nothing built. Refusal exit constant is `holo_lib.REFUSAL_EXIT = 3`, pinned by the exit-code spike (`test_blender_exit_codes.py`, 15 tests). `ship.sh` runs under `set -euo pipefail`. |
| 4 | GEN-03 / D-07 / D-08: a too-small hull_profile is refused; cronus passes the containment check; engines unified by kind; nacelles refused | VERIFIED | Run here: `python3 tools/blender/hull_profile.py check cronus` printed `OK cronus: hull profile fits, 4 engines` (exit 0); `check somnus` exit 0. `data/ships/cronus/model.yaml` and `somnus/model.yaml` carry the `engines:` list. `hull_profile.py` line 559 refuses the legacy `nacelles:` key with migration advice. `test_hull_profile.py` (73 tests) OK. |
| 5 | D-01 / D-05: Blender never creates rooms or doors; YAML wins for rooms and doors on re-import; hull and props are never rebuilt | VERIFIED | `test_blender_reimport.py` (30 tests, Blender-run, OK); `test_upsert_plan.py` (20 tests, OK); `test_writeback.py::test_a_rect_move_that_takes_a_shared_wall_away_from_a_door_is_refused_the_same_way` and missing/extra-id refusal tests. |
| 6 | D-08: the ship root carries the rotation once; an unedited rotated ship exports its YAML unchanged | VERIFIED | `test_blender_reshape.py::test_an_unedited_rotated_ship_exports_the_yaml_unchanged_with_the_rotation_once_on_the_root` (OK); `test_blender_import` root-rotation tests; `test_real_ships.py` somnus (rotated 90) pipeline. |
| 7 | D-06 / D-09 / T-43-18: every Blender call carries `--python-exit-code 1` and `--disable-autoexec`; the exit-code behaviour is pinned by a committed spike | VERIFIED | `tools/blender/tests/SPIKE_EXIT_CODES.md` records the observed statuses; `test_blender_exit_codes.py` re-runs them against the pinned Blender (OK). `blender_harness.blender_cmd` fixes the flag order; `ship.sh` `blender_run` passes both flags; `test_ship_sh.py::test_every_blender_call_carries_the_exit_and_autoexec_flags` (OK). |
| 8 | Plan 43-10 truth: the Python test folder runs in CI on every push and PR without Blender | FAILED (BLOCKER) | See gap above (CR-01). The backend-test job runs the discover step without installing node_modules; Node-gated tests fail with ERR_MODULE_NOT_FOUND. |
| 9 | The master `ship.blend` (and `.blend1`) is git-ignored and no `.blend` or `.glb` is newly tracked by this phase | VERIFIED | `git check-ignore -v data/ships/cronus/ship.blend` names `.gitignore:225`; `git ls-files` shows only the four pre-existing committed `model.glb` files, unchanged in this phase (regeneration deferred to Phase 44). |
| 10 | Retired `ship.sh build` is gone from the command surface and repo docs; README documents import, check, export | VERIFIED | `ship.sh build` prints the retirement message and exits 2; usage lists import, check, export. `grep -rn "ship.sh build"` finds only a schema-doc probe string in `core/tests/test_model_settings.py:323`. `tools/blender/README.md` and `docs/runbooks/convert-doors.md` no longer name `build`. |

**Score:** 8/10 truths verified (1 uncertain routed to human, 1 failed)

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
| ----------- | ------------ | ----------- | ------ | -------- |
| BLND-01 | 43-01, 43-07, 43-09, 43-10, 43-12, 43-13 | Import a deckplan into a `ship.blend`; re-import without losing hand-edited hull or props | ? NEEDS HUMAN | Automated import, re-import, and export tests pass against Blender 5.3 (706 tests OK overall). The GUI hand-edit loop is pending UAT. REQUIREMENTS.md still shows Pending; leave unticked until the human check closes. |
| BLND-02 | 43-01, 43-03, 43-04, 43-06, 43-09, 43-10, 43-14 | Export writes model.glb and room/door/hull geometry back into deckplan.yaml, leaving names, descriptions, POIs and comments untouched | SATISFIED | Truth 2. REQUIREMENTS.md shows Complete. |
| BLND-05 | 43-01, 43-03, 43-06, 43-09, 43-11, 43-13 | A Blender build with validation errors fails loudly instead of producing a broken model | SATISFIED | Truth 3 and truth 7. REQUIREMENTS.md shows Complete. |
| GEN-03 | 43-02, 43-05, 43-08, 43-10 | hull_profile in model.yaml gets a hard-surface hull and nacelles built by the Blender pipeline | SATISFIED | Truth 4. REQUIREMENTS.md shows Complete. |

All four phase requirement IDs (BLND-01, BLND-02, BLND-05, GEN-03) appear in PLAN frontmatter and in REQUIREMENTS.md. No orphaned requirements were found.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `tools/blender/ship.sh` | import, check, export surface; host and Blender steps with flags | VERIFIED | Exists, 261 lines; `build` retired; all three commands wired to `deckplan_to_json.mjs`, `deckplan_splice.py`, `deckplan_to_blend.py`, `export_ship.py`, `ship_writeback.py`. |
| `tools/blender/ship_writeback.py` | stage and commit with refusal and ordered replace | VERIFIED | `commit` checks every input before the first replace and replaces YAML, master, then glb. |
| `tools/blender/deckplan_splice.py` | pure-Python comment-preserving splicer | VERIFIED | `test_splice.py` (89), `test_splice_reshape.py` (65) OK. |
| `tools/blender/deckplan_to_blend.py`, `master_ops.py`, `upsert_plan.py`, `mesh_outline.py`, `ship_builders.py`, `starter_hull.py` | import, re-import and read-back | VERIFIED | Exercised by `test_blender_import.py`, `test_blender_reimport.py`, `test_mesh_outline.py`, `test_blender_hull.py`. |
| `tools/blender/export_ship.py` | two-pass exporter with extras allowlist | VERIFIED | `test_blender_export.py` (33) OK; allowlist strip and read-back tested. |
| `tools/blender/hull_profile.py` | containment solver, engines parser, check CLI | VERIFIED | `check cronus` exit 0; 73 tests OK. |
| `core/ship_fingerprint.py`, `core/ship_scene.py` | server-side fingerprint and grid centre | VERIFIED (with WARNING) | `core/tests/test_ship_fingerprint.py`, `test_model_settings.py`, `test_ship_scene.py`: 75 Django tests OK. See WR-03 below. |
| `data/ships/cronus/model.yaml`, `data/ships/somnus/model.yaml` | engines list with kind; cronus profile passes | VERIFIED | Check passes for both. |
| `data/ships/cronus/deckplan.yaml` | YAML anchors de-aliased, content unchanged | VERIFIED | `grep -c "&id00\|\*id00"` returns 0; the diff is only the alias to literal rect replacement. |
| `.github/workflows/docker-publish.yml` | Blender authoring test step in backend-test | FAILED | Step present, but the job cannot run its Node-gated tests (gap above). |
| `.gitignore` | ship.blend and ship.blend1 ignored | VERIFIED | Lines 224-226. |
| `docs/schemas/schema-ships.md` | model.yaml table, P6/P7 rewritten | VERIFIED | `engines` row documents kind and refuses `nacelles`; `core/tests/test_model_settings.py` passes. |
| `tools/blender/README.md` | workflow, refusals, tests | VERIFIED | Documents import, check, export, refusal table, test commands. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `ship.sh` import/check | `deckplan_to_json.mjs` | `host_run env ... node` | WIRED | `prepare_inputs` (ship.sh line 208). |
| `ship.sh` import/check | `deckplan_to_blend.py` | `blender_run` with `--owned`, `--json`, `--master` | WIRED | `import_run`. |
| `ship.sh` export | `export_ship.py` extract and glb | `blender_run` twice around `ship_writeback.py stage` | WIRED | `do_export`. |
| `ship.sh` export | `ship_writeback.py commit` | ordered YAML, master, glb | WIRED | `do_export` final line before rm. |
| `ship_writeback.py` | `deckplan_splice.py` | `owned_items`, `apply_edits` | WIRED | Per 43-06 key links and writeback tests. |
| `ship_writeback.py` | `core/ship_fingerprint.py` | `fingerprint_ship_dir` | WIRED | Stale YAML refused by fingerprint. |
| `ship_writeback.py` | `core/deck_rotation.py`, `core/door_contract.py`, `core/door_geometry.py` | via `ship_validate` | WIRED | `ship_validate.py` line 29 imports the server rules (no re-typed copies). |
| `hull_profile.py` check | `data/ships/cronus/model.yaml` | CLI reads the ship directory | WIRED | Exit 0 run here. |
| `backend-test` CI step | Node dependencies | none | NOT_WIRED | The Node-dependent tests run in CI with no node_modules (gap). |

### Data-Flow Trace (Level 4)

Not applicable in the UI sense: this phase produces an offline authoring pipeline, not rendered dynamic data. The data path is YAML to normalised JSON (Node) to `.blend` to `model.glb`, and back to YAML through the splicer. Each stage is exercised by tests that use real committed fixtures and the four real deckplans (`test_real_ships.py`).

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Hull containment check passes for cronus | `python3 tools/blender/hull_profile.py check cronus` | `OK cronus: hull profile fits, 4 engines`, exit 0 | PASS |
| Hull containment check passes for somnus | `python3 tools/blender/hull_profile.py check somnus` | `OK somnus: no hull_profile, 2 engines`, exit 0 | PASS |
| Retired build command refused | `bash tools/blender/ship.sh build cronus` | retirement message, exit 2 | PASS |
| Blender authoring suite (full, with Blender 5.3) | `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"` | Ran 706 tests in 1174.9s, OK, no skips | PASS |
| Pure-Python modules (no Blender needed) | per-module discover: shapes 91, janus_ids 19, mesh_outline 13, hull_profile 73, splice 89, splice_reshape 65, upsert_plan 20, validate 50, writeback 94 | all OK | PASS |
| Django ship tests | `SECRET_KEY=... .venv/bin/python manage.py test core.tests.test_ship_fingerprint core.tests.test_model_settings core.tests.test_ship_scene` | 75 tests OK | PASS |
| Node converter without node_modules (CI condition) | copy `deckplan_to_json.mjs` to a directory outside the repo and run it | `Cannot find package 'yaml'`, exit 1 | FAIL (drives gap CR-01) |

Note: the Blender suite is 706 tests here because Blender 5.3 is present on this machine via the WSL path. CI has no Blender, so every Blender-gated test skips in CI. The Blender-run evidence for truths 1 to 7 is therefore reproducible here, not in CI.

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) are declared for this phase. Skipped.

### Requirements Coverage (cross-check against REQUIREMENTS.md)

- BLND-01 Pending in REQUIREMENTS.md: keep it unticked until the GUI loop is done in UAT.
- BLND-02, BLND-05, GEN-03 Complete in REQUIREMENTS.md: consistent with the evidence above.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `.github/workflows/docker-publish.yml` | 14, 38, 64 | No `timeout-minutes`; `typecheck` and `backend-test` have no `permissions:` (review WR-01) | WARNING | A hung subprocess test can run to the 6-hour default; default token scope on pull_request runs. Not a goal blocker. |
| `tools/blender/ship.sh` | 76 | `host_run` drops every output line containing `$run_dir` (review WR-02, confirmed by reading the code) | WARNING | An error that names the run directory is hidden on the terminal. The exit status is still non-zero, and the full text is in the log. Weakens the BLND-05 "clear message" on that path. |
| `core/ship_scene.py` | 54-74 (`_room_points`) | Unions polygon, circle and rects points; `deckplan_to_json.mjs` lines 106-115 use one shape per room (polygon, else circle, else rects); the Node bounds at lines 147-149 also union all three (review WR-03, confirmed) | WARNING | `grid_center` can differ between server and Blender for a room that carries more than one shape key. The contract (Phase 38 D-10) says the formula must match. Affects only malformed or mixed-shape data; nothing validates against it. |
| `tools/blender/deckplan_to_json.mjs` | 101-103, 145 | Empty YAML or missing `decks` gives a raw stack trace; empty extent gives null bounds; `Math.min(...xs)` spread (review WR-04) | WARNING | Exit is still non-zero; the message quality is poor. Not verified line by line here. |
| `tools/blender/ship.sh` | 136-137 (`do_export`) | `ship_writeback.py stage` and `commit` are bare `python3` calls, so their output is not written to the log file (review IN-02) | INFO | Log completeness only. |
| `tools/blender/holo_lib.py` | 182-202 | `setup_preview` return value ignored by the caller (review IN-03) | INFO | Silent bloom failure in preview only. |
| `tools/blender/ship_writeback.py`, `deckplan_splice.py` | 104-112, 1208-1238 | Duplicated atomic-write helpers and `model.yaml` reader (review IN-01) | INFO | Maintenance risk. |
| `tools/blender/renders/cronus*.png`, repo root `46d9c572_L239_0.jpeg` | n/a | Untracked generated renders and a stray image in the working tree (present at session start) | INFO | Not committed. Either commit deliberately, add to ignore, or delete. |

Review disposition: CR-01 is open (gap above). WR-01 to WR-04 and IN-01 to IN-03 are open in `43-REVIEW-DISPOSITION.md`; they are reported here as warnings and info, not as gaps, because none of them breaks a roadmap success criterion on its own.

### Gaps Summary

One BLOCKER blocks the `gaps_found` pass: the CI wiring added by plan 43-10 cannot pass. The `backend-test` job runs the Node-gated tests without installing Node dependencies, so the job turns red and `build-and-push` (which needs `backend-test`) cannot publish from `main`. This is the known open CR-01 finding. The fix is small (install the Node deps in that job, or move the Node tests to `typecheck`, or gate on `node_modules`). Nothing else in the pipeline fails here.

The pipeline itself meets the three roadmap success criteria on automated evidence: the full Blender-run suite (706 tests) and the pure-Python suites pass on this machine, the cronus and somnus hull and engine checks pass, and the retired build command is refused. Success criterion 1 keeps a human check open (the GUI hand-edit loop), which is the expected end-of-phase UAT item.

Structured gaps are in the frontmatter for `/gsd-plan-phase --gaps`. The gap closure needs one edit to `.github/workflows/docker-publish.yml` plus, optionally, the skip-gate change in `test_ship_sh.py` and `test_real_ships.py`.

---

_Verified: 2026-12-25T02:28:34Z_
_Verifier: Claude (gsd-verifier)_
