/**
 * TokenInitialLayer: DOM initial letters on imageless discs (Phase 40 plan 10, D-06, T-40-33). WebGL does not exist in
 * jsdom, so useThree and useFrame are mocked (a real orthographic camera, the captured frame callback run by hand)
 * and drei Html renders its children inline.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import * as THREE from 'three';
import type { TokenData } from '@/types/encounterMap';

const state = {
  camera: new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100),
  size: { width: 800, height: 600 },
  invalidate: vi.fn(),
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

import type { Centre } from '../../scene/contract';
import { TokenInitialLayer } from '../TokenInitialLayer';
import type { TokenEntry } from '../tokenVisibility';

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  frame = null;
});

const CENTRE = { cx: 0, cy: 0 } as Centre;

function entry(id: string, name: unknown, x: number, y: number): TokenEntry {
  const token = { type: 'npc', x, y, name, status: [], image_url: '', room_id: '' } as unknown as TokenData;
  return { id, token, dim: 1 };
}

function pointCamera(zoom: number) {
  const cam = state.camera;
  cam.zoom = zoom;
  cam.position.set(0, 20, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

async function mount(entries: TokenEntry[], alphas?: Map<string, number>) {
  const group = new THREE.Group();
  group.updateMatrixWorld(true);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () =>
    root.render(
      <TokenInitialLayer
        root={{ current: group }}
        entries={entries}
        centre={CENTRE}
        floorY={0}
        alphasRef={alphas ? { current: alphas } : undefined}
      />,
    ),
  );
  return container;
}

const letterEl = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-token-initial="${id}"]`);

describe('TokenInitialLayer', () => {
  it('shows the upper-cased first letter of the trimmed name when the disc is at least 24 px across', async () => {
    pointCamera(1);
    const c = await mount([entry('a', '  ash', 0, 0)]);
    frame!();
    const el = letterEl(c, 'a')!;
    expect(el.textContent).toBe('A');
    expect(el.style.display).toBe('block');
    expect(el.style.transform).toContain('translate(');
  });

  it('hides the letter while the disc is under 24 px and shows it once zoomed in', async () => {
    pointCamera(0.5);
    const c = await mount([entry('a', 'Ash', 0, 0)]);
    frame!();
    expect(letterEl(c, 'a')!.style.display).toBe('none');
    pointCamera(1);
    frame!();
    expect(letterEl(c, 'a')!.style.display).toBe('block');
  });

  it('gives an empty or non-string name no label at all, and keeps markup in a name as one text character', async () => {
    pointCamera(1);
    const c = await mount([entry('e', '   ', 0, 0), entry('n', 42, 1, 0), entry('m', '<img src=x>', 2, 0)]);
    frame!();
    expect(letterEl(c, 'e')).toBeNull();
    expect(letterEl(c, 'n')).toBeNull();
    const m = letterEl(c, 'm')!;
    expect(m.textContent).toBe('<');
    expect(m.querySelector('img')).toBeNull();
  });

  it('follows the disc alpha: the opacity is the alpha and a fully faded disc hides its letter', async () => {
    pointCamera(1);
    const alphas = new Map([['a', 0.22], ['b', 0]]);
    const c = await mount([entry('a', 'Ash', 0, 0), entry('b', 'Bo', 1, 0), entry('c', 'Cy', 2, 0)], alphas);
    frame!();
    expect(letterEl(c, 'a')!.style.opacity).toBe('0.22');
    expect(letterEl(c, 'b')!.style.display).toBe('none');
    expect(letterEl(c, 'c')!.style.opacity).toBe('1');
  });

  it('makes no mesh and no canvas element: the letters are plain divs in the Html layer', async () => {
    pointCamera(1);
    const c = await mount([entry('a', 'Ash', 0, 0)]);
    expect(c.querySelector('canvas')).toBeNull();
    expect(letterEl(c, 'a')!.tagName).toBe('DIV');
    expect(letterEl(c, 'a')!.style.pointerEvents).toBe('none');
    expect(letterEl(c, 'a')!.style.fontWeight).toBe('700');
  });
});
