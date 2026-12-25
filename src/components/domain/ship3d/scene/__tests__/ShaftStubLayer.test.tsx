/**
 * ShaftStubLayer: the shaft column content of the active deck (Phase 40 plan 11; VIEW-06, D-11, UI-SPEC Shafts).
 * WebGL does not exist in jsdom, so useThree is mocked and the R3F `<primitive>` tag is only inspected as an element.
 * There are no text labels (UAT 2026-12-10): the layer mounts the column group and nothing else.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const state = { invalidate: () => {} };

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
}));

import { ShaftStubLayer } from '../ShaftStubLayer';
import type { ShaftSourceInput } from '../shaftInput';

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom does not know the R3F <primitive> tag; the warning is not what these tests are about.
  const error = console.error;
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (args.some((a) => typeof a === 'string' && a.includes('primitive'))) return;
    error(...args);
  });
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

function input(extra: Partial<ShaftSourceInput> = {}): ShaftSourceInput {
  const stop = (shaft: string, x: number, y: number, room?: string) => ({ shaft, icon: 'ladder', position: { x, y }, ...(room ? { room } : {}) });
  return {
    activeDeckId: 'a',
    decks: [
      { id: 'a', level: 1, poi: [stop('S1', 5, 5, 'a1'), stop('S2', 8, 5, 'a2')] },
      { id: 'b', level: 2, poi: [stop('S1', 5, 5), stop('S2', 8, 5)] },
    ],
    continuations: [],
    ...extra,
  };
}

async function mount(props: Partial<Parameters<typeof ShaftStubLayer>[0]> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () =>
    root.render(<ShaftStubLayer input={input()} viewer="gm" roomVisibility={{}} centre={{ cx: 5, cy: 5 }} floorY={0} {...props} />),
  );
  return container;
}

describe('ShaftStubLayer', () => {
  it('mounts the column group for a GM with stubs, and draws no text label', async () => {
    const c = await mount();
    expect(c.querySelector('primitive')).not.toBeNull();
    expect(c.querySelector('[data-shaft-label]')).toBeNull();
    expect(c.textContent).toBe('');
  });

  it('draws nothing for a player whose stops are all in unrevealed rooms', async () => {
    const c = await mount({ viewer: 'player', roomVisibility: { a1: false, a2: false } });
    expect(c.querySelector('primitive')).toBeNull();
  });

  it('draws nothing when the deck has no stub', async () => {
    const c = await mount({ input: input({ decks: [{ id: 'a', level: 1, poi: [] }] }) });
    expect(c.querySelector('primitive')).toBeNull();
  });

  it('still draws a GM stub for a hidden room (dimmed in the content, not removed)', async () => {
    const c = await mount({ roomVisibility: { a1: false } });
    expect(c.querySelector('primitive')).not.toBeNull();
  });
});
