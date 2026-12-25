/**
 * tokenGlyphContent - the status glyphs of the active deck's tokens as at most four draw calls (Phase 40 plan
 * 06; TOKN-09, D-06, D-07).
 *
 * Pure three.js, no React. Each active status has its own shape in its own slot (`GLYPH_SPECS`), so the shape
 * alone tells them apart without colour: WOUNDED a dot top-right, DEAD an X centred at 0.7 opacity, STUNNED a
 * bolt top-left, PANICKED a dashed teal ring on the rim. `hidden` and unknown statuses draw nothing.
 *
 * Draw calls: one Points per status that has a point glyph (dot, X, bolt) over every token carrying it, and one
 * LineSegments for every PANICKED ring. The points are SCREEN-SIZED (constant CSS px times the device pixel
 * ratio, drawn analytically in the fragment shader), so a glyph never shrinks or vanishes when the camera lowers
 * toward edge-on. The glyphs lie a small lift above the disc, so the disc never hides them.
 *
 * Alpha: the same per-token alpha as the disc (`setAlphas`, the layer fade) times the spec opacity and the
 * entry's dim, through a per-point `aAlpha` attribute and a `uOpacity` uniform for `applyFade`.
 *
 * Space: ship-root space. The builder owns every geometry and material. Nothing is pickable.
 */
import * as THREE from 'three';
import { ROOM_T, type Centre } from '../scene/contract';
import { countDrawCalls } from '../scene/drawBudget';
import { DISC_LIFT, DISC_RADIUS, hasCell, RIM_RADIUS } from './tokenContent';
import { cellCentreWorld } from './tokenDrop';
import { GLYPH_SPECS, glyphsFor, type GlyphShape, type GlyphSlot, type GlyphSpec } from './tokenGlyphs';
import type { TokenEntry } from './tokenVisibility';

/** Glyphs float this far above the disc top. */
const GLYPH_LIFT = 0.03;
/** The ring floats a hair above the type rim so the dashes draw over it. */
const RING_LIFT = 0.01;
/** A dash and the gap after it each span one of these steps of the ring. */
const RING_DASHES = 16;
/** Slot offset of a corner glyph from the disc centre, as a fraction of the disc radius (the 2D overlay's 0.7). */
const CORNER = 0.7;
const ALPHA_CUTOFF = 0.01;
/** Draw order: glyphs over the discs and rims. */
const ORDER = { ring: 10, points: 11 } as const;

const SHAPE_ID: Record<Exclude<GlyphShape, 'ring'>, number> = { dot: 0, cross: 1, bolt: 2 };

