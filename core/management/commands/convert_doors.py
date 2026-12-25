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

import yaml
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from core import active_view_store
from core.door_contract import DoorStructureError
from core.door_convert import STAGES, convert_text
from core.door_state_migrate import merge_id_maps, migrate_door_status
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

        # The door status keys follow the pinned ids (D-02). Ids exist only after a pin, so the stages
        # that pin are the ones that migrate the state.
        migrates_state = stage in ('pin', 'all')
        id_maps = merge_id_maps(plan['result'].id_map for plan in plans)
        state_change = self._preview_state(id_maps) if migrates_state else None

        state_changed = bool(state_change and state_change.changed)
        pending = bool(changed) or state_changed

        if check and pending:
            self.stdout.write('RESULT: changes pending (check mode, nothing written)')
            raise CommandError(f'{len(changed)} file(s) and/or the door state would change.')
        if dry_run:
            self.stdout.write(
                f'RESULT: {len(changed)} file(s) would be changed (dry run, nothing written)'
                if pending
                else 'RESULT: unchanged'
            )
            return

        # State first, files second: an interrupted run leaves files that still list their old keys,
        # so running the command again finishes the job.
        if state_changed:
            self._migrate_state(id_maps)
        self._write_files(changed, stage)

        if pending:
            self.stdout.write(
                self.style.WARNING(
                    'Restart the server now: a running server holds the old door state in memory and '
                    'would write it back over the migrated state on its next change.'
                )
            )
            self.stdout.write(f'RESULT: changed ({len(changed)} file(s) written, state migrated={state_changed})')
        else:
            self.stdout.write('RESULT: unchanged')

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
            try:
                text = path.read_text(encoding='utf-8')
            except (OSError, UnicodeDecodeError) as exc:
                errors.append(f'{display}: cannot read the file as UTF-8 text ({exc})')
                continue
            result = convert_text(text, stage=stage)
            if result.errors:
                errors.extend(f'{display}: {message}' for message in result.errors)
                continue
            plans.append({'path': path, 'display': display, 'result': result})
        return plans, errors

    def _write_files(self, changed, stage):
        """Write each changed file atomically; stop at the first failure (a rerun finishes the rest)."""
        written = []
        for plan in changed:
            try:
                # The pin stage keeps relational doors by design (D-15); every other stage must pass the check.
                gm_data_files.safe_write_yaml(
                    plan['path'], plan['result'].text, validate_doors=(stage != 'pin'))
            except (OSError, ValueError, yaml.YAMLError, DoorStructureError) as exc:
                done = ', '.join(written) or 'none'
                raise CommandError(
                    f"Could not write {plan['display']}: {exc}. Files written before the failure: {done}. "
                    'The door state was already migrated; fix the cause and run the command again to finish.'
                ) from exc
            written.append(plan['display'])
            self.stdout.write(f"Wrote {plan['display']}")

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

    # ------------------------------------------------------------------
    # Door state (ActiveView.encounter_door_status)
    # ------------------------------------------------------------------

    def _preview_state(self, id_maps):
        """What the migration would do to the current state; prints it. Writes nothing."""
        result = migrate_door_status(active_view_store.get_state().get('encounter_door_status'), id_maps)
        for old_key, new_id in result.renamed:
            self.stdout.write(f'State: {old_key} -> {new_id}')
        for old_key in result.ambiguous:
            candidates = ', '.join(sorted(id_maps[old_key]))
            self.stdout.write(
                self.style.WARNING(f'State: ambiguous key {old_key} maps to {candidates}; left unchanged.')
            )
        for key in result.broken_rewritten:
            self.stdout.write(f'State: {key} BROKEN -> DAMAGED')
        for key, value in result.unknown_values:
            self.stdout.write(self.style.WARNING(f'State: {key} has unknown status {value!r}; left unchanged.'))
        return result

    def _migrate_state(self, id_maps):
        """Apply the migration as one read-modify-write on the store."""
        def apply(state):
            result = migrate_door_status(state.get('encounter_door_status'), id_maps)
            return {'encounter_door_status': result.new_status}

        active_view_store.update_state_fn(apply)
