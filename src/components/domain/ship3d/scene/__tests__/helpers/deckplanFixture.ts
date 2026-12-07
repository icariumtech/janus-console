/**
 * Shared test helper (Phase 39 plan 03): the one place that reads a real ship deckplan from disk.
 *
 * A plain module, not a test: its name does not end in `.test.ts`, so Vitest's include glob never collects it.
 * The vents, drawBudget and overlayContent tests import it and must not restate the loader. `loadShip`
 * reproduces the file-local `load(slug)` of nodeCount.test.ts (Phase 38, left unchanged): the whole-location
 * centre is `roomBBoxGrid` over every room and every merged hull polygon, the oracle for the server's
 * `grid_center`.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parse } from 'yaml';
import type { AllDecksResponse } from '@/services/encounterApi';
import type { DetailEntry, GridRoom, HullDef, PoiData, VentPath } from '@/types/encounterMap';
import { mergeHulls } from '@/components/domain/encounter/hull/hullNormalizer';
import { roomBBoxGrid } from '@/components/domain/encounter/geometry/roomGeometry';

export interface RealDeck {
  id: string;
  name?: string;
  level: number;
  rotation?: number;
  hull?: HullDef;
  rooms: GridRoom[];
  doors?: never[];
  vents?: VentPath[];
  details?: DetailEntry[];
  poi?: PoiData[];
}

export type RealListing = Pick<AllDecksResponse, 'manifest' | 'decks' | 'model_settings'>;

function readYaml(slug: string, file: string): Record<string, unknown> {
  return parse(readFileSync(resolve(process.cwd(), `data/ships/${slug}/${file}`), 'utf8')) as Record<string, unknown>;
}

/** The parsed `data/ships/<slug>/deckplan.yaml`: the shared hull and every deck. */
export function readDeckplan(slug: string): { hull?: HullDef; decks: RealDeck[] } {
  return readYaml(slug, 'deckplan.yaml') as { hull?: HullDef; decks: RealDeck[] };
}

/** A deckplan shaped like the all-decks response, with the whole-location centre, spacing and accents. */
export function loadShip(slug: string): { listing: RealListing; decks: RealDeck[]; shared: HullDef | undefined } {
  const plan = readDeckplan(slug);
  let model: { deck_spacing?: unknown; accents?: Record<string, string> } = {};
  try {
    model = readYaml(slug, 'model.yaml') as typeof model;
  } catch {
    model = {};
  }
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

/** The deck with this id; throws when the deckplan has none (a test-data error, not a runtime one). */
export function deckById(decks: RealDeck[], id: string): RealDeck {
  const deck = decks.find((d) => d.id === id);
  if (!deck) throw new Error(`deckplan fixture: no deck ${id} in [${decks.map((d) => d.id).join(', ')}]`);
  return deck;
}

/** The deck with the most rooms (first wins a tie). */
export function largestDeckByRooms(decks: RealDeck[]): RealDeck {
  if (decks.length === 0) throw new Error('deckplan fixture: no decks');
  return decks.reduce((best, d) => (d.rooms.length > best.rooms.length ? d : best));
}
