// Build a game-ready model of a cap-and-stem mushroom (domed, conical or flat cap with gills or pores
// underneath, optional ring) from ONE side-view reference image, ideally a cut-out with an alpha channel.
//   node refmodel-cap.mjs refmodels/<id>.json
// Funnel-shaped species (chanterelle, trumpets) use refmodel.mjs instead.
// Steps: mask -> silhouette rows -> profile in three parts (stem with ring, underside, cap top) revolved round
// a bent axis -> colour + normal textures projected from the image -> procedural underside (gills or pores)
// -> real gill plates for the close-up LOD -> soil clump -> game/assets/models/sp_<id>.glb + debug images.
// See PIPELINE.md, "Species models from a reference image".
import fs from 'node:fs'; import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { clamp, lerp, smooth, rng, hex, toLin, toSrgb8, loadRef, sampleBox, normals, fillColumns, finishTexture, soilMesh, updateCredits } from './reflib.mjs';

const specPath = path.resolve(process.argv[2]);
const S = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const HERE = path.dirname(specPath);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'game/assets/models');
const DBG = path.join(ROOT, 'pipeline/raw/refmodels', S.id);
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DBG, { recursive: true });

// ---------- 1. image, mask, silhouette ----------
const ref = await loadRef(path.resolve(HERE, S.image), S.mask);
const { half, cen } = ref, R = S.rows, U = S.under;
let rim = R.rim; // the widest row of the cap
if (!rim) { let best = 0; for (let y = R.capTop; y < R.stemTop; y++) { const h = half(y, 2); if (h > best) { best = h; rim = y; } } }
const Rpx = half(rim, 2), cBase = cen(R.base - 6), oxCap = cen(rim) - cBase, rStem = half(R.stemTop + 4, 2);
const Y = row => R.base - row; // height in image pixels above the soil line (side view: the camera tilt is ignored)
console.log(`${S.id}: cap radius ${Rpx.toFixed(0)} px at row ${rim}, stem radius ${rStem.toFixed(0)} px, height ${Y(R.capTop)} px`);

// ---------- 2. profile: three parts, each a list of {r, y, ox, row} from bottom to top ----------
const ringW = row => { if (!S.ring) return 0; const [a, b] = S.ring.rows; if (row < a || row > b) return 0;
  return clamp((half(row) - rStem) / (S.ring.maxPx || Rpx * .3), 0, 1); };
const hb = half(R.base), stem = [[0, .34], [.35, .3], [.65, .2], [.88, .09]].map(([f, d]) => ({ r: hb * f, y: -hb * d, ox: 0, row: R.base - 4 })); // rounded foot below the soil line
for (let row = R.base; row > R.stemTop; row -= (ringW(row) > 0 ? 1 : 2)) stem.push({ r: half(row), y: Y(row), ox: cen(row) - cBase, row, ringW: ringW(row) });
stem.push({ r: rStem, y: Y(R.stemTop), ox: cen(R.stemTop + 4) - cBase, row: R.stemTop });
const oxStemTop = stem[stem.length - 1].ox;
// underside envelope: what the silhouette shows below the cap (gill edges or the pore surface)
const env = [{ r: rStem, y: Y(R.stemTop), row: R.stemTop }];
// the cap's side (from the widest row down to rows.margin) belongs to the photo-textured top part, the flatter rest to the underside
const margin = R.margin ?? rim, Rm = half(margin, 2);
for (let row = R.stemTop - 1, rr = rStem; row > margin; row--) { rr = Math.min(Rm, Math.max(rr, half(row, 1))); env.push({ r: rr, y: Y(row), row }); }
env.push({ r: Rm, y: Y(margin), row: margin });
for (const p of env) p.ox = lerp(oxStemTop, oxCap, smooth((p.r - rStem) / (Rpx - rStem)));
const top = [];
for (let row = margin; row > R.capTop; row -= 2) { const h = half(row); top.push({ r: row > rim ? h : Math.min(top.length ? top[top.length - 1].r : h, h), y: Y(row), ox: oxCap, row }); }
top.push({ r: 0, y: Y(R.capTop), ox: oxCap, row: R.capTop });
// gills: the flesh underside sits a gill's depth above the envelope; free gills leave a gap round the stem
const r0 = rStem * (U.freeGap ?? 1.3);
const gillDepth = r => U.kind !== 'gills' ? 0 : U.depth * Rpx * Math.pow(Math.sin(Math.PI * clamp((r - r0) / (Rm - r0), 0, 1)), .6) * smooth((r - r0) / (Rpx * .06));
const capThick = r => lerp(S.cap.thickCentre, S.cap.thickRim, r / Rpx) * Rpx;
const atR = (pts, r, k) => { for (let i = 1; i < pts.length; i++) if (pts[i].r >= r) { const a = pts[i - 1], b = pts[i], t = clamp((r - a.r) / ((b.r - a.r) || 1), 0, 1); return lerp(a[k], b[k], t); } return pts[pts.length - 1][k]; };
const topRev = top.filter(p => p.row <= rim).reverse(); // r increasing
const flesh = env.map(p => ({ ...p, y: Math.min(p.y + gillDepth(p.r), atR(topRev, p.r, 'y') - capThick(p.r)) }));
function seg(points, name) { let L = 0; points[0].s = 0; for (let i = 1; i < points.length; i++) { L += Math.hypot(points[i].r - points[i - 1].r, points[i].y - points[i - 1].y); points[i].s = L; }
  return { points, L, name }; }
