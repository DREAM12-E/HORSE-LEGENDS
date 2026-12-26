/**
 * Mécaniques de jeu : formation, synergies, altérations et réactions, talents,
 * modificateurs d'étape et modes. Données et calculs purs, partagés client / serveur.
 */
import { ELEMENT, ELEMENT_BONUS, RARITY, ROLE, STAT_KEYS, elementFactor, rarityIndex, type Element, type Rarity, type Role, type Stats } from "./core";
import type { Reward } from "./economy";
import { HORSE, type HorseDef } from "./horses";
import { ENEMY, NOEL_REGION, REGIONS, STAGES_PER_REGION, type RegionDef } from "./world";

/* ------------------------------------------------------- 1. Formation */
export type Row = 0 | 1;
export const ROW_LABEL = ["1re ligne", "2e ligne"] as const;
/** Les deux premières places forment la ligne de front. */
export const rowOf = (slot: number): Row => (slot < 2 ? 0 : 1);
/** Ligne avant : on encaisse et on frappe au contact. Ligne arrière : on frappe de loin, plus fort. */
export const ROW_DEALT = [1.06, 1.1] as const;
export const ROW_TAKEN = [1.12, 0.94] as const;
/** Part maximale de dégâts qu'un gardien peut absorber pour sa ligne arrière. */
export const COVER_MAX = 0.5;

/* ------------------------------------------------------- 2. Synergies */
export type SynergyKey = "resonance" | "equilibre" | "sang" | "legion";

export interface SynergyDef {
  key: SynergyKey;
  name: string;
  icon: string;
  text: string;
  /** Paliers : [seuil, bonus en %]. */
  tiers: readonly (readonly [number, number])[];
}

export const SYNERGIES: readonly SynergyDef[] = [
  { key: "resonance", name: "Résonance élémentaire", icon: "nature", text: "Chevaux d'un même élément dans l'équipe : dégâts de cet élément et énergie.", tiers: [[3, 10], [4, 15], [5, 22]] },
  { key: "equilibre", name: "Équilibre des rôles", icon: "banner", text: "Rôles distincts dans l'équipe : toutes les statistiques.", tiers: [[3, 5], [4, 8], [5, 12]] },
  { key: "sang", name: "Sang noble", icon: "star", text: "Rareté moyenne de l'équipe : attaque et vitalité.", tiers: [[3, 8], [4, 13], [5, 20]] },
  { key: "legion", name: "Légion du bestiaire", icon: "book", text: "Chevaux différents découverts : toutes les statistiques.", tiers: [[8, 3], [16, 5], [24, 8]] },
];

export interface SynergyState {
  key: SynergyKey;
  name: string;
  icon: string;
  text: string;
  /** Valeur mesurée et prochain palier. */
  value: number;
  tier: number;
  bonus: number;
  next: number;
  detail: string;
}

/** Puissance d'une synergie à partir de l'équipe et de la collection. */
export function synergyStates(team: readonly (string | null)[], collection: number): SynergyState[] {
  const members = team.flatMap((k) => (k ? [HORSE[k]] : []));
  const byElement = new Map<Element, number>();
  const roles = new Set<Role>();
  let rareSum = 0;
  for (const m of members) {
    byElement.set(m.element, (byElement.get(m.element) ?? 0) + 1);
    roles.add(m.role);
    rareSum += rarityIndex(m.rarity);
  }
  const best = Math.max(0, ...byElement.values());
  const bestElement = [...byElement].find(([, n]) => n === best)?.[0];
  const avgRarity = members.length ? rareSum / members.length : 0;
  const measures: Record<SynergyKey, { value: number; detail: string }> = {
    resonance: { value: best, detail: bestElement ? `${best} × ${ELEMENT[bestElement].label}` : "—" },
    equilibre: { value: roles.size, detail: `${roles.size} rôle${roles.size > 1 ? "s" : ""}` },
    sang: { value: avgRarity, detail: avgRarity ? RARITY[tierRarity(avgRarity)].label : "—" },
    legion: { value: collection, detail: `${collection} découvert${collection > 1 ? "s" : ""}` },
  };
  return SYNERGIES.map((s) => {
    const m = measures[s.key];
    let tier = 0;
    let bonus = 0;
    for (let i = 0; i < s.tiers.length; i++) if (m.value >= s.tiers[i][0]) { tier = i + 1; bonus = s.tiers[i][1]; }
    const nextTier = s.tiers[tier];
    return { ...s, value: m.value, detail: m.detail, tier, bonus, next: nextTier ? nextTier[0] : s.tiers[s.tiers.length - 1][0] };
  });
}

