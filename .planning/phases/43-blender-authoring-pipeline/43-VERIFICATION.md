---
phase: 43-blender-authoring-pipeline
verified: 2026-12-25T21:16:52Z
status: passed
score: 10/10 must-haves verified
covered_files: [".github/workflows/docker-publish.yml",".gitignore",".planning/phases/43-blender-authoring-pipeline/43-01-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-01-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-02-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-02-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-03-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-03-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-04-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-04-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-05-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-05-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-06-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-06-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-07-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-07-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-08-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-08-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-09-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-09-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-10-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-10-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-11-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-11-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-12-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-12-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-13-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-13-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-14-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-14-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-15-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-15-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-16-PLAN.md",".planning/phases/43-blender-authoring-pipeline/43-16-SUMMARY.md",".planning/phases/43-blender-authoring-pipeline/43-UAT.md","core/ship_fingerprint.py","core/ship_scene.py","core/tests/fixtures/ship_fingerprint_vectors.json","core/tests/test_model_settings.py","core/tests/test_ship_fingerprint.py","data/ships/cronus/deckplan.yaml","data/ships/cronus/model.yaml","data/ships/somnus/model.yaml","docs/schemas/schema-ships.md","tools/blender/README.md","tools/blender/deckplan_splice.py","tools/blender/deckplan_to_blend.py","tools/blender/deckplan_to_json.mjs","tools/blender/export_ship.py","tools/blender/holo_lib.py","tools/blender/hull_from_profile.py","tools/blender/hull_profile.py","tools/blender/janus_ids.py","tools/blender/master_ops.py","tools/blender/mesh_outline.py","tools/blender/shapes.py","tools/blender/ship.sh","tools/blender/ship_builders.py","tools/blender/ship_validate.py","tools/blender/ship_writeback.py","tools/blender/starter_hull.py","tools/blender/tests/SPIKE_EXIT_CODES.md","tools/blender/tests/__init__.py","tools/blender/tests/blender_harness.py","tools/blender/tests/fixtures/deckplan_reshape.yaml","tools/blender/tests/fixtures/deckplan_rot90.yaml","tools/blender/tests/fixtures/deckplan_two_deck.yaml","tools/blender/tests/fixtures/model_profile.yaml","tools/blender/tests/fixtures/model_profile_small.yaml","tools/blender/tests/fixtures/model_two_deck.yaml","tools/blender/tests/node_gate.py","tools/blender/tests/scene_fixture.py","tools/blender/tests/test_blender_exit_codes.py","tools/blender/tests/test_blender_export.py","tools/blender/tests/test_blender_hull.py","tools/blender/tests/test_blender_import.py","tools/blender/tests/test_blender_reimport.py","tools/blender/tests/test_blender_reshape.py","tools/blender/tests/test_ci_workflow.py","tools/blender/tests/test_hull_profile.py","tools/blender/tests/test_janus_ids.py","tools/blender/tests/test_mesh_outline.py","tools/blender/tests/test_node_gate.py","tools/blender/tests/test_real_ships.py","tools/blender/tests/test_shapes.py","tools/blender/tests/test_ship_sh.py","tools/blender/tests/test_splice.py","tools/blender/tests/test_splice_reshape.py","tools/blender/tests/test_upsert_plan.py","tools/blender/tests/test_validate.py","tools/blender/tests/test_writeback.py","tools/blender/upsert_plan.py"]
covered_digest: "v4:sha256:53c73bf2f23f2388a2fbdc48536393fd33a5abe53d3f5e6cf33d233192a1a178"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 9/10
  gaps_closed:
    - "Human verification 1 (GUI hand-edit loop on a rotated ship, BLND-01, roadmap SC1): recorded pass in 43-UAT.md"
    - "Human verification 2 (first real GitHub Actions run of docker-publish, Node 22, JANUS_REQUIRE_NODE=1): recorded pass in 43-UAT.md"
    - "CI-like harness failure (ac48f56e): to_native raised FileNotFoundError when wslpath was absent and BLENDER ended in .exe; now returns the path unchanged and is pinned by test_to_native_without_wslpath_returns_the_path_unchanged"
  gaps_remaining: []
  regressions: []
