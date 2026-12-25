---
phase: 43
review: 43-REVIEW.md
---

# Review disposition

| ID | Severity | Disposition | Note |
|----|----------|-------------|------|
| CR-01 | Critical | fixed | 43-15: backend-test sets up pnpm and Node 22 and installs the frozen lockfile before the authoring step and sets JANUS_REQUIRE_NODE=1 on it; the Node-gated tests skip when node or node_modules is missing (shared node_gate.py); test_ci_workflow.py pins the shape. |
| WR-01 | Warning | fixed | 43-15: timeout-minutes on all three jobs (15, 15, 20), workflow permissions contents: read, build-and-push keeps packages: write. |
| WR-02 | Warning | fixed | 43-16: a failing host step shows every line with the run directory written as <run> and points to the log; a succeeding step still hides lines that only announce a temporary file. |
| WR-03 | Warning | deferred | The server grid_center unions every shape key of a room while the converter uses one, but no committed deckplan room has more than one of polygon, circle, rects, so no committed ship is affected. Pick up with the Phase 44 grid_center work, which needs new golden vectors on the Python and TypeScript sides. |
| WR-04 | Warning | deferred | deckplan_to_json.mjs already exits non-zero on an empty file, a plan with no extent or a very large plan; only the message and a null-bounds value are rough, and the output is parity-pinned against the Python mirror. Pick up with the Phase 46 out-of-repo hardening, in a pass that touches both sides. |
| IN-01 | Info | deferred | The atomic-write helpers and the second model.yaml reader are duplicated, but both modules are heavily tested and no result is wrong today. Do it as its own refactor with one shared helper in core/ship_fingerprint.py. |
| IN-02 | Info | deferred | The export stage and commit output is not in the log file, but the terminal shows the same errors. Polish with no owner phase; it is a separate behaviour change to the export path. |
| IN-03 | Info | deferred | A preview bloom failure is reported as a string rather than a warning line, and no export is affected. Polish with no owner phase. |

## Closed by

- CR-01 and WR-01: plan 43-15 (CI gap closure).
- WR-02: plan 43-16 (ship.sh host_run no longer hides a failing step's lines).

## Not a code finding

The GUI hand-edit loop of roadmap success criterion 1 stays a human check for the phase UAT; this gap closure does not touch it, and BLND-01 stays pending until then.
