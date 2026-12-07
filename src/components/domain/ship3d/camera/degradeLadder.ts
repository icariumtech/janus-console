/**
 * degradeLadder — the one-way quality ladder for the phone budget (Phase 39, D-13).
 *
 * Sustained slow frames shed quality in a fixed order: device pixel ratio drops to 1.0 first, bloom turns
 * off second. There is no stage that raises quality again: the stage lives for the lifetime of the canvas,
 * so the picture never flickers between looks.
 *
 * The canvas runs `frameloop="demand"`, so the gap between two demanded frames can be seconds of idle, not
 * a slow frame. A delta above IDLE_GAP_MS is therefore ignored outright: it adds nothing to the window and
 * counts as no frame, so a user who pauses never degrades. The decision is the MEAN frame time over a
 * window of rendered time, so a single spike does not degrade either.
 *
 * Pure: no React, no R3F, no timers, no clock reads. The component that feeds per-frame deltas and
 * applies the result is the degrade monitor (plan 08).
 */

export type Stage = 'full' | 'dpr1' | 'bloomOff';

/** A mean frame time above this over a window is slow (about 30 fps). */
export const SLOW_FRAME_MS = 33;
/** Rendered time per evaluation window. */
export const DEGRADE_WINDOW_MS = 3000;
/** A gap between frames above this is idle time between demanded frames, not a slow frame. */
export const IDLE_GAP_MS = 250;

export interface LadderState {
  stage: Stage;
  /** Rendered milliseconds accumulated in the current window (idle gaps excluded). */
  windowMs: number;
  /** Rendered frames counted in the current window. */
  frames: number;
}

const NEXT_STAGE: Record<Stage, Stage> = {
  full: 'dpr1',
  dpr1: 'bloomOff',
  bloomOff: 'bloomOff',
};

export function createLadder(): LadderState {
  return { stage: 'full', windowMs: 0, frames: 0 };
}

/**
 * Feed one frame delta (ms). Returns a new state; the input is never mutated. A delta that is not a
 * positive finite number, or that exceeds IDLE_GAP_MS, is ignored. When the window fills, the mean frame
 * time is compared with SLOW_FRAME_MS: slow advances at most one stage, and the window resets either way.
 */
export function stepLadder(state: LadderState, frameDeltaMs: number): LadderState {
  if (!Number.isFinite(frameDeltaMs) || frameDeltaMs <= 0 || frameDeltaMs > IDLE_GAP_MS) return state;
  const windowMs = state.windowMs + frameDeltaMs;
  const frames = state.frames + 1;
  if (windowMs < DEGRADE_WINDOW_MS) return { stage: state.stage, windowMs, frames };
  const slow = windowMs / frames > SLOW_FRAME_MS;
  return { stage: slow ? NEXT_STAGE[state.stage] : state.stage, windowMs: 0, frames: 0 };
}

/** Device pixel ratio for a stage: the base ratio at full, capped at 1.0 once degraded. */
export function dprForStage(stage: Stage, baseDpr: number): number {
  return stage === 'full' ? baseDpr : Math.min(baseDpr, 1);
}

/** Whether bloom is on: it stays through the DPR stage and goes off at the last one. */
export function bloomForStage(stage: Stage): boolean {
  return stage !== 'bloomOff';
}
