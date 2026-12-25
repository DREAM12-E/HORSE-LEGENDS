/**
 * Fabrique les mondes mythiques à partir des planches existantes :
 *   node scripts/art/build-mythic.mjs      (après extract-art.mjs)
 *
 * - décors : ciel détouré puis repeint (nébuleuse, éclipse, naissance d'étoile),
 *   relief et sol passés dans une nouvelle palette ;
 * - créatures et chevaux : « peaux » galaxie, éclipse et prisme appliquées aux sprites.
 */
import sharp from "sharp";

const W = 480, H = 270;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const ramp = (stops, v) => {
  v = clamp(v);
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops.at(-1)[1];
};
const R = (...list) => list.map(([p, c]) => [p, hex(c)]);
const hash = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s = 0) => noise(x, y, s) * 0.5 + noise(x * 2.1, y * 2.1, s + 1) * 0.27 + noise(x * 4.3, y * 4.3, s + 2) * 0.15 + noise(x * 8.7, y * 8.7, s + 3) * 0.08;
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const hsv = (h, s, v) => { const f = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5) * 255, f(3) * 255, f(1) * 255]; };
/** Paliers tramés : garde le grain pixel art sur les dégradés calculés. */
const step = (v, n, x, y) => Math.floor(v * n + ((x + y) & 1 ? 0.62 : 0.38)) / n;

async function load(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, d: data };
}
const px = (im, x, y) => { const i = (y * im.w + x) * 4; return [im.d[i], im.d[i + 1], im.d[i + 2]]; };

function skyMask(im, tol, force = []) {
  const m = new Uint8Array(W * H), st = [];
  for (let x = 0; x < W; x++) { m[x] = 1; st.push(x); }
  while (st.length) {
    const c = st.pop(), x = c % W, y = (c / W) | 0, p = px(im, x, y);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + a, Y = y + b;
      if (X < 0 || Y < 0 || X >= W || Y >= H || m[Y * W + X]) continue;
      const q = px(im, X, Y);
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < tol) { m[Y * W + X] = 1; st.push(Y * W + X); }
    }
  }
  for (const [x0, y0, x1, y1] of force) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = 1;
  // Les îlots qui ne touchent pas le sol (aurores, fumées, éclairs) rejoignent le ciel.
  const keep = new Uint8Array(W * H), q = [];
  for (let x = 0; x < W; x++) { const i = (H - 1) * W + x; keep[i] = 1; q.push(i); }
  while (q.length) {
    const c = q.pop(), x = c % W, y = (c / W) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, i = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && !m[i] && !keep[i]) { keep[i] = 1; q.push(i); } }
  }
  return keep.map((v) => (v ? 0 : 1));
}

async function scene(name, base, tol, force, sky, land, over) {
  const im = await load(`public/backgrounds/${base}.png`);
  const m = skyMask(im, tol, force);
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sx = W - 1 - x; // Miroir : la composition se distingue du décor d'origine.
      const s = m[y * W + sx];
      let c = s ? sky(x, y) : land(x, y, px(im, sx, y));
      if (over) c = over(x, y, c, s);
      out.set(c.map((v) => clamp(Math.round(v), 0, 255)), (y * W + x) * 3);
    }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png({ palette: true, colours: 230, dither: 0.2, compressionLevel: 9, effort: 10 }).toFile(`public/backgrounds/${name}.png`);
  console.log("decor", name);
}
const star = (x, y, density, s = 9) => { const v = hash(x, y, s); return v > 1 - density ? 0.45 + ((v - 1 + density) / density) * 0.55 : 0; };

