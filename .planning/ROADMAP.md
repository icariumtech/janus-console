# Roadmap: Mothership GM Terminal

## Milestones

- ✅ **v1.0 MVP** — Phases 1–20 (shipped 2026-05-07)
- ✅ **v2.0 AI Tooling** — Phases 21–28 + 28.1 (shipped 2026-06-12)
- ✅ **v3.0 Better Deckplans** — Phases 29, 31–36 (shipped 2026-12-01)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–20) — SHIPPED 2026-05-07</summary>

- [x] **Phase 1: Campaign Logs Tab** (2/2 plans) — completed 2026-02-12
- [x] **Phase 2: Ship Status Dashboard** (3/3 plans) — completed 2026-02-12
- [x] **Phase 3: Encounter Tokens** (4/4 plans) — completed 2026-02-21
- [x] **Phase 4: NPC Portrait System** (4/4 plans) — completed 2026-02-21
- [x] **Phase 5: Real-Time Push Architecture** (4/4 plans) — completed 2026-03-01
- [x] **Phase 6: UI Audio System** — DEFERRED
- [x] **Phase 7: Grid-Based Encounter Map Redesign** (4/4 plans) — completed 2026-03-16
- [x] **Phase 8: Rework GM Console UI** (4/4 plans) — completed 2026-03-16
- [x] **Phase 9: Integration + GM Bridge Polish** (2/2 plans) — completed 2026-03-20
- [x] **Phase 10: Player Ship Map View** (3/3 plans) — completed 2026-03-24
- [x] **Phase 11: Close Functional + Security Gaps** (1/1 plan) — completed 2026-03-24
- [x] **Phase 12: Requirements Tracking + Dead Code Cleanup** (1/1 plan) — completed 2026-04-17
- [x] **Phase 13: Atmospheric UI Animations** (5/5 plans) — completed 2026-03-28
- [x] **Phase 14: Rework Bridge STATUS Tab** (3/3 plans) — completed 2026-04-07
- [x] **Phase 15: Data Directory Audit + Bug Fixes** (1/1 plan) — completed 2026-04-18
- [x] **Phase 16: Ship Data Consolidation** (1/1 plan) — completed 2026-04-18
- [x] **Phase 17: Characters Per-Entity Files** (1/1 plan) — completed 2026-04-18
- [x] **Phase 18: Locations Flat Directory** (2/2 plans) — completed 2026-04-20
- [x] **Phase 19: DATA_DIRECTORY_GUIDE.md Rewrite** (1/1 plan) — completed 2026-05-06
- [x] **Phase 20: Audit Closure — Security + Requirements Tracking** (3/3 plans) — completed 2026-05-07

See `.planning/milestones/v1.0-ROADMAP.md` for full phase details.

</details>

<details>
<summary>✅ v2.0 AI Tooling (Phases 21–28 + 28.1) — SHIPPED 2026-06-12</summary>

- [x] **Phase 21: Encounter Geometry Deepening** (5/5 plans) — completed 2026-05-11
- [x] **Phase 22: Renderer Interaction Seams** (3/3 plans) — completed 2026-05-14
- [x] **Phase 23: Containerization — Docker + MCP server** (7/7 plans) — completed 2026-05-18
- [x] **Phase 24: JANUS Skills — Claude Code skill library** (7/7 plans) — completed 2026-05-22
- [x] **Phase 25: Map Rotation Controls** (5/5 plans) — completed 2026-05-24
- [x] **Phase 26: Map Polish — labels, hit targets, centering** (ad-hoc, commit `33e3e07`) — completed 2026-05-25
- [x] **Phase 27: MCP Image Upload** (3/3 plans) — completed 2026-05-27
- [x] **Phase 28: GM Console Data Directory File Editor** (3/3 plans) — completed 2026-06-01
- [x] **Phase 28.1: Close Gap D-10 + Phase 28 UAT + VERIFICATION ×3 (INSERTED)** (3/3 plans) — completed 2026-06-05

See `.planning/milestones/v2.0-ROADMAP.md` for full phase details.

</details>

<details>
<summary>✅ v3.0 Better Deckplans (Phases 29, 31–36) — SHIPPED 2026-12-01</summary>

- [x] **Phase 29: Interactive Deckplan Map Editor** (4/4 plans) — completed 2026-06-30
- [x] **Phase 30: AI Map Editing — element resolver + targeted edit MCP tools** (3/3 plans) — completed 2026-06-06 (outside v3.0 scope; archived with it)
- [x] **Phase 31: Deckplan Format — Per-Deck Hulls & Detail Linework** (3/3 plans) — completed 2026-08-04
- [x] **Phase 32: SVG Converter — Details, Per-Deck Hulls, Circular Rooms** (3/3 plans) — completed 2026-08-25
- [x] **Phase 33: Isometric View** (3/3 plans) — completed 2026-09-07
- [x] **Phase 34: GM-Controlled Projection and Iso Rotation** (7/7 plans) — completed 2026-11-21
- [x] **Phase 35: Stacked Deck View with Animated Transitions** (13/13 plans) — completed 2026-11-16
- [x] **Phase 36: Ladder and Elevator Shafts in Stacked Deck View** (19/19 plans) — completed 2026-11-30

See `.planning/milestones/v3.0-ROADMAP.md` for full phase details.

</details>

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1–20 (see v1.0 archive) | v1.0 | 49/49 | ✓ Complete | 2026-05-07 |
| 21–28.1 (see v2.0 archive) | v2.0 | 36/36 + ad-hoc 26 | ✓ Complete | 2026-06-12 |
| 29, 31–36 (see v3.0 archive) | v3.0 | 52/52 | ✓ Complete | 2026-12-01 |
| 30. AI Map Editing MCP Tools | (ad-interim) | 3/3 | ✓ Complete | 2026-06-06 |

## Backlog

### Phase 999.1: Follow-up — Phase 35 deferred UAT follow-up: Test 8 (BACKLOG)

**Goal:** Resolve the UAT checkpoint deferred during Phase 35 verification
**Source phase:** 35
**Deferred at:** 2026-11-16 during /gsd-verify-work 35 session completion
**Follow-ups:**
- [ ] Test 8: later follow-up — apply D-20 level swap (lower_deck level 1, main_deck level 2) to live /opt/stacks/janus/data/campaign/ship/deckplan.yaml on icarium (root-only file); D-19 Demeter rename n/a on live (no ships/ dir) (deferred 2026-11-16)
