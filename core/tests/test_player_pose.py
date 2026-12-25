"""
Tests for the player terminal's reported camera pose (Phase 41): `encounter_state.set_player_pose`,
`visible_player_pose`, the `encounter_player_pose` payload field and the public `api/encounter/player-pose/` endpoint.
"""
import json

from django.test import Client, TestCase

from core import active_view_store, encounter_state
from core.active_view_store import get_state
from core.tests.state_test_utils import IsolatedStateMixin

URL = '/api/encounter/player-pose/'


def pose(**over):
    base = {
        'slug': 'cronus',
        'deck_id': 'd1',
        'projection': 'top-down',
        'rotation_offset': 0,
        'position': [1, 2, 3],
        'target': [1, 0, 3],
        'zoom': 24.5,
        'view_height': 1080,
    }
    base.update(over)
    return base


class PlayerPoseStateTests(IsolatedStateMixin, TestCase):
    def setUp(self):
        super().setUp()
        active_view_store.update_state(location_slug='cronus', encounter_deck_id='d1')

    def test_a_pose_made_against_the_live_view_is_stored_and_visible(self):
        applied, state = encounter_state.set_player_pose(pose())
        self.assertTrue(applied)
        self.assertEqual(
            encounter_state.visible_player_pose(state),
            {'position': [1.0, 2.0, 3.0], 'target': [1.0, 0.0, 3.0], 'zoom': 24.5, 'view_height': 1080.0},
        )

    def test_a_pose_for_another_view_is_dropped(self):
        for stale in (pose(slug='somnus'), pose(projection='iso'), pose(rotation_offset=90)):
            applied, state = encounter_state.set_player_pose(stale)
            self.assertFalse(applied)
            self.assertIsNone(state['encounter_player_pose'])

    def test_a_pose_that_changes_nothing_neither_writes_nor_broadcasts(self):
        from unittest import mock
        from core.sse_broadcaster import broadcaster

        encounter_state.set_player_pose(pose())
        with mock.patch.object(broadcaster, 'announce') as announce, \
                mock.patch.object(active_view_store, '_write_to_disk') as write:
            self.assertEqual(encounter_state.set_player_pose(pose(slug='somnus'))[0], False)  # stale
            self.assertEqual(encounter_state.set_player_pose(pose())[0], True)  # already stored
            announce.assert_not_called()
            write.assert_not_called()
            encounter_state.set_player_pose(None)  # a real clear does write and broadcast
            self.assertEqual(announce.call_count, 1)
            encounter_state.set_player_pose(None)  # already clear
            self.assertEqual(announce.call_count, 1)

    def test_a_deck_switch_keeps_the_pose_because_the_player_camera_survives_it(self):
        encounter_state.set_player_pose(pose())
        state = encounter_state.switch_level(2, 'd2')
        self.assertIsNotNone(encounter_state.visible_player_pose(state))

    def test_a_stored_pose_stops_being_visible_when_the_view_changes(self):
        encounter_state.set_player_pose(pose())
        state = encounter_state.rotate_view(90)
        self.assertIsNone(encounter_state.visible_player_pose(state))
        state = encounter_state.rotate_view(-90)
        self.assertIsNotNone(encounter_state.visible_player_pose(state))

    def test_null_clears_the_pose(self):
        encounter_state.set_player_pose(pose())
        applied, state = encounter_state.set_player_pose(None)
        self.assertTrue(applied)
        self.assertIsNone(get_state()['encounter_player_pose'])
        self.assertIsNone(encounter_state.visible_player_pose(state))

    def test_malformed_poses_are_refused(self):
        bad = [
            'x',
            pose(position=[1, 2]),
            pose(position=[1, 2, float('nan')]),
            pose(target=[1, 2, 1e9]),
            pose(zoom=0),
            pose(zoom=True),
            pose(view_height=-1),
            pose(projection='side'),
            pose(rotation_offset=45),
            pose(rotation_offset=True),
            pose(slug=''),
            pose(deck_id=5),
        ]
        for value in bad:
            with self.assertRaises(ValueError, msg=repr(value)):
                encounter_state.set_player_pose(value)

    def test_the_payload_carries_the_visible_pose_only(self):
        from core.views.active_view import build_active_view_payload

        encounter_state.set_player_pose(pose())
        self.assertEqual(build_active_view_payload(get_state())['encounter_player_pose']['zoom'], 24.5)
        state = encounter_state.rotate_view(90)
        self.assertIsNone(build_active_view_payload(state)['encounter_player_pose'])


class PlayerPoseEndpointTests(IsolatedStateMixin, TestCase):
    def setUp(self):
        super().setUp()
        active_view_store.update_state(location_slug='cronus', encounter_deck_id='d1')
        self.client = Client()

    def post(self, body):
        return self.client.post(URL, data=json.dumps(body), content_type='application/json')

    def test_a_logged_out_terminal_can_report_a_pose(self):
        res = self.post({'pose': pose()})
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()['applied'])
        self.assertEqual(get_state()['encounter_player_pose']['zoom'], 24.5)

    def test_a_stale_pose_is_accepted_but_not_applied(self):
        res = self.post({'pose': pose(slug='somnus')})
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()['applied'])

    def test_null_clears(self):
        self.post({'pose': pose()})
        self.assertEqual(self.post({'pose': None}).status_code, 200)
        self.assertIsNone(get_state()['encounter_player_pose'])

    def test_bad_requests_are_400(self):
        self.assertEqual(self.post({}).status_code, 400)
        self.assertEqual(self.post({'pose': pose(zoom=-1)}).status_code, 400)
        self.assertEqual(self.client.get(URL).status_code, 405)
