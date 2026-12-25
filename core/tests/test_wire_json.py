"""
The generic wire form for non-finite numbers (quick task 261204-cq4, widening plan 38-15).

`core/wire_json.py` spells every non-finite float as the string 'NaN', 'Infinity' or '-Infinity' so a strict
JSON parse (a browser `JSON.parse`) always succeeds. These tests pin the helper (no depth cap, cycle safe,
copy on change, never mutating), `dumps_wire`, and the SSE boundary.
"""
import json
import math
from datetime import datetime

from unittest.mock import patch

from django.http import JsonResponse
from django.test import Client, SimpleTestCase
from django.urls import reverse

from core.sse_broadcaster import MessageAnnouncer
from core.tests.test_gm_data_files import DataDirMixin
from core.views.helpers import WireJsonResponse
from core.wire_json import dumps_wire, has_non_finite, wire_non_finite

NON_FINITE = (('nan', math.nan, 'NaN'), ('inf', math.inf, 'Infinity'), ('-inf', -math.inf, '-Infinity'))


def _reject_constant(token):
    raise ValueError(f'bare {token} token in JSON body')


def strict_loads(text):
    """Parse like a browser: raise ValueError on a bare NaN, Infinity or -Infinity constant."""
    return json.loads(text, parse_constant=_reject_constant)


def sse_body(message):
    """The JSON text of the `data:` line of one SSE message."""
    line = next(ln for ln in message.splitlines() if ln.startswith('data: '))
    return line[len('data: '):]


