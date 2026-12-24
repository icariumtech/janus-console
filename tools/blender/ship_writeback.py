"""
ship_writeback.py - STUB for the RED commit of plan 43-06 task 1.

Every public name exists and returns a wrong value, so the tests fail on their planned assertions and not on an
import error. The GREEN commit replaces this file.
"""


class StageRefused(Exception):
    def __init__(self, errors=None):
        self.errors = list(errors or [])
        super().__init__('\n'.join(self.errors))


def stage(ship_dir, geometry, work_dir, dry_run=False, expected_slug=None):
    return {'unchanged': False, 'changed': [], 'renamed': [], 'new_baselines': {}, 'new_fingerprint': '',
            'base_sha256': '', 'new_sha256': ' ', 'warnings': []}


def commit(ship_dir, work_dir, blend_new=None, glb_new=None, slug=None):
    return None


def main(argv=None):
    return 99
