/**
 * mergeParts — scaffold (RED). Replaced by the real merge helper in the GREEN commit.
 */
import type * as THREE from 'three';

export function mergeBucket(_geometries: readonly THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  throw new Error('mergeBucket: not implemented');
}

export function mergeSegmentPositions(_chunks: readonly (Float32Array | number[])[]): THREE.BufferGeometry | null {
  throw new Error('mergeSegmentPositions: not implemented');
}
