// selectionStore (Phase 39 plan 15, VIEW-04, VIEW-05, T-39-32).
import { describe, it, expect, vi } from 'vitest';
import { createSelectionStore } from '../selectionStore';

describe('createSelectionStore', () => {
  it('starts empty and replaces the selection one at a time', () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getSnapshot().selection).toBe(null);
    expect(store.getSnapshot().diverged).toBe(false);
    expect(store.getSnapshot().anchor).toBe(null);

    store.select({ kind: 'poi', id: 'a' });
    expect(store.getSnapshot().selection?.id).toBe('a');
    store.select({ kind: 'poi', id: 'b' });
    expect(store.getSnapshot().selection?.id).toBe('b');
    expect(listener).toHaveBeenCalledTimes(2);

    store.select({ kind: 'poi', id: 'b' });
    expect(listener).toHaveBeenCalledTimes(2);

    store.select(null);
    expect(store.getSnapshot().selection).toBe(null);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('notifies for an anchor only when the rounded position or visibility changes', () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const listener = vi.fn();
    store.select({ kind: 'poi', id: 'a' });
    store.subscribe(listener);
    store.setAnchorScreen({ x: 10.2, y: 20.2, visible: true });
    expect(listener).toHaveBeenCalledTimes(1);
    store.setAnchorScreen({ x: 10.4, y: 19.8, visible: true });
    expect(listener).toHaveBeenCalledTimes(1);
    store.setAnchorScreen({ x: 11.4, y: 20, visible: true });
    expect(listener).toHaveBeenCalledTimes(2);
    store.setAnchorScreen({ x: 11.4, y: 20, visible: false });
    expect(listener).toHaveBeenCalledTimes(3);
    store.select(null);
    expect(store.getSnapshot().anchor).toBe(null);
  });

  it('notifies for divergence only on a change and keeps the snapshot stable between changes', () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const listener = vi.fn();
    store.subscribe(listener);
    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);
    store.setDiverged(true);
    expect(listener).toHaveBeenCalledTimes(1);
    store.setDiverged(true);
    expect(listener).toHaveBeenCalledTimes(1);
    const second = store.getSnapshot();
    expect(second).not.toBe(first);
    expect(store.getSnapshot()).toBe(second);
    store.setDiverged(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('ignores a door selection when doors are not allowed (T-39-32)', () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const listener = vi.fn();
    store.subscribe(listener);
    store.select({ kind: 'door', id: 'd1' });
    expect(store.getSnapshot().selection).toBe(null);
    expect(listener).not.toHaveBeenCalled();
    store.select({ kind: 'poi', id: 'p1' });
    expect(store.getSnapshot().selection?.kind).toBe('poi');
  });

  it('accepts a door selection when doors are allowed', () => {
    const store = createSelectionStore({ doorsAllowed: true });
    store.select({ kind: 'door', id: 'd1' });
    expect(store.getSnapshot().selection?.kind).toBe('door');
  });

  it('removes a subscriber on unsubscribe and survives a throwing one', () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const bad = vi.fn(() => {
      throw new Error('boom');
    });
    const good = vi.fn();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    store.subscribe(bad);
    const off = store.subscribe(good);
    store.select({ kind: 'poi', id: 'a' });
    expect(good).toHaveBeenCalledTimes(1);
    off();
    store.select({ kind: 'poi', id: 'b' });
    expect(good).toHaveBeenCalledTimes(1);
    expect(bad).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});

