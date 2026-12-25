/**
 * Métamorphoses visuelles des évolutions : crins, contours et reflets se chargent
 * de l'énergie élémentaire du cheval à mesure qu'il évolue.
 */
import { hairMask } from "./horse-rig";
import { alpha, blue, createImage, green, luma, mix, pack, red, type PixelImage, type Rgb } from "./pixels";

export interface ElementGlow {
  deep: Rgb;
  mid: Rgb;
  light: Rgb;
}

const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const ramp = (g: ElementGlow, v: number): Rgb =>
  v < 0.5 ? lerpRgb(g.deep, g.mid, v * 2) : lerpRgb(g.mid, g.light, (v - 0.5) * 2);

/** Accentue la saturation et le contraste sans dénaturer la palette. */
function vivid(c: number, k: number): number {
  const l = luma(c) * 255;
  const f = (v: number) => Math.max(0, Math.min(255, (l + (v - l) * (1 + k) - 128) * (1 + k * 0.35) + 128 + k * 10));
  return pack(f(red(c)), f(green(c)), f(blue(c)), alpha(c));
}

export function evolveSprite(img: PixelImage, sheet: "a" | "b", stage: number, glow: ElementGlow): PixelImage {
  if (stage <= 0) return img;
  const { w, h, px } = img;
  const hair = hairMask(img, sheet);
  const out = createImage(w, h);
  const tint = stage === 1 ? 0.5 : 0.82;
  const open = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || !(px[y * w + x] >>> 24);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = px[y * w + x];
      if (!(c >>> 24)) continue;
      let v = vivid(c, stage === 1 ? 0.14 : 0.24);
      const l = luma(c);
      const k = hair(x, y);
      if (k > 0) {
        // Les crins prennent la teinte de l'élément, avec des mèches plus claires.
        const strand = 0.5 + 0.5 * Math.sin(x * 0.9 + y * 0.35);
        v = mix(v, ramp(glow, Math.min(1, l * 0.8 + 0.22 + strand * 0.16 + (stage - 1) * 0.12)), tint * k);
      }
      const edge = open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1);
      if (edge && l < 0.42) v = mix(v, glow.deep, stage === 1 ? 0.5 : 0.35);
      if (edge && stage > 1) v = mix(v, glow.mid, 0.4);
      // Liseré de lumière sur les bords exposés au ciel.
      if (!edge && (open(x, y - 2) || open(x - 2, y))) v = mix(v, glow.light, stage === 1 ? 0.26 : 0.5);
      out.px[y * w + x] = v;
    }
  return out;
}
