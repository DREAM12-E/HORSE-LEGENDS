/**
 * Animations des chevaux, décrites comme des fonctions du temps normalisé [0..1].
 * Le même jeu d'animations fonctionne pour toutes les races du bestiaire.
 */
import type { HorsePose, LegPose } from "./horse-rig";
import { clamp01, lerp } from "./mesh";

export type HorseAnimName = "idle" | "run" | "attack" | "cast" | "hit" | "ko";
export type AttackStyle = "stomp" | "charge" | "kick";

export interface AnimDef {
  frames: number;
  fps: number;
  loop: boolean;
  pose: (t: number) => HorsePose;
  /** Portion de l'animation jouée en miroir (demi-tour de la ruade). */
  mirror?: (t: number) => boolean;
}

const TAU = Math.PI * 2;
const REST: LegPose = { dx: 0, dy: 0, rot: 0, free: 0 };

/** Interpolation adoucie entre des clés [temps, valeur]. */
export function track(t: number, keys: readonly (readonly [number, number])[]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const k = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      return lerp(keys[i - 1][1], keys[i][1], k * k * (3 - 2 * k));
    }
  return keys[keys.length - 1][1];
}

const leg = (t: number, dx: K, dy: K, rot: K, free: K): LegPose => ({
  dx: track(t, dx),
  dy: track(t, dy),
  rot: track(t, rot),
  free: clamp01(track(t, free)),
});
type K = readonly (readonly [number, number])[];
const ZERO: K = [[0, 0]];

const idle: AnimDef = {
  frames: 12,
  fps: 9,
  loop: true,
  pose: (t) => {
    const s = Math.sin(TAU * t);
    return {
      x: 0,
      y: -0.7 + s * 0.7,
      rot: s * 0.35,
      pivot: "mid",
      neck: Math.sin(TAU * t - 0.7) * 2.6,
      head: Math.sin(TAU * t - 1.5) * 3,
      legs: [REST, REST, REST, REST],
      tail: [Math.sin(TAU * t) * 3, Math.sin(TAU * t - 0.7) * 5, Math.sin(TAU * t - 1.5) * 8, Math.sin(TAU * t - 2.3) * 12],
      mane: { amp: 2.1, phase: t, wind: 0.6 },
      wing: [Math.sin(TAU * t - 0.4) * 5 + 1, Math.sin(TAU * t - 1.3) * 6],
    };
  },
};

function gallopLeg(t: number, phase: number, land: number, lift: number, height: number, fold: number): LegPose {
  const duty = 0.27;
  const p = (((t - phase) % 1) + 1) % 1;
  if (p < duty) {
    const s = p / duty;
    return { dx: lerp(land, lift, s), dy: 0, rot: lerp(-6, 26, s * s), free: 0 };
  }
  const s = (p - duty) / (1 - duty);
  const reach = s < 0.8 ? lerp(lift, land + 12, (s / 0.8) ** 1.15) : lerp(land + 12, land, (s - 0.8) / 0.2);
  const up = Math.sin(Math.PI * s ** 0.78);
  return { dx: reach, dy: -height * up, rot: track(s, [[0, 30], [0.28, fold], [0.6, fold * 0.55], [0.86, -14], [1, -6]]), free: 0 };
}

const run: AnimDef = {
  frames: 10,
  fps: 19,
  loop: true,
  pose: (t) => ({
    x: 0,
    y: -2.5 - 5 * Math.cos(TAU * (t - 0.9)),
    rot: 5.5 * Math.sin(TAU * (t - 0.33)),
    pivot: "mid",
    neck: 13 + 8 * Math.sin(TAU * (t - 0.3)),
    head: -7 - 6 * Math.sin(TAU * (t - 0.38)),
    legs: [
      gallopLeg(t, 0.0, 38, -30, 27, 62),
      gallopLeg(t, 0.13, 34, -32, 27, 62),
      gallopLeg(t, 0.44, 32, -34, 36, 92),
      gallopLeg(t, 0.57, 32, -34, 38, 92),
    ],
    tail: [
      10 + 4 * Math.sin(TAU * t),
      46 + 7 * Math.sin(TAU * t - 0.8),
      62 + 10 * Math.sin(TAU * t - 1.7),
      66 + 15 * Math.sin(TAU * t - 2.6),
    ],
    mane: { amp: 4.2, phase: t, wind: 4.5 },
    wing: [-6 + 15 * Math.sin(TAU * t - 0.6), 12 * Math.sin(TAU * t - 1.6)],
  }),
};

