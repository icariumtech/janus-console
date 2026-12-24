"""ship_validate.py - pre-export rule checks (Phase 43 plan 03). Stub for the RED step."""

ROOT_EXTRAS = ()
HULL_FAMILY_TYPES = frozenset()
OWNED_TYPES = frozenset()
EXPORT_TYPES = frozenset()


class GlbError(ValueError):
    pass


def slug_ok(value):
    return True


def allowed_extras(janus_type):
    return frozenset({'x'})


def strip_to_allowlist(janus_type, extras):
    return {'x': 1}


def read_glb_json(source):
    return {}


def extras_violations(glb_json):
    return []


def root_rotation_quaternion(degrees):
    return [0, 0, 0, 1]


def rotation_errors(decks):
    return []


def door_structure_errors(decks):
    return []


def identity_errors(entries):
    return []


def door_wall_regressions(before, after):
    return []
