#!/usr/bin/env node
/**
 * deckplan_to_json.mjs <ship-slug> [--ship-dir DIR] [--out FILE] [--src PATH] [out.json]
 *
 * Reads a ship's deckplan.yaml and model.yaml on the WSL side (Blender's Python has no PyYAML) and writes a flat
 * JSON scene description for deckplan_to_blend.py, plus the ship's build settings from model.yaml (as
 * `overrides`). First step of `ship.sh import`.
 *
 *   <ship-slug>     lowercase letters, digits, _ and - (the pattern ship.sh uses); checked before any path is built.
 *   --ship-dir DIR  read DIR/deckplan.yaml and DIR/model.yaml instead of data/ships/<slug>; any directory works.
 *   --out FILE      write the JSON to FILE (any path) instead of tools/blender/out/<slug>.json.
 *   --src PATH      read this deckplan file (relative to the repository root) instead of the ship's deckplan.yaml.
 *   out.json        the old positional spelling of --out; `deckplan_to_json.mjs <slug>` alone is unchanged.
 *
 * Doors are fixed-position doors with explicit ids only. Structural door errors
 * (see doorValidator.ts) fail the export the same way they fail a save: each one is
 * printed on stderr as `ERROR door <name> ...`, the script exits 1 and writes no output.
 * Doors are placed by the same lenient normalizer as the 2D map (normalizeDoorsLenient),
 * so a door the map would not draw (off its wall, or the later of two overlapping
 * doors) is a warning and is not built. Hulls go through the app's hull normalizer.
 * Both are loaded with Vite's SSR module loader.
 *
 * Exit 0 ok, 1 a failure (missing deckplan, a structural door error), 2 a usage error.
 * Default output: tools/blender/out/<slug>.json (gitignored).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { createServer } from 'vite';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;   // the pattern of ship.sh and ship_validate.slug_ok
const USAGE = 'usage: deckplan_to_json.mjs <ship-slug> [--ship-dir DIR] [--out FILE] [--src PATH] [out.json]';

function usage(message) {
  if (message) console.error(`deckplan_to_json: ${message}`);
  console.error(USAGE);
  process.exit(2);
}

// Each option takes exactly one value; a missing or empty value, a repeat or an unknown option is a usage error.
const args = process.argv.slice(2);
const options = { '--ship-dir': null, '--out': null, '--src': null };
const positional = [];
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg.startsWith('--')) {
    if (!(arg in options)) usage(`unknown option '${arg}'`);
    if (options[arg] !== null) usage(`${arg} given twice`);
    const value = args[i + 1];
    if (value === undefined || value === '' || value.startsWith('--')) usage(`${arg} needs a value`);
    options[arg] = value;
    i += 1;
  } else {
    positional.push(arg);
  }
}
const slug = positional[0];
if (positional.length > 2) usage('too many arguments');
if (typeof slug !== 'string' || !SLUG_RE.test(slug)) {
  usage(`'${slug ?? ''}' is not a valid ship slug (lowercase letters, digits, _ and -)`);
}
if (options['--out'] !== null && positional.length > 1) usage('give the output file once (--out or the positional file)');
const srcArg = options['--src'];
const shipDir = options['--ship-dir'] !== null ? resolve(options['--ship-dir']) : resolve(REPO, 'data/ships', slug);
const src = srcArg ? resolve(REPO, srcArg) : resolve(shipDir, 'deckplan.yaml');
if (!existsSync(src)) {
  console.error(`no deckplan at ${src}`);
  process.exit(1);
}
const out = resolve(options['--out'] ?? positional[1] ?? resolve(HERE, 'out', `${slug}.json`));
const overrides = resolve(shipDir, 'model.yaml');

const vite = await createServer({
  root: REPO,
  configFile: resolve(REPO, 'vite.config.ts'),
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { normalizeDoorsLenient } = await vite.ssrLoadModule('/src/components/domain/encounter/doors/doorNormalizer.ts');
  const { validateDoorStructure } = await vite.ssrLoadModule('/src/components/domain/encounter/doors/doorValidator.ts');
  const { normalizeHull } = await vite.ssrLoadModule('/src/components/domain/encounter/hull/hullNormalizer.ts');

  const plan = parse(readFileSync(src, 'utf8'));
  const warnings = [];

  // Structural door errors refuse the export, exactly as they refuse a save (D-08).
  const issues = validateDoorStructure(plan.decks);
  if (issues.length > 0) {
    issues.forEach((issue) => console.error(`ERROR ${issue.message}`));
    await vite.close();
    process.exit(1);
  }

  const decks = [...plan.decks]
    .sort((a, b) => a.level - b.level)
    .map((deck) => {
      const rooms = deck.rooms.map((r) => {
        const room = { id: r.id, name: r.name ?? '', type: r.type ?? 'room' };
        if (r.polygon) {
          room.shape = 'polygon';
          room.polygon = r.polygon;
          room.holes = r.holes ?? [];
        } else if (r.circle) {
          room.shape = 'circle';
          room.circle = r.circle;
        } else if (r.rects) {
          room.shape = 'rects';
          room.rects = r.rects.map(({ x, y, w, h, chamfer = 0 }) => ({ x, y, w, h, chamfer }));
        } else {
          warnings.push(`${deck.id}/${r.id}: no shape (rects|polygon|circle), skipped`);
          return null;
        }
        return room;
      }).filter(Boolean);

      // The renderer's own lenient rule: a door it would not draw is a warning, not built (D-11).
      const placed = normalizeDoorsLenient(deck.doors ?? [], deck.rooms);
      const doors = placed.doors.map((n) => ({
        id: n.id, x: n.x, y: n.y, angle: n.angle, width: n.width,
        rooms: [n.roomA, n.roomB].filter(Boolean), type: n.type, status: n.status,
      }));
      placed.dropped.forEach((d) => {
        warnings.push(`${deck.id} door #${d.index} ${JSON.stringify(deck.doors[d.index]?.rooms)}: ${d.message}`);
      });

      const hull = deck.hull ? normalizeHull(deck.hull) : null;
      return {
        id: deck.id, name: deck.name, level: deck.level, rotation: deck.rotation ?? 0,
        default: !!deck.default, hull, rooms, doors,
      };
    });

  const shared = plan.hull ? normalizeHull(plan.hull) : null;

  // Bounding box over hull + every room, in grid units (centres the model).
  const xs = [], ys = [];
  const add = (pts) => pts.forEach(([x, y]) => { xs.push(x); ys.push(y); });
  [shared, ...decks.map((d) => d.hull)].forEach((h) => h?.polygons.forEach(add));
  decks.forEach((d) => d.rooms.forEach((r) => {
    if (r.polygon) add(r.polygon);
    if (r.circle) add([[r.circle.cx - r.circle.r, r.circle.cy - r.circle.r], [r.circle.cx + r.circle.r, r.circle.cy + r.circle.r]]);
    r.rects?.forEach((q) => add([[q.x, q.y], [q.x + q.w, q.y + q.h]]));
  }));
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };

  const scene = {
    slug,
    name: plan.name ?? slug,
    source: srcArg ?? (options['--ship-dir'] !== null ? src : `data/ships/${slug}/deckplan.yaml`),
    default_view: plan.default_view ?? null,
    bounds,
    hull: shared,
    decks,
    overrides: existsSync(overrides) ? (parse(readFileSync(overrides, 'utf8')) ?? {}) : {},
    warnings,
  };

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(scene, null, 1));
  const summary = decks.map((d) => `${d.id}(L${d.level}): ${d.rooms.length} rooms, ${d.doors.length} doors`).join('; ');
  console.log(`${out}\n${summary}`);
  warnings.forEach((w) => console.warn(`WARN ${w}`));
} finally {
  await vite.close();
}
