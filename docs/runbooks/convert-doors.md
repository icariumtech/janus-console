# Runbook: convert icarium doors to fixed position

Phase 37 makes fixed-position doors with explicit ids the only door form. A deckplan that still uses
relational placement (`along`), or has a door with no `id`, is refused on save and shows a fault screen
on render. `convert_doors` rewrites every `deckplan.yaml` under the data directory and migrates the live
door status to the new ids. This page is for a person to follow on the icarium host. Nothing in the
phase runs it.

**One-way step.** The real run rewrites the live campaign data, which is not in git. Take the backup in
step 2 first. There is no undo other than that archive.

## When to run

Right after deploying the image that contains `convert_doors`, before any session. Between the deploy and
the conversion, unconverted maps show the fault screen to players. That few-minute gap is accepted.

Run one conversion at a time. The command has no lock, so two runs at once can write the same file or the
same state twice.

Host layout assumed: `/opt/stacks/janus` holds `compose.yml`, `data/`, `var/` and `db.sqlite3`; the compose
services are `app` and `mcp`; the image entrypoint runs any command it is given. Only a person on the host
can confirm this, which is why the first run is always `--dry-run`.

## Steps

1. On the host, change to the stack directory: `cd /opt/stacks/janus`
2. Back up the data and the live state (one-way step, do not skip): `tar czf janus-backup-$(date +%Y%m%d-%H%M).tar.gz data var`
3. Deploy the new image: `docker compose pull` then `docker compose up -d`
4. Dry-run against the running app, saved to a file: `docker compose exec app python manage.py convert_doors --dry-run | tee convert-dry-run.log`
   Read the log before going on. Look for:
   - no errors: the command stops with `Nothing was written` and a list when a deckplan cannot be converted (fix those and run the dry-run again)
   - the `TOTAL:` line: files, changed, pinned and converted counts that match what you expect for the campaign
   - no `ambiguous key` lines under `State:` (an ambiguous old status key is left unchanged and needs a manual look)
   - any `BROKEN -> DAMAGED` lines are expected: the retired status word is rewritten
   - `RESULT: N file(s) would be changed (dry run, nothing written)`
5. Only after the backup exists and the dry-run is clean, stop BOTH services: `docker compose stop app mcp`
   The app process holds door state in memory and would write the old keys back over the migrated state.
   The mcp service writes data files. Nothing may be running between the state migration and the restart.
6. Run the real conversion in a one-off container: `docker compose run --rm --no-deps app python manage.py convert_doors | tee convert-run.log`
   Keep the log: it holds the old key to new id lines. Use `run`, not `exec`, because `exec` needs a running
   container. The entrypoint runs the command it is given, so this skips migrations and the web server, and
   the bind mounts are the same as the running service.
7. Verify before anything restarts: `docker compose run --rm --no-deps app python manage.py convert_doors --check`
   It must exit 0 and print `RESULT: unchanged`.
8. Restart both services straight away: `docker compose up -d`
   The new processes read the migrated state and the converted maps. The old in-memory state and payload
   cache went away with the old processes.
9. Open the GM console and the player terminal on a converted ship and compare door positions and states
   with what you saw before. A door that shows the wrong state is a state key that was not migrated: look
   it up in `convert-run.log`.
10. Rollback: stop both services again with `docker compose stop`, then restore the archive from step 2 (`tar xzf janus-backup-<stamp>.tar.gz`
    in `/opt/stacks/janus`), then set the compose image to the previous tag and `docker compose up -d`.
    The new image refuses relational placement, so do not restore the old data under the new image.

## Notes

- The command never runs automatically at container start. It only runs when someone runs it.
- The cronus and demeter `model.glb` files carry the older door data until they are re-exported with
  `tools/blender/ship.sh import <slug>` then `tools/blender/ship.sh export <slug>`. A new export carries no door
  data (the app reads doors from the YAML), so the hologram door status for those two ships stays stale until then.
- Ship deckplans are picked up by the same run: it converts every `deckplan.yaml` under the data directory.
- To convert one deckplan only, add `--file <path relative to the data directory>` (repeatable).
