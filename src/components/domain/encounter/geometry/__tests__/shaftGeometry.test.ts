import { describe, expect, it } from 'vitest';
import { slotOffsetY } from '../deckStack';
import { buildProjection } from '../viewOrientation';
import {
  ACTIVENESS_FLOOR,
  EMPTY_SHAFT_MODEL,
  SHAFT_COLUMN_OPACITY,
  SHAFT_DIM_FACTOR,
  SHAFT_LIT_OPACITY,
  SHAFT_SHADE_OPACITY,
  buildShaftModel,
  restFrameValues,
  shaftFrame,
  type BuildShaftModelInput,
  type ShaftLayerInput,
  type ShaftLayerValues,
  type ShaftStopInput,
} from '../shaftGeometry';

/** The frame of a column whose layer has no live values: nothing moves, nothing shows. */
const HIDDEN = {
  points: null,
  fillOpacity: 0,
  faces: { left: null, right: null, top: null },
  edges: null,
  backEdges: null,
  litOpacity: 0,
  shadeOpacity: 0,
  topOpacity: 0,
  edgeOpacity: 0,
  backEdgeOpacity: 0,
};

// Phase 36 plan 36-06: the gated shaft model. Sanitising, the shaftRules validation of the
// in-window stops, the player fog, the GM dim and the colliding-room rule (D-02, D-03, D-04,
// D-11, D-13, D-14; UI-SPEC G11, G12, G14). Pure data in and out.

const UNIT = 30;
const STEP = 100;

const stop = (shaft: string, icon = 'ladder', x = 2, y = 2, room?: string): ShaftStopInput =>
  room === undefined ? { shaft, icon, position: { x, y } } : { shaft, icon, position: { x, y }, room };

/** A layer at `slot`; levels equal slot plus 2. */
const layer = (key: string, slot: number, stops: ShaftStopInput[], over: Partial<ShaftLayerInput> = {}): ShaftLayerInput => ({
  key,
  slot,
  level: slot + 2,
  unitSize: UNIT,
  rotation: 0,
  exiting: false,
  stops,
  ...over,
});

type Extra = Partial<Omit<BuildShaftModelInput, 'layers'>>;
const modelOf = (layers: ShaftLayerInput[], extra: Extra = {}) =>
  buildShaftModel({ layers, projection: 'iso', rotationOffset: 0, ...extra });

const frameOf = (layers: ShaftLayerInput[], extra: Extra = {}) => {
  const model = modelOf(layers, extra);
  return { model, frame: shaftFrame(model, restFrameValues(layers, STEP)) };
};

const hiddenR = (id: string) => id !== 'r';

describe('buildShaftModel validation (Test M8, G11 and G12)', () => {
  it('draws one column and two caps for two aligned stops (positive control)', () => {
    const model = modelOf([layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])]);
    expect(model.columns.map((c) => c.key)).toEqual(['S|a|b']);
    expect(model.caps.map((c) => c.key)).toEqual(['S|a', 'S|b']);
    expect(model.columns[0].kind).toBe('ladder');
  });

  it('draws consecutive columns in level order whatever the layer order, and passes over a deck with no stop', () => {
    const layers = [
      layer('c', 2, [stop('S')]),
      layer('a', -2, [stop('S')]),
      layer('mid', 0, []),
      layer('b', 1, [stop('S')]),
    ];
    const model = modelOf(layers);
    expect(model.columns.map((c) => c.key)).toEqual(['S|a|b', 'S|b|c']);
    expect(model.caps.map((c) => c.key)).toEqual(['S|a', 'S|b', 'S|c']);
  });

  it('takes the elevator kind from the icon', () => {
    const model = modelOf([layer('a', 0, [stop('S', 'elevator')]), layer('b', 1, [stop('S', 'elevator to top')])]);
    expect(model.columns[0].kind).toBe('elevator');
    expect(model.caps.every((c) => c.kind === 'elevator')).toBe(true);
  });

  it('accepts two stops exactly one cell apart', () => {
    const model = modelOf([layer('a', 0, [stop('S', 'ladder', 2, 2)]), layer('b', 1, [stop('S', 'ladder', 3, 2)])]);
    expect(model.columns).toHaveLength(1);
  });

  const cases: [string, ShaftLayerInput[]][] = [
    ['one stop only', [layer('a', 0, [stop('S')])]],
    ['one stop per shaft across two shafts', [layer('a', 0, [stop('S'), stop('T')]), layer('b', 1, [])]],
    ['misaligned stops, 3.01 cells apart', [layer('a', 0, [stop('S', 'ladder', 2, 2)]), layer('b', 1, [stop('S', 'ladder', 5.01, 2)])]],
    ['stops just over one cell apart', [layer('a', 0, [stop('S', 'ladder', 2, 2)]), layer('b', 1, [stop('S', 'ladder', 3.01, 2)])]],
    ['a ladder and an elevator on one shaft', [layer('a', 0, [stop('S', 'ladder')]), layer('b', 1, [stop('S', 'elevator')])]],
    ['two stops of one shaft on one layer', [layer('a', 0, [stop('S'), stop('S')]), layer('b', 1, [stop('S')])]],
    ['a stop on a non-ladder icon', [layer('a', 0, [stop('S', 'terminal')]), layer('b', 1, [stop('S')])]],
    ['a prefix of a ladder icon name', [layer('a', 0, [stop('S', 'ladder up')]), layer('b', 1, [stop('S')])]],
  ];
  it.each(cases)('draws nothing for %s', (_name, layers) => {
    const model = modelOf(layers);
    expect(model.columns).toEqual([]);
    expect(model.caps).toEqual([]);
  });

  it('does not let one flagged shaft hide another drawable shaft', () => {
    const model = modelOf([
      layer('a', 0, [stop('bad', 'ladder', 2, 2), stop('good', 'ladder', 1, 1)]),
      layer('b', 1, [stop('bad', 'elevator', 2, 2), stop('good', 'ladder', 1, 1)]),
    ]);
    expect(model.columns.map((c) => c.shaft)).toEqual(['good']);
  });
});

