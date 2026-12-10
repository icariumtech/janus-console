/**
 * createDragLock (Phase 40 plan 08, D-01): the synchronous lock the drag layer takes on a token press and the camera
 * rig reads, so camera-controls is disabled before it sees the same pointer-down.
 */
import { describe, expect, it, vi } from 'vitest';
import { createDragLock } from '../dragLock';

describe('createDragLock', () => {
  it('starts unlocked, notifies once on lock and once on unlock, and is silent on a repeated call', () => {
    const lock = createDragLock();
    const listener = vi.fn();
    lock.subscribe(listener);
    expect(lock.isLocked()).toBe(false);

    lock.lock();
    expect(lock.isLocked()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    lock.lock();
    expect(listener).toHaveBeenCalledTimes(1);

    lock.unlock();
    expect(lock.isLocked()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    lock.unlock();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('stops calling a subscriber that unsubscribed, and a throwing subscriber does not stop the others', () => {
    const lock = createDragLock();
    const gone = vi.fn();
    const after = vi.fn();
    const unsubscribe = lock.subscribe(gone);
    lock.subscribe(() => {
      throw new Error('boom');
    });
    lock.subscribe(after);

    unsubscribe();
    expect(() => lock.lock()).not.toThrow();
    expect(gone).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('notifies synchronously, inside the lock call, with the new state already readable', () => {
    const lock = createDragLock();
    let seenDuringCall: boolean | null = null;
    lock.subscribe(() => {
      seenDuringCall = lock.isLocked();
    });
    lock.lock();
    expect(seenDuringCall).toBe(true);
    lock.unlock();
    expect(seenDuringCall).toBe(false);
  });

  it('keeps independent state per lock', () => {
    const a = createDragLock();
    const b = createDragLock();
    a.lock();
    expect(b.isLocked()).toBe(false);
  });
});
