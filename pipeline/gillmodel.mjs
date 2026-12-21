// Build a game-ready model of a gilled mushroom (cap + gills + stem + ring + bulb) from a measured spec.
//   node gillmodel.mjs refmodels/<id>.json
// For species whose reference photos cannot be segmented or reused (busy background, unknown licence):
// the proportions and colours are measured from the photos by hand and written into the spec, and every
// texture is procedural, so no photo pixels end up in the model. First species: the parasol.
// Writes game/assets/models/sp_<id>.glb (lod0 with real gill plates for the inspect view, lod1 for the
// forest) + debug textures in pipeline/raw/refmodels/<id>/. See PIPELINE.md.
import fs from 'node:fs'; import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const specPath = path.resolve(process.argv[2]);
const S = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'game/assets/models'), DBG = path.join(ROOT, 'pipeline/raw/refmodels', S.id);
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DBG, { recursive: true });

// ---------- helpers ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const hash = (i, j, s = 0) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const srgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); // 0..255
const lin = h => srgb(h).map(c => Math.pow(c / 255, 2.2)); // vertex colours are linear
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
// value noise, periodic in x with period px cells (px = 0: not periodic)
function vnoise(x, y, seed, px = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const w = i => px ? ((i % px) + px) % px : i;
  const a = hash(w(xi), yi, seed), b = hash(w(xi + 1), yi, seed), c = hash(w(xi), yi + 1, seed), d = hash(w(xi + 1), yi + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy); }
const fbm = (x, y, seed, px = 0, oct = 4) => { let s = 0, a = .5, n = 0; for (let o = 0; o < oct; o++) { s += a * vnoise(x, y, seed + o * 17, px); n += a; x *= 2; y *= 2; px *= 2; a *= .5; } return s / n; };

const P = S.palette, Z = S.size, C = S.cap, G = S.gills, RG = S.ring, R = Z.capR;

// ---------- shape functions (metres, y up, stem base at soil level y = 0) ----------
const bend = y => Z.bend * Math.sin(Math.PI / 2 * clamp(y / Z.stemH, 0, 1.2)) ; // lateral lean of the stem
function stemR(y) {
  if (y < 0) return Z.bulbR * lerp(.95, .7, clamp(-y / .008, 0, 1));
  const t = y / Z.bulbH, taper = lerp(Z.stemRBottom, Z.stemRTop, y / Z.stemH);
  let r = lerp(Z.bulbR, taper, sstep(.05, 1, t)); // bulbous base
  r *= 1 + .35 * sstep(.93, 1.0, y / Z.stemH);    // flares into the cap
  return r; }
const sOf = r => r / R;
const under = s => Z.stemH + R * (C.underRise * Math.pow(s, 1.25) - C.rimCurl * Math.pow(sstep(.72, 1, s), 2)); // gill-bearing surface
const umbo = s => R * C.umboH * Math.exp(-Math.pow(s / C.umboR, 2) * 1.6);
const thick = s => R * (C.thickRim + (C.thickCentre - C.thickRim) * (1 - Math.pow(s, C.thickPow)));
const top = s => under(s) + thick(s) + umbo(s);
const stemTopR = Z.stemRTop * 1.35, sFree = sOf(stemTopR) + G.free;

// cap waves: seeded, grow toward the rim; the same function bends cap top, underside and gills so they stay joined
const WV = C.waves, wr = rng(WV.seed), wph = WV.counts.map(() => [wr() * TAU, wr() * TAU]);
const wave = (phi, k) => WV.counts.reduce((a, n, i) => a + Math.sin(n * phi + wph[i][k]) / (1 + i * .7), 0) / 1.8;
const fringe = phi => (vnoise(phi / TAU * 180, 0, 91, 180) - .5) * 2; // ragged margin
function capPt(r, y, phi, edge = 0) {
  const s = sOf(r), w = Math.pow(clamp(s, 0, 1), 2.4), cx = bend(Z.stemH);
  const rr = r * (1 + WV.radial * w * wave(phi, 1)) + edge * C.fringe * R * fringe(phi);
  return [cx + rr * Math.cos(phi), y + WV.vertical * R * w * wave(phi, 0), rr * Math.sin(phi)]; }