const RARITY_BY_INDEX: readonly Rarity[] = ["commun", "rare", "epique", "legendaire", "mythique", "secret", "xmas"];
const tierRarity = (avg: number): Rarity => RARITY_BY_INDEX[Math.max(0, Math.min(5, Math.round(avg)))];

export interface SynergyBonus {
  /** Multiplicateur appliqué à toutes les statistiques. */
  all: number;
  atk: number;
  hp: number;
  /** Dégâts élémentaires et regen d'énergie de l'élément dominant. */
  element: Element | null;
  elementDamage: number;
  energy: number;
}

export function synergyBonus(states: readonly SynergyState[], team: readonly (string | null)[]): SynergyBonus {
  const get = (k: SynergyKey) => states.find((s) => s.key === k)?.bonus ?? 0;
  const members = team.flatMap((k) => (k ? [HORSE[k]] : []));
  const byElement = new Map<Element, number>();
  for (const m of members) byElement.set(m.element, (byElement.get(m.element) ?? 0) + 1);
  const best = Math.max(0, ...byElement.values());
  const element = ([...byElement].find(([, n]) => n === best)?.[0] ?? null) as Element | null;
  const res = get("resonance");
  return {
    all: 1 + (get("equilibre") + get("legion")) / 100,
    atk: 1 + get("sang") / 100,
    hp: 1 + get("sang") / 200,
    element: res > 0 ? element : null,
    elementDamage: 1 + res / 100,
    energy: 1 + res / 66,
  };
}

/* ---------------------------------------- 3. Altérations et réactions */
/** Altérations majeures : elles se combinent entre elles. */
export const ALTERATIONS = ["brulure", "poison", "gel", "etourdi", "marque", "ebloui"] as const;
export type Alteration = (typeof ALTERATIONS)[number];

/** Altération signature appliquée par les compétences de chaque élément. */
export const ELEMENT_STATUS: Partial<Record<Element, Alteration>> = {
  feu: "brulure",
  nature: "poison",
  givre: "gel",
  foudre: "etourdi",
  ombre: "marque",
  lumiere: "ebloui",
};

export type ReactionKey = "choc" | "conduction" | "toxique" | "faille" | "crepuscule";

export interface ReactionDef {
  key: ReactionKey;
  name: string;
  text: string;
  color: string;
  /** Couple d'altérations déclencheur, dans n'importe quel ordre. */
  pair: readonly [Alteration, Alteration];
  /** Multiplicateur d'attaque du déclencheur, 0 = aucun dégât direct. */
  power: number;
  /** Consomme les deux altérations. */
  consume: boolean;
}

export const REACTIONS: readonly ReactionDef[] = [
  { key: "choc", name: "Choc thermique", text: "Le gel éclate sous la flamme : dégâts et étourdissement.", color: "#ffd08a", pair: ["gel", "brulure"], power: 1.35, consume: true },
  { key: "conduction", name: "Conduction", text: "La glace conduit la foudre à tous les ennemis.", color: "#9fe4ff", pair: ["gel", "etourdi"], power: 0.55, consume: true },
  { key: "toxique", name: "Nuage toxique", text: "Le feu embrase le poison : plus long, plus violent.", color: "#c8f07a", pair: ["brulure", "poison"], power: 0, consume: false },
  { key: "faille", name: "Faille", text: "Une cible marquée subit des altérations critiques.", color: "#e0a8ff", pair: ["marque", "poison"], power: 0, consume: false },
  { key: "crepuscule", name: "Crépuscule", text: "L'ombre et la lumière s'annihilent : dégâts purs.", color: "#fff2c4", pair: ["ebloui", "marque"], power: 1.7, consume: true },
];

