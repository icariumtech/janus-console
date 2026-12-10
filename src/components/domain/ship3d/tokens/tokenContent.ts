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
 * Previews (plan 08): `setDragPreview`, `setPlacementPreview` and `clearPreview` show a ghost disc and a target-cell
 * marker imperatively on the content that exists, so a drag never rebuilds anything. The objects are created on
 * first use and hidden (not removed) when cleared: at most two extra draw calls while shown, none otherwise.
 *
 * Space: ship-root space, the same as `buildEncounterContent` and `overlayContent`. The builder owns every
 * geometry and material and never disposes a texture it was given (the layer owns those). Nothing is pickable
 * (plan 08 adds its own hit test).
 */
import * as THREE from 'three';
import type { TokenType } from '@/types/encounterMap';
import { TOKEN_COLORS } from '@/components/domain/encounter/tokenConstants';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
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
/** Draw order: tokens over the floor decals, the rim over the discs, the preview over both. */
const ORDER = { disc: 8, rim: 9, ghost: 10, marker: 11 } as const;
/** The alpha of the origin disc while its token is being dragged (UI-SPEC). */
export const ORIGIN_DIM = 0.22;
/** Ghost opacity: full while dragging, 0.6 for a token armed for placement (UI-SPEC). */
const GHOST_DRAG_OPACITY = 1;
const GHOST_PLACEMENT_OPACITY = 0.6;
/** The target-cell marker: teal inside a room, the hazard colour (dashed) outside, both at 0.8 opacity. */
const MARKER_VALID = '#7ab8b8';
const MARKER_INVALID = COLORS.hazard;
const MARKER_OPACITY = 0.8;
const MARKER_HALF = 0.5;
const MARKER_DASHES_PER_EDGE = 4;
/** The preview sits a hair above the discs so it never z-fights with them. */
const PREVIEW_LIFT = 0.005;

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

/** A target-cell preview: where the ghost sits, whether the cell would take the drop, and the token type colour. */
export interface TokenPreviewArgs {
  /** The cell to show. Integers while snapped; the snap-back slide passes fractions. */
  cell: { x: number; y: number };
  /** True draws the marker teal and solid, false the hazard colour dashed. */
  valid: boolean;
  type: TokenType;
  /** False hides the marker and keeps only the ghost (the snap-back slide); default true. */
  showMarker?: boolean;
}

/** A drag preview also names the token being dragged, so its origin disc dims to 0.22. */
export interface DragPreviewArgs extends TokenPreviewArgs {
  tokenId: string;
}

export interface TokenContent {
  group: THREE.Group;
  drawCalls: number;
  /** Ghost disc and target marker for a drag; dims the origin disc of `tokenId` to 0.22. */
  setDragPreview(preview: DragPreviewArgs): void;
  /** Ghost at 0.6 opacity and the marker for a token armed for placement; dims nothing. */
  setPlacementPreview(preview: TokenPreviewArgs): void;
  /** Hide the ghost and the marker and restore the origin alpha. Safe with nothing shown. */
  clearPreview(): void;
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

/** What the drag layer needs of the token content that is on screen now. */
export type TokenContentHandle = Pick<TokenContent, 'setDragPreview' | 'setPlacementPreview' | 'clearPreview'>;

/** Dashes of a square outline: DASHES per edge, each covering the first 60 percent of its stretch. */
function dashedSquare(): Float32Array {
  const corners: [number, number][] = [
    [-MARKER_HALF, -MARKER_HALF],
    [MARKER_HALF, -MARKER_HALF],
    [MARKER_HALF, MARKER_HALF],
    [-MARKER_HALF, MARKER_HALF],
  ];
  const out: number[] = [];
  for (let e = 0; e < 4; e += 1) {
    const [ax, az] = corners[e];
    const [bx, bz] = corners[(e + 1) % 4];
    for (let d = 0; d < MARKER_DASHES_PER_EDGE; d += 1) {
      const t0 = d / MARKER_DASHES_PER_EDGE;
      const t1 = t0 + 0.6 / MARKER_DASHES_PER_EDGE;
      out.push(ax + (bx - ax) * t0, 0, az + (bz - az) * t0, ax + (bx - ax) * t1, 0, az + (bz - az) * t1);
    }
  }
  return new Float32Array(out);
}

function solidSquare(): Float32Array {
  const h = MARKER_HALF;
  return new Float32Array([-h, 0, -h, h, 0, -h, h, 0, -h, h, 0, h, h, 0, h, -h, 0, h, -h, 0, h, -h, 0, -h]);
}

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

