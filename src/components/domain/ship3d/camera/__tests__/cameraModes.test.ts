/**
 * cameraModes: the pure rest pose, limits and orientation of the two encounter cameras (Phase 39 plan 01, D-01,
 * D-02, D-04). three cameras are built without WebGL; the golden uses the real camera-controls class to apply the
 * pose, so it checks what the rig really produces.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CameraControlsImpl } from '@react-three/drei';
import {
  FIT_MARGIN_PX,
  MAX_CELL_PX,
  ORBIT_FOV_DEG,
  ORBIT_ELEVATION_DEG,
  TOP_DOWN_POLAR_RAD,
  cameraModeFor,
  controlLimitsFor,
  restPoseFor,
  rotatedExtent,
  type CameraMode,
  type Extent,
  type Viewport,
} from '../cameraModes';

// camera-controls needs the subset of three it uses, exactly as drei installs it.
CameraControlsImpl.install({
  THREE: {
    Box3: THREE.Box3,
    MathUtils: { clamp: THREE.MathUtils.clamp },
    Matrix4: THREE.Matrix4,
    Quaternion: THREE.Quaternion,
    Raycaster: THREE.Raycaster,
    Sphere: THREE.Sphere,
    Spherical: THREE.Spherical,
    Vector2: THREE.Vector2,
    Vector3: THREE.Vector3,
    Vector4: THREE.Vector4,
  },
});

const VIEWPORTS: Record<string, Viewport> = {
  landscape: { width: 1600, height: 900 },
  square: { width: 800, height: 800 },
  portrait: { width: 540, height: 960 },
};
const EXTENTS: Record<string, Extent> = {
  wide: { width: 40, depth: 14 },
  tall: { width: 12, depth: 36 },
};

function orthographicFor(viewport: Viewport): THREE.OrthographicCamera {
  return new THREE.OrthographicCamera(viewport.width / -2, viewport.width / 2, viewport.height / 2, viewport.height / -2, 0.1, 5000);
}

/** A camera at the rest pose, applied through a real camera-controls instance (no transition). */
function cameraAtRest(mode: CameraMode, extent: Extent, viewport: Viewport, floorY = 0): THREE.Camera {
  const pose = restPoseFor(mode, extent, viewport, floorY);
  const camera =
    mode === 'top-down'
      ? orthographicFor(viewport)
      : new THREE.PerspectiveCamera(ORBIT_FOV_DEG, viewport.width / viewport.height, 0.1, 5000);
  const controls = new CameraControlsImpl(camera, document.createElement('div'));
  if (mode === 'top-down') {
    controls.minPolarAngle = TOP_DOWN_POLAR_RAD;
    controls.maxPolarAngle = TOP_DOWN_POLAR_RAD;
  }
  void controls.setLookAt(...pose.position, ...pose.target, false);
  void controls.zoomTo(pose.zoom, false);
  controls.update(0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  controls.dispose();
  return camera;
}

describe('cameraModeFor (D-01)', () => {
  it('maps top-down to the orthographic mode and iso to the orbit mode', () => {
    expect(cameraModeFor('top-down')).toBe('top-down');
    expect(cameraModeFor('iso')).toBe('orbit');
  });
});

describe('orientation golden: top-down matches the 2D map at rotation offset 0', () => {
  const viewport = VIEWPORTS.landscape;
  const camera = cameraAtRest('top-down', EXTENTS.wide, viewport);
  const ndc = (x: number, z: number) => new THREE.Vector3(x, 0, z).project(camera);

  it('puts world +X (grid +x) on screen right', () => {
    expect(ndc(5, 0).x).toBeGreaterThan(ndc(0, 0).x);
    expect(ndc(5, 0).y).toBeCloseTo(ndc(0, 0).y, 3);
  });

  it('puts world +Z (grid +y) on screen down (NDC y decreases)', () => {
    expect(ndc(0, 5).y).toBeLessThan(ndc(0, 0).y);
    expect(ndc(0, 5).x).toBeCloseTo(ndc(0, 0).x, 3);
  });

  it('keeps camera.up at (0, 1, 0)', () => {
    expect(camera.up.toArray()).toEqual([0, 1, 0]);
  });

  it('looks straight down: the camera sits over the target', () => {
    expect(camera.position.x).toBeCloseTo(0, 1);
    expect(camera.position.z).toBeCloseTo(0, 1);
    expect(camera.position.y).toBeGreaterThan(0);
  });
});

describe('framing: the footprint fits the viewport minus the margin (D-02)', () => {
  const modes: CameraMode[] = ['top-down', 'orbit'];
  for (const mode of modes) {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      for (const [exName, extent] of Object.entries(EXTENTS)) {
        it(`${mode}, ${vpName} viewport, ${exName} footprint: every corner projects inside`, () => {
          const camera = cameraAtRest(mode, extent, viewport, 3.2);
          const limitX = viewport.width / 2 - FIT_MARGIN_PX + 0.5;
          const limitY = viewport.height / 2 - FIT_MARGIN_PX + 0.5;
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const p = new THREE.Vector3((sx * extent.width) / 2, 3.2, (sz * extent.depth) / 2).project(camera);
              expect(Math.abs(p.x) * (viewport.width / 2)).toBeLessThanOrEqual(limitX);
              expect(Math.abs(p.y) * (viewport.height / 2)).toBeLessThanOrEqual(limitY);
            }
          }
        });
      }
    }
  }

  it('orbit rest pose sits at elevation 30 degrees above the floor, azimuth 45', () => {
    const pose = restPoseFor('orbit', EXTENTS.wide, VIEWPORTS.landscape, 0);
    const [dx, dy, dz] = [pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]];
    expect((Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI).toBeCloseTo(ORBIT_ELEVATION_DEG, 6);
    expect((Math.atan2(dx, dz) * 180) / Math.PI).toBeCloseTo(45, 6);
    expect(pose.zoom).toBe(1);
  });

  it('a footprint turned by 90 degrees swaps width and depth', () => {
    expect(rotatedExtent({ width: 40, depth: 14 }, 90)).toEqual({ width: 14, depth: 40 });
    expect(rotatedExtent({ width: 40, depth: 14 }, 180)).toEqual({ width: 40, depth: 14 });
  });
});

