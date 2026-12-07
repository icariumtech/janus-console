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
