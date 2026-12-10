/**
 * shaftStubContent — the shaft columns of the active deck as two draw calls (Phase 40 plan 04, redesigned on UAT).
 *
 * Pure three.js, no React. It draws exactly what `deriveShaftStubs` allowed (fog is decided there; a GM ghost
 * stub arrives with `dim` 0.22). Each stub is a translucent glass column on the stop's footprint, in the kind
 * colour of the 2D iso shafts: ladders amber, elevators teal. The column starts at the room slab and runs
 * `STUB_REACH` grid cells UP above the deck for an up stub and DOWN below it for a down stub, fading out toward
 * its far end so it reads as a shaft leaving this deck rather than a box. The ladder or elevator icon stays on the
 * slab as a decal (`overlayContent`); there is no direction marker and no dashed outline.
 *   - one InstancedMesh holds every column fill (a per-vertex fade along the column, a per-instance kind colour),
 *   - one LineSegments holds every column's edges, solid, faded the same way.
 * So any number of stubs is at most 2 draw calls, and an empty set adds none.
 *
 * Depth: the below-deck half of a down column lies under the opaque slab, so the columns are drawn without a depth
 * test (like the 2D glass box with its back edges seen through) and after the deck, in a fixed render order.
 *
 * Dimming (a GM stub in a hidden room): one object cannot carry a per-instance opacity, so the dim scales the
 * per-instance and per-vertex colour; on the dark floor this reads as the 0.22 ghost the rest of the overlays use.
 *
 * Space: ship-root space, the same as `buildEncounterContent` and `overlayContent`. The builder owns every
 * geometry and material and nothing is pickable: plan 11 adds its own hit proxies for the GM jump.
 */
import * as THREE from 'three';
import { SHAFT_KIND_COLOUR } from '@/components/domain/encounter/renderer/mapColors';
import { gridToWorld, ROOM_T, type Centre } from './contract';
import { countDrawCalls } from './drawBudget';
import type { ShaftStub } from './shaftStubs';

/** How far a column runs from the slab, in grid cells: half the default deck spacing, so it heads for the next deck. */
export const STUB_REACH = 1.6;
/** Fill opacity of a column at its near end. */
const FILL_OPACITY = 0.35;
/** Brightness left at the far end of a column (1 at the slab). */
const FAR_END_LEVEL = 0.12;
/** Draw order: columns, then edges, after the deck content. */
const ORDER = { fill: 5, edges: 6 } as const;

export interface ShaftStubContent {
  group: THREE.Group;
  drawCalls: number;
  /** Dispose this builder's geometries and materials. Safe to call twice. */
  dispose(): void;
}

export interface BuildShaftStubArgs {
  stubs: readonly ShaftStub[];
  centre: Centre;
  floorY: number;
}

/** The column colour of a stub: its kind colour, ladder or elevator. */
export function stubColour(stub: Pick<ShaftStub, 'kind'>): THREE.Color {
  return new THREE.Color(SHAFT_KIND_COLOUR[stub.kind] ?? SHAFT_KIND_COLOUR.elevator);
}

/** Brightness along a column: 1 at the slab, `FAR_END_LEVEL` at the far end; `t` runs 0 (slab) to 1 (far end). */
const levelAt = (t: number): number => 1 + (FAR_END_LEVEL - 1) * t;

function noPick(): void {}

/** A stub with a finite position, size and dim; anything else is skipped rather than drawn wrongly. */
function isDrawable(stub: ShaftStub): boolean {
  const { x, y, size, dim } = stub ?? ({} as Partial<ShaftStub>);
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  return finite(x) && finite(y) && finite(dim) && !!size && finite(size.w) && size.w > 0 && finite(size.h) && size.h > 0;
}

/** The 12 edges of an axis-aligned box as `[ax, ay, az, bx, by, bz]`. */
function boxEdges(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): number[][] {
  const xs = [minX, maxX];
  const ys = [minY, maxY];
  const zs = [minZ, maxZ];
  const edges: number[][] = [];
  for (const y of ys) for (const z of zs) edges.push([minX, y, z, maxX, y, z]);
  for (const x of xs) for (const z of zs) edges.push([x, minY, z, x, maxY, z]);
  for (const x of xs) for (const y of ys) edges.push([x, y, minZ, x, y, maxZ]);
  return edges;
}

/** A unit box whose vertex colour fades from 1 at its bottom face to `FAR_END_LEVEL` at its top face. */
function fadedUnitBox(): THREE.BoxGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const position = box.getAttribute('position');
  const colours: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const level = levelAt(position.getY(i) + 0.5);
    colours.push(level, level, level);
  }
  box.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return box;
}

export function buildShaftStubContent(args: BuildShaftStubArgs): ShaftStubContent {
  const { centre, floorY } = args;
  const stubs = (Array.isArray(args.stubs) ? args.stubs : []).filter(isDrawable);
  const group = new THREE.Group();
  group.name = 'encounter-shaft-stubs';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const baseY = floorY + ROOM_T;

  function register<T extends THREE.Object3D>(object: T, kind: string, order: number): T {
    object.userData = { janus_overlay: kind, ghost: stubs.some((s) => s.dim < 1) };
    object.raycast = noPick;
    object.renderOrder = order;
    group.add(object);
    return object;
  }

  // Fills: one InstancedMesh over a unit box that fades toward +Y. A down stub is turned over (a half turn about
  // X), so its fade end points below the deck; no negative scale, so the winding stays right.
  if (stubs.length > 0) {
    const box = fadedUnitBox();
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: FILL_OPACITY,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    geometries.add(box);
    materials.add(material);
    const mesh = new THREE.InstancedMesh(box, material, stubs.length);
    const matrix = new THREE.Matrix4();
    const colour = new THREE.Color();
    const up = new THREE.Quaternion();
    const down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    stubs.forEach((stub, i) => {
      const [wx, wz] = gridToWorld(stub.x, stub.y, centre);
      const sign = stub.direction === 'up' ? 1 : -1;
      matrix.compose(
        new THREE.Vector3(wx, baseY + (sign * STUB_REACH) / 2, wz),
        sign === 1 ? up : down,
        new THREE.Vector3(stub.size.w, STUB_REACH, stub.size.h),
      );
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colour.copy(stubColour(stub)).multiplyScalar(stub.dim));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    register(mesh, 'shaft-stub-fill', ORDER.fill);
  }

  // Edges: every column in one LineSegments, solid, faded along the column like the fill.
  if (stubs.length > 0) {
    const positions: number[] = [];
    const colours: number[] = [];
    for (const stub of stubs) {
      const [wx, wz] = gridToWorld(stub.x, stub.y, centre);
      const hw = stub.size.w / 2;
      const hd = stub.size.h / 2;
      const sign = stub.direction === 'up' ? 1 : -1;
      const farY = baseY + sign * STUB_REACH;
      const edges = boxEdges(wx - hw, Math.min(baseY, farY), wz - hd, wx + hw, Math.max(baseY, farY), wz + hd);
      const colour = stubColour(stub);
      for (const edge of edges) {
        positions.push(...edge);
        for (const y of [edge[1], edge[4]]) {
          const level = levelAt(Math.abs(y - baseY) / STUB_REACH) * stub.dim;
          colours.push(colour.r * level, colour.g * level, colour.b * level);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    const material = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false });
    geometries.add(geometry);
    materials.add(material);
    register(new THREE.LineSegments(geometry, material), 'shaft-stub-edges', ORDER.edges);
  }

  return {
    group,
    drawCalls: countDrawCalls(group),
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      group.clear();
    },
  };
}