describe('buildShaftModel projection (Test M10, G14)', () => {
  it('returns the empty model in top-down whatever the stops', () => {
    const layers = [layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])];
    const model = buildShaftModel({ layers, projection: 'top-down', rotationOffset: 0 });
    expect(model).toBe(EMPTY_SHAFT_MODEL);
    expect(model.columns).toEqual([]);
  });
});

describe('buildShaftModel player fog (Test M11, D-13)', () => {
  const trio = (activeRoom?: string) => [
    layer('lo', -1, [stop('S')]),
    layer('mid', 0, [stop('S', 'ladder', 2, 2, activeRoom)]),
    layer('hi', 1, [stop('S')]),
  ];

  it('drops a hidden-room active stop for a player so one column joins the ghosts', () => {
    const layers = trio('r');
    const { model, frame } = frameOf(layers, { isGM: false, isRoomVisible: hiddenR });
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|hi']);
    expect(model.caps.map((c) => c.key)).toEqual(['S|lo', 'S|hi']);
    // Neither end is active: the segment is faint.
    expect(frame.columns['S|lo|hi'].fillOpacity).toBeCloseTo(SHAFT_COLUMN_OPACITY * 0.5, 9);
  });

  it('treats a missing isGM as a player', () => {
    const model = modelOf(trio('r'), { isRoomVisible: hiddenR });
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|hi']);
  });

  it('keeps a stop whose room is visible', () => {
    const model = modelOf(trio('ok'), { isGM: false, isRoomVisible: hiddenR });
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|mid', 'S|mid|hi']);
  });

  it('drops a hidden-room ghost stop that carries a room too', () => {
    const layers = [layer('mid', 0, [stop('S')]), layer('hi', 1, [stop('S', 'ladder', 2, 2, 'r')])];
    const model = modelOf(layers, { isGM: false, isRoomVisible: hiddenR });
    expect(model.columns).toEqual([]);
    expect(model.caps).toEqual([]);
  });

  it('never drops a stop that has no room, however the predicate answers', () => {
    const model = modelOf(trio(), { isGM: false, isRoomVisible: () => false });
    expect(model.columns).toHaveLength(2);
  });

  it('drops nothing when no predicate is supplied', () => {
    const model = modelOf(trio('r'));
    expect(model.columns).toHaveLength(2);
  });
});

describe('buildShaftModel GM dim (Test M12, T-36-13)', () => {
  const layers = [
    layer('lo', -1, [stop('S')]),
    layer('mid', 0, [stop('S', 'ladder', 2, 2, 'r')]),
    layer('hi', 1, [stop('S')]),
  ];

  it('keeps the hidden-room stop for the GM and flags its ends dim', () => {
    const model = modelOf(layers, { isGM: true, isRoomVisible: hiddenR });
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|mid', 'S|mid|hi']);
    expect(model.columns.every((c) => c.dim)).toBe(true);
    expect(model.caps.map((c) => [c.key, c.dim])).toEqual([
      ['S|lo', false],
      ['S|mid', true],
      ['S|hi', false],
    ]);
  });

  it('scales the adjacent columns and the cap by 0.3 in the frame', () => {
    const plain = frameOf(layers).frame;
    const dimmed = frameOf(layers, { isGM: true, isRoomVisible: hiddenR }).frame;
    expect(SHAFT_DIM_FACTOR).toBe(0.3);
    expect(plain.columns['S|lo|mid'].fillOpacity).toBeCloseTo(0.3, 9);
    expect(dimmed.columns['S|lo|mid'].fillOpacity).toBeCloseTo(0.3 * 0.3, 9);
    expect(dimmed.columns['S|mid|hi'].fillOpacity).toBeCloseTo(0.3 * 0.3, 9);
    expect(plain.caps['S|mid'].outlineOpacity).toBeCloseTo(1, 9);
    expect(dimmed.caps['S|mid'].outlineOpacity).toBeCloseTo(0.3, 9);
    // The ghost caps are not dim, only the column touching the hidden room is.
    expect(dimmed.caps['S|lo'].solidOpacity).toBeCloseTo(plain.caps['S|lo'].solidOpacity, 9);
    // Geometry is unchanged by the dim.
    expect(dimmed.columns['S|lo|mid'].points).toBe(plain.columns['S|lo|mid'].points);
  });

  it('keeps a visible-room stop at full strength for the GM', () => {
    const model = modelOf(layers, { isGM: true, isRoomVisible: () => true });
    expect(model.columns.every((c) => !c.dim)).toBe(true);
    expect(model.caps.every((c) => !c.dim)).toBe(true);
  });
});

describe('buildShaftModel colliding rooms (Test M13, D-22)', () => {
  const colliding = new Set(['shared']);

  it('drops a ghost stop whose room collides', () => {
    const layers = [layer('mid', 0, [stop('S')]), layer('hi', 1, [stop('S', 'ladder', 2, 2, 'shared')])];
    expect(modelOf(layers, { collidingRoomIds: colliding }).columns).toEqual([]);
  });

  it('drops a colliding ghost stop for the GM as well', () => {
    const layers = [layer('mid', 0, [stop('S')]), layer('hi', 1, [stop('S', 'ladder', 2, 2, 'shared')])];
    expect(modelOf(layers, { isGM: true, isRoomVisible: () => true, collidingRoomIds: colliding }).columns).toEqual([]);
  });

  it('keeps the same room on the current non-exiting active layer', () => {
    const layers = [layer('mid', 0, [stop('S', 'ladder', 2, 2, 'shared')]), layer('hi', 1, [stop('S')])];
    expect(modelOf(layers, { collidingRoomIds: colliding }).columns.map((c) => c.key)).toEqual(['S|mid|hi']);
  });

  it('drops it on an active-slot layer that is exiting', () => {
    const layers = [
      layer('mid', 0, [stop('S', 'ladder', 2, 2, 'shared')], { exiting: true }),
      layer('hi', 1, [stop('S')]),
    ];
    expect(modelOf(layers, { collidingRoomIds: colliding }).columns).toEqual([]);
  });

  it('is inert when the set is absent or does not name the room', () => {
    const layers = [layer('mid', 0, [stop('S')]), layer('hi', 1, [stop('S', 'ladder', 2, 2, 'shared')])];
    expect(modelOf(layers).columns).toHaveLength(1);
    expect(modelOf(layers, { collidingRoomIds: new Set(['other']) }).columns).toHaveLength(1);
  });
});

