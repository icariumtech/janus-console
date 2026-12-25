---
phase: 43-blender-authoring-pipeline
verified: 2026-12-25T19:03:04Z
status: human_needed
score: 9/10 must-haves verified
covered_files: [".github/workflows/docker-publish.yml",".gitignore",".planning/phases/43-blender-authoring-pipeline/43-01-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-01-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-02-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-02-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-03-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-03-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-04-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-04-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-05-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-05-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-06-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-06-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-07-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-07-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-08-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-08-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-09-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-09-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-10-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-10-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-11-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-11-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-12-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-12-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-13-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-13-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-14-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-14-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-15-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-15-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-16-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-16-SUMMARY.md","core/ship_fingerprint.py","core/ship_scene.py","core/tests/fixtures/ship_fingerprint_vectors.json","core/tests/test_model_settings.py","core/tests/test_ship_fingerprint.py","data/ships/cronus/deckplan.yaml","data/ships/cronus/model.yaml","data/ships/somnus/model.yaml","docs/schemas/schema-ships.md","tools/blender/README.md","tools/blender/deckplan_splice.py","tools/blender/deckplan_to_blend.py","tools/blender/deckplan_to_json.mjs","tools/blender/export_ship.py","tools/blender/holo_lib.py","tools/blender/hull_from_profile.py","tools/blender/hull_profile.py","tools/blender/janus_ids.py","tools/blender/master_ops.py","tools/blender/mesh_outline.py","tools/blender/shapes.py","tools/blender/ship.sh","tools/blender/ship_builders.py","tools/blender/ship_validate.py","tools/blender/ship_writeback.py","tools/blender/starter_hull.py","tools/blender/tests/SPIKE_EXIT_CODES.md","tools/blender/tests/__init__.py","tools/blender/tests/blender_harness.py","tools/blender/tests/fixtures/deckplan_reshape.yaml","tools/blender/tests/fixtures/deckplan_rot90.yaml","tools/blender/tests/fixtures/deckplan_two_deck.yaml","tools/blender/tests/fixtures/model_profile.yaml","tools/blender/tests/fixtures/model_profile_small.yaml","tools/blender/tests/fixtures/model_two_deck.yaml","tools/blender/tests/node_gate.py","tools/blender/tests/scene_fixture.py","tools/blender/tests/test_blender_exit_codes.py","tools/blender/tests/test_blender_export.py","tools/blender/tests/test_blender_hull.py","tools/blender/tests/test_blender_import.py","tools/blender/tests/test_blender_reimport.py","tools/blender/tests/test_blender_reshape.py","tools/blender/tests/test_ci_workflow.py","tools/blender/tests/test_hull_profile.py","tools/blender/tests/test_janus_ids.py","tools/blender/tests/test_mesh_outline.py","tools/blender/tests/test_node_gate.py","tools/blender/tests/test_real_ships.py","tools/blender/tests/test_shapes.py","tools/blender/tests/test_ship_sh.py","tools/blender/tests/test_splice.py","tools/blender/tests/test_splice_reshape.py","tools/blender/tests/test_upsert_plan.py","tools/blender/tests/test_validate.py","tools/blender/tests/test_writeback.py","tools/blender/upsert_plan.py"]
covered_digest: "v4:sha256:850ee1b5b6263f453f7763c7f453b774b2e709817ac9df7e4c1433b386a73033"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 8/10
  gaps_closed:
    - "Plan 43-10 CI truth: the Python test folder runs in CI without Blender and the pipeline stays green (CR-01). Closed by 43-15: backend-test installs pnpm, Node 22 and the frozen lockfile before the authoring step; node_gate.py skips the Node tests when node_modules is missing; JANUS_REQUIRE_NODE=1 makes CI fail loudly instead of skipping."
    - "WR-01: job timeouts on all three jobs, workflow token contents: read, packages: write only on build-and-push (43-15)."
    - "WR-02: a failing ship.sh host step shows every line with the run directory written as <run> and points to the log (43-16)."
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "GUI hand-edit loop on a rotated ship (roadmap success criterion 1, BLND-01). Make a temporary copy of data/ships/somnus, run `tools/blender/ship.sh import somnus --ship-dir <tmp>`, open the ship.blend in the Blender GUI, check the ship stands rotated as the Phase 38 rule shows it, move a few vertices of a hull outline, add a mesh object and set its custom property janus_type to prop, move one room slab by hand, stretch one rectangular room's edge into a trapezoid in edit mode. Save, run `ship.sh import somnus --ship-dir <tmp>` again, then `ship.sh export somnus --ship-dir <tmp>`. Read the import output and the YAML diff."
    expected: "The ship root is rotated and its rooms are not baked; the re-import report lists the hand-moved room by its janus_id and resets it to the YAML position, lists no overwrite for the hull outline and reports it as a hull conflict only if the YAML hull was also edited; the hull edits and the prop survive the re-import; the export writes model.glb containing the edited hull and the prop and no rooms or doors, with the root node rotated once; the stretched room appears in deckplan.yaml as a polygon room in the unrotated frame with its comments kept; a second export prints no YAML change; a room moved by hand and then exported without a re-import appears as a one-value change in deckplan.yaml."
    why_human: "Interactive GUI sculpting, the look of the rotated scene and the feel of the report cannot be asserted by a test; the scripted tests drive the same code paths with scripted edits. Recorded in 43-10-PLAN.md task 3 <human-check> and 43-10-SUMMARY.md 'Pending human items' as pending; no verdict recorded."
  - test: "First real GitHub Actions run of the docker-publish workflow on this branch (pull request or push). Open the backend-test job."
    expected: "The 'Install Node dependencies' step succeeds (pnpm install --frozen-lockfile under Node 22), the 'Blender authoring tool tests' step is green with no failures, and its log shows no 'node_modules not installed' skip (JANUS_REQUIRE_NODE=1 turns that skip into a failure, so a skip would also be a red job). build-and-push is no longer blocked on main."
    why_human: "No GitHub Actions run is possible from this environment. Local verification used Node 24 with the same package set; the Node 22 CI run is assumption A-G1 in 43-15-PLAN.md and is only confirmed by the first real run."
