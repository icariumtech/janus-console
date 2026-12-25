/**
 * ChamferEdges - the two chamfer diagonals (top-left, bottom-right) that a card's clip-path cuts
 * out of its 1 px border, drawn as vector lines so they antialias like the straight border.
 *
 * Place as the first child of a `position: absolute` card that has a 1 px border and
 * CHAMFER_CLIP_PATH. Each SVG covers the 12 px cut plus the border (13 px) and sits over the
 * border box corner; the line is centred 0.5 px inside the cut edge, so its 1 px stroke fills
 * exactly the band the border would have occupied.
 */
const SIZE = 13;
const EDGE = 12.207; // 12 px cut + 0.5 px inward offset along each axis (0.5 / sin 45 deg = 0.707)

const SVG_STYLE = { position: 'absolute', pointerEvents: 'none', overflow: 'visible' } as const;

export function ChamferEdges({ color }: { color: string }) {
  const lineProps = { stroke: color, strokeWidth: 1, strokeLinecap: 'butt' } as const;
  return (
    <>
      <svg data-chamfer-edge="tl" width={SIZE} height={SIZE} aria-hidden style={{ ...SVG_STYLE, left: -1, top: -1 }}>
        <line x1={0.5} y1={EDGE} x2={EDGE} y2={0.5} {...lineProps} />
      </svg>
      <svg data-chamfer-edge="br" width={SIZE} height={SIZE} aria-hidden style={{ ...SVG_STYLE, right: -1, bottom: -1 }}>
        <line x1={SIZE - EDGE} y1={SIZE - 0.5} x2={SIZE - 0.5} y2={SIZE - EDGE} {...lineProps} />
      </svg>
    </>
  );
}
