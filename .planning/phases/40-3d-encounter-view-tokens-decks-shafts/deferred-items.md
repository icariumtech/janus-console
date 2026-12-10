# Phase 40 deferred items

Out-of-scope discoveries logged by executors. Not fixed in the plan that found them.

## 40-10

- `src/components/domain/ship3d/tokens/__tests__/TokenDragLayer.test.tsx` "TokenDragLayer: dragging and the drop rules > slides the ghost home over 200 ms with the marker hidden, then clears it, when motion is allowed" is timing-sensitive. It failed twice inside large parallel vitest runs (`pnpm vitest run src/components/domain/ship3d`) and passed on every isolated run (18 of 18, twice). The file belongs to plan 08 and was not touched by plan 10. A fix would drive the 200 ms slide with fake timers or a mocked `performance.now` and `requestAnimationFrame`.

## Resolved in 40-13

- The `TokenDragLayer` slide-home test listed under 40-10 now drives `requestAnimationFrame` and `performance.now` from a fake clock (`vi.useFakeTimers` with `toFake`, then `advanceTimersByTimeAsync(350)`), so a loaded machine cannot starve the real frames. It failed once in a full run during plan 40-13, passed three isolated runs and three full re-runs after the change, and fails when the advance is cut to 100 ms (mutation check). Test-only change; no production code touched.
