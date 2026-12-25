"""
test_node_gate.py - the shared Node skip gate (plan 43-15, review CR-01, D-06).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_node_gate.py" -v
(NOT `python manage.py test`). Pure stdlib: every case builds a temporary repository root and passes explicit
arguments to node_gate.skip_reason, so the real environment and the real node_modules never decide a result.
The source-contract cases pin that both Node-gated test files use the shared gate instead of a bare `node` check.
"""

import os
import re
import shutil
import sys
import tempfile
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_HERE, _BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import node_gate  # noqa: E402

FAKE_NODE = '/usr/bin/node'


def make_root(test):
    root = tempfile.mkdtemp(prefix='node_gate_')
    test.addCleanup(shutil.rmtree, root, True)
    return root


def make_package(root, name, with_manifest=True):
    pkg = os.path.join(root, 'node_modules', name)
    os.makedirs(pkg)
    if with_manifest:
        with open(os.path.join(pkg, 'package.json'), 'w', encoding='utf-8') as fh:
            fh.write('{"name": "%s"}\n' % name)
    return pkg


class SkipReasonTest(unittest.TestCase):
    def test_no_node_binary_names_node(self):
        root = make_root(self)
        reason = node_gate.skip_reason(None, root, {})
        self.assertIn('node not installed', reason)

    def test_no_node_modules_directory(self):
        root = make_root(self)
        reason = node_gate.skip_reason(FAKE_NODE, root, {})
        self.assertIn('node_modules not installed', reason)

    def test_missing_yaml_is_named(self):
        root = make_root(self)
        make_package(root, 'vite')
        reason = node_gate.skip_reason(FAKE_NODE, root, {})
        self.assertIn('node_modules not installed', reason)
        self.assertIn('yaml', reason)
        self.assertNotIn('vite', reason)

    def test_both_packages_present_runs_the_tests(self):
        root = make_root(self)
        make_package(root, 'vite')
        make_package(root, 'yaml')
        self.assertIsNone(node_gate.skip_reason(FAKE_NODE, root, {}))

    def test_package_directory_without_manifest_counts_as_missing(self):
        root = make_root(self)
        make_package(root, 'vite')
        make_package(root, 'yaml', with_manifest=False)
        reason = node_gate.skip_reason(FAKE_NODE, root, {})
        self.assertIn('yaml', reason)

    def test_symlinked_package_counts_as_present(self):
        root = make_root(self)
        store = os.path.join(root, 'store')
        os.makedirs(os.path.join(root, 'node_modules'))
        for name in node_gate.REQUIRED_PACKAGES:
            real = os.path.join(store, name)
            os.makedirs(real)
            with open(os.path.join(real, 'package.json'), 'w', encoding='utf-8') as fh:
                fh.write('{}\n')
            try:
                os.symlink(real, os.path.join(root, 'node_modules', name), target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest('platform refuses os.symlink')
        self.assertIsNone(node_gate.skip_reason(FAKE_NODE, root, {}))

    def test_loud_mode_never_skips(self):
        root = make_root(self)
        environ = {node_gate.REQUIRE_ENV: '1'}
        self.assertIsNone(node_gate.skip_reason(None, root, environ))
        self.assertIsNone(node_gate.skip_reason(FAKE_NODE, root, environ))

    def test_loud_mode_off_values_have_no_effect(self):
        root = make_root(self)
        for value in ('0', '', ' ', 'no'):
            with self.subTest(value=value):
                reason = node_gate.skip_reason(FAKE_NODE, root, {node_gate.REQUIRE_ENV: value})
                self.assertIn('node_modules not installed', reason)

    def test_require_env_name_is_the_documented_one(self):
        self.assertEqual(node_gate.REQUIRE_ENV, 'JANUS_REQUIRE_NODE')
        self.assertEqual(tuple(node_gate.REQUIRED_PACKAGES), ('vite', 'yaml'))


class SourceContractTest(unittest.TestCase):
    FILES = ('test_ship_sh.py', 'test_real_ships.py')

    def source(self, name):
        with open(os.path.join(_HERE, name), encoding='utf-8') as fh:
            return fh.read()

    def test_both_files_import_the_shared_gate(self):
        for name in self.FILES:
            with self.subTest(file=name):
                self.assertRegex(self.source(name), r'(?m)^from node_gate import .*requires_node')

    def test_neither_file_defines_its_own_gate(self):
        for name in self.FILES:
            with self.subTest(file=name):
                src = self.source(name)
                self.assertIsNone(re.search(r'(?m)^requires_node\s*=', src))
                self.assertIsNone(re.search(r'(?m)^NODE\s*=', src))


if __name__ == '__main__':
    unittest.main()
