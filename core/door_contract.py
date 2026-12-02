"""
Door contract (Phase 37): the one Python definition of the door-status list and the structural door rules.

SKELETON for the RED commit: every rule below is a stub so the tests fail on their assertions.
"""
from typing import NamedTuple

DOOR_STATUSES = frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})

ISSUE_CODES = ('along', 'missing-position', 'missing-id', 'duplicate-id', 'unknown-status')


class DoorIssue(NamedTuple):
    code: str
    label: str
    deck_id: object
    message: str


def door_label(door, deck_id, index):
    return ''


def structural_errors(decks):
    return []


def check_deckplan_data(data):
    return []


class DoorStructureError(ValueError):
    def __init__(self, issues=()):
        self.issues = list(issues)
        super().__init__('')


def log_door_issues(source, version, issues):
    return None


def reset_door_warnings():
    return None
