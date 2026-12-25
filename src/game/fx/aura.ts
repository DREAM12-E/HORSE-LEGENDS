/** Aura d'un cheval : signature visuelle propre à chaque monture, utilisée lors des évolutions et améliorations. */
import { ELEMENT, rarityIndex, type Rarity } from "../data/core";
import type { HorseDef } from "../data/horses";

export type AuraKind = "braises" | "flocons" | "petales" | "etincelles" | "halo" | "brume" | "guirlande";

export interface AuraSpec {
  kind: AuraKind;
  colors: readonly [string, string, string];
  /** Nombre d'anneaux concentriques (1 à 3 selon rareté/stade). */
  rings: number;
  /** Nombre de particules scintillantes. */
  particles: number;
  /** Durées de rotation des anneaux (secondes). */
  spinOuter: number;
  spinInner: number;
  /** Graine déterministe propre au cheval (positions, délais). */
  seed: number;
  festive: boolean;
}

const toHex = (rgb: readonly [number, number, number]): string =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

function hashKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const KIND_BY_ELEMENT: Record<HorseDef["element"], AuraKind> = {
  feu: "braises",
  givre: "flocons",
  nature: "petales",
  foudre: "etincelles",
  lumiere: "halo",
  ombre: "brume",
};

/** Signature d'aura d'un cheval, stable d'une visite à l'autre. */
export function auraFor(def: HorseDef, stage = 0): AuraSpec {
  const festive = def.nameTheme === "xmas" || def.rarity === "xmas";
  const g = ELEMENT[def.element];
  const seed = hashKey(def.key);
  const rarityBoost = rarityIndex(def.rarity as Rarity);
  if (festive) {
    return {
      kind: "guirlande",
      colors: ["#ff4455", "#ffd166", "#ffffff"],
      rings: 3,
      particles: 22,
      spinOuter: 7 + (seed % 3),
      spinInner: 5 + (seed % 4),
      seed,
      festive: true,
    };
  }
  return {
    kind: KIND_BY_ELEMENT[def.element],
    colors: [toHex(g.mid), toHex(g.light), toHex(g.deep)],
    rings: Math.min(3, 1 + (rarityBoost >= 3 ? 1 : 0) + (stage >= 2 ? 1 : 0) + (rarityBoost >= 5 ? 1 : 0)),
    particles: 8 + rarityBoost * 2 + stage * 4,
    spinOuter: 9 + (seed % 7),
    spinInner: 6 + (seed % 5),
    seed,
    festive: false,
  };
}

/** Générateur pseudo-aléatoire déterministe à partir de la graine du cheval. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
