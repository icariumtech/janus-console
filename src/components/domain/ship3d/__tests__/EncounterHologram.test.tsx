/**
 * EncounterHologram: the composition of the player 3D encounter display (Phase 39 plan 12, VIEW-01 to VIEW-05,
 * VIEW-08, DET-04, T-39-26). WebGL does not exist in jsdom, so the canvas shell, the scene, the overlays, the
 * picker, the labels, the tracker, the rig and the DOM overlay UI are mocked; each mock records the props the tests
 * assert. The pure pieces behind them have their own suites.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, forwardRef, useEffect, useImperativeHandle, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { TokenState } from '@/types/encounterMap';
import { rotatedExtent } from '../camera/cameraModes';
import { narrowToActiveDeck, sceneExtent, sceneFloorY } from '../scene/activeDeck';
import { buildSceneModel } from '../scene/buildSceneModel';
import { ROOM_T } from '../scene/contract';
import { EMPTY_DECK_LINE } from '../tokens/tokenPlacement';
import { playerOverlayInput } from '../scene/overlayInput';
import { playerSceneInput, type SceneInput } from '../scene/sceneInput';
import { EncounterHologram, type EncounterHologramProps } from '../EncounterHologram';

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  sceneRenders: 0,
  scene: null as any,
  canvas: null as any,
  overlays: null as any,
  picker: null as any,
  labels: null as any,
  tracker: null as any,
  ui: null as any,
  rig: null as any,
  resetView: vi.fn(),
  drawn: new Set<string>(),
  doors: [] as any[],
  pois: [] as any[],
  tokenLayer: null as any,
  tokenLayerRenders: 0,
  dragLayer: null as any,
  dragLayerRenders: 0,
  press: vi.fn(),
  placementLayer: null as any,
  shaftLayer: null as any,
  driver: null as any,
}));

vi.mock('../../hologram/HologramCanvas', () => ({
  GM_HOLOGRAM_HINT: 'GM HINT',
  HologramCanvas: (props: { children?: ReactNode; cameraRig?: ReactNode; overlay?: ReactNode; label?: string; isGM?: boolean; resetKey: string; phoneBudget?: boolean; gmHint?: string }) => {
    h.canvas = props;
    return (
      <div data-testid="canvas" data-phone={String(!!props.phoneBudget)} data-is-gm={String(!!props.isGM)} data-label={props.label} data-reset={props.resetKey}>
        {props.children}
        {props.cameraRig}
        <div data-testid="overlay-slot">{props.overlay}</div>
      </div>
    );
  },
}));
vi.mock('../camera/CameraRig', () => ({
  CameraRig: forwardRef<{ resetView(): void }, any>(function CameraRig(props, ref) {
    h.rig = props;
    useImperativeHandle(ref, () => ({ resetView: h.resetView }));
    return (
      <div
        data-testid="rig"
        data-mode={props.mode}
        data-width={String(props.extent.width)}
        data-depth={String(props.extent.depth)}
        data-floor={String(props.floorY)}
        data-shared={props.sharedKey}
      />
    );
  }),
}));
vi.mock('../EncounterScene', () => ({
  EncounterScene: (props: any) => {
    h.sceneRenders += 1;
    h.scene = props;
    return <div data-testid="scene" data-map={props.mapIdentity}>{props.children?.({ drawnRoomIds: h.drawn, doors: h.doors, root: { current: null } })}</div>;
  },
}));
vi.mock('../EncounterOverlays', () => ({
  EncounterOverlays: (props: any) => {
    h.overlays = props;
    const { onPoiAnchors } = props;
    useEffect(() => {
      onPoiAnchors?.(h.pois);
    }, [onPoiAnchors]);
    return <div data-testid="overlays" />;
  },
}));
vi.mock('../tokens/TokenSceneLayer', () => ({
  TokenSceneLayer: (props: any) => {
    h.tokenLayer = props;
    h.tokenLayerRenders += 1;
    return <div data-testid="token-layer" />;
  },
}));
vi.mock('../tokens/TokenDragLayer', () => ({
  TokenDragLayer: forwardRef<{ press: (...args: unknown[]) => void }, any>(function TokenDragLayer(props, ref) {
    h.dragLayer = props;
    h.dragLayerRenders += 1;
    useImperativeHandle(ref, () => ({ press: h.press }));
    return <div data-testid="drag-layer" />;
  }),
}));
vi.mock('../scene/DeckFadeDriver', () => ({
  DeckFadeDriver: (props: any) => {
    h.driver = props;
    return <div data-testid="fade-driver" />;
  },
}));
vi.mock('../scene/ShaftStubLayer', () => ({
  ShaftStubLayer: (props: any) => {
    h.shaftLayer = props;
    return <div data-testid="shaft-layer" />;
  },
}));
vi.mock('../tokens/TokenPlacementLayer', () => ({
  TokenPlacementLayer: (props: any) => {
    h.placementLayer = props;
    return <div data-testid="placement-layer" />;
  },
}));
vi.mock('../ui/ScenePicker', () => ({
  ScenePicker: (props: any) => {
    h.picker = props;
    return <div data-testid="picker" />;
  },
}));
vi.mock('../ui/RoomLabelLayer', () => ({
  RoomLabelLayer: (props: any) => {
    h.labels = props;
    return <div data-testid="labels" />;
  },
}));
vi.mock('../ui/AnchorTracker', () => ({
  AnchorTracker: (props: any) => {
    h.tracker = props;
    return <div data-testid="tracker" />;
  },
}));
vi.mock('../ui/EncounterOverlayUi', () => ({
  EncounterOverlayUi: (props: any) => {
    h.ui = props;
    return <div data-testid="overlay-ui" data-vents={String(!!props.ventsVisible)} data-projection={props.projection} />;
  },
}));

function fixture(edit: (data: any) => void = () => {}): any {
  const data = JSON.parse(readFileSync(resolve(process.cwd(), 'core/tests/fixtures/ship_scene_base_alpha.json'), 'utf8'));
  edit(data);
  return data;
}

function playerInput(edit: (data: any) => void = () => {}): SceneInput {
  return playerSceneInput({ slug: 'base_alpha', name: 'Base Alpha', type: 'base', ...fixture(edit) });
}


/** A two-deck shaft input for the fixture's active deck `main`: one ladder up to `deck_up`. */
function shaftSource(extra: Record<string, unknown> = {}): any {
  const stop = (room?: string) => ({ id: 'S1-stop', shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 }, name: 'Ladder', type: 'objective', ...(room ? { room } : {}) });
  return {
    activeDeckId: 'main',
    decks: [
      { id: 'main', level: 1, poi: [stop('command_center')] },
      { id: 'deck_up', level: 2, poi: [{ shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 } }] },
    ],
    continuations: [],
    deckNames: { main: 'Main Deck', deck_up: 'Upper Deck - Crew' },
    ...extra,
  };
}