// ---------- mesh builders ----------
function grid(rows, seg, f) { // rows: list of profile params; f(row, phi, j) -> {p, uv}
  const Pp = [], UV = [], I = [];
  rows.forEach(row => { for (let j = 0; j <= seg; j++) { const o = f(row, j / seg * TAU, j / seg); Pp.push(...o.p); UV.push(...o.uv); } });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  return { P: Pp, UV, I, N: normals(Pp, I, seg + 1) }; }
function normals(Pp, I, ring) {
  const N = new Float32Array(Pp.length);
  for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]].map(i => i * 3);
    const ux = Pp[b] - Pp[a], uy = Pp[b + 1] - Pp[a + 1], uz = Pp[b + 2] - Pp[a + 2], vx = Pp[c] - Pp[a], vy = Pp[c + 1] - Pp[a + 1], vz = Pp[c + 2] - Pp[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; } }
  if (ring) for (let i = 0; i < Pp.length / 3; i += ring) { const a = i * 3, b = (i + ring - 1) * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return Array.from(N); }

// cap top: planar UVs (a top-down picture of the cap), from the margin in to the centre
function capTop(L) {
  const rows = []; for (let i = 0; i <= L.topRows; i++) { const t = i / L.topRows; rows.push(1 - Math.pow(t, .8)); } // denser near the rim
  const m = grid(rows, L.seg, (s, phi) => { const edge = s >= .999 ? 1 : 0, r = Math.max(s, .002) * R, p = capPt(r, top(s), phi, edge);
    const k = .5 / (R * 1.1); return { p, uv: [.5 + (p[0] - bend(Z.stemH)) * k, .5 + p[2] * k] }; });
  return m; }
// underside + rolled margin: u = angle, v = 0 at the stem .. 1 at the top edge of the margin
const UNDER_LIP = .86; // v where the underside ends and the margin begins
function capUnder(L) {
  const rows = [];
  for (let i = 0; i <= L.underRows; i++) { const t = i / L.underRows, s = lerp(sOf(stemTopR * .92), 1, Math.pow(t, .85)); rows.push({ r: s * R, y: under(s) - (i === 0 ? .002 : 0), v: t * UNDER_LIP, e: 0 }); }
  rows.push({ r: R * 1.006, y: under(1) + thick(1) * .45, v: .93, e: 1 }); // margin, ragged
  rows.push({ r: R, y: top(1), v: 1, e: 1 });
  return grid(rows, L.seg, (q, phi, u) => ({ p: capPt(q.r, q.y, phi, q.e), uv: [u, q.v] })); }
// stem: u = angle, v = height (0 = 8 mm below soil, 1 = inside the cap)
const STEM_Y0 = -.008, STEM_Y1 = Z.stemH + R * .05;
const stemV = y => (y - STEM_Y0) / (STEM_Y1 - STEM_Y0);
function stem(L) {
  const rows = []; for (let i = 0; i <= L.stemRows; i++) rows.push(lerp(STEM_Y0, STEM_Y1, i / L.stemRows));
  const m = grid(rows, L.stemSeg, (y, phi, u) => { const r = stemR(y) * (1 + .03 * Math.sin(2 * phi + 1) * (y > 0 ? 1 : 0)); return { p: [bend(y) + r * Math.cos(phi), y, r * Math.sin(phi)], uv: [u, stemV(y)] }; });
  return m; }
