/**
 * sceneFault: the 3D fault gate (Phase 38 plan 10, D-02, D-12, D-13, D-17).
 *
 * The 3D surface refuses a structurally faulty deckplan on every path, exactly as the 2D map does. Two sources
 * close the gate, either one is enough:
 *
 * - the loader-stamped flags (`rotation_structure_fault`, `door_structure_fault`) on the decks the viewer
 *   holds, so a one-deck player payload with no `deck_hulls` can never fail open (D-13);
 * - the same local checks as 2D over every deck the viewer holds: the shared rotation rule over the known
 *   decks (input decks plus hull decks) and the Phase 37 door validator over the decks with rooms, ids
 *   unique across all of them (D-12).
 *
 * The GM lines are composed by `deckplanFaultDetails`, the one helper the 2D wrapper also calls, so the
 * words are the same on both surfaces (D-17, D-18). Pure module: no React, no three.js. The gate fails closed:
 * a check that throws is a fault for that check (logged), never "no fault" (WR-03, T-38-38). The GM detail
 * helpers never throw: they stay fail-soft because the fault screen already shows.
 */
import { deckplanFaultDetails } from '@/components/domain/encounter/deckplanFault';
import { validateDoorStructure } from '@/components/domain/encounter/doors/doorValidator';
import { rotationFaultKind, rotationFaultLines } from './deckRotation';
import { consoleLog, type SceneLog } from './sceneLog';
import type { SceneInput } from './sceneInput';

/** Which structural fault stopped the model (flags only, never a room or door name). */
export interface SceneFault {
  rotation: boolean;
  door: boolean;
}

interface KnownDeck {
  id: unknown;
  level: unknown;
  rotation: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordsOf(list: unknown): Record<string, unknown>[] {
  return Array.isArray(list) ? list.filter(isRecord) : [];
}

function levelOf(deck: KnownDeck): number | null {
  return typeof deck.level === 'number' && Number.isFinite(deck.level) ? deck.level : null;
}

/**
 * Every deck of the location the input knows, in file order: the hull list (the whole location) first, with the
 * rotation of a deck the viewer holds taken from that deck, then any held deck the hull list lacks inserted
 * before the first listed deck of a higher level (else appended). De-duplicated by id, first occurrence wins.
 */
function knownDecks(input: SceneInput): KnownDeck[] {
  const held = recordsOf(input.decks);
  const heldById = new Map<unknown, Record<string, unknown>>();
  for (const deck of held) if (!heldById.has(deck.id)) heldById.set(deck.id, deck);

  const known: KnownDeck[] = [];
  const seen = new Set<string>();
  const take = (id: unknown): boolean => {
    if (typeof id !== 'string') return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  for (const entry of recordsOf(input.hullDecks)) {
    if (!take(entry.id)) continue;
    const own = heldById.get(entry.id);
    known.push(own ? { id: entry.id, level: entry.level, rotation: own.rotation } : (entry as unknown as KnownDeck));
  }
  for (const deck of held) {
    if (!take(deck.id)) continue;
    const level = levelOf(deck as unknown as KnownDeck);
    const at = level === null ? -1 : known.findIndex((k) => {
      const other = levelOf(k);
      return other !== null && other > level;
    });
    const entry = deck as unknown as KnownDeck;
    if (at === -1) known.push(entry);
    else known.splice(at, 0, entry);
  }
  return known;
}

/** Fail-soft helper, for the GM detail lines only: a throwing validator costs the GM some lines, never the screen. */
function safe<T>(fallback: T, compute: () => T): T {
  try {
    return compute();
  } catch {
    return fallback;
  }
}

/** Fail-closed helper for the gate: a check that throws counts as a fault for that check, logged once per call. */
function failClosed(label: string, compute: () => boolean, log: SceneLog): boolean {
  try {
    return compute();
  } catch (error) {
    log.error(`ship3d: the ${label} check threw, so the deckplan is refused`, error);
    return true;
  }
}

/** The rotation lines of the known decks, [] when they agree. */
function rotationLinesOf(input: SceneInput): string[] {
  return safe<string[]>([], () => rotationFaultLines(knownDecks(input)));
}

/** The door validator messages over the decks with rooms (ids unique across all of them). */
function doorMessagesOf(input: SceneInput): string[] {
  return safe<string[]>([], () => validateDoorStructure(input.decks).map((issue) => issue.message));
}

/** The fault that stops the model, or null for a clean deckplan. */
export function sceneFault(input: SceneInput, log: SceneLog = consoleLog): SceneFault | null {
  const rotation =
    input.faultFlags?.rotation === true || failClosed('rotation', () => rotationFaultKind(knownDecks(input)) !== null, log);
  const door = input.faultFlags?.door === true || failClosed('door', () => validateDoorStructure(input.decks).length > 0, log);
  return rotation || door ? { rotation, door } : null;
}

/**
 * The GM detail lines for a fault: the door validator messages (or the fixed neighbour-deck door line when
 * only the flag is set), then the rotation lines (or the fixed neighbour-deck rotation line). [] when clean.
 */
export function sceneFaultDetails(input: SceneInput): string[] {
  return deckplanFaultDetails({
    doorMessages: doorMessagesOf(input),
    doorFlag: input.faultFlags?.door === true,
    rotationLines: rotationLinesOf(input),
    rotationFlag: input.faultFlags?.rotation === true,
  });
}
