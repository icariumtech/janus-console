/**
 * tokenContent - the tokens of the active deck as a fixed handful of draw calls (Phase 40 plan 06; TOKN-08,
 * D-06, D-08, D-15).
 *
 * Pure three.js, no React. It draws the entries it is given (fog and the GM dim are decided by the caller; an
 * entry carries a `dim` factor). A token is a flat disc of radius `DISC_RADIUS` grid cells, lifted `DISC_LIFT`
 * above the room slab top, centred on its cell, in its type colour from `TOKEN_COLORS` (never retyped here).
 *
 * Draw calls: one InstancedMesh of discs per token type present (at most four), ONE LineSegments rim for every
 * token, and one more InstancedMesh per loaded token image that tokens share (a circular crop). So the cost is
 * fixed however many tokens there are.
 *
 * Alpha: every disc and rim vertex carries a per-token alpha (`instanceAlpha`, `aAlpha`) written by `setAlphas`
 * as `fade * dim`, and the material has a `uOpacity` uniform, so `applyFade` (plan 05) can fade the whole layer
 * for the deck crossfade and keep the baked per-token alpha. A pixel under 0.01 alpha is discarded.
 *
 * Space: ship-root space, the same as `buildEncounterContent` and `overlayContent`. The builder owns every
 * geometry and material and never disposes a texture it was given (the layer owns those). Nothing is pickable
 * (plan 08 adds its own hit test).
 */
import * as THREE from 'three';
import type { TokenType } from '@/types/encounterMap';
import { TOKEN_COLORS } from '@/components/domain/encounter/tokenConstants';
import { ROOM_T, type Centre } from '../scene/contract';
import { countDrawCalls } from '../scene/drawBudget';
import { cellCentreWorld } from './tokenDrop';
import type { TokenEntry } from './tokenVisibility';

/** Disc radius in grid cells (UI-SPEC). */
export const DISC_RADIUS = 0.45;
/** The disc floats this far above the room slab top. */
export const DISC_LIFT = 0.02;
/** The rim ring is drawn this far outside the disc, so a gap of the dark floor shows between them (UI-SPEC). */
export const RIM_RADIUS = 0.5;
const DISC_SEGMENTS = 32;
const RIM_SEGMENTS = 32;
/** A pixel under this alpha is discarded in the shader. */
const ALPHA_CUTOFF = 0.01;
/** Draw order: tokens over the floor decals, the rim over the discs. */
const ORDER = { disc: 8, rim: 9 } as const;

/** Token types in a fixed order, so the draw order never depends on token ids. */
const TYPE_ORDER: readonly TokenType[] = ['player', 'npc', 'creature', 'object'];

const DISC_VERTEX = /* glsl */ `
  attribute float instanceAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vColor = instanceColor;
    vAlpha = instanceAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const DISC_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  varying vec2 vUv;
  void main() {
    float a = vAlpha * uOpacity;
    #ifdef TOKEN_IMAGE
      vec4 texel = texture2D(uMap, vUv);
      gl_FragColor = vec4(texel.rgb, a * texel.a);
    #else
      gl_FragColor = vec4(vColor, a);
    #endif
    if (gl_FragColor.a < ${ALPHA_CUTOFF.toFixed(2)}) discard;
    #include <colorspace_fragment>
  }
`;

const RIM_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIM_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float a = vAlpha * uOpacity;
    if (a < ${ALPHA_CUTOFF.toFixed(2)}) discard;
    gl_FragColor = vec4(vColor, a);
    #include <colorspace_fragment>
  }
