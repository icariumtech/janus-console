---
phase: quick-261203-xbm
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/components/domain/ship3d/surfaceChoice.ts
  - src/components/gm/views/EncounterView.tsx
  - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
  - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
  - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
  - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
autonomous: true
requirements: [WR-05]
user_setup: []

must_haves:
  truths:
    - "drawableOf returns false and does not throw when buildSceneModel throws (an authored room polygon of [1, 2] is the reproducing case)"
    - "The throw is logged once through console.error with a 'ship3d:' prefixed message, in the style of failClosed in sceneFault.ts"
    - "With the developer switch (dev_3d) off, the GM EncounterView never calls drawableOf or buildSceneModel, so a malformed non-active deck cannot reach it"
    - "With the switch on and a malformed deck, the GM EncounterView and the player EncounterView keep the 2D map instead of crashing"
    - "The player EncounterView already never builds the model with the switch off (sceneInput is null, so drawableOf returns before buildSceneModel); a regression test pins that"
    - "38-REVIEW-DISPOSITION.md records WR-05 as fixed, with this quick task id in the Source cell"
  artifacts:
    - path: "src/components/domain/ship3d/surfaceChoice.ts"
      provides: "drawableOf with a try/catch around buildSceneModel that logs once and returns false"
    - path: "src/components/gm/views/EncounterView.tsx"
      provides: "gmDrawable memo gated on the dev_3d switch"
  key_links:
    - from: "src/components/gm/views/EncounterView.tsx"
      to: "src/components/domain/ship3d/surfaceChoice.ts"
      via: "drawableOf(gmInput, true) is called only when activeView.dev_3d === true"
    - from: "src/components/domain/ship3d/surfaceChoice.ts"
      to: "src/components/domain/ship3d/scene/buildSceneModel.ts"
      via: "buildSceneModel call wrapped in try/catch inside drawableOf"
---

<objective>
Close WR-05 from the Phase 38 code review: `drawableOf` runs `buildSceneModel` unguarded inside a `useMemo` of the top-level
EncounterView components, so malformed geometry (an authored `polygon: [1, 2]`, which makes `roomGeometry` throw
"number 1 is not iterable") unmounts the whole encounter display, 2D fallback included. 38-VERIFICATION adds that the GM call
`drawableOf(gmInput, true)` has no dev switch guard, so it runs on every GM bundle even with `dev_3d` off.

Purpose: the probe whose job is "never show a broken pane" must itself fail closed to the 2D map, and live play with the dev
switch off must not execute any 3D scene-model code in the parent view.

Output:
- `drawableOf` catches a throw, logs once with a `ship3d:` prefix, returns `false`.
- The GM `gmDrawable` memo is gated on `activeView?.dev_3d === true`.
- The player view needs no code change: its `sceneInput` memo is already `null` unless `viewMode === 'map' && dev3d`, and
  `drawableOf(null, ...)` returns `false` before reaching `buildSceneModel`. A regression test pins that.
- Tests first (RED commit), then the fix (GREEN commit), then WR-05 marked fixed in the review disposition.

Out of scope (not requested): wrapping `Ship3DView`'s own `useMemo` (the optional extra in the WR-05 review text), and the
IN-01 / IN-02 / IN-03 findings.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@CLAUDE.md
@.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW.md

@src/components/domain/ship3d/surfaceChoice.ts
@src/components/domain/ship3d/scene/sceneFault.ts
@src/components/gm/views/EncounterView.tsx
@src/components/domain/encounter/EncounterView.tsx
@src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
@src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
@src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx

Facts verified at planning time (HEAD 5ef0bde):
- A room with `polygon: [1, 2]` makes `drawableOf` throw `TypeError: number 1 is not iterable` on both the player
  (`playerSceneInput`) and GM (`gmSceneInput`) inputs.
- `src/components/gm/views/EncounterView.tsx` line 491 is `const gmDrawable = useMemo(() => drawableOf(gmInput, true), [gmInput]);`
  and the dev switch is read only at `show3D({ dev3d: activeView?.dev_3d === true, ... })` (line ~493). `gmInput` is built whenever
  `bundleIsCurrent && bundle`, with the switch on or off.