export const reactionOf = (a: string, b: string): ReactionDef | undefined =>
  REACTIONS.find((r) => (r.pair[0] === a && r.pair[1] === b) || (r.pair[0] === b && r.pair[1] === a));

/* -------------------------------------------------------- 4. Talents */
export type TalentKey = "assaut" | "endurance" | "arcane";

export interface TalentMods {
  /** Multiplicateur de puissance de la compétence. */
  power: number;
  /** Impacts additionnels. */
  hits: number;
  /** Multiplicateur de vitalité. */
  hp: number;
  /** Bouclier offert à l'équipe au lancement (% des PV du lanceur). */
  shield: number;
  /** Bonus aux chances d'altération (points). */
  status: number;
  /** Multiplicateur de gain d'énergie. */
  energy: number;
  /** Multiplicateur du délai entre deux attaques. */
  cooldown: number;
  /** Soigne une part des dégâts infligés. */
  lifesteal: number;
}

export interface TalentDef {
  key: TalentKey;
  name: string;
  icon: string;
  color: string;
  text: (rank: number) => string;
  mods: (rank: number) => TalentMods;
}

const T = (power = 1, hits = 0, hp = 1, shield = 0, status = 0, energy = 1, cooldown = 1, lifesteal = 0): TalentMods => ({ power, hits, hp, shield, status, energy, cooldown, lifesteal });

export const TALENTS: readonly TalentDef[] = [
  {
    key: "assaut", name: "Assaut", icon: "swords", color: "#ff8a5c",
    text: (r) => `Compétence +${12 * r} % de puissance et ${r} impact${r > 1 ? "s" : ""} de plus.`,
    mods: (r) => T(1 + 0.12 * r, r),
  },
  {
    key: "endurance", name: "Endurance", icon: "shield", color: "#7fd0ff",
    text: (r) => `+${9 * r} % de vitalité et un bouclier de ${4 * r} % pour l'équipe à chaque compétence.`,
    mods: (r) => T(1, 0, 1 + 0.09 * r, 0.04 * r),
  },
  {
    key: "arcane", name: "Arcane", icon: "bolt", color: "#c79dff",
    text: (r) => `Altérations +${10 * r} points de chance, énergie +${12 * r} %, attaques ${6 * r} % plus rapides.`,
    mods: (r) => T(1, 0, 1, 0, 10 * r, 1 + 0.12 * r, 1 - 0.06 * r),
  },
];

export const TALENT: Record<TalentKey, TalentDef> = Object.fromEntries(TALENTS.map((t) => [t.key, t])) as Record<TalentKey, TalentDef>;
export const TALENT_SLOTS = 2;

/** Fusionne les talents choisis : deux fois la même branche donne un rang 2. */
export function talentMods(talents: readonly (TalentKey | null)[]): TalentMods {
  const ranks = new Map<TalentKey, number>();
  for (const t of talents) if (t) ranks.set(t, (ranks.get(t) ?? 0) + 1);
  const out = T();
  for (const [key, rank] of ranks) {
    const m = TALENT[key].mods(rank);
    out.power *= m.power;
    out.hits += m.hits;
    out.hp *= m.hp;
    out.shield += m.shield;
    out.status += m.status;
    out.energy *= m.energy;
    out.cooldown *= m.cooldown;
    out.lifesteal += m.lifesteal;
  }
  return out;
}

export const talentLabel = (talents: readonly (TalentKey | null)[], slot: number): string | null => {
  const key = talents[slot];
  if (!key) return null;
  const rank = talents.filter((t) => t === key).length;
  return `${TALENT[key].name} ${rank}`;
};