class WireNonFiniteHelperTests(SimpleTestCase):
    def test_the_guards_cannot_pass_vacuously(self):
        with self.assertRaises(ValueError):
            strict_loads('{"a": NaN}')
        with self.assertRaises(ValueError):
            json.dumps({'a': math.nan}, allow_nan=False)

    def test_a_non_finite_float_becomes_its_javascript_spelling(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                self.assertEqual(wire_non_finite(value), wire)

    def test_every_other_scalar_comes_back_as_the_same_object(self):
        for value in (0, 40, 12.5, -0.0, True, False, None, 'x', 'NaN', 'Infinity'):
            with self.subTest(repr(value)):
                self.assertIs(wire_non_finite(value), value)

    def test_containers_are_walked_and_tuples_become_lists(self):
        self.assertEqual(wire_non_finite([math.nan, 90]), ['NaN', 90])
        self.assertEqual(wire_non_finite((math.inf,)), ['Infinity'])
        self.assertEqual(wire_non_finite({'a': -math.inf}), {'a': '-Infinity'})
        self.assertEqual(
            wire_non_finite({'rooms': [{'rects': [{'x': math.nan, 'w': 4}]}]}),
            {'rooms': [{'rects': [{'x': 'NaN', 'w': 4}]}]},
        )

    def test_non_container_non_float_values_are_left_as_the_same_objects(self):
        stamp = datetime(2026, 1, 1)
        result = wire_non_finite({'when': stamp, 'bad': math.nan})
        self.assertIs(result['when'], stamp)

    def test_a_clean_container_comes_back_as_the_same_object(self):
        clean = {'a': [0, [90], {'b': 1.5}], 'c': ({'d': 2},)}
        self.assertIs(wire_non_finite(clean), clean)
        empty = []
        self.assertIs(wire_non_finite(empty), empty)

    def test_the_argument_is_never_mutated(self):
        inner = [math.nan]
        value = {'k': inner, 'n': 1}
        wire_non_finite(value)
        self.assertTrue(math.isnan(inner[0]))
        self.assertIs(value['k'], inner)
        listed = [math.inf, [math.nan]]
        wire_non_finite(listed)
        self.assertEqual(listed[0], math.inf)
        self.assertTrue(math.isnan(listed[1][0]))

    def test_a_nan_nine_levels_deep_is_spelled_in_review_in_02(self):
        value = math.nan
        for _ in range(9):
            value = [value]
        result = wire_non_finite(value)
        for _ in range(9):
            result = result[0]
        self.assertEqual(result, 'NaN')

    def test_a_nan_five_thousand_levels_deep_is_spelled_without_recursion_error(self):
        value = math.nan
        for _ in range(5000):
            value = [value]
        self.assertTrue(has_non_finite(value))
        result = wire_non_finite(value)
        depth = 0
        while isinstance(result, list):
            result = result[0]
            depth += 1
        self.assertEqual(depth, 5000)
        self.assertEqual(result, 'NaN')

    def test_a_self_referencing_list_neither_raises_nor_hangs(self):
        loop = [1]
        loop.append(loop)
        self.assertFalse(has_non_finite(loop))
        self.assertIs(wire_non_finite(loop), loop)
        loop_nan = [math.nan]
        loop_nan.append(loop_nan)
        self.assertTrue(has_non_finite(loop_nan))
        result = wire_non_finite(loop_nan)
        self.assertIsNot(result, loop_nan)
        self.assertEqual(result[0], 'NaN')
        self.assertIs(result[1], result)
        self.assertTrue(math.isnan(loop_nan[0]))
        self.assertIs(loop_nan[1], loop_nan)

    def test_a_self_referencing_dict_neither_raises_nor_hangs(self):
        loop = {'x': math.inf}
        loop['self'] = loop
        result = wire_non_finite(loop)
        self.assertEqual(result['x'], 'Infinity')
        self.assertIs(result['self'], result)
        self.assertEqual(loop['x'], math.inf)
        clean = {'x': 1}
        clean['self'] = clean
        self.assertIs(wire_non_finite(clean), clean)

    def test_a_sub_object_referenced_twice_is_spelled_in_both_places(self):
        shared = {'v': math.nan}
        result = wire_non_finite({'a': shared, 'b': [shared]})
        self.assertEqual(result['a'], {'v': 'NaN'})
        self.assertEqual(result['b'], [{'v': 'NaN'}])

    def test_has_non_finite_agrees_and_ignores_strings(self):
        for _label, value, _wire in NON_FINITE:
            self.assertTrue(has_non_finite(value))
            self.assertTrue(has_non_finite({'a': [value]}))
        for clean in (1, 2.5, 'NaN', 'Infinity', None, [], {}, {'a': ['NaN', '-Infinity']}):
            with self.subTest(repr(clean)):
                self.assertFalse(has_non_finite(clean))


class DumpsWireTests(SimpleTestCase):
    def test_a_clean_payload_is_byte_identical_to_a_plain_dump_including_default_str(self):
        data = {'a': [1, 2.5, None, True], 'when': datetime(2026, 1, 2, 3, 4, 5), 'name': 'NaN', 'é': 'x'}
        self.assertEqual(dumps_wire(data), json.dumps(data, default=str))

    def test_a_non_finite_payload_strict_parses_and_carries_the_spelling(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                text = dumps_wire({'deck': {'unit_size': value, 'rooms': [{'x': value}]}})
                self.assertEqual(strict_loads(text), {'deck': {'unit_size': wire, 'rooms': [{'x': wire}]}})

    def test_a_self_referencing_payload_still_raises_value_error(self):
        loop = []
        loop.append(loop)
        with self.assertRaises(ValueError):
            dumps_wire(loop)
        loop_nan = [math.nan]
        loop_nan.append(loop_nan)
        with self.assertRaises(ValueError):
            dumps_wire(loop_nan)


class SseBoundaryTests(SimpleTestCase):
    """The announcer sanitises a non-finite value in a field no call site knows about."""

    def setUp(self):
        self.announcer = MessageAnnouncer()
        self.queue = self.announcer.listen()

    def _check(self, value, wire):
        message = self.queue.get_nowait()
        self.assertEqual(strict_loads(sse_body(message))['made_up']['deep'][0], wire)

    def test_announce_spells_a_non_finite(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                self.announcer.announce({'made_up': {'deep': [value]}})
                self._check(value, wire)

    def test_announce_ship_status_spells_a_non_finite(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                self.announcer.announce_ship_status({'made_up': {'deep': [value]}})
                self._check(value, wire)

    def test_announce_generic_spells_a_non_finite(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                self.announcer.announce_generic('custom', {'made_up': {'deep': [value]}})
                self._check(value, wire)


class WireJsonResponseTests(SimpleTestCase):
    """`WireJsonResponse` is a `JsonResponse` whose body always strict-parses."""

    def test_a_non_finite_payload_strict_parses_and_keeps_status_and_content_type(self):
        for label, value, wire in NON_FINITE:
            with self.subTest(label):
                response = WireJsonResponse({'made_up': [value]}, status=201)
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response['Content-Type'], 'application/json')
                self.assertEqual(strict_loads(response.content.decode()), {'made_up': [wire]})

    def test_safe_false_accepts_a_list(self):
        response = WireJsonResponse([math.nan, 1], safe=False)
        self.assertEqual(strict_loads(response.content.decode()), ['NaN', 1])

    def test_safe_true_still_refuses_a_list(self):
        with self.assertRaises(TypeError):
            WireJsonResponse([1])

    def test_a_clean_payload_is_byte_identical_to_json_response(self):
        data = {'a': [1, 2.5, None], 'when': datetime(2026, 1, 2, 3, 4, 5), 'é': 'x'}
        self.assertEqual(WireJsonResponse(data).content, JsonResponse(data).content)

    def test_caller_dump_params_win(self):
        response = WireJsonResponse({'b': 1, 'a': 2}, json_dumps_params={'sort_keys': True})
        self.assertEqual(response.content.decode(), '{"a": 2, "b": 1}')

    def test_a_true_cycle_still_raises_value_error(self):
        loop = []
        loop.append(loop)
        with self.assertRaises(ValueError):
            WireJsonResponse(loop, safe=False)


class ActiveViewBoundaryTests(SimpleTestCase):
    """The active-view GET and the stream's first event sanitise a field no site knows about."""

    PAYLOAD = {'view_type': 'STANDBY', 'made_up': {'deep': [math.nan, math.inf]}}

    def test_get_active_view_strict_parses(self):
        with patch('core.views.active_view.build_active_view_payload', return_value=self.PAYLOAD), \
                patch('core.views.active_view.get_state', return_value={}):
            response = Client().get(reverse('active_view_api'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(strict_loads(response.content.decode())['made_up'], {'deep': ['NaN', 'Infinity']})

    def test_the_stream_initial_event_strict_parses(self):
        with patch('core.views.active_view.build_active_view_payload', return_value=self.PAYLOAD), \
                patch('core.views.active_view.get_state', return_value={}):
            response = Client().get(reverse('active_view_stream'))
            chunk = next(iter(response.streaming_content))
            response.close()
        text = chunk.decode() if isinstance(chunk, bytes) else chunk
        self.assertEqual(strict_loads(sse_body(text))['made_up'], {'deep': ['NaN', 'Infinity']})


class GenericFieldReadTests(DataDirMixin, SimpleTestCase):
    """`GET /api/gm/data/<path>?field=` sanitises authored `.nan` and `.inf`."""

    def _read(self, text, field):
        self.put_file('campaign/x.yaml', text)
        response = self.client.get('/api/gm/data/campaign/x.yaml', {'field': field})
        self.assertEqual(response.status_code, 200)
        return strict_loads(response.content.decode())

    def test_a_non_finite_scalar_is_spelled(self):
        self.assertEqual(self._read('size: .nan\n', 'size'), {'value': 'NaN'})
        self.assertEqual(self._read('size: .inf\n', 'size'), {'value': 'Infinity'})
        self.assertEqual(self._read('size: -.inf\n', 'size'), {'value': '-Infinity'})

    def test_a_nested_mapping_is_spelled(self):
        self.assertEqual(
            self._read('box:\n  w: .inf\n  h: 4\n  pts: [1, .nan]\n', 'box'),
            {'value': {'w': 'Infinity', 'h': 4, 'pts': [1, 'NaN']}},
        )

    def test_a_finite_value_is_unchanged(self):
        self.assertEqual(self._read('size: 12.5\n', 'size'), {'value': 12.5})