deferred:
  - truth: "Committed model.glb files for the real ships match the new pipeline output"
    addressed_in: "Phase 44"
    evidence: "Phase 44 goal: 'Blender-built models show in 3D with YAML-driven rooms and doors, a stale-model warning'; 43-13 and deferred-items.md record that the committed model.glb files are not regenerated in Phase 43 (A21) and that Phase 44 regenerates them"
---

# Phase 43: Blender Authoring Pipeline Verification Report

**Phase Goal:** A GM can build a detailed ship in Blender from a deckplan: import it into a `ship.blend`, shape the hull by hand, re-import after YAML changes without losing that work, and export a `model.glb` with the geometry written back into `deckplan.yaml`.
**Verified:** 2026-12-25T19:03:04Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure (plans 43-15 and 43-16)

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1 | SC1: import, hand-edit hull and place an object, change YAML, re-import; YAML change appears and hand edits survive | ? UNCERTAIN (automated parts VERIFIED; GUI loop routed to human_verification) | `ImportCheckTest` (14 tests, `ship.sh import`/`check` end to end) re-run this pass against the local Blender 5.3 (`/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe`): OK, exit 0. `test_blender_import.py` and `test_blender_reimport.py` (hull outline surviving a re-import, YAML winning for rooms and doors, overwrite report) passed in the prior full run; their code path is unchanged by the gap closure. The GUI hand-edit loop is a human check. |
| 2 | SC2: export writes model.glb and room/door/hull geometry to deckplan.yaml; diff shows only geometry values; second export with no edits yields no diff | VERIFIED | Carried from the prior full Blender run (`test_blender_export.py`, `test_splice.py`, `test_splice_reshape.py`, `test_real_ships.py` no-edit splice). Re-run this pass: `test_splice` OK. `ship.sh` export stage (`ship.sh` line 263) goes through `host_run`, whose success-path filter is unchanged by 43-16. |
| 3 | SC3: a Blender build with validation errors exits non-zero with a clear message and writes neither model.glb nor YAML | VERIFIED | Re-run this pass: `test_writeback.py` OK (refusal leaves the work dir empty and YAML bytes unchanged; each error on its own stderr line; all errors collected). Refusal exit `holo_lib.REFUSAL_EXIT = 3`. The host-step failure path now also shows the refusal lines (43-16, `HostStepOutputTest`). |
| 4 | GEN-03 / D-07 / D-08: a too-small hull_profile is refused; cronus passes the containment check; engines unified by kind; nacelles refused | VERIFIED | Re-run this pass: `python3 tools/blender/hull_profile.py check cronus` printed `OK cronus: hull profile fits, 4 engines` (exit 0). `test_hull_profile.py` OK. |
| 5 | D-01 / D-05: Blender never creates rooms or doors; YAML wins for rooms and doors on re-import; hull and props are never rebuilt | VERIFIED | Re-run this pass: `test_upsert_plan.py` OK. `test_blender_reimport.py` from the prior full Blender run (path unchanged). |
| 6 | D-08: the ship root carries the rotation once; an unedited rotated ship exports its YAML unchanged | VERIFIED | Carried from the prior full Blender run (`test_blender_reshape.py` rotated-ship export, `test_real_ships.py` somnus). Not re-run this pass; no rotation code changed in the gap closure. |
| 7 | D-06 / D-09 / T-43-18: every Blender call carries `--python-exit-code 1` and `--disable-autoexec`; the exit-code behaviour is pinned by a committed spike | VERIFIED | Re-run this pass: `UsageTest`, `SourceContractTest` (including `test_every_blender_call_goes_through_the_one_runner`, `test_no_pipe_status_is_relied_on`) OK, 18 tests. `test_blender_exit_codes.py` from the prior run. |
| 8 | Plan 43-10 truth: the Python test folder runs in CI on every push and PR without Blender, and the pipeline stays green | VERIFIED (prior FAILED, CR-01, now closed) | Exact CI command on a clean `git archive HEAD` copy with no `node_modules` and `BLENDER=/nonexistent`: `Ran 728 tests ... OK (skipped=152)`, exit 0. Skips are 127 `Blender not installed` and 25 `node_modules not installed (missing: vite, yaml; run pnpm install)`; no test fails. Loud mode (`JANUS_REQUIRE_NODE=1`) on the same copy without `node_modules`: `FAILED (failures=14)`, exit 1, so a lost install step cannot go green. With `node_modules` linked and loud mode on: `test_ship_sh.py` `Ran 48 tests ... OK (skipped=14)`, the 14 skips being Blender only. Workflow: install steps at lines 66-82 precede the authoring step, which sets `JANUS_REQUIRE_NODE: "1"`. |
| 9 | The master `ship.blend` (and `.blend1`) is git-ignored and no `.blend` or `.glb` is newly tracked by this phase | VERIFIED | `git check-ignore -v data/ships/cronus/ship.blend` names `.gitignore:225`. `git ls-files` shows only the four pre-existing committed `model.glb` files (cronus, demeter, patrol_gunboat, somnus), unchanged in this phase. |
| 10 | Retired `ship.sh build` is gone from the command surface and repo docs; README documents import, check, export | VERIFIED | Re-run this pass: `ship.sh build cronus` exits 2 with the retirement message. Usage lists import, check, export. |

