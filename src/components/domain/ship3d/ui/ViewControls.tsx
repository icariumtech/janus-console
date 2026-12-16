/**
 * ViewControls - rotate, camera mode, VENTS and RESET VIEW buttons over the 3D encounter canvas
 * (Phase 39 plan 11, D-02, D-03, VIEW-01, VIEW-02, VIEW-08).
 *
 * A button exists only for the callback supplied: a player display passes none of the GM
 * callbacks and so gets at most RESET VIEW (D-03). The placement cancel button (Phase 40, D-04) follows VENTS with the same gap. Style values come from the shared
 * overlayButtonStyles module, the same one the 2D renderer uses, and are never restated here.
 * DOM only: this goes in the HologramCanvas overlay slot, not inside the R3F scene.
 */
import type { CSSProperties } from 'react';
import type { RotateDelta, ViewProjection } from '@/components/domain/encounter/geometry/viewOrientation';
import {
  OVERLAY_BUTTON_STYLE,
  ROTATE_BUTTON_STYLE,
  ROTATE_CCW_LABEL,
  ROTATE_CW_LABEL,
} from '@/components/domain/encounter/renderer/overlayButtonStyles';

const ACTIVE_COLOR = '#c9a050';
const IDLE_COLOR = '#7ab8b8';
const RESET_COLOR = '#8b7355';
const IDLE_BORDER = '1px solid #4a6b6b';
/** The lg spacing token: gap between the camera cluster and the VENTS button. */
const VENTS_GAP_PX = 24;

/** Suffix on a title when the control also moves every player display. */
const FOLLOW_NOTE = ' (players follow)';

// UI-SPEC Label is 12 px, deliberately larger than the 2D 11 px; tracking drops to 1 px.
const TEXT_BUTTON_STYLE: CSSProperties = {
  ...OVERLAY_BUTTON_STYLE,
  fontSize: '12px',
  letterSpacing: '1px',
};

interface ViewControlsProps {
  projection: ViewProjection;
  /** True when this display's pose differs from the shared pose. */
  showReset: boolean;
  ventsVisible?: boolean;
  onProjectionChange?: (projection: ViewProjection) => void;
  onRotate?: (delta: RotateDelta) => void;
  onVentsToggle?: () => void;
  /** Armed placement only (GM): a cancel button after VENTS (Phase 40 plan 07, D-04). */
  onCancelPlace?: () => void;
  onReset?: () => void;
  /**
   * The camera-mode control only changes this display (Phase 41 D-05): the (players follow) note is dropped from
   * its title. Opt in; absent keeps the Phase 39 broadcast titles.
   */
  local?: boolean;
}

export function ViewControls({
  projection,
  showReset,
  ventsVisible = false,
  onProjectionChange,
  onRotate,
  onVentsToggle,
  onCancelPlace,
  onReset,
  local = false,
}: ViewControlsProps) {
  const showCluster = Boolean(onRotate || onProjectionChange || onVentsToggle || onCancelPlace);
  if (!showReset && !showCluster) return null;

  const followNote = !local && (onRotate || onProjectionChange) ? FOLLOW_NOTE : '';
  const orbit = projection === 'iso';

  return (
    <div
      className="ship3d-view-controls"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        gridTemplateColumns: 'auto 1fr auto',
        gridTemplateRows: 'auto 1fr auto',
        gridTemplateAreas: '"top-left . top-right" ". . ." "bottom-left . bottom-right"',
        padding: '20px',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    >
      {showReset && (
        <button
          onClick={onReset}
          title="Reset view"
          style={{
            ...TEXT_BUTTON_STYLE,
            gridArea: 'top-left',
            alignSelf: 'start',
            justifySelf: 'start',
            color: RESET_COLOR,
          }}
        >
          RESET VIEW
        </button>
      )}

      {showCluster && (
        <div
          style={{
            gridArea: 'bottom-left',
            alignSelf: 'end',
            justifySelf: 'start',
            display: 'flex',
            gap: '8px',
            pointerEvents: 'none',
          }}
        >
          {onRotate && (
            <button
              onClick={() => onRotate(-90)}
              title={`Rotate map counter-clockwise${followNote}`}
              aria-label="Rotate map counter-clockwise"
              style={ROTATE_BUTTON_STYLE}
            >
              {ROTATE_CCW_LABEL}
            </button>
          )}
          {onProjectionChange && (
            <button
              onClick={() => onProjectionChange(orbit ? 'top-down' : 'iso')}
              title={
                orbit
                  ? `Switch map to top-down view${followNote}`
                  : `Switch map to orbit view${followNote}`
              }
              aria-label="Toggle map camera between top-down and orbit"
              aria-pressed={orbit}
              style={{
                ...TEXT_BUTTON_STYLE,
                border: orbit ? `1px solid ${ACTIVE_COLOR}` : IDLE_BORDER,
                color: orbit ? ACTIVE_COLOR : IDLE_COLOR,
              }}
            >
              {orbit ? 'TOP DOWN' : 'ORBIT VIEW'}
            </button>
          )}
          {onRotate && (
            <button
              onClick={() => onRotate(90)}
              title={`Rotate map clockwise${followNote}`}
              aria-label="Rotate map clockwise"
              style={ROTATE_BUTTON_STYLE}
            >
              {ROTATE_CW_LABEL}
            </button>
          )}
          {onVentsToggle && (
            <button
              onClick={onVentsToggle}
              title={ventsVisible ? 'Hide vents' : 'Show vents'}
              aria-pressed={ventsVisible}
              style={{
                ...TEXT_BUTTON_STYLE,
                marginLeft: `${VENTS_GAP_PX - 8}px`,
                border: ventsVisible ? `1px solid ${ACTIVE_COLOR}` : IDLE_BORDER,
                color: ventsVisible ? ACTIVE_COLOR : IDLE_COLOR,
              }}
            >
              VENTS
            </button>
          )}
          {onCancelPlace && (
            <button
              onClick={onCancelPlace}
              title="Cancel placing the armed token"
              style={{
                ...TEXT_BUTTON_STYLE,
                marginLeft: `${VENTS_GAP_PX - 8}px`,
                color: IDLE_COLOR,
              }}
            >
              CANCEL PLACE
            </button>
          )}
        </div>
      )}
    </div>
  );
}
