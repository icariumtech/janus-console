---
phase: "36"
slug: "ladder-and-elevator-shafts-in-stacked-deck-view"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-21"
---

# Phase 36 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Populated at plan revision round 3 (2026-11-22) from the `<automated>` commands of plans 36-01 to 36-10. It stays `draft` with `nyquist_compliant: false` until execution has run the commands below and `/gsd-validate-phase` signs it off.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Backend: Django test runner (`unittest`, run through `manage.py test`). Frontend: vitest (jsdom) and the TypeScript compiler (`tsc --noEmit`). |
| **Config file** | `vitest.config.ts` (jsdom, includes `src/**/__tests__/**/*.test.{ts,tsx}`); `tsconfig.json`; Django settings through `manage.py`. No new framework or config is added by this phase. |
| **Quick run command** | The task's own `<automated>` command from the map below (a single test module or file) |
| **Full suite command** | `.venv/bin/python manage.py test core && pnpm exec vitest run && pnpm run typecheck` |
| **Estimated runtime** | ~25 seconds for the full suite (measured at planning time: backend 5 s for 233 tests, vitest 12 s for 644 tests in 27 files, typecheck 6 s); it will grow with the new tests |

Notes: Ruff is not installed in this environment, so Python lint is not a gate for this phase (note only). The encounter folder baseline at planning time is 526 vitest tests in 20 files (`pnpm exec vitest run src/components/domain/encounter`); no plan may reduce it.

---

## Sampling Rate

