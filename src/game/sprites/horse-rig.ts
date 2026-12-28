/**
 * Squelette des chevaux : segmentation automatique du sprite en couches
 * (jambes, corps, queue, ailes) et résolution d'une pose par cinématique inverse.
 */
import {
  RAD, apply, buildLayer, drawLayer, geodesicLabels, inPolygon, lerp, rigid, rotateVec, segDist, smooth, table,
  type Affine, type MeshLayer, type Pt,
} from "./mesh";
import { createImage, shade, type PixelImage } from "./pixels";

export interface LegPose {
  /** Décalage du sabot par rapport à sa position de repos. */
  dx: number;
  dy: number;
  /** Rotation du paturon (degrés, positif = replié vers l'arrière). */
  rot: number;
  /** 0 = ancré au sol, 1 = solidaire du corps (jambe en l'air). */
  free: number;
}

export interface HorsePose {
  x: number;
  y: number;
  rot: number;
  /** Point autour duquel le corps pivote. */
  pivot: "mid" | "hip" | "shoulder";
  neck: number;
  head: number;
  /** Postérieur proche, postérieur lointain, antérieur proche, antérieur lointain. */
  legs: readonly [LegPose, LegPose, LegPose, LegPose];
  tail: readonly [number, number, number, number];
  mane: { amp: number; phase: number; wind: number };
  wing: readonly [number, number];
}

type LegJoints = readonly [Pt, Pt, Pt, Pt, Pt];

interface HorseRig {
  hindNear: LegJoints;
  hindFar: LegJoints;
  foreNear: LegJoints;
  foreFar: LegJoints;
  /** Frontière corps / jambes libres : y en fonction de x. */
  belly: readonly Pt[];
  /** Frontière queue / croupe : x en fonction de y. */
  tailEdge: readonly Pt[];
  tail: readonly Pt[];
  neckBase: Pt;
  poll: Pt;
  headPivot: Pt;
  withers: Pt;
  mid: Pt;
  bellySeed: readonly Pt[];
  /** Hauteur du prolongement de la cuisse lointaine cachée (défaut 26). */
  farExtend?: number;
  /** Graines supplémentaires de segmentation (label = valeur Part), sans déplacer les articulations. */
  extraSeeds?: readonly { label: number; path: readonly Pt[] }[];
  overlapHind: readonly [number, number, number, number];
  overlapFore: readonly [number, number, number, number];
  wing?: { near: readonly Pt[]; far: readonly Pt[]; root: Pt };
}

/** Planche A : gabarit des chevaux terrestres. */
export const RIG_A: HorseRig = {
  hindNear: [[57, 96], [62, 113], [41, 142], [40, 172], [44, 185]],
  hindFar: [[73, 98], [74, 114], [64, 143], [70, 171], [76, 180]],
  foreNear: [[127, 102], [121, 122], [121, 151], [119, 173], [124, 187]],
  foreFar: [[143, 102], [139, 122], [136, 150], [135, 171], [141, 183]],
  belly: [[0, 112], [38, 112], [52, 113], [66, 113.5], [72, 116], [80, 121.5], [88, 125.5], [96, 127.5], [113, 127.5], [122, 124], [130, 127], [138, 124], [147, 118], [156, 112], [200, 112]],
  tailEdge: [[60, 44], [76, 46], [78, 48], [80, 45.5], [84, 42], [88, 39.5], [92, 38], [96, 37], [104, 36.4], [112, 37]],
  tail: [[47, 81], [31, 88], [26, 110], [26, 133], [18, 158]],
  neckBase: [127, 94],
  poll: [155, 44],
  headPivot: [153, 50],
  withers: [106, 80],
  mid: [95, 100],
  bellySeed: [[86, 127], [109, 129]],
  overlapHind: [36, 68, 90, 116],
  overlapFore: [110, 133, 98, 130],
};

