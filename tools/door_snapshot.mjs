#!/usr/bin/env node
/**
 * door_snapshot.mjs - independent before/after oracle for phase 37 (fixed-position doors).
 *
 * Subcommands (run from anywhere; paths are repo-relative or absolute):
 *
 *   record [--only SLUG] --out FILE --legacy-dir DIR
 *       Copies each shipped deckplan byte-for-byte into DIR/<slug>.deckplan.yaml and
 *       records, per door, what the app's own doorNormalizer resolves.
 *       *** record is ONLY valid against the pre-phase-37 doorNormalizer.ts (the one that
 *       *** still understands `along`). Never re-run it after plan 37-08 changes the
 *       *** normalizer (D-15, T-37-04): the snapshot is the independent oracle for the
 *       *** Python geometry port, and a re-record would make it validate itself.
 *
 *   verify-snapshot FILE [--slug SLUG] --expect-doors N --expect-along N --expect-unpinned N
 *       Counts doors / `along` form doors / doors without an authored id and prints
 *       "snapshot ok ..." when all three match, otherwise each mismatch and exit 1.
 *
 *   compare --snapshots FILE [--print-id-map] [--require-new-ids]
 *       Re-reads the CURRENT repo deckplans through the CURRENT normalizer and reports
 *       any door whose rooms, width, type, status, x, y or angle moved beyond tolerance,
 *       or whose id changed when it was authored. --require-new-ids additionally demands
 *       that doors with no authored id now have an id different from the legacy derived
 *       id (use after conversion). --print-id-map prints derived_id -> current id.
 *
 * Doors are normalized through Vite's SSR module loader, the same way
 * tools/blender/deckplan_to_json.mjs does it, so the numbers are the 2D map's numbers.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { createServer } from 'vite';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

const SOURCES = {
  campaign_ship: 'data/campaign/ship/deckplan.yaml',
  base_alpha: 'data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml',
  cronus: 'data/ships/cronus/deckplan.yaml',
  demeter: 'data/ships/demeter/deckplan.yaml',
  patrol_gunboat: 'data/ships/patrol_gunboat/deckplan.yaml',
  somnus: 'data/ships/somnus/deckplan.yaml',
};

const POS_TOL = 0.126;
const ANGLE_TOL = 0.01;

const abs = (p) => (isAbsolute(p) ? p : resolve(process.cwd(), p));

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else { flags[key] = next; i++; }
    } else positional.push(a);
  }
  return { flags, positional };
}

function fail(msg) {
  console.error(msg);
  process.exit(2);
}

async function withNormalizer(fn) {
  const vite = await createServer({
    root: REPO,
    configFile: resolve(REPO, 'vite.config.ts'),
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const mod = await vite.ssrLoadModule('/src/components/domain/encounter/doors/doorNormalizer.ts');
    return await fn(mod.normalizeDoor);
  } finally {
    await vite.close();
  }
}

function formOf(d) {
  if ('position' in d) return 'position';
  if ('along' in d) return 'along';
  return 'implicit';
}

function derivedId(d, index) {
  if (d.id !== undefined && d.id !== null && d.id !== '') return d.id;
  const rooms = d.rooms ?? [];
  return `${rooms[0]}__${rooms[1] ?? 'exterior'}__${index}`;
}

/** Normalize one authored door; never throws. */
function tryNormalize(normalizeDoor, door, deckRooms, index) {
  try {
    const n = normalizeDoor(door, deckRooms, index);
    return {
      resolved: {
        id: n.id, x: n.x, y: n.y, angle: n.angle, width: n.width,
        roomA: n.roomA, roomB: n.roomB, type: n.type, status: n.status,
      },
      error: null,
    };
  } catch (e) {
    return { resolved: null, error: String(e && e.message ? e.message : e) };
  }
}

