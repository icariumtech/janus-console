#!/usr/bin/env bash
# ship.sh build <slug> [--render]   data/ships/<slug>/{deckplan,model}.yaml -> model.glb (+ tools/blender/renders/<slug>.png)
# ship.sh check <slug>              build and validate, but leave model.glb alone
#
# Steps: deckplan_to_json.mjs (YAML -> out/<slug>.json), deckplan_to_blend.py (-> out/<slug>.blend),
# hull_from_profile.py (only if model.yaml has hull_profile), export_ship.py (-> model.glb).
# out/<slug>.blend is a build product: open it to inspect, but edit the YAML, not the .blend.
# Blender runs on Windows; set BLENDER to override the exe path.
set -euo pipefail
cmd="${1:?usage: ship.sh build|check <slug> [--render]}"; slug="${2:?missing ship slug}"; shift 2
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
BLENDER="${BLENDER:-/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
run() { "$BLENDER" "$@" 2>&1 | grep -E '^(SHIP_RESULT|Error|Traceback)|Error:|^  File ' ; return "${PIPESTATUS[0]}"; }
case "$cmd" in
  build|check) ;;
  *) echo "unknown command $cmd" >&2; exit 2 ;;
esac
flag=(); [[ "$cmd" == check ]] && flag=(--check)

VITE_CJS_IGNORE_WARNING=1 node "$here/deckplan_to_json.mjs" "$slug"
run --background --factory-startup --python "$(wslpath -w "$here/deckplan_to_blend.py")" -- "$slug"

steps=()
model_yaml="$repo/data/ships/$slug/model.yaml"
if [[ -f "$model_yaml" ]] && grep -q '^hull_profile:' "$model_yaml"; then
  steps+=(--python "$(wslpath -w "$here/hull_from_profile.py")")
fi
steps+=(--python "$(wslpath -w "$here/export_ship.py")")
run --background "$(wslpath -w "$here/out/$slug.blend")" "${steps[@]}" -- "${flag[@]}" "$@"
