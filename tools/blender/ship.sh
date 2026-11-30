#!/usr/bin/env bash
# ship.sh convert <slug>            legacy deckplan.yaml geometry -> data/ships/<slug>/ship.blend (one-time)
# ship.sh export  <slug> [--render] data/ships/<slug>/ship.blend -> model.glb (+ tools/blender/renders/<slug>.png)
# ship.sh check   <slug>            validate ship.blend without exporting
# ship.sh hull    <slug>            rebuild hull + engines in ship.blend from ships/<slug>.json (saves the .blend)
# Blender runs on Windows; set BLENDER to override the exe path.
set -euo pipefail
cmd="${1:?usage: ship.sh convert|hull|export|check <slug> [--render]}"; slug="${2:?missing ship slug}"; shift 2
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
BLENDER="${BLENDER:-/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
run() { "$BLENDER" "$@" 2>&1 | grep -E '^(SHIP_RESULT|Error|Traceback)|Error:|^  File ' ; return "${PIPESTATUS[0]}"; }
case "$cmd" in
  convert)
    VITE_CJS_IGNORE_WARNING=1 node "$here/deckplan_to_json.mjs" "$slug"
    run --background --factory-startup --python "$(wslpath -w "$here/deckplan_to_blend.py")" -- "$slug" ;;
  hull)
    blend="$repo/data/ships/$slug/ship.blend"
    [[ -f "$blend" ]] || { echo "no $blend" >&2; exit 1; }
    run --background "$(wslpath -w "$blend")" --python "$(wslpath -w "$here/hull_from_profile.py")" ;;
  export|check)
    blend="$repo/data/ships/$slug/ship.blend"
    [[ -f "$blend" ]] || { echo "no $blend" >&2; exit 1; }
    flag=(); [[ "$cmd" == check ]] && flag=(--check)
    run --background "$(wslpath -w "$blend")" --python "$(wslpath -w "$here/export_ship.py")" -- "${flag[@]}" "$@" ;;
  *) echo "unknown command $cmd" >&2; exit 2 ;;
esac