/* ------------------------------------------- 5. Modificateurs d'étape */
export interface StageMods {
  key: string;
  name: string;
  text: string;
  icon: string;
  /** Multiplicateurs appliqués aux ennemis. */
  eAtk: number;
  eDef: number;
  eSpd: number;
  eCrit: number;
  /** Multiplicateurs appliqués à l'équipe du joueur. */
  aHeal: number;
  aCrit: number;
  /** Ennemis supplémentaires par vague. */
  extra: number;
  /** Toutes les vagues deviennent élite. */
  eliteEvery: number;
}

const NO_MODS: Omit<StageMods, "key" | "name" | "text" | "icon"> = { eAtk: 1, eDef: 1, eSpd: 1, eCrit: 1, aHeal: 1, aCrit: 1, extra: 0, eliteEvery: 0 };

export const STAGE_MODS: readonly StageMods[] = [
  { ...NO_MODS, key: "calme", name: "Terrain dégagé", text: "Aucune particularité.", icon: "map" },
  { ...NO_MODS, key: "rage", name: "Rage sauvage", text: "Les ennemis frappent 20 % plus fort.", icon: "sword", eAtk: 1.2 },
  { ...NO_MODS, key: "carapace", name: "Peau dure", text: "Les ennemis ont 25 % de défense en plus.", icon: "shield", eDef: 1.25 },
  { ...NO_MODS, key: "vent", name: "Vents contraires", text: "Les ennemis sont 15 % plus rapides.", icon: "speed", eSpd: 1.15 },
  { ...NO_MODS, key: "brume", name: "Brume épaisse", text: "Critiques réduits de 40 % pour tout le monde.", icon: "wind", eCrit: 0.4, aCrit: 0.6 },
  { ...NO_MODS, key: "essaim", name: "Essaim", text: "Un ennemi de plus dans chaque vague.", icon: "skull", extra: 1 },
  { ...NO_MODS, key: "elite", name: "Meute d'élite", text: "La moitié des ennemis sont d'élite.", icon: "crown", eliteEvery: 2 },
  { ...NO_MODS, key: "legion", name: "Légion d'élite", text: "Tous les ennemis sont d'élite.", icon: "crown", eliteEvery: 1 },
  { ...NO_MODS, key: "sacre", name: "Sol sacré", text: "Les soins de votre équipe sont doublés.", icon: "heart", aHeal: 2 },
];

/** Choix déterministe : la même étape a toujours le même modificateur. */
export function modsFor(rank: number): StageMods {
  if (rank < 3) return STAGE_MODS[0];
  // Les modificateurs les plus rudes n'arrivent qu'une fois le joueur bien équipé.
  const pool = STAGE_MODS.slice(1).filter((m) => (m.key === "essaim" ? rank >= 15 : m.key === "legion" ? rank >= 45 : true));
  return pool[(rank * 7 + Math.floor(rank / 5)) % pool.length];
}

export const modsLabel = (m: StageMods) => (m.key === "calme" ? null : `${m.name} — ${m.text}`);

/* --------------------------------------------------------- 6. Modes */
export type GameMode = "histoire" | "infini" | "boss" | "defi" | "noel";

export interface ModeDef {
  key: GameMode;
  name: string;
  icon: string;
  text: string;
  color: string;
}

export const MODES: readonly ModeDef[] = [
  { key: "histoire", name: "Histoire", icon: "map", text: "Neuf mondes de plus en plus rares, dix étapes chacun.", color: "#7fd66b" },
  { key: "infini", name: "Vagues Infinies", icon: "skull", text: "Des vagues sans fin. La chute ramène à la vague 1, mais rien n'est perdu.", color: "#c79dff" },
  { key: "boss", name: "Assaut de Boss", icon: "crown", text: "Les neuf boss des mondes, en trois difficultés.", color: "#ff7a4a" },
  { key: "defi", name: "Défi du Jour", icon: "quest", text: "Un combat modifié chaque jour, récompensé une fois.", color: "#ffd257" },
  { key: "noel", name: "Noël", icon: "gift", text: "Le Village de Sucre d'Orge : seuls les méchants de Noël y rôdent. Événement XMAS DAYS.", color: "#ff5a6e" },
];