**Score:** 9/10 truths verified (truth 1 routed to human verification; no truth is FAILED; no truth is PRESENT_BEHAVIOR_UNVERIFIED)

### Gap-Closure Must-Haves (plans 43-15 and 43-16)

| Must-have | Status | Evidence |
| --------- | ------ | -------- |
| 43-15 T1: CI-like copy with no `node_modules` exits 0; Node tests skip with a reason naming node_modules | VERIFIED | `Ran 728 tests in 64.136s, OK (skipped=152)`; 25 skips name `node_modules not installed`. |
| 43-15 T2: with Node dependencies installed, the Node tests run and pass (none skipped for Node) | VERIFIED | `test_ship_sh.py` with `node_modules` linked, loud mode: `Ran 48 tests ... OK (skipped=14)`; all 14 skips are `Blender not installed`. |
| 43-15 T3: one shared gate module for both files; `JANUS_REQUIRE_NODE=1` turns the skip into a run | VERIFIED | `tools/blender/tests/node_gate.py` (`skip_reason`, `requires_node`, `REQUIRE_ENV`); loud mode without deps gives 14 failures (exit 1), so the switch is effective. `test_node_gate.py`: 11 tests OK. |
| 43-15 T4: `backend-test` installs pnpm, Node 22 and `pnpm install --frozen-lockfile` before the authoring step, sets `JANUS_REQUIRE_NODE=1` on it; `build-and-push` still needs both test jobs | VERIFIED | `.github/workflows/docker-publish.yml` lines 66-82 (install order and env), line 86 (`needs: [typecheck, backend-test]`). |
| 43-15 T5: every job has `timeout-minutes`; workflow token `contents: read`; only `build-and-push` adds `packages: write` | VERIFIED | Lines 9-10 (workflow `permissions: contents: read`), 19 (`typecheck` 15), 44 (`backend-test` 15), 88 (`build-and-push` 20), 89-91 (`packages: write` only there). |
| 43-15 T6: a pure test pins the workflow shape | VERIFIED | `test_ci_workflow.py`: 7 tests OK. |
| 43-16 T1: failing host step shows every line with the run directory as `<run>` and one log pointer line | VERIFIED | `ship.sh` `host_run` lines 75-91; `HostStepOutputTest` (4 tests) OK, including `test_a_failing_step_shows_its_error_with_the_run_directory_as_a_marker` and `test_a_failing_step_points_to_the_log_and_the_log_keeps_the_real_path`. |
| 43-16 T2: a succeeding step still hides lines that only announce a temporary file | VERIFIED | `test_a_succeeding_step_still_hides_a_line_that_only_names_a_temporary_file` OK. |
| 43-16 T3: literal replacement; `&`, `#`, spaces in `--work-dir` | VERIFIED | `test_a_work_dir_with_pattern_characters_is_replaced_literally` OK; the replacement is `${line//"$run_dir"/<run>}` (no sed, no eval). |
| 43-16 T4: full output still appended to the log with real paths; the command's own exit status returned | VERIFIED | `ship.sh` line 78 (`cat "$log.part" >>"$log"`), line 90 (`return "$status"`); the log test passes. |
| 43-16 T5: disposition ledger in four-column form; CR-01, WR-01, WR-02 fixed; WR-03, WR-04, IN-01 to IN-03 deferred with reasons | VERIFIED | `43-REVIEW-DISPOSITION.md`: eight rows (parsed: CR-01 fixed, WR-01 fixed, WR-02 fixed, WR-03/WR-04/IN-01/IN-02/IN-03 deferred); each deferral has a note; `## Closed by` and `## Not a code finding` present. |

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
| ----------- | ------------ | ----------- | ------ | -------- |
| BLND-01 | 43-01, 43-07, 43-09, 43-10, 43-12, 43-13, 43-15 (carried, not advanced) | Import a deckplan into a `ship.blend`; re-import without losing hand-edited hull or props | ? NEEDS HUMAN | Automated import, re-import and export paths pass. The GUI hand-edit loop is the human item. REQUIREMENTS.md keeps it Pending; leave it unticked until the UAT check is recorded. |
| BLND-02 | 43-01, 43-03, 43-04, 43-06, 43-09, 43-10, 43-14, 43-15 | Export writes model.glb and room/door/hull geometry back into `deckplan.yaml`, leaving names, descriptions, POIs and comments untouched | SATISFIED | Truth 2. REQUIREMENTS.md shows Complete. |
| BLND-05 | 43-01, 43-03, 43-06, 43-09, 43-11, 43-13, 43-15, 43-16 | A Blender build with validation errors fails loudly instead of producing a broken model | SATISFIED | Truths 3 and 7; the host-step failure message is now complete (43-16, WR-02). REQUIREMENTS.md shows Complete. |
| GEN-03 | 43-02, 43-05, 43-08, 43-10, 43-15 | hull_profile in model.yaml gets a hard-surface hull and nacelles built by the Blender pipeline | SATISFIED | Truth 4. REQUIREMENTS.md shows Complete. |

