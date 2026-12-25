/**
 * Assemble 9 nouveaux méchants en pixel art HD (cellule 200×200, profil droit)
 * par greffe de pièces anatomiques réelles (ailes, dards, bois, flammes, cristaux)
 * et recoloration dédiée à chaque monde :
 *   node scripts/art/build-villains.mjs
 */
import sharp from "sharp";

const S = 200;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const sat = (c) => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;
const hash = (x, y, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s = 0) => noise(x, y, s) * 0.5 + noise(x * 2.1, y * 2.1, s + 1) * 0.28 + noise(x * 4.3, y * 4.3, s + 2) * 0.22;
const hsv = (h, s, v) => {
  const f = (n) => {
    const k = (n + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
};
const R = (...stops) => stops.map(([p, c]) => [p, hex(c)]);
const ramp = (stops, v) => {
  v = clamp(v);
  for (let i = 1; i < stops.length; i++)
    if (v <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops.at(-1)[1];
};

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const cache = new Map();
async function load(file) {
  if (!cache.has(file)) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    cache.set(file, { w: info.width, h: info.height, d: Buffer.from(data) });
  }
  const im = cache.get(file);
  return { w: im.w, h: im.h, d: Buffer.from(im.d) };
}

/** Découpe une région polygonale (ou un rectangle) d'un sprite. */
function cut(im, keep) {
  const out = Buffer.alloc(im.w * im.h * 4);
  for (let y = 0; y < im.h; y++)
    for (let x = 0; x < im.w; x++) {
      const i = (y * im.w + x) * 4;
      if (im.d[i + 3] > 127 && keep(x, y)) im.d.copy(out, i, i, i + 4);
    }
  return { w: im.w, h: im.h, d: out };
}

/** Redimensionne un sprite au plus proche voisin (conserve des pixels nets). */
function resizeNN(im, scale) {
  if (scale === 1) return im;
  const nw = Math.max(1, Math.round(im.w * scale));
  const nh = Math.max(1, Math.round(im.h * scale));
  const out = Buffer.alloc(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(im.h - 1, Math.floor(y / scale));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(im.w - 1, Math.floor(x / scale));
      const si = (sy * im.w + sx) * 4;
      const di = (y * nw + x) * 4;
      out[di] = im.d[si]; out[di + 1] = im.d[si + 1]; out[di + 2] = im.d[si + 2]; out[di + 3] = im.d[si + 3];
    }
  }
  return { w: nw, h: nh, d: out };
}

/** Pose une couche (x, y) sur un canevas 200×200. */
function blit(dst, src, dx = 0, dy = 0, behind = false) {
  for (let y = 0; y < src.h; y++) {
    const Y = y + dy;
    if (Y < 0 || Y >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const X = x + dx;
      if (X < 0 || X >= dst.w) continue;
      const si = (y * src.w + x) * 4;
      if (src.d[si + 3] < 128) continue;
      const di = (Y * dst.w + X) * 4;
      if (behind && dst.d[di + 3] >= 128) continue;
      dst.d[di] = src.d[si]; dst.d[di + 1] = src.d[si + 1]; dst.d[di + 2] = src.d[si + 2]; dst.d[di + 3] = 255;
    }
  }
}

/** Recolore un sprite en préservant son modelé (contraste étiré si pelage sombre). */
function paint(im, fn) {
  const ls = [];
  for (let i = 0; i < im.d.length; i += 4) if (im.d[i + 3] >= 128) ls.push(lum([im.d[i], im.d[i + 1], im.d[i + 2]]));
  ls.sort((a, b) => a - b);
  const lo = ls[Math.floor(ls.length * 0.03)] ?? 0;
  const hi = Math.max(lo + 0.1, ls[Math.floor(ls.length * 0.98)] ?? 1);
  const dark = (ls[ls.length >> 1] ?? 0.5) < 0.28;
  const tone = (l) => clamp((l - lo) / (hi - lo)) ** (dark ? 0.68 : 0.95);
  const out = Buffer.from(im.d);
  for (let y = 0; y < im.h; y++)
    for (let x = 0; x < im.w; x++) {
      const i = (y * im.w + x) * 4;
      if (out[i + 3] < 128) continue;
      const c = [out[i], out[i + 1], out[i + 2]];
      const n = fn(x, y, c, tone(lum(c)));
      out[i] = clamp(Math.round(n[0]), 0, 255);
      out[i + 1] = clamp(Math.round(n[1]), 0, 255);
      out[i + 2] = clamp(Math.round(n[2]), 0, 255);
    }
  return { w: im.w, h: im.h, d: out };
}

/** Supprime les petits îlots isolés après découpe. */
function removeSpecks(im, minSize = 14) {
  const { w, h, d } = im;
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || d[s * 4 + 3] < 128) continue;
    const stack = [s], comp = [];
    seen[s] = 1;
    while (stack.length) {
      const c = stack.pop();
      comp.push(c);
      const cx = c % w, cy = (c / w) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (!seen[n] && d[n * 4 + 3] >= 128) { seen[n] = 1; stack.push(n); }
        }
    }
    if (comp.length < minSize) for (const c of comp) d[c * 4 + 3] = 0;
  }
}