- `src/components/domain/encounter/EncounterView.tsx` line ~203 builds `sceneInput` only when `viewMode === 'map' && dev3d`.
- `failClosed` in `src/components/domain/ship3d/scene/sceneFault.ts` logs with
  `console.error(\`ship3d: the ${label} check threw, so the deckplan is refused\`, error)`.
- No test currently mocks `buildSceneModel` or `surfaceChoice`; both EncounterView tests already mock `Ship3DView` and the 2D map
  (GM: `data-testid="map-2d"` / `ship3d`; player: same ids), so the branch rendered is observable.
- GM test helpers exist in `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx`: `deck(id, level, withRooms)`,
  `listing(slug, decks, modelSettings)`, `activeView(slug, overrides)`, `render(view)`, `surface()`, `flat()`, and
  `h.decks.current` to swap the all-decks listing.
- Player test helpers exist in `src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx`: `payload(edit)`, `mount(props)`,
  `surface(c)`, `flat(c)`; the fixture is `core/tests/fixtures/ship_scene_base_alpha.json` and the first room is `d.map.current_deck.rooms[0]`.
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1 (RED): failing tests for the guarded probe and the dev switch gate</name>
  <files>src/components/domain/ship3d/__tests__/surfaceChoice.test.ts, src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx, src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx</files>
  <behavior>
    - surfaceChoice: `drawableOf` on an input whose first room has `polygon: [1, 2]` returns `false`, does not throw, and calls `console.error` exactly once with a first argument that starts with `ship3d:` (spy on `console.error` with a no-op implementation and restore it). Cover the player input (`isGM` false) and the GM input (`isGM` true).
    - GM EncounterView, switch off: with `dev_3d: false` and an all-decks listing in which a deck room carries `polygon: [1, 2]`, the 2D map renders and the wrapped `buildSceneModel` is called zero times. Proves the parent view never builds the model with the switch off (not a crash test only).
    - GM EncounterView, switch on: with `dev_3d: true` and the same malformed listing, the render does not throw, `flat()` is not null, `surface()` has length 0 (the 2D map stays).
    - GM EncounterView, switch on, sane listing: the wrapped `buildSceneModel` IS called (guards against gating too hard); the existing "draws the generated ship" test already covers the rendered result.
    - Player EncounterView, switch on: a payload whose `map.current_deck.rooms[0].polygon` is `[1, 2]` renders without throwing and keeps the 2D map (`flat` not null, `surface` length 0).
    - Player EncounterView, switch off: the same malformed payload with `dev3d: false` keeps the 2D map and the wrapped `buildSceneModel` is called zero times (regression guard; passes at HEAD because the player view is already gated, that is expected).
  </behavior>
  <action>
In `src/components/domain/ship3d/__tests__/surfaceChoice.test.ts`, inside the existing `describe('drawableOf')` block, add the `polygon: [1, 2]` cases from the behavior list, using the existing `fixtureInput(edit)` helper with `d.map.current_deck.rooms[0].polygon = [1, 2]` for the player input. For the GM input build one with `gmSceneInput` (already exported next to `playerSceneInput` from `../scene/sceneInput`) over a one-deck listing whose room has `rects` plus `polygon: [1, 2]` and `model_settings: { grid_center: [1, 1] }`. Spy on `console.error` with `vi.spyOn(console, 'error').mockImplementation(() => {})` and restore in the test (or `afterEach`), so the output stays clean and the call count is asserted.

In the GM test file `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx` and the player test file `src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx`, wrap the real `buildSceneModel` in a counting mock so the tests can assert it is not invoked: use `vi.hoisted` for a counter and a `vi.mock` of `@/components/domain/ship3d/scene/buildSceneModel` whose factory takes `importOriginal`, spreads the real module and replaces `buildSceneModel` with a function that increments the counter and delegates to the real one. Reset the counter in the existing setup (`beforeEach` in the GM file; add a `beforeEach` import in the player file or clear it in its `afterEach`). The mock path must be the alias path in both files; vitest resolves it to the same module `surfaceChoice.ts` imports through `./scene/buildSceneModel`. Add the GM and player cases from the behavior list. For the malformed GM listing, set `h.decks.current` to a `listing(...)` whose first deck is built with the existing `deck(...)` helper and then given `polygon: [1, 2]` on its room; for the "non-active deck" wording in 38-VERIFICATION, put the malformed room on the second deck so the first deck stays sane.

