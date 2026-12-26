/**
 * Rig générique des monstres et des boss : tête, queue, ailes et pattes détectées
 * automatiquement. Il suffit de quelques repères pour animer une nouvelle créature.
 */
import { RAD, apply, buildLayer, drawLayer, geodesicLabels, inPolygon, rigid, smooth, type Affine, type MeshLayer, type Pt } from "./mesh";
import { createImage, type PixelImage } from "./pixels";
import { track } from "./horse-anims";

export interface BeastConfig {
  /**
   * Corps entier d'un seul tenant : aucun découpage tête/pattes/ailes, le sprite
   * bouge en bloc. Réservé aux dessins à préserver au pixel près (ennemis de Noël).
   */
  simple?: boolean;
  /** Hauteur (y) sous laquelle commencent les pattes. */
  belly: number;
  head: { pivot: Pt; x0: number; x1: number; yMax: number; crown?: { y0: number; y1: number; x: number }; top?: boolean };
  tail?: { pivot: Pt; x0: number; x1: number; yMax: number; top?: boolean };
  wing?: { near: readonly Pt[]; far?: readonly Pt[]; root: Pt };
  gait?: "quad" | "biped" | "crawl";
}

export interface BeastPose {
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
  head: number;
  tail: number;
  step: number;
  stride: number;
  wing: number;
}

export type BeastAnimName = "idle" | "run" | "attack" | "cast" | "hit" | "ko";

interface BeastLeg {
  layer: MeshLayer;
  pivot: Pt;
  phase: number;
  far: boolean;
}

export interface BeastPuppet {
  config: BeastConfig;
  simple?: boolean;
  cell: number;
  base: number;
  center: number;
  body: MeshLayer | null;
  legs: BeastLeg[];
  wingNear: MeshLayer | null;
  wingFar: MeshLayer | null;
}

export const BEAST_PAD = { x: 52, top: 44, bottom: 12 } as const;

export function buildBeastPuppet(img: PixelImage, config: BeastConfig): BeastPuppet {
  const { w, h, px } = img;
  let base = 0;
  let minX = w;
  let maxX = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[y * w + x] >>> 24) {
        base = Math.max(base, y + 1);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }

  if (config.simple) {
    const body = buildLayer(img, 1, () => [1]);
    return { config, simple: true, cell: w, base, center: (minX + maxX) / 2, body, legs: [], wingNear: null, wingFar: null };
  }

  // Détection des pattes : segments opaques sur une ligne située au tiers bas.
  const row = Math.round(base - (base - config.belly) * 0.36);
  const runs: [number, number][] = [];
  for (let x = 0; x < w; x++) {
    if (!(px[row * w + x] >>> 24)) continue;
    const last = runs[runs.length - 1];
    if (last && x - last[1] <= 2) last[1] = x;
    else runs.push([x, x]);
  }
  const feet = runs.filter(([a, b]) => b - a >= 3);
  const labels = geodesicLabels(
    img,
    (_x, y) => y > config.belly,
    feet.map(([a, b], i) => ({ label: i + 1, path: [[a, row], [b, row]] as const })),
  );
  const wingOf = (x: number, y: number) =>
    config.wing ? (inPolygon(x + 0.5, y + 0.5, config.wing.near) ? 1 : config.wing.far && inPolygon(x + 0.5, y + 0.5, config.wing.far) ? 2 : 0) : 0;
  const pick = (keep: (x: number, y: number, i: number) => boolean) => {
    const out = createImage(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (px[i] >>> 24 && keep(x, y, i)) out.px[i] = px[i];
      }
    return out;
  };

  const gait = config.gait ?? "quad";
  const legs: BeastLeg[] = [];
  feet.forEach(([a, b], i) => {
    let top0 = w;
    let top1 = 0;
    for (let y = config.belly + 1; y < config.belly + 8; y++)
      for (let x = 0; x < w; x++)
        if (labels[y * w + x] === i + 1) {
          top0 = Math.min(top0, x);
          top1 = Math.max(top1, x);
        }
    if (top1 < top0) [top0, top1] = [a, b];
    const pivot: Pt = [(top0 + top1) / 2, config.belly - 8];
    const layer = buildLayer(
      pick((x, y, k) => labels[k] === i + 1 || (y <= config.belly && y > config.belly - 13 && x >= top0 && x <= top1 && !wingOf(x, y))),
      2,
      (_x, y) => {
        const k = smooth(config.belly - 11, config.belly + 9, y);
        return [1 - k, k];
      },
    );
    const phases = gait === "quad" ? [0, 0.5, 0.56, 0.06] : gait === "biped" ? [0, 0.5] : [0, 0.5, 0.25, 0.75, 0.1, 0.6];
    if (layer) legs.push({ layer, pivot, phase: phases[i % phases.length], far: gait === "quad" ? i % 2 === 1 : gait === "crawl" });
  });

  const { head, tail, wing } = config;
  const body = buildLayer(
    pick((x, y, i) => !labels[i] && !wingOf(x, y)),
    3,
    (x, y) => {
      let hw = head.top
        ? 1 - smooth(head.x0, head.x1, y)
        : smooth(head.x0, head.x1, x) * (1 - smooth(head.yMax, head.yMax + 14, y));
      if (head.crown && x > head.crown.x) hw = Math.max(hw, 1 - smooth(head.crown.y0, head.crown.y1, y));
      const tw = !tail ? 0 : tail.top ? 1 - smooth(tail.x0, tail.x1, y) : (1 - smooth(tail.x0, tail.x1, x)) * (1 - smooth(tail.yMax, tail.yMax + 10, y));
      return [Math.max(0, 1 - hw - tw), hw, tw];
    },
  );
  const wingLayer = (id: number) =>
    wing
      ? buildLayer(pick((x, y) => wingOf(x, y) === id), 2, (x, y) => {
          const k = smooth(14, w * 0.3, Math.hypot(x - wing.root[0], y - wing.root[1]));
          return [1 - k, k];
        })
      : null;
  return { config, cell: w, base, center: (minX + maxX) / 2, body, legs, wingNear: wingLayer(1), wingFar: wingLayer(2) };
}

