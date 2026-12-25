/**
 * useDeckFade (Phase 40 plan 12, D-09, D-10, D-13, RESEARCH Pitfalls 6 and 8): the previous-deck snapshot and the
 * two-deck fade state. The snapshot is the viewer's own previous render, so the outgoing deck keeps its own tokens
 * and props although the wire carries only the new deck's.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { deckCount, type DeckFade } from '../deckCrossfade';
import { useDeckFade, type DeckSnapshot } from '../useDeckFade';

type Result = ReturnType<typeof useDeckFade>;
let mounted: { root: Root; container: HTMLDivElement }[] = [];
let result: Result | null = null;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  result = null;
});

const snap = (deckId: string, extra: Partial<DeckSnapshot> = {}): DeckSnapshot =>
  ({
    deckId,
    mapIdentity: 'base_alpha',
    model: { key: `model-${deckId}` },
    rooms: [],
    overlay: null,
    tokens: { [`t-${deckId}`]: { x: 1, y: 1 } },
    ventsVisible: false,
    roomVisibility: {},
    doorStatus: {},
    ...extra,
  }) as unknown as DeckSnapshot;

function Harness(props: { snapshot: DeckSnapshot; reducedMotion?: boolean }) {
  result = useDeckFade({ deckId: props.snapshot.deckId, snapshot: props.snapshot, reducedMotion: props.reducedMotion ?? false });
  return null;
}

async function mount(first: DeckSnapshot, reducedMotion = false) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const render = (snapshot: DeckSnapshot, reduced = reducedMotion) => act(async () => root.render(<Harness snapshot={snapshot} reducedMotion={reduced} />));
  await render(first);
  return { render };
}

const count = (fade: DeckFade | null) => (fade ? deckCount(fade) : 1);

describe('useDeckFade (Tests 1 to 6)', () => {
  it('Test 1: the first render has no outgoing deck and no fade', async () => {
    await mount(snap('main'));
    expect(result?.outgoing).toBeNull();
    expect(result?.fade).toBeNull();
  });

  it('Test 2: a deck change hands over the previous render snapshot and starts a two-deck fade', async () => {
    const a = snap('main');
    const b = snap('deck_up');
    const { render } = await mount(a);
    await render(b);
    expect(result?.outgoing).toBe(a);
    expect(result?.outgoing?.tokens).toEqual({ 't-main': { x: 1, y: 1 } });
    expect(result?.fade?.current).toBe('deck_up');
    expect(result?.fade?.outgoing).toBe('main');
    expect(result?.fade?.fade).not.toBeNull();
    expect(count(result?.fade ?? null)).toBe(2);
  });

  it('Test 3: changed content on the same deck refreshes the stored snapshot and never starts a fade', async () => {
    const a1 = snap('main');
    const a2 = snap('main', { tokens: { moved: { x: 4, y: 4 } } as never, ventsVisible: true });
    const b = snap('deck_up');
    const { render } = await mount(a1);
    await render(a2);
    expect(result?.outgoing).toBeNull();
    expect(result?.fade).toBeNull();
    await render(b);
    expect(result?.outgoing).toBe(a2);
    expect(result?.outgoing?.ventsVisible).toBe(true);
  });

  it('Test 4: a switch during a fade keeps the deck that was fading in as the outgoing one and never exceeds two decks', async () => {
    const a = snap('main');
    const b = snap('deck_up');
    const c = snap('deck_down');
    const { render } = await mount(a);
    await render(b);
    const firstStart = result?.fade?.fade?.startMs;
    await render(c);
    expect(result?.outgoing).toBe(b);
    expect(result?.fade?.current).toBe('deck_down');
    expect(result?.fade?.outgoing).toBe('deck_up');
    expect(count(result?.fade ?? null)).toBe(2);
    expect(result?.fade?.fade?.startMs).toBeGreaterThanOrEqual(firstStart ?? 0);
  });

  it('Test 5: reduced motion cuts: no outgoing deck and no fade', async () => {
    const { render } = await mount(snap('main'), true);
    await render(snap('deck_up'), true);
    expect(result?.outgoing).toBeNull();
    expect(result?.fade).toBeNull();
  });

  it('Test 6: onDone clears the outgoing deck and the fade', async () => {
    const { render } = await mount(snap('main'));
    await render(snap('deck_up'));
    const start = result?.fade?.fade?.startMs;
    await act(async () => result?.onDone(start));
    expect(result?.outgoing).toBeNull();
    expect(result?.fade).toBeNull();
  });

  it('a done notice for an older fade never clears a newer one', async () => {
    const { render } = await mount(snap('main'));
    await render(snap('deck_up'));
    await render(snap('deck_down'));
    await act(async () => result?.onDone(-1));
    expect(result?.fade?.current).toBe('deck_down');
  });

  it('a change of location is a cut, not a crossfade of one ship into another', async () => {
    const { render } = await mount(snap('main'));
    await render(snap('deck_a', { mapIdentity: 'cronus' }));
    expect(result?.outgoing).toBeNull();
    expect(result?.fade).toBeNull();
  });
});