describe('controlLimitsFor (D-04)', () => {
  const viewport = VIEWPORTS.landscape;
  const extent = EXTENTS.wide;

  it('top-down: the zoom floor is the fit zoom, the cap is 96 CSS px per cell, the polar angle is locked', () => {
    const rest = restPoseFor('top-down', extent, viewport, 0);
    const limits = controlLimitsFor('top-down', extent, viewport, 0);
    expect(limits.minZoom).toBe(rest.zoom);
    expect(limits.maxZoom).toBe(MAX_CELL_PX);
    expect(MAX_CELL_PX).toBe(96);
    expect(limits.minPolarAngle).toBe(TOP_DOWN_POLAR_RAD);
    expect(limits.maxPolarAngle).toBe(TOP_DOWN_POLAR_RAD);
  });

  it('top-down: a footprint small enough to fit above 96 px per cell never gets a floor above the cap', () => {
    const limits = controlLimitsFor('top-down', { width: 4, depth: 4 }, viewport, 0);
    expect(limits.minZoom).toBeLessThanOrEqual(limits.maxZoom);
  });

  it('pans within the footprint grown by 25 percent, around the deck floor', () => {
    const { boundary } = controlLimitsFor('top-down', extent, viewport, 3.2);
    expect(boundary.min[0]).toBeCloseTo((-extent.width / 2) * 1.25, 9);
    expect(boundary.max[0]).toBeCloseTo((extent.width / 2) * 1.25, 9);
    expect(boundary.min[2]).toBeCloseTo((-extent.depth / 2) * 1.25, 9);
    expect(boundary.max[2]).toBeCloseTo((extent.depth / 2) * 1.25, 9);
    expect(boundary.min[1]).toBeLessThanOrEqual(3.2);
    expect(boundary.max[1]).toBeGreaterThanOrEqual(3.2);
  });

  it('orbit: the polar angle stays between 10 and 80 degrees and the distance keeps the deck framed', () => {
    const rest = restPoseFor('orbit', extent, viewport, 0);
    const restDistance = Math.hypot(...(rest.position.map((v, i) => v - rest.target[i]) as [number, number, number]));
    const limits = controlLimitsFor('orbit', extent, viewport, 0);
    expect(limits.minPolarAngle).toBeCloseTo((10 * Math.PI) / 180, 9);
    expect(limits.maxPolarAngle).toBeCloseTo((80 * Math.PI) / 180, 9);
    expect(limits.minDistance).toBeGreaterThan(0);
    expect(limits.minDistance).toBeLessThan(restDistance);
    expect(limits.maxDistance).toBeGreaterThanOrEqual(restDistance);
    expect(Number.isFinite(limits.maxDistance)).toBe(true);
    // The closest orbit camera still shows a cell no larger than the cap.
    const cellPx = viewport.height / (2 * limits.minDistance * Math.tan((ORBIT_FOV_DEG * Math.PI) / 360));
    expect(cellPx).toBeLessThanOrEqual(MAX_CELL_PX + 1e-6);
  });

  it('orbit: the polar clamp keeps the camera above the floor', () => {
    const limits = controlLimitsFor('orbit', extent, viewport, 0);
    expect(limits.maxPolarAngle).toBeLessThan(Math.PI / 2);
  });
});
