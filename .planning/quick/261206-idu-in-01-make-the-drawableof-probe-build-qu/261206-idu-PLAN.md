---
phase: quick-261206-idu
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts
  - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
  - src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts
  - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
  - src/components/domain/ship3d/scene/sceneLog.ts
  - src/components/domain/ship3d/scene/buildSceneModel.ts
  - src/components/domain/ship3d/scene/sceneFault.ts
  - src/components/domain/ship3d/scene/contract.ts
  - src/components/domain/ship3d/scene/generate/shapes.ts
  - src/components/domain/ship3d/scene/generate/hull.ts
  - src/components/domain/encounter/hull/hullNormalizer.ts
  - src/components/domain/ship3d/surfaceChoice.ts
  - codemaps/frontend.md
  - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
autonomous: true
requirements: [GEN-01]
user_setup: []

estimate:
  tokens: 50000
  raw_tokens: 50000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "drawableOf builds its probe model quietly: for a door-drop input, an input that trips every other model-path warning (invalid deck_spacing, a bad room shape, a malformed hull polygon or hole), and an input whose validator throws, the probe makes zero console warn and zero console error calls"
    - "Ship3DView's own build logs exactly as today: the same door-drop input mounted through Ship3DView still makes exactly one console warn, and the same throwing validator through buildSceneModel's default path still makes exactly one console error"
    - "drawableOf's answer is unchanged (true for a fault, true for a drawable map, false for a throw), and the SceneModel built with the quiet option is deep-equal to the default build, key included"
    - "Defaults are unchanged: buildSceneModel(input, viewer), sceneFault(input), resolveDeckSpacing(raw), roomOutlines(room), roomShapeParts(room), hullShellOutlines(shared, deck), mergeHulls(...hulls) and normalizeHull(hull) keep logging exactly as before for every caller that passes no log argument (the renderer generators, the 2D map, every existing test)"
    - "drawableOf keeps its own catch-and-log for a THROWN buildSceneModel (WR-05, message `ship3d: the scene model threw, so the 2D map stays`); the existing WR-05 tests pass unchanged"
    - "38-REVIEW-DISPOSITION.md records IN-01 as fixed with source `quick 261206-idu (<GREEN hash>)` in the frontmatter and the table, and the open count drops from 1 to 0; 38-REVIEW.md and 38-VERIFICATION.md are untouched"
  artifacts:
    - path: "src/components/domain/ship3d/scene/sceneLog.ts"
      provides: "SceneLog sink (consoleLog default, quietLog no-op), SceneBuildOptions { quiet? } and sceneLogFor(options)"
    - path: "src/components/domain/ship3d/scene/buildSceneModel.ts"
      provides: "buildSceneModel(input, viewer, options?) threading one SceneLog to every logging site on the model path"
    - path: "src/components/domain/ship3d/surfaceChoice.ts"
      provides: "drawableOf passing the quiet option; its WR-05 catch-and-log kept"
    - path: "src/components/domain/encounter/hull/hullNormalizer.ts"
      provides: "an optional warn sink on normalizeHull and a mergeHullsWith(warn, ...hulls) sibling of mergeHulls"
  key_links:
    - from: "src/components/domain/ship3d/surfaceChoice.ts"
      to: "src/components/domain/ship3d/scene/buildSceneModel.ts"
      via: "drawableOf calls buildSceneModel(input, { kind }, { quiet: true }); Ship3DView.tsx keeps the two-argument call and is not edited"
    - from: "src/components/domain/ship3d/scene/buildSceneModel.ts"
      to: "src/components/domain/ship3d/scene/sceneFault.ts"
      via: "sceneFault(input, log) so the fail-closed error goes through the same sink"
    - from: "src/components/domain/ship3d/scene/generate/hull.ts"
      to: "src/components/domain/encounter/hull/hullNormalizer.ts"
      via: "mergeHullsWith((message) => log.warn(message), sharedHull, deckHull) so the shared normalizer's warnings obey the sink"
---

<objective>
Close Phase 38 review IN-01: `drawableOf` (`src/components/domain/ship3d/surfaceChoice.ts`) and `Ship3DView` each call
`buildSceneModel` on the same input, so every warning or error on the model path (the door-drop warn in
`buildSceneModel.ts`, the fail-closed error in `sceneFault.ts`, and the other model-path warns found by the grep below)
is logged twice for one fault. The user decided (do not revisit): make the `drawableOf` probe quiet. Its build must emit
no console warn/error from the model or fault path, while `Ship3DView`'s build still logs exactly as today. Defaults stay
unchanged so every other caller keeps logging. No monkey-patching of console.

