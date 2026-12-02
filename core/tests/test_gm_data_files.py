"""
Structural refusal tests for the GM data write paths (Phase 37 Plan 07, DOOR-02, D-12).

safe_write_yaml is the one place that refuses a structurally invalid deckplan.yaml; every write path
(data PUT, PATCH, list-append, map-edit) goes through it. Every test works on a throwaway DATA_DIR.
"""
import json
import os
import tempfile
from pathlib import Path

import yaml
from django.test import SimpleTestCase, TestCase, override_settings

from core.door_contract import DoorStructureError
from core.views import gm_data_files

GOOD_DECKPLAN = (
    "name: Test\n"
    "decks:\n"
    "- id: d1\n"
    "  level: 1\n"
    "  rooms:\n"
    "  - {id: mess_hall, name: Mess Hall}\n"
    "  - {id: main_corridor, type: corridor}\n"
    "  doors:\n"
    "  - {id: mess_hall_door_0, rooms: [mess_hall, main_corridor], position: {x: 1.5, y: 2, angle: 90}, status: CLOSED}\n"
)

ALONG_DECKPLAN = GOOD_DECKPLAN.replace(
    "position: {x: 1.5, y: 2, angle: 90}", "along: 0.5")

DECKPLAN_PATH = 'ships/x/deckplan.yaml'


class DataDirMixin:
    """A throwaway DATA_DIR with helpers to put, read and PUT files."""

    def setUp(self):
        super().setUp()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.data_dir = Path(tmp.name).resolve()
        override = override_settings(DATA_DIR=str(self.data_dir))
        override.enable()
        self.addCleanup(override.disable)

    def put_file(self, rel, text):
        path = self.data_dir / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode('utf-8'))
        return path

    def read_bytes(self, rel):
        return (self.data_dir / rel).read_bytes()

    def api_put(self, rel, text):
        return self.client.put(f'/api/gm/data/{rel}', data=text, content_type='text/plain')


class DeckplanDoorRefusalTests(DataDirMixin, TestCase):
    """PUT of a deckplan.yaml with a structural door fault is a 400 that names the door and writes nothing."""

    def test_put_along_door_refused_naming_the_door(self):
        r = self.api_put(DECKPLAN_PATH, ALONG_DECKPLAN)
        self.assertEqual(r.status_code, 400)
        body = r.json()
        self.assertIn('mess_hall_door_0', body['error'])
        self.assertEqual(len(body['door_errors']), 1)
        self.assertIn('mess_hall_door_0', body['door_errors'][0])
        self.assertFalse((self.data_dir / DECKPLAN_PATH).exists())

    def test_refused_put_leaves_existing_file_byte_identical(self):
        self.put_file(DECKPLAN_PATH, GOOD_DECKPLAN)
        before = self.read_bytes(DECKPLAN_PATH)
        r = self.api_put(DECKPLAN_PATH, ALONG_DECKPLAN)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.read_bytes(DECKPLAN_PATH), before)

    def test_missing_id_door_is_named_by_its_rooms(self):
        text = GOOD_DECKPLAN.replace('id: mess_hall_door_0, ', '')
        r = self.api_put(DECKPLAN_PATH, text)
        self.assertEqual(r.status_code, 400)
        self.assertIn('[mess_hall, main_corridor]', r.json()['error'])

    def test_missing_position_refused(self):
        text = GOOD_DECKPLAN.replace(', position: {x: 1.5, y: 2, angle: 90}', '')
        r = self.api_put(DECKPLAN_PATH, text)
        self.assertEqual(r.status_code, 400)
        self.assertIn('mess_hall_door_0', r.json()['error'])

    def test_unknown_status_refused(self):
        r = self.api_put(DECKPLAN_PATH, GOOD_DECKPLAN.replace('CLOSED', 'AJAR'))
        self.assertEqual(r.status_code, 400)
        self.assertIn('mess_hall_door_0', r.json()['error'])

    def test_duplicate_id_across_decks_refused(self):
        text = GOOD_DECKPLAN + (
            "- id: d2\n"
            "  level: 2\n"
            "  rooms: []\n"
            "  doors:\n"
            "  - {id: mess_hall_door_0, position: {x: 0, y: 0, angle: 0}}\n"
        )
        r = self.api_put(DECKPLAN_PATH, text)
        self.assertEqual(r.status_code, 400)
        self.assertIn('already used', r.json()['error'])

    def test_valid_put_writes_the_file(self):
        r = self.api_put(DECKPLAN_PATH, GOOD_DECKPLAN)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.read_bytes(DECKPLAN_PATH).decode('utf-8'), GOOD_DECKPLAN)

    def test_non_deckplan_file_is_not_door_checked(self):
        # Same along door, but under another file name: not a deckplan, not checked.
        r = self.api_put('campaign/ship/ship.yaml', ALONG_DECKPLAN)
        self.assertEqual(r.status_code, 200)

    def test_invalid_yaml_still_reports_invalid_yaml(self):
        r = self.api_put(DECKPLAN_PATH, 'decks: [unclosed')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()['error'], 'Invalid YAML')


class SafeWriteYamlDoorTests(SimpleTestCase):
    """The validate_doors keyword is the only bypass, and it defaults to checking."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / 'deckplan.yaml'

    def test_default_refuses_along_door(self):
        with self.assertRaises(DoorStructureError) as ctx:
            gm_data_files.safe_write_yaml(self.path, ALONG_DECKPLAN)
        self.assertTrue(ctx.exception.issues)
        self.assertFalse(self.path.exists())

    def test_validate_doors_false_writes_an_along_door(self):
        gm_data_files.safe_write_yaml(self.path, ALONG_DECKPLAN, validate_doors=False)
        self.assertIn('along', self.path.read_text(encoding='utf-8'))

    def test_validate_doors_is_keyword_only(self):
        with self.assertRaises(TypeError):
            gm_data_files.safe_write_yaml(self.path, ALONG_DECKPLAN, False)

