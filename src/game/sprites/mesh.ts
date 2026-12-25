/**
 * Maillage déformable : chaque couche d'un sprite est découpée en petites cellules
 * dont les sommets suivent des os (skinning), puis re-pixellisée sans filtrage.
 */
import { createImage, scale3x, type PixelImage } from "./pixels";

/** x' = a·x + c·y + e ; y' = b·x + d·y + f */
export type Affine = [number, number, number, number, number, number];
export type Pt = readonly [number, number];

export const RAD = Math.PI / 180;

export const rotateVec = (x: number, y: number, r: number): [number, number] => {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
};

/** Transformation rigide qui amène le pivot `from` sur `to` en tournant de `r` radians. */
export function rigid(from: Pt, to: Pt, r: number): Affine {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, s, -s, c, to[0] - (from[0] * c - from[1] * s), to[1] - (from[0] * s + from[1] * c)];
}

export const apply = (m: Affine, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export interface MeshLayer {
  src: PixelImage;
  /** Décalage de la source (recadrée) dans l'espace de la cellule. */
  ox: number;
  oy: number;
  vx: Float32Array;
  vy: Float32Array;
  quads: Uint16Array;
  bones: number;
  weights: Float32Array;
  /** Paires (intensité, phase) pour l'ondulation des crins. */
  wave: Float32Array | null;
}

const CELL = 4;

export type WeightFn = (x: number, y: number) => number[];
export type WaveFn = (x: number, y: number) => [number, number];

export function buildLayer(img: PixelImage, bones: number, weightsOf: WeightFn, waveOf?: WaveFn): MeshLayer | null {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.px[y * img.w + x] >>> 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const crop = createImage(w, h);
  for (let y = 0; y < h; y++)
    crop.px.set(img.px.subarray((y + y0) * img.w + x0, (y + y0) * img.w + x0 + w), y * w);

  const cols = Math.ceil(w / CELL);
  const rows = Math.ceil(h / CELL);
  const ids = new Int32Array((cols + 1) * (rows + 1)).fill(-1);
  const vx: number[] = [];
  const vy: number[] = [];
  const quads: number[] = [];
  const vertex = (cx: number, cy: number) => {
    const k = cy * (cols + 1) + cx;
    if (ids[k] < 0) {
      ids[k] = vx.length;
      vx.push(x0 + cx * CELL);
      vy.push(y0 + cy * CELL);
    }
    return ids[k];
  };
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      let any = false;
      for (let y = cy * CELL; y < Math.min(h, (cy + 1) * CELL) && !any; y++)
        for (let x = cx * CELL; x < Math.min(w, (cx + 1) * CELL); x++)
          if (crop.px[y * w + x] >>> 24) {
            any = true;
            break;
          }
      if (any) quads.push(vertex(cx, cy), vertex(cx + 1, cy), vertex(cx, cy + 1), vertex(cx + 1, cy + 1));
    }
  const n = vx.length;
  const weights = new Float32Array(n * bones);
  const wave = waveOf ? new Float32Array(n * 2) : null;
  for (let i = 0; i < n; i++) {
    const ws = weightsOf(vx[i], vy[i]);
    let sum = 0;
    for (let b = 0; b < bones; b++) sum += ws[b] || 0;
    for (let b = 0; b < bones; b++) weights[i * bones + b] = (ws[b] || 0) / (sum || 1);
    if (wave && waveOf) {
      const [k, p] = waveOf(vx[i], vy[i]);
      wave[i * 2] = k;
      wave[i * 2 + 1] = p;
    }
  }
  return {
    src: scale3x(crop),
    ox: x0,
    oy: y0,
    vx: Float32Array.from(vx),
    vy: Float32Array.from(vy),
    quads: Uint16Array.from(quads),
    bones,
    weights,
    wave,
  };
}

export interface WaveParams {
  amp: number;
  phase: number;
  wind: number;
}

let tx = new Float32Array(4096);
let ty = new Float32Array(4096);

