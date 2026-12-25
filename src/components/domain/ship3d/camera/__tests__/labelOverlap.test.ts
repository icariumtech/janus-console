/**
 * labelOverlap: greedy y-ascending room-label placement (Phase 39 plan 06, UI-SPEC overlap rule).
 */
import { describe, expect, it } from 'vitest';
import {
  LABEL_ADVANCE_PX,
  LABEL_LETTER_SPACING_PX,
  LABEL_PAD_X_PX,
  LABEL_PAD_Y_PX,
  estimateLabelSize,
  placeLabels,
  type LabelInput,
} from '../labelOverlap';

const box = (id: string, x: number, y: number, width = 40, height = 20): LabelInput => ({
  id,
  x,
  y,
  width,
  height,
});

describe('estimateLabelSize', () => {
  it('sizes BRIDGE from the 7.2 px advance plus 1 px spacing and the padding', () => {
    expect(LABEL_ADVANCE_PX + LABEL_LETTER_SPACING_PX).toBeCloseTo(8.2, 10);
    const s = estimateLabelSize('BRIDGE');
    expect(s.width).toBeCloseTo(6 * 8.2 + 8, 6);
    expect(s.width).toBeCloseTo(57.2, 6);
    expect(s.height).toBeCloseTo(12 * 1.2 + 4, 6);
    expect(s.height).toBeCloseTo(18.4, 6);
  });

  it('gives the padding-only box for an empty string', () => {
    const s = estimateLabelSize('');
    expect(s.width).toBe(LABEL_PAD_X_PX);
    expect(s.height).toBeCloseTo(12 * 1.2 + LABEL_PAD_Y_PX, 6);
  });
});

describe('placeLabels', () => {
  it('places disjoint labels and returns them in y-ascending order', () => {
    const r = placeLabels([box('c', 100, 100), box('a', 100, 40), box('b', 100, 70)]);
    expect([...r.visible].sort()).toEqual(['a', 'b', 'c']);
    expect(r.order).toEqual(['a', 'b', 'c']);
  });

  it('keeps the smaller-y label of an overlapping pair, whatever the input order', () => {
    const upper = box('upper', 100, 100);
    const lower = box('lower', 110, 105);
    const one = placeLabels([upper, lower]);
    const two = placeLabels([lower, upper]);
    expect([...one.visible]).toEqual(['upper']);
    expect([...two.visible]).toEqual(['upper']);
    expect(one.order).toEqual(two.order);
  });

  it('orders equal-y labels by id so the result is input-order independent', () => {
    const a = box('a', 0, 50);
    const b = box('b', 10, 50);
    expect(placeLabels([a, b]).order).toEqual(['a']);
    expect(placeLabels([b, a]).order).toEqual(['a']);
  });

  it('allows labels touching edge to edge and hides one fully inside another', () => {
    // Boxes 40 wide centred at 100 and 140 touch exactly at x = 120.
    const touching = placeLabels([box('l', 100, 50), box('r', 140, 50)]);
    expect(touching.visible.size).toBe(2);
    // A 10 by 6 box inside a 100 by 60 box.
    const inside = placeLabels([box('big', 100, 50, 100, 60), box('small', 100, 60, 10, 6)]);
    expect([...inside.visible]).toEqual(['big']);
  });

  it('is greedy: a placed label hides later overlapping labels that do not overlap each other', () => {
    // anchor spans x 80..120; left spans 40..90 (overlaps anchor), right spans 110..160 (overlaps anchor),
    // left and right do not overlap each other (90 < 110).
    const anchor = box('a', 100, 50, 40, 20);
    const left = box('b', 65, 60, 50, 20);
    const right = box('c', 135, 60, 50, 20);
    const r = placeLabels([right, left, anchor]);
    expect([...r.visible]).toEqual(['a']);
    expect(r.order).toEqual(['a']);
  });

  it('hides a label with a non-finite anchor or size without throwing', () => {
    const labels = [box('ok', 10, 10), box('nan', NaN, 5), box('inf', 5, Infinity), box('w', 1, 1, NaN, 5)];
    let r!: ReturnType<typeof placeLabels>;
    expect(() => {
      r = placeLabels(labels);
    }).not.toThrow();
    expect([...r.visible]).toEqual(['ok']);
    expect(r.order).toEqual(['ok']);
  });

  it('does not mutate the input list', () => {
    const labels = [box('b', 0, 90), box('a', 0, 10)];
    const before = JSON.stringify(labels);
    placeLabels(labels);
    expect(JSON.stringify(labels)).toBe(before);
    expect(labels.map((l) => l.id)).toEqual(['b', 'a']);
  });

  it('handles an empty list', () => {
    const r = placeLabels([]);
    expect(r.visible.size).toBe(0);
    expect(r.order).toEqual([]);
  });
});
