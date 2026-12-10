/**
 * drawBudgetPhase40 — the phone draw-call budget at the worst Phase 40 load (Phase 40 plan 13; VIEW-07, TOKN-08,
 * TOKN-09, D-09, D-15).
 *
 * The real largest decks of demeter and cronus, with their real vents, plus a deck's worth of synthetic details,
 * POIs and door icons (the same composition as `overlayContent.test.ts`), plus a full set of tokens (all four types,
 * every status, eight shared images, a drag preview shown), every status glyph, a set of shaft stubs, and, for the
 * crossfade peak, a second deck loaded the same way at the same time. Everything goes through the real builders.
 *
 * The count measures built content, not a live renderer, so a sum is an upper bound: it ignores shared geometry
 * and any batching three.js does. No ceiling is raised to make a test pass: merge further in the owning builder.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { DetailEntry, GridRoom, PoiData, RoomVisibilityState, TokenState, TokenStatus, TokenType } from '@/types/encounterMap';
import type { DeckWithRooms } from '@/services/encounterApi';
import { buildTokenContent, type TokenContent } from '../../tokens/tokenContent';
import { buildGlyphContent, type GlyphContent } from '../../tokens/tokenGlyphContent';
import { visibleTokens, type TokenEntry } from '../../tokens/tokenVisibility';
import { narrowToActiveDeck, sceneFloorY } from '../activeDeck';
import { buildEncounterContent, type DoorAnchor, type EncounterContent } from '../buildEncounterContent';
import { buildSceneModel, type SceneModel } from '../buildSceneModel';
import { DOOR_H, DOOR_STATUSES, type Centre } from '../contract';
import { countContentDrawCalls, countDrawCalls, DRAW_CALL_BUDGET } from '../drawBudget';
import { createIconProvider } from '../iconTextures';
import { createNodeGeometryCache } from '../nodeGeometryCache';
import { buildOverlayContent, type OverlayContent } from '../overlayContent';
import type { EncounterOverlayInput } from '../overlayInput';
import { buildOverlayModel } from '../overlayModel';
import { gmSceneInput } from '../sceneInput';
import { gmShaftInput } from '../shaftInput';
import { buildShaftStubContent, type ShaftStubContent } from '../shaftStubContent';
import { deriveShaftStubs } from '../shaftStubs';
import { loadShip, type RealDeck } from './helpers/deckplanFixture';
import { roomBBoxGrid } from '@/components/domain/encounter/geometry/roomGeometry';
import { roomAtGrid } from '../../ui/roomPick';

/** Fixed ceilings the builders document (plan 06 and plan 04). */
const TOKEN_CEILING = 20;
const GLYPH_CEILING = 4;
const STUB_CEILING = 3;
/** Floor under which a builder that draws nothing could not pass (a floor, a wall, an outline and a door at least). */
const FLOOR = 6;

const TYPES: readonly TokenType[] = ['player', 'npc', 'creature', 'object'];
/** Every glyph status once, a hidden one, none, and a token that carries three at once. */
const STATUS_SETS: readonly TokenStatus[][] = [
  [],
  ['wounded'],
  ['dead'],
  ['panicked'],
  ['stunned'],
  ['hidden'],
  ['wounded', 'stunned', 'panicked'],
];
const IMAGE_COUNT = 8;

const disposers: Array<() => void> = [];
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  vi.restoreAllMocks();
});

const cellCache = new Map<string, { x: number; y: number; room: string }[]>();

/** Every integer cell whose centre lies in a room of the real deck (rect, circle or polygon), in scan order. */
function allCells(deck: RealDeck): { x: number; y: number; room: string }[] {
  const cached = cellCache.get(deck.id + deck.rooms.length);
  if (cached) return cached;
  const rooms = deck.rooms as GridRoom[];
  const box = roomBBoxGrid(rooms);
  const out: { x: number; y: number; room: string }[] = [];
  for (let y = Math.floor(box.gy); y < box.gy + box.gh; y += 1) {
    for (let x = Math.floor(box.gx); x < box.gx + box.gw; x += 1) {
      const room = roomAtGrid(rooms, x + 0.5, y + 0.5);
      if (room !== null) out.push({ x, y, room });
    }
  }
  cellCache.set(deck.id + deck.rooms.length, out);
  return out;
}