const POINT_VERTEX = /* glsl */ `
  attribute float aAlpha;
  uniform float uSize;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_PointSize = uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The glyph is drawn analytically in the unit box (y up): a dot, an X, or a lightning bolt.
const POINT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  float segDist(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
  }
  void main() {
    vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
    #if SHAPE == 0
      if (length(p - 0.5) > 0.5) discard;
    #elif SHAPE == 1
      float d = min(segDist(p, vec2(0.1, 0.1), vec2(0.9, 0.9)), segDist(p, vec2(0.1, 0.9), vec2(0.9, 0.1)));
      if (d > 0.1) discard;
    #else
      float d = min(
        segDist(p, vec2(0.64, 0.95), vec2(0.34, 0.52)),
        min(segDist(p, vec2(0.34, 0.52), vec2(0.64, 0.5)), segDist(p, vec2(0.64, 0.5), vec2(0.38, 0.05)))
      );
      if (d > 0.09) discard;
    #endif
    float a = vAlpha * uOpacity;
    if (a < ${ALPHA_CUTOFF.toFixed(2)}) discard;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

const RING_VERTEX = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float a = vAlpha * uOpacity;
    if (a < ${ALPHA_CUTOFF.toFixed(2)}) discard;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

export interface GlyphContent {
  group: THREE.Group;
  drawCalls: number;
  /** Write each glyph's alpha as `alphas.get(id) * entry.dim * spec.opacity` (a missing token counts as 1). */
  setAlphas(alphas: ReadonlyMap<string, number>): void;
  /** Re-size the point glyphs for a new device pixel ratio (a glyph keeps its CSS px size). */
  setDpr(dpr: number): void;
  /** Dispose this builder's geometries and materials. Safe to call twice. */
  dispose(): void;
}

export interface BuildGlyphContentArgs {
  entries: readonly TokenEntry[];
  centre: Centre;
  floorY: number;
  /** Device pixel ratio for the point size; default 1. */
  dpr?: number;
}

/** Where one glyph's alpha lives: a range of a per-vertex alpha attribute. */
interface AlphaSlot {
  id: string;
  attribute: THREE.BufferAttribute;
  start: number;
  count: number;
  scale: number;
}

const sizeFor = (spec: GlyphSpec, dpr: unknown): number =>
  spec.sizePx * (typeof dpr === 'number' && Number.isFinite(dpr) && dpr > 0 ? dpr : 1);

function noPick(): void {}

/** Slot offset from the disc centre in world x and z (screen up is smaller z in the top-down view). */
function slotOffset(slot: GlyphSlot): { x: number; z: number } {
  const d = DISC_RADIUS * CORNER;
  if (slot === 'top-right') return { x: d, z: -d };
  if (slot === 'top-left') return { x: -d, z: -d };
  return { x: 0, z: 0 };
}

export function buildGlyphContent(args: BuildGlyphContentArgs): GlyphContent {
  const { centre, floorY } = args;
  const entries = (Array.isArray(args.entries) ? args.entries : []).filter(hasCell);
  const group = new THREE.Group();
  group.name = 'encounter-token-glyphs';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const pointMaterials = new Map<THREE.ShaderMaterial, GlyphSpec>();
  const slots: AlphaSlot[] = [];
  const attributes: THREE.BufferAttribute[] = [];
  const glyphY = floorY + ROOM_T + DISC_LIFT + GLYPH_LIFT;
  const dpr = args.dpr;

  function register<T extends THREE.Object3D>(object: T, spec: GlyphSpec, order: number): T {
    object.userData = { janus_overlay: 'token-glyph', status: spec.status, opacity: spec.opacity };
    object.raycast = noPick;
    object.renderOrder = order;
    object.frustumCulled = false;
    group.add(object);
    return object;
  }

  for (const spec of GLYPH_SPECS) {
    const carriers = entries.filter((entry) => glyphsFor(entry.token.status).includes(spec));
    if (carriers.length === 0) continue;
    const colour = new THREE.Color(spec.colour);

    if (spec.shape === 'ring') {
      const ringY = floorY + ROOM_T + DISC_LIFT + RING_LIFT;
      const positions: number[] = [];
      const alphas: number[] = [];
      const ranges: { id: string; start: number; count: number; scale: number }[] = [];
      for (const entry of carriers) {
        const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, centre);
        const start = alphas.length;
        for (let dash = 0; dash < RING_DASHES; dash += 1) {
          // A dash covers the first half of its step; the second half is the gap.
          const from = (dash / RING_DASHES) * Math.PI * 2;
          const to = ((dash + 0.5) / RING_DASHES) * Math.PI * 2;
          for (const angle of [from, to]) {
            positions.push(at.x + Math.cos(angle) * RIM_RADIUS, ringY, at.z + Math.sin(angle) * RIM_RADIUS);
            alphas.push(entry.dim * spec.opacity);
          }
        }
        ranges.push({ id: entry.id, start, count: alphas.length - start, scale: spec.opacity * entry.dim });
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const attribute = new THREE.BufferAttribute(new Float32Array(alphas), 1);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aAlpha', attribute);
      attributes.push(attribute);
      for (const range of ranges) slots.push({ ...range, attribute });
      const material = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: colour }, uOpacity: { value: 1 } },
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
      });
      geometries.add(geometry);
      materials.add(material);
      register(new THREE.LineSegments(geometry, material), spec, ORDER.ring);
      continue;
    }

    const offset = slotOffset(spec.slot);
    const positions: number[] = [];
    const alphas: number[] = [];
    for (const entry of carriers) {
      const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, centre);
      positions.push(at.x + offset.x, glyphY, at.z + offset.z);
      alphas.push(entry.dim * spec.opacity);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const attribute = new THREE.BufferAttribute(new Float32Array(alphas), 1);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAlpha', attribute);
    attributes.push(attribute);
    carriers.forEach((entry, i) => slots.push({ id: entry.id, attribute, start: i, count: 1, scale: spec.opacity * entry.dim }));
    const material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: colour }, uOpacity: { value: 1 }, uSize: { value: sizeFor(spec, dpr) } },
      defines: { SHAPE: SHAPE_ID[spec.shape as Exclude<GlyphShape, 'ring'>] },
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    geometries.add(geometry);
    materials.add(material);
    pointMaterials.set(material, spec);
    register(new THREE.Points(geometry, material), spec, ORDER.points);
  }

  return {
    group,
    drawCalls: countDrawCalls(group),
    setAlphas(alphas) {
      for (const slot of slots) {
        const value = (alphas.get(slot.id) ?? 1) * slot.scale;
        for (let v = slot.start; v < slot.start + slot.count; v += 1) slot.attribute.setX(v, value);
      }
      for (const attribute of attributes) attribute.needsUpdate = true;
    },
    setDpr(next) {
      for (const [material, spec] of pointMaterials) material.uniforms.uSize.value = sizeFor(spec, next);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      pointMaterials.clear();
      slots.length = 0;
      attributes.length = 0;
      group.clear();
    },
  };
}