/** Dessine une couche déformée dans `out`, décalée de (padX, padY). */
export function drawLayer(
  out: PixelImage,
  layer: MeshLayer,
  bones: readonly Affine[],
  padX: number,
  padY: number,
  wave?: WaveParams,
): void {
  const n = layer.vx.length;
  if (tx.length < n) {
    tx = new Float32Array(n);
    ty = new Float32Array(n);
  }
  const B = layer.bones;
  for (let i = 0; i < n; i++) {
    const x = layer.vx[i];
    const y = layer.vy[i];
    let X = 0;
    let Y = 0;
    for (let b = 0; b < B; b++) {
      const w = layer.weights[i * B + b];
      if (w < 0.001) continue;
      const m = bones[b];
      X += w * (m[0] * x + m[2] * y + m[4]);
      Y += w * (m[1] * x + m[3] * y + m[5]);
    }
    if (wave && layer.wave) {
      const k = layer.wave[i * 2];
      if (k > 0) {
        const p = wave.phase * Math.PI * 2 - layer.wave[i * 2 + 1] * 5.2;
        X += k * (Math.cos(p) * wave.amp * 0.8 - wave.wind);
        Y += k * (Math.sin(p) * wave.amp + wave.wind * 0.12);
      }
    }
    tx[i] = X + padX;
    ty[i] = Y + padY;
  }
  const q = layer.quads;
  for (let i = 0; i < q.length; i += 4) {
    tri(out, layer, q[i], q[i + 1], q[i + 2]);
    tri(out, layer, q[i + 3], q[i + 2], q[i + 1]);
  }
}

function tri(out: PixelImage, layer: MeshLayer, a: number, b: number, c: number): void {
  const ax = tx[a], ay = ty[a];
  const bx = tx[b] - ax, by = ty[b] - ay;
  const cx = tx[c] - ax, cy = ty[c] - ay;
  const det = bx * cy - cx * by;
  if (det > -0.05 && det < 0.05) return;
  const inv = 1 / det;
  const minX = Math.max(0, Math.floor(ax + Math.min(0, bx, cx) - 0.5));
  const maxX = Math.min(out.w - 1, Math.ceil(ax + Math.max(0, bx, cx) - 0.5));
  const minY = Math.max(0, Math.floor(ay + Math.min(0, by, cy) - 0.5));
  const maxY = Math.min(out.h - 1, Math.ceil(ay + Math.max(0, by, cy) - 0.5));
  const { src } = layer;
  const sax = (layer.vx[a] - layer.ox) * 3;
  const say = (layer.vy[a] - layer.oy) * 3;
  const sbx = (layer.vx[b] - layer.vx[a]) * 3, sby = (layer.vy[b] - layer.vy[a]) * 3;
  const scx = (layer.vx[c] - layer.vx[a]) * 3, scy = (layer.vy[c] - layer.vy[a]) * 3;
  const E = -0.0015;
  for (let y = minY; y <= maxY; y++) {
    const dy = y + 0.5 - ay;
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - ax;
      const u = (dx * cy - cx * dy) * inv;
      if (u < E) continue;
      const v = (bx * dy - dx * by) * inv;
      if (v < E || u + v > 1 - E) continue;
      const sx = Math.floor(sax + u * sbx + v * scx);
      const sy = Math.floor(say + u * sby + v * scy);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const color = src.px[sy * src.w + sx];
      if (color >>> 24) out.px[y * out.w + x] = color;
    }
  }
}

/** Distance d'un point à un segment, avec sa progression [0..1] le long du segment. */
export function segDist(px: number, py: number, a: Pt, b: Pt): [number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = clamp01(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1));
  return [Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t), t];
}

export function inPolygon(x: number, y: number, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Interpolation linéaire dans une table [[x, y], ...] triée. */
export function table(points: readonly Pt[], v: number): number {
  if (v <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++)
    if (v <= points[i][0]) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      return y0 + ((y1 - y0) * (v - x0)) / (x1 - x0);
    }
  return points[points.length - 1][1];
}

/**
 * Étiquetage géodésique : chaque pixel opaque de la zone reçoit l'étiquette de la
 * graine la plus proche en restant à l'intérieur de la silhouette.
 */
export function geodesicLabels(
  img: PixelImage,
  zone: (x: number, y: number) => boolean,
  seeds: readonly { label: number; path: readonly Pt[] }[],
): Uint8Array {
  const { w, h, px } = img;
  const labels = new Uint8Array(w * h);
  let frontier: number[] = [];
  const claim = (x: number, y: number, label: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (labels[i] || !(px[i] >>> 24) || !zone(x, y)) return;
    labels[i] = label;
    frontier.push(i);
  };
  for (const seed of seeds)
    for (let s = 0; s < seed.path.length - 1; s++) {
      const [ax, ay] = seed.path[s];
      const [bx, by] = seed.path[s + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let k = 0; k <= steps; k++)
        claim(Math.round(lerp(ax, bx, k / steps)), Math.round(lerp(ay, by, k / steps)), seed.label);
    }
  while (frontier.length) {
    const next = frontier;
    frontier = [];
    for (const i of next) {
      const x = i % w;
      const y = (i / w) | 0;
      const l = labels[i];
      claim(x + 1, y, l);
      claim(x - 1, y, l);
      claim(x, y + 1, l);
      claim(x, y - 1, l);
    }
  }
  return labels;
}