Per the user decision for this fix (WR-05), these tests describe the required behavior: catch plus `ship3d:` log plus `false`, and no `buildSceneModel` call from the GM parent view with the switch off. Do not touch production code in this task.

TDD: this is the RED commit. Commit message `test(quick-261203-xbm): add failing tests for guarded drawableOf and dev3d-gated GM probe`. Expect these to fail at HEAD: the two `drawableOf` throw cases, the GM switch-off call-count case, the GM switch-on malformed case, and the player switch-on malformed case. The player switch-off regression case and the GM sane-listing call-count case are expected to pass already.
  </action>
  <verify>
    <automated>pnpm run typecheck && ! pnpm vitest run src/components/domain/ship3d/__tests__/surfaceChoice.test.ts src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx</automated>
  </verify>
  <done>
Typecheck passes. The three test files run and fail only on the new cases, with assertion failures or the reproduced `TypeError: number 1 is not iterable` (not import or syntax errors); every pre-existing test in those files still passes. RED commit made.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2 (GREEN): guard drawableOf and gate the GM drawable memo on the dev switch</name>
  <files>src/components/domain/ship3d/surfaceChoice.ts, src/components/gm/views/EncounterView.tsx</files>
  <behavior>
    - All Task 1 tests pass. All previously passing tests in `src/components/domain/ship3d`, `src/components/domain/encounter` and `src/components/gm/views` still pass.
  </behavior>
  <action>
In `src/components/domain/ship3d/surfaceChoice.ts`, change `drawableOf` so the `buildSceneModel` call and the `model.fault !== null || model.nodes.length > 0` expression sit inside a `try`, and a `catch (error)` logs once with `console.error` and returns `false`. Keep the early `if (!input) return false;`. The message must start with `ship3d:` and say the scene model threw so the 2D map stays, matching the `failClosed` style in `src/components/domain/ship3d/scene/sceneFault.ts` (message string first, caught error as the second argument). Fail closed to 2D means returning `false` here, which `show3D` turns into the 2D map for a deck map; a `model_url` (glb) map still follows its own path in `show3D` and is unaffected. Update the function's doc comment and the module header comment to state that a throw is caught and means "2D map stays" (per WR-05 and the 38-16 fail-closed rule), without describing it as a placeholder or later work.

In `src/components/gm/views/EncounterView.tsx`, hoist `const gmDev3d = activeView?.dev_3d === true;` above the `gmDrawable` memo. Make the memo `useMemo(() => (gmDev3d ? drawableOf(gmInput, true) : false), [gmDev3d, gmInput])` so, with the switch off, neither `drawableOf` nor `buildSceneModel` runs from the parent view. Replace the inline `activeView?.dev_3d === true` in the `show3D({ dev3d: ... })` call with `gmDev3d` so the switch is read in one place. Update the comment above the memo to say it is built only with the dev switch on (T-38-24 context stays). Leave `gmInput`, `modelUrl`, `deckCountOf` and `hasCentreOf` as they are: they are cheap, do not call `buildSceneModel`, and `Ship3DView` still receives the same `gmInput`.

Do not change `src/components/domain/encounter/EncounterView.tsx`: its `sceneInput` memo already returns `null` unless the switch is on, so `drawableOf` returns before `buildSceneModel` (the player half of the "gate on dev3d" request is satisfied by existing code and pinned by the Task 1 regression test).

TDD: this is the GREEN commit. Commit message `fix(quick-261203-xbm): guard drawableOf against buildSceneModel throws and gate GM drawable on dev_3d (WR-05)`.
  </action>
  <verify>
    <automated>pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views && pnpm run typecheck</automated>
  </verify>
  <done>
`drawableOf` returns `false` and logs one `ship3d:` console.error for a malformed polygon instead of throwing. With `dev_3d` off the GM view never calls `drawableOf` (zero `buildSceneModel` calls); with it on, a malformed deck keeps the 2D map. Vitest on the three directories and `pnpm run typecheck` both pass. GREEN commit made.
Acceptance checks: `grep -c "ship3d:" src/components/domain/ship3d/surfaceChoice.ts` is at least 1 [HEAD=0 EXPECT>=1]; `grep -c "gmDev3d" src/components/gm/views/EncounterView.tsx` is at least 3 [HEAD=0 EXPECT>=3]; `grep -c "drawableOf(gmInput, true)" src/components/gm/views/EncounterView.tsx` is 1 [HEAD=1 EXPECT=1, the call stays, now behind the switch].
  </done>
