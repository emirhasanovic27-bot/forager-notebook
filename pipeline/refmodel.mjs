// Build a game-ready mushroom model from ONE reference image (side view, slightly from above, plain background).
//   node refmodel.mjs refmodels/<id>.json
// Steps: segment the mushroom -> read its silhouette (radius and bent axis per row) -> make a revolved
// mesh with a wavy cap -> project the image back onto the mesh to bake colour + normal textures ->
// add a soil clump with roots -> write game/assets/models/sp_<id>.glb (2 LODs) + debug images.
// See PIPELINE.md, "Species models from a reference image".
import fs from 'node:fs'; import path from 'node:path';
import sharp from 'sharp';
import { loadRef } from './reflib.mjs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const specPath = path.resolve(process.argv[2]);
const S = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const HERE = path.dirname(specPath);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'game/assets/models');
const DBG = path.join(ROOT, 'pipeline/raw/refmodels', S.id);
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DBG, { recursive: true });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const hex = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)); // sRGB -> linear (glTF vertex colours are linear)

// ---------- 1. image + mask ----------
const { data: IMG, info } = await sharp(path.resolve(HERE, S.image)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const px = (x, y) => { // bilinear RGB 0..255
  x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001);
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = [0, 0, 0];
  for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    const i = ((y0 + dy) * W + x0 + dx) * 3; o[0] += IMG[i] * w; o[1] += IMG[i + 1] * w; o[2] += IMG[i + 2] * w; }
  return o; };
let mask = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) {
  const r = IMG[i * 3], g = IMG[i * 3 + 1], b = IMG[i * 3 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  mask[i] = ((mx - mn) / (mx + 1) > S.mask.satMin || mx < S.mask.darkMax) ? 1 : 0; }
{ // keep the largest connected piece, then fill holes along rows
  const lab = new Int32Array(W * H), q = new Int32Array(W * H); let best = 0, bestN = 0, L = 0;
  for (let s = 0; s < W * H; s++) { if (!mask[s] || lab[s]) continue; L++; let h = 0, t = 0; q[t++] = s; lab[s] = L;
    while (h < t) { const p = q[h++], x = p % W; for (const n of [p - 1, p + 1, p - W, p + W]) {
      if (n < 0 || n >= W * H || (n === p - 1 && x === 0) || (n === p + 1 && x === W - 1) || !mask[n] || lab[n]) continue; lab[n] = L; q[t++] = n; } }
    if (t > bestN) { bestN = t; best = L; } }
  for (let i = 0; i < W * H; i++) mask[i] = lab[i] === best ? 1 : 0;
}
const left = new Float32Array(H).fill(-1), right = new Float32Array(H).fill(-1);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (left[y] < 0) left[y] = x; right[y] = x; }
for (let y = 0; y < H; y++) { let last = -1; // close small holes only: the gap under an overhanging rim is background
  for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (last >= 0 && x - last > 1 && x - last < 8) for (let k = last + 1; k < x; k++) mask[y * W + k] = 1; last = x; } }
if (S.mask.white) { // plain white background: use the shared loader's border flood fill (reflib.mjs)
  const ref = await loadRef(path.resolve(HERE, S.image), S.mask); mask = ref.mask; left.set(ref.left); right.set(ref.right); }
const inMask = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1; };