const ORIENTATION = { projection: 'top-down', rotationOffset: 0 } as const;

/** Props for a player surface, built the way Ship3DView builds them. */
function propsFor(input: SceneInput, extra: Partial<EncounterHologramProps> = {}): EncounterHologramProps {
  const roomVisibility = extra.roomVisibility ?? input.roomVisibility;
  const narrowed = narrowToActiveDeck({ ...input, roomVisibility }, undefined);
  const model = buildSceneModel(narrowed, { kind: extra.isGM ? 'gm' : 'player' }, { quiet: true });
  return {
    model,
    rooms: narrowed.decks[0].rooms,
    deckId: narrowed.decks[0].id,
    mapIdentity: 'base_alpha',
    orientation: ORIENTATION,
    overlay: null,
    ventsVisible: false,
    label: 'Base Alpha · 3D PREVIEW (DEV)',
    isGM: false,
    roomVisibility,
    doorStatus: {},
    ...extra,
  };
}

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  h.sceneRenders = 0;
  h.tokenLayer = null;
  h.tokenLayerRenders = 0;
  h.dragLayer = null;
  h.dragLayerRenders = 0;
  h.press.mockClear();
  h.placementLayer = null;
  h.shaftLayer = null;
  h.driver = null;
  h.rig = null;
  h.drawn = new Set();
  h.doors = [];
  h.pois = [];
  h.picker = null;
  h.labels = null;
  h.tracker = null;
  h.overlays = null;
  h.resetView.mockClear();
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  vi.restoreAllMocks();
});

async function mount(props: EncounterHologramProps): Promise<{ container: HTMLDivElement; rerender: (next: EncounterHologramProps) => Promise<void> }> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<EncounterHologram {...props} />));
  return { container, rerender: async (next) => act(async () => root.render(<EncounterHologram {...next} />)) };
}

const byId = (c: HTMLElement, id: string) => c.querySelector(`[data-testid="${id}"]`);

