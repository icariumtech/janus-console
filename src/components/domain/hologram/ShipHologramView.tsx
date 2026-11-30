/**
 * ShipHologramView — self-contained full-bleed Canvas around <ShipHologram>:
 * orbit camera (optional slow auto-rotate) (local to each screen, like the other 3D
 * maps), optional bloom, a loading line while the GLB streams in, and an error
 * fallback so a missing or corrupt model never takes the console down.
 */
import { Component, memo, Suspense, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, useProgress } from '@react-three/drei';
import { PostProcessing } from '../maps/r3f/shared/PostProcessing';
import { ShipHologram, type ShipHologramProps } from './ShipHologram';
import './ShipHologramView.css';

export interface ShipHologramViewProps extends Omit<ShipHologramProps, 'fit' | 'grid'> {
  /** Bloom post-processing. Default true. */
  bloom?: boolean;
  /** Slow turntable rotation. Default false. */
  autoRotate?: boolean;
  /** Caption shown top-left, e.g. the ship name. */
  label?: string;
}

class HologramErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Ship hologram failed to load:', error);
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    if (this.state.failed) return <div className="ship-hologram-view__status ship-hologram-view__status--error">HOLOGRAM SIGNAL LOST</div>;
    return this.props.children;
  }
}

function LoadingLine() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return <div className="ship-hologram-view__status">RECONSTRUCTING SCHEMATIC {Math.round(progress)}%</div>;
}

// Stable identity: a new bloom config object would make EffectComposer rebuild its pass.
const BLOOM = { intensity: 0.9, luminanceThreshold: 0.35, luminanceSmoothing: 0.2 };

/**
 * Memoized: the consoles re-render every few seconds (polling), and any re-render
 * of the Canvas children makes EffectComposer remove and re-add its EffectPass,
 * recompiling the bloom shader. That showed up as a visible hitch in the rotation.
 */
export const ShipHologramView = memo(function ShipHologramView({ bloom = true, autoRotate = false, label, ...hologram }: ShipHologramViewProps) {
  return (
    <div className="ship-hologram-view">
      <HologramErrorBoundary resetKey={hologram.url}>
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 }}
          gl={{ antialias: true, alpha: false }}
        >
          <color attach="background" args={['#000000']} />
          <Suspense fallback={null}>
            <ShipHologram {...hologram} />
          </Suspense>
          <OrbitControls
            makeDefault
            autoRotate={autoRotate}
            autoRotateSpeed={0.35}
            enablePan={false}
            enableDamping
            maxPolarAngle={Math.PI * 0.49}
          />
          <PostProcessing enabled={bloom} bloom={BLOOM} />
        </Canvas>
        <LoadingLine />
      </HologramErrorBoundary>
      {label && <div className="ship-hologram-view__label">{label}</div>}
    </div>
  );
});
