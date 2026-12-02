/**
 * doorWarnings — the row copy of the editor door warning strip (Phase 37 plan 09, D-10, D-11).
 *
 * Pure. One row per structural issue of the WHOLE deckplan (ids are checked across every deck) and,
 * for decks with no structural issue, one row per door the lenient normalizer drops. The geometry
 * and overlap rule is normalizeDoorsLenient's; nothing here re-implements it. Door ids, room ids and
 * deck names are authored text: the strings returned are data and must reach the DOM only as React
 * text children, never through a raw-markup API (T-37-24).
 */
import { DOOR_STATUSES, type AuthoredDoor, type GridRoom } from '@/types/encounterMap';
import { validateDoorStructure, type DoorStructureIssue } from '@/components/domain/encounter/doors/doorValidator';
import { normalizeDoorsLenient } from '@/components/domain/encounter/doors/doorNormalizer';

export interface DoorWarningRow {
  /** Stable and unique within one list, for React keys. */
  key: string;
  text: string;
}

type DeckNames = Readonly<Record<string, string>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A deck's name, else its id. Own properties only, so an id like `constructor` stays an id. */
function deckLabel(deckNames: DeckNames, deckId: string | null): string {
  if (deckId === null) return 'a deck without an id';
  const name = Object.prototype.hasOwnProperty.call(deckNames, deckId) ? deckNames[deckId] : undefined;
  return typeof name === 'string' && name !== '' ? name : deckId;
}

/** A label from the validator is an id, or `[rooms]`, or `#index on deck x`; quote only a bare id. */
function doorName(issue: DoorStructureIssue): string {
  return issue.label.startsWith('[') || issue.label.startsWith('#') ? issue.label : `"${issue.label}"`;
}

function structuralText(issue: DoorStructureIssue, deckNames: DeckNames): string {
  const deck = deckLabel(deckNames, issue.deckId);
  const door = doorName(issue);
  switch (issue.code) {
    case 'along':
      return `door ${door} on ${deck} uses relational placement. The map is not drawn. Give it a position {x, y, angle}.`;
    case 'missing-position':
      return `door ${door} on ${deck} has no position {x, y, angle}. The map is not drawn. Add one with numeric x, y and angle.`;
    case 'missing-id':
      return `door ${door} on ${deck} has no usable id. The map is not drawn. Give it a non-blank id that no other door uses.`;
    case 'duplicate-id':
      return `door ${door} on ${deck} reuses an id that an earlier door already has. The map is not drawn. Give each door its own id.`;
    case 'unknown-status': {
      const status = issue.message.match(/status (.*) must be one of/)?.[1] ?? '';
      return `door ${door} on ${deck} has status ${status}. The map is not drawn. Use one of ${[...DOOR_STATUSES].join(', ')}.`;
    }
    default:
      return `door ${door} on ${deck} has a problem. The map is not drawn.`;
  }
}

function lenientRows(
  deck: Record<string, unknown>,
  deckId: string | null,
  deckNames: DeckNames,
): string[] {
  if (!Array.isArray(deck.doors) || deck.doors.length === 0 || !Array.isArray(deck.rooms)) return [];
  const where = deckLabel(deckNames, deckId);
  try {
    const { dropped } = normalizeDoorsLenient(deck.doors as AuthoredDoor[], deck.rooms as GridRoom[]);
    return dropped.map((d) =>
      d.reason === 'overlap'
        ? `on ${where}: ${d.message}. The later door is not drawn.`
        : `door "${d.label}" on ${where} cannot be placed: ${d.message}. It is not drawn.`,
    );
  } catch {
    return [];
  }
}

/** The rows for a parsed deckplan document. `deckNames` maps deck id to display name. Never throws. */
export function doorWarningRows(doc: unknown, deckNames: DeckNames): DoorWarningRow[] {
  if (!isRecord(doc) || !Array.isArray(doc.decks)) return [];
  const texts: Array<{ base: string; text: string }> = [];

  const issues = validateDoorStructure(doc.decks);
  for (const issue of issues) {
    texts.push({ base: `${issue.code}|${issue.deckId ?? ''}|${issue.label}`, text: structuralText(issue, deckNames) });
  }

  // Decks with a structural issue are refused whole; the others still report what the renderer drops.
  const faultyDeckIds = new Set(issues.map((i) => i.deckId));
  for (const deck of doc.decks) {
    if (!isRecord(deck)) continue;
    const deckId = typeof deck.id === 'string' ? deck.id : null;
    if (faultyDeckIds.has(deckId)) continue;
    for (const text of lenientRows(deck, deckId, deckNames)) {
      texts.push({ base: `lenient|${deckId ?? ''}|${text}`, text });
    }
  }

  const seen = new Set<string>();
  return texts.map(({ base, text }, index) => {
    const key = seen.has(base) ? `${base}|${index}` : base;
    seen.add(key);
    return { key, text };
  });
}