/** Garde le contour extérieur net de 1 px après assemblage. */
function cleanOutline(im) {
  removeSpecks(im, 14);
  const { w, h, d } = im;
  const src = Buffer.from(d);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] >= 128) continue;
      const touch = src[i - 4 + 3] >= 128 || src[i + 4 + 3] >= 128 || src[i - w * 4 + 3] >= 128 || src[i + w * 4 + 3] >= 128;
      if (touch) { d[i] = 24; d[i + 1] = 14; d[i + 2] = 44; d[i + 3] = 255; }
    }
}

/** Recentre horizontalement et aligne les pieds sur `baseline` (par défaut 174). */
function frameCanvas(im, baseline = 174) {
  let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1;
  for (let y = 0; y < im.h; y++)
    for (let x = 0; x < im.w; x++)
      if (im.d[(y * im.w + x) * 4 + 3] >= 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  const dx = Math.round(S / 2 - (x0 + x1) / 2);
  let dy = baseline - y1;
  if (y0 + dy < 6) dy = 6 - y0;
  blit(out, im, dx, dy);
  return out;
}

/** Palettes de recoloration riches (6 à 7 tons décalés en teinte). */
const PAL = {
  storm: R([0, "#0b0820"], [0.2, "#1c1f4d"], [0.42, "#354488"], [0.64, "#5d7ac4"], [0.84, "#a6c8f5"], [1, "#fff6c2"]),
  gold: R([0, "#241008"], [0.22, "#6a3410"], [0.46, "#b86b18"], [0.68, "#f0b42c"], [0.86, "#ffe47a"], [1, "#fffce0"]),
  emerald: R([0, "#0d1a1a"], [0.22, "#1e4b38"], [0.46, "#3a8c52"], [0.68, "#7ad068"], [0.86, "#d4f58c"], [1, "#ffffd8"]),
  amber: R([0, "#240d0a"], [0.24, "#6e2514"], [0.48, "#c2561c"], [0.72, "#f59d2a"], [0.88, "#ffe074"], [1, "#fffbe0"]),
  crimson: R([0, "#140410"], [0.24, "#4a0c24"], [0.48, "#9c1836"], [0.72, "#e83b4a"], [0.88, "#ff967a"], [1, "#ffe8c8"]),
  ice: R([0, "#0a1230"], [0.24, "#1e3d7a"], [0.48, "#3e7fc4"], [0.7, "#7cccf5"], [0.88, "#d4f6ff"], [1, "#ffffff"]),
  basalt: R([0, "#08060e"], [0.26, "#1f182a"], [0.52, "#3e324a"], [0.76, "#6a5a75"], [0.92, "#9a8ca8"], [1, "#d8cee6"]),
  lava: R([0, "#1a0408"], [0.28, "#7a1214"], [0.54, "#d93c18"], [0.76, "#ff8c24"], [0.9, "#ffe15e"], [1, "#fffde0"]),
  ivory: R([0, "#241b40"], [0.24, "#5d4f86"], [0.48, "#a296c8"], [0.72, "#dcd6f0"], [0.88, "#f7f4ff"], [1, "#ffffff"]),
  obsidian: R([0, "#05020a"], [0.24, "#1b102c"], [0.48, "#3c2454"], [0.72, "#6e4278"], [0.88, "#b87492"], [1, "#ffd0d0"]),
  bone: R([0, "#180d2c"], [0.26, "#4c356b"], [0.52, "#987eb8"], [0.76, "#dcd0ee"], [0.92, "#f6f0ff"], [1, "#ffffff"]),
  mag: R([0, "#0c0528"], [0.3, "#3c167d"], [0.56, "#963ac4"], [0.8, "#f086e2"], [1, "#fff0fc"]),
  teal: R([0, "#060b2b"], [0.34, "#123c7d"], [0.6, "#22a8c8"], [0.84, "#92f6e8"], [1, "#fbfffb"]),
};

const nebulaPaint = (x, y, c, t) => {
  const n = fbm(x / 24, y / 20, 3);
  let o = mix(ramp(PAL.mag, t), ramp(PAL.teal, t), clamp((n - 0.45) * 4.5));
  const star = t > 0.14 && t < 0.72 && hash(x, y, 31) > 0.968 ? 0.9 : 0;
  return star ? mix(o, [255, 255, 255], star) : o;
};

const opalPaint = (x, y, c, t) => {
  const h = ((x * 0.0055 + y * 0.0075 + fbm(x / 32, y / 26, 7) * 0.8 + t * 0.22) % 1 + 1) % 1;
  const pearl = ramp(R([0, "#241648"], [0.24, "#543b94"], [0.48, "#a88cd6"], [0.72, "#e2ccf6"], [0.88, "#fbf2ff"], [1, "#ffffff"]), t);
  return mix(pearl, hsv(h, 0.58, clamp(0.32 + t * 0.84)), 0.5 * clamp(t * 3) * clamp((1.12 - t) * 2.2));
};

/* Polygones de découpe (repères relevés sur les planches). */
const WING_HORSE_NEAR = [[14, 6], [34, 6], [66, 26], [82, 32], [94, 40], [100, 52], [100, 64], [106, 74], [116, 84], [114, 94], [94, 98], [76, 94], [62, 84], [44, 72], [26, 56], [14, 32]];
const WING_GRIFFON = [[10, 126], [14, 90], [42, 54], [62, 38], [94, 28], [110, 32], [114, 52], [112, 70], [122, 84], [126, 102], [94, 110], [74, 102], [52, 116], [28, 124]];
const WING_NYX_NEAR = [[2, 38], [14, 12], [62, 18], [114, 36], [134, 40], [148, 60], [150, 82], [142, 100], [164, 124], [156, 144], [116, 144], [84, 122], [44, 100], [10, 66]];
const SCORPION_TAIL = [[44, 126], [32, 92], [40, 46], [62, 26], [96, 26], [114, 46], [112, 74], [90, 78], [84, 60], [72, 62], [68, 86], [78, 112], [64, 126]];
const STAG_ANTLERS = [[100, 6], [268, 6], [276, 56], [248, 102], [162, 102], [128, 76]];

async function save(name, im) {
  cleanOutline(im);
  const framed = frameCanvas(im, 174);
  await sharp(framed.d, { raw: { width: S, height: S, channels: 4 } })
    .png({ palette: true, colours: 144, dither: 0, compressionLevel: 9, effort: 10 })
    .toFile(`public/sprites/enemies/${name}.png`);
  console.log("mechant", name);
}

/* ================================================== 1. Prairie : Hurlevent Ailé */
{
  const wolf = paint(await load("public/sprites/enemies/loup.png"), (x, y, c, t) => {
    const red = c[0] > c[2] + 35 && c[0] > 110;
    if (red) return ramp(PAL.gold, clamp(t * 1.2 + 0.15));
    const bolt = Math.abs(fbm(x / 12, y / 12, 4) - 0.5) < 0.022 && t > 0.2 && x > 55 && x < 140;
    return bolt ? [255, 232, 110] : ramp(PAL.storm, t);
  });
  const wing = paint(
    resizeNN(cut(await load("public/sprites/horses/eclipsion.png"), (x, y) => inPoly(x, y, WING_HORSE_NEAR)), 0.96),
    (_x, _y, _c, t) => ramp(PAL.storm, t * 0.95 + 0.04),
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, wing, 20, -2);
  blit(out, wolf, 0, 4);
  blit(out, wing, 8, 8);
  await save("corbeloup", out);
}

/* ================================================== 2. Forêt : Druide Myconide */
{
  const shroom = paint(await load("public/sprites/enemies/myconide.png"), (x, y, c, t) => {
    if (y < 96) {
      // Chapeau ambre-doré à taches émeraude lumineuses
      const spot = c[2] > c[0] && lum(c) > 0.55;
      return spot ? [170, 255, 214] : ramp(PAL.amber, t);
    }
    // Corps sylvestre vert mousse et bois ancien
    return mix(ramp(PAL.emerald, t * 0.92), c, 0.22);
  });
  const antlers = paint(
    resizeNN(cut(await load("public/sprites/enemies/sylvaroth.png"), (x, y) => inPoly(x, y, STAG_ANTLERS)), 0.56),
    (_x, _y, c, t) => (c[1] > c[0] + 25 && c[2] > c[0] + 15 ? [146, 255, 224] : ramp(PAL.emerald, t * 0.85)),
  );
  removeSpecks(antlers, 16);
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, antlers, -2, 6);
  blit(out, shroom, 0, 14);
  await save("sporeant", out);
}

