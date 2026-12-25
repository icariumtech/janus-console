---
phase: 43-blender-authoring-pipeline
reviewed: 2026-12-24T00:00:00Z
depth: quick
files_reviewed: 22
files_reviewed_list:
  - core/ship_fingerprint.py
  - core/ship_scene.py
  - tools/blender/deckplan_splice.py
  - tools/blender/deckplan_to_blend.py
  - tools/blender/deckplan_to_json.mjs
  - tools/blender/export_ship.py
  - tools/blender/holo_lib.py
  - tools/blender/hull_from_profile.py
  - tools/blender/hull_profile.py
  - tools/blender/janus_ids.py
  - tools/blender/master_ops.py
  - tools/blender/mesh_outline.py
  - tools/blender/shapes.py
  - tools/blender/ship.sh
  - tools/blender/ship_builders.py
  - tools/blender/ship_validate.py
  - tools/blender/ship_writeback.py
  - tools/blender/starter_hull.py
  - tools/blender/upsert_plan.py
  - tools/blender/tests/blender_harness.py
  - .gitignore
  - .github/workflows/docker-publish.yml
findings:
  critical: 1
  warning: 4
  info: 3
  total: 8
status: issues_found
---

# Phase 43: Code Review Report

**Reviewed:** 2026-12-24
**Depth:** quick
**Files Reviewed:** 22
**Status:** issues_found

## Summary

Quick depth: pattern scans over all 22 files, plus targeted reads of `ship.sh`, `ship_writeback.py` (stage, commit and replace path), `deckplan_to_blend.py` and `export_ship.py` (save and export paths), `core/ship_scene.py`, `core/ship_fingerprint.py`, `deckplan_to_json.mjs`, the test harness, `.gitignore` and the workflow. The large geometry modules (`deckplan_splice.py`, `hull_profile.py`, `shapes.py`, `ship_builders.py` and similar) got pattern scans only, not a line-by-line read.

The pattern scans found no hardcoded secrets, no `eval`/`exec`/`shell=True`, no unsafe `yaml.load` (every read is `safe_load`) and no empty catch blocks. The only subprocess use is in the test harness and has fixed argument lists. The write-back path (`ship_writeback.commit`) is careful: it checks every input before the first replace and writes through fsynced temp files and `os.replace`. The slug is validated in bash, Node and Python before any path is built.

The main problem is in the CI wiring added by this phase. The new "Blender authoring tool tests" step runs tests that need Node dependencies the job never installs, so it should fail on the next push or pull request.

## Critical Issues

### CR-01: New CI step runs Node-dependent tests in a job that never installs node_modules

**File:** `.github/workflows/docker-publish.yml:61-62`
**Issue:** The `backend-test` job runs `python -m unittest discover -s tools/blender/tests -p "test_*.py"`. It has no `pnpm install` and no Node setup. The tests `NodeConverterOptionsTest` and the parity class (`tools/blender/tests/test_ship_sh.py:227` and `:452`), and the `requires_node` cases in `test_real_ships.py`, are gated only by `shutil.which('node')`. That check is true on `ubuntu-latest` because Node is preinstalled.

`deckplan_to_json.mjs` has static `import { parse } from 'yaml'` and `import { createServer } from 'vite'`. Without `node_modules` the process dies with `ERR_MODULE_NOT_FOUND` and exit code 1 before argument parsing. I reproduced this by running a copy of the script outside the repo: exit 1, "Cannot find package 'yaml'".

`NodeConverterOptionsTest` asserts exit code 2 for a bad slug and for a missing option value. It would get 1, and the parity tests would error. The `backend-test` job fails, and `build-and-push` depends on it (`needs: [typecheck, backend-test]`), so publishing the image on `main` is blocked. The test files advertise that they skip cleanly, but only "node not installed" and "Blender not installed" are handled.

**Fix:** Make the skip condition check for the dependencies, or install them in the job. Both are cheap:
```python
# tests: skip unless the Node deps resolve
NODE = shutil.which('node')
_DEPS = os.path.isdir(os.path.join(REPO_ROOT, 'node_modules', 'vite'))
requires_node = unittest.skipUnless(NODE and _DEPS, 'node or node_modules not installed')
```
or, in the workflow, add `pnpm/action-setup`, `actions/setup-node` and `pnpm install --frozen-lockfile` before the Blender authoring test step. Run the tests in the `typecheck` job, which already has them.

## Warnings

### WR-01: Workflow jobs have no timeout-minutes and no explicit permissions

**File:** `.github/workflows/docker-publish.yml:14,38,64`
**Issue:** None of the three jobs sets `timeout-minutes`. The new discover step runs subprocess tests with 300 to 900 second timeouts (`blender_harness.py:51`, `test_ship_sh.py:100`), so a hang can burn up to the 6 hour default. `typecheck` and `backend-test` also set no `permissions:`, so they get the repository default token scope, which can include write access, on `pull_request` runs. Only `build-and-push` restricts it.
**Fix:** Add `timeout-minutes: 15` to each job. Add `permissions: contents: read` at the workflow level and keep the existing `packages: write` override on `build-and-push`.

### WR-02: host_run drops every error line that contains the run directory path

