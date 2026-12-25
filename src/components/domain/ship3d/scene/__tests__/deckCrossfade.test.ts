/**
 * deckCrossfade — the 400 ms two-deck crossfade state machine (Phase 40, D-09). Pure: every time is a parameter.
 */
import { describe, it, expect } from 'vitest';
import { CROSSFADE_MS, deckCount, initialDeckFade, switchDeck, tickDeckFade } from '../deckCrossfade';

describe('deckCrossfade', () => {
  it('lasts 400 ms', () => {
    expect(CROSSFADE_MS).toBe(400);
  });

  it('starts a fade on a switch with motion: current B, outgoing A, two decks', () => {
    const s = switchDeck(initialDeckFade('A'), 'B', 1000, false);
    expect(s.current).toBe('B');
    expect(s.outgoing).toBe('A');
    expect(s.fade).toEqual({ startMs: 1000 });
    expect(deckCount(s)).toBe(2);
  });

  it('ticks out 1 / in 0 at the start, 0.5 / 0.5 at 200 ms, and finishes at 400 ms with one deck', () => {
    const s = switchDeck(initialDeckFade('A'), 'B', 1000, false);
    const start = tickDeckFade(s, 1000);
    expect(start.out).toBe(1);
    expect(start.in).toBe(0);
    expect(start.done).toBe(false);

    const mid = tickDeckFade(s, 1200);
    expect(mid.out).toBeCloseTo(0.5, 9);
    expect(mid.in).toBeCloseTo(0.5, 9);
    expect(mid.done).toBe(false);
    expect(deckCount(mid.state)).toBe(2);

    const end = tickDeckFade(s, 1400);
    expect(end.out).toBe(0);
    expect(end.in).toBe(1);
    expect(end.done).toBe(true);
    expect(end.state.outgoing).toBeNull();
    expect(end.state.fade).toBeNull();
    expect(end.state.current).toBe('B');
    expect(deckCount(end.state)).toBe(1);
  });

  it('keeps the two opacities summing to 1 and within 0..1, before the start and after the end', () => {
    const s = switchDeck(initialDeckFade('A'), 'B', 1000, false);
    for (let ms = 500; ms <= 2000; ms += 25) {
      const t = tickDeckFade(s, ms);
      expect(t.out + t.in).toBeCloseTo(1, 9);
      expect(t.out).toBeGreaterThanOrEqual(0);
      expect(t.out).toBeLessThanOrEqual(1);
      expect(t.in).toBeGreaterThanOrEqual(0);
      expect(t.in).toBeLessThanOrEqual(1);
    }
  });

  it('on a switch during a fade drops the deck fading out, demotes the incoming deck, and restarts 400 ms', () => {
    const first = switchDeck(initialDeckFade('A'), 'B', 1000, false);
    const second = switchDeck(first, 'C', 1150, false);
    expect(second.current).toBe('C');
    expect(second.outgoing).toBe('B');
    expect(second.fade).toEqual({ startMs: 1150 });
    expect(deckCount(second)).toBe(2);

    expect(tickDeckFade(second, 1150).in).toBe(0);
    const done = tickDeckFade(second, 1550);
    expect(done.done).toBe(true);
    expect(done.state.current).toBe('C');
    expect(done.state.outgoing).toBeNull();
  });

  it('cuts instantly under reduced motion, and ignores a switch to the deck already current', () => {
    const cut = switchDeck(initialDeckFade('A'), 'B', 1000, true);
    expect(cut.current).toBe('B');
    expect(cut.outgoing).toBeNull();
    expect(cut.fade).toBeNull();
    expect(deckCount(cut)).toBe(1);

    const mid = switchDeck(initialDeckFade('A'), 'B', 1000, false);
    expect(switchDeck(mid, 'B', 1100, false)).toBe(mid);
    const rest = initialDeckFade('A');
    expect(switchDeck(rest, 'A', 1100, false)).toBe(rest);

    // reduced motion in the middle of a fade also collapses to one deck
    const collapsed = switchDeck(mid, 'C', 1100, true);
    expect(collapsed.current).toBe('C');
    expect(collapsed.outgoing).toBeNull();
    expect(deckCount(collapsed)).toBe(1);
  });

  it('draws the first paint or a reconnect with one deck and no fade', () => {
    const s = initialDeckFade('A');
    expect(s).toEqual({ current: 'A', outgoing: null, fade: null });
    expect(deckCount(s)).toBe(1);
    const t = tickDeckFade(s, 5000);
    expect(t.out).toBe(0);
    expect(t.in).toBe(1);
    expect(t.done).toBe(true);
    expect(t.state).toBe(s);
  });

  it('does not mutate the state it was given', () => {
    const base = initialDeckFade('A');
    const copy = JSON.parse(JSON.stringify(base));
    switchDeck(base, 'B', 10, false);
    expect(base).toEqual(copy);
  });
});