/** `count` unique integer cells inside the deck's own rooms, spread evenly over the deck, each with its room id. */
function deckCells(deck: RealDeck, count: number): { x: number; y: number; room: string }[] {
  const cells = allCells(deck);
  if (cells.length < count) return cells;
  const stride = Math.floor(cells.length / count);
  return Array.from({ length: count }, (_, i) => cells[i * stride]);
}

/** `count` tokens on integer cells of the deck's own rooms: every type, every status set, eight on shared images. */
function tokenSet(deck: RealDeck, count: number): TokenState {
  const cells = deckCells(deck, count);
  expect(cells.length, `deck ${deck.id} holds ${count} cells`).toBe(count);
  const tokens: TokenState = {};
  cells.forEach((cell, n) => {
    tokens[`t${String(n).padStart(4, '0')}`] = {
      type: TYPES[n % TYPES.length],
      x: cell.x,
      y: cell.y,
      name: `Token ${n}`,
      status: [...STATUS_SETS[n % STATUS_SETS.length]],
      image_url: n < IMAGE_COUNT * 4 && n % 4 === 0 ? `/img/${n / 4}.png` : '',
      room_id: cell.room,
    };
  });
  return tokens;
}

function imageMap(): Map<string, THREE.Texture> {
  return new Map(Array.from({ length: IMAGE_COUNT }, (_, i) => [`/img/${i}.png`, new THREE.Texture()] as const));
}

/** Every second room hidden, so a GM view dims the tokens that stand in them. */
function halfHidden(deck: RealDeck): RoomVisibilityState {
  return Object.fromEntries(deck.rooms.map((room, i) => [room.id, i % 2 === 0]));
}

const ICONS = ['a', 'b', 'c', 'd', 'e', 'f'];
const ICON_TABLE: Record<string, string> = Object.fromEntries(ICONS.map((n) => [n, `<path d="M0 0" fill="currentColor"/>`]));

const square = (x: number, filled: boolean): DetailEntry => ({
  points: [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1]],
  closed: true,
  filled,
});

/** Synthetic shaft stops on real cells of the deck, with a stop on a deck above and below so both markers exist. */
function shaftDecks(deck: RealDeck, shafts: number): { decks: DeckWithRooms[]; sizes: Record<string, { w: number; h: number }> } {
  const cells = deckCells(deck, shafts);
  expect(cells.length, `deck ${deck.id} holds ${shafts} shaft cells`).toBe(shafts);
  const sizes: Record<string, { w: number; h: number }> = {};
  const stops = (id: string, room: (cell: { room: string }) => string): PoiData[] =>
    cells.map((cell, i) => {
      const shaft = `S${i}`;
      sizes[shaft] = { w: 1, h: 1 };
      return {
        id: `${id}-${shaft}`,
        type: 'objective',
        room: room(cell),
        position: { x: cell.x, y: cell.y },
        name: shaft,
        icon: i % 2 === 0 ? 'ladder' : 'elevator',
        shaft,
      };
    });
  const decks = [
    { id: deck.id, name: deck.name ?? deck.id, level: deck.level, poi: stops(deck.id, (c) => c.room) },
    { id: 'syn_above', name: 'Synthetic Above - Upper', level: deck.level + 1, poi: stops('above', (c) => c.room) },
    { id: 'syn_below', name: 'Synthetic Below - Lower', level: deck.level - 1, poi: stops('below', (c) => c.room) },
  ];
  return { decks: decks as unknown as DeckWithRooms[], sizes };
}

/** What one deck costs at the worst Phase 40 load, by layer. */
interface DeckLoad {
  scene: number;
  overlay: number;
  tokens: number;
  glyphs: number;
  stubs: number;
  stubCount: number;
  tokenCount: number;
  total: number;
  tokenContent: TokenContent;
  glyphContent: GlyphContent;
  stubContent: ShaftStubContent | null;
}

