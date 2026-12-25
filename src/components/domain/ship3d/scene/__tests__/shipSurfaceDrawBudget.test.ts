/**
 * shipSurfaceDrawBudget: the phone draw-call budget (150, the phoneBudget profile) held on the ship deck content the
 * three Phase 41 surfaces build, on the real largest demeter and cronus decks (Phase 41 plan 08, SURF-04; Phase 39
 * VIEW-08 carried forward). S1 (BRIDGE ship tab) and S2 (STATUS map) share the player path: the real `shipSceneInput`
 * and `shipOverlayInput` over a payload-shaped `ship_deck_data`. S3 (the GM preview) is the GM path: `gmSceneInput`
 * and `gmOverlayInput` with the GM viewer. Each count is the encounter content plus its overlay with vents shown.
 *
 * `drawBudget.test.ts` measures the GM adapter output only; this file is the first to run the player payload adapter
 * the S1 and S2 surfaces use. Tokens, glyphs and shaft stubs on S3 are the tactical map's own load and stay pinned
 * by `drawBudgetPhase40.test.ts`. The budget is never raised to make a test pass: a failure means merge further.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { ShipDeckData } from '@/types/gmConsole';
import { buildEncounterContent } from '../buildEncounterContent';
import { buildSceneModel, type SceneModel } from '../buildSceneModel';
import { narrowToActiveDeck, sceneFloorY } from '../activeDeck';
import { countContentDrawCalls, countDrawCalls, DRAW_CALL_BUDGET } from '../drawBudget';
import { createIconProvider, type IconProvider } from '../iconTextures';
import { createNodeGeometryCache } from '../nodeGeometryCache';
import { buildOverlayContent } from '../overlayContent';
import { gmOverlayInput, type EncounterOverlayInput } from '../overlayInput';
import { buildOverlayModel } from '../overlayModel';
import { gmSceneInput, type SceneInput } from '../sceneInput';
import { shipOverlayInput, shipSceneInput } from '../shipSceneInput';
import { deckById, largestDeckByRooms, loadShip, type RealDeck } from './helpers/deckplanFixture';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Floor under which a builder that draws nothing could not pass (a floor, a wall, an outline and a door at least). */
const FLOOR = 6;

const TABLE: Record<string, string> = Object.fromEntries(
  ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => [n, `<path d="M0 0" fill="currentColor"/>`]),
);

function iconProvider(): IconProvider {
  return createIconProvider({ table: TABLE, rasterise: () => new THREE.Texture(), makeCanvas: () => null });
}

type Ship = ReturnType<typeof loadShip>;

/** One real deck shaped as the server's `ship_deck_data` (plan 01): the deck, its manifest hull and the centre. */
function payloadDeck(slug: string, ship: Ship, deck: RealDeck): ShipDeckData {
  return {
    is_multi_deck: true,
    manifest: {
      name: slug,
      facility_type: 'ship',
      total_decks: ship.decks.length,
      decks: ship.decks.map((d) => ({ id: d.id, name: d.name ?? d.id, file: '', level: d.level })),
      hull: ship.shared,
    },
    current_deck: { ...deck, deck_id: deck.id, name: deck.name ?? deck.id, unit_size: 1 } as unknown as ShipDeckData['current_deck'],
    current_deck_id: deck.id,
    slug,
    model_settings: ship.listing.model_settings as ShipDeckData['model_settings'],
  };
}

interface Measured {
  calls: number;
  overlayCalls: number;
  rooms: number;
}