deferred:
  - truth: "Committed model.glb files for the real ships match the new pipeline output"
    addressed_in: "Phase 44"
    evidence: "Phase 44 goal: 'A ship with a Blender-built model shows its hull, props and outlines in the 3D view while rooms, doors and fog still come from the YAML; the GM is warned when the model is out of date'; deferred-items.md and 43-13 record that the committed model.glb files are not regenerated in Phase 43 (A21) and that Phase 44 regenerates them"
---

# Phase 43: Blender Authoring Pipeline Verification Report

**Phase Goal:** A GM can build a detailed ship in Blender from a deckplan: import it into a `ship.blend`, shape the hull by hand, re-import after YAML changes without losing that work, and export a `model.glb` with the geometry written back into `deckplan.yaml`.
**Verified:** 2026-12-25T21:16:52Z
**Status:** passed
**Re-verification:** Yes, after the CI harness fix (ac48f56e) and recorded human verification (43-UAT.md)

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1 | SC1: import, hand-edit hull and place an object, change YAML, re-import; YAML change appears and hand edits survive | VERIFIED (human UAT pass + automated) | 43-UAT.md test 1 `result: pass`. Operator-reported observations for that run (from the verification request): a rotated copy of somnus was hand-edited in the Blender GUI, the hull edit was written back to `deckplan.yaml`, the exported glb contains hull, engines and prop with no rooms or doors, and a second export left the YAML unchanged. Automated support: `ImportCheckTest` (14 tests, `ship.sh import`/`check` end to end) passed against Blender 5.3 in the prior pass after 43-16; `test_blender_import.py` and `test_blender_reimport.py` (hull outline survives re-import, YAML wins for rooms and doors, overwrite report) passed in the prior full Blender run; neither file changed since. |
| 2 | SC2: export writes model.glb and room/door/hull geometry to deckplan.yaml; diff shows only geometry values; second export with no edits yields no diff | VERIFIED | `test_splice.py`, `test_splice_reshape.py`, `test_upsert_plan.py` pass in the pure run this pass (729 tests OK). `test_blender_export.py`, `test_real_ships.py` (no-edit splice, anchors absent from cronus) carried from the prior full Blender run; `deckplan_splice.py` and `export_ship.py` unchanged since. UAT item 1 confirms the second export is unchanged. |
| 3 | SC3: a Blender build with validation errors exits non-zero with a clear message and writes neither model.glb nor YAML | VERIFIED | `test_writeback.py` passes (refusal leaves the work dir empty and YAML bytes unchanged; each error on its own stderr line). Refusal exit `holo_lib.REFUSAL_EXIT = 3` matches the SPIKE_EXIT_CODES.md record (`test_refusal_exit_matches_the_spike` OK, live). Host-step failures show the refusal lines (43-16, `HostStepOutputTest` OK). |
| 4 | GEN-03 / D-07 / D-08: a too-small hull_profile is refused; cronus passes the containment check; engines unified by kind; nacelles refused | VERIFIED | Re-run this pass: `python3 tools/blender/hull_profile.py check cronus` printed `OK cronus: hull profile fits, 4 engines`, exit 0. `test_hull_profile.py` OK in the 729-test run. |
| 5 | D-01 / D-05: Blender never creates rooms or doors; YAML wins for rooms and doors on re-import; hull and props are never rebuilt | VERIFIED | `test_upsert_plan.py` passes this pass. `test_blender_reimport.py` from the prior full Blender run (path unchanged). |
| 6 | D-08: the ship root carries the rotation once; an unedited rotated ship exports its YAML unchanged | VERIFIED | Carried from the prior full Blender run (`test_blender_reshape.py` rotated-ship export, `test_real_ships.py` somnus round trip, `test_real_ships.py:315`). No rotation code changed since; UAT item 1 exercised the rotated somnus copy. |
| 7 | D-06 / D-09 / T-43-18: every Blender call carries `--python-exit-code 1` and `--disable-autoexec`; the exit-code behaviour is pinned by a committed spike | VERIFIED | Live Blender 5.3 run of `test_blender_exit_codes.py` this pass: 18 tests OK, exit 0, including all six `SpikeScenarioTest` cases and `AutoRunProofTest`. `UsageTest` and `SourceContractTest` pass in the pure run. |
| 8 | Plan 43-10 truth: the Python test folder runs in CI on every push and PR without Blender, and the pipeline stays green (prior CR-01 closed; ac48f56e fixes the missing-wslpath CI case) | VERIFIED | Pure CI command re-run this pass with `BLENDER=/nonexistent/blender.exe SECRET_KEY=ci-test-secret-key python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: `Ran 729 tests in 79.852s`, `OK (skipped=141)`, exit 0 (node_modules present here; vite and yaml installed). With no `wslpath` on PATH (`env -i PATH=<dir with only python3>`): the new harness passes `Ran 18 tests ... OK (skipped=7)`, exit 0. Real GitHub Actions run on Node 22 recorded as pass in 43-UAT.md test 2 (backend-test and typecheck green, JANUS_REQUIRE_NODE=1). |
| 9 | The master `ship.blend` (and `.blend1`) is git-ignored and no `.blend` or `.glb` is newly tracked by this phase | VERIFIED | `git check-ignore -v data/ships/cronus/ship.blend` names `.gitignore:225`. `git ls-files` shows only the four pre-existing committed `model.glb` files (cronus, demeter, patrol_gunboat, somnus). |
| 10 | Retired `ship.sh build` is gone from the command surface and repo docs; README documents import, check, export | VERIFIED | `bash tools/blender/ship.sh build cronus` exits 2. Usage lists import, check, export. `tools/blender/README.md` documents the three commands. Repo-wide search outside `.planning` finds one occurrence: a deliberate negative probe string in `core/tests/test_model_settings.py:323`, which is not a usage. The runbook and `holo_lib.py` docstring references listed in deferred-items.md are gone. |

**Score:** 10/10 truths verified (no truth FAILED; no truth PRESENT_BEHAVIOR_UNVERIFIED; both prior human items resolved in 43-UAT.md)

### Gap-Closure Must-Haves (plans 43-15 and 43-16, re-checked)

| Must-have | Status | Evidence |
| --------- | ------ | -------- |
| 43-15 T1: CI-like copy with no `node_modules` exits 0; Node tests skip with a reason naming node_modules | VERIFIED | Prior pass: `Ran 728 tests ... OK (skipped=152)` on a clean `git archive HEAD` copy, 25 skips name `node_modules not installed`. Not re-run this pass (no code change to `node_gate.py` or the Node-gated files since). |
| 43-15 T2: with Node dependencies installed, the Node tests run and pass (none skipped for Node) | VERIFIED | This pass: full pure run with node_modules present, `OK (skipped=141)`; Blender-only skips. Prior pass: loud mode `Ran 48 tests ... OK (skipped=14)`. |
| 43-15 T3: one shared gate module; `JANUS_REQUIRE_NODE=1` turns the skip into a run | VERIFIED | `tools/blender/tests/node_gate.py` present and imported by `test_ship_sh.py` and `test_real_ships.py`; `test_node_gate.py` 11 tests OK (within the 729 run). Prior pass: loud mode without deps gives failures (exit 1). |
| 43-15 T4: `backend-test` installs pnpm, Node 22 and `pnpm install --frozen-lockfile` before the authoring step, sets `JANUS_REQUIRE_NODE=1`; `build-and-push` still needs both test jobs | VERIFIED | `.github/workflows/docker-publish.yml` line 34 and 77 (`pnpm install --frozen-lockfile`), line 81 (`JANUS_REQUIRE_NODE: "1"`), line 86 (`needs: [typecheck, backend-test]`). Real Node 22 run recorded as pass (UAT test 2). |
| 43-15 T5: every job has `timeout-minutes`; workflow token `contents: read`; only `build-and-push` adds `packages: write` | VERIFIED | Lines 9-10 (`permissions: contents: read`), 19 and 44 (`timeout-minutes: 15`), 88 (`timeout-minutes: 20`), 89-91 (`packages: write` only in `build-and-push`). |
| 43-15 T6: a pure test pins the workflow shape | VERIFIED | `test_ci_workflow.py` OK in the 729 run. |
| 43-16 T1: failing host step shows every line with the run directory as `<run>` and one log pointer line | VERIFIED | `ship.sh` `host_run` lines 75-91 (read this pass); `HostStepOutputTest` OK in the 729 run. |
| 43-16 T2: a succeeding step still hides lines that only announce a temporary file | VERIFIED | `grep -vF "$run_dir"` on the success path (ship.sh line 83); covered by `HostStepOutputTest`. |
| 43-16 T3: literal replacement; `&`, `#`, spaces in `--work-dir` | VERIFIED | `${line//"$run_dir"/<run>}` (quoted pattern, no sed, no eval), ship.sh line 85. |
| 43-16 T4: full output still appended to the log with real paths; the command's own exit status returned | VERIFIED | `cat "$log.part" >>"$log"` (ship.sh line 78), `return "$status"` (line 90). |
| 43-16 T5: disposition ledger; CR-01, WR-01, WR-02 fixed; WR-03, WR-04, IN-01 to IN-03 deferred with reasons | VERIFIED | `43-REVIEW-DISPOSITION.md` present (unchanged in this pass). Open items remain deferred, see Anti-Patterns. |

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
| ----------- | ------------ | ----------- | ------ | -------- |
| BLND-01 | 43-01, 43-07, 43-09, 43-10, 43-12, 43-13, 43-15 | Import a deckplan into a `ship.blend`; re-import without losing hand-edited hull or props | SATISFIED | Truth 1. Human GUI hand-edit loop on a rotated ship recorded as pass in 43-UAT.md test 1, backed by the automated import, re-import and export paths. REQUIREMENTS.md still shows this row as Pending (line 58 checkbox and line 138 traceability); the orchestrator should tick it. This verifier does not edit REQUIREMENTS.md. |
| BLND-02 | 43-01, 43-03, 43-04, 43-06, 43-09, 43-10, 43-14, 43-15 | Export writes model.glb and room/door/hull geometry back into `deckplan.yaml`, leaving names, descriptions, POIs and comments untouched | SATISFIED | Truth 2. REQUIREMENTS.md shows Complete. |
| BLND-05 | 43-01, 43-03, 43-06, 43-09, 43-11, 43-13, 43-15, 43-16 | A Blender build with validation errors fails loudly instead of producing a broken model | SATISFIED | Truths 3 and 7. REQUIREMENTS.md shows Complete. |
| GEN-03 | 43-02, 43-05, 43-08, 43-10, 43-15 | hull_profile in model.yaml gets a hard-surface hull and nacelles built by the Blender pipeline | SATISFIED | Truth 4. REQUIREMENTS.md shows Complete. |

