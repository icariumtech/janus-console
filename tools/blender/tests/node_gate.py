"""
node_gate.py - the one place the "can the Node converter run here" decision is made (plan 43-15, review CR-01, D-06).

`deckplan_to_json.mjs` has static imports of `yaml` and `vite`. Without `pnpm install` it dies with
ERR_MODULE_NOT_FOUND before it parses an argument and exits 1 where the tests expect 2, so a bare `node` check on
PATH is not enough: a clone with Node but no `node_modules` would fail instead of skip. This gate also requires the
two packages to resolve. Everything in git must be testable and gated tests skip when their tool is absent (D-06).

Loud mode: setting JANUS_REQUIRE_NODE=1 (CI does) turns the skip into a run, so a CI job that loses its install step
fails instead of going green with the Node tests silently skipped.

Stdlib only (no bpy, no yaml).
"""

import os
import shutil
import unittest

REQUIRED_PACKAGES = ('vite', 'yaml')
REQUIRE_ENV = 'JANUS_REQUIRE_NODE'
REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
NODE = shutil.which('node')


def skip_reason(node, repo_root, environ):
    """Why the Node tests should skip, or None when they should run.

    Order: loud mode (the variable equals 1) never skips; then no node binary; then any required package whose
    node_modules/<name>/package.json is not a file under repo_root (os.path.isfile follows pnpm's symlinks).
    """
    if environ.get(REQUIRE_ENV) == '1':
        return None
    if not node:
        return 'node not installed'
    missing = [name for name in REQUIRED_PACKAGES
               if not os.path.isfile(os.path.join(repo_root, 'node_modules', name, 'package.json'))]
    if missing:
        return 'node_modules not installed (missing: %s; run pnpm install)' % ', '.join(missing)
    return None


_REASON = skip_reason(NODE, REPO_ROOT, os.environ)
requires_node = unittest.skip(_REASON) if _REASON else (lambda obj: obj)