export const MODE: Record<GameMode, ModeDef> = Object.fromEntries(MODES.map((m) => [m.key, m])) as Record<GameMode, ModeDef>;

/** Vagues d'un palier infini : cinq vagues, de plus en plus denses. */
export function endlessWaves(tier: number, region: RegionDef): { enemy: string; elite: boolean }[][] {
  const counts = [2, 3, 3, 4, tier % 5 === 4 ? 1 : 5];
  return counts.map((count, w) => {
    if (count === 1) return [{ enemy: region.boss, elite: false }];
    return Array.from({ length: count }, (_, i) => ({
      enemy: region.mobs[(i + w + tier) % region.mobs.length],
      elite: tier > 2 && (i + w + tier) % 3 === 0,
    }));
  });
}

/** Palier infini : rampe raide, le mur arrive quand la croissance ne suit plus. */
export const endlessScale = (tier: number): number => 2.3 * 1.22 ** (tier - 1);

/** Vagues d'un assaut de boss. */
export function bossRushWaves(bossIndex: number, difficulty: number): { enemy: string; elite: boolean }[][] {
  const region = REGIONS[bossIndex];
  const m = (i: number) => region.mobs[i % region.mobs.length];
  const boss = [{ enemy: region.boss, elite: false }];
  if (difficulty === 1) return [boss];
  if (difficulty === 2) return [[{ enemy: m(0), elite: true }, { enemy: m(2), elite: false }], boss];
  return [[{ enemy: m(0), elite: true }, { enemy: m(1), elite: true }], [{ enemy: m(2), elite: true }, { enemy: m(1), elite: false }], boss];
}

/** L'assaut de boss suit la courbe d'histoire du royaume correspondant. */
export const bossScale = (bossIndex: number, difficulty: number): number => enemyScaleAt(9 + bossIndex * 10) * [1.06, 1.28, 1.6][difficulty - 1];

export const BOSS_DIFFICULTY = ["Normal", "Héroïque", "Mythique"] as const;

/** Défi du jour : un modificateur et une région qui tournent avec la date. */
export function dailyChallenge(day: string, frontierRank = 12): { mods: StageMods; region: RegionDef; rank: number; seed: number } {
  const seed = [...day].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const mild = STAGE_MODS.filter((m) => m.key !== "legion");
  const mods = mild[1 + (seed % (mild.length - 1))];
  // Le royaume attaqué reste proche du front atteint par le joueur.
  const region = REGIONS[Math.min(REGIONS.length - 1, Math.max(0, Math.min(seed % REGIONS.length, Math.floor(frontierRank / 10))))];
  return { mods, region, rank: Math.max(4, Math.min(89, Math.round(frontierRank * 1.02 - 3.5))), seed };
}

export interface WaveUnitRef {
  enemy: string;
  elite: boolean;
}

/** Construit les vagues d'un combat, quel que soit le mode. */
export interface RunSpec {
  mode: GameMode;
  region: RegionDef;
  label: string;
  waves: WaveUnitRef[][];
  scale: number;
  mods: StageMods;
  /** Récompense de victoire, hors butin aléatoire. */
  reward: Reward;
  coins: number;
  xp: number;
  /** Chance de relique (%). */
  relic: number;
  /** Rang d'équivalence histoire, pour la difficulté et les gains. */
  rank: number;
  /** Numéro d'étape dans le monde de Noël (mode `noel` uniquement). */
  stage?: number;
}