All four phase requirement IDs (BLND-01, BLND-02, BLND-05, GEN-03) appear in PLAN frontmatter and in REQUIREMENTS.md. The Phase 43 rows of the REQUIREMENTS.md traceability table are exactly these four; no ID is orphaned. BLND-03 and BLND-04 map to Phase 44 and are out of scope here.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `.github/workflows/docker-publish.yml` | Node install in backend-test; loud mode; timeouts; read-only token | VERIFIED | Lines 9-10, 19, 44, 66-86, 88-91 as in the table above. |
| `tools/blender/tests/node_gate.py` | Shared Node skip gate | VERIFIED | Substantive (`skip_reason`, `requires_node`, constants); imported by `test_ship_sh.py` line 33 and `test_real_ships.py`. |
| `tools/blender/tests/test_node_gate.py` | Gate unit tests and source contract | VERIFIED | 11 tests OK. |
| `tools/blender/tests/test_ci_workflow.py` | Pure PyYAML workflow shape test | VERIFIED | 7 tests OK. PyYAML is in `requirements.txt`. |
| `tools/blender/tests/test_ship_sh.py`, `test_real_ships.py` | Use the shared gate; no module-level gate of their own | VERIFIED | Both import from `node_gate`; `shutil` imports still used. |
| `tools/blender/ship.sh` | `host_run` shows failing lines with `<run>` and a log pointer | VERIFIED | Lines 75-91; `bash -n` clean (the tests run it). |
| `tools/blender/tests/test_ship_sh.py` `HostStepOutputTest` | Four host-step tests | VERIFIED | 4 tests OK. |
| `tools/blender/README.md` | Tests section documents skip rules and loud mode | VERIFIED | Changed in 28546bb8 (8 lines). |
| `.planning/phases/43-blender-authoring-pipeline/43-REVIEW-DISPOSITION.md` | Four-column ledger, every finding dispositioned | VERIFIED | Eight rows, correct fixed/deferred split, reasons present. |
| `tools/blender/ship_writeback.py`, `deckplan_splice.py`, `export_ship.py`, `hull_profile.py`, `core/ship_fingerprint.py`, `core/ship_scene.py` | Pipeline modules from plans 43-01 to 43-14 | VERIFIED | Unchanged since the prior verification (`git diff --stat 8be48066 HEAD` touches only the eight gap-closure files; no `core/` change). Behaviour re-checked by the suites above. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `test_ship_sh.py` | `node_gate.py` | `from node_gate import NODE, requires_node` | WIRED | Line 33. |
| `test_real_ships.py` | `node_gate.py` | `from node_gate import requires_node` | WIRED | Line 38. |
| `docker-publish.yml` (backend-test) | Node dependencies | `pnpm install --frozen-lockfile` before the authoring step | WIRED | Lines 76-77 precede line 79. Previously NOT_WIRED (CR-01). |
| `docker-publish.yml` env | `node_gate.REQUIRE_ENV` | `JANUS_REQUIRE_NODE: "1"` equal to the gate constant | WIRED | Pinned by `test_ci_workflow.py`. |
| `ship.sh` `host_run` | failure output | filter by exit status, `<run>` substitution, log pointer | WIRED | Lines 80-89. |
| `ship.sh` `prepare_inputs` and `do_export` | `host_run` | the Node, splice snapshot and write-back stage calls | WIRED | Lines 220, 221, 263. |
| `ship.sh` `import`/`check` | `deckplan_to_json.mjs` | `host_run env ... node` | WIRED | Line 220; exercised by `ImportCheckTest`. |