function readPlan(slug) {
  const path = resolve(REPO, SOURCES[slug]);
  if (!existsSync(path)) fail(`missing deckplan for ${slug}: ${path}`);
  return { path, plan: parse(readFileSync(path, 'utf8')) };
}

function selectSlugs(only) {
  if (!only) return Object.keys(SOURCES);
  if (!SOURCES[only]) fail(`unknown slug '${only}' (known: ${Object.keys(SOURCES).join(', ')})`);
  return [only];
}

async function cmdRecord(flags) {
  if (!flags.out || flags.out === true) fail('record: --out FILE is required');
  if (!flags['legacy-dir'] || flags['legacy-dir'] === true) fail('record: --legacy-dir DIR is required');
  const out = abs(flags.out);
  const legacyDir = abs(flags['legacy-dir']);
  const slugs = selectSlugs(flags.only);
  mkdirSync(legacyDir, { recursive: true });
  mkdirSync(dirname(out), { recursive: true });

  const result = await withNormalizer(async (normalizeDoor) => {
    const snapshot = {
      version: 1,
      generated_with: {
        tool: 'tools/door_snapshot.mjs record',
        normalizer: 'pre-phase-37 doorNormalizer.ts (supports along)',
      },
      slugs: {},
    };
    for (const slug of slugs) {
      const { path, plan } = readPlan(slug);
      copyFileSync(path, resolve(legacyDir, `${slug}.deckplan.yaml`));
      const doors = [];
      for (const deck of plan.decks ?? []) {
        (deck.doors ?? []).forEach((d, i) => {
          const norm = tryNormalize(normalizeDoor, d, deck.rooms, i);
          doors.push({
            deck: deck.id,
            index: i,
            authored_id: d.id !== undefined && d.id !== null && d.id !== '' ? d.id : null,
            derived_id: derivedId(d, i),
            form: formOf(d),
            rooms: d.rooms,
            authored_width: typeof d.width === 'number' ? d.width : null,
            resolved: norm.resolved,
            error: norm.error,
          });
        });
      }
      snapshot.slugs[slug] = { source: SOURCES[slug], doors };
    }
    return snapshot;
  });

  writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
  for (const slug of slugs) {
    const ds = result.slugs[slug].doors;
    const bad = ds.filter((d) => d.error).length;
    console.log(`recorded ${slug}: ${ds.length} doors, ${bad} known-bad`);
  }
}

function cmdVerify(flags, positional) {
  const file = positional[0];
  if (!file) fail('verify-snapshot: FILE is required');
  for (const k of ['expect-doors', 'expect-along', 'expect-unpinned']) {
    if (flags[k] === undefined || flags[k] === true) fail(`verify-snapshot: --${k} N is required`);
  }
  const snap = JSON.parse(readFileSync(abs(file), 'utf8'));
  const slugs = flags.slug ? [flags.slug] : Object.keys(snap.slugs);
  let doors = 0, along = 0, unpinned = 0;
  for (const slug of slugs) {
    if (!snap.slugs[slug]) fail(`verify-snapshot: slug '${slug}' not in snapshot`);
    for (const d of snap.slugs[slug].doors) {
      doors++;
      if (d.form === 'along') along++;
      if (d.authored_id === null) unpinned++;
    }
  }
  const want = {
    doors: Number(flags['expect-doors']),
    along: Number(flags['expect-along']),
    unpinned: Number(flags['expect-unpinned']),
  };
  const got = { doors, along, unpinned };
  const bad = Object.keys(want).filter((k) => want[k] !== got[k]);
  if (bad.length) {
    for (const k of bad) console.log(`MISMATCH ${k}: expected ${want[k]}, found ${got[k]}`);
    process.exit(1);
  }
  console.log(`snapshot ok: ${doors} doors, ${along} along, ${unpinned} without an id (${slugs.join(', ')})`);
}

function angleDiff(a, b) {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(d, 360 - d);
}

