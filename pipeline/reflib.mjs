// Shared helpers for the reference-image model builders (refmodel-cap.mjs; refmodel.mjs keeps its own copy for now).
// Image + mask loading, silhouette reading, texture filtering (de-light, grade, normal map), soil clump, credits.
import fs from 'node:fs'; import path from 'node:path';
import sharp from 'sharp';

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
export const hex = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)); // sRGB -> linear (glTF vertex colours are linear)
export const toLin = c => Math.pow(clamp(c, 0, 255) / 255, 2.2), toSrgb8 = l => clamp(Math.round(Math.pow(Math.max(0, l), 1 / 2.2) * 255), 0, 255);

// Load the reference image. The mask comes from the alpha channel when the image is a cut-out,
// otherwise from colour: saturated or very dark pixels count as mushroom (plain grey/white background).
export async function loadRef(file, M = {}) {
  const meta = await sharp(file).metadata();
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, IMG = Buffer.alloc(W * H * 3); let mask = new Uint8Array(W * H);
  const useAlpha = meta.hasAlpha && !M.ignoreAlpha;
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
    IMG[i * 3] = r; IMG[i * 3 + 1] = g; IMG[i * 3 + 2] = b;
    if (useAlpha) mask[i] = a >= (M.alphaMin ?? 128) ? 1 : 0;
    else if (M.white) mask[i] = Math.min(r, g, b) >= M.white && Math.max(r, g, b) - Math.min(r, g, b) <= 12 ? 0 : 1; // near-white = background candidate
    else { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); mask[i] = ((mx - mn) / (mx + 1) > M.satMin || mx < M.darkMax) ? 1 : 0; } }
  if (!useAlpha && M.white) { // plain white background (AI cut-outs on white): flood the near-white pixels from the border;
    // near-white pixels that are not connected to it (highlights on a white cap) stay mushroom
    const bg = new Uint8Array(W * H), q = new Int32Array(W * H); let h = 0, t = 0;
    const push = p => { if (!mask[p] && !bg[p]) { bg[p] = 1; q[t++] = p; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (h < t) { const p = q[h++], x = p % W; if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W); }
    for (let i = 0; i < W * H; i++) mask[i] = bg[i] ? 0 : 1;
    if (M.erode) for (let k = 0; k < M.erode; k++) { const m2 = mask.slice(); // trim the bright JPEG halo round the outline
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (m2[i] && (!m2[i - 1] || !m2[i + 1] || !m2[i - W] || !m2[i + W])) mask[i] = 0; } } }
  { // keep the largest connected piece
    const lab = new Int32Array(W * H), q = new Int32Array(W * H); let best = 0, bestN = 0, L = 0;
    for (let s = 0; s < W * H; s++) { if (!mask[s] || lab[s]) continue; L++; let h = 0, t = 0; q[t++] = s; lab[s] = L;
      while (h < t) { const p = q[h++], x = p % W; for (const n of [p - 1, p + 1, p - W, p + W]) {
        if (n < 0 || n >= W * H || (n === p - 1 && x === 0) || (n === p + 1 && x === W - 1) || !mask[n] || lab[n]) continue; lab[n] = L; q[t++] = n; } }
      if (t > bestN) { bestN = t; best = L; } }
    for (let i = 0; i < W * H; i++) mask[i] = lab[i] === best ? 1 : 0; }
  const left = new Float32Array(H).fill(-1), right = new Float32Array(H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (left[y] < 0) left[y] = x; right[y] = x; }
  for (let y = 0; y < H; y++) { let last = -1; // close small holes along rows
    for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (last >= 0 && x - last > 1 && x - last < 8) for (let k = last + 1; k < x; k++) mask[y * W + k] = 1; last = x; } }
  const px = (x, y) => { // bilinear RGB 0..255
    x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001);
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = [0, 0, 0];
    for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
      const i = ((y0 + dy) * W + x0 + dx) * 3; o[0] += IMG[i] * w; o[1] += IMG[i + 1] * w; o[2] += IMG[i + 2] * w; }
    return o; };
  const inMask = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1; };
  // median over +-k rows: robust half-width and mid-point of the silhouette at a (fractional) row
  const med = (f, y, k) => { const v = []; y = Math.round(y); for (let d = -k; d <= k; d++) if (y + d >= 0 && y + d < H && left[y + d] >= 0) v.push(f(y + d)); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0; };
  const half = (y, k = 4) => med(t => (right[t] - left[t]) / 2, y, k), cen = (y, k = 4) => med(t => (right[t] + left[t]) / 2, y, k);
  return { W, H, IMG, mask, px, inMask, left, right, half, cen, useAlpha };
}

