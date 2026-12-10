/**
 * Node counts on the real ships (Phase 38 plan 10, D-09). demeter and cronus are parsed from their deckplan
 * YAML, shaped like the all-decks response, and the GM model is counted against an independent tally:
 * rooms + drawn doors + decks with a plate + decks with a hull shell. The ship centre is computed here with
 * `roomBBoxGrid` over every room and the merged hulls, the oracle for the server's `grid_center`.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parse } from 'yaml';
import type { AllDecksResponse } from '@/services/encounterApi';
import type { GridRoom, HullDef } from '@/types/encounterMap';
import { normalizeDoorsLenient } from '@/components/domain/encounter/doors/doorNormalizer';
import { mergeHulls } from '@/components/domain/encounter/hull/hullNormalizer';
import { roomBBoxGrid } from '@/components/domain/encounter/geometry/roomGeometry';
import { narrowToActiveDeck } from '../activeDeck';
import { buildSceneModel } from '../buildSceneModel';
import { gmSceneInput } from '../sceneInput';

interface RealDeck {
  id: string;
  name?: string;
  level: number;
  rotation?: number;
  hull?: HullDef;
  rooms: GridRoom[];
  doors?: never[];
}

function load(slug: string): { listing: Pick<AllDecksResponse, 'manifest' | 'decks' | 'model_settings'>; decks: RealDeck[]; shared: HullDef | undefined } {
  const read = (file: string) => parse(readFileSync(resolve(process.cwd(), `data/ships/${slug}/${file}`), 'utf8')) as Record<string, unknown>;
  const plan = read('deckplan.yaml') as { hull?: HullDef; decks: RealDeck[] };
  let model: { deck_spacing?: unknown; accents?: Record<string, string> } = {};
  try {
    model = read('model.yaml') as typeof model;
  } catch {
    model = {};
  }
  // The server's whole-location centre: the bounding box of every room and every merged hull polygon.
  const allRooms = plan.decks.flatMap((d) => d.rooms);
  const hull = mergeHulls(plan.hull, ...plan.decks.map((d) => d.hull));
  const box = roomBBoxGrid(allRooms, hull);
  const gridCenter: [number, number] = [box.gx + box.gw / 2, box.gy + box.gh / 2];
  const listing = {
    manifest: { name: slug, total_decks: plan.decks.length, decks: [], hull: plan.hull } as never,
    decks: plan.decks.map((d) => ({
      id: d.id,
      name: d.name ?? d.id,
      level: d.level,
      rotation: d.rotation ?? 0,
      hull: d.hull,
      rooms: d.rooms as never,
      doors: (d.doors ?? []) as never,
    })),
    model_settings: { grid_center: gridCenter, deck_spacing: model.deck_spacing, accents: model.accents ?? {} },
  };
  return { listing, decks: plan.decks, shared: plan.hull };
}

/** The independent tally: rooms, doors the lenient normalizer keeps, decks with rooms, decks with a hull. */
function expectedCount(decks: RealDeck[], shared: HullDef | undefined) {
  let rooms = 0;
  let doors = 0;
  let plates = 0;
  let shells = 0;
  for (const deck of decks) {
    rooms += deck.rooms.length;
    doors += normalizeDoorsLenient((deck.doors ?? []) as never, deck.rooms).doors.length;
    if (deck.rooms.length > 0) plates += 1;
    if (mergeHulls(shared, deck.hull)) shells += 1;
  }
  return { rooms, doors, plates, shells, total: rooms + doors + plates + shells };
}

// Measured on the committed data (plan 10). The D-09 estimate (about 290 for demeter, about 320 for cronus) is a
// DRAW-CALL figure: the research counts two calls per room or door node (fill plus outline), so the node
// counts below are about half of it. `drawCallEstimate` applies that same arithmetic to the model's nodes and
// must land in the 270 to 330 band. Re-pin PINNED when a deckplan changes.
const PINNED = { demeter: 143, cronus: 167 };

/** Two calls per room or door node, one per plate or shell: the research arithmetic behind D-09. */
function drawCallEstimate(kinds: string[]): number {
  return kinds.reduce((sum, kind) => sum + (kind === 'room' || kind === 'door' ? 2 : 1), 0);
}