export function buildRun(
  mode: GameMode,
  opts: { stage?: number; tier?: number; boss?: number; difficulty?: number; day?: string; frontier: number },
): RunSpec {
  if (mode === "histoire") {
    const regionIndex = Math.min(REGIONS.length - 1, Math.floor((opts.stage ? opts.stage - 1 : 0) / STAGES_PER_REGION));
    const region = REGIONS[regionIndex];
    const stage = ((opts.stage ?? 1) - 1) % STAGES_PER_REGION + 1;
    const rank = regionIndex * STAGES_PER_REGION + stage - 1;
    const mods = modsFor(rank);
    const isBoss = stage === STAGES_PER_REGION;
    const counts = [2, 2, 3, 2, 3, 3, 3, 3, 3, 3][stage - 1] + mods.extra;
    const waveCount = isBoss ? 3 : Math.max(2, Math.min(3, 1 + Math.floor(stage / 4)));
    const waves: WaveUnitRef[][] = Array.from({ length: waveCount }, (_, w) => {
      const last = w === waveCount - 1;
      if (isBoss && last) return [{ enemy: region.boss, elite: false }];
      const n = last ? counts : Math.max(1, counts - 1);
      return Array.from({ length: n }, (_, i) => {
        const enemy = region.mobs[(i + w + stage) % region.mobs.length];
        const half = mods.eliteEvery === 2 && (i + w) % 2 === 1;
        return { enemy, elite: enemy !== region.boss && (mods.eliteEvery === 1 || half || (stage >= 5 && (i + w) % 4 === 3)) };
      });
    });
    const g = 1.072 ** rank;
    return {
      mode, region, label: `${regionIndex + 1}-${stage} · ${isBoss ? `${region.name}, le boss` : region.stages[stage - 1]}`,
      waves, scale: enemyScaleAt(rank), mods, rank,
      reward: isBoss ? { gems: 200 + regionIndex * 60, tokens: 25 + regionIndex * 6, items: { essence: 4 + regionIndex, ...(regionIndex > 1 ? { astral: regionIndex - 1 } : {}) }, gear: { count: 1, min: regionIndex > 6 ? "mythique" : regionIndex > 2 ? "legendaire" : "epique" }, ...(regionIndex === REGIONS.length - 1 ? { relic: 1 } : {}) } : { gems: 30 + regionIndex * 5, tokens: stage % 5 === 0 ? 10 : 3, ...(stage % 3 === 0 ? { items: { essence: 2 } } : {}) },
      relic: (region.relic ?? 0) * (isBoss ? 3 : 1),
      coins: Math.round((280 * g * (isBoss ? 2.6 : 1)) / 10) * 10,
      xp: Math.round(115 * 1.075 ** rank * (isBoss ? 2 : 1)),
    };
  }
  if (mode === "infini") {
    const tier = Math.max(1, opts.tier ?? 1);
    // Le palier puise dans les régions déjà traversées.
    const regionIndex = Math.min(REGIONS.length - 1, Math.floor((tier - 1) / 4));
    const region = REGIONS[regionIndex];
    const waves = endlessWaves(tier, region);
    const rank = Math.min(59, 8 + tier * 2);
    return {
      mode, region, label: `Palier ${tier}`, waves, scale: endlessScale(tier), mods: modsFor(tier + 20), rank,
      reward: { gems: 40 + tier * 12, tokens: 6 + tier * 2, ...(tier % 5 === 0 ? { gear: { count: 1, min: tier > 14 ? "legendaire" : "epique" } as const } : {}), ...(tier % 3 === 0 ? { items: { essence: 3 } } : {}) },
      relic: tier < 8 ? 0 : Math.min(3, tier * 0.08),
      coins: Math.round(420 * 1.13 ** tier), xp: Math.round(190 * 1.11 ** tier),
    };
  }
  if (mode === "boss") {
    const index = Math.max(0, Math.min(REGIONS.length - 1, opts.boss ?? 0));
    const difficulty = Math.max(1, Math.min(3, opts.difficulty ?? 1));
    const region = REGIONS[index];
    const rank = 10 + index * 10;
    return {
      mode, region, label: `${ENEMY[region.boss].name} · ${BOSS_DIFFICULTY[difficulty - 1]}`,
      waves: bossRushWaves(index, difficulty), scale: bossScale(index, difficulty), mods: difficulty === 3 ? STAGE_MODS.find((m) => m.key === "legion")! : STAGE_MODS[0], rank,
      reward: { gems: 150 * difficulty + index * 40, tokens: 20 * difficulty, gear: { count: 1, min: difficulty === 3 ? "mythique" : difficulty === 2 ? "legendaire" : "epique" }, items: { astral: difficulty } },
      relic: (region.relic ?? 0) * [1.5, 3, 5][difficulty - 1],
      coins: Math.round(2600 * difficulty * 1.35 ** index), xp: Math.round(900 * difficulty * 1.3 ** index),
    };
  }
  if (mode === "noel") {
    // Événement XMAS DAYS : uniquement des ennemis de Noël, jamais ceux du jeu normal.
    const stage = Math.max(1, Math.min(STAGES_PER_REGION, opts.stage ?? 1));
    const u = (enemy: string, elite = false): WaveUnitRef => ({ enemy, elite });
    const waves: WaveUnitRef[][] = [
      [[u("husky-noel"), u("husky-noel")], [u("husky-noel"), u("phoque-noel")]],
      [[u("loup-arctique-noel"), u("hibou-noel")], [u("phoque-noel"), u("loup-arctique-noel"), u("husky-noel")]],
      [[u("phoque-noel"), u("hibou-noel")], [u("husky-noel", true), u("phoque-noel"), u("hibou-noel")]],
      [[u("loup-arctique-noel"), u("hibou-noel"), u("phoque-noel")], [u("loup-arctique-noel", true), u("hibou-noel")]],
      [[u("husky-noel"), u("loup-arctique-noel")], [u("ours-polaire-noel"), u("phoque-noel")]],
      [[u("hibou-noel"), u("hibou-noel"), u("phoque-noel")], [u("loup-arctique-noel", true), u("hibou-noel"), u("husky-noel")]],
      [[u("husky-noel"), u("hibou-noel")], [u("cerf-noel"), u("loup-arctique-noel")]],
      [[u("loup-arctique-noel"), u("phoque-noel"), u("hibou-noel")], [u("husky-noel", true), u("loup-arctique-noel", true), u("phoque-noel")]],
      [[u("husky-noel"), u("phoque-noel")], [u("loup-arctique-noel"), u("hibou-noel")], [u("mammouth-noel")]],
      [[u("hibou-noel"), u("husky-noel")], [u("rouge-gorge-geant"), u("phoque-noel")]],
    ][stage - 1];
    const bossStage = stage === 5 || stage === 7 || stage === 9 || stage === 10;
    // La difficulté suit l'avancée dans l'histoire : l'événement reste jouable à tout niveau.
    const rank = Math.min(68, Math.max(4, Math.min(59, opts.frontier ?? 4)) + (stage - 1));
    const g = 1.07 ** rank;
    return {
      mode, region: NOEL_REGION, label: `Noël ${stage} · ${NOEL_REGION.stages[stage - 1]}`, waves, scale: enemyScaleAt(rank), mods: modsFor(rank), rank, stage,
      reward: { gems: 40 + stage * 10, tokens: bossStage ? 18 : stage % 2 ? 6 : 4, ...(stage % 3 === 0 ? { items: { essence: 2 } } : {}), ...(bossStage ? { gear: { count: 1, min: "epique" } as const } : {}) },
      relic: stage === STAGES_PER_REGION ? 1.5 : 0,
      coins: Math.round((300 * g * (bossStage ? 2 : 1)) / 10) * 10,
      xp: Math.round(120 * 1.075 ** rank * (bossStage ? 2 : 1)),
    };
  }
  const day = opts.day ?? new Date().toISOString().slice(0, 10);
  const d = dailyChallenge(day, opts.frontier);
  const rank = d.rank;
  const region = d.region;
  const waves: WaveUnitRef[][] = [
    Array.from({ length: 3 }, (_, i) => ({ enemy: region.mobs[i % region.mobs.length], elite: true })),
    Array.from({ length: 4 }, (_, i) => ({ enemy: region.mobs[(i + 1) % region.mobs.length], elite: d.mods.eliteEvery !== 0 && i % 2 === (d.mods.eliteEvery === 2 ? 1 : 0) })),
    [{ enemy: region.boss, elite: false }],
  ];
  return {
    mode, region, label: `${region.name} · ${d.mods.name}`, waves, scale: enemyScaleAt(rank) * 1.05, mods: d.mods, rank,
    reward: { gems: 260, tokens: 45, items: { astral: 2, essence: 6 }, gear: { count: 1, min: "legendaire" } },
    relic: 1,
    coins: 12000, xp: 2600,
  };
}