// median colour of the masked pixels in a box [x0,y0,x1,y1]
export function sampleBox(ref, [x0, y0, x1, y1]) {
  const ch = [[], [], []];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ref.inMask(x, y)) { const c = ref.px(x, y); for (let k = 0; k < 3; k++) ch[k].push(c[k]); }
  if (!ch[0].length) throw new Error(`sample box ${[x0, y0, x1, y1]} has no mushroom pixels`);
  return ch.map(a => { a.sort((p, q) => p - q); return a[a.length >> 1]; }); }

export function normals(P, I, ring) {
  const N = new Float32Array(P.length);
  for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]].map(i => i * 3);
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; } }
  if (ring) for (let i = 0; i < P.length / 3; i += ring) { const a = i * 3, b = (i + ring - 1) * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return Array.from(N); }

// 3x box blur on a Tw x Th float image: wraps in x (round the mushroom), clamps in y
export function blur(src, Tw, Th, rad) {
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let it = 0; it < 3; it++) {
    for (let y = 0; y < Th; y++) { let s = 0; for (let k = -rad; k <= rad; k++) s += a[y * Tw + ((k % Tw) + Tw) % Tw];
      for (let x = 0; x < Tw; x++) { b[y * Tw + x] = s / (2 * rad + 1); s += a[y * Tw + (x + rad + 1) % Tw] - a[y * Tw + (x - rad + Tw) % Tw]; } }
    for (let x = 0; x < Tw; x++) { let s = 0; for (let k = -rad; k <= rad; k++) s += b[clamp(k, 0, Th - 1) * Tw + x];
      for (let y = 0; y < Th; y++) { a[y * Tw + x] = s / (2 * rad + 1); s += b[clamp(y + rad + 1, 0, Th - 1) * Tw + x] - b[clamp(y - rad, 0, Th - 1) * Tw + x]; } } }
  return a; }

// fill texels nothing was projected onto from the nearest valid texel in the same column
export function fillColumns(col, valid, Tw, Th) {
  for (let tx = 0; tx < Tw; tx++) {
    const src = new Int32Array(Th).fill(-1), dist = new Int32Array(Th).fill(1e9);
    for (let pass = 0; pass < 2; pass++) { let last = -1;
      for (let k = 0; k < Th; k++) { const ty = pass ? Th - 1 - k : k; if (valid[ty * Tw + tx]) last = ty;
        if (last >= 0 && Math.abs(last - ty) < dist[ty]) { dist[ty] = Math.abs(last - ty); src[ty] = last; } } }
    for (let ty = 0; ty < Th; ty++) if (!valid[ty * Tw + tx] && src[ty] >= 0) { const i = ty * Tw + tx, j = src[ty] * Tw + tx; for (let c = 0; c < 3; c++) col[i * 3 + c] = col[j * 3 + c]; } } }

// Photo colour -> game albedo + tangent-space normal map.
// region[y] names the surface each texture row belongs to; surf[name] = { delight, flatten, normal }.
// De-light divides out the photo's soft shading (the game's lights shade the model); flatten pulls
// furrow shadows part-way to the local mean; the grade scales to an albedo in linear light and restores saturation.
export function finishTexture(col, Tw, Th, region, surf, grade = {}) {
  const N = Tw * Th, lum = new Float32Array(N);
  for (let i = 0; i < N; i++) lum[i] = .2126 * col[i * 3] + .7152 * col[i * 3 + 1] + .0722 * col[i * 3 + 2];
  const shade = blur(lum, Tw, Th, Math.round(Tw * .02)), fine = blur(lum, Tw, Th, 1), detail = blur(lum, Tw, Th, Math.max(1, Math.round(Tw * .006)));
  const mean = {}, cnt = {};
  for (let y = 0; y < Th; y++) for (let x = 0; x < Tw; x++) { const k = region[y]; mean[k] = (mean[k] || 0) + lum[y * Tw + x]; cnt[k] = (cnt[k] || 0) + 1; }
  for (const k in mean) mean[k] /= cnt[k];
  const GR = { gain: 1, sat: 1, ...grade }, albedo = Buffer.alloc(N * 3), nor = Buffer.alloc(N * 3);
  const h = (xx, yy) => { const i = clamp(yy, 0, Th - 1) * Tw + (xx + Tw) % Tw; return fine[i] - detail[i]; };
  for (let y = 0; y < Th; y++) { const sf = surf[region[y]] || { delight: 0, normal: 0 };
    for (let x = 0; x < Tw; x++) { const i = y * Tw + x, g = Math.pow(mean[region[y]] / Math.max(8, shade[i]), sf.delight || 0);
      const f = (sf.flatten || 0) * (detail[i] / Math.max(8, fine[i]) - 1);
      const lin = [0, 1, 2].map(k => toLin(col[i * 3 + k] * g * (1 + f)) * GR.gain), Y = .2126 * lin[0] + .7152 * lin[1] + .0722 * lin[2];
      for (let k = 0; k < 3; k++) albedo[i * 3 + k] = toSrgb8(Y + (lin[k] - Y) * GR.sat);
      const dx = (h(x + 1, y) - h(x - 1, y)) / 255 * (sf.normal || 0) * 6, dy = (h(x, y + 1) - h(x, y - 1)) / 255 * (sf.normal || 0) * 6;
      let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      nor[i * 3] = Math.round((nx * .5 + .5) * 255); nor[i * 3 + 1] = Math.round((ny * .5 + .5) * 255); nor[i * 3 + 2] = Math.round((nz * .5 + .5) * 255); } }
  return { albedo, nor }; }

