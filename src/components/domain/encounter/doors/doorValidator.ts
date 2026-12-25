/**
 * doorValidator — the TypeScript mirror of core/door_contract.py (Phase 37 plan 08).
 *
 * Every door is fixed in place by an authored `position: {x, y, angle}` (D-01) and carries a
 * deckplan-unique `id` (D-03, D-04). The validator reports exactly five structural faults, per door:
 *
 * - `along`            relational placement (an `along` key); never converted (D-06)
 * - `missing-position` no `along` and no `position` object with finite numeric x, y and angle
 * - `missing-id`       id absent, null, blank after trim, or not a string
 * - `duplicate-id`     an id already used by an earlier door of ANY deck of the call
 * - `unknown-status`   a `status` key whose value is not strictly one of DOOR_STATUSES
 *
 * Ids compare with strict string equality (no trim, case folding or normalisation beyond the blank
 * check). An absent `status` key is accepted, a null one is not. Order is deck order, then door
 * order, then rule order (along or position, id, status): exactly the order of the Python module,
 * which the shared golden vectors pin. Pure module: no React, no DOM, never throws on malformed input.
 */
import { DOOR_STATUSES } from '../../../../types/encounterMap';

export type DoorIssueCode = 'along' | 'missing-position' | 'missing-id' | 'duplicate-id' | 'unknown-status';

export interface DoorStructureIssue {
  code: DoorIssueCode;
  /** The door's id, else its rooms in brackets, else `#<index> on deck <deck id>`. */
  label: string;
  /** Deck id, or null when the deck carries none. */
  deckId: string | null;
  /** Starts with `door <label>`; never compared by the shared vectors. */
  message: string;
}

const POSITION_KEYS = ['x', 'y', 'angle'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function hasPosition(door: Record<string, unknown>): boolean {
  const position = door.position;
  return isRecord(position) && POSITION_KEYS.every((key) => {
    const v = position[key];
    return typeof v === 'number' && Number.isFinite(v);
  });
}

/** Name a door for a message: its id, else its rooms as `[a, b]`, else `#<index> on deck <deck id>`. */
export function doorLabel(door: unknown, deckId: unknown, index: number): string {
  if (isRecord(door)) {
    if (validId(door.id)) return door.id;
    const rooms = door.rooms;
    if (Array.isArray(rooms) && rooms.length > 0) return `[${rooms.map(String).join(', ')}]`;
  }
  return `#${index} on deck ${String(deckId)}`;
}

function checkDoors(
  doors: unknown,
  deckId: string | null,
  seenIds: Map<string, string | null>,
  issues: DoorStructureIssue[],
): void {
  if (!Array.isArray(doors)) return;
  doors.forEach((door, index) => {
    if (!isRecord(door)) return;
    const label = doorLabel(door, deckId, index);
    const report = (code: DoorIssueCode, text: string): void => {
      issues.push({ code, label, deckId, message: `door ${label} (deck ${deckId}): ${text}` });
    };

    if ('along' in door) {
      report('along', "uses relational placement ('along'); give it a fixed 'position' {x, y, angle}");
    } else if (!hasPosition(door)) {
      report('missing-position', "has no 'position' {x, y, angle} with numeric x, y and angle");
    }

    const id = door.id;
    if (!validId(id)) {
      report('missing-id', "has no usable 'id' (it must be a non-blank string)");
    } else if (seenIds.has(id)) {
      report('duplicate-id', `id '${id}' is already used by a door on deck ${seenIds.get(id)}`);
    } else {
      seenIds.set(id, deckId);
    }

    if ('status' in door) {
      const status = door.status;
      if (typeof status !== 'string' || !(DOOR_STATUSES as readonly string[]).includes(status)) {
        report('unknown-status', `status ${JSON.stringify(status) ?? String(status)} must be one of ${[...DOOR_STATUSES].sort().join(', ')}`);
      }
    }
  });
}

/**
 * The structural faults of one deck's doors (the renderer only sees the active deck). A duplicate id
 * is only found within these doors; duplicates across decks need `validateDoorStructure`.
 */
export function validateDeckDoors(doors: unknown, deckId: string | null | undefined): DoorStructureIssue[] {
  const issues: DoorStructureIssue[] = [];
  checkDoors(doors, deckId ?? null, new Map(), issues);
  return issues;
}

/** The structural faults of every door of a parsed deckplan `decks` list, ids unique across ALL decks. */
export function validateDoorStructure(decks: unknown): DoorStructureIssue[] {
  const issues: DoorStructureIssue[] = [];
  if (!Array.isArray(decks)) return issues;
  const seenIds = new Map<string, string | null>();
  for (const deck of decks) {
    if (!isRecord(deck)) continue;
    const deckId = typeof deck.id === 'string' ? deck.id : null;
    checkDoors(deck.doors, deckId, seenIds, issues);
  }
  return issues;
}