// ---------- 2. silhouette -> profile ----------
const R = S.rows, sm = (arr, y, k = 4) => { const v = []; for (let d = -k; d <= k; d++) if (left[y + d] >= 0) v.push(arr(y + d)); v.sort((a, b) => a - b); return v[v.length >> 1]; };
const half = y => sm(t => (right[t] - left[t]) / 2, y), cen = y => sm(t => (right[t] + left[t]) / 2, y);
let Rpx = 0, rimCen = 0;
for (let y = R.rimTop; y <= R.rimFront; y++) { const h = (right[y] - left[y]) / 2; if (h > Rpx) { Rpx = h; rimCen = (right[y] + left[y]) / 2; } }
const rimRow = (R.rimTop + R.rimFront) / 2, sinT = clamp((R.rimFront - R.rimTop) / 2 / Rpx, .05, .8), cosT = Math.sqrt(1 - sinT * sinT);
const cBase = cen(R.base - 6);
const Yof = row => (R.base - row) / cosT;
console.log(`${S.id}: cap radius ${Rpx.toFixed(0)} px, view tilt ${(Math.asin(sinT) * 180 / Math.PI).toFixed(1)} deg`);
// outer surface: stem + underside, from the base up to where the silhouette reaches the rim
const outer = [{ r: half(R.base) * .5, y: -half(R.base) * .25, ox: 0 }];
let lastRow = R.base;
for (let row = R.base; row > R.rimFront; row -= 3) {
  let h = half(row); if (h > Rpx * .955) break;
  if (row > R.base - 40) h = Math.min(h, half(R.base - 40) * 1.06); /* soil crust near the base is not stem */ outer.push({ r: h, y: Yof(row), ox: cen(row) - cBase }); lastRow = row; }
const Yrim = Yof(rimRow), oxRim = rimCen - cBase;
{ // ease from the last silhouette row to the rim
  const a = outer[outer.length - 1]; for (let i = 1; i <= 4; i++) { const t = i / 5;
    outer.push({ r: lerp(a.r, Rpx, Math.sin(t * Math.PI / 2)), y: lerp(a.y, Yrim, t), ox: lerp(a.ox, oxRim, t) }); } }
outer.push({ r: Rpx, y: Yrim, ox: oxRim });
const C = S.cap, tR = C.thickRim * Rpx;
const lip = [{ r: Rpx + tR * .35, y: Yrim + tR * .55, ox: oxRim }, { r: Rpx - tR * .15, y: Yrim + tR * 1.05, ox: oxRim }];
const underY = r => { let y = outer[1].y; for (const p of outer) if (p.r <= r && p.y > y) y = p.y; return y; };
const top = []; const N = 26, r0 = Rpx - tR * .5;
for (let i = 0; i <= N; i++) { const s = 1 - i / N, r = s * r0;
  let y = Yrim + tR - C.depth * Rpx * (1 - Math.pow(s, 1.7));
  y = Math.max(y, underY(r) + lerp(C.thickCentre, C.thickRim, r / Rpx) * Rpx);
  top.push({ r: Math.max(r, .01), y, ox: oxRim }); }
// tag + arc length
const prof = [...outer.map(p => ({ ...p, side: 'outer' })), ...lip.map((p, i) => ({ ...p, side: i ? 'top' : 'outer' })), ...top.map(p => ({ ...p, side: 'top' }))];
let arc = 0; prof[0].s = 0; for (let i = 1; i < prof.length; i++) { arc += Math.hypot(prof[i].r - prof[i - 1].r, prof[i].y - prof[i - 1].y); prof[i].s = arc; }
for (const p of prof) p.v = p.s / arc;
const vRim = prof.find(p => p.side === 'outer' && p.r === Rpx).v, vTop0 = prof.find(p => p.side === 'top' && p.y >= Yrim + tR * .99 && p.r < Rpx - tR * .4).v;
const rStemTop = outer.reduce((m, p) => p.y < Yrim * .6 ? Math.max(m, p.r) : m, 0);
const at = v => { // profile sample at arc fraction v
  let i = 1; while (i < prof.length - 1 && prof[i].v < v) i++; const a = prof[i - 1], b = prof[i], t = clamp((v - a.v) / ((b.v - a.v) || 1), 0, 1);
  return { r: lerp(a.r, b.r, t), y: lerp(a.y, b.y, t), ox: lerp(a.ox, b.ox, t), side: t < .5 ? a.side : b.side, dr: b.r - a.r, dy: b.y - a.y }; };

