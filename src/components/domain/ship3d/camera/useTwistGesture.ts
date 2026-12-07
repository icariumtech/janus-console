/** Scaffold (RED): replaced in the GREEN commit. */
import type { CameraControlsImpl } from '@react-three/drei';

export const TWIST_SIGN = -1;

export interface UseTwistGestureOptions {
  controls: CameraControlsImpl | null;
  element: HTMLElement | null;
  enabled: boolean;
}

export function useTwistGesture(_options: UseTwistGestureOptions): void {}
