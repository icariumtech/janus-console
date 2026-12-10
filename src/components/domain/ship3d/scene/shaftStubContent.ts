/**
 * shaftStubContent — the shaft stubs of the active deck as at most three draw calls (Phase 40 plan 04;
 * VIEW-06, D-11, D-15).
 *
 * Pure three.js, no React. It draws exactly what `deriveShaftStubs` allowed (fog is decided there; a GM ghost
 * stub arrives with `dim` 0.22). A stub is a short column, `STUB_HEIGHT` grid cells tall, rising from the room
 * slab top. Direction is encoded by shape and marker together, so it reads without colour:
 *   - up stubs are SOLID columns: one InstancedMesh (fill #142020 at 0.6 opacity),
 *   - every column has its edges in ONE LineSegments, plain for up and DASHED (hollow) for down,
 *   - every stub has a 16 CSS px chevron in ONE Points; one shader flips it vertically for down stubs.
 * So any number of stubs is at most 3 draw calls, and an empty set adds none. Teal only: amber is reserved.
 *
 * Dimming (a GM stub in a hidden room): one object cannot carry a per-instance opacity, so the dim scales the
 * per-instance and per-vertex colour (the Points shader uses its own alpha); on the dark floor this reads as
 * the 0.22 ghost the rest of the overlays use.
 *
 * Space: ship-root space, the same as `buildEncounterContent` and `overlayContent`. The builder owns every
 * geometry and material and nothing is pickable: plan 11 adds its own hit proxies for the GM jump.
 */
import * as THREE from 'three';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { gridToWorld, ROOM_T, type Centre } from './contract';
import { countDrawCalls } from './drawBudget';
import type { ShaftStub } from './shaftStubs';

/** Edge, marker and label colour (UI-SPEC Shaft colours): teal bright, not the 2D amber ladder. */
export const SHAFT_STUB_COLOUR = '#7ab8b8';
/** Column height in grid cells (UI-SPEC Spacing). */
export const STUB_HEIGHT = 0.8;
/** Marker size in CSS pixels; multiplied by the device pixel ratio for the drawing buffer. */
export const STUB_MARKER_CSS_PX = 16;
/** Solid fill opacity of an up column. */
const FILL_OPACITY = 0.6;
/** The marker floats this far above the column top. */
const MARKER_LIFT = 0.05;
/** Dash and gap lengths of a hollow (down) column, in grid cells. */
const DASH = 0.1;
const GAP = 0.1;
/** Draw order: columns, then edges, then markers on top. */
const ORDER = { fill: 5, edges: 6, markers: 7 } as const;

const MARKER_VERTEX = /* glsl */ `
  attribute float aDir;
  attribute float aDim;
  uniform float uSize;
  varying float vDir;
  varying float vDim;
  void main() {
    vDir = aDir;
    vDim = aDim;
    gl_PointSize = uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// One chevron, drawn analytically; a down stub (aDir < 0) flips it vertically, so up and down share one draw call.
const MARKER_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vDir;
  varying float vDim;
  void main() {
    vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
    if (vDir < 0.0) p.y = 1.0 - p.y;
    float dx = abs(p.x - 0.5);
    float arm = 0.72 - 1.1 * dx;
    if (dx > 0.42 || abs(p.y - arm) > 0.09) discard;
    gl_FragColor = vec4(uColor, vDim * uOpacity);
    #include <colorspace_fragment>
  }
`;

export interface ShaftStubContent {
  group: THREE.Group;
  drawCalls: number;
  /** Re-size the markers for a new device pixel ratio (16 CSS px stays 16 CSS px). */
  setDpr(dpr: number): void;
  /** Dispose this builder's geometries and materials. Safe to call twice. */
  dispose(): void;
}

export interface BuildShaftStubArgs {
  stubs: readonly ShaftStub[];
  centre: Centre;
  floorY: number;
  /** Device pixel ratio for the marker size; default 1. */
  dpr?: number;
}

const markerSize = (dpr: unknown): number =>
  STUB_MARKER_CSS_PX * (typeof dpr === 'number' && Number.isFinite(dpr) && dpr > 0 ? dpr : 1);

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

/** Cut one edge into dashes of DASH with GAP between; the last dash is clipped to the edge end. */
function dashEdge(edge: readonly number[], out: number[]): void {
  const [ax, ay, az, bx, by, bz] = edge;
  const length = Math.hypot(bx - ax, by - ay, bz - az);
  if (!(length > 0)) return;
  const lerp = (t: number) => [ax + ((bx - ax) * t) / length, ay + ((by - ay) * t) / length, az + ((bz - az) * t) / length];
  for (let start = 0; start < length; start += DASH + GAP) {
    out.push(...lerp(start), ...lerp(Math.min(start + DASH, length)));
  }
}

