"""
Wire form for non-finite numbers (plan 38-15, widened by quick task 261204-cq4).
Importable without Django (stdlib only).

JSON cannot carry NaN or infinity: a browser `JSON.parse` throws on the bare token and the whole event is
dropped for every viewer. So every non-finite float in a payload that reaches a browser travels as the
string 'NaN', 'Infinity' or '-Infinity' (the JavaScript spelling). Null or 0 would read as a plausible
value and hide the fault, so neither is used. A string in a numeric slot is never a valid number, so the
client refuses it and, for `rotation`, the fault classification (`normalized_rotation`) still reads it as
invalid. The loader never repairs the authored value (D-12, D-13).

- `has_non_finite(value)`   True when a list, tuple or dict (or the float itself) holds a non-finite float
- `wire_non_finite(value)`  `value` itself when clean, else a spelled copy; never mutates its argument
- `dumps_wire(data)`        `json.dumps` that tries strict first and sanitises only when that fails

The traversal is iterative: no recursion, so no RecursionError, and no depth cap (review IN-02: the old
cap of 8 let a NaN nested deeper reach the wire bare). A visited set (scan) and a memo (copy) make a
self-referencing authored structure terminate, and a sub-object referenced twice is scanned once and
copied once.
"""
import json
import math

_SPELLING = {'nan': 'NaN', 'inf': 'Infinity', '-inf': '-Infinity'}


def _spell(value: float) -> str:
    """The JavaScript spelling of a non-finite float."""
    if math.isnan(value):
        return _SPELLING['nan']
    return _SPELLING['inf'] if value > 0 else _SPELLING['-inf']


def has_non_finite(value) -> bool:
    """True for a non-finite float, or a list, tuple or dict holding one at any depth. Cycle safe."""
    if isinstance(value, float):
        return not math.isfinite(value)
    seen = set()
    stack = [value]
    while stack:
        current = stack.pop()
        if isinstance(current, (list, tuple)):
            children = current
        elif isinstance(current, dict):
            children = current.values()
        else:
            continue
        if id(current) in seen:
            continue
        seen.add(id(current))
        for child in children:
            if isinstance(child, float):
                if not math.isfinite(child):
                    return True
            elif isinstance(child, (list, tuple, dict)):
                stack.append(child)
    return False


def wire_non_finite(value):
    """
    The JSON-safe wire form of `value`: every non-finite float replaced by its spelling.

    Returns `value` itself when nothing in it is non-finite (so a clean payload is never copied) and never
    mutates its argument. Dicts stay dicts; lists and tuples come back as lists; every other value is passed
    through as the same object. A self-referencing structure yields a copy with the same cycle shape.
    """
    if isinstance(value, float):
        return _spell(value) if not math.isfinite(value) else value
    if not has_non_finite(value):
        return value
    memo = {}

    def shell(container):
        copy = {} if isinstance(container, dict) else []
        memo[id(container)] = copy
        return copy

    root = shell(value)
    work = [value]
    while work:
        source = work.pop()
        target = memo[id(source)]
        if isinstance(source, dict):
            for key, child in source.items():
                target[key] = _convert(child, memo, shell, work)
        else:
            for child in source:
                target.append(_convert(child, memo, shell, work))
    return root


def _convert(child, memo, shell, work):
    """One child of a container being copied: a spelled float, a (possibly new) copy, or the same object."""
    if isinstance(child, float):
        return _spell(child) if not math.isfinite(child) else child
    if isinstance(child, (list, tuple, dict)):
        known = memo.get(id(child))
        if known is not None:
            return known
        copy = shell(child)
        work.append(child)
        return copy
    return child


def dumps_wire(data, **kwargs):
    """
    `json.dumps(data, default=str, **kwargs)` that always strict-parses in a browser.

    Tries `allow_nan=False` first, so a clean payload takes the C-speed path, is never copied and is
    byte-identical to the old call. Only a payload that fails is sanitised with `wire_non_finite` and dumped
    once more; a second ValueError (a true cycle) propagates, as `json.dumps` does today.
    """
    kwargs.setdefault('default', str)
    kwargs.pop('allow_nan', None)
    try:
        return json.dumps(data, allow_nan=False, **kwargs)
    except ValueError:
        return json.dumps(wire_non_finite(data), allow_nan=False, **kwargs)
