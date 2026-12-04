"""
Wire form for non-finite numbers (identity stubs: RED phase, replaced by the real implementation next).
"""
import json


def has_non_finite(value) -> bool:
    return False


def wire_non_finite(value):
    return value


def dumps_wire(data, **kwargs):
    kwargs.setdefault('default', str)
    return json.dumps(data, **kwargs)
