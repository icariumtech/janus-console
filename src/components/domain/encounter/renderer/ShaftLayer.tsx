/**
 * ShaftLayer - an inert layer of ladder and elevator shaft columns drawn over the
 * iso stacked-deck view (Phase 36).
 *
 * Mounted twice among the stack wrappers (UAT 2026-11-29, amending D-06): the `below` part just
 * before the active deck's wrapper, so the deck's floor covers what lies under it, and the `above`
 * part after it. Draws only what `buildShaftModel` produced for its part: a translucent column per
 * consecutive pair of stops, shaded as a glass box (lit left face, shaded right face, top face,
 * solid front edges and dashed back edges), and diamond caps (solid at ghost stops, outline at the
 * active stop), in the kind colour (D-09, D-10).
 *
 * Inert (D-08, the Phase 35 D-15 ghost pattern): the root is pointer-events none and
 * aria-hidden, carries no handlers, no transform and no opacity, has no focusable
 * element and no DOM id anywhere beneath it.
 *
 * Geometry is written imperatively and has ONE writer (Phase 36, D-14): React renders the
 * nodes with no `points` and no opacity prop, and `apply` writes both with setAttribute from
 * `shaftFrame`. The motion hook drives `apply` through the handle (`controlRef`) from the
 * deck-stack timeline and at every settle; the layout effect below runs only when the MODEL
 * changes and rewrites the LAST applied values for it, so a re-render in the middle of a slide
 * never puts the rest geometry back. The `values` prop (rest values) is only the first frame
 * of a model whose layers were never applied.
 */
import { memo, useLayoutEffect, useRef, type MutableRefObject } from 'react';
import {
  shaftFrame,
  type ShaftKind,
  type ShaftLayerValues,
  type ShaftModel,
} from '../geometry/shaftGeometry';
import { COLORS, DETAIL_STROKE_WIDTH } from './mapColors';

/** What the motion hook can call: write the frame for these live layer values. */
export interface ShaftLayerHandle {
  apply(values: Record<string, ShaftLayerValues>): void;
}

interface ShaftLayerProps {
  model: ShaftModel;
  /** Rest values keyed by stack layer key: used until the motion hook has applied values for every layer of the model. */
  values: Record<string, ShaftLayerValues>;
  /** Receives the handle while mounted (set in a layout effect, cleared on unmount). */
  controlRef?: MutableRefObject<ShaftLayerHandle | null>;
  /** Which half of the model to draw: what lies under the active deck, or the rest (the default). */
  part?: 'below' | 'above';
}

const KIND_COLOR: Record<ShaftKind, string> = {
  ladder: COLORS.amberBright,
  elevator: COLORS.tealBright,
};

/** The layer keys a model draws on (every end of every column and cap). */
function usedLayerKeys(model: ShaftModel): string[] {
  const keys = new Set<string>();
  for (const column of model.columns) {
    keys.add(column.lo.layerKey);
    keys.add(column.hi.layerKey);
  }
  for (const cap of model.caps) keys.add(cap.end.layerKey);
  return Array.from(keys);
}

const COLUMN = 'c:';
const LIT = 'l:';
const SHADE = 'r:';
const TOP = 't:';
const EDGES = 'e:';
const BACK_EDGES = 'b:';
const BACK_EDGE_DASH = '3 3';
const CAP_SOLID = 's:';
const CAP_OUTLINE = 'o:';

