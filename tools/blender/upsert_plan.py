"""upsert_plan.py - the pure merge policy of a re-import: what to create, update, keep and remove.

Pure Python (stdlib plus `shapes`), no `bpy`: the policy is unit-tested in git on any machine.

Inputs
    yaml_items   {janus_id: {kind, values}}   what deckplan.yaml says now (the owned snapshot)
    scene_items  {janus_id: {kind, shape, baseline, error}}
                 what the master holds: `shape` is the `shapes.Shape` read back from the object (None when the
                 object could not be read, with `error` set), `baseline` the values stored at the last import.

Policy (D-01, D-05)
    rooms, doors, decks (`room:`, `door:`, `deck:`)   YAML wins. An id only in the YAML is created, one only in
        the scene is removed, one in both is kept when the object already equals the YAML and updated otherwise.
        An update of an object that was hand-moved or hand-reshaped (it differs from its baseline) is also
        reported in `overwritten` with the changed fields; an update where only the YAML changed is not.
    hull outlines and holes (`hull:`)   Blender wins. An id only in the YAML is created; one in both is always
        kept as Blender has it, and a difference to the YAML is a `hull_conflicts` entry when the YAML side was
        edited too (it differs from the baseline); an id only in the scene is kept with a warning. A hull id
        never appears in `update`, `remove` or `overwritten`.
    anything else (props, starter hull, engines, untagged objects)   never owned here, never listed.

Every list is sorted by id, so the report is stable.
"""
from typing import NamedTuple

import shapes

ROOM_PREFIXES = ('room', 'door', 'deck')
HULL_PREFIX = 'hull'
OWNED_PREFIXES = ROOM_PREFIXES + (HULL_PREFIX,)


class UpsertPlan(NamedTuple):
    create: list           # ids to build
    update: list           # ids whose object is rebuilt or moved from the YAML
    keep: list             # ids left alone (descriptive properties still refresh)
    remove: list           # ids whose object is deleted
    overwritten: list      # [{id, fields, from, to}] hand edits an update replaces
    hull_conflicts: list   # [{id, fields, scene, yaml}] a YAML hull edit Blender did not take
    warnings: list


def _prefix(jid):
    return jid.split(':', 1)[0]


def _deck_fields(a, b):
    return [f for f in ('level',) if a.get(f) != b.get(f)]


def _same(kind, values, shape):
    """True when the read-back `shape` equals the YAML `values` of `kind`."""
    if kind == 'deck':
        return shape.kind == 'deck' and not _deck_fields(values, shape.values)
    return shapes.same_shape(kind, values, shape)


def _fields(kind, reference, shape):
    """The field names in which `shape` differs from the `reference` values (['shape'] for a change of kind)."""
    if kind == 'deck':
        return _deck_fields(reference, shape.values)
    return shapes.shape_fields(kind, reference, shape)


def _room_item(jid, yaml_item, scene_item, out):
    """YAML wins for a room, a door or a deck."""
    kind, values = yaml_item['kind'], yaml_item['values']
    if scene_item.get('error') or scene_item.get('shape') is None:
        out['update'].append(jid)
        out['warnings'].append(f"{jid}: the object could not be read ({scene_item.get('error') or 'no geometry'}); "
                               'it is rebuilt from deckplan.yaml')
        return
    shape = scene_item['shape']
    if _same(kind, values, shape):
        out['keep'].append(jid)
        return
    out['update'].append(jid)
    baseline = scene_item.get('baseline')
    if baseline is None:
        out['overwritten'].append({'id': jid, 'fields': _fields(kind, values, shape), 'from': shape.values, 'to': values})
    elif not _same(kind, baseline, shape):
        out['overwritten'].append({'id': jid, 'fields': _fields(kind, baseline, shape),
                                   'from': shape.values, 'to': values})


def _hull_item(jid, yaml_item, scene_item, out):
    """Blender wins for a hull outline or hole; a YAML edit it did not take is reported (A5b)."""
    out['keep'].append(jid)
    if scene_item.get('error') or scene_item.get('shape') is None:
        out['warnings'].append(f"{jid}: the hull object could not be read ({scene_item.get('error') or 'no geometry'}); "
                               'it is kept as it is, and export refuses until it is fixed')
        return
    kind, values = yaml_item['kind'], yaml_item['values']
    shape = scene_item['shape']
    if _same(kind, values, shape):
        return
    baseline = scene_item.get('baseline')
    yaml_edited = baseline is None or not shapes.same_values(kind, values, baseline)
    if yaml_edited:
        out['hull_conflicts'].append({'id': jid, 'fields': _fields(kind, values, shape),
                                      'scene': shape.values, 'yaml': values})


def plan_upsert(yaml_items, scene_items):
    """Decide create, update, keep and remove for every owned id. See the module docstring for the policy."""
    out = {name: [] for name in UpsertPlan._fields}
    ids = sorted({j for j in list(yaml_items) + list(scene_items) if _prefix(j) in OWNED_PREFIXES})
    for jid in ids:
        in_yaml, in_scene = jid in yaml_items, jid in scene_items
        if _prefix(jid) == HULL_PREFIX:
            if in_yaml and not in_scene:
                out['create'].append(jid)
            elif in_yaml and in_scene:
                _hull_item(jid, yaml_items[jid], scene_items[jid], out)
            else:
                out['keep'].append(jid)
                out['warnings'].append(
                    f'{jid}: the hull object has no polygon in deckplan.yaml; Blender keeps it, and export refuses '
                    'until the object is deleted or the polygon is restored in the YAML')
        elif in_yaml and not in_scene:
            out['create'].append(jid)
        elif in_scene and not in_yaml:
            out['remove'].append(jid)
        else:
            _room_item(jid, yaml_items[jid], scene_items[jid], out)
    return UpsertPlan(**out)
