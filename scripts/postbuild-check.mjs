// Post-build production checks for a Dioramas/Tidewater site. Run automatically by `npm run build`.
//   node scripts/postbuild-check.mjs [distDir]
// - every local URL referenced from HTML/CSS/JS exists in dist with EXACT case (Linux hosts are case-sensitive)
// - relative-base builds contain no root-absolute local URLs ("/img/..") that would break in a subfolder
// - size budgets (per file, GLB, total first load) and GLB compression (meshopt/Draco, WebP/KTX2 textures)
// Exits 1 on errors so CI / the hand-off fails loudly.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dist = path.resolve(process.argv[2] ?? 'dist');
const BUDGET = { file: 1.5e6, glb: 8e6, firstLoadGz: 600e3, total: 25e6 };
const errors = [], warns = [];
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(dist);
const rel = f => path.relative(dist, f).split(path.sep).join('/');

// Exact-case existence check (works even on case-insensitive filesystems).
function existsExact(p) {
  const parts = p.split('/').filter(Boolean); let cur = dist;
  for (const part of parts) {
    if (!fs.existsSync(cur) || !fs.statSync(cur).isDirectory()) return false;
    if (!fs.readdirSync(cur).includes(part)) return false;
    cur = path.join(cur, part);
  }
  return true;
}

const indexHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const relativeBase = /(src|href)="\.\/assets\//.test(indexHtml);
const LOCAL = /^(?!(?:[a-z]+:)?\/\/|data:|#|mailto:|tel:|javascript:)/i;
for (const f of files.filter(f => /\.(html|css|js)$/.test(f))) {
  const src = fs.readFileSync(f, 'utf8');
  const refs = new Set();
  for (const m of src.matchAll(/(?:src|href|content)="([^"]+)"/g)) refs.add(m[1]);
  for (const m of src.matchAll(/srcset="([^"]+)"/g)) m[1].split(',').forEach(s => refs.add(s.trim().split(/\s+/)[0]));
  for (const m of src.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) refs.add(m[1]);
  // String literals that look like asset paths inside JS (models/…, img/…, fonts/…, *.glb, *.ktx2, …).
  if (f.endsWith('.js')) for (const m of src.matchAll(/[`'"]((?:\.{0,2}\/)?(?:models|img|fonts|textures|hdr|basis)\/[\w./-]+\.(?:glb|gltf|webp|png|jpe?g|avif|ktx2|hdr|woff2|bin))[`'"]/g)) refs.add(m[1]);
  for (const r of refs) {
    if (!LOCAL.test(r) || !/\.[a-z0-9]{2,5}($|\?)/i.test(r) || r.includes('${')) continue;
    if (/^https?:/.test(r)) continue;
    if (relativeBase && r.startsWith('/') && !f.endsWith('.js')) errors.push(`${rel(f)}: root-absolute URL "${r}" in a relative-base build (breaks in subfolders)`);
    const clean = r.split(/[?#]/)[0];
    let target;
    if (clean.startsWith('/')) target = clean.replace(/^\/+/, '');
    else if (f.endsWith('.js')) target = clean.replace(/^(\.\.?\/)+/, ''); // runtime paths resolve from the site root (assets.js url())
    else target = path.posix.normalize(path.posix.join(path.posix.dirname(rel(f)), clean));
    // Strip a configured absolute base like /3d/ if present.
    if (!existsExact(target)) {
      const alt = target.split('/').slice(1).join('/');
      if (!(alt && existsExact(alt))) errors.push(`${rel(f)}: missing or wrong-case asset "${r}"`);
    }
  }
}

// GLB checks
for (const f of files.filter(f => f.endsWith('.glb'))) {
  const buf = fs.readFileSync(f);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const ext = json.extensionsUsed ?? [];
  if (!ext.some(e => /meshopt_compression|draco_mesh_compression/i.test(e))) warns.push(`${rel(f)}: geometry not compressed (run scripts/optimize-glb.mjs)`);
  const mimes = (json.images ?? []).map(i => i.mimeType);
  if (mimes.some(m => m === 'image/png' || m === 'image/jpeg')) warns.push(`${rel(f)}: PNG/JPEG textures inside (use WebP or KTX2)`);
  if (buf.length > BUDGET.glb) warns.push(`${rel(f)}: ${(buf.length / 1e6).toFixed(1)} MB > ${BUDGET.glb / 1e6} MB GLB budget`);
}

// Sizes
const rows = files.map(f => { const b = fs.readFileSync(f); return { f: rel(f), raw: b.length, gz: /\.(js|css|html|svg|json)$/.test(f) ? zlib.gzipSync(b, { level: 9 }).length : b.length }; })
  .sort((a, b) => b.raw - a.raw);
for (const r of rows) if (r.raw > BUDGET.file && !r.f.endsWith('.glb')) warns.push(`${r.f}: ${(r.raw / 1e6).toFixed(2)} MB > per-file budget`);
const total = rows.reduce((a, r) => a + r.raw, 0);
if (total > BUDGET.total) warns.push(`dist total ${(total / 1e6).toFixed(1)} MB > ${BUDGET.total / 1e6} MB`);
const kb = n => (n / 1024).toFixed(1).padStart(8) + ' KB';
console.log(`\n${'file'.padEnd(46)}${'raw'.padStart(11)}${'gzip'.padStart(11)}`);
for (const r of rows) console.log(`${r.f.padEnd(46)}${kb(r.raw)}${kb(r.gz)}`);
console.log(`${'TOTAL'.padEnd(46)}${kb(total)}${kb(rows.reduce((a, r) => a + r.gz, 0))}`);
console.log(`base: ${relativeBase ? 'relative (./) — portable to any folder' : 'absolute'}`);
for (const w of warns) console.log('WARN  ' + w);
for (const e of errors) console.log('ERROR ' + e);
if (errors.length) { console.log(`\n${errors.length} error(s)`); process.exit(1); }
console.log(`\npostbuild-check OK (${warns.length} warning(s))`);