// ---------- 3. cap lobes (deterministic per spec seed) ----------
const LB = S.lobes, lr = rng(LB.seed), ph = LB.counts.map(() => [lr() * 6.283, lr() * 6.283]);
const wave = (phi, k) => LB.counts.reduce((s, n, i) => s + Math.sin(n * phi + ph[i][k]) / (1 + i * .6), 0) / 1.9;
function deform(p, phi) {
  const w = Math.pow(clamp((p.r - rStemTop * 1.3) / (Rpx - rStemTop * 1.3), 0, 1), 2.2);
  const stemN = p.y < Yrim * .55 ? 1 + .035 * Math.sin(2 * phi + ph[0][0]) + .02 * Math.sin(5 * phi + ph[1][1]) : 1;
  const r = p.r * (1 + LB.radial * w * wave(phi, 1)) * stemN, y = p.y + LB.vertical * Rpx * w * wave(phi, 0);
  return [r * Math.cos(phi) + p.ox, y, r * Math.sin(phi)]; }

// ---------- 4. mesh ----------
function capMesh(seg, rows) {
  const vs = []; for (let i = 0; i <= rows; i++) vs.push(i / rows);
  for (const p of prof) if (p.side === 'outer' && Math.abs(p.r - Rpx) < 1e-6) vs.push(p.v); // keep the rim edge sharp
  vs.sort((a, b) => a - b);
  const P = [], UV = [], I = [];
  for (const v of vs) { const p = at(v); for (let j = 0; j <= seg; j++) { const phi = j / seg * Math.PI * 2; P.push(...deform(p, phi)); UV.push(j / seg, 1 - v); } }
  for (let i = 0; i < vs.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  return { P, UV, I, N: normals(P, I, seg + 1) }; }
function normals(P, I, ring) {
  const N = new Float32Array(P.length);
  for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]].map(i => i * 3);
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; } }
  if (ring) for (let i = 0; i < P.length / 3; i += ring) { const a = i * 3, b = (i + ring - 1) * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return Array.from(N); }

// ---------- 5. bake textures by projecting the image onto the mesh ----------
const T = S.tex, col = new Float32Array(T * T * 3), valid = new Uint8Array(T * T), sideRow = [];
// The camera sees about a quarter of the way round. That strip (+-45 deg around the facing direction) is
// repeated 4 times around the mushroom, cross-faded over OV radians at each join so no seam or mirror shows.
const QW = Math.PI / 4, OV = Math.PI / 14;
for (let ty = 0; ty < T; ty++) {
  const v = 1 - (ty + .5) / T;
  let p = at(v); if (v >= vRim - .004 && v <= vTop0 + .03) p = { ...at(vTop0 + .05), side: 'top' }; // the rolled margin: take the colour just inside the rim
  sideRow[ty] = p.side;
  const phc = p.side === 'outer' ? Math.PI / 2 : -Math.PI / 2; // outer faces the camera, the inside of the funnel is seen on the far wall
  for (let tx = 0; tx < T; tx++) {
    const phi = (tx + .5) / T * Math.PI * 2, d = Math.atan2(Math.sin(phi - phc), Math.cos(phi - phc));
    const dq = ((d + QW) % (2 * QW) + 2 * QW) % (2 * QW) - QW; // position inside the repeated strip
    const e = QW - Math.abs(dq), wN = e < OV ? .5 * (1 - e / OV) : 0; // weight of the neighbouring copy near a join
    const samp = ang => { const phs = phc + ang, X = p.r * Math.cos(phs) + p.ox, Z = p.r * Math.sin(phs), ix = cBase + X, iy = R.base - p.y * cosT + Z * sinT;
      return inMask(ix, iy) && inMask(ix + 3, iy) && inMask(ix - 3, iy) && inMask(ix, iy + 3) && inMask(ix, iy - 3) ? px(ix, iy) : null; };
    const sampIn = ang => { for (let f = 1; f > .2; f -= .08) { const c = samp(ang * f); if (c) return c; } return null; }; // off the silhouette: slide toward the facing direction
    let c = sampIn(dq); const cN = wN > 0 ? sampIn(dq - Math.sign(dq) * 2 * QW) : null;
    if (c && cN) c = c.map((v, i) => v * (1 - wN) + cN[i] * wN); else if (!c) c = cN;
    if (!c) continue;
    const o = (ty * T + tx) * 3; col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; valid[ty * T + tx] = 1; } }
