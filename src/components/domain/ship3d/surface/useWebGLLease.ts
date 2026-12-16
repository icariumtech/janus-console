// RED skeleton: API shape only, no behaviour yet.
export type LeaseState = 'pending' | 'granted' | 'refused';
export function useWebGLLease(_enabled: boolean): LeaseState {
  return 'granted';
}
export function useCanvasOccupancy(_enabled: boolean): void {}
