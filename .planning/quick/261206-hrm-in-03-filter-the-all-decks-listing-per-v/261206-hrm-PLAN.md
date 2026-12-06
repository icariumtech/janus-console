---
phase: quick-261206-hrm
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - core/tests/gm_client.py
  - core/tests/test_deckplan_passthrough.py
  - core/tests/test_model_settings.py
  - core/tests/test_deck_rotation.py
  - core/views/encounter.py
  - core/encounter_shafts.py
  - core/ship_scene.py
  - codemaps/backend.md
  - docs/schemas/schema-encounters.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
autonomous: true
requirements: [GEN-01]
user_setup: []

estimate:
  tokens: 45000
  raw_tokens: 45000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "An anonymous GET of /api/encounter-map/<slug>/all-decks/ is refused with a 302 to the login page (LOGIN_URL with ?next=) and an empty body: no room, door, accent, shaft or deck data reaches the response"
    - "A logged-in GM GET of the same URL still returns 200 with the full listing, unchanged: every deck with its rooms (hidden rooms included), doors, shaft stops with their room, shaft_sizes, and model_settings with every accent"
    - "api_encounter_map_data is unchanged: an anonymous GET of /api/encounter-map/<slug>/ still returns 200 (it stays covered by AR-35-01); the Phase 36 G7 pin on it still passes with no login"
    - "No player or terminal code path calls the all-decks endpoint: the only callers are GM-console code (useLocationMapBundle via gm/views/EncounterView, and gm/EncounterPanel), so the GM console needs no frontend change; its axios call is same-origin and carries the session cookie"
    - "The comments, docstrings, codemap and schema doc that cite AR-35-01, T-36-07, T-36-35 and T-38-11 around the listing say the listing is GM-only (GM login required); map-data keeps its AR-35-01 wording"
    - "38-REVIEW-DISPOSITION.md records IN-03 as fixed with source `quick 261206-hrm (<GREEN hash>)` in the frontmatter and the table, and the open count drops from 2 to 1"
  artifacts:
    - path: "core/tests/gm_client.py"
      provides: "gm_client(): a test Client with a logged-in GM session, shared by the three test modules that read the all-decks listing"
    - path: "core/tests/test_deckplan_passthrough.py"
      provides: "ApiEncounterAllDecksAccessTests: anonymous refusal, GM full listing, map-data still anonymous"
    - path: "core/views/encounter.py"
      provides: "api_encounter_all_decks behind @login_required, with comments that say GM-only"
  key_links:
    - from: "core/views/encounter.py"
      to: "core/urls.py"
      via: "route name encounter_all_decks -> api_encounter_all_decks (unchanged route, newly gated view)"
    - from: "src/services/encounterApi.ts"
      to: "core/views/encounter.py"
      via: "getAllDecks axios GET /api/encounter-map/<slug>/all-decks/ (same-origin, session cookie; not edited)"
    - from: "core/tests/gm_client.py"
      to: "core/tests/test_deck_rotation.py, core/tests/test_model_settings.py, core/tests/test_deckplan_passthrough.py"
      via: "import gm_client; every all-decks request in the existing tests goes through a logged-in client"
---

<objective>
Close Phase 38 review IN-03: `api_encounter_all_decks` (`GET /api/encounter-map/<slug>/all-decks/`) has no GM check, so
a player, or anyone on the LAN, can read hidden-room accents, door positions for hidden rooms, shaft stops with their
rooms and the full room geometry. The user decided: GM-gate this endpoint only, with the existing `@login_required`
pattern, and leave `api_encounter_map_data` unchanged (it stays under AR-35-01).

Decisions already made by the user (do not revisit): gate only the all-decks view; map-data untouched; note the
narrowing of AR-35-01 in the SUMMARY (the orchestrator owns STATE.md, so do NOT edit `.planning/STATE.md`).

Planner's call (delegated by the user): an anonymous request gets the standard `@login_required` 302 to
`/accounts/login/?next=...`, not a JSON 401/403. Evidence: every GM view in `core/views/` (encounter, janus, ship,
campaign, navigation, display) uses a bare `@login_required`; there is no JSON 401/403 auth pattern anywhere in
`core/views/`; existing tests already pin the 302 for anonymous callers
(`core/tests/test_encounter_hologram.py`, `core/tests/test_encounter_view_state.py`); the 302 body is empty, so no deck
data leaks; and `codemaps/backend.md` documents `@login_required` as the GM auth convention. Any authenticated user is a
GM in this app (no staff or role split), same as every other GM view.

