/**
 * poseStore — the sessionStorage codec for the local camera pose (Phase 40, D-14). The storage is injected,
 * so these tests use a plain in-memory object and need no DOM.
 */
import { describe, it, expect } from 'vitest';
import { POSE_KEY_PREFIX, clearPose, loadPose, savePose, type PoseWire, type StorageLike, type StoredPose } from '../poseStore';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const wire: PoseWire = { slug: 'icarus', projection: 'iso', rotationOffset: 90, deckId: 'deck-a' };
const pose: StoredPose = { position: [10, 12.5, -3], target: [0, 0, 0], zoom: 1 };
const key = (slug: string) => `${POSE_KEY_PREFIX}${slug}`;

describe('poseStore', () => {
  it('round-trips a pose against an identical wire', () => {
    const s = memoryStorage();
    expect(savePose(s, wire, pose)).toBe(true);
    expect(loadPose(s, { ...wire })).toEqual(pose);
    expect(s.data.has(key('icarus'))).toBe(true);
  });

  it.each([
    ['projection', { projection: 'top-down' }],
    ['rotation offset', { rotationOffset: 180 }],
    ['deck id', { deckId: 'deck-b' }],
  ])('loads null when the %s differs from the saved wire', (_name, change) => {
    const s = memoryStorage();
    savePose(s, wire, pose);
    expect(loadPose(s, { ...wire, ...change })).toBeNull();
  });

  it('loads null when the slug differs, and scopes entries per slug', () => {
    const s = memoryStorage();
    savePose(s, wire, pose);
    expect(loadPose(s, { ...wire, slug: 'other' })).toBeNull();

    const otherPose: StoredPose = { position: [1, 2, 3], target: [4, 5, 6], zoom: 2 };
    savePose(s, { ...wire, slug: 'other' }, otherPose);
    expect(loadPose(s, wire)).toEqual(pose);
    expect(loadPose(s, { ...wire, slug: 'other' })).toEqual(otherPose);
    expect(s.data.size).toBe(2);
  });

  it('clears an entry by slug, and clearing a missing entry is a no-op', () => {
    const s = memoryStorage();
    savePose(s, wire, pose);
    savePose(s, { ...wire, slug: 'other' }, pose);
    clearPose(s, 'icarus');
    expect(loadPose(s, wire)).toBeNull();
    expect(s.data.has(key('icarus'))).toBe(false);
    expect(loadPose(s, { ...wire, slug: 'other' })).toEqual(pose);
    expect(() => clearPose(s, 'never-saved')).not.toThrow();
  });

  describe('discards a bad stored entry as no pose and removes it', () => {
    const good = {
      v: 1,
      wire: { slug: 'icarus', projection: 'iso', rotationOffset: 90, deckId: 'deck-a' },
      pose: { position: [10, 12.5, -3], target: [0, 0, 0], zoom: 1 },
    };
    const withPose = (patch: Record<string, unknown>) => ({ ...good, pose: { ...good.pose, ...patch } });
    const cases: Array<[string, string]> = [
      ['invalid JSON', '{not json'],
      ['a JSON null', 'null'],
      ['a JSON array', '[]'],
      ['a wrong version', JSON.stringify({ ...good, v: 2 })],
      ['a missing version', JSON.stringify({ wire: good.wire, pose: good.pose })],
      ['a missing pose field', JSON.stringify({ ...good, pose: { position: good.pose.position, target: good.pose.target } })],
      ['a missing wire field', JSON.stringify({ ...good, wire: { slug: 'icarus', projection: 'iso', rotationOffset: 90 } })],
      ['an extra field', JSON.stringify({ ...good, token: 'secret' })],
      ['a string where a number belongs', JSON.stringify(withPose({ zoom: '1' }))],
      ['a string inside a position', JSON.stringify(withPose({ position: [10, '12', -3] }))],
      ['an array of the wrong length', JSON.stringify(withPose({ position: [10, 12.5] }))],
      ['an array that is too long', JSON.stringify(withPose({ target: [0, 0, 0, 0] }))],
      ['an out-of-range number', JSON.stringify(withPose({ position: [2e6, 0, 0] }))],
      ['a non-finite number (null from JSON)', '{"v":1,"wire":{"slug":"icarus","projection":"iso","rotationOffset":90,"deckId":"deck-a"},"pose":{"position":[null,0,0],"target":[0,0,0],"zoom":1}}'],
      ['a zero zoom', JSON.stringify(withPose({ zoom: 0 }))],
      ['a raw value over 2000 characters', JSON.stringify({ ...good, wire: { ...good.wire, deckId: 'x'.repeat(2100) } })],
    ];

    it.each(cases)('%s', (_name, raw) => {
      const s = memoryStorage();
      s.setItem(key('icarus'), raw);
      expect(loadPose(s, wire)).toBeNull();
      expect(s.data.has(key('icarus'))).toBe(false);
    });
  });

  it('never throws out of the codec when the storage throws', () => {
    const boom = () => {
      throw new Error('SecurityError');
    };
    const broken: StorageLike = { getItem: boom, setItem: boom, removeItem: boom };
    expect(() => savePose(broken, wire, pose)).not.toThrow();
    expect(savePose(broken, wire, pose)).toBe(false);
    expect(() => loadPose(broken, wire)).not.toThrow();
    expect(loadPose(broken, wire)).toBeNull();
    expect(() => clearPose(broken, 'icarus')).not.toThrow();

    // getItem returns garbage and removeItem throws while discarding: still no throw
    const half: StorageLike = { getItem: () => '{bad', setItem: boom, removeItem: boom };
    expect(loadPose(half, wire)).toBeNull();
  });

  it('refuses to save a pose with a non-finite number and stores nothing', () => {
    const s = memoryStorage();
    expect(savePose(s, wire, { ...pose, zoom: Number.NaN })).toBe(false);
    expect(savePose(s, wire, { ...pose, position: [Number.POSITIVE_INFINITY, 0, 0] })).toBe(false);
    expect(savePose(s, wire, { ...pose, target: [0, Number.NEGATIVE_INFINITY, 0] })).toBe(false);
    expect(savePose(s, { ...wire, rotationOffset: Number.NaN }, pose)).toBe(false);
    expect(s.data.size).toBe(0);
  });

  it('does not overwrite an earlier good entry when a later save is refused', () => {
    const s = memoryStorage();
    savePose(s, wire, pose);
    savePose(s, wire, { ...pose, zoom: Number.NaN });
    expect(loadPose(s, wire)).toEqual(pose);
  });
});