/* ================================================== 3. Désert : Manticore des Dunes */
{
  const body = paint(await load("public/sprites/enemies/chacal.png"), (x, y, c, t) => {
    // Pelage lion cuivre-rouge et collerette d'or/turquoise préservée
    const teal = c[1] > c[0] + 10 && c[2] > c[0] + 10;
    if (teal) return [70, 228, 232];
    const gold = c[0] > 160 && c[1] > 125 && y < 110 && x > 86;
    if (gold) return ramp(PAL.gold, t);
    return ramp(PAL.crimson, t * 0.92 + 0.04);
  });
  const tail = paint(
    resizeNN(cut(await load("public/sprites/enemies/scorpion.png"), (x, y) => inPoly(x, y, SCORPION_TAIL)), 0.94),
    (_x, _y, _c, t) => ramp(PAL.amber, t * 0.95 + 0.05),
  );
  const wing = paint(
    resizeNN(cut(await load("public/sprites/enemies/griffon.png"), (x, y) => inPoly(x, y, WING_GRIFFON)), 0.88),
    (_x, _y, _c, t) => ramp(PAL.gold, t * 0.96),
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, tail, -24, 2);
  blit(out, wing, 22, -6);
  blit(out, body, 10, 4);
  blit(out, wing, 8, 4);
  await save("manticore", out);
}

