/**
 * shaftAnchors: picker anchors of the shaft stubs, and which stubs a tap may use
 * (Phase 40 plan 11; D-11, T-40-36).
 */
import { describe, expect, it } from 'vitest';
import { ROOM_T } from '../contract';
import { jumpableStubs, jumpTargetOf, shaftPickAnchors } from '../shaftAnchors';
import { STUB_REACH } from '../shaftStubContent';
import type { ShaftStub } from '../shaftStubs';

function stub(over: Partial<ShaftStub> = {}): ShaftStub {
  return {
    id: 'S1|up',
    shaft: 'S1',
    kind: 'ladder',
    direction: 'up',
    x: 6,
    y: 9,
    roomId: 'r',
    size: { w: 1, h: 1 },
    targetDeckId: 'deck_b',
    dim: 1,
    ...over,
  };
}

const CENTRE = { cx: 4, cy: 5 };

describe('jumpableStubs', () => {
  it('keeps a stub with a known target other than the active deck, and drops a continuation or a same-deck target', () => {
    const stubs = [stub(), stub({ id: 'S2|up', targetDeckId: null }), stub({ id: 'S3|up', targetDeckId: 'deck_a' }), stub({ id: 'S4|up', targetDeckId: '' })];
    expect(jumpableStubs(stubs, 'deck_a').map((s) => s.id)).toEqual(['S1|up']);
  });
});

describe('shaftPickAnchors', () => {
  it('anchors a jumpable stub at its column end in ship-root space', () => {
    const [anchor] = shaftPickAnchors([stub()], 'deck_a', CENTRE, 2);
    expect(anchor.id).toBe('S1|up');
    expect(anchor.position[0]).toBeCloseTo(2);
    expect(anchor.position[1]).toBeCloseTo(2 + ROOM_T + STUB_REACH);
    expect(anchor.position[2]).toBeCloseTo(4);
  });

  it('anchors a down stub below the deck', () => {
    const [anchor] = shaftPickAnchors([stub({ direction: 'down' })], 'deck_a', CENTRE, 2);
    expect(anchor.position[1]).toBeCloseTo(2 + ROOM_T - STUB_REACH);
  });

  it('gives no anchor for a non-finite position or floor', () => {
    expect(shaftPickAnchors([stub({ x: NaN })], 'deck_a', CENTRE, 0)).toEqual([]);
    expect(shaftPickAnchors([stub()], 'deck_a', CENTRE, Infinity)).toEqual([]);
  });
});

describe('jumpTargetOf', () => {
  it('gives the target of a jumpable stub and null otherwise', () => {
    const stubs = [stub(), stub({ id: 'S2|up', targetDeckId: null })];
    expect(jumpTargetOf(stubs, 'deck_a', 'S1|up')).toBe('deck_b');
    expect(jumpTargetOf(stubs, 'deck_b', 'S1|up')).toBeNull();
    expect(jumpTargetOf(stubs, 'deck_a', 'S2|up')).toBeNull();
    expect(jumpTargetOf(stubs, 'deck_a', 'nope')).toBeNull();
  });
});
