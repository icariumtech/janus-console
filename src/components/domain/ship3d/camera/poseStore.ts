/**
 * poseStore — the per-tab storage codec for the local camera pose (Phase 40, D-14, VIEW-09).
 *
 * A player's look-around (orbit, zoom, pan) is saved per location slug together with the four wire values
 * it was made against: slug, projection, rotation offset and deck id. A reload applies it only when all four
 * still match the live wire values; otherwise the display shows the shared pose. A GM mode or 90 degree
 * change clears it (the GM wins), as does RESET VIEW. The caller chooses when to save (the end of a
 * look-around gesture, never every frame) and when to clear.
 *
 * The stored value is untrusted (another script or a stale tab could have written anything): `loadPose`
 * checks the version, the exact shape, finite bounded numbers and a size cap, discards a bad entry, and
 * never throws. Every storage call is guarded (private-mode and quota errors). Only a slug, three short
 * wire strings and numbers are stored, never a token, credential or payload content.
 *
 * Pure: no React, no three.js and no browser global. The storage object is a parameter.
 */

/** Key = prefix plus the location slug: entries are scoped per location (D-14). */
export const POSE_KEY_PREFIX = 'janus.ship3d.pose.';

/** The slice of the web Storage interface this codec needs. */
export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** The four wire values a pose is saved against. */
export interface PoseWire {
  slug: string;
  projection: string;
  rotationOffset: number;
  deckId: string;
}

export interface StoredPose {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
}

/**
 * A pose as the terminal reports it to the server so the GM Player View card can mirror it. `viewHeight` is the
 * canvas height in CSS px: an orthographic zoom is px per grid cell, so a smaller canvas scales it by its own height.
 */
export interface PoseReport {
  wire: PoseWire;
  pose: StoredPose;
  viewHeight: number;
}

/** What the card applies: the reported pose and the canvas height it was made on. */
export interface FollowPose extends StoredPose {
  viewHeight: number;
}

const VERSION = 1;
/** Longest raw stored value accepted or written, in characters. */
const MAX_RAW_CHARS = 2000;
/** Largest absolute value of any stored number. */
const MAX_ABS = 1e6;

const keyFor = (slug: string): string => `${POSE_KEY_PREFIX}${slug}`;

const isBoundedNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= MAX_ABS;

function isTriple(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every(isBoundedNumber);
}

function hasExactKeys(v: unknown, keys: string[]): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const own = Object.keys(v);
  return own.length === keys.length && keys.every((k) => own.includes(k));
}

function isPose(v: unknown): v is StoredPose {
  return hasExactKeys(v, ['position', 'target', 'zoom']) && isTriple(v.position) && isTriple(v.target) && isBoundedNumber(v.zoom) && v.zoom > 0;
}

function isWire(v: unknown): v is PoseWire {
  return (
    hasExactKeys(v, ['slug', 'projection', 'rotationOffset', 'deckId']) &&
    typeof v.slug === 'string' &&
    typeof v.projection === 'string' &&
    isBoundedNumber(v.rotationOffset) &&
    typeof v.deckId === 'string'
  );
}

function sameWire(a: PoseWire, b: PoseWire): boolean {
  return a.slug === b.slug && a.projection === b.projection && a.rotationOffset === b.rotationOffset && a.deckId === b.deckId;
}

/** Remove an entry, swallowing any storage error. */
function discard(storage: StorageLike, slug: string): void {
  try {
    storage.removeItem(keyFor(slug));
  } catch {
    // a storage that throws is treated as empty
  }
}

/** Save the pose with the wire it was made against. Returns false (storing nothing) when it is refused or the storage throws. */
export function savePose(storage: StorageLike, wire: PoseWire, pose: StoredPose): boolean {
  if (!isPose(pose) || !isWire(wire) || wire.slug === '') return false;
  const raw = JSON.stringify({
    v: VERSION,
    wire: { slug: wire.slug, projection: wire.projection, rotationOffset: wire.rotationOffset, deckId: wire.deckId },
    pose: { position: [...pose.position], target: [...pose.target], zoom: pose.zoom },
  });
  if (raw.length > MAX_RAW_CHARS) return false;
  try {
    storage.setItem(keyFor(wire.slug), raw);
    return true;
  } catch {
    return false;
  }
}

/**
 * The saved pose, only when the entry is well formed and its four wire values equal `wire`. A malformed entry
 * is removed and reads as no pose; a well formed entry for other wire values is kept and reads as no pose.
 */
export function loadPose(storage: StorageLike, wire: PoseWire): StoredPose | null {
  let raw: string | null;
  try {
    raw = storage.getItem(keyFor(wire.slug));
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown = null;
  if (raw.length <= MAX_RAW_CHARS) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!hasExactKeys(parsed, ['v', 'wire', 'pose']) || parsed.v !== VERSION || !isWire(parsed.wire) || !isPose(parsed.pose)) {
    discard(storage, wire.slug);
    return null;
  }
  if (!sameWire(parsed.wire, wire)) return null;
  const { position, target, zoom } = parsed.pose;
  return { position: [...position], target: [...target], zoom };
}

/** Remove the saved pose of a location (RESET VIEW, or a GM mode or 90 degree change). Missing is a no-op. */
export function clearPose(storage: StorageLike, slug: string): void {
  discard(storage, slug);
}