// fill gaps from the nearest valid texel in the same column
for (let tx = 0; tx < T; tx++) {
  const src = new Int32Array(T).fill(-1), dist = new Int32Array(T).fill(1e9);
  for (let pass = 0; pass < 2; pass++) { let last = -1;
    for (let k = 0; k < T; k++) { const ty = pass ? T - 1 - k : k; if (valid[ty * T + tx]) last = ty;
      if (last >= 0 && Math.abs(last - ty) < dist[ty]) { dist[ty] = Math.abs(last - ty); src[ty] = last; } } }
  for (let ty = 0; ty < T; ty++) if (!valid[ty * T + tx] && src[ty] >= 0) { const i = ty * T + tx, j = src[ty] * T + tx; for (let c = 0; c < 3; c++) col[i * 3 + c] = col[j * 3 + c]; } }
const lum = new Float32Array(T * T); for (let i = 0; i < T * T; i++) lum[i] = .2126 * col[i * 3] + .7152 * col[i * 3 + 1] + .0722 * col[i * 3 + 2];
function blur(src, rad) { // 3x box blur, wraps in u, clamps in v
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let it = 0; it < 3; it++) {
    for (let y = 0; y < T; y++) { let s = 0; for (let k = -rad; k <= rad; k++) s += a[y * T + ((k + T) % T)];
      for (let x = 0; x < T; x++) { b[y * T + x] = s / (2 * rad + 1); s += a[y * T + (x + rad + 1) % T] - a[y * T + (x - rad + T) % T]; } }
    for (let x = 0; x < T; x++) { let s = 0; for (let k = -rad; k <= rad; k++) s += b[clamp(k, 0, T - 1) * T + x];
      for (let y = 0; y < T; y++) { a[y * T + x] = s / (2 * rad + 1); s += b[clamp(y + rad + 1, 0, T - 1) * T + x] - b[clamp(y - rad, 0, T - 1) * T + x]; } } }
  return a; }
// de-light: divide out the soft shading of the photo so the game's lights do the shading
const shade = blur(lum, Math.round(T * .02)), fine = blur(lum, 1), detail = blur(lum, Math.round(T * .006));
const mean = { outer: 0, top: 0 }, cnt = { outer: 0, top: 0 };
for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { mean[sideRow[y]] += lum[y * T + x]; cnt[sideRow[y]]++; }
for (const k in mean) mean[k] /= cnt[k] || 1;
const GR = { gain: 1, sat: 1, ...S.grade }, albedo = Buffer.alloc(T * T * 3), nor = Buffer.alloc(T * T * 3);
for (let y = 0; y < T; y++) { const sf = S.surfaces[sideRow[y]];
  for (let x = 0; x < T; x++) { const i = y * T + x, g = Math.pow(mean[sideRow[y]] / Math.max(8, shade[i]), sf.delight);
    const f = (sf.flatten || 0) * (detail[i] / Math.max(8, fine[i]) - 1); // pull furrow shadows part-way to the local mean
    // grade in linear light: a photo is already lit, so scale it down to an albedo and restore the saturation lost to tone mapping
    const lin = [0, 1, 2].map(k => Math.pow(clamp(col[i * 3 + k] * g * (1 + f), 0, 255) / 255, 2.2) * GR.gain), Y = .2126 * lin[0] + .7152 * lin[1] + .0722 * lin[2];
    for (let k = 0; k < 3; k++) albedo[i * 3 + k] = clamp(Math.round(Math.pow(Math.max(0, Y + (lin[k] - Y) * GR.sat), 1 / 2.2) * 255), 0, 255);
    // normal from the fine luminance (bright crests, dark furrows), as an OpenGL-style tangent-space map
    const h = (xx, yy) => fine[clamp(yy, 0, T - 1) * T + (xx + T) % T] - detail[clamp(yy, 0, T - 1) * T + (xx + T) % T];
    const dx = (h(x + 1, y) - h(x - 1, y)) / 255 * sf.normal * 6, dy = (h(x, y + 1) - h(x, y - 1)) / 255 * sf.normal * 6;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    nor[i * 3] = Math.round((nx * .5 + .5) * 255); nor[i * 3 + 1] = Math.round((ny * .5 + .5) * 255); nor[i * 3 + 2] = Math.round((nz * .5 + .5) * 255); } }
