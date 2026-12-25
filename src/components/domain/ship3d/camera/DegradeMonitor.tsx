/**
 * DegradeMonitor: the R3F child that feeds frame deltas to the one-way degrade ladder (Phase 39, D-13).
 * Renders nothing. The ladder lives in a ref and is stepped inside useFrame; React state is set only when the
 * stage actually changes (at most twice in the life of the canvas), through the `onStage` callback, never per frame.
 *
 * R3F deltas are in seconds; the ladder takes milliseconds. Idle gaps between demanded frames are the ladder's
 * concern (it ignores any delta above its idle gap), so a user who pauses never degrades.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { createLadder, stepLadder, type LadderState, type Stage } from './degradeLadder';

export interface DegradeMonitorProps {
  /** Called with the new stage whenever the ladder advances. */
  onStage: (stage: Stage) => void;
}

export function DegradeMonitor({ onStage }: DegradeMonitorProps) {
  const ladder = useRef<LadderState>(createLadder());
  const onStageRef = useRef(onStage);
  onStageRef.current = onStage;

  useFrame((_state, delta) => {
    const before = ladder.current.stage;
    ladder.current = stepLadder(ladder.current, delta * 1000);
    if (ladder.current.stage !== before) onStageRef.current(ladder.current.stage);
  });

  return null;
}