describe('buildShaftModel malformed input (Test M14, T-36-14)', () => {
  const valid = (): ShaftLayerInput[] => [layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])];
  const finiteFrame = (layers: ShaftLayerInput[]) => {
    const { model, frame } = frameOf(layers);
    for (const column of Object.values(frame.columns)) {
      expect(Number.isFinite(column.fillOpacity)).toBe(true);
      expect(column.points === null || !/NaN|Infinity/.test(column.points)).toBe(true);
    }
    for (const cap of Object.values(frame.caps)) {
      expect(cap.points === null || !/NaN|Infinity/.test(cap.points)).toBe(true);
    }
    return model;
  };

  it('ignores stops that are not arrays or hold junk entries, and still draws the valid shaft', () => {
    const junk = [
      null,
      undefined,
      7,
      'ladder',
      [],
      {},
      { shaft: 5, icon: 'ladder', position: { x: 2, y: 2 } },
      { shaft: '', icon: 'ladder', position: { x: 2, y: 2 } },
      { shaft: 'J', position: { x: 2, y: 2 } },
      { shaft: 'J', icon: 7, position: { x: 2, y: 2 } },
      { shaft: 'J', icon: 'ladder' },
      { shaft: 'J', icon: 'ladder', position: null },
      { shaft: 'J', icon: 'ladder', position: 'x' },
      { shaft: 'J', icon: 'ladder', position: { x: NaN, y: 2 } },
      { shaft: 'J', icon: 'ladder', position: { x: 2, y: Infinity } },
      { shaft: 'J', icon: 'ladder', position: { x: true, y: 2 } },
      { shaft: 'J', icon: 'ladder', position: { x: '2', y: 2 } },
      { shaft: 'J', icon: 'ladder', position: { x: 2, y: 2 }, room: 5 },
    ] as unknown as ShaftStopInput[];
    const layers = valid();
    layers[0] = { ...layers[0], stops: [...junk, ...layers[0].stops] };
    layers[1] = { ...layers[1], stops: [...layers[1].stops, ...junk] };
    let model = EMPTY_SHAFT_MODEL;
    expect(() => {
      model = finiteFrame(layers);
    }).not.toThrow();
    // Every junk entry is dropped, the last one included (a room that is present but not a string
    // fails closed), so only the valid shaft S remains and no J shaft forms.
    expect(model.columns.map((c) => c.shaft)).toEqual(['S']);
    expect(model.columns.every((c) => Number.isFinite(c.lo.cx) && Number.isFinite(c.hi.cy))).toBe(true);
  });

  it.each([['a string', 'nope'], ['a number', 5], ['null', null], ['undefined', undefined], ['an object', {}]])(
    'treats stops as none when it is %s',
    (_name, stops) => {
      const layers = [layer('a', 0, stops as unknown as ShaftStopInput[]), layer('b', 1, [stop('S')])];
      expect(() => modelOf(layers)).not.toThrow();
      expect(modelOf(layers).columns).toEqual([]);
    },
  );

  it('survives a layers list that is not an array and null layers', () => {
    expect(modelOf(null as unknown as ShaftLayerInput[])).toEqual(EMPTY_SHAFT_MODEL);
    expect(modelOf('x' as unknown as ShaftLayerInput[])).toEqual(EMPTY_SHAFT_MODEL);
    const layers = [null, undefined, 4, ...valid()] as unknown as ShaftLayerInput[];
    expect(modelOf(layers).columns).toHaveLength(1);
  });

  it.each([0, -3, NaN, Infinity, '30' as unknown as number])('falls back to a 40 unit size for %s', (bad) => {
    const withUnit = (unitSize: number) => [
      layer('a', 0, [stop('S')], { unitSize }),
      layer('b', 1, [stop('S')], { unitSize }),
    ];
    expect(modelOf(withUnit(bad))).toEqual(modelOf(withUnit(40)));
  });

  it('falls back to rotation 0 and level 0 for non-finite values', () => {
    const base = [layer('a', 0, [stop('S')], { level: 0 }), layer('b', 1, [stop('S')], { level: 1 })];
    const messy = [
      layer('a', 0, [stop('S')], { level: NaN, rotation: NaN }),
      layer('b', 1, [stop('S')], { level: 1, rotation: Infinity }),
    ];
    expect(modelOf(messy)).toEqual(modelOf(base));
  });

});

describe('buildShaftModel determinism and purity (Test M16)', () => {
  it('gives deep-equal models for deep-equal inputs and mutates nothing', () => {
    const make = () => [
      layer('lo', -1, [stop('S'), stop('T', 'elevator', 1, 1, 'room_t')]),
      layer('mid', 0, [stop('S', 'ladder', 2, 2, 'r'), stop('T', 'elevator', 1, 1)]),
      layer('hi', 1, [stop('S')]),
    ];
    const a = make();
    const b = make();
    const snapshot = JSON.parse(JSON.stringify(a));
    const extra = { isGM: true, isRoomVisible: hiddenR, collidingRoomIds: new Set(['x']) };
    const first = modelOf(a, extra);
    const second = modelOf(b, extra);
    expect(second).toEqual(first);
    expect(a).toEqual(snapshot);
    // Calling again on the same input is stable too.
    expect(modelOf(a, extra)).toEqual(first);
  });
});