describe('EncounterHologram: the canvas, the rig and the overlay slot (Test 1)', () => {
  it('mounts the phone profile canvas with the rig, the caption and the overlay UI for a player', async () => {
    const input = playerInput();
    const props = propsFor(input);
    const { container } = await mount(props);
    const canvas = byId(container, 'canvas');
    expect(canvas?.getAttribute('data-phone')).toBe('true');
    expect(canvas?.getAttribute('data-is-gm')).toBe('false');
    expect(canvas?.getAttribute('data-label')).toBe('Base Alpha · 3D PREVIEW (DEV)');
    expect(canvas?.getAttribute('data-reset')).toBe(`${props.model.key}|main`);
    expect(h.canvas.gmHint).toBe('GM HINT');
    expect(byId(container, 'overlay-ui')).not.toBeNull();
    expect(byId(container, 'rig')).not.toBeNull();
  });

  it('feeds the rig the wire mode and the extent and floor of the narrowed model', async () => {
    const input = playerInput();
    const props = propsFor(input, { orientation: { projection: 'iso', rotationOffset: 90 } });
    const { container } = await mount(props);
    const rig = byId(container, 'rig');
    const extent = rotatedExtent(sceneExtent(props.model), props.model.rotationDeg + 90);
    expect(rig?.getAttribute('data-mode')).toBe('orbit');
    expect(rig?.getAttribute('data-width')).toBe(String(extent.width));
    expect(rig?.getAttribute('data-depth')).toBe(String(extent.depth));
    expect(rig?.getAttribute('data-floor')).toBe(String(sceneFloorY(props.model)));
    expect(rig?.getAttribute('data-shared')).toBe('orbit|90');
  });

  it('passes the scene the model, the viewer, the rooms, the wire offset and the map identity', async () => {
    const input = playerInput();
    const props = propsFor(input, { orientation: { projection: 'top-down', rotationOffset: 180 } });
    await mount(props);
    expect(h.scene.model).toBe(props.model);
    expect(h.scene.viewer).toBe('player');
    expect(h.scene.rooms.map((r: { id: string }) => r.id)).toEqual(props.rooms.map((r) => r.id));
    expect(h.scene.rotationOffset).toBe(180);
    expect(h.scene.mapIdentity).toBe('base_alpha|main');
  });

  it('wires RESET VIEW to the rig handle and the rig divergence to the store', async () => {
    const { container } = await mount(propsFor(playerInput()));
    expect(container).toBeTruthy();
    h.ui.onReset();
    expect(h.resetView).toHaveBeenCalledTimes(1);
    expect(h.ui.store.getSnapshot().diverged).toBe(false);
    await act(async () => h.rig.onPoseDiverged(true));
    expect(h.ui.store.getSnapshot().diverged).toBe(true);
  });
});

describe('EncounterHologram: a player surface has no write path (Test 2, T-39-26)', () => {
  it('passes no GM callback anywhere and refuses door picks', async () => {
    await mount(propsFor(playerInput()));
    expect(h.picker.allowDoorPick).toBe(false);
    expect(h.picker.doors).toEqual([]);
    for (const name of ['onDoorStatusChange', 'onVentsToggle', 'onProjectionChange', 'onRotate', 'onRoomToggle']) {
      expect(h.ui[name]).toBeUndefined();
    }
  });

  it('creates the store with doorsAllowed false: a door selection is ignored', async () => {
    await mount(propsFor(playerInput()));
    const store = h.ui.store;
    await act(async () => store.select({ kind: 'door', id: 'door-a' }));
    expect(store.getSnapshot().selection).toBeNull();
    await act(async () => store.select({ kind: 'poi', id: 'poi-a' }));
    expect(store.getSnapshot().selection).toEqual({ kind: 'poi', id: 'poi-a' });
  });

  it('a surface that carries the GM callbacks gets the door pick, the menu path and the controls', async () => {
    const onDoorStatusChange = vi.fn();
    const onVentsToggle = vi.fn();
    const onProjectionChange = vi.fn();
    const onRotate = vi.fn();
    h.doors = [{ id: 'door-a', position: [0, 0, 0], status: 'CLOSED', doorType: undefined, roomIds: [] }];
    await mount(propsFor(playerInput(), { isGM: true, onDoorStatusChange, onVentsToggle, onProjectionChange, onRotate }));
    expect(h.picker.allowDoorPick).toBe(true);
    expect(h.picker.doors).toBe(h.doors);
    expect(h.ui.onDoorStatusChange).toBe(onDoorStatusChange);
    expect(h.ui.onVentsToggle).toBe(onVentsToggle);
    expect(h.ui.onProjectionChange).toBe(onProjectionChange);
    expect(h.ui.onRotate).toBe(onRotate);
    await act(async () => h.ui.store.select({ kind: 'door', id: 'door-a' }));
    expect(h.ui.store.getSnapshot().selection).toEqual({ kind: 'door', id: 'door-a' });
  });
});