/** Planche B : gabarit légèrement plus compact, avec ailes éventuelles. */
export const RIG_B: HorseRig = {
  hindNear: [[62, 100], [67, 117], [47, 143], [46, 169], [50, 183]],
  hindFar: [[78, 102], [79, 118], [69, 144], [75, 167], [80, 177]],
  foreNear: [[129, 104], [124, 124], [122, 152], [120, 171], [125, 185]],
  foreFar: [[145, 104], [141, 124], [138, 150], [137, 169], [142, 181]],
  belly: [[0, 116], [44, 116], [58, 118], [70, 118.5], [76, 120], [84, 125], [92, 128.5], [100, 130], [115, 130], [124, 126.5], [132, 129], [140, 126], [148, 121], [156, 115], [200, 115]],
  tailEdge: [[66, 48], [80, 50], [83, 52], [86, 49], [90, 46.4], [94, 44.6], [98, 43.6], [106, 43], [116, 43.4]],
  tail: [[52, 86], [36, 92], [31, 113], [31, 136], [22, 160]],
  neckBase: [129, 97],
  poll: [152, 50],
  headPivot: [150, 56],
  withers: [108, 83],
  mid: [97, 103],
  bellySeed: [[90, 130], [111, 131]],
  overlapHind: [42, 73, 94, 121],
  overlapFore: [113, 135, 100, 132],
  wing: {
    near: [[18, 8], [32, 8], [62, 28], [80, 34], [92, 40], [98, 50], [98, 63], [104, 73], [113, 82], [115, 88], [108, 97], [92, 99], [78, 97], [66, 90], [60, 80], [48, 73], [34, 64], [22, 52], [16, 34]],
    far: [[82, 8], [94, 12], [112, 32], [122, 48], [120, 60], [115, 76], [108, 78], [98, 64], [98, 50], [92, 40], [80, 34], [78, 20]],
    root: [112, 87],
  },
};

/** Christophe (sprite IA) : queue épaisse coulante à gauche, frontière queue/croupe adaptée. */
const RIG_CHRISTOPHE: HorseRig = {
  hindNear: [[52, 100], [54, 122], [47, 147], [44, 171], [46, 187]],
  hindFar: [[68, 102], [70, 122], [66, 146], [67, 170], [71, 183]],
  foreNear: [[127, 102], [121, 122], [121, 151], [119, 173], [124, 187]],
  foreFar: [[143, 102], [139, 122], [136, 150], [135, 171], [141, 183]],
  belly: [[0, 112], [38, 112], [52, 114], [66, 117], [72, 121], [80, 125], [88, 128], [96, 130], [113, 130], [122, 127], [130, 129], [138, 125], [147, 119], [156, 112], [200, 112]],
  tailEdge: [[58, 44], [74, 42], [86, 39], [98, 37], [112, 35], [126, 33], [142, 34], [158, 37], [170, 40]],
  tail: [[32, 84], [25, 102], [21, 124], [20, 144], [22, 158]],
  neckBase: [127, 94],
  poll: [155, 44],
  headPivot: [153, 50],
  withers: [106, 80],
  mid: [95, 100],
  bellySeed: [[62, 132], [84, 128], [108, 128]],
  // Graines patte arrière proche le long du boulet + queue au bout des mèches :
  // le contour de la jambe ne part plus avec la queue en animation.
  extraSeeds: [
    { label: 2, path: [[35, 156], [37, 164], [38, 172]] },
    { label: 1, path: [[24, 170], [24, 176]] },
  ],
  farExtend: 12,
  overlapHind: [34, 72, 92, 122],
  overlapFore: [110, 136, 98, 132],
};

/** Reindeer (sprite IA) : petit pompon de queue, ventre bas sous la guirlande, jambes du renne. */
const RIG_REINDEER: HorseRig = {
  hindNear: [[50, 102], [42, 125], [37, 149], [37, 170], [37, 186]],
  hindFar: [[64, 104], [63, 126], [63, 149], [65, 170], [68, 185]],
  foreNear: [[128, 106], [125, 128], [123, 152], [123, 172], [127, 187]],
  foreFar: [[145, 106], [143, 128], [142, 152], [143, 172], [148, 185]],
  belly: [[0, 118], [38, 118], [54, 122], [66, 127], [74, 131], [84, 134], [96, 135], [112, 134], [122, 130], [131, 132], [139, 128], [147, 122], [156, 116], [200, 116]],
  tailEdge: [[82, 40], [94, 37], [106, 36], [118, 34], [130, 30], [142, 26], [156, 24]],
  tail: [[34, 92], [29, 103], [28, 114], [28, 121], [30, 127]],
  neckBase: [127, 94],
  poll: [153, 46],
  headPivot: [151, 52],
  withers: [108, 82],
  mid: [97, 102],
  bellySeed: [[48, 136], [72, 135], [96, 134], [112, 133]],
  // Graine patte arrière proche (label 2) dans le haut de la cuisse : empêche la bande
  // gauche de la cuisse d'être classée « queue » (les touffes du pompon restent au-dessus).
  extraSeeds: [{ label: 2, path: [[35, 131], [33, 139]] }],
  farExtend: 12,
  overlapHind: [30, 72, 94, 130],
  overlapFore: [112, 142, 100, 134],
};

