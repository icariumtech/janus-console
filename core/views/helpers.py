"""
Shared request plumbing for API views.

Every JSON POST endpoint used to hand-roll the same method guard and body
parsing; these decorators centralize that so handlers only contain their
actual logic. Responses match the legacy hand-rolled shapes exactly
(JSON error bodies, 405/400 statuses).
"""
import functools
import json

from django.core.serializers.json import DjangoJSONEncoder
from django.http import JsonResponse

from core.token_guard import is_gm_request
from core.wire_json import has_non_finite, wire_non_finite


def post_only(view_func):
    """Reject non-POST requests with the standard JSON 405 response."""
    @functools.wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if request.method != 'POST':
            return JsonResponse({'error': 'Method not allowed'}, status=405)
        return view_func(request, *args, **kwargs)
    return wrapper


def gm_only(view_func):
    """Refuse any caller that is not a GM with the standard JSON 403 response.

    The role test is `core.token_guard.is_gm_request` (authenticated and `is_staff`),
    shared with the move guard so both agree on who the GM is (T-40-45).
    """
    @functools.wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if not is_gm_request(request):
            return JsonResponse({'error': 'GM login required'}, status=403)
        return view_func(request, *args, **kwargs)
    return wrapper


def post_json(view_func):
    """Enforce POST and parse request.body as JSON.

    The parsed body is passed to the view as its second positional
    argument: ``def view(request, data, ...)``.
    """
    @functools.wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if request.method != 'POST':
            return JsonResponse({'error': 'Method not allowed'}, status=405)
        try:
            data = json.loads(request.body)
        except (json.JSONDecodeError, ValueError):
            return JsonResponse({'error': 'Invalid JSON'}, status=400)
        return view_func(request, data, *args, **kwargs)
    return wrapper


class WireJsonResponse(JsonResponse):
    """
    A `JsonResponse` whose body always strict-parses (the plan 38 wire form, widened by quick 261204-cq4).

    Django's default `allow_nan=True` writes a bare NaN or Infinity for an authored `.nan` or `.inf`, which a
    browser `JSON.parse` refuses. Each non-finite float travels as the string 'NaN', 'Infinity' or
    '-Infinity' instead (`core.wire_json.wire_non_finite`). A clean payload is dumped once and is
    byte-identical to `JsonResponse`; only a payload that fails strict dumping is sanitised and dumped again.
    Every JSON response that can carry authored numbers should use this class.
    """

    def __init__(self, data, encoder=DjangoJSONEncoder, safe=True, json_dumps_params=None, **kwargs):
        params = {'allow_nan': False, **(json_dumps_params or {})}
        try:
            super().__init__(data, encoder=encoder, safe=safe, json_dumps_params=params, **kwargs)
        except ValueError:
            if not has_non_finite(data):
                raise
            super().__init__(
                wire_non_finite(data), encoder=encoder, safe=safe, json_dumps_params=params, **kwargs)
