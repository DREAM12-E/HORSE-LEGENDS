/**
 * Pipeline d'extraction des assets graphiques de HORSE LEGENDS.
 *
 *   node scripts/art/extract-art.mjs
 *
 * 1. Les planches haute définition de `art-src/*.png` sont ramenées sur leur
 *    grille de pixels native (un pixel dessiné = un pixel réel).
 * 2. Le fond uni (magenta / vert) est détouré, la bavure colorée supprimée.
 * 3. Chaque sprite est centré dans sa cellule puis exporté en PNG indexé dans
 *    `public/sprites`, les décors dans `public/backgrounds`.
 *
 * Pour ajouter un cheval : l'ajouter à une planche (ou en créer une nouvelle)
 * et compléter la table SHEETS ci-dessous.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "art-src");
const OUT_SPRITES = path.join(ROOT, "public/sprites");
const OUT_BG = path.join(ROOT, "public/backgrounds");

const BACKGROUNDS = ["prairie", "forest", "desert", "ice", "volcano", "celestial"];

const SHEETS = [
  {
    file: "horses-a.png",
    key: "magenta",
    native: [800, 600],
    grid: [4, 3],
    dir: "horses",
    names: [
      "trefle", "noisette", "galet", "brume",
      "sirocco", "sylvain", "frimas", "voltige",
      "rocaille", "braisard", "borealis", "sylvaelle",
    ],
  },
  {
    file: "horses-b.png",
    key: "green",
    native: [800, 600],
    grid: [4, 3],
    dir: "horses",
    names: [
      "domino", "minuit", "lueur", "ossian",
      "fulgurion", "pyralion", "permafrost", "mahrea",
      "solarius", "eclipsion", "nebula", "prismalia",
    ],
  },
  {
    file: "minions.png",
    key: "magenta",
    native: [800, 600],
    grid: [4, 3],
    dir: "enemies",
    names: [
      "loup", "sanglier", "ronceloup", "myconide",
      "chacal", "scorpion", "lynx", "golem",
      "molosse", "salamandre", "griffon", "destrier",
    ],
  },
  {
    file: "bosses.png",
    key: "magenta",
    native: [855, 570],
    grid: [3, 2],
    dir: "enemies",
    names: ["grondefer", "sylvaroth", "khephar", "ymirr", "vulkarn", "nyxaron"],
  },
];

async function readRgb(file) {
  const { data, info } = await sharp(path.join(SRC, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** Échantillonne une image sur sa grille native en gardant la couleur dominante de chaque bloc. */
function resampleMedoid(img, nw, nh) {
  const out = Buffer.alloc(nw * nh * 3);
  const sx = img.w / nw;
  const sy = img.h / nh;
  const inset = 0.22;
  const px = [];
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor((y + inset) * sy);
    const y1 = Math.max(y0 + 1, Math.ceil((y + 1 - inset) * sy));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor((x + inset) * sx);
      const x1 = Math.max(x0 + 1, Math.ceil((x + 1 - inset) * sx));
      px.length = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (Math.min(img.h - 1, yy) * img.w + Math.min(img.w - 1, xx)) * 3;
          px.push(i);
        }
      let best = px[0];
      let bestD = Infinity;
      for (const a of px) {
        let d = 0;
        for (const b of px)
          d += Math.abs(img.data[a] - img.data[b]) + Math.abs(img.data[a + 1] - img.data[b + 1]) + Math.abs(img.data[a + 2] - img.data[b + 2]);
        if (d < bestD) {
          bestD = d;
          best = a;
        }
      }
      const o = (y * nw + x) * 3;
      out[o] = img.data[best];
      out[o + 1] = img.data[best + 1];
      out[o + 2] = img.data[best + 2];
    }
  }
  return { data: out, w: nw, h: nh };
}

/** Mesure la quantité de couleur de fond contenue dans un pixel (0 = aucune). */
function spill(key, r, g, b) {
  return key === "green" ? g - Math.max(r, b) : Math.min(r, b) - g;
}

function keyOut(img, key) {
  const { w, h, data } = img;
  const rgba = Buffer.alloc(w * h * 4);
  const cut = key === "green" ? 78 : 92;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = spill(key, r, g, b) > cut ? 0 : 255;
  }
  // Suppression de la bavure sur une bande de 3 px le long du contour.
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3]) continue;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) near[ny * w + nx] = 1;
        }
    }
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (!rgba[o + 3] || !near[i]) continue;
    const s = spill(key, rgba[o], rgba[o + 1], rgba[o + 2]);
    if (s <= 0) continue;
    if (key === "green") rgba[o + 1] -= s;
    else {
      rgba[o] -= Math.round(s * 0.9);
      rgba[o + 2] -= Math.round(s * 0.9);
    }
  }
  return { data: rgba, w, h };
}

/** Efface les petits îlots isolés (poussières de détourage) sans toucher aux étincelles proches du sujet. */
function removeSpecks(cell, minSize) {
  const { w, h, data } = cell;
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !data[s * 4 + 3]) continue;
    const stack = [s];
    const comp = [];
    seen[s] = 1;
    while (stack.length) {
      const c = stack.pop();
      comp.push(c);
      const cx = c % w;
      const cy = (c / w) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (!seen[n] && data[n * 4 + 3]) {
            seen[n] = 1;
            stack.push(n);
          }
        }
    }
    if (comp.length < minSize) for (const c of comp) data[c * 4 + 3] = 0;
  }
}

function crop(img, x0, y0, cw, ch) {
  const data = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const from = ((y + y0) * img.w + x0) * 4;
    img.data.copy(data, y * cw * 4, from, from + cw * 4);
  }
  return { data, w: cw, h: ch };
}

function bounds(cell) {
  let x0 = cell.w, y0 = cell.h, x1 = 0, y1 = 0;
  for (let y = 0; y < cell.h; y++)
    for (let x = 0; x < cell.w; x++)
      if (cell.data[(y * cell.w + x) * 4 + 3]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return [x0, y0, x1 + 1, y1 + 1];
}

async function main() {
  await mkdir(OUT_BG, { recursive: true });
  for (const name of BACKGROUNDS) {
    const img = resampleMedoid(await readRgb(`bg-${name}.png`), 480, 270);
    await sharp(img.data, { raw: { width: 480, height: 270, channels: 3 } })
      .png({ palette: true, colours: 200, dither: 0.35, compressionLevel: 9, effort: 10 })
      .toFile(path.join(OUT_BG, `${name}.png`));
    console.log("decor", name);
  }

  for (const sheet of SHEETS) {
    const [nw, nh] = sheet.native;
    const [cols, rows] = sheet.grid;
    const native = keyOut(resampleMedoid(await readRgb(sheet.file), nw, nh), sheet.key);
    const cw = Math.floor(nw / cols);
    const ch = Math.floor(nh / rows);
    const dir = path.join(OUT_SPRITES, sheet.dir);
    await mkdir(dir, { recursive: true });
    for (let i = 0; i < sheet.names.length; i++) {
      const cell = crop(native, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
      removeSpecks(cell, 3);
      const name = sheet.names[i];
      const box = bounds(cell);
      await sharp(cell.data, { raw: { width: cw, height: ch, channels: 4 } })
        .png({ palette: true, colours: 128, dither: 0, compressionLevel: 9, effort: 10 })
        .toFile(path.join(dir, `${name}.png`));
      console.log(sheet.dir, name, box.join(","));
    }
  }
}

await main();
