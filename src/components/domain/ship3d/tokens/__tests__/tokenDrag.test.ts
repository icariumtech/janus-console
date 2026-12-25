/**
 * tokenDrag: pure pending / dragging / commit / cancel state machine for the 3D token drag
 * (Phase 40 plan 03, D-01, D-05, D-16, T-40-08, T-40-10).
 */
import { describe, expect, it } from 'vitest';
import type { TokenData } from '@/types/encounterMap';
import {
  DRAG_THRESHOLD_PX,
  IDLE,
  type CancelReason,
  type DragState,
  canDragToken,
  cancelDrag,
  dragViewKey,
  moveDrag,
  pressToken,
  releaseDrag,
  shouldCancelOnViewChange,
} from '../tokenDrag';

const at = (x: number, y: number, t = 0) => ({ x, y, t });
const tok = (type: TokenData['type']): TokenData => ({
  type,
  x: 0,
  y: 0,
  name: 'T',
  status: [],
  image_url: '',
  room_id: 'a',
});

const pending = (): DragState => pressToken(IDLE, 'tok', at(100, 100));
const dragging = (): DragState => moveDrag(pending(), at(110, 100)).state;

describe('drag threshold', () => {
  it('is 5 CSS px, as the 2D layer', () => {
    expect(DRAG_THRESHOLD_PX).toBe(5);
  });

  it('a press then a move of 4 px stays pending', () => {
    const r = moveDrag(pending(), at(104, 100));
    expect(r.started).toBe(false);
    expect(r.state.phase).toBe('pending');
  });

  it('a move of exactly 5 px (Euclidean) starts the drag', () => {
    const r = moveDrag(pending(), at(103, 104));
    expect(r.started).toBe(true);
    expect(r.state.phase).toBe('dragging');
  });

  it('a dragging move records the last sample and does not report a second start', () => {
    const r = moveDrag(dragging(), at(150, 160, 9));
    expect(r.started).toBe(false);
    expect(r.state).toMatchObject({ phase: 'dragging', tokenId: 'tok', last: at(150, 160, 9) });
  });

  it('a move while idle, or with a non-finite sample, changes nothing and never throws', () => {
    expect(moveDrag(IDLE, at(1, 1))).toEqual({ state: IDLE, started: false });
    const p = pending();
    expect(moveDrag(p, at(NaN, 0))).toEqual({ state: p, started: false });
    const d = dragging();
    expect(moveDrag(d, at(Infinity, 0))).toEqual({ state: d, started: false });
  });
});

describe('release', () => {
  it('while pending is a tap, however long the press lasted', () => {
    expect(releaseDrag(pending(), at(101, 100, 5))).toEqual({ state: IDLE, outcome: 'tap', tokenId: 'tok' });
    expect(releaseDrag(pending(), at(100, 100, 60_000))).toEqual({ state: IDLE, outcome: 'tap', tokenId: 'tok' });
  });

  it('while dragging is a drop attempt carrying the token id', () => {
    expect(releaseDrag(dragging(), at(200, 200, 50))).toEqual({ state: IDLE, outcome: 'drop', tokenId: 'tok' });
  });

  it('while idle has no outcome', () => {
    expect(releaseDrag(IDLE, at(0, 0))).toEqual({ state: IDLE, outcome: 'none' });
  });
});

describe('cancel', () => {
  const reasons: CancelReason[] = ['view-change', 'escape', 'pointer-cancel', 'unmount'];

  it.each(reasons)('%s returns to idle from pending and from dragging', (reason) => {
    expect(cancelDrag(pending(), reason)).toEqual(IDLE);
    expect(cancelDrag(dragging(), reason)).toEqual(IDLE);
  });

  it('a cancelled drag no longer commits: the following release has no outcome', () => {
    expect(releaseDrag(cancelDrag(dragging(), 'escape'), at(0, 0)).outcome).toBe('none');
  });

  it('while idle is a no-op', () => {
    expect(cancelDrag(IDLE, 'escape')).toBe(IDLE);
  });
});

describe('press', () => {
  it('a second press while a drag is active is ignored', () => {
    const p = pending();
    expect(pressToken(p, 'other', at(5, 5))).toBe(p);
    const d = dragging();
    expect(pressToken(d, 'other', at(5, 5))).toBe(d);
  });

  it('a press with a non-finite sample is ignored', () => {
    expect(pressToken(IDLE, 'tok', at(NaN, 0))).toBe(IDLE);
  });
});

describe('view key', () => {
  it('changes with mode, yaw or deck', () => {
    const base = dragViewKey('top', 0, 'deck-a');
    expect(dragViewKey('orbit', 0, 'deck-a')).not.toBe(base);
    expect(dragViewKey('top', 90, 'deck-a')).not.toBe(base);
    expect(dragViewKey('top', 0, 'deck-b')).not.toBe(base);
    expect(dragViewKey('top', 0, 'deck-a')).toBe(base);
  });

  it('copes with a missing deck id', () => {
    expect(dragViewKey('top', 0, null)).toBe(dragViewKey('top', 0, undefined));
  });

  it('cancels only while a press or drag is active and the key changed', () => {
    const a = dragViewKey('top', 0, 'deck-a');
    const b = dragViewKey('top', 0, 'deck-b');
    expect(shouldCancelOnViewChange(a, b, pending())).toBe(true);
    expect(shouldCancelOnViewChange(a, b, dragging())).toBe(true);
    expect(shouldCancelOnViewChange(a, b, IDLE)).toBe(false);
    expect(shouldCancelOnViewChange(a, a, dragging())).toBe(false);
  });
});

describe('canDragToken (D-16, T-40-08)', () => {
  it('lets the GM drag any token when a move callback exists', () => {
    for (const type of ['player', 'npc', 'creature', 'object'] as const) {
      expect(canDragToken(tok(type), 'gm', true)).toBe(true);
    }
  });

  it('lets a player drag only a player-type token', () => {
    expect(canDragToken(tok('player'), 'player', true)).toBe(true);
    for (const type of ['npc', 'creature', 'object'] as const) {
      expect(canDragToken(tok(type), 'player', true)).toBe(false);
    }
  });

  it('forbids every drag without a move callback', () => {
    expect(canDragToken(tok('player'), 'gm', false)).toBe(false);
    expect(canDragToken(tok('player'), 'player', false)).toBe(false);
  });
});