Every logging site on the model path, found by `grep -rn "console\.\(warn\|error\)" src/components/domain/ship3d` and by
following the imports of `buildSceneModel` (the grep alone misses the shared hull normalizer):
- `scene/buildSceneModel.ts` door-drop warn (dropped doors per deck)
- `scene/sceneFault.ts` `failClosed` error (a validator that throws)
- `scene/contract.ts` `resolveDeckSpacing` warn (invalid deck_spacing)
- `scene/generate/shapes.ts` `roomShapeParts` skip warn (called by `roomOutlines` from `buildSceneModel`)
- `scene/generate/hull.ts` `hullShellOutlines` warns (four sites)
- `src/components/domain/encounter/hull/hullNormalizer.ts` `[hullNormalizer]` warns, reached through `mergeHulls` from
  `hullShellOutlines`; this module is shared with the 2D map, so its change is an optional parameter only
- NOT on the model path, so NOT touched: `scene/generate/doors.ts`, `floors.ts` (the renderer's generators, run once for
  the model that is mounted) and `surfaceChoice.ts` itself (the probe's own catch)

Design (planner's call, delegated by the user): a small `SceneLog` sink (`warn`, `error`) in a new `scene/sceneLog.ts`,
with `consoleLog` (the default, forwards to the console looked up at call time so a test spy sees it) and `quietLog`
(no-ops). The public switch is one optional third parameter on `buildSceneModel`, `{ quiet?: boolean }`, mapped to a sink
by `sceneLogFor`. The internal sites take the sink as a trailing optional parameter that defaults to `consoleLog`, so no
existing call changes behaviour. Evidence for choosing a sink over a bare boolean at the leaves: the shared hull
normalizer is outside `ship3d`, so it gets a plain `(message: string) => void` warn parameter instead of importing from
`ship3d`.

Decision on drawableOf's own catch-and-log (WR-05, quick 261203-xbm): it STAYS, unchanged. Reasons: (1) it is a different
message that reports a different event, "the builder threw", not a fault the model survived, so it is not one of the
duplicates IN-01 names; (2) a throw makes `drawableOf` answer false, `show3D` is then false and `Ship3DView` is never
mounted, so nothing else builds the model and nothing else logs: it is the only record of why a dev3d display fell back
to 2D; (3) the probe runs only with dev3d on (`gm/views/EncounterView.tsx` calls it as `gmDev3d ? drawableOf(...) : false`
and the player `EncounterView.tsx` passes a null input unless dev3d), so there is no live-play noise to remove. The
existing WR-05 tests therefore stay green UNCHANGED. Accepted trade-off, stated so the SUMMARY records it: when the quiet
probe judges a map undrawable and no fault or throw is involved (for example no usable centre), the model-path warnings for
that map are no longer logged at all, because `Ship3DView` never mounts for it. Nothing 3D was refused and nothing was
drawn, so those warnings are not actionable; the two signals that matter stay (a fault mounts `Ship3DView`, which logs
it; a throw is logged by the catch).

TDD (user choice): Task 1 commits RED, Task 2 commits GREEN, Task 3 records the GREEN hash. Tracer-first note: the change
is one optional parameter threaded through one layer (the pure model builder), and the RED tests drive the real
`drawableOf` and the real `Ship3DView` end to end on the real model path, so they are the slice; no separate tracer task.
Do NOT edit `.planning/STATE.md` (the orchestrator owns it).
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@.planning/STATE.md
@src/components/domain/ship3d/surfaceChoice.ts
@src/components/domain/ship3d/scene/buildSceneModel.ts
@src/components/domain/ship3d/scene/sceneFault.ts
@.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
</context>

<!-- planner-discipline-allow: quiet -->
<!-- The word quiet is the feature name here. The only negative gate on it is Ship3DView.tsx, which no task edits, so the action text cannot echo into it. -->

<tasks>

<task type="auto" tdd="true">
  <name>Task 1 (RED): tests that a quiet probe makes no console warn or error while the Ship3DView path still logs</name>
  <files>src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts, src/components/domain/ship3d/__tests__/surfaceChoice.test.ts, src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts, src/components/domain/ship3d/__tests__/Ship3DView.test.tsx</files>
  <read_first>
    src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts (the `ship()` fixture, `room`/`door` helpers, and the existing "drops an off-wall door with one warning" test);
    src/components/domain/ship3d/__tests__/surfaceChoice.test.ts (`fixtureInput`, the drawableOf describe and its WR-05 describe);
    src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts (the hoisted `spies`, `boom`, `errorSpy`, `input()` and the module mocks);
    src/components/domain/ship3d/__tests__/Ship3DView.test.tsx (`mount`, `playerInput`, `byId` and the component mocks);
    src/components/domain/ship3d/scene/sceneInput.ts (`playerSceneInput`, `hullDecks`, `sharedHull` mapping);
    src/types/encounterMap.ts (`HullDef`)
  </read_first>
  <behavior>
    - A quiet build of a noisy input (invalid deck_spacing, a polygon room with two vertices, an off-wall door, a shared hull with a two-vertex polygon, an oversized-coordinate polygon and a hole inside no polygon) makes zero console warn and zero console error calls, for the player and the GM viewer. FAILS at HEAD (the option is ignored, so it logs).
    - The default build of the same noisy input logs a message for every site: the deck_spacing fallback, the skipped room shape, the dropped door, the `[hullNormalizer]` warn, the dropped hull polygon and the dropped hull hole. Passes at HEAD (it proves the fixture reaches every site, so the quiet test cannot pass vacuously).
    - The quiet build is deep-equal to the default build of the same input, `key` included, for both viewers. Passes at HEAD and must keep passing.
    - `drawableOf` on a door-drop player input (and with `isGM` true) returns true and makes zero console warn and error calls. FAILS at HEAD.
    - The same door-drop input through the normal build, `buildSceneModel(input, { kind: 'player' })`, makes exactly one console warn matching `dropped 1 door`. Passes at HEAD and must keep passing.
    - With the rotation validator mocked to throw, `buildSceneModel(input(), viewer, { quiet: true })` returns the fault marker `{ rotation: true, door: false }` with zero nodes and zero console error calls (FAILS at HEAD); the same input with no options still makes exactly one console error (passes at HEAD).
    - With the rotation, the door, or both validators mocked to throw, `drawableOf(input(), false)` and `drawableOf(input(), true)` return true (a fault counts as drawable) and make zero console error calls. FAILS at HEAD.
    - Mounting `Ship3DView` with the door-drop player input shows the generated ship and makes exactly one console warn. Passes at HEAD and must keep passing (the "Ship3DView still logs as today" guard).
  </behavior>
  <action>
    Name every new describe with the suffix `(review IN-01)` so the RED gate can tell new failures from old ones. Every test is added; no existing test or assertion is edited.

    1. `src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts`: add a describe `the quiet option (review IN-01)` at the end. Build a local `noisyShip()` from the existing `ship()`: set `settings.deckSpacing` to 0; replace `decks[0]` with a copy whose `rooms` are LOW_ROOMS plus one room `{ id: 'bad_shape', name: 'BAD', polygon: [[0, 0], [1, 1]] }` and whose `doors` are LOW_DOORS plus the off-wall `door('door_far', ['bridge'], 40, 40, 0)` (the pattern the existing door-drop test uses); set `sharedHull` to the existing SHARED_HULL polygon plus `polygons` holding a two-vertex polygon `[[0, 0], [1, 1]]` and an oversized one `[[0, 0], [20000, 0], [20000, 5]]`, plus `holes` holding one three-vertex hole `[[100, 100], [101, 100], [101, 101]]` (cast to the `HullDef` type). Then three tests: (a) the default build, with a console warn spy and a console error spy (both `mockImplementation(() => {})`), has warn messages matching each of `ignoring invalid deck_spacing`, `skipped a shape of room bad_shape`, `dropped 1 door\(s\) on deck low`, `\[hullNormalizer\]`, `dropped a hull polygon` and `dropped a hull hole`; (b) `it.each` over the player and GM viewers: a build with the third argument `{ quiet: true }` leaves both spies uncalled; (c) `it.each` over the viewers: the quiet build `toEqual` the default build of the same input (compare after the default build, with the spies installed so output stays clean) and the two `key` strings are equal. If a message pattern in (a) does not match, change the fixture so the site is reached, never the pattern. The sixth site, `skipped a hull that could not be read`, is not reachable from data because the normalizer does not throw; it is threaded in Task 2 but has no test.

    2. `src/components/domain/ship3d/__tests__/surfaceChoice.test.ts`: import `buildSceneModel` from `../scene/buildSceneModel`. Inside the existing `describe('drawableOf')` add a nested describe `the probe builds quietly (review IN-01)` with `afterEach(vi.restoreAllMocks)`. Its helper `doorDropInput()` is `fixtureInput` with an edit that pushes `{ id: 'door_far', rooms: ['command_center'], position: { x: 400, y: 400, angle: 0 }, type: 'standard', status: 'CLOSED' }` onto `d.map.current_deck.doors` (the fixture door shape is `{ id, rooms, type, status, position: { x, y, angle } }`). Tests: (a) the normal build `buildSceneModel(doorDropInput(), { kind: 'player' })` with a warn spy makes exactly one call whose first argument matches `dropped 1 door`; (b) `it.each([false, true])` for `isGM`: with a warn spy and an error spy, `drawableOf(doorDropInput(), isGM)` is true and neither spy was called. Leave the WR-05 describe untouched.

    3. `src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts`: add `import { drawableOf } from '../../surfaceChoice'` next to the existing imports (the file's module mocks apply, which is the point). Add a describe `the quiet build (review IN-01)` using the file's existing `spies`, `boom`, `errorSpy` and `input()`: (a) `it.each` over the viewers: with the rotation validator set to throw, `buildSceneModel(input(), viewer, { quiet: true })` has `fault` equal to `{ rotation: true, door: false }`, zero nodes, and `errorSpy` not called; (b) with the rotation validator set to throw, `buildSceneModel(input(), { kind: 'player' })` with no options makes exactly one `errorSpy` call whose first argument matches `^ship3d:.*rotation` (the default path still logs); (c) `it.each` over three cases (rotation throws, door throws, both throw) and over `isGM` false and true: `drawableOf(input(), isGM)` is true and `errorSpy` was not called.

    4. `src/components/domain/ship3d/__tests__/Ship3DView.test.tsx`: at the end add a describe `Ship3DView: its own build still logs (review IN-01)` with one test. Install a console warn spy (`mockImplementation(() => {})`; the file's `afterEach` already restores mocks), `mount` the view with `input: playerInput(...)` whose edit pushes the same `door_far` door onto `d.map.current_deck.doors`, then expect `byId(view, 'generated-ship')` not null and the warn spy called exactly once with a first argument matching `dropped 1 door`.

    5. Run the RED gate in `<verify>`. Confirm each new failing test fails for the right reason: a quiet-probe test fails with a non-zero call count on the console spy, never with a TypeError, an import error or a fixture error. The Task 1 tests will not typecheck until Task 2 (the third argument of `buildSceneModel` does not exist yet), so do NOT run `pnpm run typecheck` here. Do not touch any non-test file.

    6. Commit with message `test(quick-261206-idu): RED tests for the quiet drawableOf probe (review IN-01)`, staging only the four test files.
  </action>
  <verify>
    <automated>rm -f /tmp/idu-red.json; pnpm vitest run src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts src/components/domain/ship3d/__tests__/surfaceChoice.test.ts src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts src/components/domain/ship3d/__tests__/Ship3DView.test.tsx --reporter=json --outputFile=/tmp/idu-red.json >/dev/null 2>&1; node -e "const r=require('/tmp/idu-red.json');const f=r.testResults.flatMap(t=>t.assertionResults).filter(a=>a.status==='failed').map(a=>a.fullName);console.log(f.join('\n'));process.exit(f.length>=6&&f.every(n=>n.includes('IN-01'))?0:1)"</automated>
  </verify>
  <done>
    RED is proven for the right reason: the failed tests are exactly the new quiet-probe tests, every failing full name contains `IN-01`, and no pre-existing test fails. Expected failing set: the two quiet-build viewers in buildSceneModel.test.ts, the two `isGM` cases of `drawableOf` on the door-drop input, the two viewers of the quiet fault build, and the six `drawableOf` throwing-validator cases, so at least 6 failures [HEAD=0 EXPECT>=6]. Failed tests whose name lacks `IN-01` [HEAD=0 EXPECT==0, read together with the failed count, which is 0 at HEAD, so the pair is not vacuous]. The guard tests (default build logs every site, quiet equals default, the normal build logs the door drop once, the default throwing validator logs one error, Ship3DView logs one warn) PASS at HEAD. Only the four test files are committed; the existing WR-05 tests are untouched and green.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2 (GREEN): thread a log sink through the model path and make drawableOf build quietly</name>
  <files>src/components/domain/ship3d/scene/sceneLog.ts, src/components/domain/ship3d/scene/buildSceneModel.ts, src/components/domain/ship3d/scene/sceneFault.ts, src/components/domain/ship3d/scene/contract.ts, src/components/domain/ship3d/scene/generate/shapes.ts, src/components/domain/ship3d/scene/generate/hull.ts, src/components/domain/encounter/hull/hullNormalizer.ts, src/components/domain/ship3d/surfaceChoice.ts, codemaps/frontend.md</files>
  <read_first>
    src/components/domain/ship3d/scene/buildSceneModel.ts (the header comment, `buildSceneModel`, the door loop and the hull loop);
    src/components/domain/ship3d/scene/sceneFault.ts (`failClosed`, `sceneFault`);
    src/components/domain/ship3d/scene/contract.ts (`resolveDeckSpacing`);
    src/components/domain/ship3d/scene/generate/shapes.ts (`roomShapeParts`, `roomOutlines`);
    src/components/domain/ship3d/scene/generate/hull.ts (`hullShellOutlines`);
    src/components/domain/encounter/hull/hullNormalizer.ts (`isValidPolygon`, `normalizeHull`, `mergeHulls`);
    src/components/domain/encounter/hull/__tests__/hullNormalizer.test.ts (the warn assertions that must stay green);
    src/components/domain/ship3d/surfaceChoice.ts (`drawableOf`);
    src/components/domain/ship3d/scene/generate/rooms.ts (callers of `roomOutlines` and `roomShapeParts` that must keep the default);
    codemaps/frontend.md lines 180-205
  </read_first>
  <behavior>
    - Every Task 1 test passes: the quiet build and the quiet probe log nothing, the default paths log exactly as before.
    - All 2-argument and 1-argument calls of the touched functions behave byte-for-byte as before (same message, same arguments to the console, same count).
    - The model, including `key`, is identical with and without the quiet option; the fault result of `sceneFault` does not depend on the sink.
  </behavior>
  <action>
    The change is one optional parameter threaded through seven small edits. It is not split further because a half-threaded state would leave the probe only partly quiet; each edit is a few lines and the full suite is the safety net.

    1. Create `src/components/domain/ship3d/scene/sceneLog.ts`. Header comment: where model-path logs go, review IN-01, and that the sink never changes what the model computes. Export (a) interface `SceneLog` with `warn(...args: unknown[]): void` and `error(...args: unknown[]): void`; (b) `consoleLog`, whose `warn` and `error` are arrow functions that look up the console method at call time and forward every argument unchanged (never store the method reference at import time, or a test spy installed later would miss the call, and never add or drop an argument, so existing assertions on the first and second arguments keep working); (c) `quietLog`, both methods no-ops; (d) interface `SceneBuildOptions` with one optional field `quiet?: boolean`; (e) `sceneLogFor(options?: SceneBuildOptions): SceneLog` returning `quietLog` only when `options?.quiet === true`, else `consoleLog`. Nothing else, no import from other scene files (they import this one).

    2. `src/components/domain/ship3d/scene/sceneFault.ts`: import `consoleLog` and the `SceneLog` type from `./sceneLog`. `failClosed(label, compute)` takes a third parameter `log: SceneLog` and reports through `log.error` with the same message and the same two arguments (the message, then the caught error). `sceneFault(input, log: SceneLog = consoleLog)` passes `log` to both `failClosed` calls. `sceneFaultDetails`, `safe` and everything else stay as they are (they never log). Update the header sentence "(logged)" only if it would now be wrong; it is not.

    3. `src/components/domain/ship3d/scene/contract.ts`: `resolveDeckSpacing(raw, log: SceneLog = consoleLog)` reports through `log.warn`, same message. Import from `./sceneLog`.

    4. `src/components/domain/ship3d/scene/generate/shapes.ts`: `roomShapeParts(room, log: SceneLog = consoleLog)` makes its `skip` helper call `log.warn` with the same message; `roomOutlines(room, log: SceneLog = consoleLog)` passes `log` through. Import from `../sceneLog`. The renderer's `rooms.ts` calls both with one argument and so keeps the default; do not edit `rooms.ts`, `doors.ts`, `floors.ts` or `buildParts.ts`.

    5. `src/components/domain/encounter/hull/hullNormalizer.ts` (shared with the 2D map, so every change is additive): export `type HullWarn = (message: string) => void`; add a module-private default `consoleHullWarn` that forwards its message to the console warn, looked up at call time. `isValidPolygon` gains a fourth parameter `warn: HullWarn` and uses it for both messages (text unchanged). `normalizeHull(authored, warn: HullWarn = consoleHullWarn)` passes it on to both `isValidPolygon` call sites. Add `export function mergeHullsWith(warn: HullWarn, ...inputs)` holding the current `mergeHulls` body but calling `normalizeHull(input, warn)`; `mergeHulls(...inputs)` becomes a one-line delegate to `mergeHullsWith(consoleHullWarn, ...inputs)`, keeping its exact signature and its doc comment. Check that no caller uses `normalizeHull` as a bare `.map` callback (an index would land in `warn`): `roomGeometry.ts` calls it with one argument.

    6. `src/components/domain/ship3d/scene/generate/hull.ts`: `hullShellOutlines(sharedHull, deckHull, log: SceneLog = consoleLog)`; import `mergeHullsWith` instead of `mergeHulls` from the normalizer and call it as `mergeHullsWith((message) => log.warn(message), sharedHull, deckHull)`; the four warns in the function (the catch, the unreadable polygon, the hole inside no polygon) go through `log.warn` with unchanged messages. Update the file header sentence that names `mergeHulls` if it would read wrong.

    7. `src/components/domain/ship3d/scene/buildSceneModel.ts`: import `sceneLogFor` and the types `SceneBuildOptions` and `SceneLog` from `./sceneLog`, and re-export `SceneBuildOptions` next to the existing `export type { SceneFault }`. Signature becomes `buildSceneModel(input, viewer, options: SceneBuildOptions = {})`. First line of the body: `const log = sceneLogFor(options)`. Pass `log` to `resolveDeckSpacing(settings.deckSpacing, log)`, `sceneFault(input, log)`, `roomOutlines({ id, geometry }, log)` and `hullShellOutlines(input.sharedHull, hullDeck.hull, log)`, and make the door-drop line call `log.warn` with the same message. Add one bullet to the header comment: the optional third argument `{ quiet: true }` silences every warning and error on this path for a caller that only probes the model (`drawableOf`, review IN-01); it never changes the model or its key. Do not change `finish`, `nodeGeometryKeyPart` or any node field.

    8. `src/components/domain/ship3d/surfaceChoice.ts`: the `buildSceneModel` call in `drawableOf` gains a third argument that sets the quiet option on. Keep the `catch` and its single error log exactly as they are (decision in the objective). Update the `drawableOf` doc comment: it builds the same model quietly, so a door drop or a fail-closed error is logged once, by `Ship3DView`; only the probe's own "the builder threw" error is kept, because nothing else would report it. Update the module header only if a sentence becomes wrong. Do NOT edit `Ship3DView.tsx` (it keeps the two-argument call and logs as today).

    9. `codemaps/frontend.md` (the Scene contract and Dev switch bullets, lines about `buildSceneModel(input, viewer)` and `drawableOf`): document the signature as `buildSceneModel(input, viewer, { quiet? })`, and say `drawableOf` builds the same model quietly so a fault or warning is logged once, by `Ship3DView`. Keep the lines tight. No `docs/schemas/` change: no data shape moved.

    10. Run the verification below. Then run `pnpm vitest run src/components/domain/encounter/hull` (the 2D normalizer tests assert the warn text) and confirm green. Commit with message `fix(quick-261206-idu): build the drawableOf probe quietly so a fault logs once (review IN-01)`, staging only the nine files of this task. Record this commit's short hash for Task 3.
  </action>
  <verify>
    <automated>pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views && pnpm run typecheck && [ "$(grep -hE 'console\.(warn|error)' src/components/domain/ship3d/scene/buildSceneModel.ts src/components/domain/ship3d/scene/sceneFault.ts src/components/domain/ship3d/scene/contract.ts src/components/domain/ship3d/scene/generate/shapes.ts src/components/domain/ship3d/scene/generate/hull.ts | grep -vcE '^\s*(\*|//|/\*)')" = 0 ] && [ "$(grep -hE 'console\.(warn|error)' src/components/domain/encounter/hull/hullNormalizer.ts | grep -vcE '^\s*(\*|//|/\*)')" = 1 ] && [ "$(grep -c 'quiet' src/components/domain/ship3d/Ship3DView.tsx)" = 0 ] && grep -q 'quiet: true' src/components/domain/ship3d/surfaceChoice.ts</automated>
  </verify>
  <done>
    The three suites named in the brief pass (`src/components/domain/ship3d`, `src/components/domain/encounter`, `src/components/gm/views`), including every Task 1 test and the unchanged WR-05 tests, and `pnpm run typecheck` passes. Gates, each recorded against HEAD (the parent of the RED commit): code lines (comment lines filtered out) calling the console warn or error in `buildSceneModel.ts`, `sceneFault.ts`, `contract.ts`, `generate/shapes.ts` and `generate/hull.ts` together [HEAD=7 EXPECT==0]; the same count in `hullNormalizer.ts` [HEAD=2 EXPECT==1, the single default sink]; occurrences of `quiet` in `surfaceChoice.ts` [HEAD=0 EXPECT>=1]; occurrences of `quiet` in `Ship3DView.tsx` [HEAD=0 EXPECT==0, it must keep logging]. `Ship3DView.tsx`, `rooms.ts`, `doors.ts`, `floors.ts` and `buildParts.ts` are unmodified. `codemaps/frontend.md` shows the new signature. Only the nine files of this task are committed.
  </done>
</task>

<task type="auto">
  <name>Task 3: record IN-01 as fixed in the Phase 38 review disposition</name>
  <files>.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md</files>
  <read_first>
    .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
  </read_first>
  <action>
    1. Get the GREEN hash from Task 2: `git log -1 --format=%h --grep='^fix(quick-261206-idu)'`. It must resolve to a real commit.

    2. Edit `.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md` with scoped `Edit` calls (match a few lines around each change so the match is unique):
       - Frontmatter finding `IN-01`: its disposition value changes from open to fixed (include the `id: IN-01` and `severity: info` lines in the match so it is unique among the findings).
       - Frontmatter counter: `open: 1` becomes `open: 0`. Leave `total: 8` and `recorded` unchanged.
       - Table row for IN-01: the Disposition cell becomes `fixed` and the Source cell becomes `quick 261206-idu (<GREEN hash>)` with the real hash, in the same style as the existing rows (for example `quick 261206-hrm (de9cd0c)`). Replace the old `- (id reused: ...)` source text.
       Do not edit `38-REVIEW.md`, `38-VERIFICATION.md` or `.planning/STATE.md`.

    3. Write `.planning/quick/261206-idu-in-01-make-the-drawableof-probe-build-qu/261206-idu-SUMMARY.md` (the execute-plan workflow's SUMMARY). Under the decisions heading record: (a) IN-01 fixed by an optional `{ quiet }` option on `buildSceneModel` mapped to an internal `SceneLog` sink threaded through `sceneFault`, `resolveDeckSpacing`, `roomOutlines`/`roomShapeParts`, `hullShellOutlines` and the door-drop site, with `drawableOf` the only caller that sets it; (b) the shared 2D hull normalizer got an optional warn parameter and a `mergeHullsWith` sibling, additive only, so the `[hullNormalizer]` warnings obey the probe's quiet option; (c) drawableOf's own WR-05 catch-and-log was KEPT with the three reasons from the plan objective, and the WR-05 tests were not changed; (d) the accepted trade-off for a map the quiet probe judges undrawable without a fault or throw; (e) the renderer generators (`rooms.ts`, `doors.ts`, `floors.ts`) keep default logging because they run once for the mounted model and are not part of the probe; (f) `Ship3DView.tsx` was not edited; (g) the sixth hull site (`skipped a hull that could not be read`) is threaded but unreachable from data, so it has no test; (h) STATE.md was not edited because the orchestrator owns it.

    4. Commit the disposition file and the SUMMARY with message `docs(quick-261206-idu): record review IN-01 as fixed in the Phase 38 disposition`.
  </action>
  <verify>
    <automated>F=.planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md; [ "$(grep -c 'disposition: open' $F)" = 0 ] && [ "$(grep -c 'disposition: fixed' $F)" -ge 8 ] && [ "$(grep -c '^open: 0$' $F)" -ge 1 ] && [ "$(grep -c '^| IN-01 | info | fixed | quick 261206-idu (' $F)" -ge 1 ] && h=$(grep -o 'quick 261206-idu ([0-9a-f]\{7,\})' $F | grep -o '[0-9a-f]\{7,\}') && [ "$(git rev-parse "$h^{commit}")" = "$(git log -1 --format=%H --grep='^fix(quick-261206-idu)')" ] && r=$(git log -1 --format=%H --grep='^test(quick-261206-idu)') && [ -z "$(git diff --name-only $r~1..HEAD -- .planning/STATE.md .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW.md .planning/phases/38-scene-contract-and-3d-generation/38-VERIFICATION.md)" ]</automated>
  </verify>
  <done>
    IN-01 is `fixed` in both the frontmatter and the table with source `quick 261206-idu (<real GREEN hash>)`, and `open` is 0. Gates, each recorded against HEAD: lines matching `disposition: open` [HEAD=1 EXPECT==0]; lines matching `disposition: fixed` [HEAD=7 EXPECT>=8]; lines matching `^open: 0$` [HEAD=0 EXPECT>=1]; table rows `| IN-01 | info | fixed | quick 261206-idu (` [HEAD=0 EXPECT>=1]; the recorded hash resolves to the fix commit. `38-REVIEW.md`, `38-VERIFICATION.md` and `.planning/STATE.md` are unchanged across the three commits of this task. The SUMMARY exists and records the decisions listed in step 3.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| authored deck data to the scene model | Untrusted YAML-derived geometry and doors reach `buildSceneModel`; malformed values are what produce the warnings and the fail-closed error |
| caller to the log sink | A caller chooses quiet or console; the choice is a compile-time literal in `drawableOf`, never read from payload data |

## STRIDE Threat Register

Threat IDs are unique within this plan (no phase number applies to a quick task; prefix `T-idu`). Existing ids (T-38-38, T-38-40) are the earlier plans' records, not renumbered.

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-idu-01 | T | `sceneFault` fail-closed gate (T-38-38): a quiet sink must never turn "a validator threw" into "no fault" | high | mitigate | The sink only changes where the message goes; `failClosed` still returns true after logging. Pinned by the Task 1 tests: a throwing validator through the quiet build still yields the fault marker with zero nodes, and `drawableOf` still answers true |
| T-idu-02 | T | The quiet flag being driven by authored data | medium | mitigate | `quiet` is a literal set in `drawableOf` only; `SceneInput` has no field for it and nothing reads it from a payload. Authored data cannot silence a log or alter the model |
| T-idu-03 | R | Lost diagnostics: the probe no longer logs model-path warnings | low | accept | `Ship3DView` still logs the same warnings once for every map it mounts; a throw keeps the probe's own error (T-38-40, WR-05); only maps the probe judges undrawable with no fault and no throw lose a warning, and nothing 3D was drawn or refused for them |
| T-idu-04 | I | Logged messages | low | accept | Messages and their arguments are unchanged; the console only |
| T-idu-SC | T | npm/pip/cargo installs | high | accept | No package installs in this plan; no new dependencies |
</threat_model>

<verification>
- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views` passes.
- `pnpm run typecheck` passes.
- `git log --oneline -4` shows the RED test commit, the GREEN fix commit and the disposition commit, in that order.
- `git diff --stat $(git log -1 --format=%H --grep='^test(quick-261206-idu)')~1..HEAD -- core docs/schemas` is empty: no backend or schema change from this plan.
</verification>

<success_criteria>
- `drawableOf` makes zero console warn and zero console error calls from the model and fault path, for a door drop, for every other model-path warning and for a throwing validator; `Ship3DView` logs the same input exactly as before.
- The probe's answer and the model key are unchanged; defaults are unchanged for every other caller.
- The WR-05 catch-and-log stays and its tests are unchanged.
- IN-01 is recorded as `fixed` with the GREEN hash and `open` is 0.
</success_criteria>

<output>
Create `.planning/quick/261206-idu-in-01-make-the-drawableof-probe-build-qu/261206-idu-SUMMARY.md` when done
</output>