describe('EncounterHologram: a player surface has no room write path (plan 17, T-39-41, T-39-45)', () => {
  it('gives the picker no room pick and no room data, the overlay no callback and an empty room list, and the store refuses a room', async () => {
    await mount(propsFor(playerInput()));
    expect(h.picker.allowRoomPick).toBe(false);
    expect(h.picker.roomPick).toBeNull();
    expect(h.ui.onRoomToggle).toBeUndefined();
    expect(h.ui.rooms).toEqual([]);
    await act(async () => h.ui.store.select({ kind: 'room', id: 'any-room' }));
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('ignores a stray onRoomToggle on a surface whose isGM is false (the isGM gate)', async () => {
    const stray = vi.fn();
    await mount(propsFor(playerInput(), { isGM: false, onRoomToggle: stray }));
    expect(h.picker.allowRoomPick).toBe(false);
    expect(h.picker.roomPick).toBeNull();
    expect(h.ui.onRoomToggle).toBeUndefined();
    expect(h.ui.rooms).toEqual([]);
    await act(async () => h.ui.store.select({ kind: 'room', id: 'any-room' }));
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });
});

describe('EncounterHologram: the canvas children keep their identity (Test 3, Phase 38 memo rule)', () => {
  it('does not re-render the scene for equal props with new object identities', async () => {
    const input = playerInput();
    const overlay = playerOverlayInput({ map: { current_deck: { id: 'main', rooms: input.decks[0].rooms, poi: [{ id: 'p', name: 'Pod', room: 'command_center', icon: 'pod', position: { x: 1, y: 1 } }] } } });
    const first = propsFor(input, { overlay });
    const { rerender } = await mount(first);
    const rendersAfterMount = h.sceneRenders;
    expect(rendersAfterMount).toBeGreaterThan(0);
    const again = propsFor(input, {
      overlay: overlay ? JSON.parse(JSON.stringify(overlay)) : null,
      roomVisibility: { ...first.roomVisibility },
      doorStatus: { ...first.doorStatus },
    });
    expect(again.model).not.toBe(first.model);
    expect(again.model.key).toBe(first.model.key);
    await rerender(again);
    expect(h.sceneRenders).toBe(rendersAfterMount);
  });

  it('does not re-render the scene when the selection store updates', async () => {
    h.pois = [{ id: 'poi-a', position: [1, 2, 3], poi: { id: 'poi-a', name: 'Pod' }, ghost: false }];
    await mount(propsFor(playerInput()));
    const rendersAfterMount = h.sceneRenders;
    await act(async () => h.ui.store.select({ kind: 'poi', id: 'poi-a' }));
    // Only the small tracker leaf follows the selection.
    expect(h.tracker.selected).toEqual({ id: 'poi-a', position: [1, 2, 3] });
    await act(async () => h.ui.store.setAnchorScreen({ x: 10, y: 20, visible: true }));
    await act(async () => h.ui.store.select(null));
    expect(h.tracker.selected).toBeNull();
    expect(h.sceneRenders).toBe(rendersAfterMount);
  });

  it('does re-render the scene when the room visibility really changes', async () => {
    const input = playerInput();
    const first = propsFor(input);
    const { rerender } = await mount(first);
    const rendersAfterMount = h.sceneRenders;
    await rerender(propsFor(input, { roomVisibility: { command_center: false } }));
    expect(h.sceneRenders).toBeGreaterThan(rendersAfterMount);
  });
});

describe('EncounterHologram: nothing revealed', () => {
  it('keeps the canvas for a model with no nodes', async () => {
    const hidden = Object.fromEntries(playerInput().decks[0].rooms.map((r) => [r.id, false]));
    const props = propsFor(playerInput(), { roomVisibility: hidden });
    expect(props.model.nodes).toHaveLength(0);
    const { container } = await mount(props);
    expect(byId(container, 'canvas')).not.toBeNull();
  });
});

describe('EncounterHologram: the overlay input and vents (Test 5)', () => {
  it('carries the live ventsVisible to the overlays and the UI', async () => {
    const { container, rerender } = await mount(propsFor(playerInput(), { ventsVisible: true }));
    expect(h.overlays.ventsVisible).toBe(true);
    expect(byId(container, 'overlay-ui')?.getAttribute('data-vents')).toBe('true');
    await rerender(propsFor(playerInput(), { ventsVisible: false }));
    expect(h.overlays.ventsVisible).toBe(false);
    expect(byId(container, 'overlay-ui')?.getAttribute('data-vents')).toBe('false');
  });

  it('hands the overlays a player payload without vents as an empty vent list', async () => {
    const input = playerInput();
    const overlay = playerOverlayInput({ map: { current_deck: { id: 'main', rooms: input.decks[0].rooms } } });
    expect(overlay?.vents).toEqual([]);
    await mount(propsFor(input, { overlay }));
    expect(h.overlays.overlay.vents).toEqual([]);
    expect(h.overlays.viewer).toBe('player');
  });
});

describe('EncounterHologram: picking, labels and the POI lookup', () => {
  it('turns a pick into a selection and a null pick into a cleared selection', async () => {
    await mount(propsFor(playerInput()));
    const store = h.ui.store;
    await act(async () => h.picker.onPick({ kind: 'poi', id: 'poi-a', screen: { x: 1, y: 2 } }));
    expect(store.getSnapshot().selection).toEqual({ kind: 'poi', id: 'poi-a' });
    await act(async () => h.picker.onPick(null));
    expect(store.getSnapshot().selection).toBeNull();
  });

  it('tracks the selected POI anchor and hands the overlay UI the POI lookup', async () => {
    h.pois = [{ id: 'poi-a', position: [1, 2, 3], poi: { id: 'poi-a', name: 'Pod' }, ghost: false }];
    await mount(propsFor(playerInput()));
    expect(h.ui.poiAnchors).toEqual(h.pois);
    expect(h.tracker.selected).toBeNull();
    await act(async () => h.ui.store.select({ kind: 'poi', id: 'poi-a' }));
    expect(h.tracker.selected).toEqual({ id: 'poi-a', position: [1, 2, 3] });
  });

  it('labels only the rooms that are drawn for a player', async () => {
    h.drawn = new Set(['command_center']);
    await mount(propsFor(playerInput()));
    expect(h.labels.labels.map((l: { id: string }) => l.id)).toEqual(['command_center']);
  });

  it('passes the overlays the scene context: drawn rooms, door anchors, the centre and the floor', async () => {
    h.drawn = new Set(['command_center']);
    h.doors = [{ id: 'door-a', position: [0, 0, 0], status: 'LOCKED', doorType: undefined, roomIds: [] }];
    const props = propsFor(playerInput());
    await mount(props);
    expect(h.overlays.drawnRoomIds).toBe(h.drawn);
    expect(h.overlays.doors).toBe(h.doors);
    expect(h.overlays.centre).toBe(props.model.centre);
    expect(h.overlays.floorY).toBe(sceneFloorY(props.model));
    expect(h.ui.doors).toBe(h.doors);
  });
});

describe('EncounterHologram: the token layer (Phase 40 plan 06, D-15)', () => {
  const TOKENS: TokenState = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: ['wounded'], image_url: '', room_id: 'command_center' },
  };

  it('mounts no token layer without tokens', async () => {
    await mount(propsFor(playerInput()));
    expect(h.tokenLayer).toBeNull();
  });

  it('mounts the token layer with the tokens, the viewer, the centre and the floor', async () => {
    const props = propsFor(playerInput(), { tokens: { tokens: { ...TOKENS } } });
    await mount(props);
    expect(h.tokenLayer.tokens).toEqual(TOKENS);
    expect(h.tokenLayer.viewer).toBe('player');
    expect(h.tokenLayer.centre).toBe(props.model.centre);
    expect(h.tokenLayer.floorY).toBe(sceneFloorY(props.model));
  });

  it('keeps the same token object and does not re-render the canvas for an identical payload', async () => {
    const input = playerInput();
    const { rerender } = await mount(propsFor(input, { tokens: { tokens: { ...TOKENS } } }));
    const first = h.tokenLayer.tokens;
    const renders = h.sceneRenders;
    await rerender(propsFor(input, { tokens: { tokens: JSON.parse(JSON.stringify(TOKENS)) } }));
    expect(h.tokenLayer.tokens).toBe(first);
    expect(h.sceneRenders).toBe(renders);
  });

  it('hands the layer a new token object when the content changes', async () => {
    const input = playerInput();
    const { rerender } = await mount(propsFor(input, { tokens: { tokens: { ...TOKENS } } }));
    const first = h.tokenLayer.tokens;
    await rerender(propsFor(input, { tokens: { tokens: { a: { ...TOKENS.a, x: 5 } } } }));
    expect(h.tokenLayer.tokens).not.toBe(first);
    expect(h.tokenLayer.tokens.a.x).toBe(5);
  });
});

