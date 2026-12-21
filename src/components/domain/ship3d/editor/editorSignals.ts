/**
 * editorSignals - the imperative parse signal of the 3D editor (Phase 42 plan 05, D-12, D-13).
 *
 * The editor pane publishes after each committed parse (plan 08 wires it); the ghost hold of the drag layer
 * subscribes to learn that the re-parse an edit caused has landed. Imperative and listener-based, like
 * `createDragLock`, so a publish never re-renders the canvas: drags and signals are imperative, and React
 * state here would defeat the scene content memo. The signal object is created once and never changes
 * identity. Plan 09 adds the highlight store (the ring of the picked element) to this file.
 *
 * No React, no three, no clock.
 */

/** The outcome of the latest parse: a revision that counts parses, and whether that parse succeeded. */
export interface ParseStatus {
  rev: number;
  ok: boolean;
}

export interface EditorParseSignal {
  /** The latest status; the same object until the next publish (safe as a store snapshot). */
  get(): ParseStatus;
  /** Record a parse: the revision goes up by one, then every subscriber runs. */
  publish(ok: boolean): void;
  /** Listen for a publish; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createEditorParseSignal(): EditorParseSignal {
  let status: ParseStatus = { rev: 0, ok: true };
  const listeners = new Set<() => void>();

  return {
    get: () => status,
    publish(ok) {
      status = { rev: status.rev + 1, ok };
      // Copied first so a listener that unsubscribes mid-publish cannot skip a neighbour.
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch {
          // One broken subscriber must never stop the others (the ghost hold would never release).
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The element the editor's pick ring marks (plan 09, D-11): a door, a POI or a room, by its id. */
export interface EditorHighlight {
  kind: 'door' | 'poi' | 'room';
  id: string;
}

export interface EditorHighlightStore {
  /** The marked element, or null; the same object until the next `set` (safe as a store snapshot). */
  get(): EditorHighlight | null;
  /** Mark an element and notify the subscribers. */
  set(next: EditorHighlight): void;
  /** Unmark; notifies only when something was marked. */
  clear(): void;
  /** Listen for a change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createEditorHighlight(): EditorHighlightStore {
  let current: EditorHighlight | null = null;
  const listeners = new Set<() => void>();

  const notify = (): void => {
    // Copied first so a listener that unsubscribes mid-notify cannot skip a neighbour.
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // One broken subscriber must never stop the others (the ring would stay out of date).
      }
    }
  };

  return {
    get: () => current,
    set(next) {
      current = { kind: next.kind, id: next.id };
      notify();
    },
    clear() {
      if (current === null) return;
      current = null;
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