/* ------------------------------------------------ Océan d'Astres (Mythique) */
const NEB = R([0, "#070420"], [0.3, "#1a0d52"], [0.5, "#43209a"], [0.66, "#a236c4"], [0.82, "#ff7ed2"], [1, "#ffe6fb"]);
const TEAL = R([0, "#050a2a"], [0.35, "#103a78"], [0.6, "#1fa6c4"], [0.82, "#8ef4e6"], [1, "#fbfffb"]);
const MAG = R([0, "#0b0528"], [0.3, "#3a1478"], [0.55, "#8f38bd"], [0.78, "#ee86dc"], [1, "#fff0fb"]);
await scene("astral", "ice", 30, [], (x, y) => {
  let v = fbm(x / 64 + 3, y / 44, 1) * 1.25 - 0.12 + Math.max(0, 1 - Math.abs(y - 70 - (x - 240) * 0.16) / 60) * 0.26;
  let c = ramp(NEB, step(v, 18, x, y));
  c = mix(c, ramp(TEAL, step(fbm(x / 50 + 40, y / 36, 5) * 1.1, 14, x, y)), clamp((fbm(x / 70, y / 50, 8) - 0.52) * 4));
  // Galaxie spirale.
  const gx = (x - 96) / 1, gy = (y - 44) * 2.1, gr = Math.hypot(gx, gy), ga = Math.atan2(gy, gx);
  if (gr < 62) c = mix(c, [255, 236, 255], step(clamp((1 - gr / 62) * (0.55 + 0.6 * Math.cos(ga * 2 + gr * 0.17))) ** 1.4, 8, x, y) * 0.95);
  const s = star(x, y, 0.012);
  if (s) c = mix(c, [255, 255, 255], s);
  // Planète géante et son anneau.
  const dx = x - 372, dy = y - 58, r = Math.hypot(dx, dy);
  const ry = dy + dx * 0.28, ring = Math.hypot(dx / 74, ry / 15);
  const inRing = ring > 0.76 && ring < 1 && !(ring > 0.87 && ring < 0.9);
  if (r < 40) {
    const lit = clamp(0.62 + (dx * -0.55 + dy * -0.5) / 58 + (fbm(x / 60 + 9, dy / 5 + dx * 0.05, 3) - 0.5) * 0.55);
    c = ramp(R([0, "#1c0a4a"], [0.35, "#6a2bb0"], [0.62, "#ff86b8"], [0.85, "#ffd2a8"], [1, "#fffbe8"]), step(lit, 9, x, y));
  } else if (r < 47) c = mix(c, [255, 170, 230], 0.3 * (1 - (r - 40) / 7));
  if (inRing && (ry > 0 || r >= 40)) c = mix(c, ramp(R([0, "#7be9ff"], [1, "#fff3d6"]), (ring - 0.76) * 4), 0.86);
  return c;
}, (x, y, p) => {
  const l = lum(p), g = clamp((y - 176) / 26);
  const k = clamp((fbm(x / 60, y / 40, 12) - 0.42) * 4);
  let c = mix(ramp(TEAL, l * (1 - g * 0.14)), ramp(MAG, l * (1 - g * 0.14)), k);
  // Plage de verre saphir où se reflètent les étoiles.
  c = mix(c, ramp(R([0, "#06082c"], [0.5, "#2a2f96"], [0.8, "#6f7df0"], [1, "#d6e2ff"]), l * 0.9), 0.62 * g);
  const s = y > 200 ? star(x >> 1, y, 0.02, 21) : 0;
  if (s) c = mix(c, hash(x >> 1, y, 4) > 0.5 ? [255, 190, 245] : [190, 255, 250], s * 0.85);
  return mix(c, p, 0.06);
});

/* -------------------------------------------- Trône de l'Éclipse (Mythique) */
const BLOOD = R([0, "#050107"], [0.22, "#1c0616"], [0.42, "#5a0a2a"], [0.62, "#c0163c"], [0.8, "#ff6a2a"], [0.92, "#ffd35a"], [1, "#fffbe0"]);
const OBS = R([0, "#040208"], [0.2, "#140c22"], [0.4, "#2c1c44"], [0.62, "#5a4078"], [0.85, "#a78cc4"], [1, "#f0e2ff"]);
const cracks = [];
{ let seed = 5; const rn = () => hash(seed++, 3.3, 7);
  for (let i = 0; i < 13; i++) { let a = (i / 13) * 6.283 + rn() * 0.4, x = 240 + Math.cos(a) * 58, y = 66 + Math.sin(a) * 58; for (let s = 0; s < 7; s++) { a += (rn() - 0.5) * 0.9; const L = 14 + rn() * 26, X = x + Math.cos(a) * L, Y = y + Math.sin(a) * L; cracks.push([x, y, X, Y, 1.5 - s * 0.16]); x = X; y = Y; } } }