Frontend re-confirmation (done while planning, re-run the grep in Task 2): `getAllDecks` is called only by
`src/components/gm/views/useLocationMapBundle.ts` (imported only by `src/components/gm/views/EncounterView.tsx`) and
`src/components/gm/EncounterPanel.tsx`. `src/entries/SharedConsole.tsx` imports `encounterApi` but calls only
`moveToken`; `src/components/domain/**` only imports the `AllDecksResponse` TYPE (`ship3d/scene/sceneInput.ts`); the
built `core/static/js/shared-console.bundle.js` contains no `getAllDecks`. The GM console is served at `/gmconsole/`
behind `@login_required` and the axios client (`src/services/api.ts`, baseURL `/api`) is same-origin, so the session
cookie is sent and no frontend change is needed (so `pnpm vitest run` is not required).

Purpose: stop LAN readers and players from reading hidden-room data the 3D GM surface needs.
Output: a gated view, a shared logged-in test client, new access tests plus updated existing tests, updated comments,
codemap and schema doc, and IN-03 recorded as fixed.

TDD (user choice): Task 1 commits RED, Task 2 commits GREEN, Task 3 records the GREEN hash. Tracer-first note: the
whole change is one decorator on one view in one layer, so the RED test through the Django test client IS the
end-to-end slice; no separate tracer task is needed.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@.planning/STATE.md
@core/views/encounter.py
@core/urls.py
@core/tests/test_deckplan_passthrough.py
@core/tests/test_model_settings.py
@core/tests/test_deck_rotation.py
@.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
</context>

<!-- planner-discipline-allow: AR-35-01 -->
<!-- The ship_scene.py gate is scoped to the model_settings_for_gm docstring only; AR-35-01 legitimately stays cited for map-data and the player wire elsewhere. -->

<tasks>