/* ================================================== 4. Glace : Wyverne de Givre */
{
  const lizard = paint(await load("public/sprites/enemies/salamandre.png"), (_x, _y, c, t) => {
    const hot = c[0] > c[2] + 45 && c[0] > 110;
    return hot ? [168, 248, 255] : ramp(PAL.ice, t);
  });
  const wing = paint(
    resizeNN(cut(await load("public/sprites/horses/solarius.png"), (x, y) => inPoly(x, y, WING_HORSE_NEAR)), 1.02),
    (_x, _y, _c, t) => ramp(PAL.ice, t * 0.96 + 0.04),
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, wing, 24, 6);
  blit(out, lizard, 4, 2);
  blit(out, wing, 8, 18);
  await save("wyrgivre", out);
}

/* ================================================== 5. Volcan : Titan de Basalte */
{
  const golem = paint(await load("public/sprites/enemies/golem.png"), (x, y, c, t) => {
    const core = Math.hypot(x - 102, y - 108) < 22 && c[1] > 150 && c[2] > 170;
    if (core) return ramp(PAL.lava, clamp(t * 1.1 + 0.25));
    const crack = Math.abs(fbm(x / 14, y / 14, 9) - 0.5) < 0.025 && t > 0.14;
    if (crack) return ramp(PAL.lava, clamp(0.45 + t * 0.55));
    const spike = y < 74 && (x < 78 || x > 122);
    return spike ? ramp(PAL.lava, clamp(t * 0.95 + 0.08)) : ramp(PAL.basalt, t);
  });
  const flames = cut(await load("public/sprites/enemies/molosse.png"), (x, y) => y < 74 && x > 66 && x < 138);
  removeSpecks(flames, 18);
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, resizeNN(flames, 1.06), -6, -8);
  blit(out, golem, 0, 2);
  await save("golemave", out);
}

