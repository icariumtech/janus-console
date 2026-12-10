/**
 * overlayContent — detail linework, vents, POI decals and door icon sprites merged into a few objects
 * (Phase 39 plan 10, D-07, D-08, D-10, DET-04, VIEW-04, VIEW-05, VIEW-08).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { DetailEntry, GridRoom, PoiData, PoiType, VentPath } from '@/types/encounterMap';
import { COLORS, DETAIL_FILL_OPACITY } from '@/components/domain/encounter/renderer/mapColors';
import { buildEncounterContent, type DoorAnchor } from '../buildEncounterContent';
import { buildSceneModel } from '../buildSceneModel';
import { narrowToActiveDeck } from '../activeDeck';
import { DOOR_H, DOOR_STATUSES, gridToWorld, ROOM_T, type Centre, type DoorStatus } from '../contract';
import { countContentDrawCalls, countDrawCalls, DRAW_CALL_BUDGET } from '../drawBudget';
import { detailFillPositions, detailLinePositions } from '../generate/details';
import { doorIconSpec } from '../generate/doorIcons';
import { VENT_LIFT } from '../generate/vents';
import { createIconProvider, type IconProvider } from '../iconTextures';
import { createNodeGeometryCache } from '../nodeGeometryCache';
import { buildOverlayContent, isShaftStopPoi, type OverlayContent } from '../overlayContent';
import type { EncounterOverlayInput } from '../overlayInput';
import { buildOverlayModel, type OverlayModel } from '../overlayModel';
import { gmSceneInput } from '../sceneInput';
import { deckById, loadShip } from './helpers/deckplanFixture';

const CENTRE: Centre = { cx: 0, cy: 0 };
const GHOST = 0.22;

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const TABLE: Record<string, string> = Object.fromEntries(
  ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => [n, `<path d="M0 0" fill="currentColor"/>`]),
);

function iconProvider(): IconProvider {
  return createIconProvider({ table: TABLE, rasterise: () => new THREE.Texture(), makeCanvas: () => null });
}

const EMPTY: OverlayModel = { detailGroups: [], vents: null, pois: [] };

function build(
  overlay: Partial<OverlayModel> = {},
  extra: { doors?: DoorAnchor[]; ghostDoorIds?: Set<string>; icons?: IconProvider; dpr?: number; floorY?: number } = {},
): OverlayContent {
  return buildOverlayContent({
    overlay: { ...EMPTY, ...overlay },
    centre: CENTRE,
    floorY: extra.floorY ?? 0,
    doors: extra.doors ?? [],
    ghostDoorIds: extra.ghostDoorIds ?? new Set(),
    icons: extra.icons ?? iconProvider(),
    dpr: extra.dpr ?? 1,
  });
}

/** Every object under the root with this overlay tag. */
function tagged(content: OverlayContent, kind: string): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  content.root.traverse((o) => {
    if (o.userData?.janus_overlay === kind) out.push(o);
  });
  return out;
}

const square = (x: number, filled = false): DetailEntry => ({
  points: [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1]],
  closed: true,
  filled,
});

function posCount(object: THREE.Object3D): number {
  return (object as THREE.Mesh).geometry.getAttribute('position').count;
}

function poi(id: string, icon: string, x: number, y: number, type: PoiType = 'objective'): PoiData {
  return { id, type, room: 'a', position: { x, y }, name: id, icon };
}

function door(id: string, status: DoorStatus, x = 0): DoorAnchor {
  return { id, position: [x, DOOR_H / 2, 0], status, doorType: 'standard', roomIds: ['a', 'b'] };
}

describe('empty overlay', () => {
  it('draws no objects at all', () => {
    const content = build();
    expect(content.root.children).toHaveLength(0);
    expect(content.stats.drawCalls).toBe(0);
    expect(content.poiAnchors).toEqual([]);
  });
});