const segStem = seg(stem, 'stem'), segEnv = seg(env, 'under'), segFlesh = seg(flesh, 'under'), segTop = seg(top, 'top');
const at = (sg, t) => { const P = sg.points, s = t * sg.L; let i = 1; while (i < P.length - 1 && P[i].s < s) i++;
  const a = P[i - 1], b = P[i], f = clamp((s - a.s) / ((b.s - a.s) || 1), 0, 1);
  return { r: lerp(a.r, b.r, f), y: lerp(a.y, b.y, f), ox: lerp(a.ox, b.ox, f), row: lerp(a.row, b.row, f), ringW: lerp(a.ringW || 0, b.ringW || 0, f), seg: sg.name }; };
// body texture layout: v runs stem -> underside -> cap top, in proportion to arc length (underside part unused: it has its own texture)
const Ltot = segStem.L + segEnv.L + segTop.L, vOff = [0, segStem.L / Ltot, (segStem.L + segEnv.L) / Ltot], vLen = [segStem.L / Ltot, segEnv.L / Ltot, segTop.L / Ltot];

// ---------- 3. waves (deterministic per spec seed) ----------
const LB = S.lobes, lr = rng(LB.seed), ph = LB.counts.map(() => [lr() * 6.283, lr() * 6.283, lr() * 6.283]);
const wave = (phi, k) => LB.counts.reduce((s, n, i) => s + Math.sin(n * phi + ph[i][k]) / (1 + i * .6), 0) / 1.9;
function deform(p, phi) {
  let r = p.r, y = p.y;
  if (p.seg === 'stem') { r *= 1 + (S.stemWobble ?? .03) * (Math.sin(2 * phi + ph[0][0]) + .5 * Math.sin(5 * phi + ph[1][1]));
    if (p.ringW > 0) r *= 1 + (S.ring.wave || 0) * p.ringW * wave(phi * 2, 2); }
  else { const w = Math.pow(clamp((r - rStem * 1.3) / (Rpx - rStem * 1.3), 0, 1), 2.2);
    r *= 1 + LB.radial * w * wave(phi, 1); y += LB.vertical * Rpx * w * wave(phi, 0); }
  return [r * Math.cos(phi) + p.ox, y, r * Math.sin(phi)]; }