const raw3 = { raw: { width: T, height: T, channels: 3 } };
const albedoWebp = await sharp(albedo, raw3).webp({ quality: 86 }).toBuffer();
const norWebp = await sharp(nor, raw3).webp({ quality: 90 }).toBuffer();
await sharp(albedo, raw3).png().toFile(path.join(DBG, 'albedo.png'));
await sharp(nor, raw3).png().toFile(path.join(DBG, 'normal.png'));

// ---------- 6. soil clump + roots (vertex colours) ----------
function soilMesh() {
  const B = S.base, rr = rng(LB.seed + 99), P = [], Nn = [], Cc = [], I = [];
  let sw = 0, scx = 0, n = 0; for (let y = R.base; y <= R.soilBottom; y++) if (left[y] >= 0) { sw = Math.max(sw, (right[y] - left[y]) / 2); scx += (right[y] + left[y]) / 2; n++; }
  scx = scx / n - cBase; const sh = (R.soilBottom - R.base) / cosT, rx = sw * B.soil, ry = sh * .5, cy = -sh * .35;
  const sc = hex(B.soilColour), rc = hex(B.rootColour);
  const ring = 18, lat = 9, b0 = 0;
  for (let i = 0; i <= lat; i++) { const th = i / lat * Math.PI; for (let j = 0; j <= ring; j++) { const ph2 = j / ring * Math.PI * 2;
    const bump = 1 + (rr() - .5) * .35; const x = Math.sin(th) * Math.cos(ph2) * rx * bump, y = Math.cos(th) * ry * bump, z = Math.sin(th) * Math.sin(ph2) * rx * bump;
    P.push(x + scx * .5, y + cy, z); const k = .75 + rr() * .5, speck = rr() < .08 ? 1.9 : 1; Cc.push(...sc.map(c => Math.min(1, c * k * speck))); } }
  for (let i = 0; i < lat; i++) for (let j = 0; j < ring; j++) { const a = b0 + i * (ring + 1) + j, b = a + ring + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let k = 0; k < B.roots; k++) { // thin tapered roots hanging out of the clump
    const an = rr() * 6.283, el = -.2 - rr() * .9, len = rx * (.9 + rr() * 1.1), sides = 4, segs = 5, base = P.length / 3;
    let x = Math.cos(an) * rx * .8 + scx * .5, y = cy + el * ry * .6, z = Math.sin(an) * rx * .8, dx = Math.cos(an), dy = el * .6, dz = Math.sin(an);
    for (let s = 0; s <= segs; s++) { const rad = lerp(rx * .045, rx * .008, s / segs);
      const l = Math.hypot(dx, dy, dz), ux = dx / l, uy = dy / l, uz = dz / l, ax = -uz, az = ux, al = Math.hypot(ax, az) || 1;
      for (let q = 0; q < sides; q++) { const a = q / sides * 6.283, ca = Math.cos(a), sa = Math.sin(a);
        const nx = ax / al * ca + 0 * sa, ny = sa, nz = az / al * ca; P.push(x + nx * rad, y + ny * rad, z + nz * rad); Cc.push(...rc.map(c => c * (.8 + rr() * .4))); }
      const st = len / segs; x += ux * st; y += uy * st; z += uz * st; dx += (rr() - .5) * .8; dy += (rr() - .5) * .5 - .15; dz += (rr() - .5) * .8; }
    for (let s = 0; s < segs; s++) for (let q = 0; q < sides; q++) { const a = base + s * sides + q, b = base + s * sides + (q + 1) % sides; I.push(a, a + sides, b, b, a + sides, b + sides); } }
  return { P, I, C: Cc, N: normals(P, I, 0) }; }

