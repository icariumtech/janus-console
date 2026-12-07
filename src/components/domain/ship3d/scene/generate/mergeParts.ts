/**
 * mergeParts — merge many geometries of one style bucket into one (Phase 39 plan 07, D-12).
 *
 * The encounter builder draws every settled room slab, wall, outline and door bar of a style bucket as ONE mesh,
 * so a whole deck fits the phone draw-call budget. The sources are owned by the node geometry cache and are never
 * modified or disposed here: the merge reads normalised copies and always returns a new geometry.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function vertexCount(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  return position ? position.count : 0;
}

/** The attribute names every geometry carries: the set mergeGeometries needs to be identical across inputs. */
function commonAttributes(geometries: readonly BufferGeometry[]): string[] {
  const [first, ...rest] = geometries;
  return Object.keys(first.attributes).filter((name) => rest.every((g) => g.getAttribute(name) !== undefined));
}

/**
 * One non-indexed geometry holding the sources' triangles (or segments). Inputs may differ in index and in
 * extra attributes (uv): the extras are dropped. Returns null for nothing to merge or a failed merge. Never
 * returns, modifies or disposes a source.
 */
export function mergeBucket(geometries: readonly BufferGeometry[]): BufferGeometry | null {
  const usable = geometries.filter((g) => vertexCount(g) > 0);
  if (usable.length === 0) return null;
  const names = commonAttributes(usable);
  if (!names.includes('position')) {
    console.warn('ship3d: skipped a geometry bucket whose members share no position attribute');
    return null;
  }
  // A fresh BufferGeometry per source: toNonIndexed() makes new attributes for an indexed source; a
  // non-indexed source shares its attribute objects, which mergeGeometries only reads.
  const normalised = usable.map((source) => {
    const flat = source.index !== null ? source.toNonIndexed() : source;
    const copy = new BufferGeometry();
    for (const name of names) copy.setAttribute(name, flat.getAttribute(name));
    return copy;
  });
  const merged = mergeGeometries(normalised, false);
  if (!merged) {
    console.warn('ship3d: a geometry bucket could not be merged and was skipped');
    return null;
  }
  merged.clearGroups();
  return merged;
}

/** Concatenate line-segment position arrays (xyz triples) into one geometry; null when there is nothing to draw. */
export function mergeSegmentPositions(chunks: readonly (Float32Array | number[])[]): BufferGeometry | null {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  if (total === 0) return null;
  const positions = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    positions.set(chunk, offset);
    offset += chunk.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}