// ---------- 4. meshes ----------
const Ru = Rpx * (1 + LB.radial * 1.2) * 1.04; // half-size of the planar underside texture, in image pixels
function revolve(sg, rows, segN, vi, planar) {
  const P = [], UV = [], I = [];
  for (let i = 0; i <= rows; i++) { const t = i / rows, p = at(sg, t);
    for (let j = 0; j <= segN; j++) { const phi = j / segN * Math.PI * 2, q = deform(p, phi); P.push(...q);
      if (planar) UV.push(.5 + (q[0] - oxCap) / (2 * Ru), .5 + q[2] / (2 * Ru)); else UV.push(j / segN, 1 - (vOff[vi] + t * vLen[vi])); } }
  for (let i = 0; i < rows; i++) for (let j = 0; j < segN; j++) { const a = i * (segN + 1) + j, b = a + segN + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  return { P, UV, I, N: normals(P, I, segN + 1), ring: segN + 1 }; }
const join = (...ms) => { const o = { P: [], UV: [], N: [], I: [] }; for (const m of ms) { const b = o.P.length / 3; o.P.push(...m.P); o.UV.push(...m.UV); o.N.push(...m.N); o.I.push(...m.I.map(i => i + b)); } return o; };
function smoothSeam(a, aFirst, b, bFirst) { // average the normals of two parts' touching rings (rounded rim)
  const n = a.ring, ia = aFirst ? 0 : a.P.length / 3 - n, ib = bFirst ? 0 : b.P.length / 3 - n;
  for (let j = 0; j < n; j++) { const x = (ia + j) * 3, y = (ib + j) * 3, s = [0, 1, 2].map(k => a.N[x + k] + b.N[y + k]), l = Math.hypot(...s) || 1;
    for (let k = 0; k < 3; k++) a.N[x + k] = b.N[y + k] = s[k] / l; } }
function bodyMeshes(L, close) {
  const rows = n => Math.max(6, Math.round(L.rows * n / Ltot)), under = close && U.kind === 'gills' ? segFlesh : segEnv;
  const st = revolve(segStem, rows(segStem.L), L.seg, 0), un = revolve(under, rows(segEnv.L) + 4, L.seg, 1, true), tp = revolve(segTop, rows(segTop.L), L.seg, 2);
  smoothSeam(un, false, tp, true);
  return { body: join(st, tp), under: un }; }
// real gill plates under the cap for the close-up view: full gills from the free gap to the rim, short ones (lamellulae) near the rim
function gillPlates() {
  const gr = rng(LB.seed + 7), P = [], C = [], N = [], I = [], uc = hex(U.colourHex), n = U.count, nS = 12;
  for (let g = 0; g < n * 2; g++) {
    const full = g % 2 === 0; if (!full && gr() > (U.shortFrac ?? .9)) continue;
    const phi = (g + (gr() - .5) * .35) / (n * 2) * Math.PI * 2, ra = full ? r0 * 1.02 : Rpx * lerp(.45, .7, gr()), rb = Rm * .985, base = P.length / 3;
    const nx = -Math.sin(phi), nz = Math.cos(phi);
    for (let s = 0; s <= nS; s++) { const r = lerp(ra, rb, s / nS), d = smooth((r - ra) / (Rpx * .05)), ox = atR(env, r, 'ox');
      const yF = atR(flesh, r, 'y') + Rpx * .004, yE = atR(env, r, 'y') + (gr() - .5) * Rpx * .003, yB = lerp(yF, yE, d);
      P.push(...deform({ r, y: yF, ox, seg: 'under' }, phi), ...deform({ r, y: yB, ox, seg: 'under' }, phi));
      for (const k of [.5, 1]) C.push(...uc.map(c => c * k * (.94 + gr() * .12)));
      N.push(nx, 0, nz, nx, 0, nz); }
    for (let s = 0; s < nS; s++) { const a = base + s * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  return { P, C, N, I }; }

// ---------- 5. body texture: project the image onto the mesh ----------
const [Tw, Th] = S.tex.body, col = new Float32Array(Tw * Th * 3), valid = new Uint8Array(Tw * Th), region = [];
// The camera sees about a quarter of the way round. That strip (+-45 deg about the facing direction) is
// repeated 4 times round the mushroom, cross-faded over OV radians at each join so no seam or mirror shows.
// cap.edgeRow: with the camera a little below the cap, the front of the photo shows the underside between the cap's
// front edge and the widest row. Cap-top texels below that edge are mirrored back up onto the cap's own skin.
const edgeY = (row, si) => si === 2 && S.cap.edgeRow && row > S.cap.edgeRow ? S.cap.edgeRow - 3 - (row - S.cap.edgeRow) : row;
const QW = Math.PI / 4, OV = Math.PI / 14, segs3 = [segStem, segEnv, segTop];
for (let ty = 0; ty < Th; ty++) {
  const v = 1 - (ty + .5) / Th, si = v < vOff[1] ? 0 : v < vOff[2] ? 1 : 2, p = at(segs3[si], clamp((v - vOff[si]) / vLen[si], 0, 1));
  region[ty] = segs3[si].name; const spread = S.surfaces[region[ty]]?.spread ?? 1; // <1 keeps away from the grazing edges of the silhouette
  for (let tx = 0; tx < Tw; tx++) {
    const phi = (tx + .5) / Tw * Math.PI * 2, dq = ((phi + QW) % (2 * QW) + 2 * QW) % (2 * QW) - QW;
    const e = QW - Math.abs(dq), wN = e < OV ? .5 * (1 - e / OV) : 0;
    const samp = ang => { const ix = cBase + p.ox + p.r * Math.sin(ang * spread), iy = edgeY(p.row, si), ok = (x, y) => ref.inMask(x, y);
      return ok(ix, iy) && ok(ix + 3, iy) && ok(ix - 3, iy) && ok(ix, iy + 3) && ok(ix, iy - 3) ? ref.px(ix, iy) : null; };
    const sampIn = ang => { for (let f = 1; f > .1; f -= .08) { const c = samp(ang * f); if (c) return c; } return null; };
    let c = sampIn(dq); const cN = wN > 0 ? sampIn(dq - Math.sign(dq) * 2 * QW) : null;
    if (c && cN) c = c.map((x, i) => x * (1 - wN) + cN[i] * wN); else if (!c) c = cN;
    if (!c) continue;
    const o = (ty * Tw + tx) * 3; col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; valid[ty * Tw + tx] = 1; } }
fillColumns(col, valid, Tw, Th);
// Where many strip copies meet (the cap apex, the foot under the stem) they make a star, and the photo only
// grazes that surface. Blend in a flat patch of the photo (a box that faces the camera), laid on from above or
// below and mirror-tiled, colour-matched to the neighbouring rows.
const mir = (v, a, b) => { const L = b - a, t = ((v - a) % (2 * L) + 2 * L) % (2 * L); return a + (t > L ? 2 * L - t : t); };
const rowMean = ty => { const m = [0, 0, 0]; for (let tx = 0; tx < Tw; tx++) for (let c = 0; c < 3; c++) m[c] += col[(ty * Tw + tx) * 3 + c] / Tw; return m; };
function patchEnd(rowsIn, rowsRef, rb, Pb, full) {
  const patch = (X, Z) => ref.px(mir((Pb[0] + Pb[2]) / 2 + X, Pb[0], Pb[2]), mir((Pb[1] + Pb[3]) / 2 + Z, Pb[1], Pb[3]));
  const target = [0, 0, 0]; for (const [ty] of rowsRef) rowMean(ty).forEach((x, k) => target[k] += x / Math.max(1, rowsRef.length));
  const m = [0, 0, 0]; let n = 0; for (let a = 0; a < 64; a++) for (let r = rb * .2; r < rb; r += rb / 8) { const c = patch(r * Math.cos(a / 10.2), r * Math.sin(a / 10.2)); for (let k = 0; k < 3; k++) m[k] += c[k]; n++; }
  const gain = m.map((x, k) => target[k] / (x / n));
  for (const [ty, r] of rowsIn) { const w = full ? 1 : smooth(1 - r / rb) ** .7;
    for (let tx = 0; tx < Tw; tx++) { const phi = (tx + .5) / Tw * Math.PI * 2, c = patch(r * Math.cos(phi), r * Math.sin(phi));
      for (let k = 0; k < 3; k++) { const o = (ty * Tw + tx) * 3 + k; col[o] = lerp(col[o], c[k] * gain[k], w); } } } }
{ const rows = (si, f) => { const o = []; for (let ty = 0; ty < Th; ty++) { const v = 1 - (ty + .5) / Th, s = v < vOff[1] ? 0 : v < vOff[2] ? 1 : 2; if (s !== si) continue;
    const p = at(segs3[si], clamp((v - vOff[si]) / vLen[si], 0, 1)); if (f(p)) o.push([ty, p.r]); } return o; };
  if (S.apex?.patch) { const rb = Rpx * (S.apex.blend ?? .3); patchEnd(rows(2, p => p.r < rb), rows(2, p => p.r >= rb), rb, S.apex.patch); }
  if (S.foot?.patch) { const hb = half(R.base); patchEnd(rows(0, p => p.y < 0), rows(0, p => p.y >= 0 && p.y < hb * .4), hb * 1.05, S.foot.patch, true); } }
const bodyTex = finishTexture(col, Tw, Th, region, S.surfaces, S.grade);
// ring.colour: the ring often sits in the cap's shadow in the image (grey-blue). Recolour its albedo by hand,
// keeping the image's light/dark detail. Done after de-lighting, which would pull it back to the stem's tone.
if (S.ring?.colour) { const A = bodyTex.albedo, tc = S.ring.colour.match(/[0-9a-f]{2}/gi).map(h => parseInt(h, 16)), rowsR = [];
  for (let ty = 0; ty < Th; ty++) { const v = 1 - (ty + .5) / Th; if (v >= vOff[1]) continue; const p = at(segStem, clamp(v / vLen[0], 0, 1)); if (p.ringW > 0) rowsR.push([ty, smooth(clamp(p.ringW * 4, 0, 1))]); }
  const L = i => .2126 * A[i * 3] + .7152 * A[i * 3 + 1] + .0722 * A[i * 3 + 2]; let m = 0, n = 0;
  for (const [ty] of rowsR) for (let tx = 0; tx < Tw; tx++) { m += L(ty * Tw + tx); n++; } m /= Math.max(1, n);
  for (const [ty, w] of rowsR) for (let tx = 0; tx < Tw; tx++) { const i = ty * Tw + tx, k = clamp(L(i) / m, .7, 1.12);
    for (let c = 0; c < 3; c++) A[i * 3 + c] = clamp(Math.round(lerp(A[i * 3 + c], tc[c] * k, w)), 0, 255); } }

// ---------- 6. underside texture (planar, procedural): gills or pores in the colour sampled from the image ----------
// under.colour (an sRGB hex albedo) overrides the colour sampled from under.sample, e.g. when the photo's underside is in shadow
const gainU = S.grade?.gain ?? 1;
if (typeof U.colour === 'string') { U.colourHex = U.colour; U.colour = hex(U.colourHex).map(l => 255 * Math.pow(Math.min(1, l / gainU), 1 / 2.2)); }
else { U.colour = sampleBox(ref, U.sample); U.colourHex = '#' + U.colour.map(c => toSrgb8(toLin(c) * gainU).toString(16).padStart(2, '0')).join(''); }
const Tu = S.tex.under, hgt = new Float32Array(Tu * Tu), tone = new Float32Array(Tu * Tu), ur = rng(LB.seed + 31);
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263 + LB.seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ns = Tu / 1024, noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi); return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), fx), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), fx), fy); };
for (let y = 0; y < Tu; y++) for (let x = 0; x < Tu; x++) {
  const X = ((x + .5) / Tu - .5) * 2 * Ru, Z = ((y + .5) / Tu - .5) * 2 * Ru, r = Math.hypot(X, Z), a = Math.atan2(Z, X), i = y * Tu + x;
  const mott = (noise(x / (40 * ns), y / (40 * ns)) - .5) * .08 + (noise(x / (9 * ns), y / (9 * ns)) - .5) * .04;
  if (U.kind === 'gills') {
    const f = (a / (2 * Math.PI) + 1) * U.count, d1 = Math.abs(f - Math.round(f)), d2 = Math.abs(f + .5 - Math.round(f + .5));
    const g1 = smooth(1 - d1 / .3), g2 = r > Rpx * .55 ? smooth(1 - d2 / .3) * smooth((r - Rpx * .55) / (Rpx * .08)) : 0, g = Math.max(g1, g2) * smooth((r - r0) / (Rpx * .04));
    hgt[i] = g; tone[i] = (.66 + .34 * g) * (r < r0 ? .82 : 1) + mott;
  } else { // pores: jittered cells, a dark round pit in each
    const cs = U.cellPx, cx = Math.floor(x / cs), cy = Math.floor(y / cs); let dmin = 1e9, pr = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const gx = cx + ox, gy = cy + oy, jx = (gx + .5 + (hash(gx, gy) - .5) * .7) * cs, jy = (gy + .5 + (hash(gy, gx + 99) - .5) * .7) * cs;
      const dd = Math.hypot(x - jx, y - jy); if (dd < dmin) { dmin = dd; pr = cs * (U.poreFrac ?? .3) * (.75 + .5 * hash(gx + 7, gy + 3)); } }
    const pit = smooth(1 - dmin / pr);
    hgt[i] = -pit; tone[i] = 1 - (U.pitDark ?? .4) * pit + mott - .12 * smooth(1 - (r - rStem) / (Rpx * .15)); }
}
const uAlb = Buffer.alloc(Tu * Tu * 3), uNor = Buffer.alloc(Tu * Tu * 3), pitTint = U.pitTint ? hex(U.pitTint) : null;
for (let y = 0; y < Tu; y++) for (let x = 0; x < Tu; x++) { const i = y * Tu + x;
  for (let k = 0; k < 3; k++) { let l = toLin(U.colour[k]) * (S.grade?.gain ?? 1) * tone[i]; if (pitTint && hgt[i] < 0) l = lerp(l, pitTint[k] * tone[i], -hgt[i] * .5); uAlb[i * 3 + k] = toSrgb8(l); }
  const hh = (xx, yy) => hgt[clamp(yy, 0, Tu - 1) * Tu + clamp(xx, 0, Tu - 1)], s = U.normal ?? 1.5;
  let nx = -(hh(x + 1, y) - hh(x - 1, y)) * s, ny = (hh(x, y + 1) - hh(x, y - 1)) * s, nz = 1; const l = Math.hypot(nx, ny, nz);
  uNor[i * 3] = Math.round((nx / l * .5 + .5) * 255); uNor[i * 3 + 1] = Math.round((ny / l * .5 + .5) * 255); uNor[i * 3 + 2] = Math.round((nz / l * .5 + .5) * 255); }