/** The ship content a surface builds for the active deck: encounter content plus the overlay, vents shown. */
function measure(input: SceneInput, overlay: EncounterOverlayInput | null, deckId: string, viewer: 'gm' | 'player'): Measured {
  const model: SceneModel = buildSceneModel(narrowToActiveDeck(input, deckId), { kind: viewer }, { quiet: true });
  const content = buildEncounterContent(model, { viewer, cache: createNodeGeometryCache() });
  expect(overlay, 'the adapter produced an overlay input').not.toBeNull();
  const overlayModel = buildOverlayModel(overlay!, { kind: viewer }, { roomVisibility: {}, ventsVisible: true });
  const built = buildOverlayContent({
    overlay: overlayModel,
    centre: model.centre!,
    floorY: sceneFloorY(model),
    doors: content.doors,
    ghostDoorIds: new Set(),
    icons: iconProvider(),
    dpr: 1,
  });
  const overlayCalls = countDrawCalls(built.root);
  return { calls: countContentDrawCalls(content) + overlayCalls, overlayCalls, rooms: content.stats.rooms };
}

/** S1 and S2: the player payload through the real surface adapters. */
function playerSurface(slug: string, ship: Ship, deck: RealDeck): Measured {
  const payload = payloadDeck(slug, ship, deck);
  const input = shipSceneInput(payload);
  expect(input, 'shipSceneInput built a scene input').not.toBeNull();
  return measure(input!, shipOverlayInput(payload), deck.id, 'player');
}

/** S3: the GM viewer through the GM adapters. */
function gmSurface(ship: Ship, deck: RealDeck): Measured {
  return measure(gmSceneInput(ship.listing), gmOverlayInput(deck), deck.id, 'gm');
}

const SHIPS = ['demeter', 'cronus'] as const;

function largest(slug: (typeof SHIPS)[number]): { ship: Ship; deck: RealDeck } {
  const ship = loadShip(slug);
  return { ship, deck: slug === 'demeter' ? deckById(ship.decks, 'deck_a') : largestDeckByRooms(ship.decks) };
}

describe('S1 and S2 (player viewer, shipSceneInput and shipOverlayInput)', () => {
  for (const slug of SHIPS) {
    it(`keeps the largest ${slug} deck within ${DRAW_CALL_BUDGET} draw calls and draws every room (D-08)`, () => {
      const { ship, deck } = largest(slug);
      const m = playerSurface(slug, ship, deck);
      expect(m.rooms, `${slug} ${deck.id} S1/S2 rooms drawn (measured ${m.calls} draw calls)`).toBe(deck.rooms.length);
      expect(m.calls, `${slug} ${deck.id} S1/S2 draw calls ${m.calls} (overlay ${m.overlayCalls})`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
      expect(m.calls, `${slug} ${deck.id} S1/S2 draw calls ${m.calls} (floor)`).toBeGreaterThanOrEqual(FLOOR);
    });
  }
});

describe('S3 (GM viewer, gmSceneInput and gmOverlayInput)', () => {
  for (const slug of SHIPS) {
    it(`keeps the largest ${slug} deck within ${DRAW_CALL_BUDGET} draw calls`, () => {
      const { ship, deck } = largest(slug);
      const m = gmSurface(ship, deck);
      expect(m.calls, `${slug} ${deck.id} S3 draw calls ${m.calls} (overlay ${m.overlayCalls})`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
      expect(m.calls, `${slug} ${deck.id} S3 draw calls ${m.calls} (floor)`).toBeGreaterThanOrEqual(FLOOR);
    });
  }
});

describe('S2 deck-nav crossfade peak', () => {
  it(`holds the two largest cronus decks, built together, within ${DRAW_CALL_BUDGET} draw calls`, () => {
    const ship = loadShip('cronus');
    const [first, second] = [...ship.decks].sort((a, b) => b.rooms.length - a.rooms.length);
    expect(second, 'cronus has at least two decks').toBeDefined();
    const a = playerSurface('cronus', ship, first);
    const b = playerSurface('cronus', ship, second);
    expect(a.calls + b.calls, `cronus ${first.id} ${a.calls} + ${second.id} ${b.calls} = ${a.calls + b.calls} crossfade peak`).toBeLessThanOrEqual(
      DRAW_CALL_BUDGET,
    );
  });
});