// gill plates (lod0 only): thin two-sided blades hanging from the underside, free of the stem
function gills() {
  const Pp = [], Cc = [], I = [], gr = rng(41), cG = lin(P.gill), cE = lin(P.gillEdge), steps = 14;
  const blades = []; const nb = G.full;
  for (let k = 0; k < nb; k++) { const a0 = k / nb * TAU; blades.push({ a: a0, s0: sFree });
    const nBetween = G.between[0] + ((gr() * (G.between[1] - G.between[0] + 1)) | 0);
    for (let j = 1; j <= nBetween; j++) blades.push({ a: a0 + j / (nBetween + 1) * TAU / nb, s0: lerp(.45, .8, gr()) * (j === ((nBetween + 1) >> 1) ? .8 : 1) }); }
  for (const b of blades) {
    const a = b.a + (gr() - .5) * .004, base = Pp.length / 3, shade = .92 + gr() * .1;
    for (let i = 0; i <= steps; i++) { const s = lerp(b.s0, .995, i / steps);
      const d = R * G.depth * sstep(b.s0, b.s0 + .1, s) * (1 - .75 * sstep(.82, 1, s)) * (b.s0 > sFree + .01 ? .85 : 1);
      const yT = under(s) + .0006, pT = capPt(s * R, yT, a), pB = capPt(s * R * .998, yT - d, a);
      Pp.push(...pT, ...pB); Cc.push(...cG.map(c => c * shade * .85), ...mix(cG, cE, .5).map(c => c * shade)); }
    for (let i = 0; i < steps; i++) { const q = base + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  return { P: Pp, C: Cc, I, N: normals(Pp, I, 0) }; }
// ring: thick double collar that hangs loose on the stem (slightly tilted: it slides)
function ring(seg) {
  const y0 = Z.stemH * RG.at, ri = stemR(y0) * 1.12, ro = stemR(y0) * RG.outer, h = RG.height;
  // profile: inner top -> flared upper lip -> double edge -> underside -> inner bottom
  const prof = [[ri, .0], [lerp(ri, ro, .5), .0006], [ro * .97, .0022], [ro, -h * .2], [ro * .98, -h * .42], [ro * 1.01, -h * .62], [ro * .93, -h * .85], [lerp(ri, ro, .5), -h], [ri, -h * .8], [ri, 0]];
  const cols = [P.ringTop, P.ringTop, P.ringTop, P.ringUnder, P.ringEdge, P.ringEdge, P.ringEdge, P.ringUnder, P.ringUnder, P.ringTop].map(lin);
  const tilt = RG.tiltDeg * Math.PI / 180, ct = Math.cos(tilt), st = Math.sin(tilt), rr = rng(77);
  const Pp = [], Cc = [], I = [];
  prof.forEach(([r, y], i) => { for (let j = 0; j <= seg; j++) { const phi = j / seg * TAU, rag = i >= 4 && i <= 6 ? 1 + .05 * (vnoise(phi / TAU * 60, i, 5, 60) - .5) : 1;
    const x = r * rag * Math.cos(phi), z = r * rag * Math.sin(phi), yy = y + (i >= 4 && i <= 6 ? .0015 * Math.sin(phi * 5) : 0);
    Pp.push(bend(y0) + x, y0 + yy * ct - z * st, yy * st + z * ct); const k = .9 + rr() * .15; Cc.push(...cols[i].map(c => Math.min(1, c * k))); } });
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  return { P: Pp, C: Cc, I, N: normals(Pp, I, seg + 1) }; }
// soil clump with a few white mycelium threads (parasols grow in grass, so keep it small)
function soil() {
  const rr = rng(99), Pp = [], Cc = [], I = [], sc = lin(P.soil), rc = lin(P.root), rx = Z.bulbR * 1.7, ry = .009, ring = 16, lat = 7;
  for (let i = 0; i <= lat; i++) { const th = i / lat * Math.PI; for (let j = 0; j <= ring; j++) { const ph = j / ring * TAU, b = 1 + (rr() - .5) * .3;
    Pp.push(Math.sin(th) * Math.cos(ph) * rx * b, Math.cos(th) * ry * b - .006, Math.sin(th) * Math.sin(ph) * rx * b); const k = .75 + rr() * .5; Cc.push(...sc.map(c => c * k)); } }
  for (let i = 0; i < lat; i++) for (let j = 0; j < ring; j++) { const a = i * (ring + 1) + j, b = a + ring + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  for (let k = 0; k < 0; k++) { const an = rr() * TAU, len = rx * (.6 + rr()), base = Pp.length / 3, sides = 3, segs = 4;
    let x = Math.cos(an) * rx * .7, y = -.008, z = Math.sin(an) * rx * .7, dx = Math.cos(an), dy = -.4, dz = Math.sin(an);
    for (let s = 0; s <= segs; s++) { const rad = lerp(.0009, .0002, s / segs), l = Math.hypot(dx, dy, dz);
      for (let q = 0; q < sides; q++) { const a = q / sides * TAU; Pp.push(x + -dz / l * Math.cos(a) * rad, y + Math.sin(a) * rad, z + dx / l * Math.cos(a) * rad); Cc.push(...rc); }
      const st = len / segs; x += dx / l * st; y += dy / l * st; z += dz / l * st; dx += (rr() - .5) * .8; dy -= .2; dz += (rr() - .5) * .8; }
    for (let s = 0; s < segs; s++) for (let q = 0; q < sides; q++) { const a = base + s * sides + q, b = base + s * sides + (q + 1) % sides; I.push(a, a + sides, b, b, a + sides, b + sides); } }
  return { P: Pp, C: Cc, I, N: normals(Pp, I, 0) }; }

// ---------- procedural textures ----------
function normalMap(h, w, hh, strength, wrapU) {
  const out = Buffer.alloc(w * hh * 3), at = (x, y) => h[clamp(y, 0, hh - 1) * w + (wrapU ? (x + w) % w : clamp(x, 0, w - 1))];
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let nx = -(at(x + 1, y) - at(x - 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength, nz = 1; const l = Math.hypot(nx, ny, nz);
    const o = (y * w + x) * 3; out[o] = Math.round((nx / l * .5 + .5) * 255); out[o + 1] = Math.round((ny / l * .5 + .5) * 255); out[o + 2] = Math.round((nz / l * .5 + .5) * 255); }
  return out; }
const put = (buf, o, c) => { buf[o] = clamp(Math.round(c[0]), 0, 255); buf[o + 1] = clamp(Math.round(c[1]), 0, 255); buf[o + 2] = clamp(Math.round(c[2]), 0, 255); };

// Cap top, seen from above. Pale woolly felt with radial fibres; the brown cuticle cracks into scales that are
// large and crowded near the centre, smaller and sparse toward the margin; solid dark-brown umbo.
function texCapTop(T) {
  const SC = S.scales, col = Buffer.alloc(T * T * 3), H = new Float32Array(T * T);
  const felt = srgb(P.felt), wash = srgb(P.feltWash), sc1 = srgb(P.scale), sc2 = srgb(P.scaleDark), um = srgb(P.umbo);
  const scaleAt = (x, y, cell, dens, seed) => { // Voronoi blobs in cap space, stretched along the circles
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell); let cov = 0, ht = 0, tone = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const i = gx + a, j = gy + b;
      const px = (i + hash(i, j, seed)) * cell, py = (j + hash(i, j, seed + 1)) * cell, ps = Math.hypot(px, py);
      if (hash(i, j, seed + 2) > dens(ps)) continue;
      const rb = cell * (.32 + .3 * hash(i, j, seed + 3)), dx = x - px, dy = y - py, nx = ps ? px / ps : 1, ny = ps ? py / ps : 0;
      const dr = dx * nx + dy * ny, dt = -dx * ny + dy * nx;
      const d = Math.hypot(dr / 1.0, dt / 1.75) / rb + (vnoise(x / cell * 6, y / cell * 6, seed + 4) - .5) * .55;
      const c = (1 - sstep(.6, 1, d)) * lerp(.75, 1, hash(i, j, seed + 6)); if (c > cov) { cov = c; ht = c * (.55 + .45 * clamp(.5 + dr / rb * .5, 0, 1)); tone = hash(i, j, seed + 5); } }
    return [cov, ht, tone]; };
  for (let ty = 0; ty < T; ty++) for (let tx = 0; tx < T; tx++) {
    const x = ((tx + .5) / T - .5) * 2.2, y = ((ty + .5) / T - .5) * 2.2, s = Math.hypot(x, y), phi = Math.atan2(y, x);
    // felt: radial fibres (periodic around the circle) + woolly fuzz
    const fib = fbm(phi / TAU * 420, s * 9, 11, 420, 3), fuzz = fbm(x * 90, y * 90, 12, 0, 3);
    let c = felt.map(v => v * (.9 + .12 * fib + .06 * fuzz)), h = .25 * fib + .25 * fuzz;
    c = mix(c, wash, .55 * sstep(.62, .12, s) * (.7 + .3 * fuzz));
    c = mix(c, mix(srgb(P.scale), srgb(P.scaleDark), .3), .85 * sstep(.36, .2, s + .08 * (fuzz - .5)));
    // scales: big ones, then fine flecks
    const dens = SC.densityCentre, dR = SC.densityRim, densF = ps => lerp(dens, dR, sstep(.15, .95, ps));
    let [cov, ht, tone] = scaleAt(x, y, SC.cell, densF, SC.seed);
    if (cov < .5) { const f = scaleAt(x, y, SC.fine, ps => ps > .35 ? SC.fineDensity * (1.2 - ps) : 0, SC.seed + 20); if (f[0] > cov) [cov, ht, tone] = [f[0] * .85, f[1] * .6, f[2]]; }
    const streak = fbm(phi / TAU * 900, s * 40, 15, 900, 2); // scales are torn fibrous flakes, not spots
    const scol = mix(sc1, sc2, tone * .7 + (1 - s) * .25).map(v => v * (.86 + .16 * streak + .06 * fuzz));
    c = mix(c, mix(scol, felt, .25 * (1 - ht)), cov); h += ht * 1.1;
    // umbo: solid brown with fine cracks
    const ue = S.cap.umboR * .78 * (1 + .18 * (vnoise(phi / TAU * 14, 0, 13, 14) - .5)), uc = 1 - sstep(ue * .85, ue, s);
    const crack = sstep(.04, .0, Math.abs(fbm(x * 30, y * 30, 14, 0, 2) - .5));
    c = mix(c, um.map(v => v * (.9 + .15 * fuzz) * (1 + .5 * crack)), uc); h += uc * (.6 - .4 * crack);
    // ragged white margin
    const m = sstep(.96, 1.0, s); c = mix(c, felt.map(v => v * (.97 + .05 * fuzz)), m * .8);
    put(col, (ty * T + tx) * 3, c); H[ty * T + tx] = h; }
  return { col, nor: normalMap(H, T, T, 1.6, false), w: T, h: T }; }
// Underside: cream gills seen edge-on as fine radial lines (lod1; lod0 adds real blades on top), shaded gaps,
// a pale collar around the stem, ragged margin.
function texUnder(W, Hh) {
  const col = Buffer.alloc(W * Hh * 3), H = new Float32Array(W * Hh), g = srgb(P.gill), gap = srgb(P.gillGap), felt = srgb(P.felt), sc = srgb(P.scale);
  const n = G.full * (1 + (G.between[0] + G.between[1]) / 2);
  for (let y = 0; y < Hh; y++) { const v = (y + .5) / Hh, s = lerp(sOf(stemTopR), 1, v / UNDER_LIP);
    for (let x = 0; x < W; x++) { const u = (x + .5) / W;
      const line = Math.abs(Math.sin(Math.PI * u * Math.round(n))) ; let c, h;
      if (v < UNDER_LIP) { const lines = s > sFree ? sstep(.15, .6, line) : 0; c = mix(g, gap, (1 - lines) * .55 * sstep(sFree - .02, sFree + .06, s)); h = lines; }
      else { const t = (v - UNDER_LIP) / (1 - UNDER_LIP), fz = fbm(u * 300, v * 40, 21, 300, 3); c = mix(mix(g, felt, t), sc, .15 * fz).map(q => q * (.92 + .1 * fz)); h = fz; }
      put(col, (y * W + x) * 3, c); H[y * W + x] = h; } }
  return { col, nor: normalMap(H, W, Hh, .8, true), w: W, h: Hh }; }
// Stem: snakeskin. Brown zig-zag bands that break into small scales on a cream ground below the ring;
// smoother brownish zone above it; paler, sparser bands on the bulb.
function texStem(W, Hh) {
  const SP = S.stemPattern, col = Buffer.alloc(W * Hh * 3), H = new Float32Array(W * Hh);
  const gnd = srgb(P.stemGround), b1 = srgb(P.stemBand), b2 = srgb(P.stemBandDark), tp = srgb(P.stemTop), rv = stemV(Z.stemH * RG.at);
  const Nu = SP.aroundCells, circ = TAU * (Z.stemRBottom + Z.stemRTop) / 2, len = STEM_Y1 - STEM_Y0, cellV = circ / Nu / len;
  for (let y = 0; y < Hh; y++) { const v = (y + .5) / Hh, ym = STEM_Y0 + v * len;
    for (let x = 0; x < W; x++) { const u = (x + .5) / W;
      // periodic Voronoi in (u, v): nearest and second-nearest point -> scale patches separated by pale cracks
      const cu = u * Nu, cv = v / cellV, gi = Math.floor(cu), gj = Math.floor(cv); let d1 = 9, d2 = 9, id = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const i = gi + a, j = gj + b, iw = ((i % Nu) + Nu) % Nu;
        const px = i + hash(iw, j, SP.seed), py = j + hash(iw, j, SP.seed + 1), d = Math.hypot((cu - px) * 1.0, (cv - py) * 1.6);
        if (d < d1) { d2 = d1; d1 = d; id = hash(iw, j, SP.seed + 2); } else if (d < d2) d2 = d; }
      const edge = lerp(.35, 1, sstep(.02, .12, d2 - d1)); // 0 on a crack
      const zig = .12 * Math.sin(TAU * (u * 2 + .2)) + .7 * (fbm(u * 6, ym * 90, SP.seed + 3, 6, 3) - .5) + .45 * (id - .5); // each scale sits a bit off the band
      const ph = ym / SP.bandPeriodM + zig, fr = ph - Math.floor(ph), band = sstep(SP.bandFill + .08, SP.bandFill - .08, fr);
      const fz = fbm(u * 64, v * 260, SP.seed + 4, 64, 3);
      let amt = band * edge * (.65 + .35 * id);
      amt *= lerp(.35, 1, sstep(.002, Z.bulbH * 1.2, ym)) * (1 - sstep(Z.stemH * RG.at - .01, Z.stemH * RG.at - .002, ym)); // fade on the bulb and up to the ring
      let c = mix(gnd, mix(b1, b2, id), amt).map(q => q * (.93 + .1 * fz)), h = amt * .9 + fz * .2;
      if (v > rv) { const t = sstep(rv, rv + .02, v), fl = fbm(u * 90, v * 30, SP.seed + 5, 90, 2); c = mix(c, tp.map(q => q * (.92 + .12 * fl)), t); h = lerp(h, fl * .4, t); }
      if (ym < 0) c = mix(c, srgb(P.soil), .5 * sstep(0, -.006, ym));
      put(col, (y * W + x) * 3, c); H[y * W + x] = h; } }
  return { col, nor: normalMap(H, W, Hh, 2.2, true), w: W, h: Hh }; }

console.log(`${S.id}: baking textures...`);
const TX = { capTop: texCapTop(S.tex.capTop), under: texUnder(...S.tex.under), stem: texStem(...S.tex.stem) };
const webp = async (t, which, q) => { const raw = { raw: { width: t.w, height: t.h, channels: 3 } };
  await sharp(t[which], raw).png({ compressionLevel: 3 }).toFile(path.join(DBG, `${which}_${Object.keys(TX).find(k => TX[k] === t)}.png`));
  return sharp(t[which], raw).webp({ quality: q }).toBuffer(); };

// ---------- GLB ----------
await MeshoptEncoder.ready;
const doc = new Document(), buf = doc.createBuffer(); doc.createExtension(EXTTextureWebP).setRequired(true);
const scene = doc.createScene(S.id);
const mat = async (name, t, rough, opts = {}) => { const m = doc.createMaterial(name).setRoughnessFactor(rough).setMetallicFactor(0);
  if (t) m.setBaseColorTexture(doc.createTexture(name + '_col').setImage(await webp(t, 'col', 86)).setMimeType('image/webp'))
    .setNormalTexture(doc.createTexture(name + '_nor').setImage(await webp(t, 'nor', 88)).setMimeType('image/webp'));
  if (opts.double) m.setDoubleSided(true); return m; };
const M = { top: await mat('cap_top', TX.capTop, .86), under: await mat('cap_under', TX.under, .8), stem: await mat('stem', TX.stem, .74),
  gill: await mat('gills', null, .8, { double: true }), ring: await mat('ring', null, .85), soil: await mat('soil', null, 1) };
const acc = (arr, type, Ctor = Float32Array) => doc.createAccessor().setType(type).setArray(new Ctor(arr)).setBuffer(buf);
const prim = (m, material) => { const p = doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc(m.P, 'VEC3')).setAttribute('NORMAL', acc(m.N, 'VEC3')).setIndices(acc(m.I, 'SCALAR', Uint32Array));
  if (m.UV) p.setAttribute('TEXCOORD_0', acc(m.UV, 'VEC2')); if (m.C) p.setAttribute('COLOR_0', acc(m.C, 'VEC3')); return p; };
