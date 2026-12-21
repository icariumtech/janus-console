/**
 * overlayContent — the things that sit on the rooms, as a handful of draw calls (Phase 39 plan 10, D-07, D-08,
 * D-10, DET-04, VIEW-04, VIEW-05, VIEW-08): blueprint detail linework and fills, vent polylines, POI floor
 * decals and door status icon sprites.
 *
 * Pure three.js, no React. It draws exactly what `buildOverlayModel` allowed (T-39-22): a player model holds no
 * hidden-room item, so nothing here decides fog. A GM ghost item is drawn at HIDDEN_ROOM_DIM; ghosts are merged
 * into their own objects so the dimming is a material opacity, not a per-vertex cost.
 *
 * Merging: details and vents are one LineSegments per (colour class, ghost); filled details are one Mesh per
 * ghost; POIs are one InstancedMesh per (icon texture, ghost) with a per-instance type colour; door icons are one
 * Points per (status, ghost) so there are at most ten of them. Icon names are looked up in the provider's bundled
 * table only (T-39-21).
 *
 * Space: ship-root space, the same as `buildEncounterContent`. Lines and decals lie on the room slab top
 * (`floorY + ROOM_T`) plus a small lift. The builder owns its geometries and materials; the icon textures belong
 * to the provider and are never disposed here. Nothing is pickable: the picker reads `poiAnchors` and the door
 * anchors (plan 14).
 *
 * Shaft stops (plan 40-04, D-23): a POI that is a ladder or elevator stop keeps its icon decal (the shaft column is
 * drawn by the shaft stub on top of it) but gets no pick anchor, so a tap goes to the stub. A ladder icon with no shaft id is not a stop and keeps its decal.
 */
import * as THREE from 'three';
import type { PoiData, PoiType } from '@/types/encounterMap';
import { shaftKind } from '@/components/domain/encounter/geometry/shaftRules';
import { COLORS, DETAIL_FILL_OPACITY } from '@/components/domain/encounter/renderer/mapColors';
import { HIDDEN_ROOM_DIM } from '@/components/domain/hologram/hologramStyle';
import type { DoorAnchor } from './buildEncounterContent';
import { DOOR_H, gridToWorld, ROOM_T, type Centre } from './contract';
import { countDrawCalls } from './drawBudget';
import { detailFillPositions, detailLinePositions } from './generate/details';
import { doorIconSpec } from './generate/doorIcons';
import { ventLinePositions } from './generate/vents';
import type { IconProvider } from './iconTextures';
import type { DetailGroup, OverlayModel, PoiItem } from './overlayModel';

/** POI decal edge, in grid cells (D-10). */
const POI_SIZE = 0.8;
/** A POI decal lies this far above the slab top, over any detail line or vent. */
const POI_LIFT = 0.03;
/** Door icon size in CSS pixels; multiplied by the device pixel ratio for the drawing buffer. */
const DOOR_ICON_CSS_PX = 16;
/** The icon floats this far above the bar top. */
const DOOR_ICON_CLEARANCE = 0.2;
const POI_ALPHA_TEST = 0.1;
const DOOR_ALPHA_TEST = 0.05;

/** Draw order: lines first, then vents, decals, and the door icons on top. */
const ORDER = { detail: 1, vent: 2, poi: 3, door: 4 } as const;

/** One drawn POI: the id the picker reports, where it lies, and whether the GM sees it dimmed. */
export interface PoiAnchor {
  id: string;
  position: [number, number, number];
  poi: PoiData;
  ghost: boolean;
}

export interface OverlayContent {
  root: THREE.Group;
  poiAnchors: PoiAnchor[];
  stats: { drawCalls: number };
  /** Re-size the door icons for a new device pixel ratio (16 CSS px stays 16 CSS px). */
  setDpr(dpr: number): void;
  /** Dispose this builder's geometries and materials (never the icon textures). Safe to call twice. */
  dispose(): void;
}

