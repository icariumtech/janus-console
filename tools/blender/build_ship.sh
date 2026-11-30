#!/usr/bin/env bash
# build_ship.sh <ship-slug> [--export] [--render]
# 1. deckplan.yaml -> tools/blender/out/<slug>.json (WSL node + the app's normalizers)
# 2. headless Windows Blender runs build_ship.py on it (set BLENDER to override the exe path)
set -euo pipefail
slug="${1:?usage: build_ship.sh <ship-slug> [--export] [--render]}"; shift
here="$(cd "$(dirname "$0")" && pwd)"
BLENDER="${BLENDER:-/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
VITE_CJS_IGNORE_WARNING=1 node "$here/deckplan_to_json.mjs" "$slug"
"$BLENDER" --background --factory-startup --python "$(wslpath -w "$here/build_ship.py")" -- "$slug" "$@" \
  | grep -E '^(BUILD_SHIP_RESULT|Error|Traceback)|Error:' || true