describe('EncounterHologram: dragging tokens (Phase 40 plan 08, D-01, D-05, D-16)', () => {
  const TOKENS: TokenState = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: [], image_url: '', room_id: 'command_center' },
    p: { type: 'player', x: 3, y: 3, name: 'Pat', status: [], image_url: '', room_id: 'command_center' },
  };

  it('gives the rig and the drag layer the same drag lock', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    expect(h.rig.dragLock).toBeDefined();
    expect(h.dragLayer.dragLock).toBe(h.rig.dragLock);
    expect(typeof h.rig.dragLock.lock).toBe('function');
  });

  it('gives a player surface with a move callback anchors for the visible tokens and only the player token as draggable', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    expect(h.picker.tokens.map((t: { id: string }) => t.id).sort()).toEqual(['a', 'p']);
    expect([...h.picker.draggableIds]).toEqual(['p']);
  });

  it('puts each anchor at the disc centre, just above the room slab', async () => {
    const props = propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } });
    await mount(props);
    const anchor = h.picker.tokens.find((t: { id: string }) => t.id === 'a');
    const centre = props.model.centre!;
    expect(anchor.position[0]).toBeCloseTo(2.5 - centre.cx, 6);
    expect(anchor.position[1]).toBeCloseTo(sceneFloorY(props.model) + ROOM_T + 0.02, 6);
    expect(anchor.position[2]).toBeCloseTo(3.5 - centre.cy, 6);
  });

  it('a player surface with tokens but no move callback has an empty draggable set (no drag at all)', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS } } }));
    expect(h.picker.tokens).toHaveLength(2);
    expect(h.picker.draggableIds.size).toBe(0);
  });

  it('gives a surface with no tokens no anchors and no drag layer', async () => {
    await mount(propsFor(playerInput()));
    expect(h.picker.tokens).toEqual([]);
    expect(h.picker.draggableIds).toBeUndefined();
    expect(h.dragLayer).toBeNull();
  });

  it('does not offer a token in a hidden room to a player', async () => {
    await mount(
      propsFor(playerInput(), { roomVisibility: { command_center: false }, tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }),
    );
    expect(h.picker.tokens).toEqual([]);
    expect(h.picker.draggableIds.size).toBe(0);
  });

  it('turns a press from the picker into a press on the drag layer', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    const sample = { x: 1, y: 2, t: 3 };
    h.picker.onTokenPress({ id: 'p', pointerId: 4, sample });
    expect(h.press).toHaveBeenCalledWith('p', 4, sample);
  });

  it('a token tap selects it for a player (read-only), a token pick does the same, and a drag start closes it', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    const store = h.ui.store;
    await act(async () => h.dragLayer.onTap('p'));
    expect(store.getSnapshot().selection).toEqual({ kind: 'token', id: 'p' });
    await act(async () => h.dragLayer.onDragStart());
    expect(store.getSnapshot().selection).toBeNull();
    await act(async () => h.picker.onPick({ kind: 'token', id: 'a', screen: { x: 1, y: 2 } }));
    expect(store.getSnapshot().selection).toEqual({ kind: 'token', id: 'a' });
  });

  it('refuses a token selection on a surface with no tokens (fail closed)', async () => {
    await mount(propsFor(playerInput()));
    await act(async () => h.ui.store.select({ kind: 'token', id: 'a' }));
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('does not re-render the canvas for an identical payload and the same callback, and does when one token moves', async () => {
    const onMove = vi.fn();
    const input = playerInput();
    const { rerender } = await mount(propsFor(input, { tokens: { tokens: { ...TOKENS }, onMove } }));
    const renders = h.sceneRenders;
    const dragRenders = h.dragLayerRenders;
    await rerender(propsFor(input, { tokens: { tokens: JSON.parse(JSON.stringify(TOKENS)), onMove } }));
    expect(h.sceneRenders).toBe(renders);
    expect(h.dragLayerRenders).toBe(dragRenders);

    await rerender(propsFor(input, { tokens: { tokens: { ...TOKENS, a: { ...TOKENS.a, x: 6 } }, onMove } }));
    expect(h.sceneRenders).toBeGreaterThan(renders);
    expect(h.dragLayer.tokens.a.x).toBe(6);
  });

  it('hands the drag layer the surface move callback unchanged, and a changed callback replaces it', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const input = playerInput();
    const { rerender } = await mount(propsFor(input, { tokens: { tokens: { ...TOKENS }, onMove: first } }));
    expect(h.dragLayer.onMove).toBe(first);
    await rerender(propsFor(input, { tokens: { tokens: { ...TOKENS }, onMove: second } }));
    expect(h.dragLayer.onMove).toBe(second);
  });

  it('never passes the GM token callbacks to the drag layer or the layer content', async () => {
    const gmOnly = { onPlace: vi.fn(), onRemove: vi.fn(), onStatusToggle: vi.fn(), onDisarm: vi.fn() };
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn(), ...gmOnly } }));
    for (const name of Object.keys(gmOnly)) {
      expect(h.dragLayer[name]).toBeUndefined();
      expect(h.tokenLayer[name]).toBeUndefined();
      expect(h.ui[name]).toBeUndefined();
    }
  });

  it('changes the view key for a new deck id, projection or rotation offset', async () => {
    const input = playerInput();
    const tokens = { tokens: { ...TOKENS }, onMove: vi.fn() };
    const { rerender } = await mount(propsFor(input, { tokens }));
    const keys = new Set<string>([h.dragLayer.viewKey]);
    await rerender(propsFor(input, { tokens, deckId: 'other-deck' }));
    keys.add(h.dragLayer.viewKey);
    await rerender(propsFor(input, { tokens, orientation: { projection: 'iso', rotationOffset: 0 } }));
    keys.add(h.dragLayer.viewKey);
    await rerender(propsFor(input, { tokens, orientation: { projection: 'iso', rotationOffset: 90 } }));
    keys.add(h.dragLayer.viewKey);
    expect(keys.size).toBe(4);
  });

  it('gives the token layer the shared content handle', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    expect(h.tokenLayer.handleRef).toBeDefined();
    expect(h.dragLayer.handleRef).toBe(h.tokenLayer.handleRef);
  });
});