### Data-Flow Trace (Level 4)

Not applicable in the UI sense: this phase produces an offline authoring pipeline, not rendered dynamic data. The data path is YAML to normalised JSON (Node) to `.blend` to `model.glb`, and back to YAML through the splicer. Each stage is exercised by tests on committed fixtures and the four real deckplans.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| CI command on a clean HEAD export, no node_modules (exact CI command, BLENDER missing) | `BLENDER=/nonexistent SECRET_KEY=ci-test-secret-key python3 -m unittest discover -s tools/blender/tests -p "test_*.py"` | `Ran 728 tests in 64.136s`, `OK (skipped=152)`, exit 0 | PASS |
| Loud mode without node_modules | `JANUS_REQUIRE_NODE=1 ... -p "test_ship_sh.py" -k NodeParityTest -k NodeConverterOptionsTest` | `FAILED (failures=14)`, exit 1 | PASS (loud mode fails, as designed) |
| Node tests with node_modules linked, loud mode | `JANUS_REQUIRE_NODE=1 ... -p "test_ship_sh.py"` | `Ran 48 tests ... OK (skipped=14)`, exit 0 (skips are Blender only) | PASS |
| Blender-gated ship.sh import/check end to end | `... -p "test_ship_sh.py" -k ImportCheckTest` against local Blender 5.3 | `Ran 14 tests in 110.367s`, OK, exit 0 | PASS |
| Gate and workflow unit tests | `-p "test_node_gate.py"`, `-p "test_ci_workflow.py"` | 11 OK; 7 OK | PASS |
| Host-step output and ship.sh contract | `-p "test_ship_sh.py" -k HostStepOutputTest -k SourceContractTest -k UsageTest` | `Ran 18 tests`, OK | PASS |
| Pure-Python regression | `-p` for test_writeback, test_splice, test_validate, test_upsert_plan, test_hull_profile, test_janus_ids, test_mesh_outline, test_shapes | all OK | PASS |
| Hull containment check | `python3 tools/blender/hull_profile.py check cronus` | `OK cronus: hull profile fits, 4 engines`, exit 0 | PASS |
| Retired build command | `bash tools/blender/ship.sh build cronus` | exit 2 | PASS |

