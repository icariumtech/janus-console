"""
test_blender_exit_codes.py - the D-09 exit-status spike as a gated test, plus the
command-line construction tests and the auto-run script proof.

Run: python3 -m unittest discover -s tools/blender/tests -p "test_blender_exit_codes.py" -v
(NOT `python manage.py test` - tools/ is not a Django app.)

The pure tests (document table, command-line shape) need no Blender. The gated tests
run the pinned Blender and compare every observed exit status with its row in
SPIKE_EXIT_CODES.md, so the record and the behaviour cannot drift apart.
"""

import hashlib
import os
import re
import sys
import tempfile
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT, _HERE):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import blender_harness as bh

SPIKE_DOC = os.path.join(_HERE, 'SPIKE_EXIT_CODES.md')
HOLO_LIB = os.path.join(_BLENDER_DIR, 'holo_lib.py')

SPIKE_SCENARIOS = (
    'raise-flag',
    'raise-noflag',
    'exit3-flag',
    'flag-after-python',
    'expr-raise-flag',
    'exit3-after-open',
)

RAISE_SRC = "raise RuntimeError('spike-boom')\n"
EXIT3_SRC = "print('SHIP_ERROR boom')\nimport sys\nsys.exit(3)\n"
SAVE_MASTER_SRC = (
    "import bpy, sys\n"
    "path = sys.argv[sys.argv.index('--') + 1]\n"
    "bpy.ops.wm.save_as_mainfile(filepath=path)\n"
)


def parse_spike_doc(path=SPIKE_DOC):
    """Return ({scenario: int status}, version line or None) parsed from the document."""
    with open(path, encoding='utf-8') as fh:
        text = fh.read()
    rows = {}
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) < 3:
            continue
        name = cells[0].strip('`')
        if re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', name) and re.fullmatch(r'-?\d+', cells[2]):
            rows[name] = int(cells[2])
    m = re.search(r'Blender\s+\d+\.\d+(\.\d+)?', text)
    return rows, (m.group(0) if m else None)


def doc_refusal_status():
    return parse_spike_doc()[0]['exit3-flag']


def holo_lib_refusal_exit():
    with open(HOLO_LIB, encoding='utf-8') as fh:
        m = re.search(r'^REFUSAL_EXIT\s*=\s*(\d+)', fh.read(), re.M)
    return int(m.group(1)) if m else None


def _write(directory, name, source):
    path = os.path.join(directory, name)
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(source)
    return path


def _sha(path):
    with open(path, 'rb') as fh:
        return hashlib.sha256(fh.read()).hexdigest()


class SpikeDocumentTest(unittest.TestCase):
    """Pure: runs with no Blender, fails in CI if the record is deleted or loses a scenario."""

    def test_document_exists(self):
        self.assertTrue(os.path.isfile(SPIKE_DOC), 'SPIKE_EXIT_CODES.md is missing')

    def test_every_scenario_has_an_integer_status(self):
        rows, _ = parse_spike_doc()
        for name in SPIKE_SCENARIOS:
            self.assertIn(name, rows, 'no row for scenario ' + name)
            self.assertIsInstance(rows[name], int)

    def test_document_names_a_blender_version(self):
        _, version = parse_spike_doc()
        self.assertIsNotNone(version, 'the document does not name a Blender version')

    def test_refusal_exit_matches_the_spike(self):
        self.assertEqual(holo_lib_refusal_exit(), doc_refusal_status())

    def test_documented_hazard_rows(self):
        rows, _ = parse_spike_doc()
        self.assertEqual(rows['raise-flag'], 1)
        self.assertEqual(rows['raise-noflag'], 0)


@bh.requires_blender
class SpikeScenarioTest(unittest.TestCase):
    """Gated: observe each scenario on the installed Blender and compare with the document."""

    @classmethod
    def setUpClass(cls):
        cls.rows, _ = parse_spike_doc()

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = self._tmp.name

    def test_raise_flag(self):
        script = _write(self.tmp, 'raise.py', RAISE_SRC)
        r = bh.run_blender(script)
        self.assertEqual(r.returncode, 1)
        self.assertIn('spike-boom', r.output)
        self.assertEqual(r.returncode, self.rows['raise-flag'])

    def test_raise_noflag(self):
        script = _write(self.tmp, 'raise.py', RAISE_SRC)
        r = bh.run_raw(['--background', '--factory-startup', '--python', bh.to_native(script)])
        self.assertEqual(r.returncode, 0)
        self.assertEqual(r.returncode, self.rows['raise-noflag'])

    def test_exit3_flag(self):
        script = _write(self.tmp, 'exit3.py', EXIT3_SRC)
        r = bh.run_blender(script)
        self.assertEqual(r.returncode, 3)
        self.assertEqual(bh.ship_errors(r.output), ['boom'])
        self.assertEqual(r.returncode, self.rows['exit3-flag'])

    def test_flag_after_python(self):
        script = _write(self.tmp, 'raise.py', RAISE_SRC)
        r = bh.run_raw(['--background', '--factory-startup', '--python', bh.to_native(script),
                        '--python-exit-code', '1'])
        self.assertEqual(r.returncode, self.rows['flag-after-python'])

    def test_expr_raise_flag(self):
        r = bh.run_raw(['--background', '--factory-startup', '--python-exit-code', '1',
                        '--python-expr', "raise RuntimeError('x')"])
        self.assertEqual(r.returncode, self.rows['expr-raise-flag'])

    def test_exit3_after_open_leaves_master_untouched(self):
        master = os.path.join(self.tmp, 'master.blend')
        saver = _write(self.tmp, 'save_master.py', SAVE_MASTER_SRC)
        first = bh.run_blender(saver, (bh.to_native(master),))
        self.assertEqual(first.returncode, 0, first.output)
        self.assertTrue(os.path.isfile(master))
        before = _sha(master)
        script = _write(self.tmp, 'exit3.py', EXIT3_SRC)
        r = bh.run_blender(script, master=master)
        self.assertEqual(r.returncode, 3, r.output)
        self.assertEqual(r.returncode, self.rows['exit3-after-open'])
        self.assertEqual(_sha(master), before)


if __name__ == '__main__':
    unittest.main()
