"""DataLoader.load_all_locations() cache picks up changes made directly on disk."""
import os
import tempfile
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase

from core import data_loader
from core.data_loader import DataLoader


def _slugs(tree):
    return [n['slug'] for n in tree]


class LocationsCacheDiskChangeTests(SimpleTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self._system('sol', 'Sol')
        self.loader = DataLoader(str(self.root))
        # check the disk on every call so tests don't wait out the throttle
        patcher = mock.patch.object(data_loader, 'LOCATIONS_RECHECK_SECONDS', 0)
        patcher.start()
        self.addCleanup(patcher.stop)

    def _system(self, slug, name):
        d = self.root / 'galaxy' / slug
        d.mkdir(parents=True, exist_ok=True)
        (d / 'location.yaml').write_text(f'name: "{name}"\ntype: "system"\n')
        return d

    def test_new_directory_on_disk_is_picked_up(self):
        self.assertEqual(_slugs(self.loader.load_all_locations()), ['sol'])
        self._system('tau-ceti', 'Tau Ceti')
        self.assertEqual(_slugs(self.loader.load_all_locations()), ['sol', 'tau-ceti'])

    def test_edited_file_is_picked_up(self):
        self.assertEqual(self.loader.load_all_locations()[0]['name'], 'Sol')
        f = self.root / 'galaxy' / 'sol' / 'location.yaml'
        f.write_text('name: "Sol Prime"\ntype: "system"\n')
        st = f.stat()
        os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns + 10_000_000))  # coarse-mtime filesystems
        self.assertEqual(self.loader.load_all_locations()[0]['name'], 'Sol Prime')

    def test_removed_directory_is_dropped(self):
        self._system('tau-ceti', 'Tau Ceti')
        self.assertEqual(len(self.loader.load_all_locations()), 2)
        for p in (self.root / 'galaxy' / 'tau-ceti').iterdir():
            p.unlink()
        (self.root / 'galaxy' / 'tau-ceti').rmdir()
        self.assertEqual(_slugs(self.loader.load_all_locations()), ['sol'])

    def test_unchanged_disk_reuses_cache(self):
        self.loader.load_all_locations()
        with mock.patch.object(self.loader, '_build_all_locations', wraps=self.loader._build_all_locations) as build:
            self.loader.load_all_locations()
            self.loader.load_all_locations()
        build.assert_not_called()

    def test_recheck_is_throttled(self):
        self.loader.load_all_locations()
        with mock.patch.object(data_loader, 'LOCATIONS_RECHECK_SECONDS', 3600):
            self._system('tau-ceti', 'Tau Ceti')
            self.assertEqual(_slugs(self.loader.load_all_locations()), ['sol'])
            self.loader.invalidate_locations_cache()
            self.assertEqual(_slugs(self.loader.load_all_locations()), ['sol', 'tau-ceti'])
