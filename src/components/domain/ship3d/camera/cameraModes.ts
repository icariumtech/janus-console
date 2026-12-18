/**
 * cameraModes — pure camera maths for the 3D encounter view (Phase 39, D-01, D-02, D-04). No React, no three
 * camera objects, no camera-controls import, so every rule here is unit-testable headless.
 *
 * Two modes ride on the existing wire value `encounter_projection`, no new field (D-01): 'top-down' draws an
 * orthographic camera looking straight down, 'iso' draws a perspective orbit camera. Both keep `camera.up` at
 * (0, 1, 0): camera-controls treats `camera.up` as the polar axis, so top-down is a polar angle of about 0
 * (`TOP_DOWN_POLAR_RAD`) with azimuth 0, which puts screen-right on world +X and screen-down on world +Z, the
 * orientation of the 2D top-down map at rotation offset 0.
 *
 * Spherical convention: position = target + d * (sin(phi) sin(theta), cos(phi), sin(phi) cos(theta)), phi the
 * polar angle from vertical, theta the azimuth.
 */
import type { ViewProjection } from '../../encounter/geometry/viewOrientation';

export type CameraMode = 'top-down' | 'orbit';

export interface Extent {
  width: number;
  depth: number;
}

export interface Viewport {
  /** CSS px. */
  width: number;
  height: number;
}

export interface RestPose {
  position: [number, number, number];
  target: [number, number, number];
  /** Orthographic: CSS px per grid cell. Perspective: 1. */
  zoom: number;
}

/** Perspective vertical field of view of the orbit camera (the same 35 degrees as the hologram canvas). */
export const ORBIT_FOV_DEG = 35;
/** Orbit rest pose: 30 degrees above the floor, 45 degrees round (assumption 6). */
export const ORBIT_ELEVATION_DEG = 30;
export const ORBIT_AZIMUTH_DEG = 45;
/** Top-down polar angle in radians: a hair off vertical, so the camera's up axis never degenerates. */
export const TOP_DOWN_POLAR_RAD = 0.001;
/** Breathing room around the footprint at the rest pose, CSS px on every side. */
export const FIT_MARGIN_PX = 16;

const DEG = Math.PI / 180;

/** 'top-down' stays top-down; 'iso' becomes the perspective orbit camera (D-01). */
export function cameraModeFor(projection: ViewProjection): CameraMode {
  return projection === 'iso' ? 'orbit' : 'top-down';
}

/**
 * The footprint after the ship root turns by `yawDeg` (the bounding box of the turned rectangle, about the
 * origin). 90 and 270 swap width and depth; other angles never occur but stay correct.
 */
export function rotatedExtent(extent: Extent, yawDeg: number): Extent {
  const sin = Math.abs(Math.sin(yawDeg * DEG));
  const cos = Math.abs(Math.cos(yawDeg * DEG));
  const clean = (v: number) => Math.round(v * 1e9) / 1e9;
  return {
    width: clean(extent.width * cos + extent.depth * sin),
    depth: clean(extent.width * sin + extent.depth * cos),
  };
}

function spherical(target: [number, number, number], distance: number, phi: number, theta: number): [number, number, number] {
  return [
    target[0] + distance * Math.sin(phi) * Math.sin(theta),
    target[1] + distance * Math.cos(phi),
    target[2] + distance * Math.sin(phi) * Math.cos(theta),
  ];
}

/**
 * The shared rest pose of a mode (D-02): the camera every GM change of mode, rotation or deck resets to, and the
 * pose the framing tests check. The anchor is the deck centre (assumption 16): the world origin at the deck floor.
 *
 * Top-down: straight above the target, looking down; zoom is the largest CSS px per cell at which the footprint
 * fits the viewport minus `FIT_MARGIN_PX` on every side. Orbit: distance chosen so the footprint's bounding
 * sphere fits the narrower of the vertical and horizontal fields of view, minus the same margin.
 *
 * The orthographic camera is framed here, never by a box-fit helper (camera-controls does not support those for
 * orthographic cameras).
 */