// A soil clump with thin roots, in image pixels (y up, 0 = where the stem enters the soil), vertex coloured.
// o = { rx, ry, cx, seed, roots, soilColour, rootColour }
export function soilMesh(o) {
  const rr = rng(o.seed), P = [], Cc = [], I = [], { rx, ry } = o, cy = -ry * .7, sc = hex(o.soilColour), rc = hex(o.rootColour);
  const ring = 18, lat = 9;
  for (let i = 0; i <= lat; i++) { const th = i / lat * Math.PI; for (let j = 0; j <= ring; j++) { const ph = j / ring * Math.PI * 2;
    const bump = 1 + (rr() - .5) * .35; P.push(Math.sin(th) * Math.cos(ph) * rx * bump + o.cx, Math.cos(th) * ry * bump + cy, Math.sin(th) * Math.sin(ph) * rx * bump);
    const k = .75 + rr() * .5, speck = rr() < .08 ? 1.9 : 1; Cc.push(...sc.map(c => Math.min(1, c * k * speck))); } }
  for (let i = 0; i < lat; i++) for (let j = 0; j < ring; j++) { const a = i * (ring + 1) + j, b = a + ring + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let k = 0; k < o.roots; k++) {
    const an = rr() * 6.283, el = -.2 - rr() * .9, len = rx * (.9 + rr() * 1.1), sides = 4, segs = 5, base = P.length / 3;
    let x = Math.cos(an) * rx * .8 + o.cx, y = cy + el * ry * .6, z = Math.sin(an) * rx * .8, dx = Math.cos(an), dy = el * .6, dz = Math.sin(an);
    for (let s = 0; s <= segs; s++) { const rad = lerp(rx * .045, rx * .008, s / segs);
      const l = Math.hypot(dx, dy, dz), ux = dx / l, uy = dy / l, uz = dz / l, ax = -uz, az = ux, al = Math.hypot(ax, az) || 1;
      for (let q = 0; q < sides; q++) { const a = q / sides * 6.283, ca = Math.cos(a), sa = Math.sin(a);
        P.push(x + ax / al * ca * rad, y + sa * rad, z + az / al * ca * rad); Cc.push(...rc.map(c => c * (.8 + rr() * .4))); }
      const st = len / segs; x += ux * st; y += uy * st; z += uz * st; dx += (rr() - .5) * .8; dy += (rr() - .5) * .5 - .15; dz += (rr() - .5) * .8; }
    for (let s = 0; s < segs; s++) for (let q = 0; q < sides; q++) { const a = base + s * sides + q, b = base + s * sides + (q + 1) % sides; I.push(a, a + sides, b, b, a + sides, b + sides); } }
  return { P, I, C: Cc, N: normals(P, I, 0) }; }

// replace this model's entry in game/assets/credits.json (the in-game Credits list)
export function updateCredits(ROOT, S, file, edits) {
  const f = path.join(ROOT, 'game/assets/credits.json'), list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  const src = S.source;
  const entry = { name: S.credit?.name || `${S.id} model`, source: src.kind === 'ai-generated' ? `Reference image made with ${src.tool}` : (src.page || src.tool || 'own photo'),
    licence: S.credit?.licence || 'Project asset', authors: [src.by].filter(Boolean), file, edits };
  const i = list.findIndex(c => c.file === file); if (i >= 0) list[i] = entry; else list.push(entry);
  fs.writeFileSync(f, JSON.stringify(list, null, 1)); }