`;

export interface TokenContent {
  group: THREE.Group;
  drawCalls: number;
  /**
   * Write each token's alpha as `alphas.get(id) * entry.dim` (a token missing from the map counts as 1) and flag
   * the buffers for upload. Colours are never touched.
   */
  setAlphas(alphas: ReadonlyMap<string, number>): void;
  /** Dispose this builder's geometries and materials (never a given texture). Safe to call twice. */
  dispose(): void;
}

export interface BuildTokenContentArgs {
  entries: readonly TokenEntry[];
  centre: Centre;
  floorY: number;
  /** Loaded token images by url. A token whose `image_url` is a key here is drawn as a circular crop of it. */
  images?: ReadonlyMap<string, THREE.Texture>;
}

/** Where one token's alpha lives: an instance of a disc mesh and a vertex range of the rim. */
interface Slot {
  dim: number;
  disc: { attribute: THREE.BufferAttribute; index: number };
  rim: { start: number; count: number };
}

function noPick(): void {}

/** A token cell must be a finite integer on both axes; anything else is skipped rather than drawn wrongly. */
export function hasCell(entry: TokenEntry): boolean {
  return Number.isInteger(entry?.token?.x) && Number.isInteger(entry?.token?.y);
}

function typeOf(entry: TokenEntry): TokenType {
  return TYPE_ORDER.includes(entry.token.type) ? entry.token.type : 'object';
}

function discMaterial(image: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uMap: { value: image } },
    defines: image ? { TOKEN_IMAGE: '' } : {},
    vertexShader: DISC_VERTEX,
    fragmentShader: DISC_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function buildTokenContent(args: BuildTokenContentArgs): TokenContent {
  const { centre, floorY } = args;
  const images = args.images ?? new Map<string, THREE.Texture>();
  const entries = (Array.isArray(args.entries) ? args.entries : []).filter(hasCell);
  const group = new THREE.Group();
  group.name = 'encounter-tokens';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const slots = new Map<string, Slot>();
  const alphaAttributes: THREE.BufferAttribute[] = [];
  const y = floorY + ROOM_T + DISC_LIFT;

  // Which instance group each token joins: its loaded image, else its type colour.
  const byType = new Map<TokenType, TokenEntry[]>();
  const byImage = new Map<string, TokenEntry[]>();
  for (const entry of entries) {
    const url = entry.token.image_url;
    if (typeof url === 'string' && images.has(url)) {
      const list = byImage.get(url) ?? [];
      byImage.set(url, list);
      list.push(entry);
      continue;
    }
    const type = typeOf(entry);
    const list = byType.get(type) ?? [];
    byType.set(type, list);
    list.push(entry);
  }

  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();

  function addDiscs(list: TokenEntry[], material: THREE.ShaderMaterial, userData: Record<string, unknown>): void {
    const geometry = new THREE.CircleGeometry(DISC_RADIUS, DISC_SEGMENTS).rotateX(-Math.PI / 2);
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1);
    alpha.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('instanceAlpha', alpha);
    geometries.add(geometry);
    materials.add(material);
    alphaAttributes.push(alpha);
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((entry, i) => {
      const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, centre);
      matrix.makeTranslation(at.x, y, at.z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colour.set(TOKEN_COLORS[typeOf(entry)]));
      alpha.setX(i, entry.dim);
      slots.set(entry.id, { dim: entry.dim, disc: { attribute: alpha, index: i }, rim: { start: 0, count: 0 } });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    alpha.needsUpdate = true;
    mesh.userData = { janus_overlay: 'token-discs', ...userData };
    mesh.raycast = noPick;
    mesh.renderOrder = ORDER.disc;
    group.add(mesh);
  }

  for (const type of TYPE_ORDER) {
    const list = byType.get(type);
    if (list) addDiscs(list, discMaterial(null), { tokenType: type });
  }
  for (const [url, list] of byImage) {
    addDiscs(list, discMaterial(images.get(url) ?? null), { janus_overlay: 'token-images', imageUrl: url });
  }

  // One rim for every token: a ring of line segments in the type colour, just outside the disc.
  let rimAlpha: THREE.BufferAttribute | null = null;
  if (entries.length > 0) {
    const verticesPer = RIM_SEGMENTS * 2;
    const positions = new Float32Array(entries.length * verticesPer * 3);
    const colours = new Float32Array(entries.length * verticesPer * 3);
    const alphas = new Float32Array(entries.length * verticesPer).fill(1);
    entries.forEach((entry, n) => {
      const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, centre);
      colour.set(TOKEN_COLORS[typeOf(entry)]);
      const start = n * verticesPer;
      for (let s = 0; s < RIM_SEGMENTS; s += 1) {
        for (let end = 0; end < 2; end += 1) {
          const angle = ((s + end) / RIM_SEGMENTS) * Math.PI * 2;
          const v = start + s * 2 + end;
          positions.set([at.x + Math.cos(angle) * RIM_RADIUS, y, at.z + Math.sin(angle) * RIM_RADIUS], v * 3);
          colours.set([colour.r, colour.g, colour.b], v * 3);
          alphas[v] = entry.dim;
        }
      }
      const slot = slots.get(entry.id);
      if (slot) slot.rim = { start, count: verticesPer };
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colours, 3));
    rimAlpha = new THREE.BufferAttribute(alphas, 1);
    rimAlpha.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAlpha', rimAlpha);
    const material = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: RIM_VERTEX,
      fragmentShader: RIM_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    geometries.add(geometry);
    materials.add(material);
    const rim = new THREE.LineSegments(geometry, material);
    rim.userData = { janus_overlay: 'token-rims' };
    rim.raycast = noPick;
    rim.renderOrder = ORDER.rim;
    rim.frustumCulled = false;
    group.add(rim);
  }

  return {
    group,
    drawCalls: countDrawCalls(group),
    setAlphas(alphas) {
      for (const [id, slot] of slots) {
        const value = (alphas.get(id) ?? 1) * slot.dim;
        slot.disc.attribute.setX(slot.disc.index, value);
        if (rimAlpha) for (let v = slot.rim.start; v < slot.rim.start + slot.rim.count; v += 1) rimAlpha.setX(v, value);
      }
      for (const attribute of alphaAttributes) attribute.needsUpdate = true;
      if (rimAlpha) rimAlpha.needsUpdate = true;
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      slots.clear();
      alphaAttributes.length = 0;
      rimAlpha = null;
      group.clear();
    },
  };
}