const cast: AnimDef = {
  frames: 14,
  fps: 15,
  loop: false,
  pose: (t) => ({
    x: track(t, [[0, 0], [0.12, -3], [0.4, -15], [0.66, -13], [0.86, 5], [1, 0]]),
    y: track(t, [[0, 0], [0.12, 5], [0.4, 3], [0.66, 2], [0.86, 5], [1, 0]]),
    rot: track(t, [[0, 0], [0.12, 4], [0.4, -37], [0.66, -35], [0.86, 4], [1, 0]]),
    pivot: "hip",
    neck: track(t, [[0, 0], [0.12, 12], [0.4, 3], [0.55, -4], [0.7, 6], [0.86, 14], [1, 0]]),
    head: track(t, [[0, 0], [0.12, 6], [0.4, 14], [0.55, 4], [0.7, 12], [1, 0]]),
    legs: [
      leg(t, [[0, 0], [0.3, 6], [0.8, 6], [1, 0]], ZERO, ZERO, ZERO),
      leg(t, [[0, 0], [0.3, -4], [0.8, -4], [1, 0]], ZERO, ZERO, ZERO),
      leg(t, [[0, 0], [0.18, 6], [0.38, 22], [0.5, 34], [0.6, 20], [0.7, 32], [0.86, 4], [1, 0]], [[0, 0], [0.18, -14], [0.38, -44], [0.5, -36], [0.6, -46], [0.7, -26], [0.86, 0], [1, 0]], [[0, 0], [0.18, 40], [0.38, 92], [0.5, 46], [0.6, 88], [0.7, 30], [0.86, 0], [1, 0]], [[0, 0], [0.16, 1], [0.74, 1], [0.86, 0], [1, 0]]),
      leg(t, [[0, 0], [0.18, 4], [0.38, 30], [0.5, 16], [0.6, 30], [0.7, 24], [0.86, 6], [1, 0]], [[0, 0], [0.18, -16], [0.38, -34], [0.5, -48], [0.6, -36], [0.7, -34], [0.86, 0], [1, 0]], [[0, 0], [0.18, 50], [0.38, 44], [0.5, 96], [0.6, 46], [0.7, 50], [0.86, 0], [1, 0]], [[0, 0], [0.16, 1], [0.74, 1], [0.86, 0], [1, 0]]),
    ],
    tail: [track(t, [[0, 0], [0.4, 10], [0.86, 16], [1, 0]]), track(t, [[0, 0], [0.4, 18], [0.86, 34], [1, 0]]), track(t, [[0, 0], [0.4, 12], [0.7, 26], [0.9, 40], [1, 0]]), track(t, [[0, 0], [0.4, 4], [0.7, 30], [0.9, 48], [1, 0]])],
    mane: { amp: 4, phase: t * 2, wind: track(t, [[0, 0.6], [0.4, 4], [0.86, -2], [1, 0.6]]) },
    wing: [track(t, [[0, 0], [0.12, -20], [0.4, 26], [0.55, 8], [0.7, 24], [0.86, -16], [1, 0]]), track(t, [[0, 0], [0.16, -14], [0.44, 18], [0.6, 2], [0.74, 16], [0.9, -8], [1, 0]])],
  }),
};

const stomp: AnimDef = {
  frames: 10,
  fps: 18,
  loop: false,
  pose: (t) => ({
    x: track(t, [[0, 0], [0.14, -7], [0.42, -2], [0.52, 6], [0.68, 20], [0.82, 14], [1, 0]]),
    y: track(t, [[0, 0], [0.14, 5], [0.42, 0], [0.68, 6], [0.82, 4], [1, 0]]),
    rot: track(t, [[0, 0], [0.14, 3], [0.42, -29], [0.52, -25], [0.68, 8], [0.82, 5], [1, 0]]),
    pivot: "hip",
    neck: track(t, [[0, 0], [0.14, 8], [0.42, -6], [0.68, 22], [0.82, 14], [1, 0]]),
    head: track(t, [[0, 0], [0.42, 14], [0.68, 8], [1, 0]]),
    legs: [
      leg(t, [[0, 0], [0.4, 8], [0.68, 2], [1, 0]], ZERO, ZERO, ZERO),
      leg(t, [[0, 0], [0.4, 0], [0.68, 6], [1, 0]], ZERO, ZERO, ZERO),
      leg(t, [[0, 0], [0.16, 6], [0.42, 26], [0.55, 38], [0.68, 26], [0.86, 18], [1, 0]], [[0, 0], [0.16, -12], [0.42, -46], [0.55, -34], [0.68, 0], [1, 0]], [[0, 0], [0.16, 40], [0.42, 94], [0.55, 34], [0.68, 0], [1, 0]], [[0, 0], [0.16, 1], [0.56, 1], [0.68, 0], [1, 0]]),
      leg(t, [[0, 0], [0.16, 4], [0.42, 18], [0.55, 32], [0.7, 20], [0.86, 12], [1, 0]], [[0, 0], [0.16, -16], [0.42, -50], [0.55, -40], [0.72, 0], [1, 0]], [[0, 0], [0.16, 50], [0.42, 98], [0.55, 46], [0.72, 0], [1, 0]], [[0, 0], [0.16, 1], [0.58, 1], [0.72, 0], [1, 0]]),
    ],
    tail: [track(t, [[0, 0], [0.42, 8], [0.7, 20], [1, 0]]), track(t, [[0, 0], [0.42, 10], [0.7, 44], [1, 0]]), track(t, [[0, 0], [0.42, 0], [0.72, 56], [1, 0]]), track(t, [[0, 0], [0.42, -8], [0.76, 64], [1, 0]])],
    mane: { amp: 3.6, phase: t * 1.5, wind: track(t, [[0, 0.6], [0.42, 1], [0.68, 6], [1, 0.6]]) },
    wing: [track(t, [[0, 0], [0.14, -14], [0.42, 24], [0.68, -20], [1, 0]]), track(t, [[0, 0], [0.18, -10], [0.46, 14], [0.72, -14], [1, 0]])],
  }),
};

