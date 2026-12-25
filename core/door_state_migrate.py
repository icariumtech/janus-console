"""
Door status key migration (Phase 37 Plan 05, D-02, D-06): pure, no I/O.

`ActiveView.encounter_door_status` is a flat dict keyed by door id. Before phase 37 a door without an
`id` was keyed by the id the normalizer derived (`a__b__index`); the conversion pins an explicit id
instead, so the stored keys must follow. A BROKEN status becomes DAMAGED in the same pass.
"""
from dataclasses import dataclass, field

from core.door_contract import DOOR_STATUSES

BROKEN = 'BROKEN'
DAMAGED = 'DAMAGED'


@dataclass
class MigrationResult:
    """Outcome of :func:`migrate_door_status`.

    ``renamed`` is ``[(old_key, new_id)]``; ``ambiguous`` lists old keys that map to more than one new
    id and were left unchanged; ``broken_rewritten`` lists the (final) keys whose BROKEN became
    DAMAGED; ``unknown_values`` is ``[(key, value)]`` for values outside the five statuses, kept as is.
    """
    new_status: object
    renamed: list = field(default_factory=list)
    ambiguous: list = field(default_factory=list)
    broken_rewritten: list = field(default_factory=list)
    unknown_values: list = field(default_factory=list)

    @property
    def changed(self):
        return bool(self.renamed or self.broken_rewritten)


def merge_id_maps(per_file_maps):
    """Combine per-file ``{old_key: new_id}`` maps into ``{old_key: {new_id, ...}}``."""
    merged = {}
    for id_map in per_file_maps:
        for old_key, new_id in id_map.items():
            merged.setdefault(old_key, set()).add(new_id)
    return merged


def migrate_door_status(door_status, id_maps):
    """Rename old derived keys to their pinned ids and rewrite BROKEN values to DAMAGED.

    A key already used as a new id is never treated as an old key. When both an old key and its new key
    are present the new key's value wins and the old key is dropped. A key with more than one candidate
    new id (two files) is left unchanged and reported. Idempotent.
    """
    if not isinstance(door_status, dict):
        return MigrationResult(new_status=door_status)

    result = MigrationResult(new_status={})
    all_new_ids = {new_id for candidates in id_maps.values() for new_id in candidates}
    renames = {}
    for key in door_status:
        candidates = id_maps.get(key)
        if not candidates or key in all_new_ids:
            continue
        if len(candidates) == 1:
            renames[key] = next(iter(candidates))
        else:
            result.ambiguous.append(key)

    new_status = {}
    for key, value in door_status.items():
        if key in renames:
            target = renames[key]
            result.renamed.append((key, target))
            if target in door_status:
                continue  # the new key's own value wins
            new_status[target] = value
        else:
            new_status[key] = value

    for key, value in new_status.items():
        if value == BROKEN:
            new_status[key] = DAMAGED
            result.broken_rewritten.append(key)
        elif not isinstance(value, str) or value not in DOOR_STATUSES:
            result.unknown_values.append((key, value))

    result.new_status = new_status
    return result
