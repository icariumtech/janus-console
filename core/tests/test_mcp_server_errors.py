"""
MCP write tools show the server's refusal text (Phase 37 Plan 07, DOOR-02).

A structurally invalid deckplan is refused with HTTP 400 and a body naming the door. The MCP tools
must hand that body to the model instead of a bare "400 Bad Request" status error.
"""
import asyncio
import json
from unittest import mock

import httpx
from django.test import SimpleTestCase

import mcp_server


def _response(status, *, json_body=None, text=None):
    request = httpx.Request('POST', 'http://app:8000/x')
    if json_body is not None:
        return httpx.Response(status, json=json_body, request=request)
    return httpx.Response(status, text=text or '', request=request)


class JsonOrRaiseTests(SimpleTestCase):
    def test_200_returns_the_parsed_body(self):
        self.assertEqual(mcp_server._json_or_raise(_response(200, json_body={'ok': True})), {'ok': True})

    def test_400_json_returns_the_refusal_body(self):
        body = {'error': 'door x_door_0 (deck d1): uses relational placement', 'door_errors': ['m']}
        self.assertEqual(mcp_server._json_or_raise(_response(400, json_body=body)), body)

    def test_400_text_falls_back_to_an_error_dict_of_500_chars(self):
        result = mcp_server._json_or_raise(_response(400, text='x' * 900))
        self.assertEqual(result, {'error': 'x' * 500})

    def test_500_raises_http_status_error(self):
        with self.assertRaises(httpx.HTTPStatusError):
            mcp_server._json_or_raise(_response(500, json_body={'error': 'boom'}))


def _tool_fn(tool):
    return getattr(tool, 'fn', tool)


class WriteToolsPassThroughTests(SimpleTestCase):
    """write_file, patch_yaml and append_list_item return a 400 body rather than raising."""

    REFUSAL = {'error': 'door bad_door (deck d2): uses relational placement', 'door_errors': ['m']}

    def _run(self, tool, verb, *args):
        reply = _response(400, json_body=self.REFUSAL)
        with mock.patch.object(httpx.AsyncClient, verb, new=mock.AsyncMock(return_value=reply)):
            return asyncio.run(_tool_fn(tool)(*args))

    def test_write_file(self):
        self.assertEqual(self._run(mcp_server.write_file, 'put', 'ships/x/deckplan.yaml', 'a: 1'), self.REFUSAL)

    def test_patch_yaml(self):
        self.assertEqual(self._run(mcp_server.patch_yaml, 'patch', 'ships/x/deckplan.yaml', {'a': 1}), self.REFUSAL)

    def test_append_list_item(self):
        self.assertEqual(
            self._run(mcp_server.append_list_item, 'post', 'ships/x/deckplan.yaml', 'decks', {'id': 'd2'}),
            self.REFUSAL)


class McpDocsTests(SimpleTestCase):
    def test_find_map_element_describes_explicit_ids_only(self):
        doc = _tool_fn(mcp_server.find_map_element).__doc__
        self.assertNotIn('<roomA>', doc)
        self.assertNotIn('__<index>', doc)
        self.assertIn('explicit id', doc)