const raw = (w, h) => ({ raw: { width: w, height: h, channels: 3 } });
const webp = (b, w, h, q) => sharp(b, raw(w, h)).webp({ quality: q }).toBuffer();
const [bodyA, bodyN, undA, undN] = await Promise.all([webp(bodyTex.albedo, Tw, Th, 86), webp(bodyTex.nor, Tw, Th, 90), webp(uAlb, Tu, Tu, 86), webp(uNor, Tu, Tu, 90)]);
await Promise.all([sharp(bodyTex.albedo, raw(Tw, Th)).png().toFile(path.join(DBG, 'albedo.png')), sharp(bodyTex.nor, raw(Tw, Th)).png().toFile(path.join(DBG, 'normal.png')),
  sharp(uAlb, raw(Tu, Tu)).png().toFile(path.join(DBG, 'under_albedo.png')), sharp(uNor, raw(Tu, Tu)).png().toFile(path.join(DBG, 'under_normal.png'))]);

// ---------- 7. soil clump ----------
let sw = 0, scx = 0, sn = 0; for (let y = R.base; y <= R.soilBottom; y++) if (ref.left[y] >= 0) { sw = Math.max(sw, (ref.right[y] - ref.left[y]) / 2); scx += (ref.right[y] + ref.left[y]) / 2; sn++; }
const soil = soilMesh({ rx: sw * S.base.soil, ry: (R.soilBottom - R.base) * .5 * (S.base.height ?? 1), cx: (scx / Math.max(1, sn) - cBase) * .5, seed: LB.seed + 99, roots: S.base.roots, soilColour: S.base.soilColour, rootColour: S.base.rootColour });

