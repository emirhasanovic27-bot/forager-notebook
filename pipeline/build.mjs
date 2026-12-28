// Build runtime game assets from raw downloads: simplify + compress models, convert textures to WebP,
// merge alpha masks into base colour, and write credits.json from each asset's provenance.json.
// Usage: node build.mjs assets.json ../raw
import fs from 'node:fs'; import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup, prune, simplify, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

const [manifestPath, raw] = process.argv.slice(2);
const M = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const OUT = path.resolve(path.dirname(manifestPath), M.out);
for (const d of ['models', 'tex', 'env']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const credits = [];
const prov = id => JSON.parse(fs.readFileSync(path.join(raw, id, 'provenance.json'), 'utf8'));
const find = (id, re) => fs.readdirSync(path.join(raw, id), { recursive: true }).map(String).find(f => re.test(f));
const kb = f => Math.round(fs.statSync(f).size / 1024);

await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const m of M.models) {
  const dir = path.join(raw, m.id);
  const doc = await io.read(path.join(dir, find(m.id, /\.gltf$/)));
  const before = tris(doc);
  if (m.alpha) { // put the separate alpha mask into the base colour's alpha channel
    const a = find(m.id, /alpha_.*\.jpg$/);
    for (const mat of doc.getRoot().listMaterials()) {
      const t = mat.getBaseColorTexture(); if (!t || !a) continue;
      const rgb = sharp(Buffer.from(t.getImage())).removeAlpha();
      const meta = await rgb.metadata();
      const alpha = await sharp(path.join(dir, a)).resize(meta.width, meta.height).greyscale().raw().toBuffer();
      const rgbRaw = await rgb.raw().toBuffer(); const N = meta.width * meta.height, buf = Buffer.alloc(N * 4);
      for (let i = 0; i < N; i++) { buf[i*4] = rgbRaw[i*3]; buf[i*4+1] = rgbRaw[i*3+1]; buf[i*4+2] = rgbRaw[i*3+2]; buf[i*4+3] = alpha[i]; }
      const png = await sharp(buf, { raw: { width: meta.width, height: meta.height, channels: 4 } }).png().toBuffer();
      t.setImage(png).setMimeType('image/png');
      mat.setAlphaMode('MASK').setAlphaCutoff(0.45).setDoubleSided(true);
    }
  }
  await doc.transform(
    weld(),
    ...(m.simplify < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: m.simplify, error: m.error ?? 0.01, lockBorder: !!m.alpha })] : []),
    resample(), dedup(), prune({ keepLeaves: true }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [m.tex, m.tex], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const f = path.join(OUT, 'models', m.id + '.glb');
  await io.write(f, doc);
  console.log(`model ${m.id}: ${before} -> ${tris(doc)} tris, ${kb(f)} KB, nodes: ${doc.getRoot().listNodes().map(n => n.getName()).join(' ')}`);
  credits.push({ ...pick(prov(m.id)), file: `assets/models/${m.id}.glb`, edits: `simplified to ${Math.round(m.simplify * 100)}%, textures WebP ${m.tex}px${m.alpha ? ', alpha merged' : ''}` });
}

for (const t of M.textures) {
  const maps = { diff: /diff.*\.jpg$/i, nor: /nor_gl.*\.jpg$/i, arm: /arm.*\.jpg$/i };
  for (const [k, re] of Object.entries(maps)) {
    const src = find(t.id, re); if (!src) continue;
    await sharp(path.join(raw, t.id, src)).resize(t.size, t.size).webp({ quality: k === 'nor' ? 90 : 82 }).toFile(path.join(OUT, 'tex', `${t.as}_${k}.webp`));
  }
  console.log(`texture ${t.as} <- ${t.id}`);
  credits.push({ ...pick(prov(t.id)), file: `assets/tex/${t.as}_*.webp`, edits: `WebP ${t.size}px` });
}

for (const a of M.atlases) {
  const dir = path.join(raw, a.id);
  const col = path.join(dir, find(a.id, /_Color\.jpg$/)), op = path.join(dir, find(a.id, /_Opacity\.jpg$/));
  const nor = find(a.id, /_NormalGL\.jpg$/);
  const alpha = await sharp(op).resize(a.size, a.size).greyscale().raw().toBuffer();
  const rgb = await sharp(col).resize(a.size, a.size).removeAlpha().raw().toBuffer();
  const rgba = Buffer.alloc(a.size * a.size * 4);
  for (let i = 0; i < a.size * a.size; i++) { rgba[i*4] = rgb[i*3]; rgba[i*4+1] = rgb[i*3+1]; rgba[i*4+2] = rgb[i*3+2]; rgba[i*4+3] = alpha[i]; }
  // bleed leaf colour into transparent pixels so mipmaps do not get dark halos
  await sharp(rgba, { raw: { width: a.size, height: a.size, channels: 4 } }).webp({ quality: 85, alphaQuality: 90 }).toFile(path.join(OUT, 'tex', `${a.as}.webp`));
  if (nor) await sharp(path.join(dir, nor)).resize(a.size / 2, a.size / 2).webp({ quality: 85 }).toFile(path.join(OUT, 'tex', `${a.as}_nor.webp`));
  // layout of separate leaves in the atlas, so code can place one leaf per card
  const lay = await layout(op, 256);
  fs.writeFileSync(path.join(OUT, 'tex', `${a.as}.json`), JSON.stringify(lay));
  console.log(`atlas ${a.as} <- ${a.id}: ${lay.length} leaves`);
  credits.push({ ...pick(prov(a.id)), file: `assets/tex/${a.as}.webp`, edits: 'colour + opacity merged to WebP, leaf rectangles detected' });
}

for (const h of M.hdris) {
  const src = find(h.id, /\.hdr$/);
  fs.copyFileSync(path.join(raw, h.id, src), path.join(OUT, 'env', h.as + '.hdr'));
  credits.push({ ...pick(prov(h.id)), file: `assets/env/${h.as}.hdr`, edits: 'none' });
}
{ // keep entries this manifest does not produce (species models, hands, the other manifest)
  const f = path.join(OUT, 'credits.json'), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  const made = new Set(credits.map(c => c.file));
  credits.push(...old.filter(c => !made.has(c.file)));
  fs.writeFileSync(f, JSON.stringify(credits, null, 1)); }
console.log('credits', credits.length);

function tris(doc) { let n = 0; for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) { const i = p.getIndices(); n += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; } return n | 0; }
function pick(p) { return { name: p.name, source: p.source, page: p.page, licence: p.licence, authors: p.authors }; }
// Find bounding boxes of connected opaque regions (one per leaf) in a small copy of the opacity mask.
async function layout(file, S) {
  const px = await sharp(file).resize(S, S).greyscale().raw().toBuffer();
  const seen = new Uint8Array(S * S), boxes = [];
  for (let i = 0; i < S * S; i++) {
    if (seen[i] || px[i] < 100) continue;
    let x0 = S, y0 = S, x1 = 0, y1 = 0, n = 0; const st = [i]; seen[i] = 1;
    while (st.length) { const j = st.pop(), x = j % S, y = (j / S) | 0; n++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const k of [j - 1, j + 1, j - S, j + S]) if (k >= 0 && k < S * S && !seen[k] && px[k] >= 100 && Math.abs((k % S) - x) <= 1) { seen[k] = 1; st.push(k); } }
    if (n > 40) boxes.push([x0 / S, y0 / S, (x1 + 1) / S, (y1 + 1) / S].map(v => +v.toFixed(4)));
  }
  return boxes;
}
