# Blender exit-status spike (D-09, BLND-05)

Recorded: 2026-12-24
Blender: Blender 5.3.0 (hash 02f0899d78e3, built 2026-11-10), Windows build run from WSL
Reproduce: `python3 -m unittest discover -s tools/blender/tests -p "test_blender_exit_codes.py" -v`
(the gated test runs every row below and fails if the observed status differs from this table).

Why: the importer, the re-import, the exporter and the shell wrapper turn a refusal into a
Blender exit status. Without `--python-exit-code 1` Blender exits 0 on a Python traceback, so a
failed build would read as success. This spike pins the exact statuses the pipeline relies on.

| scenario | command shape | observed exit status | note |
|----------|---------------|----------------------|------|
| `raise-flag` | `--background --factory-startup --python-exit-code 1 --disable-autoexec --python raise.py` | 1 | traceback printed, then `Error: script failed ... exiting.` |
| `raise-noflag` | `--background --factory-startup --python raise.py` | 0 | the hazard: a traceback with exit 0 |
| `exit3-flag` | `--background --factory-startup --python-exit-code 1 --disable-autoexec --python exit3.py` | 3 | the script's `sys.exit(3)` status passes through; `SHIP_ERROR` line is in the output |
| `flag-after-python` | `--background --factory-startup --python raise.py --python-exit-code 1` | 0 | a flag placed after `--python` is ignored |
| `expr-raise-flag` | `--background --factory-startup --python-exit-code 1 --python-expr "raise ..."` | 1 | `--python-expr` honours the flag the same way |
| `exit3-after-open` | `--background master.blend --python-exit-code 1 --disable-autoexec --python exit3.py` | 3 | the master file bytes are unchanged after the refusal |
| `autoexec-enabled-control` | `--background auto.blend --enable-autoexec` | 0 | control: a registered text block in the .blend writes its marker file on load |
| `autoexec-disabled-harness` | `--background auto.blend --python-exit-code 1 --disable-autoexec --python noop.py` | 0 | same file through the harness: the marker file is NOT written (T-43-18) |

## Conclusion

- A Python error under `--python-exit-code 1` placed before `--python` exits **1**.
- A deliberate refusal, `sys.exit(3)`, exits **3** under the flag, also after opening a master `.blend`,
  and leaves the master untouched. `holo_lib.REFUSAL_EXIT` is 3.
- Without the flag a traceback exits **0**; a flag after `--python` does not count. Every command
  therefore goes through `blender_cmd` in `blender_harness.py`, which fixes the flag order in one place.
- A text datablock registered to run on load (`use_module`) executes under `--enable-autoexec` and does
  not execute through the harness, which adds `--disable-autoexec` (T-43-18).