Note: the Blender-gated suites for `test_blender_import`, `test_blender_reimport`, `test_blender_export`, `test_blender_reshape` and `test_real_ships` were not re-run in this pass. Their code paths do not change in the gap closure (the only `ship.sh` change is in `host_run`, which `ImportCheckTest` exercises). The prior full run (706 tests OK, none skipped, against Blender 5.3) remains the evidence for them.

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) are declared for this phase. Skipped.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `.github/workflows/docker-publish.yml` | 9-10, 19, 44, 88-91 | Prior WR-01 (no timeouts, no token scope) | RESOLVED | Fixed by 43-15. |
| `tools/blender/ship.sh` | 75-91 | Prior WR-02 (failing step lines hidden) | RESOLVED | Fixed by 43-16. |
| `core/ship_scene.py` | 54-74 (`_room_points`) | Unions polygon, circle and rects points; the converter uses one shape per room (WR-03) | WARNING (open, deferred in ledger) | `grid_center` can differ between server and Blender only for a room with more than one shape key; no committed ship has one. Not a goal blocker. Carried from the prior report and the ledger. |
| `tools/blender/deckplan_to_json.mjs` | 101-103, 145 | Rough messages on an empty file or no extent (WR-04) | WARNING (open, deferred in ledger) | Exit is still non-zero; message quality only. Not a goal blocker. |
| `tools/blender/ship_writeback.py`, `deckplan_splice.py` | 104-112, 1208-1238 | Duplicated atomic-write helpers and `model.yaml` reader (IN-01) | INFO (open, deferred) | Maintenance risk only. |
| `tools/blender/ship.sh` | 149 (`commit`) | `ship_writeback.py commit` is still a bare call, so its output is not in the log (IN-02) | INFO (open, deferred) | Log completeness only. The stage call at line 263 now goes through `host_run`, so the ledger note is partly stale for `stage`. |
| `tools/blender/holo_lib.py` | 182-202 | `setup_preview` return value ignored (IN-03) | INFO (open, deferred) | Silent bloom failure in preview only. |
| `tools/blender/ship.sh` | 216 | The text `XXX` appears as the `mktemp` template `XXXXXX` | INFO (not a debt marker) | Required `mktemp` syntax, not a TBD/FIXME/XXX comment. The debt-marker gate does not fire on it. Recorded so it is not re-raised. |
| `46d9c572_L239_0.jpeg`, `tools/blender/renders/cronus*.png` | n/a | Untracked files in the working tree | INFO | Not part of this phase's commits. Not touched by this verification. |