// Phase 36 plan 36-10: the visible half of D-05, D-07 and D-12. Pass-through, emphasis and vertex
// rules (UI-SPEC G1 to G10), the clip column with its virtual end, and the faint-first order.

const { project } = buildProjection('iso', 0, UNIT, 0);
/** Projected centre and diamond half extents of the cell at (gx, gy) on a unit-30 deck. */
const cellAt = (gx: number, gy: number) => {
  const centre = project({ gx, gy });
  const corners = [
    project({ gx: gx - 0.5, gy: gy - 0.5 }),
    project({ gx: gx + 0.5, gy: gy - 0.5 }),
    project({ gx: gx + 0.5, gy: gy + 0.5 }),
    project({ gx: gx - 0.5, gy: gy + 0.5 }),
  ];
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return {
    cx: centre.x,
    cy: centre.y,
    halfW: (Math.max(...xs) - Math.min(...xs)) / 2,
    halfH: (Math.max(...ys) - Math.min(...ys)) / 2,
  };
};
/** The four extreme corners of a corner list: smallest y, largest x, largest y, smallest x (a tie keeps the earlier corner). */
const extremesOf = (corners: { x: number; y: number }[]) => {
  const by = (pick: (a: { x: number; y: number }, b: { x: number; y: number }) => boolean) =>
    corners.reduce((best, c) => (pick(c, best) ? c : best));
  return {
    top: by((a, b) => a.y < b.y),
    right: by((a, b) => a.x > b.x),
    bottom: by((a, b) => a.y > b.y),
    left: by((a, b) => a.x < b.x),
  };
};
/** The corners of the grid rectangle centred on (gx, gy) with sides w and h, in the model's corner order. */
const rectCorners = (gx: number, gy: number, w = 1, h = 1, proj = project) => [
  proj({ gx: gx - w / 2, gy: gy - h / 2 }),
  proj({ gx: gx + w / 2, gy: gy - h / 2 }),
  proj({ gx: gx + w / 2, gy: gy + h / 2 }),
  proj({ gx: gx - w / 2, gy: gy + h / 2 }),
];
/** The four extreme corners of the cell diamond at (gx, gy). */
const extremesAt = (gx: number, gy: number) => extremesOf(rectCorners(gx, gy));
/** A corner moved to another plane: the same x, y plus the plane's offset. */
const onPlane = (p: { x: number; y: number }, dy: number) => ({ x: p.x, y: p.y + dy });
const vertsOf = (points: string | null) =>
  (points ?? '')
    .split(' ')
    .filter(Boolean)
    .map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return { x, y };
    });
const expectVerts = (points: string | null, expected: { x: number; y: number }[]) => {
  const got = vertsOf(points);
  expect(got).toHaveLength(expected.length);
  expected.forEach((e, i) => {
    expect(got[i].x).toBeCloseTo(e.x, 2);
    expect(got[i].y).toBeCloseTo(e.y, 2);
  });
};
const boxOf = (points: string | null) => {
  const pts = (points ?? '').split(' ').map((pair) => pair.split(',').map(Number));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), count: pts.length };
};
const CELL = cellAt(2, 2);
const EDGE = extremesAt(2, 2);

describe('shaft column geometry (Test M1, G1)', () => {
  it('is a six-vertex prism whose sides sit at the lower stop footprint corners, whatever the upper stop', () => {
    const layers = [layer('a', 0, [stop('S', 'ladder', 2, 2)]), layer('b', 1, [stop('S', 'ladder', 3, 2)])];
    const { model, frame } = frameOf(layers);
    expect(model.columns).toHaveLength(1);
    const box = boxOf(frame.columns['S|a|b'].points);
    expect(box.count).toBe(6);
    expect(box.left).toBeCloseTo(CELL.cx - CELL.halfW, 2);
    expect(box.right).toBeCloseTo(CELL.cx + CELL.halfW, 2);
  });
});

describe('shaft column ends (Test M2 and M3, D-09 amendment)', () => {
  it('rising: the polygon runs upper top, upper right, lower right, lower bottom, lower left, upper left; caps follow G4 and G5', () => {
    const { frame } = frameOf([layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])]);
    const up = slotOffsetY(1, STEP);
    const lo = slotOffsetY(0, STEP);
    expectVerts(frame.columns['S|a|b'].points, [
      onPlane(EDGE.top, up),
      onPlane(EDGE.right, up),
      onPlane(EDGE.right, lo),
      onPlane(EDGE.bottom, lo),
      onPlane(EDGE.left, lo),
      onPlane(EDGE.left, up),
    ]);
    expect(frame.caps['S|a'].outlineOpacity).toBe(1);
    expect(frame.caps['S|a'].solidOpacity).toBe(0);
    expect(frame.caps['S|b'].solidOpacity).toBe(1);
    expect(frame.caps['S|b'].outlineOpacity).toBe(0);
  });

  it('falling: the active end is the upper end and is treated exactly like a ghost end', () => {
    const { frame } = frameOf([layer('lo', -1, [stop('S')]), layer('a', 0, [stop('S')])]);
    const up = slotOffsetY(0, STEP);
    const lo = slotOffsetY(-1, STEP);
    expectVerts(frame.columns['S|lo|a'].points, [
      onPlane(EDGE.top, up),
      onPlane(EDGE.right, up),
      onPlane(EDGE.right, lo),
      onPlane(EDGE.bottom, lo),
      onPlane(EDGE.left, lo),
      onPlane(EDGE.left, up),
    ]);
  });
});

describe('shaft pass-through (Test M4, G6 and D-12)', () => {
  it('draws one unbroken column across a deck with no stop of the shaft, and no cap there', () => {
    const layers = [
      layer('lo', -1, [stop('S')]),
      layer('mid', 0, [stop('T', 'elevator', 1, 1)]),
      layer('hi', 1, [stop('S')]),
    ];
    const { model, frame } = frameOf(layers);
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|hi']);
    expect(model.caps.map((c) => c.key)).toEqual(['S|lo', 'S|hi']);
    expect(model.caps.some((c) => c.end.layerKey === 'mid')).toBe(false);
    const verts = vertsOf(frame.columns['S|lo|hi'].points);
    expect(verts).toHaveLength(6);
    const box = boxOf(frame.columns['S|lo|hi'].points);
    expect(box.top).toBeCloseTo(EDGE.top.y + slotOffsetY(1, STEP), 2);
    expect(box.bottom).toBeCloseTo(EDGE.bottom.y + slotOffsetY(-1, STEP), 2);
  });
});

