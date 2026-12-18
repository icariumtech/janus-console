/**
 * editorSignals: the stable, imperative parse-revision signal (Phase 42 plan 05, D-12, D-13).
 */
import { describe, expect, it, vi } from 'vitest';
import { createEditorParseSignal } from '../editorSignals';

describe('createEditorParseSignal', () => {
  it('starts at revision 0, ok', () => {
    expect(createEditorParseSignal().get()).toEqual({ rev: 0, ok: true });
  });

  it('publish increments the revision by one and stores ok', () => {
    const signal = createEditorParseSignal();
    signal.publish(false);
    expect(signal.get()).toEqual({ rev: 1, ok: false });
    signal.publish(true);
    expect(signal.get()).toEqual({ rev: 2, ok: true });
  });

  it('runs a subscriber on each publish and stops after unsubscribe', () => {
    const signal = createEditorParseSignal();
    const listener = vi.fn();
    const off = signal.subscribe(listener);
    signal.publish(true);
    signal.publish(false);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    signal.publish(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('shows the new status to a subscriber while it runs', () => {
    const signal = createEditorParseSignal();
    const seen: number[] = [];
    signal.subscribe(() => seen.push(signal.get().rev));
    signal.publish(true);
    signal.publish(true);
    expect(seen).toEqual([1, 2]);
  });

  it('does not let a throwing listener stop the others', () => {
    const signal = createEditorParseSignal();
    const after = vi.fn();
    signal.subscribe(() => {
      throw new Error('broken subscriber');
    });
    signal.subscribe(after);
    expect(() => signal.publish(true)).not.toThrow();
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('does not skip a neighbour when a listener unsubscribes during a publish', () => {
    const signal = createEditorParseSignal();
    const second = vi.fn();
    const off = signal.subscribe(() => off());
    signal.subscribe(second);
    signal.publish(true);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps the signal identity and returns a stable snapshot between publishes', () => {
    const signal = createEditorParseSignal();
    const handles = { get: signal.get, publish: signal.publish, subscribe: signal.subscribe };
    const before = signal.get();
    expect(signal.get()).toBe(before);
    signal.publish(true);
    expect(signal.get()).not.toBe(before);
    expect({ get: signal.get, publish: signal.publish, subscribe: signal.subscribe }).toEqual(handles);
  });

  it('gives two signals independent state', () => {
    const a = createEditorParseSignal();
    const b = createEditorParseSignal();
    a.publish(false);
    expect(b.get()).toEqual({ rev: 0, ok: true });
  });
});
