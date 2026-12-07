/**
 * iconTextures — door status glyphs and POI icons as three textures (Phase 39 plan 10, D-08, D-10, VIEW-04, VIEW-05).
 *
 * Door glyphs are the plain draw ops of `generate/doorIcons`, painted white on a transparent 64 px canvas with a
 * heavy stroke so they stay legible at 16 px; the material colour supplies the status colour. POI icons are the
 * bundled `ENCOUNTER_ICONS` inner SVG markup rasterised through an Image.
 *
 * Tampering rule (T-39-21): a POI icon name is authored data. It is only ever used as an own-property key into the
 * bundled icon table (the single allow list); anything else is the fallback marker plus one warning. No markup is
 * ever built from an authored string: the SVG wraps trusted bundled markup only.
 *
 * Drawing code takes the 2D context as a parameter and the provider takes its canvas factory and rasteriser by
 * injection, so it is testable in jsdom (which has no canvas 2D context). With no context the provider returns a
 * 1 by 1 transparent placeholder and never throws.
 */
import * as THREE from 'three';
import { ENCOUNTER_ICONS } from '@/components/domain/encounter/EncounterIcons';
import { DOOR_STATUSES, type DoorStatus } from './contract';
import { DOOR_ICON_SPECS, type IconOp } from './generate/doorIcons';
import { consoleLog } from './sceneLog';

/** The icon box of every op and of every bundled icon. */
const ICON_BOX = 64;
/** Door glyph stroke weight in the 64 px box: heavy, so a 16 px sprite stays legible. */
const GLYPH_STROKE = 5;
const WHITE = '#ffffff';

/** The small slice of CanvasRenderingContext2D the drawing uses, so a recording fake satisfies it. */
export interface Minimal2DContext {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  arc(cx: number, cy: number, r: number, start: number, end: number): void;
  closePath(): void;
  stroke(): void;
  fill(): void;
  strokeStyle: unknown;
  fillStyle: unknown;
  lineWidth: number;
  lineCap: unknown;
  lineJoin: unknown;
}

/**
 * Paint ops (64 box) onto a context at `size` px, white, stroking the ops marked `stroke` and filling the rest.
 * An empty list draws nothing.
 */
export function drawIconOps(ctx: Minimal2DContext, ops: readonly IconOp[], size: number): void {
  const k = size / ICON_BOX;
  ctx.strokeStyle = WHITE;
  ctx.fillStyle = WHITE;
  ctx.lineWidth = GLYPH_STROKE * k;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const op of ops) {
    ctx.beginPath();
    switch (op.op) {
      case 'line':
        ctx.moveTo(op.x1 * k, op.y1 * k);
        ctx.lineTo(op.x2 * k, op.y2 * k);
        break;
      case 'polyline':
        op.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * k, y * k) : ctx.lineTo(x * k, y * k)));
        if (op.closed) ctx.closePath();
        break;
      case 'rect':
        ctx.rect(op.x * k, op.y * k, op.w * k, op.h * k);
        break;
      case 'arc':
        ctx.arc(op.cx * k, op.cy * k, op.r * k, op.start, op.end);
        break;
    }
    if (op.stroke) ctx.stroke();
    else ctx.fill();
  }
}

/** True only for an own property: `constructor`, `__proto__` and friends are not icons. */
function hasOwn(table: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(table, key);
}

/**
 * An image data URL for a bundled icon, or null when `name` is not an own key of `table`. The name never enters
 * the markup: only the table's own (trusted) inner SVG does, with `currentColor` made white.
 */