const charge: AnimDef = {
  frames: 9,
  fps: 18,
  loop: false,
  pose: (t) => ({
    x: track(t, [[0, 0], [0.24, -13], [0.5, 26], [0.66, 28], [1, 0]]),
    y: track(t, [[0, 0], [0.24, 7], [0.5, 1], [0.66, 3], [1, 0]]),
    rot: track(t, [[0, 0], [0.24, 2], [0.5, 5], [0.66, 4], [1, 0]]),
    pivot: "mid",
    neck: track(t, [[0, 0], [0.24, 20], [0.42, 34], [0.54, 18], [0.66, 6], [1, 0]]),
    head: track(t, [[0, 0], [0.24, 14], [0.42, 16], [0.54, -14], [0.7, -10], [1, 0]]),
    legs: [
      leg(t, [[0, 0], [0.24, -2], [0.5, -26], [0.7, -20], [0.84, 0], [1, 0]], [[0, 0], [0.7, 0], [0.84, -9], [1, 0]], [[0, 0], [0.5, 22], [0.84, 30], [1, 0]], ZERO),
      leg(t, [[0, 0], [0.24, 6], [0.5, -18], [0.7, -12], [0.84, 4], [1, 0]], [[0, 0], [0.62, 0], [0.78, -9], [1, 0]], [[0, 0], [0.5, 18], [0.78, 30], [1, 0]], ZERO),
      leg(t, [[0, 0], [0.24, 4], [0.4, 30], [0.54, 40], [0.7, 24], [1, 0]], [[0, 0], [0.24, -8], [0.4, -26], [0.54, 0], [1, 0]], [[0, 0], [0.24, 30], [0.4, 54], [0.54, -6], [1, 0]], ZERO),
      leg(t, [[0, 0], [0.24, -2], [0.44, 20], [0.58, 32], [0.74, 18], [1, 0]], [[0, 0], [0.24, 0], [0.44, -30], [0.6, 0], [1, 0]], [[0, 0], [0.24, 0], [0.44, 66], [0.6, -4], [1, 0]], ZERO),
    ],
    tail: [track(t, [[0, 0], [0.5, 12], [1, 0]]), track(t, [[0, 0], [0.24, 8], [0.54, 50], [1, 0]]), track(t, [[0, 0], [0.24, 0], [0.58, 66], [1, 0]]), track(t, [[0, 0], [0.24, -8], [0.62, 74], [1, 0]])],
    mane: { amp: 3.8, phase: t * 1.5, wind: track(t, [[0, 0.6], [0.24, -1], [0.5, 7], [1, 0.6]]) },
    wing: [track(t, [[0, 0], [0.24, 16], [0.52, -26], [1, 0]]), track(t, [[0, 0], [0.28, 12], [0.56, -18], [1, 0]])],
  }),
};

