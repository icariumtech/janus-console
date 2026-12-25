#!/usr/bin/env bash
# ship.sh - the one command line for the Blender ship master data/ships/<slug>/ship.blend.
#
#   ship.sh import <slug> [--ship-dir DIR] [--work-dir DIR] [--dry-run]
#   ship.sh check  <slug> [--ship-dir DIR] [--work-dir DIR]
#   ship.sh export <slug> [--ship-dir DIR] [--work-dir DIR] [--render [FILE]]
#
# import   builds the master from deckplan.yaml and model.yaml on the first run and merges the YAML into it on
#          later runs (rooms and doors follow the YAML by janus_id, the hull, engines and props are never
#          rebuilt). The report names every created, updated and removed id, every hand move the YAML overwrote
#          and every hull conflict. `--dry-run` applies everything in memory, prints the same report and saves
#          nothing.
# check    previews import (a dry run) and, when a master exists, also the export (Blender extract and the host
#          validation, no files written). It writes nothing under the ship directory; `check ok <slug>` on success.
# export   writes changes made in Blender back to deckplan.yaml (reshapes included), replaces the master by a copy
#          that follows them, and rebuilds model.glb from the hull family and props only. Steps: Blender pass 1
#          (export_ship.py extract -> <work>/<slug>.geometry.json), ship_writeback.py stage (validate, splice the
#          YAML in memory), Blender pass 2 (export_ship.py glb -> <work>/<slug>.new.blend and <work>/<slug>.new.glb),
#          ship_writeback.py commit (deckplan.yaml, then ship.blend, then model.glb).
#
# The old `build` command is retired: run `import`, edit in Blender, then `export`.
#
# Exit 0 ok, non-zero on any failure (the first failing step stops the run; an export then writes nothing), 2 for a
# usage error. Blender runs on Windows under WSL: set BLENDER to override the exe path. Every Blender call goes
# through one function that carries --python-exit-code 1 and --disable-autoexec, writes the output to a log file
# and returns Blender's own exit status (never a pipe's). The log is <work-dir>/<slug>.log.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
BLENDER="${BLENDER:-/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"

usage() {
  {
    echo "usage: ship.sh import <slug> [--ship-dir DIR] [--work-dir DIR] [--dry-run]"
    echo "       ship.sh check  <slug> [--ship-dir DIR] [--work-dir DIR]"
    echo "       ship.sh export <slug> [--ship-dir DIR] [--work-dir DIR] [--render [FILE]]"
  } >&2
  exit 2
}

# A path as the Blender binary wants it: Windows form for a .exe under WSL, unchanged otherwise.
native() {
  case "${BLENDER,,}" in
    *.exe) wslpath -w "$1" ;;
    *) printf '%s\n' "$1" ;;
  esac
}

# blender_run <master.blend|""> <script.py> <script args...>: one Blender call, full output in the log, the key
# lines shown, Blender's own exit status returned. An empty master starts from factory settings (a first import);
# a master is opened as Blender's file argument. When `result` names a file, the last SHIP_RESULT line is kept there.
blender_run() {
  local master="$1" script="$2" status=0 open=(--factory-startup)
  shift 2
  if [[ -n "$master" ]]; then open=("$(native "$master")"); fi
  "$BLENDER" --background "${open[@]}" --python-exit-code 1 --disable-autoexec \
    --python "$(native "$script")" -- "$@" >"$log.part" 2>&1 || status=$?
  cat "$log.part" >>"$log"
  local show='^(SHIP_RESULT|SHIP_ERROR|SHIP_WARN)|Error|Traceback'
  if [[ -n "${result:-}" ]]; then show='^(SHIP_ERROR|SHIP_WARN)|Error|Traceback'; fi   # the report prints SHIP_RESULT
  grep -E "$show" "$log.part" | tail -n 40 >&2 || true
  if [[ -n "${result:-}" ]]; then
    { grep '^SHIP_RESULT ' "$log.part" | tail -n 1 | sed 's/^SHIP_RESULT //' >"$result"; } || true
  fi
  rm -f "$log.part"
  return "$status"
}

# host_run <command...>: a host step (Node or Python), full output to the log, the last lines to the terminal, the
# command's own exit status returned. On success a line that names this run's temporary directory is left out (it only
# announces a temporary output file). On failure every line is shown, the run directory written as <run>, so an
# error that names a file under it is never lost, and one line points to the log. The directory is replaced
# literally (bash pattern substitution with a quoted pattern: no sed, no eval), so & # and spaces in --work-dir are safe.
host_run() {
  local status=0 line
  "$@" >"$log.part" 2>&1 || status=$?
  cat "$log.part" >>"$log"
  {
    if [[ -z "$run_dir" ]]; then
      cat "$log.part"
    elif ((status == 0)); then
      grep -vF "$run_dir" "$log.part"
    else
      while IFS= read -r line || [[ -n "$line" ]]; do printf '%s\n' "${line//"$run_dir"/<run>}"; done <"$log.part"
    fi
  } | tail -n 40 >&2 || true
  rm -f "$log.part"
  if ((status != 0)); then echo "ship.sh: a step failed (exit $status); its full output is in $log" >&2; fi
  return "$status"
}