describe('details (Test 1)', () => {
  it('merges the normal groups into one LineSegments and the ghost groups into a second at 0.22', () => {
    const groups = [
      { roomId: null, entries: [square(0)], ghost: false },
      { roomId: 'a', entries: [square(2), square(4)], ghost: false },
      { roomId: 'b', entries: [square(6)], ghost: false },
      { roomId: 'h', entries: [square(8)], ghost: true },
    ];
    const content = build({ detailGroups: groups });
    const lines = tagged(content, 'detail') as THREE.LineSegments[];
    expect(lines).toHaveLength(2);
    const normal = lines.find((l) => l.userData.ghost === false)!;
    const ghost = lines.find((l) => l.userData.ghost === true)!;
    const expectedNormal = groups.slice(0, 3).reduce((n, g) => n + detailLinePositions(g.entries, CENTRE, 0).length / 3, 0);
    expect(posCount(normal)).toBe(expectedNormal);
    expect(posCount(ghost)).toBe(detailLinePositions(groups[3].entries, CENTRE, 0).length / 3);
    expect((normal.material as THREE.LineBasicMaterial).color.getHexString()).toBe(new THREE.Color(COLORS.detail).getHexString());
    expect((normal.material as THREE.LineBasicMaterial).opacity).toBe(1);
    expect((ghost.material as THREE.LineBasicMaterial).opacity).toBeCloseTo(GHOST, 5);
  });

  it('merges filled shapes into one fill mesh at 0.25 and a ghost fill at 0.25 times 0.22', () => {
    const groups = [
      { roomId: 'a', entries: [square(0, true), square(2, true)], ghost: false },
      { roomId: 'h', entries: [square(4, true)], ghost: true },
    ];
    const content = build({ detailGroups: groups });
    const fills = tagged(content, 'detail-fill') as THREE.Mesh[];
    expect(fills).toHaveLength(2);
    const normal = fills.find((f) => f.userData.ghost === false)!;
    const ghost = fills.find((f) => f.userData.ghost === true)!;
    expect(posCount(normal)).toBe(detailFillPositions(groups[0].entries, CENTRE, 0).length / 3);
    expect((normal.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(DETAIL_FILL_OPACITY, 5);
    expect((ghost.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(DETAIL_FILL_OPACITY * GHOST, 5);
  });

  it('draws no fill object for outline-only details', () => {
    const content = build({ detailGroups: [{ roomId: 'a', entries: [square(0)], ghost: false }] });
    expect(tagged(content, 'detail-fill')).toHaveLength(0);
    expect(tagged(content, 'detail')).toHaveLength(1);
  });
});

describe('vents (Test 2)', () => {
  const vent: VentPath = { id: 'v1', points: [[0, 0], [3, 0], [3, 3]] };

  it('draws revealed vents in the vent colour at the slab top plus the vent lift', () => {
    const content = build({ vents: { entries: [vent], ghost: false } }, { floorY: 2 });
    const lines = tagged(content, 'vent') as THREE.LineSegments[];
    expect(lines).toHaveLength(1);
    expect((lines[0].material as THREE.LineBasicMaterial).color.getHexString()).toBe(new THREE.Color(COLORS.vent).getHexString());
    expect(lines[0].geometry.getAttribute('position').getY(0)).toBeCloseTo(2 + ROOM_T + VENT_LIFT, 5);
  });

  it('draws ghost vents in the hidden vent colour', () => {
    const content = build({ vents: { entries: [vent], ghost: true } });
    const lines = tagged(content, 'vent') as THREE.LineSegments[];
    expect(lines).toHaveLength(1);
    expect((lines[0].material as THREE.LineBasicMaterial).color.getHexString()).toBe(new THREE.Color(COLORS.ventHidden).getHexString());
  });

  it('draws nothing for null vents (the player while hidden)', () => {
    expect(tagged(build({ vents: null }), 'vent')).toHaveLength(0);
  });
});

describe('POI decals (Test 3)', () => {
  const pois = [
    { poi: poi('p1', 'a', 1, 2, 'hazard'), ghost: false },
    { poi: poi('p2', 'a', 3, 4, 'objective'), ghost: false },
    { poi: poi('p3', 'a', 5, 6, 'item'), ghost: false },
    { poi: poi('p4', 'b', 7, 8, 'npc'), ghost: false },
    { poi: poi('p5', 'b', 9, 10, 'player'), ghost: false },
  ];

  it('groups five POIs over two icons into two InstancedMesh objects of 3 and 2', () => {
    const content = build({ pois });
    const meshes = tagged(content, 'poi') as THREE.InstancedMesh[];
    expect(meshes).toHaveLength(2);
    expect(meshes.map((m) => m.count).sort()).toEqual([2, 3]);
  });

  it('places each decal flat at the world position, 0.8 across, above the slab top', () => {
    const icons = iconProvider();
    const content = build({ pois }, { icons, floorY: 1 });
    const mesh = (tagged(content, 'poi') as THREE.InstancedMesh[]).find((m) => m.count === 3)!;
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    const [wx, wz] = gridToWorld(1, 2, CENTRE);
    expect(m.elements[12]).toBeCloseTo(wx, 5);
    expect(m.elements[13]).toBeCloseTo(1 + ROOM_T + 0.03, 5);
    expect(m.elements[14]).toBeCloseTo(wz, 5);
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(0.8, 5);
    expect(size.z).toBeCloseTo(0.8, 5);
    expect(size.y).toBeCloseTo(0, 5);
    expect(mesh.geometry.getAttribute('normal').getY(0)).toBeCloseTo(1, 5);
    expect((mesh.material as THREE.MeshBasicMaterial).map).toBe(icons.poi('a'));
  });

  it('colours each instance by POI type: hazard, objective amber, item bright teal, other teal', () => {
    const content = build({ pois });
    const first = (tagged(content, 'poi') as THREE.InstancedMesh[]).find((m) => m.count === 3)!;
    const second = (tagged(content, 'poi') as THREE.InstancedMesh[]).find((m) => m.count === 2)!;
    const c = new THREE.Color();
    const hex = (mesh: THREE.InstancedMesh, i: number) => (mesh.getColorAt(i, c), c.getHexString());
    expect(hex(first, 0)).toBe(new THREE.Color(COLORS.hazard).getHexString());
    expect(hex(first, 1)).toBe(new THREE.Color(COLORS.amber).getHexString());
    expect(hex(first, 2)).toBe(new THREE.Color(COLORS.tealBright).getHexString());
    expect(hex(second, 0)).toBe(new THREE.Color(COLORS.teal).getHexString());
    expect(hex(second, 1)).toBe(new THREE.Color(COLORS.teal).getHexString());
  });

  it('puts a ghost POI in a separate InstancedMesh at opacity 0.22', () => {
    const content = build({ pois: [...pois.slice(0, 2), { poi: poi('g1', 'a', 0, 0), ghost: true }] });
    const meshes = tagged(content, 'poi') as THREE.InstancedMesh[];
    expect(meshes).toHaveLength(2);
    const ghost = meshes.find((m) => m.userData.ghost === true)!;
    expect(ghost.count).toBe(1);
    expect((ghost.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(GHOST, 5);
    expect((meshes.find((m) => m.userData.ghost === false)!.material as THREE.MeshBasicMaterial).opacity).toBe(1);
  });

  it('lists one anchor per POI with its world position, id and ghost flag', () => {
    const content = build({ pois: [...pois, { poi: poi('g1', 'a', 11, 12), ghost: true }] }, { floorY: 1 });
    expect(content.poiAnchors).toHaveLength(6);
    const p2 = content.poiAnchors.find((a) => a.id === 'p2')!;
    const [wx, wz] = gridToWorld(3, 4, CENTRE);
    expect(p2.position[0]).toBeCloseTo(wx, 5);
    expect(p2.position[2]).toBeCloseTo(wz, 5);
    expect(p2.position[1]).toBeCloseTo(1 + ROOM_T + 0.03, 5);
    expect(p2.ghost).toBe(false);
    expect(p2.poi.name).toBe('p2');
    expect(content.poiAnchors.find((a) => a.id === 'g1')!.ghost).toBe(true);
  });
});

describe('shaft stop POIs (plan 40-04, D-23)', () => {
  const shaftPoi = (id: string, icon: string, shaft?: string): PoiData => ({ ...poi(id, icon, 4, 4, 'objective'), ...(shaft === undefined ? {} : { shaft }) });
  const item = (p: PoiData, ghost = false) => ({ poi: p, ghost });

  it('draws no decal and no anchor for a ladder shaft stop, only for the ordinary POI', () => {
    const content = build({ pois: [item(shaftPoi('s1', 'ladder', 'S1')), item(poi('p1', 'a', 1, 2))] });
    const meshes = tagged(content, 'poi') as THREE.InstancedMesh[];
    expect(meshes).toHaveLength(1);
    expect(meshes[0].count).toBe(1);
    expect(content.poiAnchors.map((a) => a.id)).toEqual(['p1']);
  });

  it('skips an elevator stop too, but draws a ladder icon with no shaft id', () => {
    const content = build({
      pois: [item(shaftPoi('e1', 'elevator', 'E1')), item(shaftPoi('e2', 'elevator to top', 'E1')), item(shaftPoi('l1', 'ladder'))],
    });
    expect(content.poiAnchors.map((a) => a.id)).toEqual(['l1']);
    expect((tagged(content, 'poi') as THREE.InstancedMesh[]).reduce((n, m) => n + m.count, 0)).toBe(1);
  });

  it('keeps a POI that has a shaft id but a non-shaft icon, or an empty shaft id', () => {
    const content = build({ pois: [item(shaftPoi('c1', 'a', 'S1')), item(shaftPoi('c2', 'ladder', ''))] });
    expect(content.poiAnchors.map((a) => a.id).sort()).toEqual(['c1', 'c2']);
  });

  it('draws no POI object and no anchor when every POI is a shaft stop, other draws unchanged', () => {
    const only = build({ pois: [item(shaftPoi('s1', 'ladder', 'S1')), item(shaftPoi('s2', 'elevator', 'S2'), true)] });
    expect(tagged(only, 'poi')).toHaveLength(0);
    expect(only.poiAnchors).toEqual([]);
    expect(only.stats.drawCalls).toBe(0);
    const withDoor = build({ pois: [item(shaftPoi('s1', 'ladder', 'S1'))] }, { doors: [door('d1', 'OPEN')] });
    const doorOnly = build({}, { doors: [door('d1', 'OPEN')] });
    expect(withDoor.stats.drawCalls).toBe(doorOnly.stats.drawCalls);
  });

  it('isShaftStopPoi follows the stop definition and never throws', () => {
    expect(isShaftStopPoi(shaftPoi('a', 'ladder top', 'S'))).toBe(true);
    expect(isShaftStopPoi(shaftPoi('a', 'elevator to bottom', 'S'))).toBe(true);
    expect(isShaftStopPoi(shaftPoi('a', 'ladder'))).toBe(false);
    expect(isShaftStopPoi(shaftPoi('a', 'a', 'S'))).toBe(false);
    expect(isShaftStopPoi({ ...shaftPoi('a', 'ladder', 'S'), shaft: 3 } as unknown as PoiData)).toBe(false);
    expect(isShaftStopPoi(null as unknown as PoiData)).toBe(false);
  });
});

describe('unknown POI icon (Test 4)', () => {
  it('draws the fallback texture and warns once for any number of POIs with that name', () => {
    const icons = iconProvider();
    const content = build(
      { pois: [{ poi: poi('p1', 'nope', 0, 0), ghost: false }, { poi: poi('p2', 'nope', 1, 1), ghost: false }] },
      { icons },
    );
    const meshes = tagged(content, 'poi') as THREE.InstancedMesh[];
    expect(meshes).toHaveLength(1);
    expect(meshes[0].count).toBe(2);
    expect((meshes[0].material as THREE.MeshBasicMaterial).map).toBe(icons.fallback());
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('door icons (Test 5)', () => {
  const doors = [door('d1', 'OPEN', 0), door('d2', 'CLOSED', 1), door('d3', 'CLOSED', 2), door('d4', 'LOCKED', 3)];

  it('draws one Points per status present, not per door', () => {
    const content = build({}, { doors });
    const points = tagged(content, 'door-icon') as THREE.Points[];
    expect(points).toHaveLength(3);
    const byStatus = Object.fromEntries(points.map((p) => [p.userData.status, posCount(p)]));
    expect(byStatus).toEqual({ OPEN: 1, CLOSED: 2, LOCKED: 1 });
  });

  it('configures each material as a screen-facing 16 px sprite with the status glyph and colour', () => {
    const icons = iconProvider();
    const content = build({}, { doors, icons });
    const points = tagged(content, 'door-icon') as THREE.Points[];
    const maps = new Set<THREE.Texture | null>();
    for (const p of points) {
      const material = p.material as THREE.PointsMaterial;
      const spec = doorIconSpec(p.userData.status);
      expect(material.sizeAttenuation).toBe(false);
      expect(material.depthTest).toBe(false);
      expect(material.size).toBe(16);
      expect(material.color.getHexString()).toBe(new THREE.Color(spec.colour).getHexString());
      expect(material.map).toBe(icons.doorGlyph(spec.status));
      maps.add(material.map);
    }
    expect(maps.size).toBe(3);
  });

  it('lifts each point above the bar centre by half the door height plus 0.2', () => {
    const content = build({}, { doors: [door('d1', 'OPEN', 4)] });
    const p = (tagged(content, 'door-icon') as THREE.Points[])[0];
    const attr = p.geometry.getAttribute('position');
    expect(attr.getX(0)).toBeCloseTo(4, 5);
    expect(attr.getY(0)).toBeCloseTo(DOOR_H / 2 + DOOR_H / 2 + 0.2, 5);
  });

  it('colours LOCKED amber and SEALED and DAMAGED hazard', () => {
    const content = build({}, { doors: [door('a', 'LOCKED'), door('b', 'SEALED'), door('c', 'DAMAGED')] });
    const colour = (status: string) =>
      ((tagged(content, 'door-icon') as THREE.Points[]).find((p) => p.userData.status === status)!.material as THREE.PointsMaterial).color.getHexString();
    expect(colour('LOCKED')).toBe(new THREE.Color(COLORS.amber).getHexString());
    expect(colour('SEALED')).toBe(new THREE.Color(COLORS.hazard).getHexString());
    expect(colour('DAMAGED')).toBe(new THREE.Color(COLORS.hazard).getHexString());
  });

  it('draws no icon object for a deck with zero doors', () => {
    expect(tagged(build({}, { doors: [] }), 'door-icon')).toHaveLength(0);
  });
});

describe('device pixel ratio (Test 6)', () => {
  it('scales every Points size by the ratio and restores it', () => {
    const content = build({}, { doors: [door('a', 'OPEN'), door('b', 'LOCKED')], dpr: 2 });
    const sizes = () => (tagged(content, 'door-icon') as THREE.Points[]).map((p) => (p.material as THREE.PointsMaterial).size);
    expect(sizes()).toEqual([32, 32]);
    content.setDpr(1.5);
    expect(sizes()).toEqual([24, 24]);
    content.setDpr(1);
    expect(sizes()).toEqual([16, 16]);
  });
});

describe('ghost doors (Test 7)', () => {
  it('puts a door whose rooms are hidden for the GM in the ghost Points for its status at 0.22', () => {
    const content = build({}, { doors: [door('a', 'OPEN'), door('b', 'OPEN')], ghostDoorIds: new Set(['b']) });
    const points = tagged(content, 'door-icon') as THREE.Points[];
    expect(points).toHaveLength(2);
    const ghost = points.find((p) => p.userData.ghost === true)!;
    const normal = points.find((p) => p.userData.ghost === false)!;
    expect(posCount(ghost)).toBe(1);
    expect(posCount(normal)).toBe(1);
    expect((ghost.material as THREE.PointsMaterial).opacity).toBeCloseTo(GHOST, 5);
    expect((normal.material as THREE.PointsMaterial).opacity).toBe(1);
  });
});

describe('composed draw budget (Test 8)', () => {
  const ICONS = ['a', 'b', 'c', 'd', 'e', 'f'];

  function compose(viewer: 'gm' | 'player'): { calls: number; overlayCalls: number } {
    const { listing, decks } = loadShip('demeter');
    const deck = deckById(decks, 'deck_a');
    const model = buildSceneModel(narrowToActiveDeck(gmSceneInput(listing), deck.id), { kind: viewer }, { quiet: true });
    const encounter = buildEncounterContent(model, { viewer, cache: createNodeGeometryCache() });
    const rooms = deck.rooms as GridRoom[];
    const details: DetailEntry[] = Array.from({ length: 20 }, (_, i) =>
      i % 2 === 0 ? { ...square(i * 2, i % 4 === 0), room: rooms[i % rooms.length].id } : square(i * 2, true),
    );
    const input: EncounterOverlayInput = {
      deckId: deck.id,
      rooms,
      details,
      vents: deck.vents ?? [],
      poi: Array.from({ length: 12 }, (_, i) => ({ ...poi(`p${i}`, ICONS[i % ICONS.length], i, i), room: rooms[i % rooms.length].id })),
    };
    expect(input.vents.length, 'real vents').toBeGreaterThan(0);
    const overlayModel = buildOverlayModel(input, { kind: viewer }, { roomVisibility: {}, ventsVisible: true });
    const doors = DOOR_STATUSES.map((status, i) => door(`x${i}`, status, i));
    const overlay = buildOverlayContent({
      overlay: overlayModel,
      centre: model.centre!,
      floorY: 0,
      doors: [...encounter.doors, ...doors],
      ghostDoorIds: new Set(),
      icons: iconProvider(),
      dpr: 1,
    });
    const overlayCalls = countDrawCalls(overlay.root);
    return { calls: countContentDrawCalls(encounter) + overlayCalls, overlayCalls };
  }

  for (const viewer of ['gm', 'player'] as const) {
    it(`keeps demeter deck_a within ${DRAW_CALL_BUDGET} calls for the ${viewer}`, () => {
      const { calls, overlayCalls } = compose(viewer);
      expect(calls, `composed ${viewer} draw calls ${calls} (overlay ${overlayCalls})`).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
      expect(calls, `composed ${viewer} draw calls ${calls} (floor)`).toBeGreaterThanOrEqual(8);
      expect(overlayCalls, `overlay draw calls ${overlayCalls}`).toBeGreaterThan(0);
    });
  }
});

describe('dispose (Test 9)', () => {
  it('disposes every geometry and material once and never the icon textures', () => {
    const icons = iconProvider();
    const content = build(
      {
        detailGroups: [
          { roomId: 'a', entries: [square(0, true)], ghost: false },
          { roomId: 'h', entries: [square(2, true)], ghost: true },
        ],
        vents: { entries: [{ id: 'v', points: [[0, 0], [1, 1]] }], ghost: false },
        pois: [
          { poi: poi('p1', 'a', 0, 0), ghost: false },
          { poi: poi('p2', 'b', 1, 1), ghost: false },
          { poi: poi('p3', 'b', 2, 2), ghost: true },
        ],
      },
      { doors: [door('d1', 'OPEN'), door('d2', 'LOCKED')], ghostDoorIds: new Set(['d2']), icons },
    );
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    content.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.geometry) return;
      geometries.add(m.geometry);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        materials.add(mat);
        const map = (mat as THREE.MeshBasicMaterial).map;
        if (map) textures.add(map);
      }
    });
    expect(geometries.size).toBeGreaterThan(3);
    expect(textures.size).toBeGreaterThan(0);
    const geometrySpies = [...geometries].map((g) => vi.spyOn(g, 'dispose'));
    const materialSpies = [...materials].map((m) => vi.spyOn(m, 'dispose'));
    const textureSpies = [...textures].map((t) => vi.spyOn(t, 'dispose'));
    content.dispose();
    for (const spy of [...geometrySpies, ...materialSpies]) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of textureSpies) expect(spy).not.toHaveBeenCalled();
    expect(() => content.dispose()).not.toThrow();
    for (const spy of [...geometrySpies, ...materialSpies]) expect(spy).toHaveBeenCalledTimes(1);
  });
});