/** Nebula : planche B + anneau doré gardé dans le corps (l'arc avant était classé patte avant lointaine). */
const RIG_NEBULA: HorseRig = {
  hindNear: [[62, 100], [67, 117], [47, 143], [46, 169], [50, 183]],
  hindFar: [[78, 102], [79, 118], [69, 144], [75, 167], [80, 177]],
  foreNear: [[129, 104], [124, 124], [122, 152], [120, 171], [125, 185]],
  foreFar: [[145, 104], [141, 124], [138, 150], [137, 169], [142, 181]],
  belly: [[0, 116], [44, 116], [58, 118], [70, 118.5], [76, 120], [84, 125], [92, 128.5], [100, 130], [115, 130], [124, 126.5], [132, 129], [140, 126], [148, 121], [156, 115], [200, 115]],
  tailEdge: [[66, 48], [80, 50], [83, 52], [86, 49], [90, 46.4], [94, 44.6], [98, 43.6], [106, 43], [116, 43.4]],
  tail: [[52, 86], [36, 92], [31, 113], [31, 136], [22, 160]],
  neckBase: [129, 97],
  poll: [152, 50],
  headPivot: [150, 56],
  withers: [108, 83],
  mid: [97, 103],
  bellySeed: [[90, 130], [111, 131]],
  // Graine corps (label 6) sur l'arc avant de l'anneau doré, sous le ventre.
  extraSeeds: [{ label: 6, path: [[144, 128], [150, 130], [160, 132], [167, 133], [172, 130], [167, 127]] }],
  farExtend: 12,
  overlapHind: [42, 73, 94, 121],
  overlapFore: [113, 135, 100, 132],
};

/** Gabarits dédiés aux sprites dont la morphologie sort des planches génériques. */
export const RIG_OVERRIDES: Record<string, HorseRig> = { christophe: RIG_CHRISTOPHE, reindeer: RIG_REINDEER, nebula: RIG_NEBULA };

const enum Part {
  None = 0,
  Tail = 1,
  HindNear = 2,
  HindFar = 3,
  ForeNear = 4,
  ForeFar = 5,
  Body = 6,
  WingNear = 7,
  WingFar = 8,
}

export interface HorsePuppet {
  rig: HorseRig;
  body: MeshLayer | null;
  tail: MeshLayer | null;
  legs: (MeshLayer | null)[];
  wings: (MeshLayer | null)[];
}

const legList = (rig: HorseRig): LegJoints[] => [rig.hindNear, rig.hindFar, rig.foreNear, rig.foreFar];

/** Masque de la crinière et de la queue, utilisé pour les recolorations d'évolution. */
export function hairMask(_img: PixelImage, sheet: "a" | "b"): (x: number, y: number) => number {
  const rig = sheet === "a" ? RIG_A : RIG_B;
  const [wx, wy] = rig.withers;
  const [px, py] = rig.poll;
  const len = Math.hypot(px - wx, py - wy);
  const nx = (py - wy) / len;
  const ny = -(px - wx) / len;
  return (x, y) => {
    if (x < table(rig.tailEdge, y) && y > rig.tail[0][1] - 14 && y < rig.tail[4][1] + 14 && !(y > rig.belly[0][1] && x > rig.hindNear[2][0] - 8)) return 1;
    const d = (x - wx) * nx + (y - wy) * ny;
    const along = ((x - wx) * (px - wx) + (y - wy) * (py - wy)) / (len * len);
    if (along > 1.25 || x > px + 26) return 0;
    return smooth(-16, -4, d) * smooth(0, 0.1, along);
  };
}