async function cmdCompare(flags) {
  if (!flags.snapshots || flags.snapshots === true) fail('compare: --snapshots FILE is required');
  const snap = JSON.parse(readFileSync(abs(flags.snapshots), 'utf8'));
  const requireNewIds = !!flags['require-new-ids'];
  const idMap = {};
  const mismatches = [];
  const knownBad = [];
  let checked = 0;

  await withNormalizer(async (normalizeDoor) => {
    for (const [slug, entry] of Object.entries(snap.slugs)) {
      const { plan } = readPlan(slug);
      const decks = new Map((plan.decks ?? []).map((d) => [d.id, d]));
      for (const s of entry.doors) {
        checked++;
        const tag = `${slug}/${s.deck}#${s.index}`;
        const deck = decks.get(s.deck);
        const door = deck && (deck.doors ?? [])[s.index];
        if (!door) { mismatches.push(`${tag}: door no longer present`); continue; }
        const norm = tryNormalize(normalizeDoor, door, deck.rooms, s.index);

        if (s.resolved === null) {
          if (norm.resolved) mismatches.push(`${tag}: was known-bad, now normalizes`);
          else knownBad.push(`${tag} rooms=${JSON.stringify(s.rooms)}: ${s.error}`);
          continue;
        }
        if (!norm.resolved) { mismatches.push(`${tag}: now fails to normalize: ${norm.error}`); continue; }

        const c = norm.resolved;
        const r = s.resolved;
        const diffs = [];
        if (JSON.stringify(door.rooms) !== JSON.stringify(s.rooms)) {
          diffs.push(`rooms ${JSON.stringify(s.rooms)} -> ${JSON.stringify(door.rooms)}`);
        }
        if (c.roomA !== r.roomA || c.roomB !== r.roomB) {
          diffs.push(`roomA/roomB ${r.roomA}/${r.roomB} -> ${c.roomA}/${c.roomB}`);
        }
        if (c.width !== r.width) diffs.push(`width ${r.width} -> ${c.width}`);
        if (c.type !== r.type) diffs.push(`type ${r.type} -> ${c.type}`);
        if (c.status !== r.status && !(r.status === 'BROKEN' && c.status === 'DAMAGED')) {
          diffs.push(`status ${r.status} -> ${c.status}`);
        }
        if (Math.abs(c.x - r.x) > POS_TOL) diffs.push(`x ${r.x} -> ${c.x}`);
        if (Math.abs(c.y - r.y) > POS_TOL) diffs.push(`y ${r.y} -> ${c.y}`);
        if (angleDiff(c.angle, r.angle) > ANGLE_TOL) diffs.push(`angle ${r.angle} -> ${c.angle}`);
        if (s.authored_id !== null) {
          if (c.id !== s.authored_id) diffs.push(`id ${s.authored_id} -> ${c.id}`);
        } else {
          if (!c.id) diffs.push('id empty');
          else if (requireNewIds && c.id === s.derived_id) diffs.push(`id still legacy-derived ${s.derived_id}`);
          idMap[s.derived_id] = c.id;
        }
        if (diffs.length) mismatches.push(`${tag}: ${diffs.join('; ')}`);
      }
    }
  });

  for (const k of knownBad) console.log(`known-bad: ${k}`);
  for (const m of mismatches) console.log(`MISMATCH ${m}`);
  if (flags['print-id-map']) console.log(JSON.stringify(idMap, null, 1));
  console.log(`compare: ${checked} doors checked, ${mismatches.length} mismatches, ${knownBad.length} known-bad`);
  if (mismatches.length) process.exit(1);
}

const [cmd, ...rest] = process.argv.slice(2);
const { flags, positional } = parseArgs(rest);
if (cmd === 'record') await cmdRecord(flags);
else if (cmd === 'verify-snapshot') cmdVerify(flags, positional);
else if (cmd === 'compare') await cmdCompare(flags);
else fail('usage: door_snapshot.mjs record|verify-snapshot|compare ... (see file header)');