describe('EncounterHologram: the token card (Phase 40 plan 10, D-07, D-08, D-16)', () => {
  const TOKENS: TokenState = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: [], image_url: '', room_id: 'command_center' },
    p: { type: 'player', x: 3, y: 3, name: 'Pat', status: [], image_url: '', room_id: 'command_center' },
  };

  it('anchors a token selection at the disc centre, lifted above the disc', async () => {
    const props = propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } });
    await mount(props);
    await act(async () => h.ui.store.select({ kind: 'token', id: 'a' }));
    const centre = props.model.centre!;
    const disc = sceneFloorY(props.model) + ROOM_T + 0.02;
    expect(h.tracker.selected.id).toBe('a');
    expect(h.tracker.selected.position[0]).toBeCloseTo(2.5 - centre.cx, 6);
    expect(h.tracker.selected.position[1]).toBeGreaterThan(disc);
    expect(h.tracker.selected.position[1]).toBeLessThan(disc + 0.5);
    expect(h.tracker.selected.position[2]).toBeCloseTo(3.5 - centre.cy, 6);
  });

  it('has no tracked anchor for a token that is not drawn for the viewer', async () => {
    await mount(propsFor(playerInput(), { roomVisibility: { command_center: false }, tokens: { tokens: { ...TOKENS } } }));
    await act(async () => h.ui.store.select({ kind: 'token', id: 'a' }));
    expect(h.tracker.selected).toBeNull();
  });

  it('gives the overlay a token lookup: the token for a visible id, nothing for an unknown id', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    expect(h.ui.tokenLookup('a')).toEqual(TOKENS.a);
    expect(h.ui.tokenLookup('nope')).toBeUndefined();
    expect(h.ui.tokenLookup('constructor')).toBeUndefined();
  });

  it('gives a player no token in a hidden room or with the hidden status, so the card closes (D-08)', async () => {
    const hidden = { ...TOKENS, g: { type: 'creature', x: 5, y: 5, name: 'Xen', status: ['hidden'], image_url: '', room_id: 'other' } } as TokenState;
    await mount(propsFor(playerInput(), { roomVisibility: { command_center: false }, tokens: { tokens: hidden } }));
    expect(h.ui.tokenLookup('a')).toBeUndefined();
    expect(h.ui.tokenLookup('g')).toBeUndefined();
  });

  it('gives a surface with no tokens no lookup at all', async () => {
    await mount(propsFor(playerInput()));
    expect(h.ui.tokenLookup).toBeUndefined();
  });

  it('a player surface with only onMove gets the lookup and no card controls (read-only card)', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: { ...TOKENS }, onMove: vi.fn() } }));
    expect(typeof h.ui.tokenLookup).toBe('function');
    expect(h.ui.onTokenStatusToggle).toBeUndefined();
    expect(h.ui.onTokenRemove).toBeUndefined();
  });

  it('never honours stray status and remove callbacks on a player surface (D-16)', async () => {
    const onStatusToggle = vi.fn();
    const onRemove = vi.fn();
    await mount(propsFor(playerInput(), { isGM: false, tokens: { tokens: { ...TOKENS }, onMove: vi.fn(), onStatusToggle, onRemove } }));
    expect(h.ui.onTokenStatusToggle).toBeUndefined();
    expect(h.ui.onTokenRemove).toBeUndefined();
  });
});

