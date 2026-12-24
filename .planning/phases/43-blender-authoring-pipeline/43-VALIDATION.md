---
phase: "43"
slug: "blender-authoring-pipeline"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-24"
---

# Phase 43 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `43-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | `unittest` (pure Python + Blender-gated), Django test runner (core), vitest only if TS changes |
| **Config file** | none — Wave 0 creates `tools/blender/tests/` |
| **Quick run command** | `python3 -m unittest discover -s tools/blender/tests -t tools/blender -v` |
| **Full suite command** | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene core.tests.test_model_settings core.tests.test_door_contract -v 0` plus the quick command plus the Blender-gated module |
| **Estimated runtime** | ~30 seconds (pure), longer for Blender-gated |

---

## Sampling Rate

- **After every task commit:** Run the quick run command
- **After every plan wave:** Run the full suite command
- **Before `/gsd-verify-work`:** Full suite green, Blender-gated module run, `ship.sh check` for cronus, somnus, demeter, patrol_gunboat
- **Max feedback latency:** 30 seconds (pure tests)

---

## Per-Task Verification Map

| Req | Behavior | Test Type | Automated Command | File Exists |
|-----|----------|-----------|-------------------|-------------|
| BLND-01 | Re-import keeps hand-moved hull and placed prop; YAML change appears | integration (Blender) | `test_build_blender -k reimport` | ❌ W0 |
| BLND-01 | Upsert plan: create/update/remove/report by `janus_id` | unit | `test_plan` | ❌ W0 |
| BLND-02 | Splice touches only allowlisted spans; comments and key order kept | unit | `test_splice` | ❌ W0 |
| BLND-02 | Second export with no edits yields no diff | unit + integration | `test_splice -k idempotent` | ❌ W0 |
| BLND-02 | 3-decimal quantisation; unchanged values not rewritten | unit | `test_splice -k quantise` | ❌ W0 |
| BLND-02 | glb extras keys are a subset of the allowlist | integration (Blender) | `test_build_blender -k extras` | ❌ W0 |
| BLND-05 | Validation error: exit 1, no glb, no YAML written | integration (Blender) | `test_build_blender -k refuses` | ❌ W0 |
| BLND-05 | Python exception gives non-zero exit (`--python-exit-code 1`) | integration (Blender) | `test_build_blender -k exit_code` | ❌ W0 |
| GEN-03 | Under-sized `hull_profile` refused, deficit named | unit | `test_validate -k containment` | ❌ W0 |
| GEN-03 | Cronus `model.yaml` passes refusal rule | integration | `tools/blender/ship.sh check cronus` | updated |
| GEN-03 | Unified `engines` shape parses | unit | `manage.py test core.tests.test_model_settings` | updated |
| D-07/D-08 | Mixed deck rotation refused; rotation extra on root | unit | `test_validate -k rotation` | ❌ W0 |
| Parity | Blender grid-centre equals server golden vectors | unit (Node-gated) | compare to `core/tests/fixtures/grid_center_vectors.json` | ❌ W0 |
| Parity | Door rules match `core.door_contract` | unit | `test_validate -k door` | ❌ W0 |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tools/blender/tests/` with `__init__.py` and `fixtures/` (small two-deck deckplan + `model.yaml`; no committed `.blend`)
- [ ] `tools/blender/tests/test_splice.py` — pure splicer tests
- [ ] `tools/blender/tests/test_validate.py` — containment, rotation, door rules
- [ ] `tools/blender/tests/test_build_blender.py` — Blender-gated (`skipUnless` exe)
- [ ] `.gitignore` entries for `data/ships/*/ship.blend`, `*.blend1`
- [ ] Confirm `unittest` discovery command and upsert save method
- [ ] Update `core/tests/test_model_settings.py` and `core/ship_scene.py` when `nacelles` is removed

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Hand-edit hull in Blender GUI, re-import, confirm edit survives | BLND-01 | Real GUI editing | Import, move hull vertices and place an object, change YAML, re-import, confirm both persist |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
