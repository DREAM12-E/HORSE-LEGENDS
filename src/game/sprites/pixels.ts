/**
 * Outils bas niveau sur des images en pixels compactés (RGBA little-endian).
 * Aucun accès au DOM : ce module tourne aussi bien dans le navigateur que dans Node.
 */
export interface PixelImage {
  w: number;
  h: number;
  px: Uint32Array;
}

export type Rgb = readonly [number, number, number];

export const createImage = (w: number, h: number): PixelImage => ({ w, h, px: new Uint32Array(w * h) });

export const pack = (r: number, g: number, b: number, a = 255): number =>
  ((a << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;

export const red = (c: number): number => c & 255;
export const green = (c: number): number => (c >>> 8) & 255;
export const blue = (c: number): number => (c >>> 16) & 255;
export const alpha = (c: number): number => c >>> 24;

export const luma = (c: number): number => (red(c) * 0.3 + green(c) * 0.59 + blue(c) * 0.11) / 255;

/** Mélange linéaire de deux couleurs opaques. */
export function mix(c: number, to: Rgb, k: number): number {
  const i = 1 - k;
  return pack(red(c) * i + to[0] * k, green(c) * i + to[1] * k, blue(c) * i + to[2] * k, alpha(c));
}

export function shade(c: number, f: number): number {
  return pack(Math.min(255, red(c) * f), Math.min(255, green(c) * f), Math.min(255, blue(c) * f), alpha(c));
}

function same(a: number, b: number): boolean {
  if (a === b) return true;
  const aa = a >>> 24;
  const ba = b >>> 24;
  if (!aa && !ba) return true;
  if (!aa || !ba) return false;
  return Math.abs(red(a) - red(b)) + Math.abs(green(a) - green(b)) + Math.abs(blue(a) - blue(b)) < 42;
}

/**
 * Agrandissement ×3 « Scale3x » : le pixel central reste identique à l'original,
 * les diagonales sont lissées. Sert de source aux déformations pour obtenir des
 * rotations propres, sans crénelage, tout en restant du pixel art.
 */
export function scale3x(img: PixelImage): PixelImage {
  const { w, h, px } = img;
  const out = createImage(w * 3, h * 3);
  const o = out.px;
  const W = w * 3;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const E = px[y * w + x];
      const B = at(x, y - 1);
      const D = at(x - 1, y);
      const F = at(x + 1, y);
      const H = at(x, y + 1);
      const i = y * 3 * W + x * 3;
      let e0 = E, e1 = E, e2 = E, e3 = E, e5 = E, e6 = E, e7 = E, e8 = E;
      if (!same(B, H) && !same(D, F)) {
        const A = at(x - 1, y - 1);
        const C = at(x + 1, y - 1);
        const G = at(x - 1, y + 1);
        const I = at(x + 1, y + 1);
        const db = same(D, B);
        const bf = same(B, F);
        const dh = same(D, H);
        const hf = same(H, F);
        if (db) e0 = D;
        if ((db && !same(E, C)) || (bf && !same(E, A))) e1 = B;
        if (bf) e2 = F;
        if ((db && !same(E, G)) || (dh && !same(E, A))) e3 = D;
        if ((bf && !same(E, I)) || (hf && !same(E, C))) e5 = F;
        if (dh) e6 = D;
        if ((dh && !same(E, I)) || (hf && !same(E, G))) e7 = H;
        if (hf) e8 = F;
      }
      o[i] = e0; o[i + 1] = e1; o[i + 2] = e2;
      o[i + W] = e3; o[i + W + 1] = E; o[i + W + 2] = e5;
      o[i + 2 * W] = e6; o[i + 2 * W + 1] = e7; o[i + 2 * W + 2] = e8;
    }
  }
  return out;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rectangle englobant des pixels visibles. */
export function opaqueBox(img: PixelImage): Box {
  const { w, h, px } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[y * w + x] >>> 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function cropImage(img: PixelImage, box: Box): PixelImage {
  const out = createImage(box.w, box.h);
  for (let y = 0; y < box.h; y++) {
    const from = (y + box.y) * img.w + box.x;
    out.px.set(img.px.subarray(from, from + box.w), y * box.w);
  }
  return out;
}

/** Miroir horizontal autour d'un axe vertical. */
export function mirrorAround(img: PixelImage, axis: number): PixelImage {
  const out = createImage(img.w, img.h);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const mx = Math.round(axis * 2 - x - 1);
      if (mx >= 0 && mx < img.w) out.px[y * img.w + mx] = img.px[y * img.w + x];
    }
  return out;
}

/** Ajoute un contour lumineux d'un pixel autour de la silhouette. */
export function addGlowOutline(img: PixelImage, color: Rgb, a: number): void {
  const { w, h, px } = img;
  const src = px.slice();
  const c = pack(color[0], color[1], color[2], a);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i] >>> 24) continue;
      const touch =
        (x > 0 && src[i - 1] >>> 24 === 255) ||
        (x < w - 1 && src[i + 1] >>> 24 === 255) ||
        (y > 0 && src[i - w] >>> 24 === 255) ||
        (y < h - 1 && src[i + w] >>> 24 === 255);
      if (touch) px[i] = c;
    }
}