describe.each(['demeter', 'cronus'] as const)('%s node count', (slug) => {
  const { listing, decks, shared } = load(slug);

  it('matches the independent tally of rooms, doors, plates and shells', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildSceneModel(gmSceneInput(listing), { kind: 'gm' });
    expect(model.fault).toBeNull();
    const tally = expectedCount(decks, shared);
    expect(model.nodes.filter((n) => n.kind === 'room')).toHaveLength(tally.rooms);
    expect(model.nodes.filter((n) => n.kind === 'door')).toHaveLength(tally.doors);
    expect(model.nodes.filter((n) => n.kind === 'deck_floor')).toHaveLength(tally.plates);
    expect(model.nodes.filter((n) => n.kind === 'hull')).toHaveLength(tally.shells);
    expect(model.nodes).toHaveLength(tally.total);
  });

  it('equals the pinned node count and stays inside the D-09 draw-call estimate', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const nodes = buildSceneModel(gmSceneInput(listing), { kind: 'gm' }).nodes;
    expect(nodes).toHaveLength(PINNED[slug]);
    const calls = drawCallEstimate(nodes.map((n) => n.kind));
    expect(calls).toBeGreaterThanOrEqual(270);
    expect(calls).toBeLessThanOrEqual(330);
  });

  it('has a stack height of (maxLevel - lowestLevel + 1) * deckSpacing', () => {
    const model = buildSceneModel(gmSceneInput(listing), { kind: 'gm' });
    const levels = decks.map((d) => d.level);
    const spacing = typeof listing.model_settings?.deck_spacing === 'number' ? listing.model_settings.deck_spacing : 3.2;
    expect(model.deckSpacing).toBe(spacing);
    expect(model.stackHeight).toBeCloseTo((Math.max(...levels) - Math.min(...levels) + 1) * spacing);
  });

  it('centres on the independent grid centre', () => {
    const model = buildSceneModel(gmSceneInput(listing), { kind: 'gm' });
    const centre = listing.model_settings!.grid_center!;
    expect(model.centre).toEqual({ cx: centre[0], cy: centre[1] });
  });

  it('builds fewer nodes for a player with half the rooms hidden, and never names a hidden room', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const roomIds = decks.flatMap((d) => d.rooms.map((r) => r.id));
    const hiddenIds = roomIds.filter((_, i) => i % 2 === 0);
    const visibility = Object.fromEntries(hiddenIds.map((id) => [id, false]));
    const input = { ...gmSceneInput(listing), roomVisibility: visibility };
    const gm = buildSceneModel(input, { kind: 'gm' });
    const player = buildSceneModel(input, { kind: 'player' });
    expect(player.nodes.length).toBeLessThan(gm.nodes.length);
    expect(player.nodes.filter((n) => n.kind === 'room')).toHaveLength(roomIds.length - hiddenIds.length);
    const text = JSON.stringify(player);
    for (const id of hiddenIds) {
      // quoted, so an id that is a prefix of another id (corridor_1 and corridor_10) is not a false hit
      expect(text, id).not.toContain(`"${id}"`);
      expect(text, id).not.toMatch(new RegExp(`(^|[",])${id}([",]|$)`));
    }
  });
});

describe.each(['demeter', 'cronus'] as const)('%s: only the selected deck is drawn (plan 12, D-10, VIEW-07)', (slug) => {
  const { listing, decks, shared } = load(slug);
  const full = gmSceneInput(listing);

  it('holds the nodes of the active deck only, none of an adjacent or any other deck, for every deck', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(decks.length).toBeGreaterThan(1);
    for (const deck of decks) {
      const model = buildSceneModel(narrowToActiveDeck(full, deck.id), { kind: 'gm' }, { quiet: true });
      expect(model.fault).toBeNull();
      // Every node carries the id of the deck that was asked for, and no other.
      expect(new Set(model.nodes.map((n) => n.userData.deck_id)), deck.id).toEqual(new Set([deck.id]));
      // The room nodes are exactly the deck's own rooms.
      expect(model.nodes.filter((n) => n.kind === 'room').map((n) => n.id).sort(), deck.id).toEqual(deck.rooms.map((r) => r.id).sort());
      // No room of any other deck is present, even by id.
      const present = new Set(model.nodes.map((n) => n.id));
      for (const other of decks.filter((d) => d.id !== deck.id)) {
        for (const room of other.rooms) {
          if (deck.rooms.some((r) => r.id === room.id)) continue;
          expect(present.has(room.id), `${deck.id} must not hold ${other.id}/${room.id}`).toBe(false);
        }
      }
    }
  });

  it('counts exactly the single deck tally, so the other decks add no ghost nodes', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const everything = buildSceneModel(full, { kind: 'gm' }, { quiet: true }).nodes.length;
    let sum = 0;
    for (const deck of decks) {
      const nodes = buildSceneModel(narrowToActiveDeck(full, deck.id), { kind: 'gm' }, { quiet: true }).nodes;
      expect(nodes, deck.id).toHaveLength(expectedCount([deck], shared).total);
      expect(nodes.length).toBeLessThan(everything);
      sum += nodes.length;
    }
    // The decks partition the ship: one deck at a time never draws more than the whole.
    expect(sum).toBe(everything);
  });
});
