/**
 * TokenPlacementLayer (Phase 40 plan 10, D-04, D-16, D-20; T-40-32, T-40-34). WebGL does not exist in jsdom, so
 * useThree is mocked with a real perspective camera and a real canvas element; the ground raycast, the snap and the
 * drop rules (plan 03) are real. The token content handle is a recording stub.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as THREE from 'three';
import type { GridRoom, TokenData, TokenState } from '@/types/encounterMap';

const state: {
  gl: { domElement: HTMLCanvasElement };
  camera: THREE.PerspectiveCamera;
  size: { width: number; height: number };
  invalidate: () => void;
} = {
  gl: { domElement: document.createElement('canvas') },
  camera: new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 200),
  size: { width: 800, height: 600 },
  invalidate: vi.fn(),
};

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
}));

import { ROOM_T, type Centre } from '../../scene/contract';
import { projectToScreen } from '../../ui/ScenePicker';
import { TokenPlacementLayer, type TokenPlacementLayerProps } from '../TokenPlacementLayer';

const CENTRE: Centre = { cx: 0, cy: 0 } as Centre;
const ROOMS: GridRoom[] = [{ id: 'r1', name: 'Room One', rects: [{ x: -3, y: -3, w: 6, h: 6 }] } as GridRoom];

function token(type: TokenData['type'], x: number, y: number): TokenData {
  return { type, x, y, name: type, status: [], image_url: '', room_id: '' };
}

const TOKENS: TokenState = { blocker: token('creature', 2, 1) };
const ARMED = { type: 'npc', name: 'Guard', imageUrl: '/token.png' } as const;

let mounted: { root: Root }[] = [];
let handle: { setDragPreview: ReturnType<typeof vi.fn>; setPlacementPreview: ReturnType<typeof vi.fn>; clearPreview: ReturnType<typeof vi.fn> };

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  handle = { setDragPreview: vi.fn(), setPlacementPreview: vi.fn(), clearPreview: vi.fn() };
  const cam = state.camera;
  cam.position.set(0, 20, 5);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
});

afterEach(async () => {
  for (const { root } of mounted) await act(async () => root.unmount());
  mounted = [];
});

/** Screen point of a grid cell centre on the slab plane (the root group is the identity, the centre is 0,0). */
function cellScreen(x: number, y: number) {
  const s = projectToScreen(new THREE.Vector3(x + 0.5, ROOM_T, y + 0.5), state.camera, state.size);
  if (!s) throw new Error(`cell ${x},${y} is off screen`);
  return s;
}

function fire(
  type: string,
  init: { x?: number; y?: number; t?: number; button?: number; buttons?: number; isPrimary?: boolean; pointerType?: string },
) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(ev, {
    clientX: { value: init.x ?? 0 },
    clientY: { value: init.y ?? 0 },
    timeStamp: { value: init.t ?? 0 },
    button: { value: init.button ?? 0 },
    buttons: { value: init.buttons ?? 0 },
    isPrimary: { value: init.isPrimary ?? true },
    pointerType: { value: init.pointerType ?? 'mouse' },
  });
  state.gl.domElement.dispatchEvent(ev);
}

const tap = (x: number, y: number, t0 = 1000, dt = 100) => {
  fire('pointerdown', { x, y, t: t0 });
  fire('pointerup', { x, y, t: t0 + dt });
};

async function mountLayer(patch: Partial<TokenPlacementLayerProps> = {}) {
  document.body.appendChild(state.gl.domElement);
  const onPlace = vi.fn();
  const onDisarm = vi.fn();
  const props: TokenPlacementLayerProps = {
    root: { current: new THREE.Group() },
    centre: CENTRE,
    floorY: 0,
    rooms: ROOMS,
    roomVisibility: {},
    tokens: TOKENS,
    armed: ARMED,
    handleRef: { current: handle },
    onPlace,
    onDisarm,
    ...patch,
  };
  const container = document.createElement('div');
  const root = createRoot(container);
  mounted.push({ root });
  await act(async () => root.render(<TokenPlacementLayer {...props} />));
  return {
    onPlace: props.onPlace as ReturnType<typeof vi.fn>,
    onDisarm: props.onDisarm as ReturnType<typeof vi.fn>,
    unmount: async () => {
      await act(async () => root.unmount());
      mounted = mounted.filter((m) => m.root !== root);
    },
  };
}

