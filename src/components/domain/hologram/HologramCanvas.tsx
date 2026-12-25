/**
 * HologramCanvas — the shared full-bleed Canvas shell of every 3D ship hologram: orbit camera (optional slow
 * auto-rotate, local to each screen like the other 3D maps), optional bloom, the error fallback so a bad model
 * never takes the console down, and the top-left caption. The glb view (ShipHologramView) and the generated
 * ship (ship3d/GeneratedShip) both render their R3F content as `children`.
 *
 * Nothing in the shell is interactive beyond OrbitControls.
 */
import { Component, useMemo, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { PostProcessing } from '../maps/r3f/shared/PostProcessing';
import { DegradeMonitor } from '../ship3d/camera/DegradeMonitor';
import { ContextGuard } from '../ship3d/surface/ContextGuard';
import { bloomForStage, dprForStage, type Stage } from '../ship3d/camera/degradeLadder';
import { useCoarsePointer } from './useCoarsePointer';
import './ShipHologramView.css';

/** The GM-only line under HOLOGRAM SIGNAL LOST (UI-SPEC, Copywriting: Error state). */
export const GM_HOLOGRAM_HINT = 'Reload this display. If it happens again, the browser console has the error.';

export interface HologramCanvasProps {
  /** Clears a caught render error when it changes (the glb url, or the generated model key). */
  resetKey: string;
  /** R3F scene content, mounted inside the Canvas. */
  children: ReactNode;
  /** Bloom post-processing. Default true. */
  bloom?: boolean;
  /** Slow turntable rotation. Default false. */
  autoRotate?: boolean;
  /** Caption shown top-left, e.g. the ship name. */
  label?: string;
  /** DOM content layered over the canvas inside the error boundary (e.g. a loading line). */
  overlay?: ReactNode;
  /** True on the GM console: a failed hologram also shows `gmHint`. */
  isGM?: boolean;
  /** Extra line under the failure heading, shown only when `isGM` is true. */
  gmHint?: string;
  /**
   * R3F element that owns the camera (Phase 39 CameraRig). When given it replaces the default OrbitControls
   * element; when absent the shell is exactly the orbit camera of the glb hologram.
   */
  cameraRig?: ReactNode;
  /**
   * Phone profile (Phase 39, D-12, D-13), opt in. Demand frame loop; DPR capped at 1.5 on a coarse pointer
   * ([1, 2] on a fine one); `touch-action: none` on the canvas element only; and the one-way degrade ladder
   * (DPR 1.0 first, bloom off second) fed by a monitor inside the Canvas. Default false: the canvas is exactly
   * the always-on, DPR [1, 2] canvas of the glb hologram and the generated ship.
   */
  phoneBudget?: boolean;
  /**
   * Phase 41 (SURF-04, D-02), opt in. Mounts a ContextGuard inside the Canvas: the WebGL context is released
   * synchronously on unmount, and `onLost` runs when the browser drops it. Absent: no guard, nothing changes.
   */
  contextGuard?: { onLost: () => void };
  /**
   * Phase 41 (S2), opt in. The canvas clears to transparent so the DOM behind it shows through: alpha canvas, no
   * background element, bloom forced off, and the `ship-hologram-view--transparent` wrapper class. Default false:
   * the opaque black canvas of the glb hologram and the generated ship.
   */
  transparent?: boolean;
  /** Phase 41, opt in. Runs once when the Canvas content throws, so a surface can fall back to its 2D map. */
  onRenderError?: () => void;
}

export class HologramErrorBoundary extends Component<
  { resetKey: string; children: ReactNode; isGM?: boolean; gmHint?: string; onError?: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Ship hologram failed to load:', error);
    this.props.onError?.();
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    if (this.state.failed) {
      const { isGM, gmHint } = this.props;
      return (
        <>
          <div className="ship-hologram-view__status ship-hologram-view__status--error">HOLOGRAM SIGNAL LOST</div>
          {isGM && gmHint && <div className="ship-hologram-view__hint">{gmHint}</div>}
        </>
      );
    }
    return this.props.children;
  }
}

// Stable identity: a new bloom config object would make EffectComposer rebuild its pass.
const BLOOM = { intensity: 0.9, luminanceThreshold: 0.35, luminanceSmoothing: 0.2 };

/** The default pixel ratio range, and the coarse-pointer cap of the phone profile (D-12). */
const DEFAULT_DPR: [number, number] = [1, 2];
const COARSE_MAX_DPR = 1.5;

/**
 * `touch-action: none` on the canvas element only (D-04, Pitfall 8): the browser must not scroll or zoom the page
 * under a two-finger gesture, but the rest of the page keeps its native touch behaviour. Never in a stylesheet.
 */
function disableCanvasTouchAction({ gl }: { gl: { domElement: HTMLCanvasElement } }) {
  gl.domElement.style.touchAction = 'none';
}

/**
 * Callers should memoize the element that renders this (see ShipHologramView): the consoles re-render every few
 * seconds (polling), and any re-render of the Canvas children makes EffectComposer remove and re-add its
 * EffectPass, recompiling the bloom shader. That showed up as a visible hitch in the rotation.
 */
export function HologramCanvas({
  resetKey,
  children,
  bloom = true,
  autoRotate = false,
  label,
  overlay,
  isGM = false,
  gmHint,
  cameraRig,
  phoneBudget = false,
  contextGuard,
  transparent = false,
  onRenderError,
}: HologramCanvasProps) {
  // The degrade stage lives for the lifetime of the canvas and never moves back (D-13). It only ever leaves
  // 'full' when the monitor below is mounted, which is the phone profile alone.
  const [stage, setStage] = useState<Stage>('full');
  const coarse = useCoarsePointer(phoneBudget);
  const maxDpr = coarse ? COARSE_MAX_DPR : DEFAULT_DPR[1];
  const dpr = useMemo<number | [number, number]>(
    () => (!phoneBudget || stage === 'full' ? (phoneBudget ? [1, maxDpr] : DEFAULT_DPR) : dprForStage(stage, maxDpr)),
    [phoneBudget, stage, maxDpr],
  );
  const phoneCanvasProps = phoneBudget ? { frameloop: 'demand' as const, onCreated: disableCanvasTouchAction } : {};

  return (
    <div className={transparent ? 'ship-hologram-view ship-hologram-view--transparent' : 'ship-hologram-view'}>
      <HologramErrorBoundary resetKey={resetKey} isGM={isGM} gmHint={gmHint} onError={onRenderError}>
        <Canvas
          dpr={dpr}
          camera={{ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 }}
          gl={{ antialias: true, alpha: transparent }}
          {...phoneCanvasProps}
        >
          {!transparent && <color attach="background" args={['#000000']} />}
          {children}
          {cameraRig ?? (
            <OrbitControls
              makeDefault
              autoRotate={autoRotate}
              autoRotateSpeed={0.35}
              enablePan={false}
              enableDamping
              maxPolarAngle={Math.PI * 0.49}
            />
          )}
          <PostProcessing enabled={!transparent && bloom && bloomForStage(stage)} bloom={BLOOM} />
          {phoneBudget && <DegradeMonitor onStage={setStage} />}
          {contextGuard && <ContextGuard onLost={contextGuard.onLost} />}
        </Canvas>
        {overlay}
      </HologramErrorBoundary>
      {label && <div className="ship-hologram-view__label">{label}</div>}
    </div>
  );
}