/**
 * @param tailShift décale la frontière queue / croupe pour les morphologies massives.
 */
export function buildHorsePuppet(img: PixelImage, sheet: "a" | "b", winged: boolean, tailShift = 0, rigOverride?: HorseRig): HorsePuppet {
  const base = rigOverride ?? (sheet === "a" ? RIG_A : RIG_B);
  const rig: HorseRig = tailShift ? { ...base, tailEdge: base.tailEdge.map(([y, x]) => [y, x + tailShift] as const) } : base;
  const { w, h } = img;
  const wing = winged ? rig.wing : undefined;
  const legs = legList(rig);
  const free = (x: number, y: number) => y > table(rig.belly, x);

  const seedPaths = [
    { label: Part.Tail, path: rig.tail.slice(1) },
    { label: Part.HindNear, path: rig.hindNear.slice(1) },
    { label: Part.HindFar, path: rig.hindFar.slice(1) },
    { label: Part.ForeNear, path: rig.foreNear.slice(1) },
    { label: Part.ForeFar, path: rig.foreFar.slice(1) },
    { label: Part.Body, path: rig.bellySeed },
    ...(rig.extraSeeds ?? []),
  ];
  const labels = geodesicLabels(img, (x, y) => free(x, y) || (x < table(rig.tailEdge, y) && y > rig.tail[0][1] - 26), seedPaths);
  // Gabarits dédiés : les îlots déconnectés (bout de sabot, mèches…) prennent l'étiquette
  // de la graine la plus proche, au lieu du rectangle « queue » qui confondait pied et queue.
  const seedPts = rigOverride ? seedPaths.flatMap(({ label, path }) => path.map(([sx, sy]) => [label, sx, sy] as const)) : [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!(img.px[i] >>> 24)) continue;
      const isWing = wing && (inPolygon(x + 0.5, y + 0.5, wing.near) ? Part.WingNear : inPolygon(x + 0.5, y + 0.5, wing.far) ? Part.WingFar : 0);
      if (isWing) labels[i] = isWing;
      else if (!labels[i]) {
        if (seedPts.length && (free(x, y) || (x < table(rig.tailEdge, y) && y > rig.tail[0][1] - 26))) {
          let best = Infinity;
          let lab: number = Part.Body;
          for (const [sl, sx, sy] of seedPts) {
            const d = (x - sx) * (x - sx) + (y - sy) * (y - sy);
            if (d < best) { best = d; lab = sl; }
          }
          labels[i] = lab;
        } else
          labels[i] = x < table(rig.tailEdge, y) && y > rig.tail[0][1] - 26 && y < rig.tail[4][1] + 24 ? Part.Tail : Part.Body;
      }
    }

  const pick = (keep: (label: number, x: number, y: number) => boolean) => {
    const out = createImage(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (img.px[i] >>> 24 && keep(labels[i], x, y)) out.px[i] = img.px[i];
      }
    return out;
  };

  // Corps : on noircit la découpe des jambes proches pour garder un contour net en mouvement.
  const [hipX, hipY] = rig.hindNear[0];
  const croup = (x: number, y: number) => x < hipX && y > hipY && Math.hypot(x - hipX - 1, y - hipY + 5) > 21.5 - tailShift;
  const bodyImg = pick((l, x, y) => l === Part.Body && !croup(x, y));
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (labels[i] !== Part.Body || !bodyImg.px[i]) continue;
      if ([i - 1, i + 1, i + w].some((n) => labels[n] === Part.HindNear || labels[n] === Part.ForeNear)) bodyImg.px[i] = shade(img.px[i], 0.42);
    }
  if (wing) {
    // Le dos caché sous l'aile est reconstitué pour que l'aile puisse battre librement.
    const top = rig.withers[1] + 1;
    for (let x = 60; x < 116; x++) {
      let y = 104;
      while (y > top && labels[y * w + x] === Part.Body) y--;
      const ref = img.px[Math.min(h - 1, y + 4) * w + x];
      if (!(ref >>> 24)) continue;
      for (let yy = y; yy >= top; yy--) if (labels[yy * w + x] === Part.WingNear) bodyImg.px[yy * w + x] = shade(ref, yy <= top + 1 ? 0.4 : 0.86);
    }
  }

  const neckAxis = [rig.poll[0] - rig.neckBase[0], rig.poll[1] - rig.neckBase[1]];
  const neckLen2 = neckAxis[0] ** 2 + neckAxis[1] ** 2;
  const crestLen = Math.hypot(rig.poll[0] - rig.withers[0], rig.poll[1] - rig.withers[1]);
  const cnx = (rig.poll[1] - rig.withers[1]) / crestLen;
  const cny = -(rig.poll[0] - rig.withers[0]) / crestLen;

  const body = buildLayer(
    bodyImg,
    4,
    (x, y) => {
      const u = ((x - rig.neckBase[0]) * neckAxis[0] + (y - rig.neckBase[1]) * neckAxis[1]) / neckLen2;
      const head = smooth(rig.headPivot[0] - 6, rig.headPivot[0] + 7, x) * smooth(0.32, 0.56, u);
      const upper = smooth(0.34, 0.72, u);
      const lower = smooth(0, 0.36, u);
      return [(1 - head) * (1 - lower), (1 - head) * (lower - upper * lower), (1 - head) * upper * lower, head];
    },
    (x, y) => {
      const dx = x - rig.withers[0];
      const dy = y - rig.withers[1];
      const d = dx * cnx + dy * cny;
      const along = (dx * (rig.poll[0] - rig.withers[0]) + dy * (rig.poll[1] - rig.withers[1])) / (crestLen * crestLen);
      return [smooth(1, 17, d) * smooth(-0.35, -0.05, along) * (1 - smooth(0.98, 1.2, along)), along + d * 0.035];
    },
  );

  const chainWeights = (pts: readonly Pt[], pinned: boolean) => (x: number, y: number) => {
    const out: number[] = [];
    let k = 0;
    for (let s = 0; s < pts.length - 1; s++) {
      const [d, t] = segDist(x, y, pts[s], pts[s + 1]);
      if (s === 0) k = pinned ? 1 - smooth(0.05, 0.95, t) : 0;
      out.push(1 / (d * d + 1.2) ** 2);
    }
    const sum = out.reduce((a, b) => a + b, 0);
    return [k, ...out.map((v) => ((1 - k) * v) / sum)];
  };

  const tailImg = pick((l) => l === Part.Tail);
  const tail = buildLayer(tailImg, 5, chainWeights(rig.tail, true), (x, y) => {
    let best = 1e9;
    let along = 0;
    for (let s = 0; s < 4; s++) {
      const [d, t] = segDist(x, y, rig.tail[s], rig.tail[s + 1]);
      if (d < best) {
        best = d;
        along = (s + t) / 4;
      }
    }
    return [smooth(0.12, 0.9, along) * 0.9, along * 0.9];
  });

  const legLayers = legs.map((pts, i) => {
    const part = [Part.HindNear, Part.HindFar, Part.ForeNear, Part.ForeFar][i];
    const near = i === 0 || i === 2;
    const [ox, ox1, oy0, oy1] = i < 2 ? rig.overlapHind : rig.overlapFore;
    const ox0 = ox + (i < 2 ? tailShift : 0);
    const legImg = pick((l, x, y) => l === part || (near && l === Part.Body && x >= ox0 && x <= ox1 && y >= oy0 && y <= oy1));
    if (!near) {
      // La cuisse lointaine, cachée par le ventre, est prolongée vers le haut.
      for (let x = 0; x < w; x++) {
        const edge = Math.floor(table(rig.belly, x)) + 1;
        let y0 = edge;
        while (y0 < edge + 9 && !(legImg.px[y0 * w + x] >>> 24)) y0++;
        const ref = legImg.px[Math.min(h - 1, y0 + 3) * w + x];
        if (y0 >= edge + 9 || !(ref >>> 24)) continue;
        // Colonne continue seulement : un accessoire fin (anneau, guirlande) ne doit pas
        // déclencher un prolongement vertical (rectangle parasite devant l'anneau de Nebula).
        let cont = 0;
        while (y0 + cont < h && (legImg.px[(y0 + cont) * w + x] >>> 24)) cont++;
        if (cont < 12) continue;
        for (let y = y0; y > y0 - (rig.farExtend ?? 26) && y > 0; y--) legImg.px[y * w + x] = shade(ref, 0.92);
      }
    }
    return buildLayer(legImg, 5, chainWeights(pts, true));
  });

  const wingLayers = wing
    ? [Part.WingFar, Part.WingNear].map((part) =>
        buildLayer(pick((l) => l === part), 3, (x, y) => {
          const d = Math.hypot(x - wing.root[0], y - wing.root[1]);
          const pin = 1 - smooth(10, 44, d);
          const tip = smooth(56, 104, d);
          return [pin, (1 - pin) * (1 - tip), (1 - pin) * tip];
        }),
      )
    : [null, null];

  return { rig, body, tail, legs: legLayers, wings: wingLayers };
}

