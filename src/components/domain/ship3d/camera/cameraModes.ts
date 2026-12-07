// RED scaffold: signatures only, wrong on purpose. Replaced in the GREEN commit.
import type { ViewProjection } from '../../encounter/geometry/viewOrientation';

export type CameraMode = 'top-down' | 'orbit';
export interface RestPose {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
}
export function cameraModeFor(_projection: ViewProjection): CameraMode {
  return 'top-down';
}
export function restPoseFor(
  _mode: CameraMode,
  _extent: { width: number; depth: number },
  _viewport: { width: number; height: number },
  _floorY: number,
): RestPose {
  return { position: [Number.NaN, 0, 0], target: [0, 0, 0], zoom: 0 };
}
