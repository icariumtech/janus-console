"""
test_ci_workflow.py - pins the shape of .github/workflows/docker-publish.yml (plan 43-15, review CR-01 and WR-01).

Run: python3 -m unittest discover -s tools/blender/tests -p "test_ci_workflow.py" -v
(NOT `python manage.py test`). Pure (stdlib plus PyYAML): it parses the workflow file and never runs a job. It
exists so the CI wiring cannot regress unseen: the authoring tests run `deckplan_to_json.mjs`, which needs the
Node dependencies installed, and the `backend-test` job gates `build-and-push`. A missing workflow file is a
failure, never a skip.
"""

import os
import sys
import unittest

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_HERE, _BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import node_gate  # noqa: E402

WORKFLOW = os.path.join(_REPO_ROOT, '.github', 'workflows', 'docker-publish.yml')
AUTHORING_RUN_MARK = 'tools/blender/tests'
MAX_TIMEOUT = 30


def load_workflow():
    with open(WORKFLOW, encoding='utf-8') as fh:
        return yaml.safe_load(fh)


class WorkflowShapeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.wf = load_workflow()
        cls.jobs = cls.wf['jobs']

    def steps(self, job):
        return self.jobs[job]['steps']

    def authoring_index(self):
        for i, step in enumerate(self.steps('backend-test')):
            if AUTHORING_RUN_MARK in str(step.get('run', '')):
                return i
        self.fail('backend-test has no step that runs tools/blender/tests')

    def test_every_job_has_a_bounded_timeout(self):
        for name, job in self.jobs.items():
            with self.subTest(job=name):
                timeout = job.get('timeout-minutes')
                self.assertIsInstance(timeout, int)
                self.assertGreater(timeout, 0)
                self.assertLessEqual(timeout, MAX_TIMEOUT)

    def test_workflow_token_defaults_to_read_only(self):
        self.assertEqual(self.wf.get('permissions'), {'contents': 'read'})

    def test_only_build_and_push_may_write_packages(self):
        self.assertEqual(self.jobs['build-and-push'].get('permissions'),
                         {'contents': 'read', 'packages': 'write'})
        for name, job in self.jobs.items():
            if name == 'build-and-push':
                continue
            with self.subTest(job=name):
                self.assertNotIn('packages', job.get('permissions') or {})

    def test_build_and_push_still_waits_for_both_test_jobs_and_runs_on_push_only(self):
        job = self.jobs['build-and-push']
        self.assertEqual(sorted(job['needs']), ['backend-test', 'typecheck'])
        self.assertIn("github.event_name == 'push'", job['if'])

    def test_node_dependencies_are_installed_before_the_authoring_tests(self):
        steps = self.steps('backend-test')
        end = self.authoring_index()
        before = steps[:end]
        uses = [str(s.get('uses', '')) for s in before]
        pnpm = [i for i, u in enumerate(uses) if u.startswith('pnpm/action-setup')]
        node = [i for i, u in enumerate(uses) if u.startswith('actions/setup-node')]
        install = [i for i, s in enumerate(before) if str(s.get('run', '')).strip() == 'pnpm install --frozen-lockfile']
        self.assertTrue(pnpm, 'no pnpm/action-setup step before the authoring tests')
        self.assertTrue(node, 'no actions/setup-node step before the authoring tests')
        self.assertTrue(install, 'no pnpm install --frozen-lockfile step before the authoring tests')
        self.assertLess(pnpm[0], node[0])
        self.assertLess(node[0], install[0])
        self.assertEqual(before[node[0]].get('with', {}).get('cache'), 'pnpm')

    def test_authoring_step_runs_in_loud_mode(self):
        step = self.steps('backend-test')[self.authoring_index()]
        self.assertEqual(node_gate.REQUIRE_ENV, 'JANUS_REQUIRE_NODE')
        self.assertEqual(str((step.get('env') or {}).get(node_gate.REQUIRE_ENV)), '1')

    def test_existing_backend_steps_are_kept(self):
        runs = [str(s.get('run', '')) for s in self.steps('backend-test')]
        self.assertTrue(any('manage.py test core' in r for r in runs))
        self.assertTrue(any('tools.test_svg_to_map' in r for r in runs))


if __name__ == '__main__':
    unittest.main()
