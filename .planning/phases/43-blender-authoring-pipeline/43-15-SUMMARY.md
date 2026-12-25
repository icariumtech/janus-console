---
phase: 43-blender-authoring-pipeline
plan: 15
subsystem: testing
tags: [ci, github-actions, unittest, node, pnpm, gap-closure]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: plan 43-10 CI truth (the authoring tests run in CI without Blender), plan 43-13 Node converter and ship.sh tests
provides:
  - node_gate.py shared Node skip gate (node on PATH plus vite and yaml resolvable, JANUS_REQUIRE_NODE=1 loud mode)
  - backend-test CI job installs pnpm, Node 22 and the frozen-lockfile dependencies before the authoring tests
  - workflow timeouts on all three jobs and a read-only default token
  - test_ci_workflow.py pinning the workflow shape
affects: [43-verification, ci, build-and-push]

actuals:
  tokens: 4800
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Tool-gated tests decide their skip in one shared module, with an env switch that turns the skip into a run in CI"
    - "A pure PyYAML test pins a workflow file's shape"

key-files:
  created:
    - tools/blender/tests/node_gate.py
    - tools/blender/tests/test_node_gate.py
    - tools/blender/tests/test_ci_workflow.py
  modified:
    - tools/blender/tests/test_ship_sh.py
    - tools/blender/tests/test_real_ships.py
    - .github/workflows/docker-publish.yml
    - tools/blender/README.md

key-decisions:
  - "Both layers of CR-01 fixed: CI installs the Node dependencies (real coverage) and the gate skips when node_modules is missing (clone without pnpm install)"
  - "JANUS_REQUIRE_NODE=1 in CI makes the gate never skip, so a lost install step fails the job instead of going green"
  - "Gate treats node_modules/vite/package.json and node_modules/yaml/package.json as the proof that pnpm install ran (the two static imports of deckplan_to_json.mjs)"
  - "WR-01 folded in: timeout-minutes 15/15/20 and workflow-level permissions contents: read; build-and-push keeps packages: write"

patterns-established:
  - "node_gate.skip_reason(node, repo_root, environ) takes explicit arguments so tests never depend on the real environment"

requirements-completed: [BLND-02, BLND-05, GEN-03]

status: complete
commits: 2
plan_head_before: d94311f8db814296de36be2b7d1343355f6b9e9b
plan_head_after: 28546bb83cda570d1ef4e5973295c992735cbedf
duration: 20min
completed: 2026-12-25
---

# Phase 43 Plan 15: CI gap closure (CR-01, WR-01) Summary

**The `backend-test` CI job now installs the Node dependencies and runs the Node converter tests loudly, and a clone without `node_modules` skips them with a reason instead of failing with ERR_MODULE_NOT_FOUND, so `build-and-push` is no longer blocked.**

## Accomplishments

- Reproduced the gap: on a CI-like copy with no `node_modules`, the Node-dependent tests in `test_ship_sh.py` failed (baseline recorded by the plan: 14 failures). After task 1 the same copy runs green and the Node tests skip with `node_modules not installed (missing: vite, yaml; run pnpm install)`.
- Task 1 (tracer): added `node_gate.py` and wired `test_ship_sh.py` and `test_real_ships.py` to it. `test_node_gate.py` has 11 tests (gate precedence, missing package, package directory without manifest, pnpm-style symlink, loud mode on and off, and the source contract that neither test file keeps its own gate).
- Task 2: `backend-test` gets Setup pnpm, Setup Node 22 and `pnpm install --frozen-lockfile` before the authoring step, and that step sets `JANUS_REQUIRE_NODE: "1"`. `test_ci_workflow.py` (7 tests) pins install order, loud mode name equal to `node_gate.REQUIRE_ENV`, timeouts, token scope and `needs`/`if` of `build-and-push`.
- WR-01: `timeout-minutes` 15 (`typecheck`), 15 (`backend-test`), 20 (`build-and-push`); workflow `permissions: contents: read`; only `build-and-push` adds `packages: write`.
- README Tests section explains the skip rules and the loud mode.

## Verification

- `test_node_gate.py`: 11 tests OK. `test_ci_workflow.py`: 7 tests OK.
- CI-like copy (every non-ignored file minus `.planning`, `textures`, `.claude`; no `node_modules`; `BLENDER=/nonexistent`), whole folder with the exact CI command: `Ran 724 tests ... OK (skipped=...)`, exit 0.
- Same kind of copy with `node_modules` symlinked in and `JANUS_REQUIRE_NODE=1`, `test_ship_sh.py`: `Ran 44 tests ... OK (skipped=14)`; the 14 skips are Blender gates and none names node.
- Not run: the optional local full run with Blender 5.3 (about 20 minutes). The first real GitHub Actions run (Node 22, assumption A-G1) is the remaining confirmation.

## Requirements

- BLND-02, BLND-05 and GEN-03 are listed because this plan restores the CI gate plan 43-10 set for them.
- BLND-01 is carried, not advanced, and stays pending until the GUI hand-edit human check is confirmed in the phase UAT. It is not marked complete in REQUIREMENTS.md on the strength of this plan.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

None. Mitigations for T-43-44 (read-only token), T-43-45 (timeouts), T-43-46 (frozen lockfile) and T-43-47 (loud mode pinned by test) are in place; no package was added (T-43-SC accepted).

## Self-Check: PASSED

- FOUND: tools/blender/tests/node_gate.py, test_node_gate.py, test_ci_workflow.py
- FOUND commits: 4ecaabf9 (task 1), 28546bb8 (task 2)
