/**
 * ShaftStubLayer: the stub content and one DOM label per stub (Phase 40 plan 11; VIEW-06, D-11, UI-SPEC Shafts).
 * WebGL does not exist in jsdom, so useThree and useFrame are mocked (a real PerspectiveCamera, the captured frame
 * callback run by hand) and drei Html renders its children inline, as in the room label layer suite.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import * as THREE from 'three';

const state = {
  camera: new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100),
  size: { width: 800, height: 600 },
  viewport: { dpr: 1 },
  invalidate: () => {},
};
let frame: (() => void) | null = null;

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
  useFrame: (cb: () => void) => {
    frame = cb;
  },
}));
vi.mock('@react-three/drei', () => ({
  Html: ({ children }: { children?: ReactNode }) => <div data-testid="html">{children}</div>,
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
  frame = null;
});

function input(extra: Partial<ShaftSourceInput> = {}): ShaftSourceInput {
  const stop = (shaft: string, x: number, y: number, room?: string) => ({ shaft, icon: 'ladder', position: { x, y }, ...(room ? { room } : {}) });
  return {
    activeDeckId: 'a',
    decks: [
      { id: 'a', level: 1, poi: [stop('S1', 5, 5, 'a1'), stop('S2', 5, 5.2, 'a2')] },
      { id: 'b', level: 2, poi: [stop('S1', 5, 5), stop('S2', 5, 5.2)] },
    ],
    continuations: [],
    deckNames: { a: 'Deck A', b: 'Deck B - Main <b>x</b>' },
    ...extra,
  };
}

async function mount(props: Partial<Parameters<typeof ShaftStubLayer>[0]> = {}) {
  const cam = state.camera;
  cam.position.set(0, 8, 0.01);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.updateMatrixWorld(true);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () =>
    root.render(
      <ShaftStubLayer
        input={input()}
        viewer="gm"
        roomVisibility={{}}
        centre={{ cx: 5, cy: 5 }}
        floorY={0}
        root={{ current: group }}
        {...props}
      />,
    ),
  );
  return container;
}

const labelEls = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-shaft-label]')];

describe('ShaftStubLayer labels', () => {
  it('writes one label per stub with its title, as inert text', async () => {
    const c = await mount();
    const els = labelEls(c);
    expect(els.map((e) => e.dataset.shaftLabel)).toEqual(['S1|up', 'S2|up']);
    // The name is cut at the first ' - ', so the markup after it never reaches the label.
    expect(els[0].textContent).toBe('DECK B');
    expect(els[0].getAttribute('title')).toBe('Jump to Deck B - Main <b>x</b>');
    expect(els[0].querySelector('b')).toBeNull();
  });

  it('draws nothing for a viewer with no stub', async () => {
    const c = await mount({ viewer: 'player', roomVisibility: { a1: false, a2: false } });
    expect(labelEls(c)).toEqual([]);
  });

  it('hides an overlapping label each frame so two stubs never share a spot (Phase 39 rule)', async () => {
    const c = await mount();
    expect(frame).toBeTruthy();
    await act(async () => frame!());
    const shown = labelEls(c).filter((e) => e.style.display === 'block');
    expect(shown).toHaveLength(1);
    expect(shown[0].dataset.shaftLabel).toBe('S1|up');
  });

  it('shows both labels when the stubs are far apart on screen', async () => {
    const far = input({
      decks: [
        { id: 'a', level: 1, poi: [{ shaft: 'S1', icon: 'ladder', position: { x: 2, y: 5 }, room: 'a1' }, { shaft: 'S2', icon: 'ladder', position: { x: 8, y: 5 }, room: 'a2' }] },
        { id: 'b', level: 2, poi: [{ shaft: 'S1', icon: 'ladder', position: { x: 2, y: 5 } }, { shaft: 'S2', icon: 'ladder', position: { x: 8, y: 5 } }] },
      ],
    });
    const c = await mount({ input: far });
    await act(async () => frame!());
    expect(labelEls(c).filter((e) => e.style.display === 'block')).toHaveLength(2);
  });

  it('dims a GM label for a stub in a hidden room to 0.22', async () => {
    const c = await mount({ roomVisibility: { a1: false } });
    const first = labelEls(c).find((e) => e.dataset.shaftLabel === 'S1|up')!;
    expect(first.style.opacity).toBe('0.22');
  });
});
