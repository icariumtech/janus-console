/**
 * editorSignals - the imperative parse signal of the 3D editor (Phase 42 plan 05).
 * Signature-only stub for the RED step; the GREEN step replaces the body.
 */
export interface ParseStatus {
  rev: number;
  ok: boolean;
}

export interface EditorParseSignal {
  get(): ParseStatus;
  publish(ok: boolean): void;
  subscribe(listener: () => void): () => void;
}

export function createEditorParseSignal(): EditorParseSignal {
  return {
    get: () => ({ rev: 0, ok: true }),
    publish() {},
    subscribe: () => () => {},
  };
}