  // Per-token alpha: the fade the caller last wrote times the token's dim, with the dragged origin held at 0.22.
  let lastAlphas: ReadonlyMap<string, number> = new Map();
  let originId: string | null = null;
  const alphaOf = (id: string, slot: Slot): number => {
    const value = (lastAlphas.get(id) ?? 1) * slot.dim;
    return id === originId ? Math.min(value, ORIGIN_DIM) : value;
  };
  const writeSlot = (id: string): void => {
    const slot = slots.get(id);
    if (!slot) return;
    const value = alphaOf(id, slot);
    slot.disc.attribute.setX(slot.disc.index, value);
    if (rimAlpha) for (let v = slot.rim.start; v < slot.rim.start + slot.rim.count; v += 1) rimAlpha.setX(v, value);
  };
  const flushAlphas = (): void => {
    for (const attribute of alphaAttributes) attribute.needsUpdate = true;
    if (rimAlpha) rimAlpha.needsUpdate = true;
  };
  const setOrigin = (next: string | null): void => {
    if (next === originId) return;
    const previous = originId;
    originId = next;
    if (previous !== null) writeSlot(previous);
    if (next !== null) writeSlot(next);
    flushAlphas();
  };

  // The preview objects: built on first use, then only moved, recoloured and shown or hidden.
  interface PreviewObjects {
    root: THREE.Group;
    ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    solid: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    dashed: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  }
  let preview: PreviewObjects | null = null;
  const previewObjects = (): PreviewObjects => {
    if (preview) return preview;
    const root = new THREE.Group();
    root.name = 'encounter-token-preview';
    const ghostGeometry = new THREE.CircleGeometry(DISC_RADIUS, DISC_SEGMENTS).rotateX(-Math.PI / 2);
    const ghost = new THREE.Mesh(
      ghostGeometry,
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    ghost.userData = { janus_preview: 'ghost' };
    ghost.renderOrder = ORDER.ghost;
    const marker = (positions: Float32Array, name: string) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const line = new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({ transparent: true, opacity: MARKER_OPACITY, depthWrite: false }),
      );
      line.userData = { janus_preview: name };
      line.renderOrder = ORDER.marker;
      line.frustumCulled = false;
      return line;
    };
    const solid = marker(solidSquare(), 'marker-solid');
    const dashed = marker(dashedSquare(), 'marker-dashed');
    for (const object of [ghost, solid, dashed]) {
      object.raycast = noPick;
      object.visible = false;
      geometries.add(object.geometry);
      materials.add(object.material);
      root.add(object);
    }
    group.add(root);
    preview = { root, ghost, solid, dashed };
    return preview;
  };
  const showPreview = ({ cell, valid, type, showMarker = true }: TokenPreviewArgs, ghostOpacity: number): void => {
    if (!Number.isFinite(cell?.x) || !Number.isFinite(cell?.y)) return;
    const objects = previewObjects();
    const at = cellCentreWorld(cell, centre);
    const drawType = TYPE_ORDER.includes(type) ? type : 'object';
    objects.ghost.position.set(at.x, y, at.z);
    objects.ghost.material.color.set(TOKEN_COLORS[drawType]);
    objects.ghost.material.opacity = ghostOpacity;
    objects.ghost.visible = true;
    for (const line of [objects.solid, objects.dashed]) {
      line.position.set(at.x, y + PREVIEW_LIFT, at.z);
      line.material.color.set(valid ? MARKER_VALID : MARKER_INVALID);
      line.visible = false;
    }
    (valid ? objects.solid : objects.dashed).visible = showMarker;
  };

  return {
    group,
    drawCalls: countDrawCalls(group),
    setDragPreview(args) {
      showPreview(args, GHOST_DRAG_OPACITY);
      setOrigin(slots.has(args?.tokenId) ? args.tokenId : null);
    },
    setPlacementPreview(args) {
      setOrigin(null);
      showPreview(args, GHOST_PLACEMENT_OPACITY);
    },
    clearPreview() {
      setOrigin(null);
      if (!preview) return;
      preview.ghost.visible = false;
      preview.solid.visible = false;
      preview.dashed.visible = false;
    },
    setAlphas(alphas) {
      lastAlphas = new Map(alphas);
      for (const id of slots.keys()) writeSlot(id);
      flushAlphas();
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      slots.clear();
      alphaAttributes.length = 0;
      rimAlpha = null;
      preview = null;
      originId = null;
      group.clear();
    },
  };
}
