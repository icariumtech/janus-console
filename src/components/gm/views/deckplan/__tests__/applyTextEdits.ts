/**
 * Test helper: apply 1-based line/col TextEdits to text the way Monaco's executeEdits does, last-in-file first
 * so earlier offsets stay valid. Shared by the plan 05 tests; not a test file itself.
 */
import type { TextEdit } from '../deckplanYamlEdits';

export function applyTextEdits(text: string, edits: readonly TextEdit[]): string {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const offsetOf = (line: number, col: number): number =>
    line - 1 < starts.length ? starts[line - 1] + col - 1 : text.length;
  const sorted = [...edits].sort((a, b) => b.startLine - a.startLine || b.startCol - a.startCol);
  let out = text;
  for (const e of sorted) {
    out = out.slice(0, offsetOf(e.startLine, e.startCol)) + e.text + out.slice(offsetOf(e.endLine, e.endCol));
  }
  return out;
}