describe('shaft prism rides the planes (Test M17, D-14)', () => {
  const layers = () => [layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])];
  const pointsFor = (over: Record<string, Partial<ShaftLayerValues>>) => {
    const values = restFrameValues(layers(), STEP);
    for (const [key, v] of Object.entries(over)) values[key] = { ...values[key], ...v };
    return vertsOf(shaftFrame(modelOf(layers()), values).columns['S|a|b'].points);
  };
  const rest = () => pointsFor({});

  it('moves only the three upper vertices when the upper layer moves', () => {
    const base = rest();
    const moved = pointsFor({ b: { y: restFrameValues(layers(), STEP).b.y + 40 } });
    [0, 1, 5].forEach((i) => {
      expect(moved[i].x).toBeCloseTo(base[i].x, 3);
      expect(moved[i].y).toBeCloseTo(base[i].y + 40, 3);
    });
    [2, 3, 4].forEach((i) => expect(moved[i]).toEqual(base[i]));
  });

  it('moves only the three lower vertices when the lower layer moves', () => {
    const base = rest();
    const moved = pointsFor({ a: { y: restFrameValues(layers(), STEP).a.y + 40 } });
    [2, 3, 4].forEach((i) => {
      expect(moved[i].x).toBeCloseTo(base[i].x, 3);
      expect(moved[i].y).toBeCloseTo(base[i].y + 40, 3);
    });
    [0, 1, 5].forEach((i) => expect(moved[i]).toEqual(base[i]));
  });
});

describe('shaft emphasis (Test M5, G7 and D-05)', () => {
  it('is faint (0.15, ghost caps 0.5) with no stop on the active deck and full (0.30, caps 1) with one', () => {
    const faint = frameOf([layer('a', 0, []), layer('b', 1, [stop('S')]), layer('c', 2, [stop('S')])]).frame;
    expect(faint.columns['S|b|c'].fillOpacity).toBeCloseTo(0.15, 9);
    expect(faint.caps['S|b'].solidOpacity).toBeCloseTo(0.5, 9);
    expect(faint.caps['S|c'].solidOpacity).toBeCloseTo(0.5, 9);

    const full = frameOf([layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])]).frame;
    expect(full.columns['S|a|b'].fillOpacity).toBeCloseTo(0.3, 9);
    expect(full.caps['S|b'].solidOpacity).toBeCloseTo(1, 9);
    expect(full.caps['S|a'].outlineOpacity).toBeCloseTo(1, 9);
  });

  it('keeps a pass-through across the active deck with no active stop faint', () => {
    const { frame } = frameOf([layer('lo', -1, [stop('S')]), layer('a', 0, []), layer('hi', 1, [stop('S')])]);
    expect(frame.columns['S|lo|hi'].fillOpacity).toBeCloseTo(0.15, 9);
  });

  it('names the activeness floor 0.5', () => {
    expect(ACTIVENESS_FLOOR).toBe(0.5);
  });
});

describe('shaft paint order (Test M6, G8)', () => {
  const layers = () => [
    layer('a', 0, [stop('S', 'ladder', 2, 2)]),
    layer('b', 1, [stop('S', 'ladder', 2, 2), stop('T', 'ladder', 1, 1)]),
    layer('c', 2, [stop('T', 'ladder', 1, 1)]),
  ];

  it('lists faint columns before full columns although the full shaft id sorts first', () => {
    const model = modelOf(layers());
    expect(model.columns.map((c) => [c.key, c.full])).toEqual([
      ['T|b|c', false],
      ['S|a|b', true],
    ]);
  });

  it('lists faint caps before full caps, the full flag never decreasing', () => {
    const model = modelOf(layers());
    expect(model.caps.map((c) => [c.key, c.full])).toEqual([
      ['T|b', false],
      ['T|c', false],
      ['S|a', true],
      ['S|b', true],
    ]);
    const flags = model.caps.map((c) => Number(c.full));
    expect(flags).toEqual([...flags].sort((x, y) => x - y));
  });
});