cmd="${1:-}"
case "$cmd" in
  import | check | export) ;;
  build)
    echo "ship.sh: 'build' was retired. Run 'ship.sh import <slug>' to build or update the master, edit it in Blender, then run 'ship.sh export <slug>'." >&2
    exit 2 ;;
  *) usage ;;
esac
slug="${2:-}"
[[ "$slug" =~ ^[a-z0-9][a-z0-9_-]{0,63}$ ]] || { echo "ship.sh: '$slug' is not a valid ship slug (lowercase letters, digits, _ and -)" >&2; exit 2; }
shift 2

ship_dir="$repo/data/ships/$slug"
work="$here/out"
render=""
dry_run=""
while (($#)); do
  case "$1" in
    --ship-dir) (($# >= 2)) && [[ -n "$2" ]] || usage; ship_dir="$2"; shift 2 ;;
    --work-dir) (($# >= 2)) && [[ -n "$2" ]] || usage; work="$2"; shift 2 ;;
    --dry-run)
      [[ "$cmd" == import ]] || { echo "ship.sh: --dry-run belongs to 'import' ('check' is always a dry run)" >&2; usage; }
      dry_run=1; shift ;;
    --render)
      [[ "$cmd" == export ]] || { echo "ship.sh: --render belongs to 'export'" >&2; usage; }
      if (($# >= 2)) && [[ "$2" != --* ]]; then render="$2"; shift 2; else render="$here/renders/$slug.png"; shift; fi ;;
    *) echo "ship.sh: unknown option '$1'" >&2; usage ;;
  esac
done

[[ -d "$ship_dir" ]] || { echo "ship.sh: ship directory '$ship_dir' does not exist" >&2; exit 2; }
ship_dir="$(cd "$ship_dir" && pwd)"
master="$ship_dir/ship.blend"
result=""

run_dir=""

# ---------------------------------------------------------------- export
do_export() {
  [[ -f "$master" ]] || { echo "ship.sh: $master does not exist; run ship.sh import $slug first" >&2; exit 2; }
  mkdir -p "$work"
  work="$(cd "$work" && pwd)"

  log="$work/$slug.log"
  local geometry="$work/$slug.geometry.json"
  local new_blend="$work/$slug.new.blend"
  local new_glb="$work/$slug.new.glb"
  local stage_json="$work/$slug.stage/stage.json"
  : >"$log"
  rm -rf "$geometry" "$new_blend" "$new_glb" "$work/$slug.stage"

  blender_run "$ship_dir/ship.blend" "$here/export_ship.py" extract --slug "$slug" --out "$(native "$geometry")"
  python3 "$here/ship_writeback.py" stage "$slug" --geometry "$geometry" --ship-dir "$ship_dir" --work-dir "$work"
  local glb_args=(glb --stage "$(native "$stage_json")" --out-blend "$(native "$new_blend")" --out-glb "$(native "$new_glb")")
  if [[ -n "$render" ]]; then glb_args+=(--render "$(native "$render")"); fi
  blender_run "$ship_dir/ship.blend" "$here/export_ship.py" "${glb_args[@]}"
  python3 "$here/ship_writeback.py" commit "$slug" --ship-dir "$ship_dir" --work-dir "$work" --blend-new "$new_blend" --glb-new "$new_glb"
  rm -f "$geometry" "$new_blend" "$new_glb"
  echo "ship.sh: exported $slug"
}

# ---------------------------------------------------------------- import and check
# Everything this run writes besides the log goes into one directory of its own, removed on exit (trap), so no file
# of an earlier run or of the ship directory is ever touched by the cleanup.
cleanup() {
  if [[ -n "$run_dir" ]]; then rm -rf "$run_dir"; fi
}

# report_import <result.json>: the merge report as plain lines, the part the GM acts on.
report_import() {
  python3 - "$1" "$slug" <<'PY'
import json
import sys

path, slug = sys.argv[1], sys.argv[2]
try:
    with open(path, encoding='utf-8') as fh:
        r = json.load(fh)
except (OSError, ValueError):
    sys.exit(0)
mode = r.get('mode', '?') + (' (dry run)' if r.get('dry_run') else '')
if r.get('mode') == 'reimport':
    kept = r.get('kept')
    print(f"ship.sh: {mode} of {slug}: {len(r.get('created', []))} created, {len(r.get('updated', []))} updated, "
          f"{kept} kept, {len(r.get('removed', []))} removed")
    for name in ('created', 'updated', 'removed'):
        for jid in r.get(name, []):
            print(f'  {name}: {jid}')
    for item in r.get('overwritten', []):
        print(f"  overwritten by the YAML: {item.get('id')} ({', '.join(item.get('fields', []))})")
    for item in r.get('hull_conflicts', []):
        print(f"  hull conflict, Blender shape kept: {item.get('id')} ({', '.join(item.get('fields', []))})")
else:
    print(f"ship.sh: {mode} of {slug}: {r.get('rooms', 0)} rooms, {r.get('doors', 0)} doors, "
          f"{r.get('plates', 0)} hull plates on {len(r.get('decks', []))} decks")
for line in r.get('warnings', []):
    print(f'  warning: {line}')
PY
}

# pending_merge <result.json>: success when the import preview would create, update or remove something.
pending_merge() {
  python3 - "$1" <<'PY'
import json
import sys

try:
    with open(sys.argv[1], encoding='utf-8') as fh:
        r = json.load(fh)
except (OSError, ValueError):
    sys.exit(1)
sys.exit(0 if r.get('created') or r.get('updated') or r.get('removed') else 1)
PY
}

# prepare_inputs: the host half of an import, written to the run directory: the normalised ship JSON (Node) and the
# owned snapshot (Python).
prepare_inputs() {
  [[ -f "$ship_dir/deckplan.yaml" ]] || { echo "ship.sh: $ship_dir/deckplan.yaml does not exist" >&2; exit 2; }
  mkdir -p "$work"
  work="$(cd "$work" && pwd)"
  log="$work/$slug.log"
  : >"$log"
  run_dir="$(mktemp -d "$work/.$slug.run.XXXXXX")"
  trap cleanup EXIT
  result="$run_dir/result.json"
  json="$run_dir/$slug.json"
  host_run env VITE_CJS_IGNORE_WARNING=1 node "$here/deckplan_to_json.mjs" "$slug" --ship-dir "$ship_dir" --out "$json"
  host_run python3 "$here/deckplan_splice.py" snapshot "$slug" --ship-dir "$ship_dir" --work-dir "$run_dir"
}

# import_run [--dry-run]: first import when there is no master, a merge into it when there is.
import_run() {
  local extra=("$@")
  : >"$result"
  local status=0
  if [[ -f "$master" ]]; then
    blender_run "$master" "$here/deckplan_to_blend.py" "$slug" --owned "$(native "$run_dir/$slug.owned.json")" \
      --json "$(native "$json")" --master "$(native "$master")" ${extra[@]+"${extra[@]}"} || status=$?
  else
    blender_run "" "$here/deckplan_to_blend.py" "$slug" --owned "$(native "$run_dir/$slug.owned.json")" \
      --json "$(native "$json")" --master "$(native "$master")" ${extra[@]+"${extra[@]}"} || status=$?
  fi
  return "$status"
}

do_import() {
  prepare_inputs
  local flags=()
  if [[ -n "$dry_run" ]]; then flags=(--dry-run); fi
  import_run ${flags[@]+"${flags[@]}"}
  report_import "$result"
  if [[ -n "$dry_run" ]]; then echo "ship.sh: previewed $slug (dry run, nothing saved)"; else echo "ship.sh: imported $slug"; fi
}

do_check() {
  prepare_inputs
  local had_master=""
  [[ -f "$master" ]] && had_master=1
  import_run --dry-run
  report_import "$result"
  if [[ -n "$had_master" ]] && pending_merge "$result"; then
    # The YAML differs from the master, so an export would be refused until the import has run; the preview above
    # is what the GM needs, and the export side is checked on the next `check` after the import.
    echo "ship.sh: the export side was not checked: deckplan.yaml has changes the master lacks; run 'ship.sh import $slug' first" >&2
  elif [[ -n "$had_master" ]]; then
    # The export side: the master is read by Blender and the host validates it against the YAML; nothing is written.
    result=""
    local geometry="$run_dir/$slug.geometry.json"
    blender_run "$master" "$here/export_ship.py" extract --slug "$slug" --out "$(native "$geometry")"
    host_run python3 "$here/ship_writeback.py" stage "$slug" --geometry "$geometry" --ship-dir "$ship_dir" \
      --work-dir "$run_dir" --dry-run
  fi
  echo "check ok $slug"
}

case "$cmd" in
  export) do_export ;;
  import) do_import ;;
  check) do_check ;;
esac