- **After every task commit:** Run that task's automated command from the map (the plans' `<verify><automated>` lines, all under 60 seconds).
- **After every plan wave:** Run the full suite command above.
- **Before `/gsd-verify-work`:** Full suite must be green, and the manual-only checks below must have a recorded result.
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Requirement column: the plans trace to the CONTEXT decision IDs (the ROADMAP requirement line for Phase 36 is still TBD). "File Exists": ✅ the test file exists at HEAD and is extended; ❌ W0 the test file is new in this phase and is created by the task's RED commit (see Wave 0 Requirements).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 36-01-01 | 01 | 1 | D-01, D-13 | T-36-01, T-36-02, T-36-18 | Ghost stop carries only shaft, icon, position; a hidden-room or colliding stop is never sent; a shaft POI in a hidden room never reaches `current_deck` | unit (Django) | `.venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_deckplan_passthrough` | ✅ | ✅ green |
| 36-01-02 | 01 | 1 | D-06, D-08, D-09, D-10 | — | Shaft layer is inert (no pointer events, no ids, aria-hidden) and draws over the active deck in iso only | component (vitest) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` | ❌ W0 | ✅ green |
| 36-01-03 | 01 | 1 | D-13 | T-36-20 | Ship-deck fields never carry a hidden-room shaft stop when the visibility map belongs to the ship or its owner is unknown; cached deck never mutated | unit (Django) | `.venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_deckplan_passthrough` | ✅ | ✅ green |
| 36-02-01 | 02 | 2 | D-01, D-02, D-03, D-04, D-15 | T-36-05 | `validate_shafts` never raises and rejects non-finite, boolean and string coordinates; verdicts match the golden vectors | unit (Django) | `.venv/bin/python manage.py test core.tests.test_encounter_shafts` | ❌ W0 | ✅ green |
| 36-02-02 | 02 | 2 | D-13, D-15 | T-36-03, T-36-04, T-36-05 | Log lines cannot be injected through ids, one warning per issue per file version, bounded dedupe set; ghost position rebuilt from finite x and y | unit (Django) | `.venv/bin/python manage.py test core.tests.test_encounter_shafts` | ✅ (after 02-01) | ✅ green |
| 36-03-01 | 03 | 3 | D-07, D-13 | T-36-06, T-36-08, T-36-19, T-36-20 | A hidden stop of any authoring shape changes no byte of the whole player response; continuation signal computed from revealed stops only; one bad neighbour loses only its own `poi` | unit (Django) | `.venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_encounter_shafts` | ✅ | ✅ green |
| 36-03-02 | 03 | 3 | D-07, D-16 | — | The continuation rule has one golden file read by the Python suite (all cases) and the TypeScript GM derivation (`both` cases) | unit (Django) | `.venv/bin/python manage.py test core.tests.test_encounter_shafts` | ❌ W0 | ✅ green |
| 36-03-03 | 03 | 3 | D-13, D-16 | T-36-07, T-36-21 | GM listing carries every drawable stop with `room`; the player wire never carries `room`; the public map endpoint is pinned as unfiltered | unit (Django) | `.venv/bin/python manage.py test core.tests.test_deckplan_passthrough core.tests.test_encounter_shafts core.tests.test_payload_builder` | ✅ | ✅ green |
| 36-04-01 | 04 | 4 | D-01, D-02, D-03, D-04, D-15 | T-36-10 | Loader validation can never block a deckplan from loading; each problem logged once per file version; repo deckplans free of shaft issues | unit (Django) + vitest | `.venv/bin/python manage.py test core.tests.test_deckplan_data core.tests.test_encounter_shafts` | ✅ | ✅ green |
| 36-04-02 | 04 | 4 | D-01, D-13 | T-36-09 | `add_poi` rejects a non-string or empty `shaft` with HTTP 400 and leaves the file unchanged | unit (Django) | `.venv/bin/python manage.py test core.tests.test_gm_api` | ✅ | ✅ green |
| 36-05-01 | 05 | 3 | D-01, D-15 | — | Editor POI normaliser carries `shaft` and matches the server's room-centre order and emptiness rule | unit (vitest) | `pnpm exec vitest run src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts` | ✅ | ✅ green |
| 36-05-02 | 05 | 3 | D-01, D-02, D-03, D-04, D-15 | T-36-12 | TypeScript rule mirror equals the Python rule set on every golden vector and never throws on malformed data | unit (vitest) | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts` | ❌ W0 | ✅ green |
| 36-05-03 | 05 | 3 | D-15 | T-36-11 | Authored ids render as React text, never markup; no live region, button or link; the map is not remounted | component (vitest) | `pnpm exec vitest run src/components/gm/views/deckplan` | ❌ W0 | ✅ green |
| 36-06-01 | 06 | 4 | D-07 | — | Malformed `shaft_continuations` entries are dropped when mapped into the stack input | unit (vitest) | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` | ✅ | ✅ green |
| 36-06-02 | 06 | 4 | D-02, D-03, D-04, D-11, D-13, D-14 | T-36-13, T-36-14 | Player fog drops stops in hidden rooms, GM sees them dimmed at x0.3, flagged shafts draw nothing, malformed stops never throw | unit (vitest) | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts` | ❌ W0 | ✅ green |
| 36-06-03 | 06 | 4 | D-08, D-11, D-13 | T-36-13, T-36-14 | Renderer passes viewer, visibility and collision inputs; malformed ghost `poi` never crashes the map | component (vitest) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` | ✅ (after 01-02) | ✅ green |
| 36-07-01 | 07 | 5 | D-01, D-02, D-03, D-04 | T-36-15 | The import skill's worked example passes `validate_shafts`; append mode copies existing decks verbatim | script (skill example validator) | `SKILL-CHECK ../janus-skills/skills/janus-import-deckplan/SKILL.md` (command below) | ✅ (no test file; script check) | ✅ green |
| 36-07-02 | 07 | 5 | D-01, D-02, D-03, D-04 | T-36-15 | The add-ship worked example passes `validate_shafts`; the stub still writes `unit_size: 30` | script (skill example validator) | `SKILL-CHECK ../janus-skills/skills/janus-add-ship/SKILL.md` (command below) | ✅ (no test file; script check) | ✅ green |
| 36-07-03 | 07 | 5 | D-01, D-02, D-03, D-04 | T-36-15 | The player-ship worked example passes `validate_shafts`; the stub still writes `unit_size: 30` | script (skill example validator) | `SKILL-CHECK ../janus-skills/skills/janus-player-ship/SKILL.md` (command below) | ✅ (no test file; script check) | ✅ green |
| 36-08-01 | 08 | 6 | D-14 | — | `valuesAt` is pure, clamps progress and never yields NaN | unit (vitest) | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` | ✅ | ✅ green |
| 36-08-02 | 08 | 6 | D-05, D-08, D-14 | T-36-16 | One slide timeline, no per-frame React state, shaft nodes written by a single writer, cuts under reduced motion | component (vitest) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMotion.test.tsx` | ❌ W0 | ✅ green |
| 36-09-01 | 09 | 6 | D-07, D-13, D-16 | — | GM ghosts carry the listing `poi`; the GM continuation derivation equals the server rule on every shared golden case | unit (vitest) | `pnpm exec vitest run src/components/gm/views/__tests__/gmDeckStack.test.ts` | ✅ | ✅ green |
| 36-09-02 | 09 | 6 | D-13, D-16 | T-36-17 | GM and player mounts draw identical geometry when nothing is hidden; BRIDGE and single-deck maps draw no shaft; a player payload with a stray `room` still drops the hidden stop | component (vitest) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx` | ❌ W0 | ✅ green |
| 36-10-01 | 10 | 5 | D-04, D-05, D-07, D-09, D-10, D-12 | — | Pass-through, emphasis, clip column and faint-first order follow the UI-SPEC geometry rules; the pure module imports no React, GSAP or colours | unit (vitest) | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts` | ✅ (after 06-02) | ✅ green |
| 36-10-02 | 10 | 5 | D-05, D-07 | — | The renderer hands the continuation list to the model; the clip column and the faint-first order show at mount level | component (vitest) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` | ✅ (after 01-02) | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Every task above also runs `pnpm run typecheck` (frontend tasks) or the neighbouring backend module (backend tasks) as listed in its plan; the full suite runs at the end of each wave.