<task type="auto" tdd="true">
  <name>Task 1 (RED): a shared logged-in GM test client, new access tests, existing all-decks tests moved to it</name>
  <files>core/tests/gm_client.py, core/tests/test_deckplan_passthrough.py, core/tests/test_model_settings.py, core/tests/test_deck_rotation.py</files>
  <read_first>
    core/tests/test_deckplan_passthrough.py (classes ApiEncounterAllDecksPassthroughTests, _ShaftListingCase, ApiEncounterMapDataShaftPinTests, helpers _shaft_room and _shaft_deckplan);
    core/tests/test_model_settings.py (GmAllDecksListingTests);
    core/tests/test_deck_rotation.py (NonFiniteRotationWireTests, NonFiniteDeckFieldSiteTests);
    core/tests/test_encounter_hologram.py (how an anonymous 302 and a force_login client are written today)
  </read_first>
  <behavior>
    - New test_anonymous_get_is_redirected_to_login_with_no_deck_data: install a ship with a hidden room, a shaft stop and a door; a plain `Client().get` of the all-decks URL returns 302, `Location` starts with `settings.LOGIN_URL` + `?next=`, `response.content == b''`, and none of the listing keys or ids (`rooms`, `doors`, `model_settings`, `shaft_sizes`, the hidden room id) occur in the body. Fails at HEAD with 200 != 302 (the RED proof).
    - New test_logged_in_gm_gets_the_full_listing: `gm_client().get` returns 200 with exactly the keys is_multi_deck, manifest, decks, room_visibility, current_deck_id, shaft_sizes, model_settings; the hidden room is in `decks[].rooms`, the door in `decks[].doors`, the hidden stop in `decks[].poi` carries its `room`. Passes at HEAD and must keep passing.
    - New test_map_data_read_stays_anonymous: `Client().get` of the `encounter_map_data` URL returns 200 (AR-35-01 unchanged). Passes at HEAD and must keep passing.
    - Every existing test that reads the all-decks listing keeps its assertions unchanged and now sends a logged-in GM client; they pass both before and after the gate.
  </behavior>
  <action>
    1. Create `core/tests/gm_client.py` with one function `gm_client()`. It returns a Django test `Client` that holds a logged-in session for a user named `gm`, using `get_user_model().objects.get_or_create(username='gm')` then `client.force_login(user)` (idempotent, so a test may call it twice). Docstring: GM views gate with a bare `@login_required`, so any authenticated user is a GM; the helper exists so tests that read the GM-only all-decks listing do not weaken the gate. Match the user and force_login style already used in `core/tests/test_encounter_view_state.py`.

    2. `core/tests/test_deckplan_passthrough.py`:
       - Import `gm_client` from `core.tests.gm_client`, and `settings` from `django.conf`.
       - `ApiEncounterAllDecksPassthroughTests.setUp`: replace `self.client = Client()` with `self.client = gm_client()`.
       - `_ShaftListingCase`: add a class attribute `GM_SESSION = True` and a `setUp` that calls `super().setUp()` and then sets `self.client = gm_client() if self.GM_SESSION else Client()`.
       - `ApiEncounterMapDataShaftPinTests` (the Phase 36 G7 pin on map-data, which the user said is still covered by AR-35-01): set `GM_SESSION = False` so it keeps proving map-data is readable with no login. Do not change any of its assertions. Note for the SUMMARY: the brief called G7 an all-decks test, but G7 targets `encounter_map_data`, which this task deliberately leaves unchanged.
       - Add class `ApiEncounterAllDecksAccessTests(_ShaftListingCase)` holding the three new tests from `<behavior>`. Build the deckplan with `_shaft_deckplan` and `_shaft_room`, make `lo_room` hidden through the visibility argument of `_install`, and add one door dict to a deck so `doors` is non-empty. Use a plain `Client()` for the anonymous and map-data requests and `gm_client()` for the GM one. In the anonymous test, also assert `response.content` contains none of the byte strings for the needles above, so a regression that renders a 302 with a body is caught.

    3. `core/tests/test_model_settings.py`, `GmAllDecksListingTests.test_listing_accents_are_unfiltered_and_hidden_ids_stay`: import `gm_client` and call `gm_client().get(...)` instead of `self.client.get(...)`. Assertions unchanged.

    4. `core/tests/test_deck_rotation.py`: import `gm_client`. In `NonFiniteRotationWireTests.setUp` and `NonFiniteDeckFieldSiteTests.setUp` add `self.gm = gm_client()`. Replace `Client().get(...)` with `self.gm.get(...)` ONLY on the requests whose URL is `reverse('encounter_all_decks', ...)` (that is: `test_the_all_decks_listing_strict_parses_and_keeps_finite_rotations`; the two all-decks reads inside `test_clean_deckplans_keep_every_rotation_value_unchanged`, one inside its `assertNoLogs` block and one after the deckplan is rewritten; `test_the_all_decks_listing_strict_parses_unit_size_level_and_rooms`; and `test_clean_listings_are_unchanged`). After the edit, `grep -n "encounter_all_decks" core/tests/test_deck_rotation.py` must show every hit going through `self.gm`. Leave every `encounter_map_data` request on an anonymous `Client()`: that pins the unchanged read. Keep the `Client` import, it is still used. Do not edit any assertion in the quick 261204-cq4 and plan 38-15 strict-parse tests.

    5. Run the three modules. Confirm that exactly ONE test fails, the anonymous-refusal test, and that it fails with `200 != 302` (the gate is not there yet). If a different test fails, fix the test setup, not the assertion. Do not touch `core/views/encounter.py` in this task.

    6. Commit with message `test(quick-261206-hrm): RED tests for the GM-only all-decks listing (review IN-03)`, staging only the four test files.
  </action>
  <verify>
    <automated>R=$(SECRET_KEY=test-only .venv/bin/python manage.py test core.tests.test_deckplan_passthrough core.tests.test_model_settings core.tests.test_deck_rotation 2>&1 | grep -E '^(FAIL|ERROR):'); [ "$(echo "$R" | grep -vc test_anonymous_get_is_redirected_to_login_with_no_deck_data)" = 0 ] && echo "$R" | grep -q test_anonymous_get_is_redirected_to_login_with_no_deck_data</automated>
  </verify>
  <done>
    RED is proven for the right reason: of the three modules (134 tests green at HEAD, plus the three new ones), exactly one test fails, `test_anonymous_get_is_redirected_to_login_with_no_deck_data`, because the view still answers 200. The GM full-listing test, the map-data-anonymous test, the G7 pin and every strict-parse test pass. Only the four test files are committed. Gate: run-output lines matching `^(FAIL|ERROR):` that do NOT name the anonymous test [HEAD=0 EXPECT==0], and at least one line names it [HEAD=0 EXPECT>=1].
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2 (GREEN): gate api_encounter_all_decks with @login_required and say GM-only in the comments, codemap and schema doc</name>
  <files>core/views/encounter.py, core/encounter_shafts.py, core/ship_scene.py, codemaps/backend.md, docs/schemas/schema-encounters.md</files>
  <read_first>
    core/views/encounter.py lines 405-550 (map-data and all-decks views and their comments);
    core/encounter_shafts.py lines 722-740 (all_deck_shaft_pois docstring);
    core/ship_scene.py lines 205-215 (model_settings_for_gm docstring);
    codemaps/backend.md lines 120-132 and 155-162;
    docs/schemas/schema-encounters.md lines 300-325 (Server-built stacked-view fields table)
  </read_first>
  <behavior>
    - Anonymous GET of the all-decks URL: 302 to `/accounts/login/?next=...`, empty body (turns Task 1's failing test green).
    - GM GET: unchanged 200 listing (Task 1's GM test, G7 pin, and all strict-parse and shaft-size tests stay green).
    - map-data GET with no login: still 200.
  </behavior>
  <action>
    1. `core/views/encounter.py`: put `@login_required` as the outermost (only) decorator directly above `def api_encounter_all_decks`. The import already exists at the top of the file. Do not add `@csrf_exempt` (a GET gate) and do not touch the `api_encounter_map_data` view or its comment block (T-36-21 stays: map-data keeps its anonymous read under AR-35-01). The view body is otherwise unchanged.

    2. Rewrite the wording around the listing so it says GM-only, keeping the threat ids as references:
       - Docstring of `api_encounter_all_decks`: change the wording to say it requires a GM login (`@login_required`, an anonymous caller is redirected to the login page), used by the GM console to show rooms across all levels. Keep the GET path line.
       - The comment above `stops_by_deck` (D-16, T-36-07, T-36-35): say the listing is GM-only now (review IN-03, quick 261206-hrm), so the shaft stops with their room and the shaft sizes reach GM sessions only; drop the sentence that calls the listing open to everyone and the one that calls its exposure an accepted-risk extension; keep the rule that `room` must never be added to the player wire (`adjacent_decks[].poi`), keep T-36-07 and T-36-35 cited.
       - The comment above the returned dict (D-11, D-17, T-38-11): say `doors` and the unfiltered `model_settings.accents` are GM-only for the same reason, and that the room geometry in `rooms` is now GM-only on this listing too while `api_encounter_map_data` still serves the current deck's rooms to anyone under risk AR-35-01. Keep the "no fault flag" sentence unchanged.
       Do not use the word that means open-to-everyone, and do not leave the phrase that pairs "accepted" directly with AR-35-01 inside this view's region; the gates below grep for both.

    3. `core/ship_scene.py`: in the `model_settings_for_gm` docstring, change "for the GM all-decks listing (D-11, AR-35-01)" so it says the GM-only all-decks listing (D-11, T-38-11, behind a GM login) and no longer cites AR-35-01. Leave the module docstring (line 8, T-38-01, about the player wire) untouched.

    4. `core/encounter_shafts.py`: in the `all_deck_shaft_pois` docstring, add one sentence that the listing requires a GM login, next to the existing "never on the player wire (T-36-07)" sentence. No code change.

    5. `codemaps/backend.md`: in the "3D Scene Payload (phase 38)" bullet on the GM all-decks listing, replace the trailing clause that says the listing extends the AR-35-01 exposure `rooms` already had with: the listing requires a GM login (`@login_required`, anonymous callers get the 302 to the login page), so `doors`, the unfiltered accents, hidden-room geometry and shaft stops with rooms reach GM sessions only; map-data stays anonymous under AR-35-01. The "View Conventions" auth bullet already documents the convention; leave it.

    6. `docs/schemas/schema-encounters.md` (Schema Sync rule: same commit as the gate): directly after the "Server-built stacked-view fields" table and before the `P7` paragraph, add one "Access" paragraph stating that `GET /api/encounter-map/<location_slug>/all-decks/` requires a GM login (Django session): an anonymous request gets a 302 to `/accounts/login/` and no deck data; `GET /api/encounter-map/<location_slug>/` (the displayed deck) stays readable without a login (risk AR-35-01). Keep it to two or three tight sentences in the style of the surrounding doc. The doc is pinned by `SchemaDocRotationTests` in `core/tests/test_deck_rotation.py`, so re-run that module.

    7. Re-confirm the frontend finding with greps before committing (no edit expected): `getAllDecks` appears outside tests only in `src/services/encounterApi.ts`, `src/components/gm/views/useLocationMapBundle.ts` and `src/components/gm/EncounterPanel.tsx`; `src/entries/` and `src/components/domain/` contain no call to it. If any player, terminal or shared domain code calls it, STOP and return a checkpoint to the orchestrator instead of committing.

    8. Run the full backend suite, then commit with message `fix(quick-261206-hrm): require a GM login on the all-decks listing (review IN-03)`, staging only the five files of this task. Record this commit's short hash for Task 3.
  </action>
  <verify>
    <automated>[ "$(grep -B1 '^def api_encounter_all_decks' core/views/encounter.py | grep -c '@login_required')" -ge 1 ] && [ "$(sed -n '/^def api_encounter_all_decks/,/^def api_terminal_data/p' core/views/encounter.py | grep -c 'accepted AR-35-01')" = 0 ] && [ "$(sed -n '/^def api_encounter_all_decks/,/^def api_terminal_data/p' core/views/encounter.py | grep -ci 'public')" = 0 ] && [ "$(grep -c 'GM login' docs/schemas/schema-encounters.md)" -ge 1 ] && [ "$(grep -c 'GM login' codemaps/backend.md)" -ge 1 ] && [ "$(sed -n '/^def model_settings_for_gm/,/^    return/p' core/ship_scene.py | grep -c 'AR-35-01')" = 0 ] && SECRET_KEY=test-only .venv/bin/python manage.py test core</automated>
  </verify>
  <done>
    The full `core` suite is green, including Task 1's new tests (anonymous 302 with empty body, GM 200 full listing, map-data anonymous 200) and every previously existing all-decks test. Gates, each recorded against HEAD (the parent of the RED commit): decorator on the line above `def api_encounter_all_decks` [HEAD=0 EXPECT>=1]; region from `def api_encounter_all_decks` to `def api_terminal_data` lines matching `accepted AR-35-01` [HEAD=2 EXPECT==0]; the same region matching `public` case-insensitively [HEAD=1 EXPECT==0]; the same region matching `login` case-insensitively [HEAD=0 EXPECT>=1]; the `model_settings_for_gm` docstring lines matching `AR-35-01` [HEAD=1 EXPECT==0] (the module docstring on the player wire keeps its cite); `GM login` count in `codemaps/backend.md` [HEAD=0 EXPECT>=1] and in `docs/schemas/schema-encounters.md` [HEAD=0 EXPECT>=1]. `core/views/encounter.py` still has the map-data view and its T-36-21 comment unchanged. No file under `src/` is modified. The frontend grep in step 7 shows only GM callers.
  </done>
</task>

<task type="auto">
  <name>Task 3: record IN-03 as fixed in the Phase 38 review disposition</name>
  <files>.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md</files>
  <read_first>
    .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
  </read_first>
  <action>
    1. Get the GREEN hash from Task 2: `git log -1 --format=%h --grep='^fix(quick-261206-hrm)'`. It must resolve to a real commit.

    2. Edit `.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md` with scoped `Edit` calls (the string `disposition: open` also belongs to IN-01, so include the `id: IN-03` and `severity: info` lines in the match):
       - Frontmatter finding `IN-03`: `disposition: open` becomes `disposition: fixed`.
       - Frontmatter counter: `open: 2` becomes `open: 1`. Leave `total: 8` and `recorded` unchanged.
       - Table row for IN-03: Disposition cell `fixed`, Source cell `quick 261206-hrm (<GREEN hash>)` using the real hash (same style as the existing IN-02 row, `quick 261204-cq4 (c1b778f)`). Replace the old "not reported by the current (incremental) review; kept from the first review" text.
       Do not edit `38-REVIEW.md`, `38-VERIFICATION.md` or `.planning/STATE.md`.

    3. Write `.planning/quick/261206-hrm-in-03-filter-the-all-decks-listing-per-v/261206-hrm-SUMMARY.md` (the execute-plan workflow's SUMMARY). Under the decisions heading, record: (a) IN-03 fixed by gating the all-decks listing with `@login_required` (302 to the login page, chosen over a JSON 401/403 because every GM view and existing test uses that pattern); (b) this NARROWS accepted risk AR-35-01: the listing (room geometry, hidden-room accents, doors, shaft stops with rooms, shaft sizes; T-36-07, T-36-35, T-38-11) is now GM-only, while `api_encounter_map_data` (T-36-21) is unchanged and still covered by AR-35-01; (c) STATE.md was not edited because the orchestrator owns it, so the orchestrator should record the narrowing there; (d) the brief called the Phase 36 G7 pin an all-decks test but it targets map-data, so it stays anonymous by design; (e) no frontend change, because the only callers are GM console code on a same-origin session; (f) `pnpm vitest run` not needed since no frontend file changed.

    4. Commit the disposition file and the SUMMARY with message `docs(quick-261206-hrm): record review IN-03 as fixed in the Phase 38 disposition`.
  </action>
  <verify>
    <automated>F=.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md; [ "$(grep -c 'disposition: fixed' $F)" -ge 7 ] && [ "$(grep -c '^open: 1$' $F)" -ge 1 ] && [ "$(grep -c '^| IN-03 | info | fixed | quick 261206-hrm (' $F)" -ge 1 ] && h=$(grep -o 'quick 261206-hrm ([0-9a-f]\{7,\})' $F | grep -o '[0-9a-f]\{7,\}') && git cat-file -e "$h^{commit}" && g=$(git log -1 --format=%H --grep='^fix(quick-261206-hrm)') && [ -z "$(git diff --name-only $g..HEAD -- .planning/STATE.md .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW.md .planning/phases/38-scene-contract-and-3d-generation/38-VERIFICATION.md)" ]</automated>
  </verify>
  <done>
    IN-03 is `fixed` in both the frontmatter and the table with source `quick 261206-hrm (<real GREEN hash>)`, and `open` is 1. Gates: `disposition: fixed` lines [HEAD=6 EXPECT>=7]; `^open: 1$` lines [HEAD=0 EXPECT>=1]; IN-03 fixed table row lines [HEAD=0 EXPECT>=1]; the recorded hash resolves with `git cat-file -e`. `38-REVIEW.md`, `38-VERIFICATION.md` and `.planning/STATE.md` are untouched. The SUMMARY exists and states the AR-35-01 narrowing under decisions.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| browser/LAN client to `/api/encounter-map/<slug>/all-decks/` | Untrusted caller (player phone, anyone on the LAN) requests GM-only scene data; the Django session is the only identity |
| GM console (same origin) to the same endpoint | Authenticated GM session cookie travels with the axios call |

## STRIDE Threat Register

Threat IDs are unique within this plan (no phase number applies to a quick task; prefix `T-hrm`). Existing ids cited below (T-36-07, T-36-21, T-36-35, T-38-11, AR-35-01) are the earlier phases' records, not renumbered.

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-hrm-01 | I | `api_encounter_all_decks` in `core/views/encounter.py` (hidden-room accents, door positions, shaft stops with rooms, shaft sizes, room geometry; T-36-07, T-36-35, T-38-11) | medium | mitigate | `@login_required` as the outermost decorator; anonymous callers get a 302 with an empty body. Pinned by `test_anonymous_get_is_redirected_to_login_with_no_deck_data` (status, Location prefix, empty body, no listing keys or ids) |
| T-hrm-02 | I | `api_encounter_map_data` (current deck rooms and room-level POIs, T-36-21) | low | accept | User decision: map-data is out of scope and stays covered by AR-35-01; a test pins that it is still readable without a login so the scope cannot drift silently |
| T-hrm-03 | E | "GM" means any authenticated user (no staff or role split) | low | accept | Matches every existing GM view and the documented convention in `codemaps/backend.md`; accounts are created by the GM only; no new privilege boundary is introduced |
| T-hrm-04 | D | GM console on an expired session: axios follows the 302 to the login HTML | low | accept | Same behaviour as every other GM endpoint; callers read `data.decks || []` and `data.manifest || null`, so an HTML string degrades to an empty map, never a crash; no change needed |
| T-hrm-SC | T | npm/pip/cargo installs | high | accept | No package installs in this plan; no new dependencies |
</threat_model>

<verification>
- `SECRET_KEY=test-only .venv/bin/python manage.py test core` passes (use `python3` if `.venv` is missing; ruff is not installed).
- `pnpm run typecheck` passes (no `src/` file changes, so this is a regression check only; `pnpm vitest run` is not needed because no frontend is touched).
- `git log --oneline -3` shows the RED test commit, the GREEN fix commit and the disposition commit, in that order.
- `git diff main --stat -- src` shows no frontend change from this plan.
</verification>

<success_criteria>
- Anonymous GET of the all-decks listing is refused (302 to login, empty body, no deck data); a logged-in GM still gets the full listing.
- `api_encounter_map_data` behaves exactly as before.
- Comments, docstrings, codemap and schema doc say the listing is GM-only; IN-03 is recorded as `fixed` with the GREEN hash and `open` is 1.
- The SUMMARY records the AR-35-01 narrowing under decisions; STATE.md was left to the orchestrator.
</success_criteria>

<output>
Create `.planning/quick/261206-hrm-in-03-filter-the-all-decks-listing-per-v/261206-hrm-SUMMARY.md` when done
</output>