interface LoadOptions {
  viewer: 'gm' | 'player';
  tokens?: number;
  shafts?: number;
  /** Rooms whose tokens are dimmed for the GM. */
  roomVisibility?: (deck: RealDeck) => RoomVisibilityState;
  withImages?: boolean;
  preview?: boolean;
}

function loadDeck(slug: string, deck: RealDeck, options: LoadOptions): DeckLoad {
  const { listing } = loadShip(slug);
  const { viewer } = options;
  const model: SceneModel = buildSceneModel(narrowToActiveDeck(gmSceneInput(listing), deck.id), { kind: viewer }, { quiet: true });
  const centre = model.centre as Centre;
  const floorY = sceneFloorY(model);

  const encounter: EncounterContent = buildEncounterContent(model, { viewer, cache: createNodeGeometryCache() });
  disposers.push(() => encounter.dispose());

  // Overlays: the real vents, twenty details, twelve POIs and one door icon of each status.
  const rooms = deck.rooms as GridRoom[];
  const details: DetailEntry[] = Array.from({ length: 20 }, (_, i) =>
    i % 2 === 0 ? { ...square(i * 2, i % 4 === 0), room: rooms[i % rooms.length].id } : square(i * 2, true),
  );
  const overlayInput: EncounterOverlayInput = {
    deckId: deck.id,
    rooms,
    details,
    vents: deck.vents ?? [],
    poi: Array.from({ length: 12 }, (_, i) => ({
      id: `p${i}`,
      type: 'objective' as const,
      room: rooms[i % rooms.length].id,
      position: { x: i, y: i },
      name: `p${i}`,
      icon: ICONS[i % ICONS.length],
    })),
  };
  const extraDoors: DoorAnchor[] = DOOR_STATUSES.map((status, i) => ({
    id: `x${i}`,
    position: [i, DOOR_H / 2, 0],
    status,
    doorType: 'standard',
    roomIds: ['a', 'b'],
  }));
  const overlay: OverlayContent = buildOverlayContent({
    overlay: buildOverlayModel(overlayInput, { kind: viewer }, { roomVisibility: {}, ventsVisible: true }),
    centre,
    floorY,
    doors: [...encounter.doors, ...extraDoors],
    ghostDoorIds: new Set(),
    icons: createIconProvider({ table: ICON_TABLE, rasterise: () => new THREE.Texture(), makeCanvas: () => null }),
    dpr: 1,
  });
  disposers.push(() => overlay.dispose());

  // Tokens and glyphs: the entries the viewer is shown, through the real fog rule.
  const tokenState = tokenSet(deck, options.tokens ?? 40);
  const roomVisibility = options.roomVisibility?.(deck) ?? {};
  const entries: TokenEntry[] = visibleTokens(tokenState, roomVisibility, viewer);
  const tokenContent = buildTokenContent({ entries, centre, floorY, images: options.withImages === false ? new Map() : imageMap() });
  const glyphContent = buildGlyphContent({ entries, centre, floorY, dpr: 2 });
  disposers.push(() => tokenContent.dispose(), () => glyphContent.dispose());
  if (options.preview !== false) {
    const first = entries[0].token;
    tokenContent.setDragPreview({ tokenId: entries[0].id, cell: { x: first.x + 1, y: first.y }, valid: false, type: first.type });
  }

  // Shaft stubs from the same deck through the GM adapter and the real derivation.
  let stubContent: ShaftStubContent | null = null;
  let stubCount = 0;
  if ((options.shafts ?? 0) > 0) {
    const { decks, sizes } = shaftDecks(deck, options.shafts as number);
    const source = gmShaftInput(decks, deck.id, sizes);
    expect(source, 'the shaft source input').not.toBeNull();
    const stubs = deriveShaftStubs({ ...(source as NonNullable<typeof source>), viewer, roomVisibility });
    stubCount = stubs.length;
    stubContent = buildShaftStubContent({ stubs, centre, floorY, dpr: 2 });
    disposers.push(() => stubContent?.dispose());
  }

  const sceneCalls = countContentDrawCalls(encounter);
  const overlayCalls = countDrawCalls(overlay.root);
  const tokenCalls = countDrawCalls(tokenContent.group);
  const glyphCalls = countDrawCalls(glyphContent.group);
  const stubCalls = stubContent ? countDrawCalls(stubContent.group) : 0;
  return {
    scene: sceneCalls,
    overlay: overlayCalls,
    tokens: tokenCalls,
    glyphs: glyphCalls,
    stubs: stubCalls,
    stubCount,
    tokenCount: entries.length,
    total: sceneCalls + overlayCalls + tokenCalls + glyphCalls + stubCalls,
    tokenContent,
    glyphContent,
    stubContent,
  };
}