export function renderBeast(p: BeastPuppet, pose: BeastPose): PixelImage {
  const out = createImage(p.cell + BEAST_PAD.x * 2, p.base + BEAST_PAD.top + BEAST_PAD.bottom);
  const pad: [number, number] = [BEAST_PAD.x, BEAST_PAD.top];
  const c = Math.cos(pose.rot * RAD);
  const s = Math.sin(pose.rot * RAD);
  const { center, base, config } = p;
  // Écrasement / étirement autour des pieds puis rotation autour du bassin.
  const hub = config.belly - 20;
  const a: Affine = [pose.sx, 0, 0, pose.sy, center * (1 - pose.sx), base * (1 - pose.sy)];
  const ty = hub * pose.sy + base * (1 - pose.sy);
  const root: Affine = [
    c * a[0], s * a[0], -s * a[3], c * a[3],
    center + pose.x + c * (a[4] - center) - s * (a[5] - ty),
    ty + pose.y + s * (a[4] - center) + c * (a[5] - ty),
  ];
  if (p.simple) {
    if (p.body) drawLayer(out, p.body, [root], pad[0], pad[1]);
    return out;
  }
  const spin = (pivot: Pt, deg: number): Affine => {
    const r = rigid(pivot, pivot, deg * RAD);
    return [
      root[0] * r[0] + root[2] * r[1], root[1] * r[0] + root[3] * r[1],
      root[0] * r[2] + root[2] * r[3], root[1] * r[2] + root[3] * r[3],
      root[0] * r[4] + root[2] * r[5] + root[4], root[1] * r[4] + root[3] * r[5] + root[5],
    ];
  };
  const drawLeg = (leg: BeastLeg) => {
    const ph = (pose.step + leg.phase) * Math.PI * 2;
    const angle = Math.cos(ph) * 24 * pose.stride * RAD;
    const lift = Math.max(0, -Math.sin(ph)) * 0.24 * pose.stride;
    const at = apply(root, leg.pivot[0], leg.pivot[1]);
    const lc = Math.cos(-angle);
    const ls = Math.sin(-angle);
    // Les pieds compensent la hauteur du corps pour rester au contact du sol.
    const reach = (base - at[1]) / (base - leg.pivot[1]);
    const ky = Math.max(0.55, reach) * (1 - lift);
    const m: Affine = [lc, ls, -ls * ky, lc * ky, at[0] - (leg.pivot[0] * lc - leg.pivot[1] * ls * ky), at[1] - (leg.pivot[0] * ls + leg.pivot[1] * lc * ky)];
    drawLayer(out, leg.layer, [root, m], pad[0], pad[1]);
  };
  const { wing, head, tail } = config;
  if (p.wingFar && wing) drawLayer(out, p.wingFar, [root, spin(wing.root, pose.wing * 0.9)], pad[0], pad[1]);
  for (const leg of p.legs) if (leg.far) drawLeg(leg);
  if (p.body) drawLayer(out, p.body, [root, spin(head.pivot, pose.head), tail ? spin(tail.pivot, pose.tail) : root], pad[0], pad[1]);
  for (const leg of p.legs) if (!leg.far) drawLeg(leg);
  if (p.wingNear && wing) drawLayer(out, p.wingNear, [root, spin(wing.root, pose.wing)], pad[0], pad[1]);
  return out;
}

export const beastAnchor = (p: BeastPuppet): Pt => [p.center + BEAST_PAD.x, p.base + BEAST_PAD.top];