All four phase requirement IDs (BLND-01, BLND-02, BLND-05, GEN-03) are declared in PLAN frontmatter and appear in the REQUIREMENTS.md Phase 43 traceability rows. BLND-03 and BLND-04 map to Phase 44 and are out of scope here. No ID is orphaned.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `.github/workflows/docker-publish.yml` | Node install in backend-test; loud mode; timeouts; read-only token | VERIFIED | Lines as in the 43-15 table above. |
| `tools/blender/tests/blender_harness.py` | `to_native` tolerates a missing `wslpath` | VERIFIED | Lines 23-33: `try/except OSError` around the `wslpath` call, returns the path unchanged. Reproduced both ways (see Behavioral Spot-Checks). |
| `tools/blender/tests/test_blender_exit_codes.py` | Pins the missing-wslpath behaviour | VERIFIED | `test_to_native_without_wslpath_returns_the_path_unchanged` (mocked `subprocess.run` raising FileNotFoundError) passes; fails against the pre-fix harness. |
| `tools/blender/tests/node_gate.py` | Shared Node skip gate | VERIFIED | Imported by `test_ship_sh.py` and `test_real_ships.py`. |
| `tools/blender/ship.sh` | `host_run` shows failing lines with `<run>` and a log pointer | VERIFIED | Lines 75-91; `bash -n` clean. |
| `tools/blender/README.md` | Documents import, check, export; Tests section documents skip rules and loud mode | VERIFIED | Lines 4-41. |
| `.planning/phases/43-blender-authoring-pipeline/43-REVIEW-DISPOSITION.md` | Four-column ledger, every finding dispositioned | VERIFIED | Unchanged in this pass. |
| Pipeline modules (`ship_writeback.py`, `deckplan_splice.py`, `export_ship.py`, `hull_profile.py`, `core/ship_fingerprint.py`, `core/ship_scene.py`) | Built in plans 43-01 to 43-14 | VERIFIED | Not changed since the prior verification (the only non-planning changes since 8be48066 are the gap-closure files and `blender_harness.py`/`test_blender_exit_codes.py` in ac48f56e). Behaviour exercised by the suites above. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `test_ship_sh.py` | `node_gate.py` | `from node_gate import NODE, requires_node` | WIRED | |
| `test_real_ships.py` | `node_gate.py` | `from node_gate import requires_node` | WIRED | |
| `docker-publish.yml` (backend-test) | Node dependencies | `pnpm install --frozen-lockfile` before the authoring step | WIRED | Lines 77 before the authoring step; real run passed (UAT test 2). |
| `docker-publish.yml` env | `node_gate.REQUIRE_ENV` | `JANUS_REQUIRE_NODE: "1"` | WIRED | Pinned by `test_ci_workflow.py`. |
| `blender_harness.to_native` | `wslpath` | `subprocess.run` inside `try/except OSError` | WIRED | Falls back to the unchanged path when `wslpath` is absent; the rest of `blender_cmd` is unaffected. |
| `ship.sh` `host_run` | failure output | filter by exit status, `<run>` substitution, log pointer | WIRED | Lines 80-89. |
| `ship.sh` `prepare_inputs` and `do_export` | `host_run` | Node, splice snapshot and write-back stage calls | WIRED | Lines 220, 221, 263. |
| `ship.sh` `import`/`check` | `deckplan_to_json.mjs` | `host_run env ... node` | WIRED | Line 220; exercised by `ImportCheckTest`. |