const describeLoad = (name: string, load: DeckLoad): string =>
  `${name}: scene ${load.scene} + overlay ${load.overlay} + tokens ${load.tokens} + glyphs ${load.glyphs} + stubs ${load.stubs} = ${load.total}`;

/** The largest deck by rooms, and the next largest deck of the same ship. */
function twoLargest(slug: string): [RealDeck, RealDeck] {
  const { decks } = loadShip(slug);
  const sorted = [...decks].sort((a, b) => b.rooms.length - a.rooms.length);
  expect(sorted.length, `${slug} has two decks`).toBeGreaterThanOrEqual(2);
  return [sorted[0], sorted[1]];
}

describe('the worst single-deck load (Test 1)', () => {
  for (const slug of ['demeter', 'cronus']) {
    for (const viewer of ['gm', 'player'] as const) {
      it(`keeps the largest ${slug} deck with tokens, glyphs and stubs within ${DRAW_CALL_BUDGET} for the ${viewer}`, () => {
        const [largest] = twoLargest(slug);
        const load = loadDeck(slug, largest, { viewer, tokens: 60, shafts: 6 });
        const note = describeLoad(`${slug} ${largest.id} ${viewer}`, load);
        expect(load.total, note).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
        expect(load.total, `${note} (floor)`).toBeGreaterThanOrEqual(FLOOR);
        expect(load.scene, `${note} (scene floor)`).toBeGreaterThanOrEqual(FLOOR);
        expect(load.tokens, `${note} (tokens drew)`).toBeGreaterThan(0);
        expect(load.glyphs, `${note} (glyphs drew)`).toBeGreaterThan(0);
        expect(load.stubCount, `${note} (stubs derived)`).toBe(12);
        expect(load.stubs, `${note} (stubs drew)`).toBeGreaterThan(0);
      });
    }
  }
});

describe('the crossfade peak (Test 2)', () => {
  for (const slug of ['demeter', 'cronus']) {
    it(`keeps two ${slug} decks, each with its own tokens, glyphs and stubs, within ${DRAW_CALL_BUDGET}`, () => {
      const [first, second] = twoLargest(slug);
      const outgoing = loadDeck(slug, second, { viewer: 'gm', tokens: 60, shafts: 6 });
      const incoming = loadDeck(slug, first, { viewer: 'gm', tokens: 60, shafts: 6 });
      const total = outgoing.total + incoming.total;
      const note = `${describeLoad(`${slug} out ${second.id}`, outgoing)} | ${describeLoad(`in ${first.id}`, incoming)} | both ${total}`;
      expect(total, note).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
      expect(total, `${note} (floor)`).toBeGreaterThanOrEqual(FLOOR * 2);
      expect(outgoing.tokens + incoming.tokens, `${note} (both token layers drew)`).toBeGreaterThan(0);
    });
  }
});