const sub = (a: Pt, b: Pt): [number, number] => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt): [number, number] => [a[0] + b[0], a[1] + b[1]];
const ang = (v: Pt): number => Math.atan2(v[1], v[0]);

/** Cinématique inverse à deux segments ; renvoie les rotations par rapport au repos. */
function twoBone(first: Pt, second: Pt, t: Pt): [number, number, number, number] {
  const l1 = Math.hypot(first[0], first[1]);
  const l2 = Math.hypot(second[0], second[1]);
  const raw = Math.hypot(t[0], t[1]);
  const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 3), l1 + l2 - 0.15);
  const k = d / (raw || 1);
  const tx = t[0] * k;
  const ty = t[1] * k;
  const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const a1 = Math.atan2(ty, tx) - Math.acos(cos);
  const second2: Pt = [tx - l1 * Math.cos(a1), ty - l1 * Math.sin(a1)];
  return [a1 - ang(first), ang(second2) - ang(second), tx, ty];
}

const wrap = (a: number): number => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

function solveLeg(j: LegJoints, hind: boolean, p: LegPose, root: Affine, rootRot: number): Affine[] {
  const [j0, j1, j2, j3, j4] = j;
  const origin = apply(root, j0[0], j0[1]);
  const planted: Pt = [j4[0] + p.dx, j4[1] + p.dy];
  const airborne = apply(root, j4[0] + p.dx, j4[1] + p.dy);
  const hoof: Pt = [lerp(planted[0], airborne[0], p.free), lerp(planted[1], airborne[1], p.free)];
  const hoofRot = p.rot * RAD + rootRot * p.free;
  const pastern = sub(j4, j3);
  const fetlock = sub(hoof, rotateVec(pastern[0], pastern[1], hoofRot));
  const upper = sub(j1, j0);
  const lower = sub(j2, j1);
  const cannon = sub(j3, j2);
  if (hind) {
    // Appareil réciproque : le fémur et le canon restent parallèles.
    const [a, b] = twoBone(add(upper, cannon), lower, sub(fetlock, origin));
    const stifle = add(origin, rotateVec(upper[0], upper[1], a));
    const hock = add(stifle, rotateVec(lower[0], lower[1], b));
    const fet = add(hock, rotateVec(cannon[0], cannon[1], a));
    return [root, rigid(j0, origin, a), rigid(j1, stifle, b), rigid(j2, hock, a), rigid(j3, fet, hoofRot)];
  }
  const swing = wrap(ang(sub(hoof, origin)) - ang(sub(j4, j0)));
  const shoulder = lerp(rootRot, swing, 0.55);
  const elbow = add(origin, rotateVec(upper[0], upper[1], shoulder));
  const [a, b] = twoBone(lower, cannon, sub(fetlock, elbow));
  const knee = add(elbow, rotateVec(lower[0], lower[1], a));
  const fet = add(knee, rotateVec(cannon[0], cannon[1], b));
  return [root, rigid(j0, origin, shoulder), rigid(j1, elbow, a), rigid(j2, knee, b), rigid(j3, fet, hoofRot)];
}

