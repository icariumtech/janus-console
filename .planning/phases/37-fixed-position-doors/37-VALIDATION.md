---
phase: "37"
slug: "fixed-position-doors"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-01"
---

# Phase 37 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Django `TestCase` (`manage.py test`), stdlib `unittest` (svg_to_map), Vitest 2.1.9, `tsc --noEmit` |
| **Config file** | `vitest.config.ts` (TS); Django settings (Python); none for svg unittest |
| **Quick run command** | `pnpm vitest run src/components/domain/encounter/doors` / `python3 -m unittest tools.test_svg_to_map -v` / `python manage.py test core.tests.test_deckplan_data core.tests.test_gm_api` |
| **Full suite command** | `pnpm run typecheck && pnpm vitest run && python manage.py test core && python3 -m unittest tools.test_svg_to_map` |
| **Estimated runtime** | ~90 seconds |

---

## Sampling Rate

- **After every task commit:** Run the quick command for the touched area
- **After every plan wave:** Run the full suite command
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 90 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| (filled by planner / execute-phase) | | | DOOR-01..05 | | | | see 37-RESEARCH.md § Validation Architecture | | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `core/tests/test_door_convert.py` + `core/tests/fixtures/doors/` before-snapshots — DOOR-01
- [ ] `core/tests/test_gm_data_files.py` (structural refusal on PUT, PATCH, list-append, map-edit) — DOOR-02
- [ ] Vitest renderer/doors tests for whole-map refusal and named-door errors — DOOR-02
- [ ] Door-status parity test (Python constant, TS union, export_ship DOOR_STATUSES, MCP docs) — DOOR-04
- [ ] svg door id/position assertions in `tools/test_svg_to_map.py` — DOOR-03
- [ ] Grep check: no `along:` door syntax in `docs/schemas` or janus-skills skills — DOOR-05
- [ ] Local venv from `requirements.txt` so Django tests can run
- [ ] Update tests that depend on derived ids or `along` (`core/tests/test_gm_api.py`, `doorNormalizer.test.ts`, `migratedMaps.test.ts`, `corridorDoorVisibility.test.ts`)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Doors sit in the same place with the same state on GM map and player displays after conversion | DOOR-01 | Visual comparison across rendered 3D/2D views | `pnpm run build`, restart server, hard refresh (Ctrl+Shift+R); compare before/after screenshots per ship |
| cronus/demeter `model.glb` rebuilt with explicit door ids | DOOR-01 | Requires Blender (not available in this environment) | Run Blender export for each ship; confirm hologram door status keyed by new ids |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
