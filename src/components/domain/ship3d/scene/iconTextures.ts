/**
 * iconTextures — scaffold for the RED step; replaced by the implementation in the GREEN commit.
 */
import type * as THREE from 'three';
import type { DoorStatus } from './contract';
import type { IconOp } from './generate/doorIcons';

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

export interface IconProvider {
  doorGlyph(status: DoorStatus): THREE.Texture;
  poi(name: string): THREE.Texture;
  fallback(): THREE.Texture;
  dispose(): void;
}

export interface IconProviderOptions {
  table?: Record<string, string>;
  rasterise?: (name: string, url: string) => THREE.Texture;
  makeCanvas?: () => HTMLCanvasElement | null;
  onTextureReady?: () => void;
}

export function drawIconOps(_ctx: Minimal2DContext, _ops: readonly IconOp[], _size: number): void {
  throw new Error('not implemented');
}

export function svgDataUrl(_name: string, _table: Readonly<Record<string, string>>): string | null {
  throw new Error('not implemented');
}

export function createIconProvider(_options?: IconProviderOptions): IconProvider {
  throw new Error('not implemented');
}
