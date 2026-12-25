/**
 * tokenFade - the per-token alpha tween (Phase 40 plan 06; D-08, D-13).
 *
 * A token fades with its room: the same 400 ms window as the wall rise and fall, on the shared cubic ease. A
 * token seen for the first time (first paint, reconnect, a newly placed token) takes its target at once, so
 * nothing fades in on load (D-13). Reduced motion cuts. A retarget in the middle of a fade starts from the
 * alpha shown at that moment, not from the old target, so a quick reveal and hide never jumps.
 *
 * Pure: no React, no three.js, no clock. Every time is a parameter.
 */
import { easeInOutCubic } from '../camera/rotationTween';

export const TOKEN_FADE_MS = 400;

interface Tween {
  from: number;
  to: number;
  startMs: number;
}

export interface TokenFade {
  /**
   * Set the target alpha of every token. An unseen id takes its target at once; a changed target tweens from the
   * current alpha; an unchanged target leaves a running tween alone; ids absent from `targets` are dropped.
   */
  retarget(targets: ReadonlyMap<string, number>, nowMs: number, reducedMotion: boolean): void;
  /** The alpha of every token at `nowMs`, and whether any is still moving. */
  sample(nowMs: number): { alphas: Map<string, number>; animating: boolean };
}

/** A target clamped to 0..1; a non-finite target counts as fully visible. */
function clampTarget(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
}

function progress(tween: Tween, nowMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1;
  return Math.min(1, Math.max(0, (nowMs - tween.startMs) / durationMs));
}

function valueAt(tween: Tween, nowMs: number, durationMs: number): number {
  const t = progress(tween, nowMs, durationMs);
  return t >= 1 ? tween.to : tween.from + (tween.to - tween.from) * easeInOutCubic(t);
}

export function createTokenFade({ durationMs = TOKEN_FADE_MS }: { durationMs?: number } = {}): TokenFade {
  let tweens = new Map<string, Tween>();

  return {
    retarget(targets, nowMs, reducedMotion) {
      const next = new Map<string, Tween>();
      for (const [id, raw] of targets) {
        const target = clampTarget(raw);
        const known = tweens.get(id);
        if (!known || reducedMotion) {
          next.set(id, { from: target, to: target, startMs: nowMs });
        } else if (known.to === target) {
          next.set(id, known);
        } else {
          next.set(id, { from: valueAt(known, nowMs, durationMs), to: target, startMs: nowMs });
        }
      }
      tweens = next;
    },
    sample(nowMs) {
      const alphas = new Map<string, number>();
      let animating = false;
      for (const [id, tween] of tweens) {
        alphas.set(id, valueAt(tween, nowMs, durationMs));
        if (progress(tween, nowMs, durationMs) < 1 && tween.from !== tween.to) animating = true;
      }
      return { alphas, animating };
    },
  };
}
