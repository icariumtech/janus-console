/**
 * revealState — the 3D room reveal/hide motion as pure functions (Phase 39, D-05, D-06).
 *
 * The 2D map already decides WHEN a room animates: `useRoomRevealAnimations` returns a Map of
 * RoomAnimEntry ({ anim, delayMs }) that is present from the visibility change until
 * delayMs + 400 + 50 ms later. The 3D view reuses those entries unchanged, so the cascade timing
 * (50 ms base, 75 ms stagger, 400 ms duration) has one source. This module turns an entry plus a
 * first-seen timestamp into a 0..1 progress value, and answers which rooms are drawn.
 *
 * No React, no three.js, no timers and no clock reads: every timestamp is a parameter, so the module
 * is deterministic and runs headless in Vitest. (The type-only import below is erased at build time.)
 *
 * Fog contract (D-06): a hidden room is never built into the player model, so a room that is hiding is
 * absent from the current model. Its PREVIOUS node is retained here for the length of its animation and
 * not one frame longer; nothing in this module can keep a hidden room alive past its fade (T-39-12).
 * A room with no start time is treated as settled, so a missing timestamp can never extend retention.
 */

import { DEFAULT_ANIMATION_DURATION_MS, type RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import type { RoomAnimEntry } from '@/components/domain/encounter/animation/useRoomRevealAnimations';

/** Single source of truth: the 2D cascade's animation duration. */
export const REVEAL_DURATION_MS = DEFAULT_ANIMATION_DURATION_MS;

/** A room mid-animation: its direction and eased progress (0 hidden, 1 fully shown). */
export interface AnimatingRoom {
  id: string;
  anim: RevealAnim;
  progress: number;
}

export function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

/** Linear 0..1 position within the entry's own animation window (after its cascade delay). */
function linearFraction(entry: RoomAnimEntry, startedAtMs: number, nowMs: number): number {
  const f = (nowMs - startedAtMs - entry.delayMs) / REVEAL_DURATION_MS;
  if (!Number.isFinite(f)) return 0;
  return Math.min(1, Math.max(0, f));
}

/** The end state of an entry: fully shown for a reveal, fully gone for a hide. */
function settledProgress(anim: RevealAnim): number {
  return anim === 'revealing' ? 1 : 0;
}

/** True once the entry's animation (delay plus duration) is over at `nowMs`. */
function isFinished(entry: RoomAnimEntry, startedAtMs: number, nowMs: number): boolean {
  return nowMs - startedAtMs - entry.delayMs >= REVEAL_DURATION_MS;
}

/**
 * Eased progress of one room: 0 hidden to 1 shown. A revealing room rises 0 to 1; a hiding room is the
 * mirror, falling 1 to 0. Before the cascade delay a reveal is exactly 0 and a hide exactly 1. Reduced
 * motion returns the end state at once.
 */
export function revealProgress(
  entry: RoomAnimEntry,
  startedAtMs: number,
  nowMs: number,
  reducedMotion = false,
): number {
  if (reducedMotion) return settledProgress(entry.anim);
  const eased = easeOutCubic(linearFraction(entry, startedAtMs, nowMs));
  return entry.anim === 'revealing' ? eased : 1 - eased;
}

/**
 * Ids of rooms that hide right now: a hiding entry that has a start time, is not under reduced motion
 * and whose progress is still above 0.
 */
export function hidingRoomIds(
  entries: ReadonlyMap<string, RoomAnimEntry>,
  startedAt: ReadonlyMap<string, number>,
  nowMs: number,
  reducedMotion = false,
): Set<string> {
  const ids = new Set<string>();
  if (reducedMotion) return ids;
  for (const [id, entry] of entries) {
    if (entry.anim !== 'hiding') continue;
    const start = startedAt.get(id);
    if (start === undefined) continue;
    if (revealProgress(entry, start, nowMs) > 0) ids.add(id);
  }
  return ids;
}

/**
 * The rooms a player sees drawn: the revealed ids plus any hiding room still above 0 progress. This is
 * the set the overlay model takes as `presentRoomIds`, so details and POIs follow the rooms that are drawn.
 */
export function presentRoomIds(
  revealedIds: Iterable<string>,
  entries: ReadonlyMap<string, RoomAnimEntry>,
  startedAt: ReadonlyMap<string, number>,
  nowMs: number,
  reducedMotion = false,
): Set<string> {
  const present = new Set<string>(revealedIds);
  for (const id of hidingRoomIds(entries, startedAt, nowMs, reducedMotion)) present.add(id);
  return present;
}

/**
 * The current room nodes plus the previous nodes of hiding rooms that the current model no longer has.
 * A node already in `current` is never duplicated, and a hiding id with no previous node adds nothing.
 */
export function retainHidingRooms<T extends { id: string }>(
  current: T[],
  previous: T[],
  hidingIds: ReadonlySet<string>,
): T[] {
  if (hidingIds.size === 0) return [...current];
  const have = new Set(current.map((n) => n.id));
  const out = [...current];
  for (const node of previous) {
    if (!hidingIds.has(node.id) || have.has(node.id)) continue;
    have.add(node.id);
    out.push(node);
  }
  return out;
}

/**
 * Split rooms into settled (no entry, a finished entry, or no start time: drawn in their final state)
 * and animating (an entry still running or pending, with its eased progress). Every id lands in exactly
 * one list. Reduced motion and an empty entries map (the GM case) give all settled.
 */
export function partitionRooms(
  roomIds: string[],
  entries: ReadonlyMap<string, RoomAnimEntry>,
  startedAt: ReadonlyMap<string, number>,
  nowMs: number,
  reducedMotion = false,
): { settled: string[]; animating: AnimatingRoom[] } {
  const settled: string[] = [];
  const animating: AnimatingRoom[] = [];
  for (const id of roomIds) {
    const entry = entries.get(id);
    const start = startedAt.get(id);
    if (reducedMotion || entry === undefined || start === undefined || isFinished(entry, start, nowMs)) {
      settled.push(id);
      continue;
    }
    animating.push({ id, anim: entry.anim, progress: revealProgress(entry, start, nowMs) });
  }
  return { settled, animating };
}