/** Tickets cadeaux gagnés par une victoire dans le Village de Sucre d'Orge. */
export function xmasTicketsFor(stage: number, firstClear: boolean): number {
  const base = [6, 8, 10, 12, 20, 14, 22, 16, 26, 30][Math.max(0, Math.min(STAGES_PER_REGION - 1, stage - 1))];
  return firstClear ? base : Math.max(3, Math.round(base * 0.45));
}

/** Montée en force des ennemis : vive au début, puis régulière. */
/**
 * Montée en force des ennemis, calibrée sur les équipes attendues dans chaque royaume.
 * Les deux derniers royaumes sont légèrement adoucis : la progression du joueur y est
 * plus lente (chevaux rares, équipements chers) et le mur serait infranchissable.
 */
export function enemyScaleAt(rank: number): number {
  // Au-delà du sixième monde, les chevaux ont atteint leur plafond : la pente s'adoucit.
  const base = Math.min(59, rank);
  const beyond = Math.max(0, rank - 59);
  return 1.61 * 1.064 ** base * (1 + 0.32 * Math.min(1, base / 9)) * (base > 39 ? 0.82 : 1) * 1.042 ** beyond;
}

/** Durcissement d'une vague à l'autre. */
export const waveFactor = (index: number, total: number): number => 1 + (total > 1 ? (0.07 * index) / (total - 1) : 0);

