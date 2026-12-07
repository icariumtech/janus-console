/**
 * RoomLabelLayer: one imperative DOM layer for every room label (Phase 39 plan 14, VIEW-05, VIEW-08, D-R5,
 * T-39-30). WebGL does not exist in jsdom, so useThree and useFrame are mocked (a real PerspectiveCamera, the
 * captured frame callback run by hand) and drei Html renders its children inline.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ReactNode } from 'react';
import * as THREE from 'three';

const state = {
  camera: new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100),
  size: { width: 800, height: 600 },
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

import { RoomLabelLayer } from '../RoomLabelLayer';
import type { LabelAnchor } from '../labelAnchors';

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

const label = (id: string, text: string, position: [number, number, number], ghost = false): LabelAnchor => ({
  id,
  text,
  position,
  ghost,
});

async function mount(labels: LabelAnchor[]) {
  const cam = state.camera;
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.updateMatrixWorld(true);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<RoomLabelLayer root={{ current: group }} labels={labels} />));
  return container;
}

const labelEl = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-room-label="${id}"]`)!;

describe('RoomLabelLayer frame updates', () => {
  it('positions every label by transform and hides the overlapping one, without changing the element count', async () => {
    const c = await mount([
      label('top', 'ALPHA', [0, 0.5, 0]),
      label('under', 'BRAVO', [0, 0.49, 0]),
      label('apart', 'CHARLIE', [3, -2, 0]),
    ]);
    const before = c.querySelectorAll('[data-room-label]').length;
    expect(frame).not.toBeNull();
    frame!();
    expect(c.querySelectorAll('[data-room-label]').length).toBe(before);
    expect(labelEl(c, 'top').style.display).toBe('block');
    expect(labelEl(c, 'top').style.transform).toContain('translate(');
    expect(labelEl(c, 'under').style.display).toBe('none');
    expect(labelEl(c, 'apart').style.display).toBe('block');
    frame!();
    expect(c.querySelectorAll('[data-room-label]').length).toBe(before);
    expect(before).toBe(3);
  });

  it('hides a label behind the camera or outside the viewport', async () => {
    const c = await mount([
      label('behind', 'BEHIND', [0, 0, 20]),
      label('outside', 'OUTSIDE', [60, 0, 0]),
      label('ok', 'OK', [0, 0, 0]),
    ]);
    frame!();
    expect(labelEl(c, 'behind').style.display).toBe('none');
    expect(labelEl(c, 'outside').style.display).toBe('none');
    expect(labelEl(c, 'ok').style.display).toBe('block');
  });
});

describe('RoomLabelLayer style', () => {
  it('uses 12px uppercase Cascadia Code with 1px spacing in #7ab8b8, ghosts at 0.22', async () => {
    const c = await mount([label('a', 'Bridge', [0, 0, 0]), label('g', 'Hidden', [3, 0, 0], true)]);
    const a = labelEl(c, 'a');
    expect(a.style.fontSize).toBe('12px');
    expect(a.style.textTransform).toBe('uppercase');
    expect(a.style.letterSpacing).toBe('1px');
    expect(a.style.color).toBe('rgb(122, 184, 184)');
    expect(a.style.fontFamily).toContain('Cascadia Code');
    expect(a.style.opacity).not.toBe('0.22');
    expect(labelEl(c, 'g').style.opacity).toBe('0.22');
  });
});

describe('RoomLabelLayer text safety', () => {
  it('renders a markup room name as inert text', async () => {
    const name = '<img src=x onerror=alert(1)>';
    const c = await mount([label('x', name, [0, 0, 0])]);
    expect(c.querySelector('img')).toBeNull();
    expect(labelEl(c, 'x').textContent).toBe(name);
  });
});