export function restPoseFor(mode: CameraMode, extent: Extent, viewport: Viewport, floorY: number): RestPose {
  const target: [number, number, number] = [0, floorY, 0];
  const radius = Math.hypot(extent.width, extent.depth) / 2;
  const vw = Math.max(viewport.width, 1);
  const vh = Math.max(viewport.height, 1);

  if (mode === 'top-down') {
    const zoom = Math.min(
      Math.max(vw - 2 * FIT_MARGIN_PX, 1) / extent.width,
      Math.max(vh - 2 * FIT_MARGIN_PX, 1) / extent.depth,
    );
    const height = Math.max(radius * 4, 10);
    return { position: [target[0], target[1] + height, target[2]], target, zoom };
  }

  const tanHalfV = Math.tan((ORBIT_FOV_DEG * DEG) / 2);
  const tanV = (tanHalfV * Math.max(vh - 2 * FIT_MARGIN_PX, 1)) / vh;
  const tanH = (tanHalfV * (vw / vh) * Math.max(vw - 2 * FIT_MARGIN_PX, 1)) / vw;
  const tan = Math.min(tanV, tanH);
  // A sphere of radius r is tangent to a cone of half angle a at distance r / sin(a), with tan(a) = tan.
  const distance = (Math.max(radius, 0.5) * Math.sqrt(1 + tan * tan)) / tan;
  const phi = (90 - ORBIT_ELEVATION_DEG) * DEG;
  return { position: spherical(target, distance, phi, ORBIT_AZIMUTH_DEG * DEG), target, zoom: 1 };
}

/** One grid cell may never show larger than this many CSS px (the zoom-in cap, UI-SPEC Limits). */
export const MAX_CELL_PX = 96;
/** Orbit polar angle (from vertical) stays between 10 and 80 degrees: never below the floor, never flat on top. */
export const ORBIT_MIN_POLAR_RAD = 10 * DEG;
export const ORBIT_MAX_POLAR_RAD = 80 * DEG;
/** The pan target may leave the footprint by 25 percent. */
export const PAN_GROWTH = 1.25;

type Vec3 = [number, number, number];

export interface ControlLimits {
  /** Orthographic only (CSS px per cell); the orbit camera keeps the camera-controls defaults. */
  minZoom: number;
  maxZoom: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  /** Perspective only; the top-down camera keeps the camera-controls defaults. */
  minDistance: number;
  maxDistance: number;
  /** The pan target stays inside this box (world units). */
  boundary: { min: Vec3; max: Vec3 };
}

/**
 * Zoom, polar and pan limits of a mode (D-04, UI-SPEC Limits). Top-down: the zoom floor is the fit zoom (the
 * whole deck inside the viewport with the margin), the cap is `MAX_CELL_PX`, the polar angle is locked at
 * `TOP_DOWN_POLAR_RAD` so a drag can only yaw. Orbit: polar 10 to 80 degrees, and the camera distance runs from
 * the closest at which a cell is `MAX_CELL_PX` wide to twice the rest distance. The rest framing always wins
 * over the cap: a deck so small that the fit zoom is above the cap keeps its fit zoom as both floor and cap.
 */
export function controlLimitsFor(mode: CameraMode, extent: Extent, viewport: Viewport, floorY: number): ControlLimits {
  const rest = restPoseFor(mode, extent, viewport, floorY);
  const boundary = {
    min: [(-extent.width / 2) * PAN_GROWTH, floorY - 1, (-extent.depth / 2) * PAN_GROWTH] as Vec3,
    max: [(extent.width / 2) * PAN_GROWTH, floorY + 1, (extent.depth / 2) * PAN_GROWTH] as Vec3,
  };

  if (mode === 'top-down') {
    return {
      minZoom: rest.zoom,
      maxZoom: Math.max(MAX_CELL_PX, rest.zoom),
      minPolarAngle: TOP_DOWN_POLAR_RAD,
      maxPolarAngle: TOP_DOWN_POLAR_RAD,
      minDistance: Number.EPSILON,
      maxDistance: Infinity,
      boundary,
    };
  }

  const restDistance = Math.hypot(
    rest.position[0] - rest.target[0],
    rest.position[1] - rest.target[1],
    rest.position[2] - rest.target[2],
  );
  const tanHalfV = Math.tan((ORBIT_FOV_DEG * DEG) / 2);
  const capDistance = Math.max(viewport.height, 1) / (2 * MAX_CELL_PX * tanHalfV);
  return {
    minZoom: 0.01,
    maxZoom: Infinity,
    minPolarAngle: ORBIT_MIN_POLAR_RAD,
    maxPolarAngle: ORBIT_MAX_POLAR_RAD,
    minDistance: Math.min(capDistance, restDistance),
    maxDistance: restDistance * 2,
    boundary,
  };
}