/** Puissance conseillée pour un run, calculée sur la vague la plus lourde. */
export function recommendedFor(run: RunSpec): number {
  const heaviest = Math.max(
    ...run.waves.map((w, i) =>
      w.reduce((sum, u) => {
        const e = ENEMY[u.enemy];
        const s = applyMods(e.stats, run.mods);
        return sum + statPower({ ...s, hp: s.hp * run.scale * waveFactor(i, run.waves.length) * (e.boss ? 0.42 : 1) }) * (u.elite ? 1.7 : 1);
      }, 0),
    ),
  );
  return Math.round((heaviest * (run.waves.length > 1 ? 1.05 : 1.3)) / 10) * 10;
}

const statPower = (s: Stats): number => s.hp * 0.26 + s.atk * 3.1 + s.def * 2.1 + s.spd * 0.5 + s.crit * 2;

export function applyMods(stats: Stats, mods: StageMods): Stats {
  return { hp: stats.hp, atk: Math.round(stats.atk * mods.eAtk), def: Math.round(stats.def * mods.eDef), spd: Math.round(stats.spd * mods.eSpd), crit: Math.round(stats.crit * mods.eCrit) };
}

/** Facteur élémentaire enrichi : avantage + résonance de l'équipe. */
export function damageFactor(attacker: Element, defender: Element, synergy: { element: Element | null; elementDamage: number }): number {
  const base = elementFactor(attacker, defender);
  const res = synergy.element === attacker ? synergy.elementDamage : 1;
  return base * res;
}

export { ELEMENT_BONUS, STAT_KEYS, ROLE };
export type { HorseDef };
