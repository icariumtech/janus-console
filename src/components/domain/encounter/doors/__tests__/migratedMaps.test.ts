/**
 * migratedMaps.test.ts — load every shipped deckplan YAML file and run it
 * through the door normalizer. Phase 21 plan 21-04 introduced the gate; Phase 37
 * plan 37-06 extends it to all six shipped deckplans after every door received an
 * explicit id and a fixed position.
 *
 * Only `normalizeDoor`, `normalizeDoors` and the authored id are used, so the
 * test keeps passing once plan 37-08 reduces the normalizer to one form.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { normalizeDoor, normalizeDoors } from '../doorNormalizer';
import type { AuthoredDoor, GridRoom } from '../../../../../types/encounterMap';

const REPO_ROOT = resolve(__dirname, '../../../../../..');

interface DeckLike {
  id?: string;
  rooms?: GridRoom[];
  doors?: AuthoredDoor[];
}

interface MapDocLike extends DeckLike {
  decks?: DeckLike[];
}

const MIGRATED_FILES = [
  'data/ships/somnus/deckplan.yaml',
  'data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml',
  'data/ships/patrol_gunboat/deckplan.yaml',
  'data/campaign/ship/deckplan.yaml',
  'data/ships/cronus/deckplan.yaml',
  'data/ships/demeter/deckplan.yaml',
];

/**
 * Doors that are known not to normalize, keyed by file path. Each entry is the
 * `rooms` pair of the door. Demeter has one door whose two rooms are the same
 * room (corridor_2_b twice): a pre-existing geometry fault that was never drawn
 * before this phase either.
 */
const KNOWN_UNRENDERED: Record<string, string[][]> = {
  'data/ships/demeter/deckplan.yaml': [['corridor_2_b', 'corridor_2_b']],
};

function decksFor(doc: MapDocLike): DeckLike[] {
  if (Array.isArray(doc.rooms)) return [doc];
  return doc.decks ?? [];
}

function normalizes(door: AuthoredDoor, rooms: GridRoom[], index: number): boolean {
  try {
    normalizeDoor(door, rooms, index);
    return true;
  } catch {
    return false;
  }
}

describe('migrated map YAML files', () => {
  for (const rel of MIGRATED_FILES) {
    it(`normalizes doors in ${rel}`, () => {
      const text = readFileSync(resolve(REPO_ROOT, rel), 'utf-8');
      const doc = parseYaml(text) as MapDocLike;
      const decks = decksFor(doc);
      const known = KNOWN_UNRENDERED[rel] ?? [];
      const failing: string[][] = [];
      let seenDoors = 0;

      for (const deck of decks) {
        const rooms = deck.rooms ?? [];
        const doors = deck.doors ?? [];
        if (rooms.length === 0) continue; // metadata-only deck
        // No room may still have nested doors after migration.
        for (const r of rooms) {
          expect((r as GridRoom & { doors?: unknown }).doors).toBeUndefined();
        }

        // Every authored door has an explicit, non-empty string id.
        for (const d of doors) {
          const id = (d as { id?: unknown }).id;
          expect(typeof id).toBe('string');
          expect((id as string).trim().length).toBeGreaterThan(0);
        }

        // The failing set is exactly the known list.
        const good: AuthoredDoor[] = [];
        doors.forEach((d, i) => {
          if (normalizes(d, rooms, i)) good.push(d);
          else failing.push([...d.rooms]);
        });

        // The remaining doors normalize together (overlap detection included),
        // and each canonical id is the authored id.
        const canonical = normalizeDoors(good, rooms);
        expect(canonical.length).toBe(good.length);
        canonical.forEach((c, i) => {
          expect(c.id).toBe((good[i] as { id?: string }).id);
        });
        seenDoors += doors.length;
      }

      expect(seenDoors).toBeGreaterThan(0);
      expect(failing).toEqual(known);
    });
  }
});