/** Marges ajoutées autour de la cellule 200×200 pour laisser de la place aux mouvements. */
export const HORSE_FRAME = { w: 296, h: 262, padX: 48, padY: 58 } as const;

export function renderHorse(puppet: HorsePuppet, pose: HorsePose): PixelImage {
  const { rig } = puppet;
  const out = createImage(HORSE_FRAME.w, HORSE_FRAME.h);
  const px = HORSE_FRAME.padX;
  const py = HORSE_FRAME.padY;
  const rot = pose.rot * RAD;
  const pivot: Pt = pose.pivot === "hip" ? rig.hindNear[0] : pose.pivot === "shoulder" ? rig.foreNear[0] : rig.mid;
  const root = rigid(pivot, [pivot[0] + pose.x, pivot[1] + pose.y], rot);

  // Encolure en deux segments, puis tête.
  const n = pose.neck * RAD;
  const base = apply(root, rig.neckBase[0], rig.neckBase[1]);
  const neckA = rigid(rig.neckBase, base, rot + n * 0.55);
  const midNeck: Pt = [lerp(rig.neckBase[0], rig.poll[0], 0.45), lerp(rig.neckBase[1], rig.poll[1], 0.45)];
  const neckB = rigid(midNeck, apply(neckA, midNeck[0], midNeck[1]), rot + n);
  const head = rigid(rig.headPivot, apply(neckB, rig.headPivot[0], rig.headPivot[1]), rot + n + pose.head * RAD);

  // Queue : chaîne de quatre os, rotations exprimées dans le repère du monde.
  const tailBones: Affine[] = [root];
  let joint = apply(root, rig.tail[0][0], rig.tail[0][1]);
  for (let s = 0; s < 4; s++) {
    const r = pose.tail[s] * RAD + rot * (s === 0 ? 0.8 : 0.35);
    tailBones.push(rigid(rig.tail[s], joint, r));
    const v = sub(rig.tail[s + 1], rig.tail[s]);
    joint = add(joint, rotateVec(v[0], v[1], r));
  }

  const legs = legList(rig).map((j, i) => solveLeg(j, i < 2, pose.legs[i], root, rot));
  const wave = { amp: pose.mane.amp, phase: pose.mane.phase, wind: pose.mane.wind };

  if (puppet.wings[0] && rig.wing) drawLayer(out, puppet.wings[0], wingBones(rig.wing.root, root, rot, pose.wing, 0.92), px, py);
  if (puppet.legs[1]) drawLayer(out, puppet.legs[1], legs[1], px, py);
  if (puppet.legs[3]) drawLayer(out, puppet.legs[3], legs[3], px, py);
  if (puppet.tail) drawLayer(out, puppet.tail, tailBones, px, py, { ...wave, amp: wave.amp * 0.8, wind: wave.wind * 0.3 });
  if (puppet.body) drawLayer(out, puppet.body, [root, neckA, neckB, head], px, py, wave);
  if (puppet.legs[0]) drawLayer(out, puppet.legs[0], legs[0], px, py);
  if (puppet.legs[2]) drawLayer(out, puppet.legs[2], legs[2], px, py);
  if (puppet.wings[1] && rig.wing) drawLayer(out, puppet.wings[1], wingBones(rig.wing.root, root, rot, pose.wing, 1), px, py);
  return out;
}

function wingBones(rootPt: Pt, root: Affine, rot: number, wing: readonly [number, number], k: number): Affine[] {
  const at = apply(root, rootPt[0], rootPt[1]);
  const inner = rigid(rootPt, at, rot + wing[0] * k * RAD);
  const elbow: Pt = [rootPt[0] - 34, rootPt[1] - 42];
  const outer = rigid(elbow, apply(inner, elbow[0], elbow[1]), rot + (wing[0] + wing[1]) * k * RAD);
  return [root, inner, outer];
}

/** Position au sol du centre du cheval, dans le repère de la frame. */
export const horseAnchor = (sheet: "a" | "b"): Pt =>
  sheet === "a" ? [HORSE_FRAME.padX + 92, HORSE_FRAME.padY + 188] : [HORSE_FRAME.padX + 95, HORSE_FRAME.padY + 185];