export interface BuildOverlayArgs {
  overlay: OverlayModel;
  centre: Centre;
  floorY: number;
  doors: readonly DoorAnchor[];
  ghostDoorIds: ReadonlySet<string>;
  icons: IconProvider;
  dpr: number;
}

/** The POI type colour: the 2D PoiInfoPopup mapping. */
export function poiColour(type: PoiType): string {
  if (type === 'hazard') return COLORS.hazard;
  if (type === 'objective') return COLORS.amber;
  if (type === 'item') return COLORS.tealBright;
  return COLORS.teal;
}

/** Append `src` to `dst` without spreading (a deck can hold thousands of numbers). */
function append(dst: number[], src: readonly number[]): void {
  for (const n of src) dst.push(n);
}

function noPick(): void {}

/**
 * True for a shaft stop: a non-empty string shaft id on a ladder or elevator icon, the same definition the shaft
 * rules use (D-02). Never throws; anything else is an ordinary POI.
 */
export function isShaftStopPoi(poi: PoiData): boolean {
  try {
    return typeof poi?.shaft === 'string' && poi.shaft !== '' && shaftKind(poi.icon) !== null;
  } catch {
    return false;
  }
}

export function buildOverlayContent(args: BuildOverlayArgs): OverlayContent {
  const { overlay, centre, floorY, doors, ghostDoorIds, icons } = args;
  const root = new THREE.Group();
  root.name = 'encounter-overlays';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const doorMaterials: THREE.PointsMaterial[] = [];
  const poiAnchors: PoiAnchor[] = [];
  // The slab top: the detail and vent builders add their own small lift to this.
  const surfaceY = floorY + ROOM_T;

  function register<T extends THREE.Object3D>(object: T, kind: string, ghost: boolean, extra: Record<string, unknown> = {}): T {
    object.userData = { janus_overlay: kind, ghost, ...extra };
    object.raycast = noPick;
    root.add(object);
    return object;
  }

  function bufferOf(positions: readonly number[]): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometries.add(geometry);
    return geometry;
  }

  function addLines(positions: number[], colour: string, opacity: number, kind: string, ghost: boolean, order: number): void {
    if (positions.length === 0) return;
    const material = new THREE.LineBasicMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: false });
    materials.add(material);
    register(new THREE.LineSegments(bufferOf(positions), material), kind, ghost).renderOrder = order;
  }

  function addFill(positions: number[], opacity: number, ghost: boolean): void {
    if (positions.length === 0) return;
    const material = new THREE.MeshBasicMaterial({
      color: COLORS.detail,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materials.add(material);
    register(new THREE.Mesh(bufferOf(positions), material), 'detail-fill', ghost).renderOrder = ORDER.detail;
  }

  // Details: normal groups and ghost groups, lines and fills.
  const detailParts = { normal: { lines: [] as number[], fills: [] as number[] }, ghost: { lines: [] as number[], fills: [] as number[] } };
  for (const group of overlay.detailGroups as DetailGroup[]) {
    const part = group.ghost ? detailParts.ghost : detailParts.normal;
    append(part.lines, detailLinePositions(group.entries, centre, surfaceY));
    append(part.fills, detailFillPositions(group.entries, centre, surfaceY));
  }
  addLines(detailParts.normal.lines, COLORS.detail, 1, 'detail', false, ORDER.detail);
  addLines(detailParts.ghost.lines, COLORS.detail, HIDDEN_ROOM_DIM, 'detail', true, ORDER.detail);
  addFill(detailParts.normal.fills, DETAIL_FILL_OPACITY, false);
  addFill(detailParts.ghost.fills, DETAIL_FILL_OPACITY * HIDDEN_ROOM_DIM, true);

  // Vents: the dim hidden colour is the GM ghost (the 2D map's hidden-vent stroke), at full opacity.
  if (overlay.vents) {
    const { entries, ghost } = overlay.vents;
    addLines(ventLinePositions(entries, centre, surfaceY), ghost ? COLORS.ventHidden : COLORS.vent, 1, 'vent', ghost, ORDER.vent);
  }

  // POI decals: one InstancedMesh per (icon texture, ghost). Shaft stops keep their icon; the stub owns their tap (D-23).
  const decalPois = overlay.pois;
  if (decalPois.length > 0) {
    const plane = new THREE.PlaneGeometry(POI_SIZE, POI_SIZE).rotateX(-Math.PI / 2);
    geometries.add(plane);
    const groups = new Map<boolean, Map<THREE.Texture, PoiItem[]>>();
    for (const item of decalPois) {
      const { x, y } = item.poi.position;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const byTexture = groups.get(item.ghost) ?? new Map<THREE.Texture, PoiItem[]>();
      groups.set(item.ghost, byTexture);
      const texture = icons.poi(item.poi.icon);
      const list = byTexture.get(texture) ?? [];
      byTexture.set(texture, list);
      list.push(item);
    }
    const matrix = new THREE.Matrix4();
    const colour = new THREE.Color();
    const decalY = surfaceY + POI_LIFT;
    for (const [ghost, byTexture] of groups) {
      for (const [texture, items] of byTexture) {
        const material = new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          alphaTest: POI_ALPHA_TEST,
          depthWrite: false,
          opacity: ghost ? HIDDEN_ROOM_DIM : 1,
          side: THREE.DoubleSide,
        });
        materials.add(material);
        const mesh = new THREE.InstancedMesh(plane, material, items.length);
        items.forEach((item, i) => {
          const [wx, wz] = gridToWorld(item.poi.position.x, item.poi.position.y, centre);
          matrix.makeTranslation(wx, decalY, wz);
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, colour.set(poiColour(item.poi.type)));
          if (!isShaftStopPoi(item.poi)) poiAnchors.push({ id: item.poi.id, position: [wx, decalY, wz], poi: item.poi, ghost });
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        register(mesh, 'poi', ghost).renderOrder = ORDER.poi;
      }
    }
  }

  // Door icons: one Points per (status, ghost), a screen-facing 16 CSS px sprite over each bar.
  const doorGroups = new Map<string, { status: ReturnType<typeof doorIconSpec>; ghost: boolean; positions: number[] }>();
  for (const door of doors) {
    const spec = doorIconSpec(door.status);
    const ghost = ghostDoorIds.has(door.id);
    const key = `${spec.status}|${ghost}`;
    const group = doorGroups.get(key) ?? { status: spec, ghost, positions: [] };
    doorGroups.set(key, group);
    group.positions.push(door.position[0], door.position[1] + DOOR_H / 2 + DOOR_ICON_CLEARANCE, door.position[2]);
  }
  const iconSize = (dpr: number): number => DOOR_ICON_CSS_PX * (Number.isFinite(dpr) && dpr > 0 ? dpr : 1);
  for (const { status: spec, ghost, positions } of doorGroups.values()) {
    const material = new THREE.PointsMaterial({
      map: icons.doorGlyph(spec.status),
      color: spec.colour,
      size: iconSize(args.dpr),
      sizeAttenuation: false,
      transparent: true,
      opacity: ghost ? HIDDEN_ROOM_DIM : 1,
      depthTest: false,
      depthWrite: false,
      alphaTest: DOOR_ALPHA_TEST,
    });
    materials.add(material);
    doorMaterials.push(material);
    register(new THREE.Points(bufferOf(positions), material), 'door-icon', ghost, { status: spec.status }).renderOrder = ORDER.door;
  }

  return {
    root,
    poiAnchors,
    stats: { drawCalls: countDrawCalls(root) },
    setDpr(dpr) {
      const size = iconSize(dpr);
      for (const material of doorMaterials) material.size = size;
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      doorMaterials.length = 0;
      root.clear();
    },
  };
}
