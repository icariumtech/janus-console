/**
 * Hide retention tracer (Phase 39 plan 18, gap G-39-6, U-01, U-02).
 *
 * One room (vault), one door (dv), one POI (p-vault), one detail line, one hide, player viewer, through the REAL
 * scene controller, the REAL content builder, the REAL overlay model and the REAL EncounterOverlays. Only WebGL
 * edges are mocked (useThree, the icon textures and the overlay content builder, which records its argument).
 * On a player display a hiding room keeps its door bar, door anchor, POI and detail group until its fall ends.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import * as THREE from 'three';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import type { RoomAnimEntry } from '@/components/domain/encounter/animation/useRoomRevealAnimations';
import type { PoiData, RoomVisibilityState } from '@/types/encounterMap';

const { builtCalls, invalidateMock } = vi.hoisted(() => ({
  builtCalls: [] as { overlay: unknown; doors: readonly unknown[] }[],
  invalidateMock: (() => {}) as () => void,
}));

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: unknown) => unknown) => {
    const state = { invalidate: invalidateMock, viewport: { dpr: 1 } };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../scene/iconTextures', () => ({
  createIconProvider: () => ({
    dispose() {},
    doorGlyph: () => null,
    poi: () => null,
    fallback: () => null,
  }),
}));

vi.mock('../scene/overlayContent', () => ({
  buildOverlayContent: (arg: { overlay: OverlayModel; doors: readonly DoorAnchor[] }) => {
    builtCalls.push({ overlay: arg.overlay, doors: arg.doors });
    return { root: new THREE.Group(), poiAnchors: [], stats: { drawCalls: 0 }, setDpr() {}, dispose() {} };
  },
}));

import { EncounterOverlays } from '../EncounterOverlays';
import type { SceneDoorNode, SceneModel, SceneNode, SceneRoomNode } from '../scene/buildSceneModel';
import type { DoorAnchor } from '../scene/buildEncounterContent';
import type { EncounterOverlayInput } from '../scene/overlayInput';
import type { OverlayModel } from '../scene/overlayModel';
import { createSceneController, type SceneController } from '../scene/sceneController';

const CENTRE = { cx: 0, cy: 0 };

function room(id: string, x: number): SceneRoomNode {
  return {
    kind: 'room',
    id,
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'room', room_id: id, deck_id: 'd1' },
    geometry: { rects: [{ x, y: 0, w: 3, h: 2 }] },
  };
}

function door(id: string, x: number, rooms: string): SceneDoorNode {
  return {
    kind: 'door',
    id,
    floorY: 0,
    revealed: true,
    userData: { janus_type: 'door', door_id: id, rooms, door_type: 'standard', deck_id: 'd1' },
    x,
    y: 1,
    angle: 90,
    width: 1,
    status: 'CLOSED',
  };
}

function modelOf(nodes: SceneNode[], key: string): SceneModel {
  return { rotationDeg: 0, centre: CENTRE, deckSpacing: 3.2, lowestLevel: 0, stackHeight: 3.2, nodes, fault: null, key };
}

function entry(anim: RevealAnim, delayMs: number): RoomAnimEntry {
  return { anim, delayMs };
}

function poi(id: string, roomId: string): PoiData {
  return { id, type: 'item', room: roomId, position: { x: 1, y: 1 }, name: id, icon: 'terminal' };
}

function overlayWith(vaultPoi: boolean): EncounterOverlayInput {
  return {
    deckId: 'd1',
    rooms: [
      { id: 'a', name: 'A' },
      { id: 'vault', name: 'Vault' },
    ],
    details: [{ id: 'line-vault', room: 'vault', points: [[0, 0], [1, 1]] }],
    vents: [],
    poi: vaultPoi ? [poi('p-a', 'a'), poi('p-vault', 'vault')] : [poi('p-a', 'a')],
  };
}

let mounted: { root: Root }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  builtCalls.length = 0;
  // The mounted <primitive> element is unknown to react-dom: one expected, harmless message.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  for (const { root } of mounted) await act(async () => root.unmount());
  mounted = [];
  vi.restoreAllMocks();
});

const poiIds = (m: OverlayModel) => m.pois.map((p) => p.poi.id).sort().join(',');
const groupIds = (m: OverlayModel) => m.detailGroups.map((g) => g.roomId ?? 'exterior').join(',');
const lastBuilt = () => builtCalls[builtCalls.length - 1] as { overlay: OverlayModel; doors: readonly DoorAnchor[] };
const hasDoorBucket = (controller: SceneController) => {
  let found = false;
  controller.content()?.root.traverse((o) => {
    if (o.userData?.janus_bucket === 'door') found = true;
  });
  return found;
};

interface Harness {
  controller: SceneController;
  /** Tick the controller, then render the overlays with what the controller reports (as EncounterScene does). */
  frame(ms: number, overlay: EncounterOverlayInput, roomVisibility: RoomVisibilityState): Promise<void>;
}