/** The camera-controls action constants the rig needs; passed in so this module never imports the library. */
export interface ActionConstants {
  NONE: number;
  ROTATE: number;
  TRUCK: number;
  DOLLY: number;
  ZOOM: number;
  TOUCH_ROTATE: number;
  TOUCH_TRUCK: number;
  TOUCH_ZOOM_TRUCK: number;
  TOUCH_DOLLY_TRUCK: number;
}

export interface ControlActions {
  mouseButtons: { left: number; middle: number; right: number; wheel: number };
  touches: { one: number; two: number; three: number };
}

const actionCache = new WeakMap<object, Record<CameraMode, ControlActions>>();

/**
 * Mouse and touch actions of a mode (D-04). Top-down: one finger pans, two fingers pan and zoom; left drag is
 * the rotate action (a yaw, because the polar angle is locked), right drag pans, the wheel zooms. Orbit: one
 * finger orbits, two fingers pan and dolly; left drag orbits, right drag pans, the wheel dollies. The middle
 * button does nothing. camera-controls 3.1.2 has no Shift binding and no twist gesture: the Shift-drag yaw is not
 * offered, and plan 08 adds twist as a custom handler.
 *
 * The result is cached per `ACTION` object, so the rig re-applies identical objects on every render.
 */
export function controlActionsFor(mode: CameraMode, ACTION: ActionConstants): ControlActions {
  let byMode = actionCache.get(ACTION);
  if (!byMode) {
    byMode = {
      'top-down': {
        mouseButtons: { left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.ZOOM },
        touches: { one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK },
      },
      orbit: {
        mouseButtons: { left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.DOLLY },
        touches: { one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_TRUCK, three: ACTION.TOUCH_TRUCK },
      },
    };
    actionCache.set(ACTION, byMode);
  }
  return byMode[mode];
}

const panOnlyCache = new WeakMap<object, ControlActions>();

/**
 * The pan-only top-down actions of the editor surface (Phase 42, D-09): the top-down map with the left button on
 * TRUCK, so left drag, right drag and one finger all pan, the wheel and a pinch zoom, and nothing rotates, yaws or
 * twists. The stock 'top-down' entry of `controlActionsFor` is deliberately left alone. Cached per `ACTION` object
 * so the identity is stable across renders (drei re-applies props on identity change).
 */
export function panOnlyActionsFor(ACTION: ActionConstants): ControlActions {
  let actions = panOnlyCache.get(ACTION);
  if (!actions) {
    actions = {
      mouseButtons: { left: ACTION.TRUCK, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.ZOOM },
      touches: { one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK },
    };
    panOnlyCache.set(ACTION, actions);
  }
  return actions;
}

/** Position and target may differ by this fraction of the larger footprint side before the pose counts as moved. */
export const POSE_POSITION_TOLERANCE = 1e-3;
/** Zoom may differ by this fraction before the pose counts as moved. */
export const POSE_ZOOM_TOLERANCE = 1e-3;

/**
 * Whether a local camera pose has left the shared one (D-02). Position and target compare with a tolerance of
 * `POSE_POSITION_TOLERANCE` of the larger footprint side (at least one world unit), zoom relatively. A pose with a
 * non-finite number counts as differing: it can never be trusted to equal the shared one.
 */
export function poseDiffers(a: RestPose, b: RestPose, extent: Extent): boolean {
  const all = [...a.position, ...a.target, a.zoom, ...b.position, ...b.target, b.zoom];
  if (!all.every(Number.isFinite)) return true;
  const tolerance = POSE_POSITION_TOLERANCE * Math.max(extent.width, extent.depth, 1);
  for (let i = 0; i < 3; i += 1) {
    if (Math.abs(a.position[i] - b.position[i]) > tolerance) return true;
    if (Math.abs(a.target[i] - b.target[i]) > tolerance) return true;
  }
  return Math.abs(a.zoom - b.zoom) > POSE_ZOOM_TOLERANCE * Math.max(Math.abs(a.zoom), Math.abs(b.zoom), 1e-9);
}

/** A plain RestPose from camera-controls' position and target vectors and the camera zoom (no three import here). */
export function poseFromControls(
  position: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  zoom: number,
): RestPose {
  return {
    position: [position.x, position.y, position.z],
    target: [target.x, target.y, target.z],
    zoom,
  };
}