/* ================================================== 6. Céleste : Destrier Séraphin */
{
  const steed = paint(await load("public/sprites/enemies/destrier.png"), (x, y, c, t) => {
    const eye = c[0] > 150 && c[1] < 80 && x > 125;
    if (eye) return [120, 232, 255];
    // Caparaçon bleu royal + armure ivoire et or
    const cloth = y > 96 && y < 145 && x > 48 && x < 130 && c[2] > c[0] + 6;
    if (cloth) return ramp(PAL.storm, clamp(t * 1.15 + 0.1));
    return t > 0.55 ? ramp(PAL.gold, t) : ramp(PAL.ivory, t * 1.06);
  });
  const wing = paint(
    resizeNN(cut(await load("public/sprites/horses/solarius.png"), (x, y) => inPoly(x, y, WING_HORSE_NEAR)), 1.04),
    (_x, _y, _c, t) => (t > 0.72 ? ramp(PAL.gold, t) : ramp(PAL.ivory, t)),
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, wing, 18, -6);
  blit(out, steed, 4, 4);
  blit(out, wing, 4, 2);
  await save("valkyrie", out);
}

/* ================================================== 7. Océan d'Astres : Chimère Nébuleuse */
{
  const body = paint(await load("public/sprites/enemies/salamandre.png"), (x, y, c, t) => {
    const hot = c[0] > c[2] + 45 && c[0] > 120;
    return hot ? [150, 252, 246] : nebulaPaint(x, y, c, t);
  });
  const tail = paint(
    resizeNN(cut(await load("public/sprites/enemies/scorpion.png"), (x, y) => inPoly(x, y, SCORPION_TAIL)), 0.88),
    nebulaPaint,
  );
  const wing = paint(
    resizeNN(cut(await load("public/sprites/enemies/griffon.png"), (x, y) => inPoly(x, y, WING_GRIFFON)), 0.86),
    nebulaPaint,
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, tail, -24, 14);
  blit(out, wing, 26, 2);
  blit(out, body, 10, 2);
  blit(out, wing, 12, 12);
  await save("hydrastre", out);
}

/* ================================================== 8. Éclipse : Cavalier Squelette */
{
  const skel = paint(await load("public/sprites/horses/ossian.png"), (x, y, c, t) => {
    const ghostly = c[2] > c[0] + 16 && lum(c) > 0.35;
    const mane = (ghostly && y < 74 && x > 86 && x < 154) || (x < 46 && y > 74 && y < 166 && (ghostly || x < 34));
    if (mane) return ramp(PAL.lava, clamp(t * 1.1 + 0.12));
    const cloth = y > 76 && y < 146 && x > 66 && x < 134 && lum(c) < 0.25;
    if (cloth) return ramp(PAL.crimson, t * 1.4 + 0.1);
    return ramp(PAL.bone, t * 0.94);
  });
  const wing = paint(
    resizeNN(cut(await load("public/sprites/enemies/nyxaron.png"), (x, y) => inPoly(x, y, WING_NYX_NEAR)), 0.68),
    (_x, _y, _c, t) => ramp(PAL.obsidian, t),
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, wing, 22, -4);
  blit(out, skel, 2, -6);
  blit(out, wing, 10, 6);
  await save("faucheur", out);
}

/* ================================================== 9. Genèse : Kirin Prismatique */
{
  const stag = paint(resizeNN(await load("public/sprites/enemies/sylvaroth.png"), 0.66), (x, y, c, t) => {
    const rune = c[1] > c[0] + 25 && c[2] > c[0] + 15;
    if (rune) return [255, 242, 160];
    return opalPaint(x, y, c, t);
  });
  const wing = paint(
    resizeNN(cut(await load("public/sprites/horses/solarius.png"), (x, y) => inPoly(x, y, WING_HORSE_NEAR)), 0.92),
    opalPaint,
  );
  const out = { w: S, h: S, d: Buffer.alloc(S * S * 4) };
  blit(out, wing, 12, 16);
  blit(out, stag, 4, -2);
  blit(out, wing, -2, 26);
  await save("kirin", out);
}
