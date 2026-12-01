import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type { DeckStackInput, GhostDeck, GhostPoi, GridEncounterMapData, PoiData } from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';
import { buildShaftModel, shaftFrame } from '../geometry/shaftGeometry';

// Phase 36 plan 36-08: shafts ride the stack (D-14). During the iso deck-switch slide every shaft
// node is written from the SAME eased progress as the layer wrappers (one proxy tween on the one
// `deck-stack-slide` timeline); every cut and settle writes the rest frame at once; React never
// writes a shaft node's geometry after mount. Timelines only move through progress(x, false), so
// the callbacks fire: the ticker is removed, as in the 35-09 stackMotion tests.

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };
const UNIT = 30;
const LEVEL: Record<string, number> = { a: 1, b: 2, c: 3, d1: 1, d2: 2, d3: 3, d4: 4, d5: 5, d6: 6 };

interface ShaftSpec {
  id: string;
  icon?: 'ladder' | 'elevator';
  /** Grid position of the stop on each deck that has one. */
  stops: Record<string, [number, number]>;
}

interface Props {
  active: string;
  ghosts: string[];
  shafts: ShaftSpec[];
  view?: ViewOrientation;
  locationKey?: string;
  roomVisibility?: Record<string, boolean>;
}

const room = (id: string) => ({ id, rects: [{ x: 0, y: 0, w: 8, h: 8 }] });

const ghostPois = (deckId: string, shafts: ShaftSpec[]): GhostPoi[] =>
  shafts
    .filter((s) => s.stops[deckId])
    .map((s) => ({ shaft: s.id, icon: s.icon ?? 'ladder', position: { x: s.stops[deckId][0], y: s.stops[deckId][1] } }));

const activePois = (deckId: string, shafts: ShaftSpec[]): PoiData[] =>
  shafts
    .filter((s) => s.stops[deckId])
    .map((s) => ({
      id: `${deckId}_${s.id}`,
      type: 'item',
      room: `${deckId}_r`,
      position: { x: s.stops[deckId][0], y: s.stops[deckId][1] },
      name: s.id,
      icon: s.icon ?? 'ladder',
      shaft: s.id,
    }));

const mapFor = (p: Props): GridEncounterMapData => ({
  name: `Deck ${p.active}`,
  deck_id: p.active,
  unit_size: UNIT,
  rooms: [{ ...room(`${p.active}_r`), name: `Room ${p.active}_r` }],
  poi: activePois(p.active, p.shafts),
});

const stackOf = (p: Props): DeckStackInput => ({
  activeDeckId: p.active,
  activeLevel: LEVEL[p.active],
  decks: p.ghosts.map(
    (id): GhostDeck => ({ id, level: LEVEL[id], rotation: 0, unit_size: UNIT, rooms: [room(`${id}_r`)], poi: ghostPois(id, p.shafts) }),
  ),
});

let mounted: { root: Root; container: HTMLDivElement }[] = [];
const originalMatchMedia = window.matchMedia;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  gsap.ticker.remove(gsap.updateRoot);
});

afterAll(() => {
  gsap.ticker.add(gsap.updateRoot);
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  gsap.globalTimeline.clear();
  window.matchMedia = originalMatchMedia;
});

function reduceMotion() {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function element(p: Props) {
  return (
    <EncounterMapRenderer
      mapData={mapFor(p)}
      currentLevel={LEVEL[p.active]}
      totalLevels={6}
      viewOrientation={p.view ?? ISO}
      locationKey={p.locationKey ?? 'ship'}
      deckStack={stackOf(p)}
      roomVisibility={p.roomVisibility}
    />
  );
}

async function mount(props: Props) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(element(props)));
  return {
    c: container,
    async render(next: Props) {
      await act(async () => root.render(element(next)));
    },
  };
}

const slide = () => gsap.getById('deck-stack-slide') as gsap.core.Timeline | undefined;
const at = (progress: number) =>
  act(async () => {
    slide()!.progress(progress, false);
  });
const finishSlide = () =>
  act(async () => {
    slide()?.progress(1, false);
  });

const wrapper = (c: HTMLElement, id: string) => c.querySelector(`[data-stack-layer="${id}"]`)!;
const yOf = (el: Element) => Number(gsap.getProperty(el, 'y'));
const opacityOf = (el: Element) => Number(gsap.getProperty(el, 'opacity'));

/** Every shaft node's written attributes, in DOM order. */
function snapshot(c: HTMLElement) {
  const nodes = Array.from(c.querySelectorAll('[data-shaft-layer] polygon'));
  return nodes.map((n) => ({
    id: n.getAttribute('data-shaft-column') ?? n.getAttribute('data-shaft-cap-solid') ?? n.getAttribute('data-shaft-cap-outline') ?? '',
    points: n.getAttribute('points'),
    fill: n.getAttribute('fill-opacity'),
    stroke: n.getAttribute('stroke-opacity'),
  }));
}