describe('EncounterHologram: armed placement is GM only (Phase 40 plan 10, D-04, D-16)', () => {
  const TOKENS: TokenState = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: [], image_url: '', room_id: 'command_center' },
  };
  const ARMED = { type: 'npc', name: 'Guard', imageUrl: '/x.png' } as const;

  it('a player surface with an armed token passes no placement, does not suspend the picker and mounts no layer', async () => {
    const onPlace = vi.fn();
    await mount(propsFor(playerInput(), { isGM: false, tokens: { tokens: { ...TOKENS }, onMove: vi.fn(), armed: ARMED, onPlace, onDisarm: vi.fn() } }));
    expect(h.ui.placement).toBeUndefined();
    expect(h.picker.suspended).toBeFalsy();
    expect(h.placementLayer).toBeNull();
    expect(h.ui.emptyLine ?? null).toBeNull();
  });

  it('gives a player no empty-state line, even with zero tokens', async () => {
    await mount(propsFor(playerInput(), { tokens: { tokens: {}, onMove: vi.fn() } }));
    expect(h.ui.emptyLine ?? null).toBeNull();
    expect(EMPTY_DECK_LINE).toBeTruthy();
  });
});

describe('EncounterHologram: shaft stubs on a player surface (Phase 40 plan 11, D-11, D-17, T-40-36)', () => {
  it('mounts the stub layer with the input, the viewer and the visibility, and gives the picker no shaft anchor', async () => {
    const input = shaftSource();
    await mount(propsFor(playerInput(), { shafts: { input } }));
    expect(h.shaftLayer).not.toBeNull();
    expect(h.shaftLayer.input).toBe(input);
    expect(h.shaftLayer.viewer).toBe('player');
    expect(h.picker.shafts ?? []).toEqual([]);
  });

  it('mounts no layer without shafts, and none for an input of another deck', async () => {
    await mount(propsFor(playerInput()));
    expect(h.shaftLayer).toBeNull();
    await mount(propsFor(playerInput(), { shafts: { input: shaftSource({ activeDeckId: 'elsewhere' }) } }));
    expect(h.shaftLayer).toBeNull();
  });

  it('drops a stray jump callback: a shaft pick does nothing on a player surface and no anchor exists', async () => {
    const onDeckJump = vi.fn();
    await mount(propsFor(playerInput(), { isGM: false, shafts: { input: shaftSource(), onDeckJump } }));
    expect(h.picker.shafts ?? []).toEqual([]);
    await act(async () => h.picker.onPick({ kind: 'shaft', id: 'S1|up', screen: { x: 0, y: 0 } }));
    expect(onDeckJump).not.toHaveBeenCalled();
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('keeps the same canvas content for an equal input in a fresh object (no bloom rebuild per poll)', async () => {
    const { rerender } = await mount(propsFor(playerInput(), { shafts: { input: shaftSource() } }));
    const renders = h.sceneRenders;
    const first = h.shaftLayer.input;
    await rerender(propsFor(playerInput(), { shafts: { input: shaftSource() } }));
    expect(h.sceneRenders).toBe(renders);
    expect(h.shaftLayer.input).toBe(first);
    await rerender(propsFor(playerInput(), { shafts: { input: shaftSource({ shaftSizes: { S1: { w: 2, h: 2 } } }) } }));
    expect(h.sceneRenders).toBeGreaterThan(renders);
  });
});

describe('EncounterHologram: a deck switch keeps the camera (plan 12, D-19, VIEW-07, VIEW-09)', () => {
  it('shares mode and rotation only: a deck-only change leaves the shared key identical, a projection or rotation change moves it', async () => {
    const input = playerInput();
    const props = propsFor(input);
    const { rerender } = await mount(props);
    expect(h.rig.sharedKey).toBe('top-down|0');
    await rerender({ ...props, deckId: 'deck_up', mapIdentity: 'base_alpha' });
    expect(h.rig.sharedKey).toBe('top-down|0');
    await rerender({ ...props, orientation: { projection: 'iso', rotationOffset: 0 } });
    expect(h.rig.sharedKey).toBe('orbit|0');
    await rerender({ ...props, orientation: { projection: 'iso', rotationOffset: 90 } });
    expect(h.rig.sharedKey).toBe('orbit|90');
  });

  it('hands the rig a pose context with the slug, projection, rotation offset and deck, and a storage or null', async () => {
    const props = propsFor(playerInput(), { orientation: { projection: 'iso', rotationOffset: 180 } });
    await mount(props);
    expect(h.rig.pose.wire).toEqual({ slug: 'base_alpha', projection: 'iso', rotationOffset: 180, deckId: 'main' });
    expect(h.rig.pose.storage === null || typeof h.rig.pose.storage.getItem === 'function').toBe(true);
  });
});

describe('EncounterHologram: the two-deck crossfade in the canvas (plan 12, D-09, D-10, VIEW-07)', () => {
  const countOf = (container: HTMLElement, id: string) => container.querySelectorAll(`[data-testid="${id}"]`).length;

  it('mounts one scene at rest, with no fade driver', async () => {
    const { container } = await mount(propsFor(playerInput(), { tokens: { tokens: { a: { x: 1, y: 1, type: 'player', name: 'A', status: 'active' } } as unknown as TokenState } }));
    expect(countOf(container, 'scene')).toBe(1);
    expect(countOf(container, 'fade-driver')).toBe(0);
  });

  it('mounts a passive outgoing scene with the old deck during a switch, then drops it on done', async () => {
    const tokens = (name: string) => ({ tokens: { a: { x: 1, y: 1, type: 'player', name, status: 'active' } } as unknown as TokenState });
    const props = propsFor(playerInput(), { tokens: tokens('A') });
    const { container, rerender } = await mount(props);
    await rerender({ ...props, deckId: 'deck_up', tokens: tokens('B') });

    expect(countOf(container, 'scene')).toBe(2);
    const maps = [...container.querySelectorAll('[data-testid="scene"]')].map((el) => el.getAttribute('data-map'));
    expect(maps).toEqual(['base_alpha|deck_up', 'base_alpha|main']);
    // The outgoing scene carries overlays and tokens only: one picker, label layer, tracker and drag layer in all.
    expect(countOf(container, 'picker')).toBe(1);
    expect(countOf(container, 'labels')).toBe(1);
    expect(countOf(container, 'tracker')).toBe(1);
    expect(countOf(container, 'drag-layer')).toBe(1);
    expect(countOf(container, 'placement-layer')).toBe(0);
    expect(countOf(container, 'shaft-layer')).toBe(0);
    expect(countOf(container, 'overlays')).toBe(2);
    expect(countOf(container, 'token-layer')).toBe(2);
    expect(countOf(container, 'fade-driver')).toBe(1);
    expect(h.driver.fade.current).toBe('deck_up');
    expect(h.driver.fade.outgoing).toBe('main');
    // The camera is not touched by the switch.
    expect(h.rig.sharedKey).toBe('top-down|0');

    await act(async () => h.driver.onDone(h.driver.fade.fade.startMs));
    expect(countOf(container, 'scene')).toBe(1);
    expect(countOf(container, 'fade-driver')).toBe(0);
  });

  it('never fades on the first paint', async () => {
    const { container } = await mount(propsFor(playerInput(), { deckId: 'deck_up' }));
    expect(countOf(container, 'scene')).toBe(1);
    expect(countOf(container, 'fade-driver')).toBe(0);
  });
});