const soilM = soil(), tris = [];
for (const [i, L] of S.lods.entries()) {
  const parts = [[capTop(L), M.top], [capUnder(L), M.under], [stem(L), M.stem], [ring(i ? 24 : 72), M.ring], [soilM, M.soil]];
  if (L.gills) parts.push([gills(), M.gill]);
  const mesh = doc.createMesh('lod' + i); for (const [m, mt] of parts) mesh.addPrimitive(prim(m, mt));
  scene.addChild(doc.createNode('lod' + i).setMesh(mesh)); tris.push(parts.reduce((a, [m]) => a + m.I.length / 3, 0)); }
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const outFile = path.join(OUT, `sp_${S.id}.glb`); await io.write(outFile, doc);
console.log(`wrote ${path.relative(ROOT, outFile)}: ${Math.round(fs.statSync(outFile).size / 1024)} KB, triangles per LOD ${tris.join(' / ')}`);
fs.writeFileSync(path.join(DBG, 'provenance.json'), JSON.stringify({ id: S.id, file: `assets/models/sp_${S.id}.glb`, source: S.source, method: 'pipeline/gillmodel.mjs', spec: path.relative(ROOT, specPath) }, null, 1));

{ // credits: replace this species' entry in game/assets/credits.json (the in-game Credits list)
  const f = path.join(ROOT, 'game/assets/credits.json'), list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  const file = `assets/models/sp_${S.id}.glb`;
  const entry = { name: S.credit.name, source: 'Shape and colours measured from reference photos; procedural textures', licence: S.credit.licence, authors: [S.source.by],
    file, edits: `Built by pipeline/gillmodel.mjs (${tris.join(' / ')} triangles, procedural WebP textures)` };
  const i = list.findIndex(c => c.file === file); if (i >= 0) list[i] = entry; else list.push(entry);
  fs.writeFileSync(f, JSON.stringify(list, null, 1)); }
