/**
 * fadeMaterials — fade every material under an object without losing its baked opacity (Phase 40, D-09).
 *
 * A deck's content carries its own dim in the material (the GM ghost dim of 0.22 is baked into `opacity`
 * or `uniforms.uOpacity` at build time), so a fade must MULTIPLY the base, never overwrite it
 * (RESEARCH Pitfall 3). The first time a material is seen its base is stored in `userData.fadeBase` and
 * never overwritten; every call then writes `base * factor`, and a factor of 1 writes the base back.
 * `applyFade` never creates or replaces a material, so a later call picks up a mesh added after the first.
 *
 * Material classes under the deck content (grep of `ship3d/scene` and `hologram`):
 *  - ShaderMaterial from `createHoloMaterial`: fades through `uniforms.uOpacity`.
 *  - LineBasicMaterial (edges, overlay lines), MeshBasicMaterial (overlay decals, shaft stub fill) and
 *    PointsMaterial (door icons): fade through `opacity`.
 *  - The shaft stub marker ShaderMaterial keeps its ghost dim per vertex (`aDim`) and multiplies it by a
 *    `uOpacity` uniform (plan 12), so it fades like the rest of its deck.
 *  - A ShaderMaterial without `uOpacity` is never touched.
 *
 * Pure of React and of WebGL: it only reads and writes material properties.
 */
import type * as THREE from 'three';

interface FadeBase {
  opacity: number;
  /** Base of `uniforms.uOpacity`, for a ShaderMaterial that has it. */
  uOpacity: number | null;
  transparent: boolean;
}

function readBase(material: THREE.Material): FadeBase | null {
  const stored = material.userData.fadeBase as FadeBase | undefined;
  if (stored) return stored;
  const shader = material as THREE.ShaderMaterial;
  let uOpacity: number | null = null;
  if (shader.isShaderMaterial) {
    const uniform = shader.uniforms?.uOpacity;
    if (!uniform || typeof uniform.value !== 'number') return null; // unfadeable: leave it alone
    uOpacity = uniform.value;
  }
  const base: FadeBase = { opacity: material.opacity, uOpacity, transparent: material.transparent };
  material.userData.fadeBase = base;
  return base;
}

function fadeMaterial(material: THREE.Material, factor: number): void {
  const base = readBase(material);
  if (!base) return;
  if (base.uOpacity !== null) {
    (material as THREE.ShaderMaterial).uniforms.uOpacity.value = base.uOpacity * factor;
  } else {
    material.opacity = base.opacity * factor;
  }
  material.transparent = factor < 1 ? true : base.transparent;
}

/** Set every material under `root` to its base opacity times `factor` (clamped to 0..1; non-finite is 1). */
export function applyFade(root: THREE.Object3D, factor: number): void {
  const f = Number.isFinite(factor) ? Math.min(1, Math.max(0, factor)) : 1;
  const seen = new Set<THREE.Material>();
  root.traverse((object) => {
    const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      if (seen.has(m)) continue;
      seen.add(m);
      fadeMaterial(m, f);
    }
  });
}