const kick: AnimDef = {
  frames: 10,
  fps: 17,
  loop: false,
  mirror: (t) => t > 0.13 && t < 0.88,
  pose: (t) => ({
    x: track(t, [[0, 0], [0.3, 6], [0.52, -10], [0.66, -8], [1, 0]]),
    y: track(t, [[0, 0], [0.24, 8], [0.52, -4], [0.66, -3], [0.84, 5], [1, 0]]),
    rot: track(t, [[0, 0], [0.24, -4], [0.52, 24], [0.66, 22], [0.84, -2], [1, 0]]),
    pivot: "shoulder",
    neck: track(t, [[0, 0], [0.24, -4], [0.52, 16], [0.66, 14], [1, 0]]),
    head: track(t, [[0, 0], [0.52, -8], [1, 0]]),
    legs: [
      leg(t, [[0, 0], [0.24, 14], [0.38, 18], [0.52, -52], [0.64, -50], [0.84, 0], [1, 0]], [[0, 0], [0.24, 0], [0.38, -26], [0.52, -44], [0.64, -40], [0.84, 0], [1, 0]], [[0, 0], [0.38, 50], [0.52, 74], [0.64, 78], [0.84, 0], [1, 0]], [[0, 0], [0.26, 0], [0.36, 1], [0.7, 1], [0.84, 0], [1, 0]]),
      leg(t, [[0, 0], [0.24, 6], [0.38, 6], [0.54, -58], [0.66, -54], [0.86, 0], [1, 0]], [[0, 0], [0.24, 0], [0.38, -28], [0.54, -52], [0.66, -46], [0.86, 0], [1, 0]], [[0, 0], [0.38, 54], [0.54, 80], [0.66, 80], [0.86, 0], [1, 0]], [[0, 0], [0.26, 0], [0.36, 1], [0.72, 1], [0.86, 0], [1, 0]]),
      leg(t, [[0, 0], [0.5, -4], [1, 0]], ZERO, ZERO, ZERO),
      leg(t, [[0, 0], [0.5, 4], [1, 0]], ZERO, ZERO, ZERO),
    ],
    tail: [track(t, [[0, 0], [0.5, 26], [1, 0]]), track(t, [[0, 0], [0.5, 62], [0.7, 50], [1, 0]]), track(t, [[0, 0], [0.5, 84], [0.72, 64], [1, 0]]), track(t, [[0, 0], [0.5, 96], [0.76, 70], [1, 0]])],
    mane: { amp: 3.8, phase: t * 1.5, wind: track(t, [[0, 0.6], [0.5, -4], [1, 0.6]]) },
    wing: [track(t, [[0, 0], [0.24, -10], [0.52, 22], [1, 0]]), track(t, [[0, 0], [0.28, -8], [0.56, 14], [1, 0]])],
  }),
};

const hit: AnimDef = {
  frames: 5,
  fps: 16,
  loop: false,
  pose: (t) => ({
    x: track(t, [[0, -3], [0.25, -9], [1, 0]]),
    y: track(t, [[0, 1], [0.25, 4], [1, 0]]),
    rot: track(t, [[0, -3], [0.25, -7], [1, 0]]),
    pivot: "hip",
    neck: track(t, [[0, -8], [0.25, -17], [0.6, 4], [1, 0]]),
    head: track(t, [[0, -6], [0.25, -13], [0.6, 6], [1, 0]]),
    legs: [REST, REST, REST, REST],
    tail: [0, track(t, [[0, 10], [0.4, 26], [1, 0]]), track(t, [[0, 14], [0.4, 36], [1, 0]]), track(t, [[0, 18], [0.4, 44], [1, 0]])],
    mane: { amp: 4, phase: t, wind: track(t, [[0, -4], [0.4, 4], [1, 0.6]]) },
    wing: [track(t, [[0, 10], [0.3, 20], [1, 0]]), 6],
  }),
};

const ko: AnimDef = {
  frames: 9,
  fps: 12,
  loop: false,
  pose: (t) => ({
    x: track(t, [[0, 0], [0.2, -6], [1, 2]]),
    y: track(t, [[0, 0], [0.2, 2], [0.75, 46], [1, 48]]),
    rot: track(t, [[0, 0], [0.2, -8], [0.5, 12], [0.75, 4], [1, 2]]),
    pivot: "mid",
    neck: track(t, [[0, 0], [0.2, -14], [0.5, 10], [0.85, 46], [1, 50]]),
    head: track(t, [[0, 0], [0.5, 6], [1, 10]]),
    legs: [
      leg(t, [[0, 0], [1, 22]], [[0, 0], [1, 0]], [[0, 0], [1, 20]], ZERO),
      leg(t, [[0, 0], [1, 10]], [[0, 0], [1, 0]], [[0, 0], [1, 20]], ZERO),
      leg(t, [[0, 0], [0.4, -8], [1, -22]], [[0, 0], [1, 0]], [[0, 0], [0.5, 50], [1, 82]], ZERO),
      leg(t, [[0, 0], [0.4, -6], [1, -16]], [[0, 0], [1, 0]], [[0, 0], [0.5, 50], [1, 82]], ZERO),
    ],
    tail: [0, track(t, [[0, 0], [1, 34]]), track(t, [[0, 0], [1, 56]]), track(t, [[0, 0], [1, 66]])],
    mane: { amp: 2 * (1 - t), phase: t, wind: 0 },
    wing: [track(t, [[0, 0], [1, -30]]), track(t, [[0, 0], [1, -22]])],
  }),
};

export const ATTACKS: Record<AttackStyle, AnimDef> = { stomp, charge, kick };

export const horseAnims = (style: AttackStyle): Record<HorseAnimName, AnimDef> => ({
  idle,
  run,
  attack: ATTACKS[style],
  cast,
  hit,
  ko,
});
