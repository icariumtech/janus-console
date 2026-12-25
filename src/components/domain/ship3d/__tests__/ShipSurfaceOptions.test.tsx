/**
 * Surface options threaded through Ship3DView and EncounterHologram (Phase 41 plan 04, D-05, D-06, T-41-15). Every
 * option is opt in: with none set the Phase 39 and 40 behaviour is unchanged. WebGL does not exist in jsdom, so the
 * canvas shell, the rig, the scene layers and the DOM overlay UI are mocked and record the props the tests assert;
 * Ship3DView and EncounterHologram are the real ones.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { playerSceneInput, type SceneInput } from '../scene/sceneInput';
import { Ship3DView, type EncounterSurface, type Ship3DViewProps } from '../Ship3DView';

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  canvas: null as any,
  rig: null as any,
  ui: null as any,
  glb: null as any,
  picker: 0,
  labels: 0,
  resetView: vi.fn(),
}));

vi.mock('../../hologram/HologramCanvas', () => ({
  GM_HOLOGRAM_HINT: 'GM HINT',
  HologramCanvas: (props: { children?: ReactNode; cameraRig?: ReactNode; overlay?: ReactNode }) => {
    h.canvas = props;
    return (
      <div data-testid="canvas">
        {props.children}
        {props.cameraRig}
        <div>{props.overlay}</div>
      </div>
    );
  },
}));
vi.mock('../../hologram/ShipHologramView', () => ({
  ShipHologramView: (props: any) => {
    h.glb = props;
    return <div data-testid="glb" />;
  },
}));
vi.mock('../camera/CameraRig', () => ({
  CameraRig: forwardRef<{ resetView(): void }, any>(function CameraRig(props, ref) {
    h.rig = props;
    useImperativeHandle(ref, () => ({ resetView: h.resetView }));
    return <div data-testid="rig" />;
  }),
}));
vi.mock('../EncounterScene', () => ({
  EncounterScene: (props: any) => (
    <div data-testid="scene">{props.children?.({ drawnRoomIds: new Set<string>(), doors: [], root: { current: null } })}</div>
  ),
}));
vi.mock('../EncounterOverlays', () => ({ EncounterOverlays: () => <div data-testid="overlays" /> }));
vi.mock('../ui/ScenePicker', () => ({
  ScenePicker: () => {
    h.picker += 1;
    return <div data-testid="picker" />;
  },
}));
vi.mock('../ui/RoomLabelLayer', () => ({
  RoomLabelLayer: () => {
    h.labels += 1;
    return <div data-testid="labels" />;
  },
}));
vi.mock('../ui/AnchorTracker', () => ({ AnchorTracker: () => <div data-testid="tracker" /> }));
vi.mock('../ui/EncounterOverlayUi', () => ({
  EncounterOverlayUi: (props: any) => {
    h.ui = props;
    return <div data-testid="overlay-ui" />;
  },
}));

function playerInput(): SceneInput {
  const data = JSON.parse(readFileSync(resolve(process.cwd(), 'core/tests/fixtures/ship_scene_base_alpha.json'), 'utf8'));
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...data });
}

const INPUT = playerInput();
const ORIENTATION = { projection: 'top-down', rotationOffset: 0 } as const;
let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  h.canvas = null;
  h.rig = null;
  h.ui = null;
  h.glb = null;
  h.picker = 0;
  h.labels = 0;
  h.resetView.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function encounter(extra: Partial<EncounterSurface> = {}): EncounterSurface {
  return { viewOrientation: ORIENTATION, mapIdentity: 'bridge.campaign_ship', ...extra };
}

async function render(extra: Partial<EncounterSurface> = {}, props: Partial<Ship3DViewProps> = {}) {
  await act(async () => root.render(<Ship3DView input={INPUT} isGM={false} encounter={encounter(extra)} {...props} />));
}

const has = (id: string) => container.querySelector(`[data-testid="${id}"]`) !== null;

describe('defaults are the Phase 39 behaviour', () => {
  it('mounts the picker and the room labels, a twisting rig and the plain shared key', async () => {
    await render();
    expect(has('picker')).toBe(true);
    expect(has('labels')).toBe(true);
    expect(h.rig.twist === undefined || h.rig.twist === true).toBe(true);
    expect(h.rig.sharedKey).toBe('top-down|0');
    expect(h.ui.localMode).toBeFalsy();
    expect(h.ui.localDiverged).toBeFalsy();
    expect(h.canvas.transparent).toBeFalsy();
    expect(h.canvas.contextGuard).toBeUndefined();
    expect(h.canvas.onRenderError).toBeUndefined();
  });
});

describe('passive and roomLabels (T-41-15)', () => {
  it('passive mounts no ScenePicker, and the labels stay', async () => {
    await render({ passive: true });
    expect(has('picker')).toBe(false);
    expect(has('labels')).toBe(true);
  });

  it('roomLabels false mounts no RoomLabelLayer, and the picker stays', async () => {
    await render({ roomLabels: false });
    expect(has('labels')).toBe(false);
    expect(has('picker')).toBe(true);
  });

  it('a change after mount is honoured: the memo comparators carry both options', async () => {
    await render();
    expect(has('picker')).toBe(true);
    expect(has('labels')).toBe(true);
    await render({ passive: true, roomLabels: false });
    expect(has('picker')).toBe(false);
    expect(has('labels')).toBe(false);
    await render({ passive: false, roomLabels: true });
    expect(has('picker')).toBe(true);
    expect(has('labels')).toBe(true);
  });
});

describe('camera options', () => {
  it('twist false reaches the rig as false', async () => {
    await render({ camera: { twist: false } });
    expect(h.rig.twist).toBe(false);
  });

  it('a twist change after mount reaches the rig', async () => {
    await render();
    await render({ camera: { twist: false } });
    expect(h.rig.twist).toBe(false);
  });

  it('resetToken is appended to the shared key and changes it; absent leaves mode and yaw', async () => {
    await render({ camera: { resetToken: 'a' } });
    expect(h.rig.sharedKey).toBe('top-down|0|a');
    await render({ camera: { resetToken: 'b' } });
    expect(h.rig.sharedKey).toBe('top-down|0|b');
    await render();
    expect(h.rig.sharedKey).toBe('top-down|0');
  });

  it('localMode and localDiverged reach the overlay UI, also when they change after mount', async () => {
    await render({ camera: { localMode: true, localDiverged: false } });
    expect(h.ui.localMode).toBe(true);
    expect(h.ui.localDiverged).toBe(false);
    await render({ camera: { localMode: true, localDiverged: true } });
    expect(h.ui.localDiverged).toBe(true);
  });

  it('RESET VIEW resets the rig and then calls camera.onReset', async () => {
    const order: string[] = [];
    h.resetView.mockImplementation(() => order.push('rig'));
    const onReset = vi.fn(() => order.push('surface'));
    await render({ camera: { localMode: true, onReset } });
    h.ui.onReset();
    expect(h.resetView).toHaveBeenCalledTimes(1);
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['rig', 'surface']);
    h.resetView.mockReset();
  });

  it('RESET VIEW still resets the rig with no camera.onReset', async () => {
    await render();
    h.ui.onReset();
    expect(h.resetView).toHaveBeenCalledTimes(1);
  });
});

describe('canvas options', () => {
  it('transparent, contextGuard and onRenderError reach HologramCanvas', async () => {
    const onContextLost = vi.fn();
    const onRenderError = vi.fn();
    await render({ canvas: { transparent: true, onContextLost, onRenderError } });
    expect(h.canvas.transparent).toBe(true);
    expect(h.canvas.onRenderError).toBe(onRenderError);
    h.canvas.contextGuard.onLost();
    expect(onContextLost).toHaveBeenCalledTimes(1);
  });

  it('keeps the contextGuard object stable across renders with the same callback', async () => {
    const onContextLost = vi.fn();
    await render({ canvas: { onContextLost } });
    const first = h.canvas.contextGuard;
    await render({ canvas: { onContextLost } });
    expect(h.canvas.contextGuard).toBe(first);
  });

  it('the glb branch forwards onContextLost as contextGuard and onRenderError', async () => {
    const onContextLost = vi.fn();
    const onRenderError = vi.fn();
    await render({ canvas: { onContextLost, onRenderError } }, { modelUrl: '/models/ship.glb' });
    expect(has('glb')).toBe(true);
    h.glb.contextGuard.onLost();
    expect(onContextLost).toHaveBeenCalledTimes(1);
    expect(h.glb.onRenderError).toBe(onRenderError);
  });

  it('the glb branch passes neither without the options', async () => {
    await render({}, { modelUrl: '/models/ship.glb' });
    expect(h.glb.contextGuard).toBeUndefined();
    expect(h.glb.onRenderError).toBeUndefined();
  });
});