describe('the token layers do not grow with the load (Test 3)', () => {
  it('gives 200 tokens the same token and glyph draw calls as 20 tokens of the same types', () => {
    const [largest] = twoLargest('demeter');
    const few = loadDeck('demeter', largest, { viewer: 'gm', tokens: 20, withImages: false, preview: false });
    const many = loadDeck('demeter', largest, { viewer: 'gm', tokens: 200, withImages: false, preview: false });
    expect(few.tokenCount).toBe(20);
    expect(many.tokenCount).toBe(200);
    expect(many.tokens, `200 tokens ${many.tokens} vs 20 tokens ${few.tokens}`).toBe(few.tokens);
    expect(many.glyphs, `200 tokens glyphs ${many.glyphs} vs 20 tokens ${few.glyphs}`).toBe(few.glyphs);
    expect(many.tokens).toBeGreaterThanOrEqual(5); // four type meshes and one rim
  });

  it('holds the glyphs to at most 4 and the stubs to at most 3 however many tokens and stubs there are', () => {
    const [largest] = twoLargest('cronus');
    for (const count of [1, 4, 12, 40]) {
      const load = loadDeck('cronus', largest, { viewer: 'gm', tokens: Math.max(count, 8), shafts: count, preview: false });
      expect(load.stubCount, `${count} shafts derive ${load.stubCount} stubs`).toBe(count * 2);
      expect(load.stubs, `${count} shafts draw ${load.stubs} calls`).toBeLessThanOrEqual(STUB_CEILING);
      expect(load.stubs).toBeGreaterThan(0);
      expect(load.glyphs, `glyph calls ${load.glyphs}`).toBeLessThanOrEqual(GLYPH_CEILING);
    }
  });
});

describe('the token layer alone (Test 4)', () => {
  it(`stays within ${TOKEN_CEILING} calls with all four types, every status and ${IMAGE_COUNT} images, a drag preview shown`, () => {
    const [largest] = twoLargest('demeter');
    const load = loadDeck('demeter', largest, { viewer: 'gm', tokens: 60, preview: true });
    // Four type meshes, one rim and eight image meshes, and the ghost and the marker of the drag preview.
    expect(load.tokens, `token layer ${load.tokens}`).toBeLessThanOrEqual(TOKEN_CEILING);
    expect(load.tokens, `token layer ${load.tokens} (the images and types drew)`).toBeGreaterThanOrEqual(1 + 4 + IMAGE_COUNT);
    expect(load.glyphs, `glyph layer ${load.glyphs}`).toBeLessThanOrEqual(GLYPH_CEILING);
    expect(load.glyphs, `glyph layer ${load.glyphs} (every status drew)`).toBeGreaterThanOrEqual(GLYPH_CEILING - 1);
  });

  it('adds nothing for a cleared preview and at most two calls for a shown one', () => {
    const [largest] = twoLargest('demeter');
    const load = loadDeck('demeter', largest, { viewer: 'gm', tokens: 30, preview: false });
    const idle = countDrawCalls(load.tokenContent.group);
    const first = visibleTokens(tokenSet(largest, 30), {}, 'gm')[0];
    load.tokenContent.setPlacementPreview({ cell: { x: first.token.x, y: first.token.y }, valid: true, type: 'npc' });
    const shown = countDrawCalls(load.tokenContent.group);
    expect(shown - idle, `preview adds ${shown - idle}`).toBeLessThanOrEqual(2);
    expect(shown - idle).toBeGreaterThan(0);
    load.tokenContent.clearPreview();
    expect(countDrawCalls(load.tokenContent.group)).toBe(idle);
  });
});

describe('the GM dim costs no draw call (Test 5)', () => {
  it('draws hidden-room tokens dimmed for the GM at the same cost as with every room revealed', () => {
    const [largest] = twoLargest('demeter');
    const clear = loadDeck('demeter', largest, { viewer: 'gm', tokens: 60, shafts: 4 });
    const dimmed = loadDeck('demeter', largest, { viewer: 'gm', tokens: 60, shafts: 4, roomVisibility: halfHidden });
    const dims = visibleTokens(tokenSet(largest, 60), halfHidden(largest), 'gm').filter((e) => e.dim < 1).length;
    expect(dims, 'some tokens stand in a hidden room').toBeGreaterThan(0);
    expect(dimmed.tokenCount, 'the GM still sees every token').toBe(clear.tokenCount);
    expect(dimmed.tokens, `dimmed ${dimmed.tokens} vs clear ${clear.tokens}`).toBe(clear.tokens);
    expect(dimmed.glyphs, `dimmed ${dimmed.glyphs} vs clear ${clear.glyphs}`).toBe(clear.glyphs);
    expect(dimmed.stubs, `dimmed ${dimmed.stubs} vs clear ${clear.stubs}`).toBe(clear.stubs);
    expect(dimmed.total, describeLoad('dimmed', dimmed)).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  });
});
