# Phase 41 Device Check: iPad and phone WebGL budget run (D-03)

Run sheet for the manual acceptance of SURF-01 to SURF-04. Automated tests prove the lease cap, the synchronous release, the one-warn fallback and the 150 draw-call budget (`surfaceBudget.test.tsx`, `shipSurfaceDrawBudget.test.ts`). They cannot show WebGL context exhaustion, touch gestures or legibility on real hardware, so this run is the acceptance. The seven checks below are the same seven `<human-check>` blocks of plan 41-08 Task 3, harvested into the end-of-phase UAT. Parity rows 43 to 47 in `.planning/PARITY.md` stay `pending` until every check passes; whoever records the UAT result moves them.

Project rules: `/terminal/` is never tested at phone size. The phone run is the GM console only.

## Setup

| Item | Value |
|------|-------|
| Build came from commit | `63c752b` (docs(41-08): parity rows), on `feature/3d-ships-and-encounters`, which contains plans 41-01 to 41-08 |
| Production build | `pnpm run build`: success (`built in 13.74s`); `pnpm run typecheck`: exit 0 |
| Server switch | `JANUS_DEV_3D=True`, exactly that string (`config/settings.py` compares `== 'True'`); then `dev_3d` is the boolean `true` on both consoles. Any other value keeps every surface on its 2D map |
| Data directory | A multi-deck ship (campaign ship with two or more decks, for example cronus or demeter) and an ENCOUNTER location that has a deckplan |
| After every frontend rebuild | Hard refresh on each device (Ctrl+Shift+R, or close and reopen the tab on iPad): `runserver` serves the unhashed Vite build and Safari caches it |
| Console for the context check | Safari Web Inspector attached to the iPad, or Chrome DevTools on desktop with the same cycling |

Start the server with the switch on, for example `JANUS_DEV_3D=True ./start_server.sh`, and open `/gmconsole/` and `/terminal/` from the device.

Record the device model and iPadOS or Safari version on the first row of each results table.

## Check 1: GM BRIDGE, SHIP VIEW and MAP MIRROR cycling (iPad, `/gmconsole/`)

Steps: BRIDGE view with `JANUS_DEV_3D` on. Switch SHIP VIEW to MAP MIRROR and back 20 times, hard-reloading the page 3 times during the run. Include one drag, one pinch and the camera-mode button on SHIP VIEW each cycle.

Expected: every SHIP VIEW shows the 3D ship (or the 2D map if the lease was refused) and every MAP MIRROR shows exactly one star map. No cycle leaves a blank, black or lost canvas. SHIP VIEW opens top-down and RESET VIEW appears only after a local gesture.

Why human: WebGL context exhaustion on iPad Safari is hardware and browser behaviour that jsdom cannot reproduce (SURF-04, D-03).

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Check 2: GM ENCOUNTER, Player View card (iPad, `/gmconsole/`)

Steps: ENCOUNTER view on a location with a deckplan. The PLAYER VIEW card floats at the top left under the map caption. Switch decks, rotate, reveal and hide rooms, change doors and vents, move a token, switch location, and hard-reload 3 times, pinch, drag and orbit on the `/terminal/` display, comparing the card with it each time. Reload `/terminal/` once and confirm the card keeps the player's zoom.

Expected: the card matches the player screen exactly (deck, rotation, zoom and pan, revealed rooms only, doors, vents, tokens). It is view-only: drag, pinch and tap do nothing. The tactical map never goes blank. No blank or lost canvas at any point.

Why human: two canvases on one iPad page is the budget case; only a device shows context loss.

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Check 3: Player BRIDGE, STATUS and MAP tabs (iPad, `/terminal/`)

Steps: on a BRIDGE view switch the STATUS tab and the MAP tab 20 times with 3 hard reloads. On the MAP tab navigate galaxy to system to orbit and back (system to galaxy, orbit to system) several times.

Expected: no blank or lost canvas on either tab. Each star-map mode shows exactly one star map (two only during a transition). After going back the camera is focused on the previously selected system or planet and not left at the default view.

Why human: the star-map remount timing and the back-navigation focus retry depend on real scene start-up time (plan 41-03 carried item).

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Check 4: Player STATUS map gestures and panels (iPad, `/terminal/`)

Steps: STATUS tab with `JANUS_DEV_3D` on. Drag to orbit, pinch to zoom, two-finger drag to pan, twist to rotate. Then tap a stat row to open a detail panel and tap empty map to dismiss it. Drag the map while a detail panel is open. Use the deck nav on a ship with two or more decks. Scroll the page.

Expected: the page never scrolls or bounces under a map gesture. A drag never dismisses the open detail panel and a tap does. The panels stay readable and every panel control stays tappable over the live map. The deck nav changes the deck with a crossfade and the camera stays where it was. RESET VIEW shows only after a local gesture and returns the camera to the shared view. The crisis tint, when present, does not block gestures.

Why human: touch gesture versus scroll behaviour and legibility over a live map are visual and tactile checks (UI-SPEC overflow backstop; plan 41-04, 41-05 and 41-06 carried items).

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Check 5: Phone, GM console only

Steps: on a phone, GM console only: SHIP VIEW to MAP MIRROR 5 cycles, and open and close the Map Preview panel 5 times on an ENCOUNTER location, with one hard reload. Do not test `/terminal/` at phone size (project rule).

Expected: no blank or lost canvas. Any surface that cannot get a context shows its 2D map instead of a blank pane.

Why human: the phone has the tightest GPU budget; the GM console is the only phone-size target for this phase.

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Check 6: Set-location snap and routine refresh (GM console)

Steps: with the GM SHIP VIEW tab open on a display, orbit and pan locally, then set the ship location from the Locations panel. Also change the broadcast projection from an ENCOUNTER view and return.

Expected: the set-location change snaps SHIP VIEW back to the shared view and clears the local pose and local mode (D-06). A routine status refresh does not move the camera.

Why human: the snap is a visual effect over real polling and the GM flow.

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Check 7: No too-many-contexts warning after the cycling

Steps: after the cycling runs above, open the browser console (Safari Web Inspector attached to the iPad, or Chrome on desktop with the same cycling) and look for the message about too many active WebGL contexts.

Expected: no too-many-contexts warning appears during or after the cycling. This confirms the synchronous context release runs before R3F's own 500 ms teardown (assumption A2, plan 41-02 carried item).

Why human: cleanup ordering between the guard and the R3F teardown can only be observed in a real renderer.

| Device | Cycles done | Reloads done | Pass or fail | Notes |
|--------|-------------|--------------|--------------|-------|
|        |             |              |              |       |

## Recording the result

After all seven rows read pass: move rows 43 to 47 of `.planning/PARITY.md` from `pending` to `done`, and tick the three Phase 41 lines of the glb ship parity list only when a glb ship has been checked (Phase 44 gate). A fail row stays `pending` with the note carried into the end-of-phase UAT.
