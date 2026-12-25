/**
 * ShipHologramView — the glb hologram: <ShipHologram> inside the shared <HologramCanvas>, with a loading line
 * while the GLB streams in. The canvas, orbit rig, bloom and error fallback live in HologramCanvas.
 */
import { memo, Suspense } from 'react';
import { useProgress } from '@react-three/drei';
import { GM_HOLOGRAM_HINT, HologramCanvas, type HologramCanvasProps } from './HologramCanvas';
import { ShipHologram, type ShipHologramProps } from './ShipHologram';
import './ShipHologramView.css';

export interface ShipHologramViewProps extends Omit<ShipHologramProps, 'fit' | 'grid'> {
  /** Bloom post-processing. Default true. */
  bloom?: boolean;
  /** Slow turntable rotation. Default false. */
  autoRotate?: boolean;
  /** Caption shown top-left, e.g. the ship name. */
  label?: string;
  /** Phase 41, opt in: releases the WebGL context synchronously on unmount and reports a lost context. */
  contextGuard?: HologramCanvasProps['contextGuard'];
  /** Phase 41, opt in: runs once when the hologram fails to render, so a surface can show its 2D map. */
  onRenderError?: HologramCanvasProps['onRenderError'];
}

function LoadingLine() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return <div className="ship-hologram-view__status">RECONSTRUCTING SCHEMATIC {Math.round(progress)}%</div>;
}

/**
 * Memoized: the consoles re-render every few seconds (polling), and any re-render
 * of the Canvas children makes EffectComposer remove and re-add its EffectPass,
 * recompiling the bloom shader. That showed up as a visible hitch in the rotation.
 */
export const ShipHologramView = memo(function ShipHologramView({ bloom = true, autoRotate = false, label, contextGuard, onRenderError, ...hologram }: ShipHologramViewProps) {
  return (
    <HologramCanvas
      resetKey={hologram.url}
      bloom={bloom}
      autoRotate={autoRotate}
      label={label}
      overlay={<LoadingLine />}
      isGM={hologram.isGM}
      gmHint={GM_HOLOGRAM_HINT}
      contextGuard={contextGuard}
      onRenderError={onRenderError}
    >
      <Suspense fallback={null}>
        <ShipHologram {...hologram} />
      </Suspense>
    </HologramCanvas>
  );
});