describe('shaft clip column (Test M7, G10 and D-07)', () => {
  const up = [{ shaft: 'S', direction: 'up' as const }];
  const down = [{ shaft: 'S', direction: 'down' as const }];
  const risingWindow = () => [layer('lo', -1, [stop('S')]), layer('a', 0, [stop('S')]), layer('hi', 1, [])];

  it('adds a column from the topmost stop to the same grid point on the outermost layer, with no extra cap', () => {
    const { model, frame } = frameOf(risingWindow(), { continuations: up });
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|a', 'S|a|hi|clip']);
    const clip = model.columns[1];
    expect(clip.hi.virtual).toBe(true);
    expect(clip.hi.layerKey).toBe('hi');
    expect(clip.lo.virtual).toBeFalsy();
    expect(model.caps.map((c) => c.key)).toEqual(['S|lo', 'S|a']);
    const flatY = CELL.cy + slotOffsetY(1, STEP);
    expectVerts(frame.columns['S|a|hi|clip'].points, [
      { x: CELL.cx - CELL.halfW, y: flatY },
      { x: CELL.cx + CELL.halfW, y: flatY },
      onPlane(EDGE.right, slotOffsetY(0, STEP)),
      onPlane(EDGE.bottom, slotOffsetY(0, STEP)),
      onPlane(EDGE.left, slotOffsetY(0, STEP)),
    ]);
    // The active cap lists both columns that touch it; a clip end draws no cap.
    expect(model.caps[1].columnKeys).toEqual(['S|lo|a', 'S|a|hi|clip']);
  });

  it('adds nothing without the continuation', () => {
    expect(modelOf(risingWindow()).columns.map((c) => c.key)).toEqual(['S|lo|a']);
    expect(modelOf(risingWindow(), { continuations: [] }).columns).toHaveLength(1);
    expect(modelOf(risingWindow(), { continuations: down }).columns.map((c) => c.key)).toEqual(['S|lo|a']);
  });

  it('adds nothing when the topmost stop is already on the outermost layer', () => {
    const layers = [layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])];
    expect(modelOf(layers, { continuations: up }).columns.map((c) => c.key)).toEqual(['S|a|b']);
  });

  it('mirrors for down: a column from the virtual copy on the lowest layer to the bottommost stop', () => {
    const layers = [layer('lo', -1, []), layer('a', 0, [stop('S')]), layer('hi', 1, [stop('S')])];
    const { model, frame } = frameOf(layers, { continuations: down });
    expect(model.columns.map((c) => c.key)).toEqual(['S|lo|a|clip', 'S|a|hi']);
    expect(model.columns[0].lo.virtual).toBe(true);
    expect(model.caps.map((c) => c.key)).toEqual(['S|a', 'S|hi']);
    const flatY = CELL.cy + slotOffsetY(-1, STEP);
    expectVerts(frame.columns['S|lo|a|clip'].points, [
      onPlane(EDGE.top, slotOffsetY(0, STEP)),
      onPlane(EDGE.right, slotOffsetY(0, STEP)),
      { x: CELL.cx + CELL.halfW, y: flatY },
      { x: CELL.cx - CELL.halfW, y: flatY },
      onPlane(EDGE.left, slotOffsetY(0, STEP)),
    ]);
  });

  it('draws nothing for a continuation of a shaft with a single in-window stop', () => {
    const layers = [layer('a', 0, [stop('S')]), layer('hi', 1, [])];
    expect(modelOf(layers, { continuations: up })).toEqual(EMPTY_SHAFT_MODEL);
  });

  it('ignores a layer that is only still sliding out when it finds the outermost layer', () => {
    const layers = [layer('lo', -1, [stop('S')]), layer('a', 0, [stop('S')]), layer('gone', 1, [], { exiting: true })];
    expect(modelOf(layers, { continuations: up }).columns.map((c) => c.key)).toEqual(['S|lo|a']);
  });

  it('ignores malformed continuation entries without throwing', () => {
    const junk = [null, 7, 'S', [], { shaft: 5, direction: 'up' }, { shaft: '', direction: 'up' }, { shaft: 'S', direction: 'sideways' }, { shaft: 'S' }];
    expect(() => modelOf(risingWindow(), { continuations: junk as never })).not.toThrow();
    expect(modelOf(risingWindow(), { continuations: junk as never }).columns).toHaveLength(1);
    expect(modelOf(risingWindow(), { continuations: 'up' as never }).columns).toHaveLength(1);
  });

  it('hides the clip column with the fade of the outermost layer and none of its own stub', () => {
    const layers = risingWindow();
    const model = modelOf(layers, { continuations: up });
    const values = restFrameValues(layers, STEP);
    const faded = shaftFrame(model, { ...values, hi: { ...values.hi, fade: 0 } });
    expect(faded.columns['S|a|hi|clip'].fillOpacity).toBe(0);
    expect(faded.columns['S|lo|a'].fillOpacity).toBeCloseTo(0.3, 9);
    const { hi: _hi, ...missing } = values;
    expect(shaftFrame(model, missing).columns['S|a|hi|clip']).toEqual(HIDDEN);
  });
});

describe('shaft kinds (Test M9, G13)', () => {
  it('gives ladder and elevator the same geometry, differing only in kind', () => {
    const make = (icon: string) => [layer('a', 0, [stop('S', icon)]), layer('b', 1, [stop('S', icon)])];
    const ladder = frameOf(make('ladder'));
    const elevator = frameOf(make('elevator'));
    expect(ladder.model.columns[0].kind).toBe('ladder');
    expect(elevator.model.columns[0].kind).toBe('elevator');
    expect(elevator.frame).toEqual(ladder.frame);
    expect(elevator.model.columns.map((c) => [c.lo.cx, c.lo.cy, c.hi.cx, c.hi.cy])).toEqual(
      ladder.model.columns.map((c) => [c.lo.cx, c.lo.cy, c.hi.cx, c.hi.cy]),
    );
  });
});

describe('shaft frame mid-slide (Test M15)', () => {
  const layers = () => [layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])];
  const valuesWith = (over: Record<string, Partial<ShaftLayerValues>>) => {
    const values = restFrameValues(layers(), STEP);
    for (const [key, v] of Object.entries(over)) values[key] = { ...values[key], ...v };
    return values;
  };

  it('is a pure function of the live layer values: at activeness 0.5 emphasis is 0.75 and no vertex moves', () => {
    const model = modelOf(layers());
    const frame = shaftFrame(model, valuesWith({ a: { opacity: 0.75 } }));
    expect(frame.columns['S|a|b'].fillOpacity).toBeCloseTo(0.3 * 0.75, 9);
    expect(frame.columns['S|a|b'].points).toBe(shaftFrame(model, valuesWith({})).columns['S|a|b'].points);
    expect(frame.caps['S|a'].outlineOpacity).toBeCloseTo(0.5, 9);
  });

  it('hides every node touching a layer with fade 0 or missing from the values', () => {
    const model = modelOf(layers());
    const faded = shaftFrame(model, valuesWith({ b: { fade: 0 } }));
    expect(faded.columns['S|a|b'].fillOpacity).toBe(0);
    expect(faded.caps['S|b'].solidOpacity).toBe(0);
    const { b: _b, ...missing } = valuesWith({});
    const gone = shaftFrame(model, missing);
    expect(gone.columns['S|a|b']).toEqual(HIDDEN);
    expect(gone.caps['S|b']).toEqual({ points: null, solidOpacity: 0, outlineOpacity: 0 });
  });

  it('halves the column opacity at fade 0.5', () => {
    const model = modelOf(layers());
    expect(shaftFrame(model, valuesWith({ b: { fade: 0.5 } })).columns['S|a|b'].fillOpacity).toBeCloseTo(0.15, 9);
  });
});