export function svgDataUrl(name: string, table: Readonly<Record<string, string>>): string | null {
  if (typeof name !== 'string' || !hasOwn(table, name)) return null;
  const inner = table[name];
  if (typeof inner !== 'string') return null;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON_BOX} ${ICON_BOX}" ` +
    `width="${ICON_BOX}" height="${ICON_BOX}">${inner.replace(/currentColor/g, WHITE)}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface IconProvider {
  /** The white glyph texture of a door status (cached). */
  doorGlyph(status: DoorStatus): THREE.Texture;
  /** The icon texture of a POI icon name; the fallback marker for an unknown name (one warning per name). */
  poi(name: string): THREE.Texture;
  /** The plain diamond marker drawn for an unknown POI icon. */
  fallback(): THREE.Texture;
  /** Dispose every texture this provider made, once. Safe to call twice. */
  dispose(): void;
}

export interface IconProviderOptions {
  table?: Record<string, string>;
  /** Build the texture for a known icon from its data URL. The default draws it on a canvas through an Image. */
  rasterise?: (name: string, url: string) => THREE.Texture;
  /** A fresh canvas, or null when none can be made. The default is a DOM canvas. */
  makeCanvas?: () => HTMLCanvasElement | null;
  /** Called when an asynchronously loaded icon has been drawn (the component uses it to invalidate the frame). */
  onTextureReady?: () => void;
}

/** The fallback marker: a diamond outline with a filled centre, in the 64 box. */
const FALLBACK_OPS: readonly IconOp[] = [
  { op: 'polyline', points: [[32, 6], [58, 32], [32, 58], [6, 32]], closed: true, stroke: true },
  { op: 'polyline', points: [[32, 22], [42, 32], [32, 42], [22, 32]], closed: true, stroke: false },
];

function defaultCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = ICON_BOX;
  canvas.height = ICON_BOX;
  return canvas;
}

/** A 1 by 1 transparent texture, for a context that cannot draw. */
function placeholderTexture(): THREE.Texture {
  const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

export function createIconProvider(options: IconProviderOptions = {}): IconProvider {
  const table = options.table ?? ENCOUNTER_ICONS;
  const makeCanvas = options.makeCanvas ?? defaultCanvas;
  const owned = new Set<THREE.Texture>();
  const glyphs = new Map<DoorStatus, THREE.Texture>();
  const icons = new Map<string, THREE.Texture>();
  const warned = new Set<string>();
  let fallbackTexture: THREE.Texture | null = null;

  const track = <T extends THREE.Texture>(texture: T): T => {
    owned.add(texture);
    return texture;
  };

  /** A canvas texture with `paint` applied, or the placeholder when no 2D context exists. */
  function paintedTexture(ops: readonly IconOp[]): THREE.Texture {
    const canvas = makeCanvas();
    const ctx = canvas?.getContext('2d') ?? null;
    if (!canvas || !ctx) return track(placeholderTexture());
    drawIconOps(ctx as unknown as Minimal2DContext, ops, canvas.width);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return track(texture);
  }

  /** Rasterise a known icon: the canvas texture is returned now and filled in when the image has loaded. */
  function defaultRasterise(_name: string, url: string): THREE.Texture {
    const canvas = makeCanvas();
    const ctx = canvas?.getContext('2d') ?? null;
    if (!canvas || !ctx || typeof Image === 'undefined') return placeholderTexture();
    const texture = new THREE.CanvasTexture(canvas);
    const image = new Image();
    image.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      texture.needsUpdate = true;
      options.onTextureReady?.();
    };
    image.src = url;
    return texture;
  }
  const rasterise = options.rasterise ?? defaultRasterise;

  const fallback = (): THREE.Texture => (fallbackTexture ??= paintedTexture(FALLBACK_OPS));

  return {
    doorGlyph(status) {
      let texture = glyphs.get(status);
      if (!texture) {
        const known = (DOOR_STATUSES as readonly string[]).includes(status) ? status : 'CLOSED';
        texture = paintedTexture(DOOR_ICON_SPECS[known].ops);
        glyphs.set(status, texture);
      }
      return texture;
    },
    poi(name) {
      const cached = icons.get(name);
      if (cached) return cached;
      const url = svgDataUrl(name, table);
      if (url === null) {
        if (!warned.has(name)) {
          warned.add(name);
          consoleLog.warn(`ship3d: unknown POI icon ${JSON.stringify(String(name))}; drawing the fallback marker`);
        }
        return fallback();
      }
      const texture = track(rasterise(name, url));
      icons.set(name, texture);
      return texture;
    },
    fallback,
    dispose() {
      for (const texture of owned) texture.dispose();
      owned.clear();
      glyphs.clear();
      icons.clear();
      fallbackTexture = null;
    },
  };
}
