"""
Tests for the ship hologram: the optional `model:` location field, .glb serving,
and the GM-broadcast `encounter_hologram` flag (HTTP -> state -> disk -> SSE).
"""
import json
import os
import tempfile
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.urls import reverse

from core import active_view_store, encounter_state
from core.active_view_store import get_state
from core.data_loader import DataLoader
from core.tests.state_test_utils import IsolatedStateMixin
from core.tests.test_encounter_view_state import _GmClientMixin, _deckplan
from core.tests.test_payload_builder import FakeLoader


class ResolveModelUrlTests(TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name) / 'data'
        self.ship = self.root / 'ships' / 'somnus'
        self.ship.mkdir(parents=True)
        (self.ship / 'model.glb').write_bytes(b'glTF')
        (self.ship / 'notes.txt').write_text('x')
        (Path(self.tmp.name) / 'outside.glb').write_bytes(b'glTF')
        self.loader = DataLoader(str(self.root))

    def _resolve(self, model):
        loc = {} if model is ... else {'model': model}
        self.loader.resolve_model_url(self.ship, loc)
        return loc.get('model_url')

    def test_valid_model_resolves_to_cache_busted_data_url(self):
        mtime = int((self.ship / 'model.glb').stat().st_mtime)
        self.assertEqual(self._resolve('model.glb'), f'/data/ships/somnus/model.glb?v={mtime}')

    def test_absent_model_gives_no_url(self):
        self.assertIsNone(self._resolve(...))

    def test_invalid_models_are_ignored(self):
        for bad in ('missing.glb', 'notes.txt', '../../../outside.glb', '', '   ', 5, None, ['model.glb']):
            with self.subTest(model=bad):
                self.assertIsNone(self._resolve(bad))

    def test_location_loading_exposes_model_url(self):
        (self.ship / 'location.yaml').write_text('name: Somnus\ntype: ship\nmodel: model.glb\n')
        loc = self.loader.find_location_by_slug('somnus')
        self.assertTrue(loc['model_url'].startswith('/data/ships/somnus/model.glb?v='))


class ServeModelFileTests(TestCase):
    def test_glb_is_served_with_gltf_binary_type(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, 'm.glb').write_bytes(b'glTF-bytes')
            with mock.patch('core.views.campaign.get_loader', return_value=DataLoader(tmp)):
                response = Client().get('/data/m.glb')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response['Content-Type'], 'model/gltf-binary')
                self.assertEqual(b''.join(response.streaming_content), b'glTF-bytes')
                response.close()

    def test_other_extensions_still_404(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, 'deckplan.yaml').write_text('x')
            with mock.patch('core.views.campaign.get_loader', return_value=DataLoader(tmp)):
                self.assertEqual(Client().get('/data/deckplan.yaml').status_code, 404)


class SetHologramEndpointTests(_GmClientMixin, IsolatedStateMixin, TestCase):
    url_name = 'encounter_set_hologram'

    def test_enable_updates_state_and_broadcasts(self):
        response = self._post({'enabled': True})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'success': True, 'hologram': True})
        self.assertTrue(get_state()['encounter_hologram'])
        message = self.listener.get_nowait()
        data_line = next(line for line in message.splitlines() if line.startswith('data: '))
        self.assertTrue(json.loads(data_line[len('data: '):])['encounter_hologram'])

    def test_disable(self):
        encounter_state.set_hologram(True)
        self._post({'enabled': False})
        self.assertFalse(get_state()['encounter_hologram'])

    def test_invalid_values_return_400_and_state_unchanged(self):
        for body in ({'enabled': 'true'}, {'enabled': 1}, {'enabled': None}, {}):
            with self.subTest(body=body):
                response = self._post(body)
                self.assertEqual(response.status_code, 400)
                self.assertFalse(get_state()['encounter_hologram'])
        self.assertEqual(self._post([True]).status_code, 400)

    def test_anonymous_post_is_redirected(self):
        self.assertEqual(self._post({'enabled': True}, client=Client()).status_code, 302)
        self.assertFalse(get_state()['encounter_hologram'])

    def test_flag_survives_store_reload(self):
        self._post({'enabled': True})
        self.assertTrue(active_view_store._load_from_disk()['encounter_hologram'])

    def test_non_bool_on_disk_falls_back_to_false(self):
        for bad in ('yes', 1, None, [True]):
            with self.subTest(value=bad):
                active_view_store._STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
                active_view_store._STATE_PATH.write_text(json.dumps({'encounter_hologram': bad}), encoding='utf-8')
                self.assertIs(active_view_store._load_from_disk()['encounter_hologram'], False)


class HologramResetOnLocationChangeTests(IsolatedStateMixin, TestCase):
    def setUp(self):
        super().setUp()
        user = get_user_model().objects.create_user('gm', password='pw')
        self.client = Client()
        self.client.force_login(user)
        loc = lambda n: {'type': 'ship', 'name': n, 'directory': f'/nonexistent/{n}'}  # noqa: E731
        loader = FakeLoader(
            data_dir=Path('/nonexistent'),
            locations={'a': loc('a'), 'b': loc('b')},
            deckplans={str(Path('/nonexistent/a')): _deckplan(), str(Path('/nonexistent/b')): _deckplan()},
        )
        patcher = mock.patch('core.views.navigation.get_loader', return_value=loader)
        patcher.start()
        self.addCleanup(patcher.stop)

    def _switch(self, view_type, slug=None):
        body = {'view_type': view_type, **({'location_slug': slug} if slug else {})}
        self.client.post(reverse('api_switch_view'), data=json.dumps(body), content_type='application/json')

    def test_new_location_opens_on_2d_map(self):
        self._switch('ENCOUNTER', 'a')
        encounter_state.set_hologram(True)
        self._switch('ENCOUNTER', 'b')
        self.assertFalse(get_state()['encounter_hologram'])

    def test_returning_to_same_location_keeps_hologram(self):
        self._switch('ENCOUNTER', 'a')
        encounter_state.set_hologram(True)
        self._switch('BRIDGE')
        self._switch('ENCOUNTER', 'a')
        self.assertTrue(get_state()['encounter_hologram'])