const TAU = Math.PI * 2;
const REST: BeastPose = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, head: 0, tail: 0, step: 0, stride: 0, wing: 0 };

export interface BeastAnim {
  frames: number;
  fps: number;
  loop: boolean;
  pose: (t: number) => BeastPose;
}

export const beastAnims: Record<BeastAnimName, BeastAnim> = {
  idle: {
    frames: 10,
    fps: 8,
    loop: true,
    pose: (t) => ({
      ...REST,
      sy: 1 + 0.014 * Math.sin(TAU * t),
      sx: 1 - 0.006 * Math.sin(TAU * t),
      head: Math.sin(TAU * t - 0.8) * 2.4,
      tail: Math.sin(TAU * t) * 6,
      wing: Math.sin(TAU * t - 0.5) * 6,
    }),
  },
  run: {
    frames: 8,
    fps: 15,
    loop: true,
    pose: (t) => ({
      ...REST,
      y: -Math.abs(Math.sin(TAU * t)) * 6,
      rot: Math.sin(TAU * t) * 2.6,
      head: Math.sin(TAU * t + 1) * -4,
      tail: 8 + Math.sin(TAU * t - 0.6) * 10,
      step: t,
      stride: 1,
      wing: Math.sin(TAU * t) * 14,
    }),
  },
  attack: {
    frames: 9,
    fps: 17,
    loop: false,
    pose: (t) => ({
      ...REST,
      x: track(t, [[0, 0], [0.26, -13], [0.5, 24], [0.66, 20], [1, 0]]),
      y: track(t, [[0, 0], [0.26, 0], [0.4, -8], [0.52, 0], [1, 0]]),
      rot: track(t, [[0, 0], [0.26, -5], [0.5, 6], [0.66, 4], [1, 0]]),
      sx: track(t, [[0, 1], [0.26, 0.96], [0.5, 1.07], [0.7, 1.02], [1, 1]]),
      sy: track(t, [[0, 1], [0.26, 0.95], [0.4, 1.05], [0.52, 0.95], [1, 1]]),
      head: track(t, [[0, 0], [0.26, -15], [0.5, 13], [0.66, 8], [1, 0]]),
      tail: track(t, [[0, 0], [0.26, -12], [0.5, 26], [1, 0]]),
      step: track(t, [[0, 0], [0.5, 0.2], [1, 0]]),
      stride: track(t, [[0, 0], [0.5, 0.8], [1, 0]]),
      wing: track(t, [[0, 0], [0.26, 18], [0.5, -20], [1, 0]]),
    }),
  },
  cast: {
    frames: 13,
    fps: 13,
    loop: false,
    pose: (t) => ({
      ...REST,
      x: track(t, [[0, 0], [0.4, -9], [0.68, 14], [1, 0]]) + (t > 0.3 && t < 0.62 ? Math.sin(t * 90) * 1.6 : 0),
      y: track(t, [[0, 0], [0.5, -2], [0.68, 0], [1, 0]]),
      rot: track(t, [[0, 0], [0.4, -9], [0.58, -10], [0.7, 6], [1, 0]]),
      sx: track(t, [[0, 1], [0.4, 0.97], [0.7, 1.06], [1, 1]]),
      sy: track(t, [[0, 1], [0.16, 0.95], [0.4, 1.06], [0.58, 1.07], [0.7, 0.93], [1, 1]]),
      head: track(t, [[0, 0], [0.16, 8], [0.4, -20], [0.58, -22], [0.7, 14], [1, 0]]),
      tail: track(t, [[0, 0], [0.4, 22], [0.7, -14], [1, 0]]),
      wing: track(t, [[0, 0], [0.4, 26], [0.58, 22], [0.72, -24], [1, 0]]),
    }),
  },
  hit: {
    frames: 4,
    fps: 16,
    loop: false,
    pose: (t) => ({
      ...REST,
      x: track(t, [[0, -4], [0.3, -9], [1, 0]]),
      rot: track(t, [[0, -3], [0.3, -6], [1, 0]]),
      head: track(t, [[0, -8], [0.3, -14], [1, 0]]),
      sx: 0.98,
    }),
  },
  ko: {
    frames: 7,
    fps: 13,
    loop: false,
    pose: (t) => ({
      ...REST,
      x: track(t, [[0, 0], [1, -14]]),
      rot: track(t, [[0, 0], [0.3, -9], [1, -4]]),
      sy: track(t, [[0, 1], [0.3, 1.02], [1, 0.62]]),
      sx: track(t, [[0, 1], [1, 1.1]]),
      head: track(t, [[0, 0], [0.3, -18], [1, 26]]),
      tail: track(t, [[0, 0], [1, -14]]),
      wing: track(t, [[0, 0], [1, -28]]),
    }),
  },
};
