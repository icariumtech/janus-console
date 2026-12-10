/**
 * tokenScreenSize - the on-screen diameter of a token disc (Phase 40 plan 10; D-06).
 *
 * The initial letter on an imageless disc is drawn only when the disc is at least 24 CSS px across
 * (`shouldShowInitial`). This is the measurement: the centre of the disc is not enough, because the size on screen
 * depends on the camera (an orthographic zoom, a perspective distance, an orbit tilt). Four points on the rim, a
 * quarter turn apart in the floor plane, are projected with the picker's `projectToScreen` and the largest distance
 * between any two is the diameter. That is the disc's long axis on screen, so an almost edge-on disc is foreshortened
 * to a thin ellipse but never reads as zero.
 *
 * No React, no clock, no WebGL: only camera matrices. The camera's matrices must be current.
 */
import * as THREE from 'three';
import { projectToScreen } from '../ui/ScenePicker';

const rim = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/**
 * The long axis of the disc at `centreWorld` (world space, its plane horizontal) with `radius` in world units, in CSS
 * px for a canvas of `size`; null when the centre or any rim point cannot be placed on screen (behind the camera, far
 * outside the view, or non-finite input).
 */
export function discScreenDiameterPx(
  centreWorld: THREE.Vector3,
  radius: number,
  camera: THREE.Camera,
  size: { width: number; height: number },
): number | null {
  if (!Number.isFinite(radius)) return null;
  rim[0].set(centreWorld.x + radius, centreWorld.y, centreWorld.z);
  rim[1].set(centreWorld.x, centreWorld.y, centreWorld.z + radius);
  rim[2].set(centreWorld.x - radius, centreWorld.y, centreWorld.z);
  rim[3].set(centreWorld.x, centreWorld.y, centreWorld.z - radius);

  const screens: { x: number; y: number }[] = [];
  for (const point of rim) {
    const s = projectToScreen(point, camera, size);
    if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return null;
    screens.push(s);
  }
  let longest = 0;
  for (let i = 0; i < screens.length; i += 1) {
    for (let j = i + 1; j < screens.length; j += 1) {
      longest = Math.max(longest, Math.hypot(screens[i].x - screens[j].x, screens[i].y - screens[j].y));
    }
  }
  return longest;
}
