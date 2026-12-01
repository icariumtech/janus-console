/**
 * shaftWarnings — the row copy of the editor warning strip (Phase 36 plan 05, D-15 item 3).
 *
 * Pure. One row per shaft issue, worded exactly as UI-SPEC "Row copy by code". Shaft ids,
 * icon names and deck names are authored text: the strings returned here are data and must
 * reach the DOM only as React text children, never through a raw-markup API (T-36-11).
 */
import type { ShaftIssue } from '@/components/domain/encounter/geometry/shaftRules';

export interface ShaftWarningRow {
  /** Stable and unique within one list, for React keys. */
  key: string;
  text: string;
}

/** A deck's name, else its id. Own properties only, so an id like `constructor` stays an id. */
function deckLabel(deckNames: Readonly<Record<string, string>>, deckId: string): string {
  const name = Object.prototype.hasOwnProperty.call(deckNames, deckId) ? deckNames[deckId] : undefined;
  return typeof name === 'string' && name !== '' ? name : deckId;
}

function rowText(issue: ShaftIssue, deckNames: Readonly<Record<string, string>>): string {
  const id = issue.shaft ?? '';
  const decks = issue.decks.map((deckId) => deckLabel(deckNames, deckId)).join(', ');
  const deck = issue.decks.length > 0 ? deckLabel(deckNames, issue.decks[0]) : '';
  switch (issue.code) {
    case 'misaligned':
      return `shaft "${id}": stops on ${decks} are more than 1 cell apart. Not drawn. Move the stops to line up.`;
    case 'icon-not-ladder-or-elevator':
      return `shaft "${id}" on ${deck} is set on a "${issue.icon ?? ''}" POI. Only ladder and elevator icons take a shaft id. Ignored.`;
    case 'mixed-kinds':
      return `shaft "${id}" mixes ladder and elevator icons. Not drawn. Use one kind.`;
    case 'single-stop':
      return `shaft "${id}" has one stop (${deck}). Not drawn. Add a ladder or elevator with the same id on another deck.`;
    case 'duplicate-stop-on-deck':
      return `shaft "${id}" has two stops on ${deck}. Not drawn. Keep one.`;
    case 'invalid-shaft-id':
      return `shaft on ${deck} is not a non-empty string. Ignored. Give the shaft a non-empty id.`;
    case 'unresolved-position':
      return `shaft "${id}" stop on ${deck} has no position. Not drawn.`;
    case 'invalid-shaft-size':
      return issue.shaft === null
        ? 'shafts block: an entry or the block itself is not usable. Ignored. Write shafts: {id: {size: {w, h}}} with w and h above 0 and up to 20.'
        : `shaft "${id}": size is not usable. Drawn 1 by 1. Give w and h as numbers above 0 and up to 20.`;
    case 'shaft-entry-without-stops':
      return `shaft "${id}" has a size entry but no ladder or elevator stop uses that id. Entry ignored. Check the id.`;
    default:
      return `shaft "${id}" has a problem on ${decks}. Not drawn.`;
  }
}

/** The rows for `issues`, in the order given. `deckNames` maps deck id to display name. */
export function shaftWarningRows(
  issues: readonly ShaftIssue[],
  deckNames: Readonly<Record<string, string>>,
): ShaftWarningRow[] {
  const seen = new Set<string>();
  return issues.map((issue, index) => {
    let key = [issue.code, issue.shaft ?? '', ...issue.decks].join('|');
    if (seen.has(key)) key = `${key}|${index}`;
    seen.add(key);
    return { key, text: rowText(issue, deckNames) };
  });
}
