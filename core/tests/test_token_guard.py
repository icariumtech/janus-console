"""
HTTP-level tests of the server-side token guard (Phase 40, D-16, D-03, D-20).

A player display calls move-token anonymously, so the caller role is the Django
session plus the staff flag: a logged-in staff user is the GM, everything else
(anonymous, or a login without the staff flag) is a player display.
"""
import json

from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.urls import reverse

from core import active_view_store
from core import encounter_state
from core.tests.gm_client import gm_client
from core.tests.state_test_utils import IsolatedStateMixin

SLUG = 'somnus'
DECK = 'main_deck'


class TokenGuardBase(IsolatedStateMixin, TestCase):
    """Location somnus / deck main_deck, room r2 hidden, a player token and an npc token."""

    def setUp(self):
        super().setUp()
        active_view_store.update_state(
            location_slug=SLUG,
            encounter_deck_id=DECK,
            encounter_room_visibility={'r2': False},
        )
        encounter_state.place_token(SLUG, DECK, 'pt', {
            'type': 'player', 'name': 'Pat', 'x': 2, 'y': 2,
            'status': [], 'image_url': '', 'room_id': 'r1',
        })
        encounter_state.place_token(SLUG, DECK, 'npc1', {
            'type': 'npc', 'name': 'Nia', 'x': 5, 'y': 5,
            'status': [], 'image_url': '', 'room_id': 'r1',
        })

    def post(self, name, body, client=None):
        return (client or Client()).post(
            reverse(name), data=json.dumps(body), content_type='application/json'
        )

    def move(self, token_id, x, y, room_id='r1', client=None):
        return self.post(
            'encounter_move_token',
            {'token_id': token_id, 'x': x, 'y': y, 'room_id': room_id},
            client,
        )

    def stored(self, token_id):
        return encounter_state.get_tokens_for_location(SLUG, DECK)[token_id]

    def non_staff_client(self, username='player1'):
        user = get_user_model().objects.create_user(username, password='pw')
        client = Client()
        client.force_login(user)
        return client


class MoveTokenGuardTests(TokenGuardBase):
    def test_anonymous_can_move_player_token_into_revealed_room(self):
        response = self.move('pt', 3, 3)
        self.assertEqual(response.status_code, 200)
        self.assertEqual((self.stored('pt')['x'], self.stored('pt')['y']), (3, 3))

    def test_anonymous_cannot_move_non_player_token(self):
        response = self.move('npc1', 6, 6)
        self.assertEqual(response.status_code, 403)
        self.assertIsInstance(response.json()['error'], str)
        self.assertEqual((self.stored('npc1')['x'], self.stored('npc1')['y']), (5, 5))

    def test_anonymous_cannot_drop_player_token_in_hidden_or_unnamed_room(self):
        hidden = self.move('pt', 3, 3, room_id='r2')
        self.assertEqual(hidden.status_code, 403)
        unnamed = self.move('pt', 3, 3, room_id='')
        self.assertEqual(unnamed.status_code, 403)
        self.assertEqual((self.stored('pt')['x'], self.stored('pt')['y']), (2, 2))
        self.assertEqual(self.stored('pt')['room_id'], 'r1')

    def test_gm_can_move_npc_into_hidden_room(self):
        response = self.move('npc1', 7, 7, room_id='r2', client=gm_client())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.stored('npc1')['room_id'], 'r2')

    def test_missing_token_answers_404_for_anonymous_and_gm(self):
        self.assertEqual(self.move('nope', 1, 1).status_code, 404)
        self.assertEqual(self.move('nope', 1, 1, client=gm_client()).status_code, 404)

    def test_non_string_token_id_answers_404_never_500(self):
        for token_id in ([1], {'a': 1}, 5):
            response = self.post(
                'encounter_move_token', {'token_id': token_id, 'x': 1, 'y': 1, 'room_id': 'r1'}
            )
            self.assertEqual(response.status_code, 404, token_id)

    def test_logged_in_user_without_staff_flag_is_a_player(self):
        client = self.non_staff_client()
        self.assertEqual(self.move('npc1', 6, 6, client=client).status_code, 403)
        self.assertEqual((self.stored('npc1')['x'], self.stored('npc1')['y']), (5, 5))
        self.assertEqual(self.move('pt', 3, 3, client=client).status_code, 200)
        self.assertEqual((self.stored('pt')['x'], self.stored('pt')['y']), (3, 3))
        self.assertEqual(self.move('pt', 4, 4, room_id='r2', client=client).status_code, 403)
        self.assertEqual((self.stored('pt')['x'], self.stored('pt')['y']), (3, 3))


class OccupiedCellTests(TokenGuardBase):
    def test_move_onto_occupied_cell_answers_409_for_anonymous_and_gm(self):
        for client in (Client(), gm_client()):
            response = self.move('pt', 5, 5, client=client)
            self.assertEqual(response.status_code, 409)
            self.assertIsInstance(response.json()['error'], str)
            self.assertEqual((self.stored('pt')['x'], self.stored('pt')['y']), (2, 2))

    def test_move_onto_own_cell_is_accepted(self):
        response = self.move('pt', 2, 2)
        self.assertEqual(response.status_code, 200)

    def test_place_onto_occupied_cell_answers_409_for_gm(self):
        response = self.post(
            'encounter_place_token',
            {'type': 'npc', 'name': 'Dup', 'x': 5, 'y': 5, 'room_id': 'r1'},
            gm_client(),
        )
        self.assertEqual(response.status_code, 409)
        self.assertIsInstance(response.json()['error'], str)
        self.assertEqual(len(encounter_state.get_tokens_for_location(SLUG, DECK)), 2)


class GmOnlyTokenWriteTests(TokenGuardBase):
    def writes(self):
        """The four GM-only writes as (url name, body)."""
        return [
            ('encounter_place_token', {'type': 'npc', 'name': 'New', 'x': 9, 'y': 9, 'room_id': 'r1'}),
            ('encounter_update_token_status', {'token_id': 'npc1', 'status': ['dead']}),
            ('encounter_remove_token', {'token_id': 'npc1'}),
            ('encounter_clear_tokens', {}),
        ]

    def assert_all_refused(self, client):
        before = encounter_state.get_tokens_for_location(SLUG, DECK)
        for name, body in self.writes():
            response = self.post(name, body, client)
            self.assertEqual(response.status_code, 403, name)
            self.assertIsInstance(response.json()['error'], str)
        self.assertEqual(encounter_state.get_tokens_for_location(SLUG, DECK), before)

    def assert_all_accepted(self, client):
        for name, body in self.writes():
            self.assertEqual(self.post(name, body, client).status_code, 200, name)

    def test_anonymous_cannot_write_tokens(self):
        self.assert_all_refused(Client())

    def test_gm_can_write_tokens(self):
        self.assert_all_accepted(gm_client())

    def test_logged_in_user_without_staff_flag_cannot_write_tokens(self):
        self.assert_all_refused(self.non_staff_client())

    def test_user_with_staff_flag_can_write_tokens(self):
        user = get_user_model().objects.create_user('gm2', password='pw', is_staff=True)
        client = Client()
        client.force_login(user)
        self.assert_all_accepted(client)
