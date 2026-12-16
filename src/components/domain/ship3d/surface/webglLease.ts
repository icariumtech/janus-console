// RED skeleton: API shape only, no behaviour yet.
export const MAX_LIVE_CANVASES = 3;
export interface LeaseHandle {
  release(): void;
}
export function takeLease(): LeaseHandle | null {
  return { release() {} };
}
export function occupyLease(): LeaseHandle {
  return { release() {} };
}
export function liveCanvasCount(): number {
  return 0;
}