// ---------- 7. GLB ----------
await MeshoptEncoder.ready;
const k = S.size.capRadiusM / Rpx, doc = new Document(), buf = doc.createBuffer();
doc.createExtension(EXTTextureWebP).setRequired(true);
const scene = doc.createScene(S.id);
const texA = doc.createTexture('albedo').setImage(albedoWebp).setMimeType('image/webp');
const texN = doc.createTexture('normal').setImage(norWebp).setMimeType('image/webp');
const capMat = doc.createMaterial('cap').setBaseColorTexture(texA).setNormalTexture(texN).setRoughnessFactor(.72).setMetallicFactor(0);
const soilMat = doc.createMaterial('soil').setRoughnessFactor(1).setMetallicFactor(0);
const acc = (arr, type, Ctor = Float32Array) => doc.createAccessor().setType(type).setArray(new Ctor(arr)).setBuffer(buf);
const scaled = P => P.map(v => v * k);
const soil = soilMesh();
const soilPrim = () => doc.createPrimitive().setMaterial(soilMat).setAttribute('POSITION', acc(scaled(soil.P), 'VEC3')).setAttribute('NORMAL', acc(soil.N, 'VEC3')).setAttribute('COLOR_0', acc(soil.C, 'VEC3')).setIndices(acc(soil.I, 'SCALAR', Uint16Array));
let tris = [];
S.lods.forEach((L, i) => {
  const m = capMesh(L.seg, L.rows);
  const prim = doc.createPrimitive().setMaterial(capMat).setAttribute('POSITION', acc(scaled(m.P), 'VEC3')).setAttribute('NORMAL', acc(m.N, 'VEC3')).setAttribute('TEXCOORD_0', acc(m.UV, 'VEC2')).setIndices(acc(m.I, 'SCALAR', Uint32Array));
  const mesh = doc.createMesh('lod' + i).addPrimitive(prim).addPrimitive(soilPrim());
  scene.addChild(doc.createNode('lod' + i).setMesh(mesh)); tris.push(m.I.length / 3 + soil.I.length / 3); });
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const outFile = path.join(OUT, `sp_${S.id}.glb`); await io.write(outFile, doc);
console.log(`wrote ${path.relative(ROOT, outFile)}: ${Math.round(fs.statSync(outFile).size / 1024)} KB, triangles per LOD ${tris.join(' / ')}`);

// ---------- 8. debug overlay: mask outline, key rows and the profile ----------
const ov = Buffer.from(IMG);
const dot = (x, y, c) => { x = Math.round(x); y = Math.round(y); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const xx = x + a, yy = y + b; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = (yy * W + xx) * 3; ov[i] = c[0]; ov[i + 1] = c[1]; ov[i + 2] = c[2]; } };
for (let y = 0; y < H; y++) if (left[y] >= 0) { dot(left[y], y, [0, 255, 255]); dot(right[y], y, [0, 255, 255]); }
for (const [row, c] of [[R.rimTop, [255, 0, 0]], [R.rimFront, [255, 0, 0]], [R.base, [0, 0, 255]], [R.soilBottom, [0, 0, 255]]]) for (let x = 0; x < W; x += 4) dot(x, row, c);
for (const p of prof) { const yy = R.base - p.y * cosT; dot(cBase + p.ox + p.r, yy, [255, 0, 255]); dot(cBase + p.ox - p.r, yy, [255, 0, 255]); }
await sharp(ov, { raw: { width: W, height: H, channels: 3 } }).png().toFile(path.join(DBG, 'overlay.png'));
fs.writeFileSync(path.join(DBG, 'provenance.json'), JSON.stringify({ id: S.id, file: `assets/models/sp_${S.id}.glb`, source: S.source, method: 'pipeline/refmodel.mjs', spec: path.relative(ROOT, specPath) }, null, 1));

{ // credits: replace this species' entry in game/assets/credits.json (the in-game Credits list)
  const f = path.join(ROOT, 'game/assets/credits.json'), list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  const file = `assets/models/sp_${S.id}.glb`, src = S.source;
  const entry = { name: S.credit?.name || `${S.id} model`, source: src.kind === 'ai-generated' ? `Reference image made with ${src.tool}` : (src.page || src.tool || 'own photo'),
    licence: S.credit?.licence || 'Project asset', authors: [src.by].filter(Boolean), file,
    edits: `3D model and textures built from the reference image by pipeline/refmodel.mjs (${tris.join(' / ')} triangles, ${T}px WebP)` };
  const i = list.findIndex(c => c.file === file); if (i >= 0) list[i] = entry; else list.push(entry);
  fs.writeFileSync(f, JSON.stringify(list, null, 1)); }