const crackAt = (x, y) => { let b = 9; for (const [a, c, d, e, w] of cracks) { const vx = d - a, vy = e - c, t = clamp(((x - a) * vx + (y - c) * vy) / (vx * vx + vy * vy)); b = Math.min(b, Math.hypot(x - a - vx * t, y - c - vy * t) / w); } return b; };
await scene("eclipse", "volcano", 24, [[60, 0, 250, 38]], (x, y) => {
  const r = Math.hypot(x - 240, y - 66), a = Math.atan2(y - 66, x - 240);
  let c = ramp(BLOOD, step(clamp(0.44 - r / 520 + (fbm(x / 58, y / 24, 2) - 0.5) * 0.42), 16, x, y));
  const k = crackAt(x, y);
  if (r > 56) { if (k < 0.8) c = [255, 226, 255]; else if (k < 2.6) c = mix(c, [176, 70, 255], 0.75 * (1 - (k - 0.8) / 1.8)); }
  const s = star(x, y, 0.004); if (s) c = mix(c, [255, 200, 190], s);
  const flare = 46 + 17 * fbm(a * 3.2 + 9, 1, 4) + 9 * Math.max(0, Math.sin(a * 7 + 1)) ** 3;
  if (r < flare + 26) c = mix(c, ramp(BLOOD, step(clamp(1.08 - (r - 40) / (flare - 14)), 10, x, y)), clamp(1.3 - (r - 40) / (flare - 12)));
  if (r < 41) c = r > 39.4 ? [255, 246, 214] : mix([4, 1, 8], [40, 8, 34], clamp((r - 26) / 14) * 0.6);
  return c;
}, (x, y, p) => {
  const l = lum(p), hot = clamp((p[0] - p[2] - 60) / 120);
  let c = ramp(OBS, l * 1.75);
  c = mix(c, ramp(BLOOD, clamp(l * 1.25 + 0.2)), hot);
  // Contre-jour de l'éclipse sur le sol poli.
  if (y > 196) { const d = Math.abs(x - 240) / 190; c = mix(c, [255, 90, 60], clamp((1 - d) * 0.2 * (1 - (y - 196) / 90))); }
  return c;
});

/* ----------------------------------------------- Genèse Prismatique (Secret) */
// Teintes de l'opale : du turquoise au rose doré, sans vert franc.
const irid = (x, y, l, s = 0.42) => { const t = 0.5 + 0.5 * Math.sin(x * 0.021 + y * 0.034 + fbm(x / 80, y / 60, 6) * 7); return hsv((0.47 + t * 0.62) % 1, s, l); };
const prisms = [[52, 86, 15, 52, 0.1], [118, 60, 10, 34, -0.16], [184, 96, 8, 26, 0.12], [306, 84, 9, 30, -0.1], [352, 48, 12, 40, 0.18], [432, 92, 17, 58, -0.08], [26, 40, 6, 20, 0.2], [462, 30, 7, 24, -0.2]];
await scene("genese", "celestial", 22, [[112, 14, 206, 104], [212, 8, 294, 92]], (x, y) => {
  const dx = x - 240, dy = y - 92, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  const flow = 0.5 + 0.5 * Math.sin(x / 34 + fbm(x / 60, y / 30, 3) * 9 + y / 16);
  let c = irid(x, y * 1.4, step(0.56 + flow * 0.3, 9, x, y), 0.5);
  c = mix(c, hsv((((a / 6.283) * 2 + 1.1) % 1 + 1) % 1, 0.42, 1), 0.55 * clamp(1 - r / 300) * (Math.sin(a * 18) > 0.1 ? 1 : 0.25));
  c = mix(c, [255, 252, 232], step(clamp(1.15 - r / 74) ** 1.6, 9, x, y));
  if ((Math.abs(dx) < 1.4 && Math.abs(dy) < 60) || (Math.abs(dy) < 1.4 && Math.abs(dx) < 80)) c = mix(c, [255, 255, 255], 0.6 * (1 - r / 90));
  const s = star(x, y, 0.006); if (s) c = mix(c, [255, 255, 255], s);
  return c;
}, (x, y, p) => {
  const l = lum(p) ** 1.7 * 0.93, gold = clamp((p[0] - p[2] - 46) / 90) * clamp((0.86 - l) * 4);
  const pearl = mix(ramp(R([0, "#2c2358"], [0.3, "#7a62b0"], [0.55, "#c9a8e6"], [0.8, "#f6e6fb"], [1, "#ffffff"]), l), irid(x, y, clamp(0.26 + l * 0.8), 0.36), 0.55);
  return mix(pearl, ramp(R([0, "#4a2350"], [0.4, "#c07a3c"], [0.7, "#ffd76a"], [1, "#fffbe0"]), l * 1.1), gold * 0.8);
}, (x, y, c) => {
  // Prismes géants flottants.
  for (const [cx, cy, w, h, lean] of prisms) {
    const v = (y - cy) / h, u = (x - cx - (y - cy) * lean) / w;
    if (Math.abs(v) > 1) continue;
    const half = v < -0.55 ? (v + 1) / 0.45 : v > 0.45 ? (1 - v) / 0.55 : 1;
    if (Math.abs(u) > half) continue;
    const edge = half - Math.abs(u) < 1.3 / w || Math.abs(v) > 0.965;
    const face = u < -0.28 * half ? 0 : u < 0.34 * half ? 1 : 2;
    const f = hsv(((v * 0.34 + face * 0.21 + cx * 0.004) % 1 + 1) % 1, [0.2, 0.36, 0.5][face], [1, 0.97, 0.82][face]);
    return edge ? mix(f, [98, 70, 160], 0.62) : mix(c, f, face === 0 && Math.abs(v + 0.1) < 0.4 && u > -0.5 && u < -0.36 ? 1 : 0.82);
  }
  return c;
});

