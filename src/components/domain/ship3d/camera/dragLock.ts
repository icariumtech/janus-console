/**
 * dragLock: the synchronous camera lock of a token drag (Phase 40, D-01). No React and no clock.
 *
 * The drag layer takes the lock from the capture-phase token press, before camera-controls reads the same
 * pointer-down, and the camera rig subscribes to switch the controls (and the twist hook) off. A subscriber runs
 * inside `lock()`/`unlock()`, not on a later render, which is the whole point: a React state change would land
 * after the controls had already started an orbit or pan from that press (RESEARCH Conflict 12).
 */

export interface DragLock {
  /** Take the lock. A no-op, and no notification, when already locked. */
  lock(): void;
  /** Release the lock. A no-op, and no notification, when not locked. */
  unlock(): void;
  isLocked(): boolean;
  /** Listen for a change of the lock; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createDragLock(): DragLock {
  let locked = false;
  const listeners = new Set<() => void>();

  const notify = () => {
    // Copied first so a listener that unsubscribes mid-notification cannot skip a neighbour.
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // One broken subscriber must never leave the others (and so the camera) in the wrong state.
      }
    }
  };

  return {
    lock() {
      if (locked) return;
      locked = true;
      notify();
    },
    unlock() {
      if (!locked) return;
      locked = false;
      notify();
    },
    isLocked: () => locked,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