### Human Verification Required

### 1. GUI hand-edit loop on a rotated ship (BLND-01, roadmap success criterion 1)

**Test:** Make a temporary copy of `data/ships/somnus`, run `tools/blender/ship.sh import somnus --ship-dir <tmp>`, open the `ship.blend` in the Blender GUI, check the ship stands rotated as the Phase 38 rule shows it, move a few vertices of a hull outline, add a mesh object and set its custom property `janus_type` to `prop`, move one room slab by hand, stretch one rectangular room's edge into a trapezoid in edit mode. Save, run `ship.sh import somnus --ship-dir <tmp>` again, then `ship.sh export somnus --ship-dir <tmp>`. Read the import output and the YAML diff.

**Expected:** The ship root is rotated and its rooms are not baked; the re-import report lists the hand-moved room by its `janus_id` and resets it to the YAML position, lists no overwrite for the hull outline, and reports a hull conflict only if the YAML hull was also edited; the hull edits and the prop survive the re-import; the export writes `model.glb` containing the edited hull and the prop and no rooms or doors, with the root node rotated once; the stretched room appears in `deckplan.yaml` as a polygon room in the unrotated frame with its comments kept; a second export prints no YAML change; a room moved by hand and exported without a re-import appears as a one-value change in `deckplan.yaml`.

**Why human:** Interactive GUI editing, the look of the rotated scene and the feel of the report cannot be asserted by a test; the scripted tests drive the same code paths with scripted edits. Recorded in 43-10-PLAN.md task 3 `<human-check>` and 43-10-SUMMARY.md "Pending human items"; no verdict recorded.

### 2. First real GitHub Actions run of the docker-publish workflow

**Test:** Push this branch or open a pull request against `main`, then open the `backend-test` job of the "Build and publish Docker image" workflow.

**Expected:** The "Install Node dependencies" step succeeds (`pnpm install --frozen-lockfile` under Node 22). The "Blender authoring tool tests" step is green with no failures and no `node_modules not installed` skip (with `JANUS_REQUIRE_NODE=1` a skip would fail the job). `build-and-push` is no longer blocked on `main`.

**Why human:** No GitHub Actions run is possible from this environment. The local runs used Node 24 with the same package set; the Node 22 CI run is assumption A-G1 in 43-15-PLAN.md and is confirmed only by the first real run.

---

### Gaps Summary

No BLOCKER remains. The prior gap (CR-01: the `backend-test` job ran the Node-gated authoring tests without `node_modules`, so `build-and-push` could not publish from `main`) is closed by plan 43-15. Two layers are in place: CI installs the Node dependencies before the authoring step, and the shared `node_gate.py` skips the Node tests when `node` or the `vite`/`yaml` packages are missing, with `JANUS_REQUIRE_NODE=1` set in CI so a lost install step fails rather than skips. The clean-export CI run exits 0, and the Node tests pass when the dependencies are present.

The prior review warning WR-02 (a failing `ship.sh` host step hides the error line) is closed by plan 43-16. WR-01 (job timeouts and token scope) is closed by plan 43-15. WR-03, WR-04 and IN-01 to IN-03 stay open, deferred in `43-REVIEW-DISPOSITION.md` with reasons; they are warnings and info, not roadmap blockers.

The status is `human_needed`, not `passed`, because two human items remain: the GUI hand-edit loop for BLND-01 (roadmap success criterion 1) and the first real GitHub Actions run of the Node 22 CI path. BLND-01 stays Pending in REQUIREMENTS.md until the UAT check is recorded.

---

_Verified: 2026-12-25T19:03:04Z_
_Verifier: Claude (gsd-verifier)_