describe('createSelectionStore rooms (plan 17, T-39-41)', () => {
  it('accepts a room selection with roomsAllowed, and a room, a door and a poi replace each other one at a time', () => {
    const store = createSelectionStore({ doorsAllowed: true, roomsAllowed: true });
    store.select({ kind: 'room', id: 'r1' });
    expect(store.getSnapshot().selection).toEqual({ kind: 'room', id: 'r1' });
    store.select({ kind: 'door', id: 'd1' });
    expect(store.getSnapshot().selection).toEqual({ kind: 'door', id: 'd1' });
    store.select({ kind: 'room', id: 'r2' });
    expect(store.getSnapshot().selection).toEqual({ kind: 'room', id: 'r2' });
    store.select({ kind: 'poi', id: 'p1' });
    expect(store.getSnapshot().selection).toEqual({ kind: 'poi', id: 'p1' });
    store.select({ kind: 'room', id: 'r1' });
    store.select(null);
    expect(store.getSnapshot().selection).toBeNull();
  });

  it('ignores a room selection when roomsAllowed is omitted or false while door and poi behaviour is unchanged', () => {
    for (const store of [
      createSelectionStore({ doorsAllowed: true }),
      createSelectionStore({ doorsAllowed: true, roomsAllowed: false }),
    ]) {
      const listener = vi.fn();
      store.subscribe(listener);
      store.select({ kind: 'room', id: 'r1' });
      expect(store.getSnapshot().selection).toBeNull();
      expect(listener).not.toHaveBeenCalled();
      store.select({ kind: 'door', id: 'd1' });
      expect(store.getSnapshot().selection).toEqual({ kind: 'door', id: 'd1' });
      store.select({ kind: 'room', id: 'r1' });
      expect(store.getSnapshot().selection).toEqual({ kind: 'door', id: 'd1' });
      store.select({ kind: 'poi', id: 'p1' });
      expect(store.getSnapshot().selection).toEqual({ kind: 'poi', id: 'p1' });
    }
  });

  it('a room selected again at a different tap point replaces the selection; the same point does not notify', () => {
    const store = createSelectionStore({ doorsAllowed: false, roomsAllowed: true });
    const listener = vi.fn();
    store.subscribe(listener);
    store.select({ kind: 'room', id: 'r1', point: [1, 0, 1] });
    store.select({ kind: 'room', id: 'r1', point: [1, 0, 1] });
    expect(listener).toHaveBeenCalledTimes(1);
    store.select({ kind: 'room', id: 'r1', point: [2, 0, 3] });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().selection?.point).toEqual([2, 0, 3]);
  });
  describe('token selection (Phase 40 plan 07, D-07)', () => {
    it('ignores a token selection without tokensAllowed and keeps the current selection', () => {
      for (const store of [
        createSelectionStore({ doorsAllowed: true }),
        createSelectionStore({ doorsAllowed: true, tokensAllowed: false }),
      ]) {
        const listener = vi.fn();
        store.subscribe(listener);
        store.select({ kind: 'poi', id: 'p1' });
        store.select({ kind: 'token', id: 't1' });
        expect(store.getSnapshot().selection).toEqual({ kind: 'poi', id: 'p1' });
        expect(listener).toHaveBeenCalledTimes(1);
      }
    });

    it('accepts a token selection with tokensAllowed, replaces an open POI and clears the anchor', () => {
      const store = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
      store.select({ kind: 'poi', id: 'p1' });
      store.setAnchorScreen({ x: 10, y: 20, visible: true });
      store.select({ kind: 'token', id: 't1' });
      expect(store.getSnapshot().selection).toEqual({ kind: 'token', id: 't1' });
      expect(store.getSnapshot().anchor).toBeNull();
      store.select({ kind: 'token', id: 't2' });
      expect(store.getSnapshot().selection?.id).toBe('t2');
    });

    it('leaves the door and room gates unchanged', () => {
      const store = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
      store.select({ kind: 'door', id: 'd1' });
      store.select({ kind: 'room', id: 'r1' });
      expect(store.getSnapshot().selection).toBeNull();
      const gm = createSelectionStore({ doorsAllowed: true, roomsAllowed: true });
      gm.select({ kind: 'door', id: 'd1' });
      expect(gm.getSnapshot().selection).toEqual({ kind: 'door', id: 'd1' });
      gm.select({ kind: 'room', id: 'r1' });
      expect(gm.getSnapshot().selection).toEqual({ kind: 'room', id: 'r1' });
    });
  });
});