// ---------- 8. GLB ----------
await MeshoptEncoder.ready;
const k = S.size.capRadiusM / Rpx, doc = new Document(), buf = doc.createBuffer();
doc.createExtension(EXTTextureWebP).setRequired(true);
const scene = doc.createScene(S.id), M = S.material || {};
const tex = (name, img) => doc.createTexture(name).setImage(img).setMimeType('image/webp');
const bodyMat = doc.createMaterial('body').setBaseColorTexture(tex('albedo', bodyA)).setNormalTexture(tex('normal', bodyN)).setRoughnessFactor(M.roughness ?? .75).setMetallicFactor(0);
const underMat = doc.createMaterial('under').setBaseColorTexture(tex('under_albedo', undA)).setNormalTexture(tex('under_normal', undN)).setRoughnessFactor(M.underRoughness ?? .85).setMetallicFactor(0);
const gillMat = doc.createMaterial('gills').setRoughnessFactor(M.underRoughness ?? .85).setMetallicFactor(0).setDoubleSided(true);
const soilMat = doc.createMaterial('soil').setRoughnessFactor(1).setMetallicFactor(0);
const acc = (arr, type, Ctor = Float32Array) => doc.createAccessor().setType(type).setArray(new Ctor(arr)).setBuffer(buf);
const scaled = P => P.map(v => v * k);
const prim = (m, mat, extra) => { const p = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc(scaled(m.P), 'VEC3')).setAttribute('NORMAL', acc(m.N, 'VEC3'));
  if (m.UV) p.setAttribute('TEXCOORD_0', acc(m.UV, 'VEC2')); if (m.C) p.setAttribute('COLOR_0', acc(m.C, 'VEC3'));
  return p.setIndices(acc(m.I, 'SCALAR', m.P.length / 3 > 65535 ? Uint32Array : Uint16Array)); };
