/** RED stub: types and signatures only, no table yet. */
import type { DoorStatus } from '../contract';

export type IconOp =
  | { op: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: boolean }
  | { op: 'polyline'; points: [number, number][]; closed: boolean; stroke: boolean }
  | { op: 'rect'; x: number; y: number; w: number; h: number; stroke: boolean }
  | { op: 'arc'; cx: number; cy: number; r: number; start: number; end: number; stroke: boolean };

export interface DoorIconSpec {
  status: DoorStatus;
  shape: string;
  colour: string;
  ops: IconOp[];
}

export const DOOR_ICON_SPECS = {} as Record<DoorStatus, DoorIconSpec>;

export function doorIconSpec(_status: unknown): DoorIconSpec {
  return undefined as unknown as DoorIconSpec;
}