const numbers = (points: string | null) => (points ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
const column = (c: HTMLElement, key: string) => c.querySelector(`[data-shaft-column="${key}"]`);
const fillOf = (c: HTMLElement, key: string) => Number(column(c, key)?.getAttribute('fill-opacity'));

function expectNoNaN(c: HTMLElement) {
  for (const node of Array.from(c.querySelectorAll('[data-shaft-layer] polygon'))) {
    for (const attr of ['points', 'fill-opacity', 'stroke-opacity']) {
      expect(node.getAttribute(attr) ?? '').not.toMatch(/NaN|Infinity/);
    }
  }
}

/**
 * The frame the shaft model gives for the LIVE wrapper values of the given layers: the
 * independent expectation of what the timeline must have written (fade 1: no layer enters or leaves).
 */
function frameFromWrappers(c: HTMLElement, p: Props, slots: Record<string, number>) {
  const layers = Object.entries(slots).map(([key, slot]) => ({
    key,
    slot,
    level: LEVEL[key],
    unitSize: UNIT,
    rotation: 0,
    exiting: false,
    stops: ghostPois(key, p.shafts),
  }));
  const model = buildShaftModel({ layers, projection: 'iso', rotationOffset: 0, isGM: false });
  const values = Object.fromEntries(
    Object.keys(slots).map((key) => [key, { y: yOf(wrapper(c, key)), opacity: opacityOf(wrapper(c, key)), fade: 1 }]),
  );
  return shaftFrame(model, values);
}

function expectColumnMatches(c: HTMLElement, key: string, frame: ReturnType<typeof frameFromWrappers>) {
  const expected = numbers(frame.columns[key].points);
  const actual = numbers(column(c, key)?.getAttribute('points') ?? null);
  expect(actual).toHaveLength(expected.length);
  actual.forEach((n, i) => expect(Math.abs(n - expected[i])).toBeLessThan(1e-2));
  expect(Math.abs(fillOf(c, key) - frame.columns[key].fillOpacity)).toBeLessThan(1e-2);
}

const LADDER: ShaftSpec = { id: 'S', stops: { a: [2, 2], b: [2, 2] } };
const A: Props = { active: 'a', ghosts: ['b', 'c'], shafts: [LADDER] };
const B: Props = { active: 'b', ghosts: ['a', 'c'], shafts: [LADDER] };
const C: Props = { active: 'c', ghosts: ['a', 'b'], shafts: [LADDER] };

describe('shaft motion (36-08, D-14)', () => {
  it('Test A1: the column rides the stack, at progress 0, 0.5 and 1, and settles to a fresh mount', async () => {
    const m = await mount(A);
    await m.render(B);
    expect(slide()).toBeDefined();
    const slots = { a: -1, b: 0, c: 1 };

    await at(0);
    expectColumnMatches(m.c, 'S|a|b', frameFromWrappers(m.c, B, slots));
    const start = numbers(column(m.c, 'S|a|b')!.getAttribute('points'));
    await at(0.5);
    expectColumnMatches(m.c, 'S|a|b', frameFromWrappers(m.c, B, slots));
    // Progress 0.5 is genuinely mid-slide: the column is neither where it started nor where it ends.
    const mid = numbers(column(m.c, 'S|a|b')!.getAttribute('points'));
    expect(mid).not.toEqual(start);

    await finishSlide();
    expectColumnMatches(m.c, 'S|a|b', frameFromWrappers(m.c, B, slots));
    const fresh = await mount(B);
    expect(snapshot(m.c)).toEqual(snapshot(fresh.c));
  });

  it('Test A2: emphasis cross-fades with the live layer opacities', async () => {
    const shafts: ShaftSpec[] = [LADDER, { id: 'T', stops: { b: [5, 5], c: [5, 5] } }];
    const m = await mount({ ...A, shafts });
    expect(fillOf(m.c, 'T|b|c')).toBeCloseTo(0.15, 6);

    await m.render({ ...B, shafts });
    await at(0.5);
    const mid = fillOf(m.c, 'T|b|c');
    expect(mid).toBeGreaterThan(0.15);
    expect(mid).toBeLessThan(0.3);

    await finishSlide();
    expect(fillOf(m.c, 'T|b|c')).toBeCloseTo(0.3, 6);
  });

  it('Test A3: a shaft end on an entering layer fades in, on a leaving layer fades out, and the leaving one unmounts', async () => {
    const shafts: ShaftSpec[] = [
      { id: 'IN', stops: { d5: [3, 3], d6: [3, 3] } },
      { id: 'OUT', stops: { d1: [4, 4], d2: [4, 4] } },
    ];
    const from: Props = { active: 'd3', ghosts: ['d1', 'd2', 'd4', 'd5'], shafts };
    const to: Props = { active: 'd4', ghosts: ['d2', 'd3', 'd5', 'd6'], shafts };
    const m = await mount(from);
    expect(column(m.c, 'IN|d5|d6')).toBeNull();
    const outRest = fillOf(m.c, 'OUT|d1|d2');
    expect(outRest).toBeCloseTo(0.15, 6);

    await m.render(to);
    expect(slide()).toBeDefined();
    const fresh = await mount(to);
    const inRest = fillOf(fresh.c, 'IN|d5|d6');
    expect(inRest).toBeCloseTo(0.15, 6);

    await at(0);
    expect(fillOf(m.c, 'IN|d5|d6')).toBe(0);
    expect(fillOf(m.c, 'OUT|d1|d2')).toBeCloseTo(outRest, 6);

    await at(0.5);
    expect(fillOf(m.c, 'IN|d5|d6')).toBeGreaterThan(0);
    expect(fillOf(m.c, 'IN|d5|d6')).toBeLessThan(inRest);
    expect(fillOf(m.c, 'OUT|d1|d2')).toBeGreaterThan(0);
    expect(fillOf(m.c, 'OUT|d1|d2')).toBeLessThan(outRest);

    await at(0.99);
    expect(fillOf(m.c, 'OUT|d1|d2')).toBeLessThan(0.01);
    await finishSlide();
    expect(fillOf(m.c, 'IN|d5|d6')).toBeCloseTo(inRest, 6);
    const keys = Array.from(m.c.querySelectorAll('[data-shaft-column]')).map((n) => n.getAttribute('data-shaft-column')!);
    expect(keys.some((k) => k.split('|').includes('d1'))).toBe(false);
  });

  it('Test A4: the first frame is the old rest geometry, not the final one (no flash)', async () => {
    const m = await mount(A);
    const before = snapshot(m.c);
    await m.render(B);
    expect(slide()).toBeDefined();
    // Before any progress call: still the geometry the slide starts from.
    const first = snapshot(m.c);
    expect(first.map((n) => n.points)).toEqual(before.map((n) => n.points));
    expect(first.map((n) => n.fill)).toEqual(before.map((n) => n.fill));

    await finishSlide();
    expect(snapshot(m.c).map((n) => n.points)).not.toEqual(before.map((n) => n.points));
  });

  it('Test A5: reduced motion cuts: no timeline and the final rest geometry at once', async () => {
    reduceMotion();
    const m = await mount(A);
    await m.render(B);
    expect(slide()).toBeUndefined();
    const fresh = await mount(B);
    expect(snapshot(m.c)).toEqual(snapshot(fresh.c));
    expect(snapshot(fresh.c).length).toBeGreaterThan(0);
  });

  it('Test A6: a rapid second switch replans from the live values and settles on a fresh mount of the last deck', async () => {
    const m = await mount(A);
    await m.render(B);
    await at(0.4);
    await m.render(C);
    expectNoNaN(m.c);
    await at(0.5);
    expectNoNaN(m.c);
    await finishSlide();
    expectNoNaN(m.c);
    expect(slide()).toBeUndefined();
    const fresh = await mount(C);
    expect(snapshot(m.c)).toEqual(snapshot(fresh.c));
  });

  it('Test A7: a re-render in the middle of a slide leaves the written frame untouched (single writer)', async () => {
    const m = await mount(A);
    const rest = snapshot(m.c);
    await m.render(B);
    await at(0.5);
    const mid = snapshot(m.c);
    // The mid-slide frame is a real intermediate frame: neither where the slide started nor where it ends.
    const fresh = await mount(B);
    expect(mid.map((n) => n.points)).not.toEqual(rest.map((n) => n.points));
    expect(mid.map((n) => n.points)).not.toEqual(snapshot(fresh.c).map((n) => n.points));

    await m.render({ ...B, roomVisibility: { unrelated_room: false } });
    expect(slide()).toBeDefined();
    expect(snapshot(m.c)).toEqual(mid);
  });

  it('Test A8: top-down unmounts every shaft node, iso mounts the rest frame, a location change does not slide', async () => {
    const m = await mount(A);
    expect(m.c.querySelector('[data-shaft-layer]')).not.toBeNull();

    await m.render({ ...A, view: TOP_DOWN });
    expect(m.c.querySelector('[data-shaft-layer]')).toBeNull();
    expect(m.c.querySelectorAll('[data-shaft-column]')).toHaveLength(0);

    await m.render(A);
    expect(slide()).toBeUndefined();
    const fresh = await mount(A);
    expect(snapshot(m.c)).toEqual(snapshot(fresh.c));

    await m.render({ ...B, locationKey: 'other-ship' });
    expect(slide()).toBeUndefined();
    const freshOther = await mount({ ...B, locationKey: 'other-ship' });
    expect(snapshot(m.c)).toEqual(snapshot(freshOther.c));
  });

  it('Test A9: one 0.7 s timeline carries the layers and the shafts', async () => {
    const m = await mount(A);
    await m.render(B);
    const timelines = gsap.globalTimeline.getChildren(false, false, true);
    expect(timelines).toHaveLength(1);
    expect(slide()).toBe(timelines[0]);
    expect(slide()!.duration()).toBeCloseTo(0.7, 5);
    // The shafts move with it: a progress step changes the written frame.
    const start = snapshot(m.c).map((n) => n.points);
    await at(0.5);
    expect(snapshot(m.c).map((n) => n.points)).not.toEqual(start);
  });
});
