/**
 * gridCentre: the client mirror of `compute_grid_center` in core/ship_scene.py (Phase 42, UI-2).
 *
 * The server computes the ship centre once per saved location and sends it as `model_settings.grid_center`.
 * The deckplan editor holds an unsaved buffer, which has no server value, so it computes the same centre from
 * the parsed document. The server formula is the authority: the two functions share golden vectors
 * (core/tests/fixtures/grid_center_vectors.json) that both test suites read, so a drift fails on either side.
 *
 * The centre is the midpoint of the min and max grid coordinate over every room outline (rect corners, circle
 * extents, polygon vertices) and every hull vertex (`polygon` and each `polygons` entry; `holes` never count).
 * Hidden rooms are plain rooms here. A coordinate that is not a finite number (a string, a boolean, null) is
 * skipped. Pure; never throws.
 */

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The value when it is a finite number (a boolean is not a number here), else null. */
function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Finite [x, y] pairs of a polygon vertex list; anything that is not a pair of numbers is skipped. */
function* points(raw: unknown): Generator<[number, number]> {
  if (!Array.isArray(raw)) return;
  for (const point of raw) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const x = finite(point[0]);
    const y = finite(point[1]);
    if (x !== null && y !== null) yield [x, y];
  }
}

/** Vertices of the `polygon` and `polygons` keys of a hull; `holes` are deliberately skipped. */
function* hullPoints(hull: unknown): Generator<[number, number]> {
  if (!isObj(hull)) return;
  yield* points(hull.polygon);
  if (Array.isArray(hull.polygons)) {
    for (const polygon of hull.polygons) yield* points(polygon);
  }
}

/** Extent points of one room: polygon vertices, circle extents and rect corners. */
function* roomPoints(room: unknown): Generator<[number, number]> {
  if (!isObj(room)) return;
  yield* points(room.polygon);
  if (isObj(room.circle)) {
    const cx = finite(room.circle.cx);
    const cy = finite(room.circle.cy);
    const r = finite(room.circle.r);
    if (cx !== null && cy !== null && r !== null) {
      yield [cx - r, cy - r];
      yield [cx + r, cy + r];
    }
  }
  if (Array.isArray(room.rects)) {
    for (const rect of room.rects) {
      if (!isObj(rect)) continue;
      const x = finite(rect.x);
      const y = finite(rect.y);
      const w = finite(rect.w);
      const h = finite(rect.h);
      if (x === null || y === null || w === null || h === null) continue;
      yield [x, y];
      yield [x + w, y + h];
    }
  }
}

/**
 * The midpoint `[cx, cy]` of the min and max grid coordinate over the whole location, or null when no finite
 * point exists. Walks the shared hull, then every deck's own hull and rooms.
 */
export function computeGridCentre(decks: unknown, sharedHull: unknown): [number, number] | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let found = false;

  const take = (pts: Generator<[number, number]>) => {
    for (const [x, y] of pts) {
      found = true;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  };

  take(hullPoints(sharedHull));
  for (const deck of Array.isArray(decks) ? decks : []) {
    if (!isObj(deck)) continue;
    take(hullPoints(deck.hull));
    for (const room of Array.isArray(deck.rooms) ? deck.rooms : []) take(roomPoints(room));
  }
  if (!found) return null;
  const centre: [number, number] = [(minX + maxX) / 2, (minY + maxY) / 2];
  return Number.isFinite(centre[0]) && Number.isFinite(centre[1]) ? centre : null;
}
