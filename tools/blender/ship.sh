#!/usr/bin/env bash
# ship.sh export <slug> [--ship-dir DIR] [--work-dir DIR] [--render [FILE]]
#
# Exports the Blender master data/ships/<slug>/ship.blend: changes made in Blender are written back to
# deckplan.yaml (reshapes included), the master is replaced by a copy that follows them, and model.glb is rebuilt
# from the hull family and props only. Exit 0 ok, non-zero on any failure (the first failing step stops the run and
# nothing is written), 2 for a usage error.
#
# Steps: Blender pass 1 (export_ship.py extract -> <work>/<slug>.geometry.json), ship_writeback.py stage
# (validate, splice the YAML in memory), Blender pass 2 (export_ship.py glb -> <work>/<slug>.new.blend and
# <work>/<slug>.new.glb), ship_writeback.py commit (deckplan.yaml, then ship.blend, then model.glb).
#
# `import` and `check` are added by plan 43-13; the old `build` command is retired.
# Blender runs on Windows under WSL: set BLENDER to override the exe path. Every Blender call carries
# --python-exit-code 1 and --disable-autoexec, and Blender's own exit status is the wrapper's (never a pipe's).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
BLENDER="${BLENDER:-/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"

usage() {
  echo "usage: ship.sh export <slug> [--ship-dir DIR] [--work-dir DIR] [--render [FILE]]" >&2
  exit 2
}

# A path as the Blender binary wants it: Windows form for a .exe under WSL, unchanged otherwise.
native() {
  case "${BLENDER,,}" in
    *.exe) wslpath -w "$1" ;;
    *) printf '%s\n' "$1" ;;
  esac
}

# blender_run <master.blend> <script.py> <script args...>: one Blender call, full output in the log, the key lines
# shown, Blender's own exit status returned.
blender_run() {
  local master="$1" script="$2" status=0
  shift 2
  "$BLENDER" --background "$(native "$master")" --python-exit-code 1 --disable-autoexec \
    --python "$(native "$script")" -- "$@" >"$log.part" 2>&1 || status=$?
  cat "$log.part" >>"$log"
  grep -E '^(SHIP_RESULT|SHIP_ERROR|SHIP_WARN)|Error|Traceback' "$log.part" | tail -n 40 >&2 || true
  rm -f "$log.part"
  return "$status"
}

cmd="${1:-}"
case "$cmd" in
  export) ;;
  import | check) echo "ship.sh: '$cmd' is not available yet (plan 43-13)" >&2; exit 2 ;;
  build) echo "ship.sh: 'build' is retired; use 'ship.sh export <slug>'" >&2; exit 2 ;;
  *) usage ;;
esac
slug="${2:-}"
[[ "$slug" =~ ^[a-z0-9][a-z0-9_-]{0,63}$ ]] || { echo "ship.sh: '$slug' is not a valid ship slug (lowercase letters, digits, _ and -)" >&2; exit 2; }
shift 2

ship_dir="$repo/data/ships/$slug"
work="$here/out"
render=""
while (($#)); do
  case "$1" in
    --ship-dir) (($# >= 2)) && [[ -n "$2" ]] || usage; ship_dir="$2"; shift 2 ;;
    --work-dir) (($# >= 2)) && [[ -n "$2" ]] || usage; work="$2"; shift 2 ;;
    --render)
      if (($# >= 2)) && [[ "$2" != --* ]]; then render="$2"; shift 2; else render="$here/renders/$slug.png"; shift; fi ;;
    *) echo "ship.sh: unknown option '$1'" >&2; usage ;;
  esac
done

[[ -d "$ship_dir" ]] || { echo "ship.sh: ship directory '$ship_dir' does not exist" >&2; exit 2; }
ship_dir="$(cd "$ship_dir" && pwd)"
[[ -f "$ship_dir/ship.blend" ]] || { echo "ship.sh: $ship_dir/ship.blend does not exist; run ship.sh import $slug first" >&2; exit 2; }
mkdir -p "$work"
work="$(cd "$work" && pwd)"

log="$work/$slug.log"
geometry="$work/$slug.geometry.json"
new_blend="$work/$slug.new.blend"
new_glb="$work/$slug.new.glb"
stage_json="$work/$slug.stage/stage.json"
: >"$log"
rm -rf "$geometry" "$new_blend" "$new_glb" "$work/$slug.stage"

blender_run "$ship_dir/ship.blend" "$here/export_ship.py" extract --slug "$slug" --out "$(native "$geometry")"
python3 "$here/ship_writeback.py" stage "$slug" --geometry "$geometry" --ship-dir "$ship_dir" --work-dir "$work"
glb_args=(glb --stage "$(native "$stage_json")" --out-blend "$(native "$new_blend")" --out-glb "$(native "$new_glb")")
if [[ -n "$render" ]]; then glb_args+=(--render "$(native "$render")"); fi
blender_run "$ship_dir/ship.blend" "$here/export_ship.py" "${glb_args[@]}"
python3 "$here/ship_writeback.py" commit "$slug" --ship-dir "$ship_dir" --work-dir "$work" --blend-new "$new_blend" --glb-new "$new_glb"
rm -f "$geometry" "$new_blend" "$new_glb"
echo "ship.sh: exported $slug"
