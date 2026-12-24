"""upsert_plan.py - stub, replaced by the implementation."""
from typing import NamedTuple


class UpsertPlan(NamedTuple):
    create: list
    update: list
    keep: list
    remove: list
    overwritten: list
    hull_conflicts: list
    warnings: list


def plan_upsert(yaml_items, scene_items):
    raise NotImplementedError
