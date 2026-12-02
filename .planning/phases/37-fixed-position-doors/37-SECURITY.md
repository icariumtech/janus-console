---
phase: "37"
slug: "fixed-position-doors"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-02"
---

# Phase 37 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Save endpoints into deckplans | PUT, PATCH, list-append and map-edit bodies into saved deckplans | Untrusted authored YAML/JSON, unauthenticated by design (D-09 trust-network model) |
| Validators (Python + TypeScript) | YAML text in a PUT body or data file into the validator/normalizer | Authored door ids, rooms, statuses (untrusted strings) |
| Validator messages into logs / error text to clients | Messages echo door and room ids | Authored text in log lines and 400 bodies |
| Authored ids into the DOM | Door/room ids rendered in GM and player views | Untrusted strings |
| GM view vs player view of a refused map | Players must not learn hidden map structure | Door, room and deck names |
| Room ids into generated door ids written back as YAML | Crafted room id could inject flow-style syntax into a surgical patch | YAML text |
| Whole file text into the patcher | Malformed layout could be patched wrongly | Deckplan file text |
| Uploaded SVG into the converter | Labels become room ids and door ids written into YAML | Untrusted labels |
| Management command to the data directory / running server | Rewrites real campaign files (icarium copy not in git); server may overwrite migrated state | Campaign data, ActiveView door state |
| Runbook operator to live icarium data | Real campaign data outside git rewritten when the runbook is followed | Live campaign data |
| Authored data into the exporter / Blender build to repo model files | Untrusted strings reach stderr and scene JSON; binary models written into tracked data | Scene JSON, model.glb |
| janus-skills repo | resources/ is auto-synced and must not be hand-edited | Schema docs |
| Author docs to door authors | Guide text steers what door data gets written; save gate is the enforcement boundary behind it | Documentation |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-37-01 | Tampering | log_door_issues: authored ids reaching log lines | medium | mitigate | CR/LF stripped, logging args not f-strings; newline-id test in core/tests/test_door_contract.py | closed |
| T-37-02 | Information disclosure | Door ids/rooms in structural error messages | low | accept | See Accepted Risks AR-37-01 | closed |
| T-37-03 | Denial of service | Validator on every load and save | low | accept | See Accepted Risks AR-37-02 | closed |
| T-37-04 | Tampering | Snapshot recorded against wrong normalizer version | medium | mitigate | Normalizer generation named in core/tests/fixtures/doors/before_snapshots.json header; compare-only after change | closed |
| T-37-05 | Tampering | record overwrites fixtures by mistake | low | accept | See Accepted Risks AR-37-03 | closed |
| T-37-06 | Tampering | Porting error moves doors silently | high | mitigate | test_all_117_along_doors_match_snapshot (core/tests/test_door_geometry.py) with count assertion | closed |
| T-37-07 | Tampering | YAML injection via room id in generated door id | high | mitigate | SAFE_ID_PART fullmatch, reject-not-escape (core/door_convert.py) | closed |
| T-37-08 | Tampering | Wrong/partial patch corrupting a deckplan | high | mitigate | verify_conversion with revert, count and re-parse checks (core/door_convert.py) | closed |
| T-37-09 | Tampering | Silent door movement by geometry error | high | mitigate | Oracle test over 117 doors; 1e-4 on-wall check; written-number re-measure + mutation test | closed |
| T-37-10 | Repudiation | No record of renamed ids | medium | mitigate | ConversionResult.pinned and id_map (core/door_convert.py) | closed |
| T-37-11 | Tampering | Path traversal / symlink escape when globbing deckplans | high | mitigate | resolve() + is_relative_to in core/management/commands/convert_doors.py; outside-symlink test | closed |
| T-37-12 | Tampering | Partial conversion after interrupted run | high | mitigate | Plan-then-write, atomic safe_write_yaml, state-first, idempotent, --dry-run and --check | closed |
| T-37-13 | Tampering | Running server overwrites migrated door state | medium | mitigate | Restart reminder printed by command; runbook stops app first (docs/runbooks/convert-doors.md) | closed |
| T-37-14 | Repudiation | No audit trail of renamed ids | low | mitigate | Every old key → new id pair printed by convert_doors | closed |
| T-37-15 | Tampering | Converted deckplans moving a door or its state | high | mitigate | Separate commits (091165e, a55727e, 90f1182, a075371), snapshot compare, structural/six-file tests | closed |
| T-37-16 | Tampering | Staging unrelated untracked files into a data commit | medium | mitigate | Explicit-path staging; jpeg and render PNGs confirmed still untracked | closed |
| T-37-17 | Tampering | Unvalidated along door / bad status via set, PATCH, list-append, map-edit | high | mitigate | Single check in safe_write_yaml (core/views/gm_data_files.py:112); tests in core/tests/test_gm_data_files.py for PUT, PATCH, list-append | closed |
| T-37-18 | Information disclosure | Door/room ids in 400 bodies | low | accept | See Accepted Risks AR-37-04 | closed |
| T-37-19 | Denial of service | Legacy deckplans unsaveable until converted | medium | accept | See Accepted Risks AR-37-05 | closed |
| T-37-20 | Tampering | validate_doors bypass misused | low | mitigate | Defaults True; only convert_doors passes False, pin stage only (convert_doors.py:168); test_validate_doors_false_writes_an_along_door | closed |
| T-37-21 | Tampering | Python/TypeScript validators drifting | medium | mitigate | Shared door_structure_vectors.json golden vectors tested on both sides | closed |
| T-37-22 | Tampering | Exporter silently dropping doors | medium | mitigate | tools/blender/deckplan_to_json.mjs exits non-zero on structural errors; WARN line per dropped door | closed |
| T-37-23 | Information disclosure | Player fault screen / marker leaking names | high | mitigate | Fixed "DECKPLAN DATA CORRUPT" player string; isGM-gated drop line; DOM tests; confirmed in UAT test 3/4 | closed |
| T-37-24 | Tampering | Markup injection via door id in fault list / warning strip | high | mitigate | React text children only; hostile img-tag id tests | closed |
| T-37-25 | Denial of service | One bad door blanks every deck of its deckplan | low | accept | See Accepted Risks AR-37-06 | closed |
| T-37-26 | Tampering | Hostile SVG label producing unsafe door id | medium | mitigate | to_snake room ids; _door_N suffix; punctuation-label test | closed |
| T-37-27 | Tampering | Converter moving a door off its wall | medium | mitigate | snap_to_wall within 1e-4; diagonal-edge test | closed |
| T-37-28 | Tampering | Data loss on icarium without backup | high | mitigate | Runbook: backup first, one-way warning, restore step, dry-run before real run | closed |
| T-37-29 | Tampering | Hand edit of janus-skills resources/ | low | mitigate | janus-skills 8550e29 touches SKILL.md only, not resources/ | closed |
| T-37-30 | Tampering | Rebuilt glb diverging or committed with unrelated files | medium | mitigate | bb10182 commits exactly cronus/demeter model.glb; exporter abort-on-error | closed |
| T-37-31 | Tampering | Door-status list drifting across Python/TS/exporter/popup | medium | mitigate | Parity tests (core/tests/test_door_contract.py, doors/__tests__/doorStatusParity.test.ts) | closed |
| T-37-32 | Information disclosure | door_structure_fault marker reaching player payload | low | mitigate | Marker is bare boolean True; test asserts exact value | closed |
| T-37-33 | Denial of service | Stale door teaching leads authors to write refused doors | low | mitigate | DATA_DIRECTORY_GUIDE.md teaches one form; only `along` mention is the refusal line (429) | closed |
| T-37-34 | Tampering | Guide copies host conversion commands without backup warning | medium | mitigate | Guide points to docs/runbooks/convert-doors.md (line 447), no host commands | closed |
| T-37-SC | Tampering | npm/pip/cargo installs | high | mitigate | No package.json, pnpm-lock.yaml or requirements.txt change across phase 37 commits | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-37-01 | T-37-02 | Structural messages carry ids and room ids only; endpoints unauthenticated by design (trust-network model, D-09) | Plan 37-01 threat model | 2026-12-02 |
| AR-37-02 | T-37-03 | Single linear pass over at most a few hundred doors | Plan 37-01 threat model | 2026-12-02 |
| AR-37-03 | T-37-05 | Fixtures are committed; git shows any change | Plan 37-02 threat model | 2026-12-02 |
| AR-37-04 | T-37-18 | Ids only in 400 bodies; endpoints unauthenticated in trust-network model (D-09) | Plan 37-07 threat model | 2026-12-02 |
| AR-37-05 | T-37-19 | Intended strictness (D-12); convert_doors command and runbook are the remedy; repo data already converted | Plan 37-07 threat model | 2026-12-02 |
| AR-37-06 | T-37-25 | Whole-deckplan refusal is the chosen strictness (D-08); other deckplans unaffected | Plan 37-09 threat model | 2026-12-02 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-02 | 35 | 35 | 0 | /gsd-secure-phase (orchestrator, L1 grep-depth; auditor skipped per short-circuit rule) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-02