const tris = [];
S.lods.forEach((L, i) => {
  const close = i === 0, b = bodyMeshes(L, close), mesh = doc.createMesh('lod' + i);
  mesh.addPrimitive(prim(b.body, bodyMat)).addPrimitive(prim(b.under, underMat)); let t = (b.body.I.length + b.under.I.length) / 3;
  if (close && U.kind === 'gills') { const g = gillPlates(); mesh.addPrimitive(prim(g, gillMat)); t += g.I.length / 3; }
  mesh.addPrimitive(prim(soil, soilMat)); t += soil.I.length / 3;
  scene.addChild(doc.createNode('lod' + i).setMesh(mesh)); tris.push(t); });
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const file = `assets/models/sp_${S.id}.glb`, outFile = path.join(ROOT, 'game', file); await io.write(outFile, doc);
console.log(`wrote ${path.relative(ROOT, outFile)}: ${Math.round(fs.statSync(outFile).size / 1024)} KB, triangles per LOD ${tris.join(' / ')}, size ${(Y(R.capTop) * k * 100).toFixed(1)} cm tall`);

// ---------- 9. debug overlay (outline, key rows, profile), provenance, credits ----------
const ov = Buffer.from(ref.IMG), W = ref.W, H = ref.H;
const dot = (x, y, c) => { x = Math.round(x); y = Math.round(y); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const xx = x + a, yy = y + b; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = (yy * W + xx) * 3; ov[i] = c[0]; ov[i + 1] = c[1]; ov[i + 2] = c[2]; } };
for (let y = 0; y < H; y++) if (ref.left[y] >= 0) { dot(ref.left[y], y, [0, 255, 255]); dot(ref.right[y], y, [0, 255, 255]); }
const keyRows = [[R.capTop, [255, 0, 0]], [rim, [255, 0, 0]], [margin, [255, 90, 90]], [R.stemTop, [255, 160, 0]], [R.base, [0, 0, 255]], [R.soilBottom, [0, 0, 255]], ...(S.ring ? S.ring.rows.map(r => [r, [0, 200, 0]]) : [])];
for (const [row, c] of keyRows) for (let x = 0; x < W; x += 4) dot(x, row, c);
for (const [pts, c] of [[stem, [255, 0, 255]], [env, [255, 255, 0]], [flesh, [255, 128, 0]], [top, [255, 0, 255]]]) for (const p of pts) { const yy = R.base - p.y; dot(cBase + p.ox + p.r, yy, c); dot(cBase + p.ox - p.r, yy, c); }
if (U.sample) for (let x = U.sample[0]; x <= U.sample[2]; x++) { dot(x, U.sample[1], [0, 255, 0]); dot(x, U.sample[3], [0, 255, 0]); }
await sharp(ov, raw(W, H)).png().toFile(path.join(DBG, 'overlay.png'));
fs.writeFileSync(path.join(DBG, 'provenance.json'), JSON.stringify({ id: S.id, file, source: S.source, method: 'pipeline/refmodel-cap.mjs', spec: path.relative(ROOT, specPath) }, null, 1));
updateCredits(ROOT, S, file, `3D model and textures built from the reference image by pipeline/refmodel-cap.mjs (${tris.join(' / ')} triangles, WebP textures; ${U.kind} underside drawn procedurally)`);