</task>

<task type="auto">
  <name>Task 3: record WR-05 as fixed in the Phase 38 review disposition</name>
  <files>.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md</files>
  <action>
This task is done by the executor in this plan (not left to the orchestrator), after the GREEN commit exists. Read the GREEN commit short hash with `git log -1 --format=%h` right after Task 2 is committed. In `.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md` make three scoped `Edit` replacements: (1) in the frontmatter findings entry `id: WR-05`, change `disposition: open` to `disposition: fixed`; (2) change the frontmatter count `open: 4` to `open: 3`; (3) replace the table row `| WR-05 | warning | open | - |` with `| WR-05 | warning | fixed | quick 261203-xbm (<GREEN hash>) |`. Do not touch the other rows, the `recorded:` line, or the explanatory text below the table. Use `Edit`, not `Write`.

Commit message `docs(quick-261203-xbm): mark Phase 38 WR-05 fixed in review disposition`.
  </action>
  <verify>
    <automated>test "$(grep -c '^| WR-05 | warning | fixed | quick 261203-xbm' .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md)" = 1 && test "$(grep -c '^open: 3$' .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md)" = 1 && test "$(grep -A2 'id: WR-05' .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md | grep -c 'disposition: fixed')" = 1</automated>
  </verify>
  <done>
WR-05 reads `fixed` in the frontmatter and the table, the Source cell names `quick 261203-xbm` with the GREEN commit hash, and the frontmatter `open` count is 3 [HEAD: row count 0, `open: 3` count 0, fixed-after-WR-05 count 0; each EXPECT=1]. Docs commit made.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| authored deckplan YAML to scene model | Campaign data (GM-authored, malformed shapes possible) crosses into `buildSceneModel` inside the parent EncounterView render |
| dev switch to live play | `dev_3d` off must leave live GM and player views byte-for-byte on the 2D path |

## STRIDE Threat Register

Threat IDs are unique within a phase; the Phase 38 plans use `T-38-NN`. This quick task continues after the highest one in use.

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-38-40 | Denial of Service | `drawableOf` in `surfaceChoice.ts` called from both EncounterView memos | medium | mitigate | try/catch around `buildSceneModel`, log once with a `ship3d:` prefix, return `false` so the 2D map stays; covered by the malformed-polygon tests |
| T-38-41 | Denial of Service | GM EncounterView `gmDrawable` memo runs for every GM bundle with `dev_3d` off | medium | mitigate | gate the memo on `activeView?.dev_3d === true` so the model is never built from the parent view with the switch off; covered by the zero-call test |
| T-38-42 | Information Disclosure | `console.error` logs the caught error | low | accept | The error is a TypeError message from authored geometry, no secrets; same exposure as the existing `failClosed` logging |
| T-38-SC | Tampering | npm/pip/cargo installs | high | mitigate | No package installs in this plan; nothing to gate |
</threat_model>

<verification>
- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views` passes.
- `pnpm run typecheck` passes.
- `git log --oneline -3` shows the RED `test(quick-261203-xbm)`, GREEN `fix(quick-261203-xbm)` and docs `docs(quick-261203-xbm)` commits in that order.
- Manual spot check not required: no styling or layout change.
</verification>

<success_criteria>
- A malformed room polygon no longer crashes either EncounterView; the 2D map stays and one `ship3d:` error is logged.
- With `dev_3d` off, the GM EncounterView makes zero `buildSceneModel` calls; the player view already did and a test now pins it.
- WR-05 is `fixed` in `38-REVIEW-DISPOSITION.md` with `quick 261203-xbm` in the Source cell.
- RED commit precedes GREEN commit (TDD mode on).
</success_criteria>

<output>
Create `.planning/quick/261203-xbm-fix-wr-05-guard-drawableof-against-build/261203-xbm-SUMMARY.md` when done
</output>