### Data-Flow Trace (Level 4)

Not applicable in the UI sense: this phase produces an offline authoring pipeline, not rendered dynamic data. The data path is YAML to normalised JSON (Node) to `.blend` to `model.glb`, and back to YAML through the splicer. Each stage is exercised by tests on committed fixtures and the four real deckplans, and by the human GUI loop recorded in 43-UAT.md.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| CI-equivalent pure suite (Blender absent, `.exe` default path) | `BLENDER=/nonexistent/blender.exe SECRET_KEY=ci-test-secret-key python3 -m unittest discover -s tools/blender/tests -p "test_*.py"` | `Ran 729 tests in 79.852s`, `OK (skipped=141)`, exit 0 | PASS |
| Requested CI-like invocation of the exit-code suite | `BLENDER=/nonexistent/blender.exe ... -p "test_blender_exit_codes.py" -v` | `Ran 18 tests`, `OK (skipped=7)` (7 Blender-gated skips), exit 0 | PASS |
| Missing `wslpath` for real (PATH holds only the Python interpreter), fixed harness | `env -i PATH=<dir with only python3> BLENDER=/nonexistent/blender.exe ... -p "test_blender_exit_codes.py"` | `Ran 18 tests`, `OK (skipped=7)`, exit 0 | PASS |
| Same condition, pre-fix harness (`ac48f56e^`) in a scratch copy | identical command against `blender_harness.py` from `ac48f56e^` | `FAILED (errors=6)`: the four `CommandLineTest` cases the commit names, the new `test_to_native_without_wslpath_returns_the_path_unchanged`, and one scratch-copy path error (`holo_lib.py` not copied; not a product defect). Confirms the regression test catches the bug | PASS (regression reproduced, then fixed) |
| Live Blender exit-code suite on this WSL host (Blender 5.3 at `/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe`) | `BLENDER="<that path>" ... -p "test_blender_exit_codes.py" -v` | `Ran 18 tests in 26.135s`, `OK`, exit 0; all six `SpikeScenarioTest` and `AutoRunProofTest` ran (not skipped) | PASS |
| Hull containment check | `python3 tools/blender/hull_profile.py check cronus` | `OK cronus: hull profile fits, 4 engines`, exit 0 | PASS |
| Retired build command | `bash tools/blender/ship.sh build cronus` | exit 2 | PASS |
| Ignore rule for the master | `git check-ignore -v data/ships/cronus/ship.blend` | `.gitignore:225` | PASS |