describe('TokenPlacementLayer: the tap', () => {
  it('places the armed token on a free cell inside a room with its room id, then disarms', async () => {
    const { onPlace, onDisarm } = await mountLayer();
    const at = cellScreen(-2, -1);
    tap(at.x, at.y);
    expect(onPlace).toHaveBeenCalledTimes(1);
    expect(onPlace).toHaveBeenCalledWith('npc', 'Guard', -2, -1, '/token.png', 'r1');
    expect(onDisarm).toHaveBeenCalledTimes(1);
  });

  it('a tap outside every room places nothing and stays armed', async () => {
    const { onPlace, onDisarm } = await mountLayer();
    const at = cellScreen(5, 5);
    tap(at.x, at.y);
    expect(onPlace).not.toHaveBeenCalled();
    expect(onDisarm).not.toHaveBeenCalled();
  });

  it('a tap on an occupied cell places nothing and stays armed (D-20)', async () => {
    const { onPlace, onDisarm } = await mountLayer();
    const at = cellScreen(2, 1);
    tap(at.x, at.y);
    expect(onPlace).not.toHaveBeenCalled();
    expect(onDisarm).not.toHaveBeenCalled();
  });

  it('a drag of 20 px or a press of 300 ms or more places nothing', async () => {
    const { onPlace } = await mountLayer();
    const at = cellScreen(-2, -1);
    fire('pointerdown', { x: at.x, y: at.y, t: 1000 });
    fire('pointerup', { x: at.x + 20, y: at.y, t: 1100 });
    tap(at.x, at.y, 3000, 300);
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('a press that included a second pointer never places', async () => {
    const { onPlace } = await mountLayer();
    const at = cellScreen(-2, -1);
    fire('pointerdown', { x: at.x, y: at.y, t: 1000 });
    fire('pointerdown', { x: at.x + 30, y: at.y, t: 1010, isPrimary: false });
    fire('pointerup', { x: at.x, y: at.y, t: 1100 });
    expect(onPlace).not.toHaveBeenCalled();
    tap(at.x, at.y, 4000);
    expect(onPlace).toHaveBeenCalledTimes(1);
  });

  it('a right-button press never places', async () => {
    const { onPlace } = await mountLayer();
    const at = cellScreen(-2, -1);
    fire('pointerdown', { x: at.x, y: at.y, t: 1000, button: 2 });
    fire('pointerup', { x: at.x, y: at.y, t: 1050, button: 2 });
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('a pointer-cancel drops the press', async () => {
    const { onPlace } = await mountLayer();
    const at = cellScreen(-2, -1);
    fire('pointerdown', { x: at.x, y: at.y, t: 1000 });
    fire('pointercancel', {});
    fire('pointerup', { x: at.x, y: at.y, t: 1050 });
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('a player-hidden room does not matter: placement is the GM verdict', async () => {
    const { onPlace } = await mountLayer({ roomVisibility: { r1: false } });
    const at = cellScreen(-2, -1);
    tap(at.x, at.y);
    expect(onPlace).toHaveBeenCalledTimes(1);
  });
});

describe('TokenPlacementLayer: the hover preview', () => {
  it('shows a valid ghost and marker on a free room cell and an invalid one on an occupied cell', async () => {
    await mountLayer();
    const free = cellScreen(-2, -1);
    fire('pointermove', { x: free.x, y: free.y });
    expect(handle.setPlacementPreview).toHaveBeenLastCalledWith({ cell: { x: -2, y: -1 }, valid: true, type: 'npc', showMarker: true });
    const occupied = cellScreen(2, 1);
    fire('pointermove', { x: occupied.x, y: occupied.y });
    expect(handle.setPlacementPreview).toHaveBeenLastCalledWith({ cell: { x: 2, y: 1 }, valid: false, type: 'npc', showMarker: true });
    const outside = cellScreen(5, 5);
    fire('pointermove', { x: outside.x, y: outside.y });
    expect(handle.setPlacementPreview).toHaveBeenLastCalledWith({ cell: { x: 5, y: 5 }, valid: false, type: 'npc', showMarker: true });
  });

  it('a touch move or a move with a button held shows no preview', async () => {
    await mountLayer();
    const at = cellScreen(-2, -1);
    fire('pointermove', { x: at.x, y: at.y, pointerType: 'touch' });
    fire('pointermove', { x: at.x, y: at.y, buttons: 1 });
    expect(handle.setPlacementPreview).not.toHaveBeenCalled();
  });

  it('clears the preview on unmount and stops listening', async () => {
    const { onPlace, unmount } = await mountLayer();
    handle.clearPreview.mockClear();
    await unmount();
    expect(handle.clearPreview).toHaveBeenCalled();
    const at = cellScreen(-2, -1);
    tap(at.x, at.y);
    fire('pointermove', { x: at.x, y: at.y });
    expect(onPlace).not.toHaveBeenCalled();
    expect(handle.setPlacementPreview).not.toHaveBeenCalled();
  });
});