/* ------------------------------------------------------------------- Peaux */
const SKINS = {
  galaxie: (x, y, c) => {
    const l = lum(c), n = fbm(x / 26, y / 22, 2);
    let o = mix(ramp(MAG, l * 0.92 + 0.02), ramp(TEAL, l * 0.92 + 0.02), clamp((n - 0.46) * 5));
    o = mix(o, ramp(R([0, "#07041e"], [0.5, "#33208a"], [1, "#d9c8ff"]), l), 0.42);
    const s = l > 0.12 && l < 0.7 ? star(x, y, 0.03, 31) : 0;
    return s ? mix(o, [255, 255, 255], s) : o;
  },
  eclipse: (x, y, c) => {
    const l = lum(c), hot = clamp((Math.max(...c) - Math.min(...c) - 70) / 110);
    const vein = Math.abs(fbm(x / 15, y / 13, 4) - 0.5) < 0.017 && l > 0.1 ? 1 : 0;
    const o = mix(ramp(R([0, "#050208"], [0.25, "#1a0d24"], [0.5, "#43264e"], [0.72, "#9a4a5e"], [0.88, "#ffb45a"], [1, "#fff0c0"]), l), ramp(BLOOD, l * 0.9 + 0.22), hot * 0.85);
    return vein ? mix(o, [255, 76, 52], 0.85) : o;
  },
  // Opale : nacre très lisible, reflets d'arc-en-ciel qui glissent le long des formes.
  prisme: (x, y, c, t) => {
    const l = t(lum(c)), hue = ((x * 0.0052 + y * 0.0078 + fbm(x / 34, y / 28, 5) * 0.85 + l * 0.22) % 1 + 1) % 1;
    const pearl = ramp(R([0, "#1f1440"], [0.22, "#4b3486"], [0.45, "#a084cf"], [0.68, "#dcc6f2"], [0.86, "#fbf2ff"], [1, "#ffffff"]), l);
    return mix(pearl, hsv(hue, 0.62, clamp(0.3 + l * 0.86)), 0.52 * clamp(l * 3) * clamp((1.12 - l) * 2.2));
  },
};
const SPRITES = [
  ["enemies", "lynx", "panthere", "galaxie"], ["enemies", "golem", "colosse", "galaxie"], ["enemies", "sylvaroth", "astraeth", "galaxie"],
  ["enemies", "loup", "traqueur", "eclipse"], ["enemies", "destrier", "templier", "eclipse"], ["enemies", "vulkarn", "obscurion", "eclipse"],
  ["enemies", "griffon", "seraphin", "prisme"], ["enemies", "scorpion", "scarabee", "prisme"], ["enemies", "ymirr", "primordia", "prisme"],
  ["horses", "solarius", "andromede", "galaxie"], ["horses", "permafrost", "umbriel", "eclipse"], ["horses", "eclipsion", "genesia", "prisme"],
];
for (const [dir, from, to, skin] of SPRITES) {
  const im = await load(`public/sprites/${dir}/${from}.png`);
  // Contraste étiré : un pelage noir garde tout son modelé une fois changé de matière.
  const ls = []; for (let i = 0; i < im.d.length; i += 4) if (im.d[i + 3]) ls.push(lum([im.d[i], im.d[i + 1], im.d[i + 2]])); ls.sort((a, b) => a - b);
  const lo = ls[Math.floor(ls.length * 0.04)], hi = ls[Math.floor(ls.length * 0.97)], tone = (l) => clamp((l - lo) / (hi - lo)) ** (ls[ls.length >> 1] < 0.3 ? 0.62 : 0.95);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const i = (y * im.w + x) * 4; if (im.d[i + 3]) im.d.set(SKINS[skin](x, y, px(im, x, y), tone).map((v) => clamp(Math.round(v), 0, 255)), i); }
  await sharp(im.d, { raw: { width: im.w, height: im.h, channels: 4 } }).png({ palette: true, colours: 160, dither: 0, compressionLevel: 9, effort: 10 }).toFile(`public/sprites/${dir}/${to}.png`);
}
console.log(SPRITES.length, "sprites");