Note: the Blender-gated suites `test_blender_import`, `test_blender_reimport`, `test_blender_export`, `test_blender_reshape`, `test_real_ships` and `ImportCheckTest` were not re-run in this pass. Their code paths do not change in this round: the only change is `to_native`, which behaves identically when `wslpath` exists (verified live on this host). The prior full Blender run (706 tests OK, none skipped, against Blender 5.3) and the prior `ImportCheckTest` run remain the evidence for them, and UAT test 1 exercised the same import/export paths by hand.

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) are declared for this phase. Skipped.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `.github/workflows/docker-publish.yml` | 9-10, 19, 44, 88-91 | Prior WR-01 (no timeouts, no token scope) | RESOLVED | Fixed by 43-15. |
| `tools/blender/ship.sh` | 75-91 | Prior WR-02 (failing step lines hidden) | RESOLVED | Fixed by 43-16. |
| `tools/blender/tests/blender_harness.py` | 23-33 | Prior CI-only failure (`wslpath` absent, `.exe` default) | RESOLVED | Fixed by ac48f56e; pinned by a test that fails on the old code. |
| `core/ship_scene.py` | 54-74 (`_room_points`) | Unions polygon, circle and rects points; the converter uses one shape per room (WR-03) | WARNING (open, deferred in ledger) | `grid_center` can differ between server and Blender only for a room with more than one shape key; no committed ship has one. Not a goal blocker. |
| `tools/blender/deckplan_to_json.mjs` | 101-103, 145 | Rough messages on an empty file or no extent (WR-04) | WARNING (open, deferred in ledger) | Exit is still non-zero; message quality only. Not a goal blocker. |
| `tools/blender/ship_writeback.py`, `deckplan_splice.py` | 104-112, 1208-1238 | Duplicated atomic-write helpers and `model.yaml` reader (IN-01) | INFO (open, deferred) | Maintenance risk only. |
| `tools/blender/ship.sh` | 149 (`commit`) | `ship_writeback.py commit` is still a bare call, so its output is not in the log (IN-02) | INFO (open, deferred) | Log completeness only. |
| `tools/blender/holo_lib.py` | 182-202 | `setup_preview` return value ignored (IN-03) | INFO (open, deferred) | Silent bloom failure in preview only. |
| `tools/blender/ship.sh` | 216 | The text `XXX` appears as the `mktemp` template `XXXXXX` | INFO (not a debt marker) | Required `mktemp` syntax, not a TBD/FIXME/XXX comment. The debt-marker gate does not fire on it. Re-scanned this pass across all covered implementation files: this is the only match. |
| `data/ships/*` (deployed copies) | n/a | A live `deckplan.yaml` on icarium may still carry YAML anchors; the splicer refuses them (deferred-items.md, 43-10 note) | INFO (operational) | The committed cronus file is clean (no anchors or aliases). A GM copying a live file must write the aliases out first; the README refusal table covers the message. |
| `46d9c572_L239_0.jpeg`, `tools/blender/renders/cronus*.png` | n/a | Untracked files in the working tree | INFO | Not part of this phase's commits. Not touched by this verification. |

