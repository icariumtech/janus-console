"""
blender_harness.py - the one place a Blender command line is built for the tests.

Stdlib only (no bpy). Every command goes through blender_cmd, which always puts
--python-exit-code 1 BEFORE every --python (a flag placed after --python is ignored,
see SPIKE_EXIT_CODES.md) and always adds --disable-autoexec (a .blend can carry Python
that runs on open). Without the exit flag Blender exits 0 on a Python traceback, so a
failure would read as success (D-09, BLND-05, T-43-18).
"""

import json
import os
import subprocess
import unittest
from types import SimpleNamespace

BLENDER = os.environ.get('BLENDER') or '/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe'

requires_blender = unittest.skipUnless(os.path.isfile(BLENDER), 'Blender not installed')


def to_native(path):
    """Windows path for a Windows blender.exe (WSL), unchanged for a native binary."""
    path = os.fspath(path)
    if BLENDER.lower().endswith('.exe'):
        try:
            out = subprocess.run(['wslpath', '-w', path], capture_output=True, text=True, errors='replace')
        except OSError:
            return path   # no wslpath (not WSL, e.g. CI with the default .exe path): nothing to convert
        if out.returncode == 0 and out.stdout.strip():
            return out.stdout.strip()
    return path


def blender_cmd(script, script_args=(), master=None, before=()):
    """The full argument list for one Blender run. The flag order is fixed here and nowhere else."""
    cmd = [BLENDER, '--background']
    if master is None:
        cmd.append('--factory-startup')
    else:
        cmd.append(to_native(master))
    cmd += ['--python-exit-code', '1', '--disable-autoexec']
    cmd += list(before)
    cmd += ['--python', to_native(script), '--']
    cmd += [str(a) for a in script_args]
    return cmd


def _run(argv, timeout):
    p = subprocess.run(argv, capture_output=True, text=True, errors='replace', timeout=timeout)
    return SimpleNamespace(returncode=p.returncode, output=(p.stdout or '') + (p.stderr or ''))


def run_blender(script, script_args=(), master=None, before=(), timeout=300):
    """Run a script under the safety flags. Returns an object with returncode and output."""
    return _run(blender_cmd(script, script_args, master, before), timeout)


def run_raw(argv, timeout=300):
    """Run [BLENDER, *argv] with no flags added (for scenarios that need a flag absent or misplaced)."""
    return _run([BLENDER, *argv], timeout)


def ship_result(output):
    """The parsed JSON after the last 'SHIP_RESULT ' line, or None."""
    found = None
    for line in output.splitlines():
        if line.startswith('SHIP_RESULT '):
            try:
                found = json.loads(line[len('SHIP_RESULT '):])
            except ValueError:
                pass
    return found


def ship_errors(output):
    """The text after each 'SHIP_ERROR ' marker, in order."""
    return [line[len('SHIP_ERROR '):].rstrip() for line in output.splitlines() if line.startswith('SHIP_ERROR ')]
