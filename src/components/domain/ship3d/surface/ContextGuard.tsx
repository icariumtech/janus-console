/**
 * ContextGuard (Phase 41, SURF-04, D-02): renders nothing, lives inside a Canvas. R3F only releases a Canvas's WebGL
 * context 500 ms after it unmounts, so a rapid tab switch would stack zombie contexts. The cleanup here calls
 * gl.forceContextLoss() synchronously (R3F's own delayed release is then a harmless second call), and a
 * webglcontextlost event while mounted reaches `onLost` so the surface can show its 2D map.
 */
import { useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';

export function ContextGuard({ onLost }: { onLost: () => void }): null {
  const gl = useThree((state) => state.gl);
  const onLostRef = useRef(onLost);
  onLostRef.current = onLost;

  useLayoutEffect(() => {
    let disposed = false;
    const handleLost = () => {
      if (!disposed) onLostRef.current();
    };
    gl.domElement.addEventListener('webglcontextlost', handleLost);
    return () => {
      disposed = true;
      gl.domElement.removeEventListener('webglcontextlost', handleLost);
      try {
        gl.forceContextLoss();
      } catch {
        // The context may already be gone; nothing left to release.
      }
    };
  }, [gl]);

  return null;
}