### Human Verification (resolved)

Both items from the prior report are recorded as **pass** in `43-UAT.md` (status: complete, passed 2, issues 0, pending 0):

1. **GUI hand-edit loop on a rotated ship (BLND-01, roadmap SC1)** — pass. Reported run: rotated copy of somnus, hull edit written back to `deckplan.yaml`, glb contains hull, engines and prop with no rooms or doors, second export unchanged. Note: `43-UAT.md` records only the verdict and points to the expected-behaviour list in the prior report; the observation details above come from the verification request, not from the UAT file itself.
2. **First real GitHub Actions run of docker-publish (Node 22, JANUS_REQUIRE_NODE=1)** — pass. PR #3: backend-test and typecheck green, no node_modules skip, build-and-push no longer blocked.

No human verification items remain, so the status is `passed`.

### Gaps Summary

No BLOCKER and no WARNING-level must-have gap remains. The previous human_needed status came only from the two human items, which are now recorded as pass. The CI harness regression introduced at the start of this round (`wslpath` absent on a non-WSL runner) is fixed in ac48f56e, pinned by a test that fails on the old code, and confirmed with a real no-`wslpath` run. Open review findings WR-03, WR-04 and IN-01 to IN-03 remain deferred in `43-REVIEW-DISPOSITION.md`; they are not roadmap blockers.

Follow-up for the orchestrator (not done here, no commit made): tick BLND-01 in `.planning/REQUIREMENTS.md` (line 58 checkbox, line 138 traceability row now Complete).

---

_Verified: 2026-12-25T21:16:52Z_
_Verifier: Claude (gsd-verifier)_