**File:** `tools/blender/ship.sh:76`
**Issue:** The comment says a line "that only names this run's temporary directory is left out". `grep -vF "$run_dir"` removes any line that contains the path. The Node and Python host steps get `--out`/`--work-dir` pointing into `$run_dir`, so errors such as `error: [Errno 2] No such file or directory: '<run_dir>/<slug>.owned.json'` or `OSError ... <run_dir>/...` are removed from the terminal. Under `set -e` the script then exits non-zero with nothing shown. The full text is still in the log, but the terminal gives no hint of that.
**Fix:** Filter only the line that is exactly the output path, or substitute the path rather than deleting the line:
```bash
{ if [[ -n "$run_dir" ]]; then sed "s#$run_dir#<run>#g" "$log.part"; else cat "$log.part"; fi; } | tail -n 40 >&2 || true
```
(Escape `#` in the path, or use a different delimiter.) Also print `see $log` on a non-zero status.

### WR-03: Server grid centre does not follow the Node converter's room shape precedence

**File:** `core/ship_scene.py:54-74`
**Issue:** The module docstring says `compute_grid_center` mirrors the bounds in `deckplan_to_json.mjs`, and the model is centred on the converter's bounds. The converter and `ship_fingerprint._room` pick one shape per room (polygon, else circle, else rects). `_room_points` adds the points of every shape a room carries. A room that has, for example, both `polygon` and `rects`, or a `circle` and `rects`, extends the server's bounds with points the Blender model never contains. The `grid_center` sent to the viewer then differs from the Blender `grid_center`, which shifts the model against the 2D plan. It only shows up on data that carries two shape keys, but nothing validates against that.
**Fix:** Apply the same precedence in `_room_points`:
```python
polygon = room.get('polygon')
if polygon:
    yield from _points(polygon)
elif room.get('circle'):
    ...circle handling...
elif room.get('rects'):
    ...rects handling...
```
Add a test with a mixed-shape room next to the golden vectors.

### WR-04: deckplan_to_json.mjs fails with a raw stack trace or emits null bounds on odd input

**File:** `tools/blender/deckplan_to_json.mjs:101-103,145`
**Issue:**
- `parse()` of an empty file returns `null`, so `plan.decks` throws a `TypeError`. A plan with no `decks` list fails in `validateDoorStructure(plan.decks)` or `[...plan.decks]` the same way. The user gets a Node stack trace, not an `ERROR ...` line and exit 1 as the header promises.
- A plan with no extent points (no rooms or hulls) gives `Math.min()` of nothing, which is `Infinity`. `JSON.stringify` writes that as `null`, so `bounds` is all `null` and the failure moves into the Blender script.
- `Math.min(...xs)` spreads the whole array as call arguments, which breaks with a stack overflow on a very large plan.

**Fix:** Validate `plan` and `plan.decks` right after parsing and exit 1 with a message. Refuse an empty `xs`. Compute the bounds with a loop or `reduce`.

## Info

### IN-01: Duplicated atomic-write helpers and a weaker second reader of model.yaml

**File:** `tools/blender/ship_writeback.py:104-112,422-448` and `tools/blender/deckplan_splice.py:1208-1238`
**Issue:** `_umask`, the fsynced mkstemp-plus-chmod-plus-replace routine and the unlink-on-failure cleanup are written twice (`write_atomic` in the splice module, `_temp_sibling`/`_umask`/`_remove` in the write-back module). `_deck_spacing` re-implements the `model.yaml` read that `ship_fingerprint.fingerprint_ship_dir` does, but it tolerates a non-mapping file where the fingerprint code raises `FingerprintError`. The two can disagree on which input they accept, and the write-back module needs the two fingerprints to agree.
**Fix:** Have `_temp_sibling` reuse one shared helper. Expose a `read_deck_spacing(ship_dir)` from `core/ship_fingerprint.py` and use it in both places.

### IN-02: export stage and commit output is not written to the log file

**File:** `tools/blender/ship.sh:133,137` (header claim at `:26`)
**Issue:** The header says every call writes to `<work-dir>/<slug>.log`. In `do_export`, `ship_writeback.py stage` and `commit` run as bare `python3` calls, while the same steps in `do_check` go through `host_run`. A refused export shows its errors only on the terminal and leaves nothing in the log.
**Fix:** Use `host_run python3 ...` in `do_export` too. `run_dir` is empty there, which `host_run` already handles.

### IN-03: Preview bloom setup reports its outcome as a string, and its callers do not branch on it

**File:** `tools/blender/holo_lib.py:182-202`, `tools/blender/export_ship.py:309`
**Issue:** `setup_preview` returns `'ok'` or `repr(exception)`. The caller stores it in the report under `bloom` and nothing checks it. A version-skew failure is therefore silent unless someone reads the JSON. The inner `try/except Exception` around `gl.inputs['Type']` also leaves a node group half built when it fails. The broad catch is commented, which is acceptable for a preview-only path. A `SHIP_WARN` line from the caller would surface it.
**Fix:** Print `SHIP_WARN bloom unavailable: ...` when the result is not `'ok'`.

---

_Reviewed: 2026-12-24_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