export function buildShaftStubContent(args: BuildShaftStubArgs): ShaftStubContent {
  const { centre, floorY } = args;
  const stubs = (Array.isArray(args.stubs) ? args.stubs : []).filter(isDrawable);
  const group = new THREE.Group();
  group.name = 'encounter-shaft-stubs';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  let markerMaterial: THREE.ShaderMaterial | null = null;
  const baseY = floorY + ROOM_T;
  const topY = baseY + STUB_HEIGHT;

  function register<T extends THREE.Object3D>(object: T, kind: string, order: number): T {
    object.userData = { janus_overlay: kind, ghost: stubs.some((s) => s.dim < 1) };
    object.raycast = noPick;
    object.renderOrder = order;
    group.add(object);
    return object;
  }

  const ups = stubs.filter((s) => s.direction === 'up');
  const fillColour = new THREE.Color(COLORS.hullFill);
  const lineColour = new THREE.Color(SHAFT_STUB_COLOUR);

  // Solid up columns: one InstancedMesh over a unit box, scaled and placed per instance.
  if (ups.length > 0) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: FILL_OPACITY, depthWrite: false });
    geometries.add(box);
    materials.add(material);
    const mesh = new THREE.InstancedMesh(box, material, ups.length);
    const matrix = new THREE.Matrix4();
    const colour = new THREE.Color();
    ups.forEach((stub, i) => {
      const [wx, wz] = gridToWorld(stub.x, stub.y, centre);
      matrix.compose(
        new THREE.Vector3(wx, baseY + STUB_HEIGHT / 2, wz),
        new THREE.Quaternion(),
        new THREE.Vector3(stub.size.w, STUB_HEIGHT, stub.size.h),
      );
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colour.copy(fillColour).multiplyScalar(stub.dim));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    register(mesh, 'shaft-stub-fill', ORDER.fill);
  }

  // Edges: every column in one LineSegments, up plain and down dashed (hollow).
  if (stubs.length > 0) {
    const positions: number[] = [];
    const colours: number[] = [];
    for (const stub of stubs) {
      const [wx, wz] = gridToWorld(stub.x, stub.y, centre);
      const hw = stub.size.w / 2;
      const hd = stub.size.h / 2;
      const edges = boxEdges(wx - hw, baseY, wz - hd, wx + hw, topY, wz + hd);
      const before = positions.length;
      if (stub.direction === 'up') for (const edge of edges) positions.push(...edge);
      else for (const edge of edges) dashEdge(edge, positions);
      for (let i = before; i < positions.length; i += 3) {
        colours.push(lineColour.r * stub.dim, lineColour.g * stub.dim, lineColour.b * stub.dim);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    const material = new THREE.LineBasicMaterial({ vertexColors: true, depthWrite: false });
    geometries.add(geometry);
    materials.add(material);
    register(new THREE.LineSegments(geometry, material), 'shaft-stub-edges', ORDER.edges);
  }

  // Markers: one Points, a screen-sized chevron per stub; aDir flips it for a down stub.
  if (stubs.length > 0) {
    const positions: number[] = [];
    const dirs: number[] = [];
    const dims: number[] = [];
    for (const stub of stubs) {
      const [wx, wz] = gridToWorld(stub.x, stub.y, centre);
      positions.push(wx, topY + MARKER_LIFT, wz);
      dirs.push(stub.direction === 'up' ? 1 : -1);
      dims.push(stub.dim);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aDir', new THREE.Float32BufferAttribute(dirs, 1));
    geometry.setAttribute('aDim', new THREE.Float32BufferAttribute(dims, 1));
    markerMaterial = new THREE.ShaderMaterial({
      uniforms: { uSize: { value: markerSize(args.dpr) }, uColor: { value: lineColour.clone() }, uOpacity: { value: 1 } },
      vertexShader: MARKER_VERTEX,
      fragmentShader: MARKER_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    geometries.add(geometry);
    materials.add(markerMaterial);
    register(new THREE.Points(geometry, markerMaterial), 'shaft-stub-markers', ORDER.markers);
  }

  return {
    group,
    drawCalls: countDrawCalls(group),
    setDpr(dpr) {
      if (markerMaterial) markerMaterial.uniforms.uSize.value = markerSize(dpr);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      markerMaterial = null;
      group.clear();
    },
  };
}
