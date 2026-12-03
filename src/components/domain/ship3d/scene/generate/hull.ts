/**
 * hull — default hull shells (Phase 38 plan 07). RED stub: replaced by the implementation commit.
 */
import { BufferGeometry } from 'three';
import type { HullDef } from '@/types/encounterMap';
import type { Centre } from '../contract';
import type { Outline } from './shapes';

export function hullShellOutlines(_shared: HullDef | null | undefined, _deck: HullDef | null | undefined): Outline[] {
  return [];
}

export function hullShellRange(
  _level: number,
  _distinctLevels: number[],
  _lowestLevel: number,
  _spacing: number,
): { y0: number; y1: number } {
  return { y0: 0, y1: 0 };
}

export function hullShellGeometry(_outlines: Outline[], _y0: number, _y1: number, _centre: Centre): BufferGeometry {
  return new BufferGeometry();
}

export function hullOutlineSegments(_outlines: Outline[], _y0: number, _y1: number, _centre: Centre): BufferGeometry {
  return new BufferGeometry();
}