**Named commands used above**

`SKILL-CHECK <path>` (run from the console repository root; extracts every fenced yaml block that contains `shaft:` from the skill file, runs `validate_shafts` on it and requires no issues and at least one drawable shaft):

```
.venv/bin/python -c "import re,sys,textwrap,yaml; from core.encounter_shafts import validate_shafts; f=chr(96)*3; t=open(sys.argv[1]).read(); bs=[b for b in re.findall(f+'yaml\n(.*?)'+f, t, re.S) if 'shaft:' in b]; assert bs, 'no shaft example block'; rs=[validate_shafts(yaml.safe_load(textwrap.dedent(b))['decks']) for b in bs]; assert all(not r['issues'] and r['shafts'] for r in rs), rs; print('ok', [sorted(r['shafts']) for r in rs])" <path>
```

Golden file checks (36-02 Task 1 and 36-03 Task 2): `core/tests/fixtures/shaft_vectors.json` holds at least 26 uniquely named cases; `core/tests/fixtures/shaft_continuation_vectors.json` holds at least 22 uniquely named cases (at least 14 `both`, at least 6 `server`). Both one-line checks are in the plans' `<verify>` blocks.

---

## Wave 0 Requirements

This phase has no separate Wave 0 plan. Every task is test-first (TDD or tracer), so its RED commit creates the test scaffold below before the code it pins. The files marked "new" do not exist at HEAD:

- [x] `core/tests/test_encounter_shafts.py` — new; golden runner, Python-only edge tests, log-helper tests (36-02), continuation tests and the continuation vector runner (36-03)
- [x] `core/tests/fixtures/shaft_vectors.json` — new; golden cases for `validate_shafts`, read by Python (36-02) and TypeScript (36-05)
- [x] `core/tests/fixtures/shaft_continuation_vectors.json` — new; golden cases for the D-07 continuation rule, read by Python (36-03) and the TypeScript GM derivation (36-09)
- [x] `src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` — new (36-01 Task 2), extended by 36-06 and 36-10
- [x] `src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts` — new (36-06 Task 2), extended by 36-10
- [x] `src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts` — new (36-05 Task 2)
- [x] `src/components/gm/views/deckplan/__tests__/shaftWarnings.test.ts` — new (36-05 Task 3)
- [x] `src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.shaftWarnings.test.tsx` — new (36-05 Task 3)
- [x] `src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMotion.test.tsx` — new (36-08 Task 2)
- [x] `src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx` — new (36-09 Task 2)

Existing test files extended (no Wave 0 needed): `core/tests/test_payload_builder.py`, `core/tests/test_deckplan_passthrough.py`, `core/tests/test_deckplan_data.py`, `core/tests/test_gm_api.py`, `src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts`, `src/components/domain/encounter/geometry/__tests__/deckStack.test.ts`, `src/components/gm/views/__tests__/gmDeckStack.test.ts`.

Framework install: none (Django test runner, vitest and tsc are already installed).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Editor shaft warning strip appears and clears while typing in Monaco, and the preview keeps its pan and zoom | D-15 item 3 | The debounce, the Monaco-to-preview wiring and the unchanged pan and zoom are interactive; vitest mocks the map preview | 36-05 Task 3 human-check: rebuild or run `pnpm run dev`, open the campaign ship `deckplan.yaml` in the GM file editor, change one `shaft: main_ladder` value to `main_ladder_x`, expect a `SHAFT WARNINGS (2)` strip within about a second, change it back and expect the strip to go |
| Shafts stretch and slide with the deck planes for the 0.7 s slide, cross-fade emphasis, settle after rapid clicks, cut under reduced motion, and the phone stays smooth | D-14, D-16 | Perceived smoothness and phone frame rate cannot be asserted from jsdom timeline progress | 36-08 Task 2 human-check: rebuild (`pnpm run build`), `./start_server.sh`, hard refresh, switch decks quickly on the GM tactical map in iso, repeat on a phone or narrow window as a player, then enable the OS reduced-motion setting |
| Look at map scale: amber ladder and teal elevator columns over the active deck without covering the real icons, outline cap on the active deck, solid caps on neighbours, nothing in top-down | D-09, D-10, D-05 | Visual judgement of proportion, opacity and legibility; the UI-SPEC values are starting points tuned in UAT | 36-10 Task 2 human-check: rebuild, hard refresh (Ctrl+Shift+R), open the GM console tactical map for the campaign ship in iso and compare with the UI-SPEC; note any constant that needs tuning |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-11-23 (validate-phase: 25/25 tasks COVERED; full suite green — Django 323, vitest 844, typecheck clean; 3 SKILL-CHECKs ok)

## Validation Audit 2026-11-23

| Metric | Count |
|---|---|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