export const ShaftLayer = memo(function ShaftLayer({ model, values, controlRef, part = 'above' }: ShaftLayerProps) {
  const nodes = useRef(new Map<string, SVGElement>());
  const refCallbacks = useRef(new Map<string, (el: SVGElement | null) => void>());
  const nodeRef = (key: string) => {
    let cb = refCallbacks.current.get(key);
    if (!cb) {
      cb = (el) => {
        if (el) nodes.current.set(key, el);
        else nodes.current.delete(key);
      };
      refCallbacks.current.set(key, cb);
    }
    return cb;
  };

  const modelRef = useRef(model);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const lastValues = useRef<Record<string, ShaftLayerValues> | null>(null);

  const write = useRef((frameModel: ShaftModel, frameValues: Record<string, ShaftLayerValues>) => {
    const frame = shaftFrame(frameModel, frameValues);
    // Nodes of the other part are not mounted, so they are skipped here.
    const put = (key: string, points: string | null, opacityAttr: string, opacity: number, geometryAttr = 'points') => {
      const node = nodes.current.get(key);
      if (!node) return;
      if (points !== null) node.setAttribute(geometryAttr, points);
      node.setAttribute(opacityAttr, String(opacity));
    };
    for (const column of frameModel.columns) {
      const f = frame.columns[column.key];
      put(BACK_EDGES + column.key, f.backEdges, 'stroke-opacity', f.backEdgeOpacity, 'd');
      put(COLUMN + column.key, f.points, 'fill-opacity', f.fillOpacity);
      put(LIT + column.key, f.faces.left, 'fill-opacity', f.litOpacity);
      put(SHADE + column.key, f.faces.right, 'fill-opacity', f.shadeOpacity);
      put(TOP + column.key, f.faces.top, 'fill-opacity', f.topOpacity);
      put(EDGES + column.key, f.edges, 'stroke-opacity', f.edgeOpacity, 'd');
    }
    for (const cap of frameModel.caps) {
      const f = frame.caps[cap.key];
      put(CAP_SOLID + cap.key, f.points, 'fill-opacity', f.solidOpacity);
      put(CAP_OUTLINE + cap.key, f.points, 'stroke-opacity', f.outlineOpacity);
    }
  });

  // The handle is stable: it always writes for the model of the last layout pass.
  const handle = useRef<ShaftLayerHandle>({
    apply(next) {
      lastValues.current = next;
      write.current(modelRef.current, next);
    },
  });

  // Runs when the model changes (a changed `values` identity alone is not a write): the last
  // applied values when they cover every layer the model uses, else the rest values.
  useLayoutEffect(() => {
    modelRef.current = model;
    const applied = lastValues.current;
    const covered = applied !== null && usedLayerKeys(model).every((key) => key in applied);
    write.current(model, covered ? applied : valuesRef.current);
    if (controlRef) controlRef.current = handle.current;
  }, [model, controlRef]);

  useLayoutEffect(
    () => () => {
      if (controlRef && controlRef.current === handle.current) controlRef.current = null;
    },
    [controlRef],
  );

  const wantBelow = part === 'below';
  const columns = model.columns.filter((column) => column.below === wantBelow);
  const caps = model.caps.filter((cap) => cap.below === wantBelow);
  if (columns.length === 0 && caps.length === 0) return null;

  const stroke = (kind: ShaftKind) => ({
    fill: 'none',
    stroke: KIND_COLOR[kind],
    strokeWidth: DETAIL_STROKE_WIDTH,
    strokeLinejoin: 'round' as const,
    vectorEffect: 'non-scaling-stroke',
    pointerEvents: 'none' as const,
  });

  return (
    <g data-shaft-layer={part} pointerEvents="none" aria-hidden="true">
      {columns.map((column) => (
        <g key={COLUMN + column.key} pointerEvents="none">
          <path
            ref={nodeRef(BACK_EDGES + column.key)}
            data-shaft-back-edges={column.key}
            {...stroke(column.kind)}
            strokeDasharray={BACK_EDGE_DASH}
          />
          <polygon
            ref={nodeRef(COLUMN + column.key)}
            data-shaft-column={column.key}
            data-shaft-id={column.shaft}
            data-shaft-kind={column.kind}
            fill={KIND_COLOR[column.kind]}
            pointerEvents="none"
          />
          <polygon ref={nodeRef(LIT + column.key)} data-shaft-face-lit={column.key} fill={KIND_COLOR[column.kind]} pointerEvents="none" />
          <polygon ref={nodeRef(SHADE + column.key)} data-shaft-face-shade={column.key} fill="#000" pointerEvents="none" />
          {!column.hi.virtual && (
            <polygon ref={nodeRef(TOP + column.key)} data-shaft-face-top={column.key} fill={KIND_COLOR[column.kind]} pointerEvents="none" />
          )}
          <path ref={nodeRef(EDGES + column.key)} data-shaft-edges={column.key} {...stroke(column.kind)} />
        </g>
      ))}
      {caps.map((cap) => (
        <g key={cap.key} pointerEvents="none">
          <polygon
            ref={nodeRef(CAP_SOLID + cap.key)}
            data-shaft-cap-solid={cap.key}
            fill={KIND_COLOR[cap.kind]}
            pointerEvents="none"
          />
          <polygon
            ref={nodeRef(CAP_OUTLINE + cap.key)}
            data-shaft-cap-outline={cap.key}
            fill="none"
            stroke={KIND_COLOR[cap.kind]}
            strokeWidth={DETAIL_STROKE_WIDTH}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        </g>
      ))}
    </g>
  );
});