// Phase 36 plan 36-13 (D-23): footprints. The size is untrusted wire data; the model draws any
// usable size and falls back to 1 by 1 for the rest, and the size never changes validation.

describe('buildShaftModel footprint sanitising (Test M18, D-23, T-36-29, T-36-30)', () => {
  const layers = () => [layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])];
  const base = modelOf(layers());

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['over the cap', 20.5],
    ['a boolean', true],
    ['a string', '3'],
    ['null', null],
    ['only w', { w: 3 }],
    ['only h', { h: 2 }],
    ['an array', [3, 2]],
    ['a bare number', 5],
    ['a non-finite side', { w: Infinity, h: 2 }],
  ])('treats a %s size entry as 1 by 1', (_name, entry) => {
    expect(modelOf(layers(), { shaftSizes: { S: entry } })).toEqual(base);
  });

  it('ignores an entry for a shaft no stop uses', () => {
    expect(modelOf(layers(), { shaftSizes: { unused: { w: 3, h: 2 } } })).toEqual(base);
  });

  it.each([['null', null], ['a string', 'S'], ['an array', [{ w: 3, h: 2 }]], ['a number', 4]])(
    'ignores shaftSizes that is %s',
    (_name, sizes) => {
      expect(() => modelOf(layers(), { shaftSizes: sizes as never })).not.toThrow();
      expect(modelOf(layers(), { shaftSizes: sizes as never })).toEqual(base);
    },
  );

  it('treats __proto__ and constructor as ordinary shaft ids, own entries only', () => {
    const hostile = JSON.parse('{"__proto__": {"w": 3, "h": 2}, "constructor": {"w": 4, "h": 4}}') as Record<string, unknown>;
    // A shaft with an ordinary id is not touched by the hostile keys.
    expect(modelOf(layers(), { shaftSizes: hostile })).toEqual(base);
    // A shaft with exactly that id takes its own entry.
    const named = (id: string) => [layer('a', 0, [stop(id)]), layer('b', 1, [stop(id)])];
    const proto = modelOf(named('__proto__'), { shaftSizes: hostile });
    expect(proto.caps[0].end.corners).toEqual(rectCorners(2, 2, 3, 2));
    const ctor = modelOf(named('constructor'), { shaftSizes: hostile });
    expect(ctor.caps[0].end.corners).toEqual(rectCorners(2, 2, 4, 4));
    // With no entry, those ids are 1 by 1 and nothing is inherited from Object.prototype.
    expect(modelOf(named('constructor'), { shaftSizes: {} }).caps[0].end.corners).toEqual(rectCorners(2, 2));
    expect(modelOf(named('toString')).caps[0].end.corners).toEqual(rectCorners(2, 2));
  });

  it('does not mutate the sizes it is given', () => {
    const sizes = { S: { w: 3, h: 2 } };
    const snapshot = JSON.parse(JSON.stringify(sizes));
    modelOf(layers(), { shaftSizes: sizes });
    expect(sizes).toEqual(snapshot);
  });
});

describe('buildShaftModel footprint drawing (Test M19, D-23)', () => {
  const layers = () => [
    layer('a', 0, [stop('S', 'ladder', 4, 3), stop('T', 'ladder', 1, 1)]),
    layer('b', 1, [stop('S', 'ladder', 4, 3), stop('T', 'ladder', 1, 1)]),
  ];
  const extra = { shaftSizes: { S: { w: 3, h: 2 } } };

  it('projects the 3 by 2 rectangle for the cap of each end and keeps T at 1 by 1', () => {
    const { model, frame } = frameOf(layers(), extra);
    const expected = rectCorners(4, 3, 3, 2);
    const capA = model.caps.find((c) => c.key === 'S|a')!;
    const capB = model.caps.find((c) => c.key === 'S|b')!;
    expect(capA.end.corners).toEqual(expected);
    expect(capB.end.corners).toEqual(expected);
    expectVerts(frame.caps['S|a'].points, expected.map((c) => onPlane(c, slotOffsetY(0, STEP))));
    expectVerts(frame.caps['S|b'].points, expected.map((c) => onPlane(c, slotOffsetY(1, STEP))));
    for (const key of ['T|a', 'T|b']) {
      expect(model.caps.find((c) => c.key === key)!.end.corners).toEqual(rectCorners(1, 1, 1, 1));
    }
  });

  it('reports the footprint extents as halfW and halfH', () => {
    const cap = modelOf(layers(), extra).caps.find((c) => c.key === 'S|a')!;
    const corners = rectCorners(4, 3, 3, 2);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    expect(cap.end.halfW).toBeCloseTo((Math.max(...xs) - Math.min(...xs)) / 2, 6);
    expect(cap.end.halfH).toBeCloseTo((Math.max(...ys) - Math.min(...ys)) / 2, 6);
  });

  it('builds the prism from the extreme corners of the lower footprint', () => {
    const { frame } = frameOf(layers(), extra);
    const e = extremesOf(rectCorners(4, 3, 3, 2));
    // w differs from h, so the left and right corners are not at the same height.
    expect(e.left.y).not.toBeCloseTo(e.right.y, 2);
    const up = slotOffsetY(1, STEP);
    const lo = slotOffsetY(0, STEP);
    expectVerts(frame.columns['S|a|b'].points, [
      onPlane(e.top, up),
      onPlane(e.right, up),
      onPlane(e.right, lo),
      onPlane(e.bottom, lo),
      onPlane(e.left, lo),
      onPlane(e.left, up),
    ]);
  });

  it('puts the extreme corners on the end, ties going to the earlier corner', () => {
    const cap = modelOf(layers(), extra).caps.find((c) => c.key === 'S|a')!;
    const e = extremesOf(rectCorners(4, 3, 3, 2));
    expect(cap.end.top).toEqual(e.top);
    expect(cap.end.right).toEqual(e.right);
    expect(cap.end.bottom).toEqual(e.bottom);
    expect(cap.end.left).toEqual(e.left);
  });
});

