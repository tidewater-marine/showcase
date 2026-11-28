// Compress a GLB (e.g. a Meshy 7.1 model from fal) for the web.
//   node scripts/optimize-glb.mjs <in.glb> <out.glb> [--ratio 0.5] [--tex 2048] [--q 85] [--ktx2] [--draco]
// Default: dedup + weld + (optional simplify) + WebP textures + quantize + meshopt (EXT_meshopt_compression).
//   --ratio  keep this fraction of triangles (0.3-0.5 is usually invisible on a 60k-250k Meshy model)
//   --tex    max texture size. Use 2048 for the hero, 1024 for supporting props / mobile variants.
//   --ktx2   GPU-compressed KTX2/UASTC textures instead of WebP (needs `toktx` from KTX-Software on PATH;
//            also copies the Basis transcoder to public/basis/ and you must call assets.enableKTX2(renderer)).
//   --draco  Draco geometry instead of meshopt (smaller over the wire for huge meshes, slower decode, extra wasm).
// Meshopt needs no extra files at runtime: src/core/assets.js already sets MeshoptDecoder.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, simplify, meshopt, draco, textureCompress, prune, reorder, quantize, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [, , input, output, ...rest] = process.argv;
if (!input || !output) { console.log('usage: node scripts/optimize-glb.mjs in.glb out.glb [--ratio 0.5] [--tex 2048] [--q 85] [--ktx2] [--draco]'); process.exit(1); }
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : d; };
const flag = k => rest.includes('--' + k);
const ratio = +opt('ratio', 1), tex = +opt('tex', 2048), q = +opt('q', 85);

await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const deps = { 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }; // decoder: re-optimising already-meshopt GLBs
if (flag('draco')) { const d3d = await import('draco3dgltf'); deps['draco3d.encoder'] = await d3d.default.createEncoderModule(); deps['draco3d.decoder'] = await d3d.default.createDecoderModule(); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies(deps);
const doc = await io.read(input);
const ops = [dedup(), weld(), resample()];
if (ratio < 1) ops.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.0008, lockBorder: false }));
if (!flag('ktx2')) ops.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: q }));
else ops.push(textureCompress({ encoder: sharp, resize: [tex, tex] })); // resize now, KTX2 encode below
ops.push(prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
await doc.transform(...ops);
await doc.transform(flag('draco') ? draco() : meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
fs.mkdirSync(path.dirname(output), { recursive: true });
await io.write(output, doc);
if (flag('ktx2')) {
  try { execFileSync('toktx', ['--version'], { stdio: 'ignore' }); } catch { console.error('toktx not found: install KTX-Software (https://github.com/KhronosGroup/KTX-Software/releases) or drop --ktx2'); process.exit(2); }
  execFileSync('npx', ['gltf-transform', 'uastc', output, output, '--level', '2', '--zstd', '18'], { stdio: 'inherit' });
  const basisSrc = 'node_modules/three/examples/jsm/libs/basis';
  fs.mkdirSync('public/basis', { recursive: true });
  for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) fs.copyFileSync(path.join(basisSrc, f), path.join('public/basis', f));
}
const tris = doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
console.log(`${path.basename(output)}: ${(fs.statSync(input).size / 1e6).toFixed(2)} MB -> ${(fs.statSync(output).size / 1e6).toFixed(2)} MB, ${Math.round(tris)} tris`);
