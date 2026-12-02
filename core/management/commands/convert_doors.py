"""
convert_doors: pin door ids and replace `along` doors by fixed positions in every deckplan.yaml
under settings.DATA_DIR (Phase 37, DOOR-01).

Usage:
    python manage.py convert_doors --dry-run                 # report only, writes nothing
    python manage.py convert_doors --check                   # dry-run, exits non-zero if anything would change
    python manage.py convert_doors --stage pin               # only add ids
    python manage.py convert_doors --stage convert           # only replace along / rewrite BROKEN (ids must exist)
    python manage.py convert_doors --file ships/cronus/deckplan.yaml
    docker compose exec app python manage.py convert_doors --dry-run     # app running: dry-run and check only
    docker compose run --rm --no-deps app python manage.py convert_doors # app stopped: the real run

Every file is planned and verified in memory first; any error in any file aborts the run before a
file is written. Each write is an atomic temp-file replace, so an interrupted run is finished by
running the command again. Nothing runs this command automatically.
"""
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from core.door_convert import STAGES, convert_text
from core.views import gm_data_files

DECKPLAN_NAME = 'deckplan.yaml'


class Command(BaseCommand):
    help = (
        'Convert every deckplan.yaml under the data directory to fixed-position doors with explicit ids '
        '(see docs/runbooks/convert-doors.md).'
    )

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Report what would change; write nothing.')
        parser.add_argument(
            '--check',
            action='store_true',
            help='Dry-run that exits non-zero when anything would change.',
        )
        parser.add_argument(
            '--stage',
            choices=STAGES,
            default='all',
            help='pin: add ids only. convert: replace along and rewrite BROKEN (ids must exist). all: both.',
        )
        parser.add_argument(
            '--file',
            action='append',
            default=[],
            metavar='PATH',
            help='Convert only this deckplan, a path relative to the data directory (repeatable).',
        )

    def handle(self, *args, **options):
        stage = options['stage']
        check = options['check']
        dry_run = options['dry_run'] or check
        data_root = Path(settings.DATA_DIR).resolve()

        paths = self._gather(data_root, options['file'])
        if not paths:
            self.stdout.write(f'No {DECKPLAN_NAME} files found under {data_root}.')
            return

        plans, errors = self._plan(paths, stage)
        if errors:
            raise CommandError('Nothing was written. Fix these and run again:\n' + '\n'.join(errors))

        self._report(plans)
        changed = [plan for plan in plans if plan['result'].changed]

        if check and changed:
            raise CommandError(f'{len(changed)} file(s) would change.')
        if dry_run:
            return

        for plan in changed:
            gm_data_files.safe_write_yaml(plan['path'], plan['result'].text)

    # ------------------------------------------------------------------
    # Gathering
    # ------------------------------------------------------------------

    def _gather(self, data_root, selections):
        """Resolved deckplan paths inside the data directory as `(resolved, display)`, sorted, no duplicates."""
        if selections:
            candidates = [((data_root / selection), selection) for selection in selections]
        else:
            candidates = [(path, path.relative_to(data_root).as_posix()) for path in sorted(data_root.glob(f'**/{DECKPLAN_NAME}'))]

        found, seen = [], set()
        for candidate, display in candidates:
            resolved = candidate.resolve()
            if not resolved.is_relative_to(data_root):
                self.stdout.write(self.style.WARNING(f'Skipping {display}: resolves outside the data directory.'))
                continue
            if not resolved.is_file():
                if selections:
                    raise CommandError(f'--file {display}: no such file under the data directory.')
                continue
            if resolved in seen:
                continue
            seen.add(resolved)
            found.append((resolved, display))
        return found

    # ------------------------------------------------------------------
    # Planning (nothing is written here)
    # ------------------------------------------------------------------

    def _plan(self, paths, stage):
        plans, errors = [], []
        for path, display in paths:
            text = path.read_text(encoding='utf-8')
            result = convert_text(text, stage=stage)
            if result.errors:
                errors.extend(f'{display}: {message}' for message in result.errors)
                continue
            plans.append({'path': path, 'display': display, 'result': result})
        return plans, errors

    # ------------------------------------------------------------------
    # Reporting
    # ------------------------------------------------------------------

    def _report(self, plans):
        totals = {'changed': 0, 'pinned': 0, 'converted': 0, 'status_rewrites': 0}
        for plan in plans:
            result = plan['result']
            self.stdout.write(
                f"{plan['display']}: pinned={len(result.pinned)} converted={len(result.converted)} "
                f'status_rewrites={result.status_rewrites}' + ('' if result.changed else ' (unchanged)')
            )
            for _deck, _index, old_key, new_id in result.pinned:
                self.stdout.write(f'  {old_key} -> {new_id}')
            totals['changed'] += int(result.changed)
            totals['pinned'] += len(result.pinned)
            totals['converted'] += len(result.converted)
            totals['status_rewrites'] += result.status_rewrites
        self.stdout.write(
            f"TOTAL: files={len(plans)} changed={totals['changed']} pinned={totals['pinned']} "
            f"converted={totals['converted']} status_rewrites={totals['status_rewrites']}"
        )
