/**
 * EncounterHologram on the GM surface (Phase 39 plan 13, VIEW-03, VIEW-04, VIEW-05, DET-04, D-06, D-14). The same
 * mocked-canvas approach as the player composition test: WebGL does not exist in jsdom, so the canvas shell, the
 * scene, the overlays, the picker, the labels, the tracker, the rig and the DOM overlay UI are mocked and record the
 * props the tests assert. The ghost rules are asserted through the real overlay model.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, forwardRef, useEffect, useImperativeHandle, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { narrowToActiveDeck } from '../scene/activeDeck';
import { buildSceneModel } from '../scene/buildSceneModel';
import { gmOverlayInput } from '../scene/overlayInput';
import { buildOverlayModel } from '../scene/overlayModel';
import { playerSceneInput, type SceneInput } from '../scene/sceneInput';
import { EncounterHologram, type EncounterHologramProps } from '../EncounterHologram';
import { sceneFloorY } from '../scene/activeDeck';
import { ROOM_T } from '../scene/contract';
import { roomAnchors } from '../ui/roomPick';
import { EMPTY_DECK_LINE } from '../tokens/tokenPlacement';

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  sceneRenders: 0,
  uiRenders: 0,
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
  dragLayer: null as any,
  press: vi.fn(),
  placementLayer: null as any,
  shaftLayer: null as any,
  placementRenders: 0,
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
    return <div data-testid="scene">{props.children?.({ drawnRoomIds: h.drawn, doors: h.doors, root: { current: null } })}</div>;
  },
}));
vi.mock('../EncounterOverlays', () => ({
  EncounterOverlays: (props: any) => {
    h.overlays = props;
    const { onPoiAnchors } = props;
    useEffect(() => {
      onPoiAnchors?.(h.pois);
    }, [onPoiAnchors]);
    return null;
  },
}));
vi.mock('../tokens/TokenSceneLayer', () => ({ TokenSceneLayer: () => null }));
vi.mock('../tokens/TokenDragLayer', () => ({
  TokenDragLayer: forwardRef<{ press: (...args: unknown[]) => void }, any>(function TokenDragLayer(props, ref) {
    h.dragLayer = props;
    useImperativeHandle(ref, () => ({ press: h.press }));
    return null;
  }),
}));
vi.mock('../scene/ShaftStubLayer', () => ({
  ShaftStubLayer: (props: any) => {
    h.shaftLayer = props;
    return null;
  },
}));
vi.mock('../tokens/TokenPlacementLayer', () => ({
  TokenPlacementLayer: (props: any) => {
    h.placementLayer = props;
    h.placementRenders += 1;
    return null;
  },
}));
vi.mock('../ui/ScenePicker', () => ({
  ScenePicker: (props: any) => {
    h.picker = props;
    return null;
  },
}));
vi.mock('../ui/RoomLabelLayer', () => ({
  RoomLabelLayer: (props: any) => {
    h.labels = props;
    return null;
  },
}));
vi.mock('../ui/AnchorTracker', () => ({
  AnchorTracker: (props: any) => {
    h.tracker = props;
    return null;
  },
}));
vi.mock('../ui/EncounterOverlayUi', () => ({
  EncounterOverlayUi: (props: any) => {
    h.ui = props;
    h.uiRenders += 1;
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
  h.uiRenders = 0;
  h.placementLayer = null;
  h.shaftLayer = null;
  h.placementRenders = 0;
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


describe('EncounterHologram GM: callbacks open the write paths (Test 1)', () => {
  it('accepts door selections and gives the picker allowDoorPick true when the status callback is supplied', async () => {
    const onDoorStatusChange = vi.fn();
    h.doors = [{ id: 'door-a', position: [0, 0, 0], status: 'CLOSED', doorType: undefined, roomIds: [] }];
    await mount(propsFor(playerInput(), { isGM: true, onDoorStatusChange }));
    expect(h.picker.allowDoorPick).toBe(true);
    expect(h.picker.doors).toBe(h.doors);
    await act(async () => h.ui.store.select({ kind: 'door', id: 'door-a' }));
    expect(h.ui.store.getSnapshot().selection).toEqual({ kind: 'door', id: 'door-a' });
  });

  it('refuses door picks and selections without the callback, even for a GM viewer', async () => {
    await mount(propsFor(playerInput(), { isGM: true }));
    expect(h.picker.allowDoorPick).toBe(false);
    expect(h.picker.doors).toEqual([]);
    await act(async () => h.ui.store.select({ kind: 'door', id: 'door-a' }));
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('hands the overlay UI the same memoised callbacks it was given', async () => {
    const cbs = { onDoorStatusChange: vi.fn(), onVentsToggle: vi.fn(), onProjectionChange: vi.fn(), onRotate: vi.fn() };
    await mount(propsFor(playerInput(), { isGM: true, ...cbs }));
    for (const [name, fn] of Object.entries(cbs)) expect(h.ui[name]).toBe(fn);
  });
});

describe('EncounterHologram GM: the viewer is gm (Test 2)', () => {
  it('builds the canvas content with viewer gm, so hidden rooms are ghosts and the reveal hook is off', async () => {
    const input = playerInput();
    const hidden = { [input.decks[0].rooms[0].id]: false };
    const { container } = await mount(propsFor(input, { isGM: true, roomVisibility: hidden }));
    expect(byId(container, 'canvas')?.getAttribute('data-is-gm')).toBe('true');
    expect(h.scene.viewer).toBe('gm');
    expect(h.overlays.viewer).toBe('gm');
    expect(h.scene.roomVisibility).toEqual(hidden);
  });

  it('labels every named room for the GM, a hidden room as a ghost', async () => {
    const input = playerInput();
    h.drawn = new Set();
    const hiddenId = input.decks[0].rooms[0].id;
    const props = propsFor(input, { isGM: true, roomVisibility: { [hiddenId]: false } });
    await mount(props);
    const named = props.rooms.filter((r) => r.name).map((r) => r.id);
    expect(named.length).toBeGreaterThan(1);
    expect(h.labels.labels.map((l: { id: string }) => l.id).sort()).toEqual([...named].sort());
    expect(h.labels.labels.find((l: { id: string }) => l.id === hiddenId)?.ghost).toBe(true);
  });
});

describe('EncounterHologram GM: ghosts through the real overlay model (Test 3)', () => {
  const overlay = gmOverlayInput({
    deck_id: 'main',
    rooms: [
      { id: 'bridge', name: 'Bridge' },
      { id: 'vault', name: 'Vault' },
    ],
    details: [
      { id: 'in-bridge', room: 'bridge', points: [[0, 0], [1, 1]] },
      { id: 'in-vault', room: 'vault', points: [[0, 0], [1, 1]] },
    ],
    vents: [{ id: 'v1', points: [[0, 0], [2, 0]] }],
    poi: [
      { id: 'p-bridge', type: 'item', room: 'bridge', position: { x: 1, y: 1 }, name: 'A', icon: 'x' },
      { id: 'p-vault', type: 'item', room: 'vault', position: { x: 1, y: 1 }, name: 'B', icon: 'x' },
    ],
  });

  it('hands the overlays the GM adapter output unchanged for the GM viewer', async () => {
    expect(overlay).not.toBeNull();
    await mount(propsFor(playerInput(), { isGM: true, overlay }));
    expect(h.overlays.overlay.vents).toHaveLength(1);
    expect(h.overlays.overlay.poi).toHaveLength(2);
    expect(h.overlays.overlay.details).toHaveLength(2);
  });

  it('flags the hidden room items and the vents ghost while ventsVisible is false, and drops none', () => {
    const model = buildOverlayModel(overlay!, { kind: 'gm' }, { roomVisibility: { vault: false }, ventsVisible: false });
    expect(model.pois.map((p) => `${p.poi.id}:${p.ghost}`)).toEqual(['p-bridge:false', 'p-vault:true']);
    expect(model.detailGroups.map((g) => `${g.roomId}:${g.ghost}`)).toEqual(['bridge:false', 'vault:true']);
    expect(model.vents?.ghost).toBe(true);
    expect(model.vents?.entries).toHaveLength(1);
  });

  it('draws the vents solid once ventsVisible is true', () => {
    const model = buildOverlayModel(overlay!, { kind: 'gm' }, { roomVisibility: { vault: false }, ventsVisible: true });
    expect(model.vents?.ghost).toBe(false);
    expect(model.pois).toHaveLength(2);
  });
});

describe('EncounterHologram GM: the room pick (plan 17, U-01, U-02, U-03)', () => {
  it('Test 1: with isGM and onRoomToggle the picker, the store, the tracker and the overlay get the room path', async () => {
    const onRoomToggle = vi.fn();
    const input = playerInput();
    const hiddenId = input.decks[0].rooms[0].id;
    const props = propsFor(input, { isGM: true, onRoomToggle, roomVisibility: { [hiddenId]: false } });
    await mount(props);

    expect(h.picker.allowRoomPick).toBe(true);
    expect(h.picker.roomPick.rooms).toBe(props.rooms);
    expect(h.picker.roomPick.centre).toEqual(props.model.centre);
    expect(h.picker.roomPick.groundY).toBeCloseTo(sceneFloorY(props.model) + ROOM_T, 9);

    expect(h.ui.onRoomToggle).toBe(onRoomToggle);
    expect(h.ui.rooms.map((r: { id: string }) => r.id)).toEqual(props.rooms.map((r) => r.id));
    expect(h.ui.roomVisibility).toEqual({ [hiddenId]: false });

    await act(async () => h.ui.store.select({ kind: 'room', id: hiddenId }));
    expect(h.ui.store.getSnapshot().selection).toEqual({ kind: 'room', id: hiddenId });
    const floorOf = new Map<string, number>();
    for (const node of props.model.nodes) if (node.kind === 'room') floorOf.set(node.id, node.floorY);
    const expected = roomAnchors(props.rooms, props.model.centre!, (id) => floorOf.get(id) ?? sceneFloorY(props.model)).find((a) => a.id === hiddenId)!;
    expect(h.tracker.selected).toEqual({ id: expected.id, position: expected.position });
  });

  it('Test 2: isGM without onRoomToggle gets no room pick, no room data and a store that refuses a room, the door path unchanged', async () => {
    const onDoorStatusChange = vi.fn();
    await mount(propsFor(playerInput(), { isGM: true, onDoorStatusChange }));
    expect(h.picker.allowRoomPick).toBe(false);
    expect(h.picker.roomPick).toBeNull();
    expect(h.picker.allowDoorPick).toBe(true);
    expect(h.ui.onRoomToggle).toBeUndefined();
    expect(h.ui.rooms).toEqual([]);
    await act(async () => h.ui.store.select({ kind: 'room', id: 'r' }));
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('Test 4: identical props leave the canvas content alone, and a new onRoomToggle re-renders the hologram once without the canvas', async () => {
    const first = vi.fn();
    const input = playerInput();
    const props = propsFor(input, { isGM: true, onRoomToggle: first });
    const { rerender } = await mount(props);
    const scene = h.sceneRenders;
    const ui = h.uiRenders;
    await rerender({ ...propsFor(input, { isGM: true, onRoomToggle: first }) });
    expect(h.sceneRenders).toBe(scene);
    expect(h.uiRenders).toBe(ui);

    const second = vi.fn();
    await rerender({ ...propsFor(input, { isGM: true, onRoomToggle: second }) });
    expect(h.ui.onRoomToggle).toBe(second);
    expect(h.uiRenders).toBe(ui + 1);
    expect(h.sceneRenders).toBe(scene);
  });
});

describe('EncounterHologram GM: dragging tokens (Phase 40 plan 08, D-16)', () => {
  const TOKENS = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: [], image_url: '', room_id: 'command_center' },
    p: { type: 'player', x: 3, y: 3, name: 'Pat', status: [], image_url: '', room_id: 'command_center' },
    c: { type: 'creature', x: 4, y: 3, name: 'Xen', status: ['hidden'], image_url: '', room_id: 'command_center' },
  } as const;

  it('a GM surface with a move callback can drag every visible token, a hidden one included', async () => {
    const onMove = vi.fn();
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, onMove } }));
    expect(h.picker.tokens.map((t: { id: string }) => t.id).sort()).toEqual(['a', 'c', 'p']);
    expect([...h.picker.draggableIds].sort()).toEqual(['a', 'c', 'p']);
    expect(h.dragLayer.onMove).toBe(onMove);
    expect(h.dragLayer.viewer).toBe('gm');
  });

  it('a GM surface without a move callback has no drag', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any } }));
    expect(h.picker.draggableIds.size).toBe(0);
  });

  it('a token tap selects it on a GM surface', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, onMove: vi.fn() } }));
    await act(async () => h.dragLayer.onTap('a'));
    expect(h.ui.store.getSnapshot().selection).toEqual({ kind: 'token', id: 'a' });
  });
});

describe('EncounterHologram GM: the token card controls (Phase 40 plan 10, D-07, D-16)', () => {
  const TOKENS = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: [], image_url: '', room_id: 'command_center' },
    c: { type: 'creature', x: 4, y: 3, name: 'Xen', status: ['hidden'], image_url: '', room_id: 'command_center' },
  } as const;

  it('hands the overlay the surface status and remove callbacks unchanged on a GM surface', async () => {
    const onStatusToggle = vi.fn();
    const onRemove = vi.fn();
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, onMove: vi.fn(), onStatusToggle, onRemove } }));
    expect(h.ui.onTokenStatusToggle).toBe(onStatusToggle);
    expect(h.ui.onTokenRemove).toBe(onRemove);
  });

  it('gives the GM the lookup for a token in a hidden room and for a hidden-status token', async () => {
    await mount(
      propsFor(playerInput(), { isGM: true, roomVisibility: { command_center: false }, tokens: { tokens: { ...TOKENS } as any, onMove: vi.fn() } }),
    );
    expect(h.ui.tokenLookup('a')).toEqual(TOKENS.a);
    expect(h.ui.tokenLookup('c')).toEqual(TOKENS.c);
  });

  it('a surface with isGM false never gets the controls even if its object carries them', async () => {
    await mount(
      propsFor(playerInput(), { isGM: false, tokens: { tokens: { ...TOKENS } as any, onStatusToggle: vi.fn(), onRemove: vi.fn() } }),
    );
    expect(h.ui.onTokenStatusToggle).toBeUndefined();
    expect(h.ui.onTokenRemove).toBeUndefined();
  });
});

describe('EncounterHologram GM: armed placement (Phase 40 plan 10, D-04, D-16, D-20)', () => {
  const TOKENS = {
    a: { type: 'npc', x: 2, y: 3, name: 'Ash', status: [], image_url: '', room_id: 'command_center' },
  } as const;
  const ARMED = { type: 'npc', name: 'Guard', imageUrl: '/x.png' } as const;

  it('suspends the picker, mounts the layer and gives the overlay the placement with a cancel that disarms', async () => {
    const onDisarm = vi.fn();
    const onPlace = vi.fn();
    const props = propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, armed: ARMED, onPlace, onDisarm } });
    await mount(props);
    expect(h.picker.suspended).toBe(true);
    expect(h.placementLayer).not.toBeNull();
    expect(h.placementLayer.armed).toEqual(ARMED);
    expect(h.placementLayer.onPlace).toBe(onPlace);
    expect(h.placementLayer.onDisarm).toBe(onDisarm);
    expect(h.placementLayer.centre).toBe(props.model.centre);
    expect(h.placementLayer.floorY).toBe(sceneFloorY(props.model));
    expect(h.ui.placement.armed).toEqual(ARMED);
    h.ui.placement.onCancel();
    expect(onDisarm).toHaveBeenCalledTimes(1);
  });

  it('shares the content handle with the token layer content', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, armed: ARMED, onPlace: vi.fn(), onDisarm: vi.fn() } }));
    expect(h.placementLayer.handleRef).toBeDefined();
    expect(h.placementLayer.handleRef).toBe(h.dragLayer.handleRef);
  });

  it('with no armed token the picker is not suspended and no layer is mounted', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, armed: null, onPlace: vi.fn(), onDisarm: vi.fn() } }));
    expect(h.picker.suspended).toBeFalsy();
    expect(h.placementLayer).toBeNull();
    expect(h.ui.placement).toBeUndefined();
  });

  it('mounts the layer only when an onPlace callback exists', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, armed: ARMED, onDisarm: vi.fn() } }));
    expect(h.placementLayer).toBeNull();
    expect(h.picker.suspended).toBeFalsy();
  });

  it('does not re-render the canvas for an identical arming, and does when a different token is armed', async () => {
    const onPlace = vi.fn();
    const onDisarm = vi.fn();
    const input = playerInput();
    const make = (armed: typeof ARMED | { type: 'npc'; name: string; imageUrl: string }) =>
      propsFor(input, { isGM: true, tokens: { tokens: { ...TOKENS } as any, armed, onPlace, onDisarm } });
    const { rerender } = await mount(make(ARMED));
    const scene = h.sceneRenders;
    await rerender(make({ ...ARMED }));
    expect(h.sceneRenders).toBe(scene);
    await rerender(make({ type: 'npc', name: 'Other', imageUrl: '/y.png' }));
    expect(h.placementLayer.armed.name).toBe('Other');
  });

  it('shows the empty-state line only for a GM with zero tokens and nothing armed', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: {}, onPlace: vi.fn(), onDisarm: vi.fn() } }));
    expect(h.ui.emptyLine).toBe(EMPTY_DECK_LINE);
  });

  it('shows no empty-state line with any token, or while armed', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: { ...TOKENS } as any, onPlace: vi.fn() } }));
    expect(h.ui.emptyLine ?? null).toBeNull();
  });

  it('shows no empty-state line while a token is armed on an empty deck', async () => {
    await mount(propsFor(playerInput(), { isGM: true, tokens: { tokens: {}, armed: ARMED, onPlace: vi.fn(), onDisarm: vi.fn() } }));
    expect(h.ui.emptyLine ?? null).toBeNull();
  });
});

describe('EncounterHologram GM: shaft stubs and the deck jump (Phase 40 plan 11, D-11, D-18, T-40-36, T-40-37)', () => {
  it('gives the picker one anchor per tappable stub and jumps to the target deck on a shaft pick', async () => {
    const onDeckJump = vi.fn();
    await mount(propsFor(playerInput(), { isGM: true, shafts: { input: shaftSource(), onDeckJump } }));
    expect(h.shaftLayer.viewer).toBe('gm');
    expect(h.picker.shafts.map((a: { id: string }) => a.id)).toEqual(['S1|up']);
    await act(async () => h.picker.onPick({ kind: 'shaft', id: 'S1|up', screen: { x: 1, y: 1 } }));
    expect(onDeckJump).toHaveBeenCalledTimes(1);
    expect(onDeckJump).toHaveBeenCalledWith('deck_up');
    // A shaft tap selects nothing: no card opens.
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('gives no anchor and no jump without the callback (a frozen bundle), though the stubs are still drawn', async () => {
    await mount(propsFor(playerInput(), { isGM: true, shafts: { input: shaftSource() } }));
    expect(h.shaftLayer).not.toBeNull();
    expect(h.picker.shafts ?? []).toEqual([]);
    await act(async () => h.picker.onPick({ kind: 'shaft', id: 'S1|up', screen: { x: 1, y: 1 } }));
    expect(h.ui.store.getSnapshot().selection).toBeNull();
  });

  it('gives no anchor for a stub with no target, and a pick of an unknown id jumps nowhere', async () => {
    const onDeckJump = vi.fn();
    const noTarget = shaftSource({ decks: [{ id: 'main', level: 1, poi: [{ id: 's', shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 }, room: 'command_center' }] }], continuations: [{ shaft: 'S1', direction: 'up' }] });
    await mount(propsFor(playerInput(), { isGM: true, shafts: { input: noTarget, onDeckJump } }));
    expect(h.picker.shafts ?? []).toEqual([]);
    await act(async () => h.picker.onPick({ kind: 'shaft', id: 'S1|up', screen: { x: 1, y: 1 } }));
    await act(async () => h.picker.onPick({ kind: 'shaft', id: 'nope', screen: { x: 1, y: 1 } }));
    expect(onDeckJump).not.toHaveBeenCalled();
  });

  it('the jump callback is part of the memo: a new callback reaches the picker pick', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const input = shaftSource();
    const { rerender } = await mount(propsFor(playerInput(), { isGM: true, shafts: { input, onDeckJump: first } }));
    await rerender(propsFor(playerInput(), { isGM: true, shafts: { input: shaftSource(), onDeckJump: second } }));
    await act(async () => h.picker.onPick({ kind: 'shaft', id: 'S1|up', screen: { x: 1, y: 1 } }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('deck_up');
  });
});
