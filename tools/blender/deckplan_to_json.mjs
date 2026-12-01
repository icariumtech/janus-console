#!/usr/bin/env node
/**
 * deckplan_to_json.mjs <ship-slug> [out.json]
 *
 * Reads data/ships/<slug>/deckplan.yaml on the WSL side (Blender's Python has
 * no PyYAML) and writes a flat JSON scene description for deckplan_to_blend.py, plus the ship's
 * build settings from data/ships/<slug>/model.yaml (as `overrides`). First step of `ship.sh build`.
 *
 * Doors and hulls go through the app's own normalizers (loaded with Vite's SSR
 * module loader), so door positions/angles/ids match the 2D encounter map
 * exactly, including `along`, exterior doors and B-pos overrides.
 *
 * Default output: tools/blender/out/<slug>.json (gitignored).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { createServer } from 'vite';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');

const slug = process.argv[2];
if (!slug) {
  console.error('usage: deckplan_to_json.mjs <ship-slug> [out.json]');
  process.exit(2);
}
const src = resolve(REPO, 'data/ships', slug, 'deckplan.yaml');
if (!existsSync(src)) {
  console.error(`no deckplan at ${src}`);
  process.exit(1);
}
const out = resolve(process.argv[3] ?? resolve(HERE, 'out', `${slug}.json`));
const overrides = resolve(REPO, 'data/ships', slug, 'model.yaml');

const vite = await createServer({
  root: REPO,
  configFile: resolve(REPO, 'vite.config.ts'),
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { normalizeDoor } = await vite.ssrLoadModule('/src/components/domain/encounter/doors/doorNormalizer.ts');
  const { normalizeHull } = await vite.ssrLoadModule('/src/components/domain/encounter/hull/hullNormalizer.ts');

  const plan = parse(readFileSync(src, 'utf8'));
  const warnings = [];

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

      // Normalize each door on its own so one bad entry doesn't drop the deck.
      const doors = [];
      (deck.doors ?? []).forEach((d, i) => {
        try {
          const n = normalizeDoor(d, deck.rooms, i);
          doors.push({ id: n.id, x: n.x, y: n.y, angle: n.angle, width: n.width,
            rooms: [n.roomA, n.roomB].filter(Boolean), type: n.type, status: n.status });
        } catch (e) {
          warnings.push(`${deck.id} door #${i} ${JSON.stringify(d.rooms)}: ${e.message}`);
        }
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
    source: `data/ships/${slug}/deckplan.yaml`,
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