async function harness(): Promise<Harness> {
  const controller = createSceneController();
  const container = document.createElement('div');
  const root = createRoot(container);
  mounted.push({ root });
  return {
    controller,
    async frame(ms, overlay, roomVisibility) {
      controller.tick(ms);
      await act(async () => {
        root.render(
          <EncounterOverlays
            overlay={overlay}
            viewer="player"
            roomVisibility={roomVisibility}
            ventsVisible={false}
            doorStatus={{}}
            drawnRoomIds={controller.drawnRoomIds()}
            doors={controller.doors()}
            centre={CENTRE}
            floorY={0}
          />,
        );
      });
    },
  };
}

describe('hide retention tracer (G-39-6)', () => {
  it('Test 1: before the hide the door, the POI and the detail line of the vault are all drawn', async () => {
    const h = await harness();
    h.controller.setInputs({
      model: modelOf([room('a', 0), room('vault', 20), door('dv', 21, 'vault')], 'with'),
      viewer: 'player',
      entries: new Map(),
      reducedMotion: false,
    });
    await h.frame(0, overlayWith(true), {});
    expect(hasDoorBucket(h.controller)).toBe(true);
    expect(h.controller.doors().map((d) => d.id)).toEqual(['dv']);
    expect(poiIds(lastBuilt().overlay)).toBe('p-a,p-vault');
    expect(groupIds(lastBuilt().overlay)).toContain('vault');
    h.controller.dispose();
  });

  it('Test 2: mid-fall the vault keeps its door bar, door anchor, POI and detail group', async () => {
    const h = await harness();
    h.controller.setInputs({
      model: modelOf([room('a', 0), room('vault', 20), door('dv', 21, 'vault')], 'with'),
      viewer: 'player',
      entries: new Map(),
      reducedMotion: false,
    });
    await h.frame(0, overlayWith(true), {});

    // The GM hides the vault: the scene model loses the room and its door, the server withholds the POI only.
    h.controller.setInputs({
      model: modelOf([room('a', 0)], 'without'),
      viewer: 'player',
      roomVisibility: { vault: false },
      entries: new Map([['vault', entry('hiding', 0)]]),
      reducedMotion: false,
    });
    await h.frame(1000, overlayWith(false), { vault: false });
    await h.frame(1100, overlayWith(false), { vault: false });

    expect(h.controller.drawnRoomIds().has('vault')).toBe(true);
    expect(h.controller.doors().map((d) => d.id)).toEqual(['dv']);
    expect(hasDoorBucket(h.controller)).toBe(true);
    const built = lastBuilt();
    expect(poiIds(built.overlay)).toBe('p-a,p-vault');
    expect(groupIds(built.overlay)).toContain('vault');
    expect(built.doors.map((d) => d.id)).toEqual(['dv']);
    h.controller.dispose();
  });

  it('Test 3: once the fall is over the door, the POI and the detail group are gone, the other room stays', async () => {
    const h = await harness();
    h.controller.setInputs({
      model: modelOf([room('a', 0), room('vault', 20), door('dv', 21, 'vault')], 'with'),
      viewer: 'player',
      entries: new Map(),
      reducedMotion: false,
    });
    await h.frame(0, overlayWith(true), {});
    h.controller.setInputs({
      model: modelOf([room('a', 0)], 'without'),
      viewer: 'player',
      roomVisibility: { vault: false },
      entries: new Map([['vault', entry('hiding', 0)]]),
      reducedMotion: false,
    });
    await h.frame(1000, overlayWith(false), { vault: false });
    await h.frame(1100, overlayWith(false), { vault: false });
    await h.frame(1450, overlayWith(false), { vault: false });

    for (const { ms, entries } of [
      { ms: 1450, entries: new Map([['vault', entry('hiding', 0)]]) },
      { ms: 1600, entries: new Map<string, RoomAnimEntry>() },
    ]) {
      h.controller.setInputs({
        model: modelOf([room('a', 0)], 'without'),
        viewer: 'player',
        roomVisibility: { vault: false },
        entries,
        reducedMotion: false,
      });
      await h.frame(ms, overlayWith(false), { vault: false });
      expect(h.controller.drawnRoomIds().has('vault')).toBe(false);
      expect(h.controller.doors()).toEqual([]);
      expect(hasDoorBucket(h.controller)).toBe(false);
      const built = lastBuilt();
      expect(poiIds(built.overlay)).toBe('p-a');
      expect(groupIds(built.overlay)).not.toContain('vault');
      expect(built.doors).toEqual([]);
    }
    h.controller.dispose();
  });
});