describe('buildShaftModel footprint and deck rotation (Test M20, D-23)', () => {
  it('turns the footprint with the deck as rooms do, w staying along the deck grid x', () => {
    const rotated = (key: string, slot: number) => layer(key, slot, [stop('S', 'ladder', 4, 3)], { rotation: 90 });
    const model = modelOf([rotated('a', 0), rotated('b', 1)], { shaftSizes: { S: { w: 3, h: 2 } } });
    const { project: projectRotated } = buildProjection('iso', 0, UNIT, 90);
    const expected = rectCorners(4, 3, 3, 2, projectRotated);
    expect(model.caps[0].end.corners).toEqual(expected);
    // And it differs from the unrotated footprint, so the rotation is really applied.
    expect(expected).not.toEqual(rectCorners(4, 3, 3, 2));
  });
});

describe('buildShaftModel footprint never changes validation (Test M21, D-03, D-23)', () => {
  const sizes: (Record<string, unknown> | undefined)[] = [
    undefined,
    { S: { w: 1, h: 1 } },
    { S: { w: 3, h: 2 } },
    { S: { w: 20, h: 20 } },
    { S: { w: 0, h: 5 } },
  ];

  it.each(sizes.map((s, i) => [i, s] as const))('stops 1.0 apart stay drawable with size set %i', (_i, shaftSizes) => {
    const layers = [layer('a', 0, [stop('S', 'ladder', 2, 2)]), layer('b', 1, [stop('S', 'ladder', 3, 2)])];
    expect(modelOf(layers, { shaftSizes }).columns).toHaveLength(1);
  });

  it.each(sizes.map((s, i) => [i, s] as const))('stops 1.01 apart stay undrawable with size set %i', (_i, shaftSizes) => {
    const layers = [layer('a', 0, [stop('S', 'ladder', 2, 2)]), layer('b', 1, [stop('S', 'ladder', 3.01, 2)])];
    expect(modelOf(layers, { shaftSizes })).toEqual(EMPTY_SHAFT_MODEL);
  });

  it('counts the same columns for aligned stops with and without a size', () => {
    const layers = () => [
      layer('lo', -1, [stop('S')]),
      layer('a', 0, [stop('S')]),
      layer('hi', 1, [stop('S')]),
    ];
    expect(modelOf(layers(), { shaftSizes: { S: { w: 5, h: 5 } } }).columns).toHaveLength(modelOf(layers()).columns.length);
    expect(modelOf(layers(), { shaftSizes: { S: { w: 5, h: 5 } } }).caps.map((c) => c.key)).toEqual(
      modelOf(layers()).caps.map((c) => c.key),
    );
  });
});

describe('shaft depth split and cube shading (UAT 2026-11-29)', () => {
  const C = (on: number) => slotOffsetY(on, STEP);

  it('puts columns and caps under the active deck in the below part and the rest above it', () => {
    const layers = [layer('lo', -1, [stop('S')]), layer('a', 0, [stop('S')]), layer('hi', 1, [stop('S')])];
    const model = modelOf(layers);
    expect(model.columns.map((c) => [c.key, c.below])).toEqual(expect.arrayContaining([['S|lo|a', true], ['S|a|hi', false]]));
    expect(Object.fromEntries(model.caps.map((c) => [c.key, c.below]))).toEqual({ 'S|lo': true, 'S|a': false, 'S|hi': false });
  });

  it('keeps a column that passes through the active deck above it', () => {
    const model = modelOf([layer('lo', -1, [stop('S')]), layer('a', 0, []), layer('hi', 1, [stop('S')])]);
    expect(model.columns.map((c) => [c.key, c.below])).toEqual([['S|lo|hi', false]]);
  });

  it('builds the left, right and top faces from the lower footprint corners on each plane', () => {
    const { frame } = frameOf([layer('a', 0, [stop('S')]), layer('b', 1, [stop('S')])]);
    const f = frame.columns['S|a|b'];
    expectVerts(f.faces.left, [onPlane(EDGE.left, C(1)), onPlane(EDGE.bottom, C(1)), onPlane(EDGE.bottom, C(0)), onPlane(EDGE.left, C(0))]);
    expectVerts(f.faces.right, [onPlane(EDGE.bottom, C(1)), onPlane(EDGE.right, C(1)), onPlane(EDGE.right, C(0)), onPlane(EDGE.bottom, C(0))]);
    expectVerts(f.faces.top, [onPlane(EDGE.top, C(1)), onPlane(EDGE.right, C(1)), onPlane(EDGE.bottom, C(1)), onPlane(EDGE.left, C(1))]);
    expect(f.edges).toMatch(/^M/);
    expect(f.backEdges).toMatch(/^M/);
    // Every shading opacity follows the column's own multiplier (full here).
    expect(f.litOpacity / SHAFT_LIT_OPACITY).toBeCloseTo(f.fillOpacity / SHAFT_COLUMN_OPACITY, 9);
    expect(f.shadeOpacity / SHAFT_SHADE_OPACITY).toBeCloseTo(f.fillOpacity / SHAFT_COLUMN_OPACITY, 9);
  });

  it('gives a clip column going up no top face and a flat top edge', () => {
    const layers = [layer('lo', -1, [stop('S')]), layer('a', 0, [stop('S')]), layer('hi', 1, [])];
    const { frame } = frameOf(layers, { continuations: [{ shaft: 'S', direction: 'up' }] });
    const clip = frame.columns['S|a|hi|clip'];
    expect(clip.faces.top).toBeNull();
    expect(clip.topOpacity).toBe(0);
    expect(clip.faces.left).not.toBeNull();
  });
});
