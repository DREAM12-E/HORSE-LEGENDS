/** Règles de progression : statistiques, puissance, coûts et récompenses. Fonctions pures. */
import { ROLE, RARITY, STAT_KEYS, type Rarity, type StatKey, type Stats } from "../data/core";
import { GEAR_RARITIES, SLOT, type GearRarity, type RelicKey, type Reward, type Slot } from "../data/economy";
import { HORSE, type HorseDef, type SkillDef } from "../data/horses";
import { SYNERGIES, TALENT_SLOTS, synergyBonus, synergyStates, talentMods, type RunSpec, type SynergyBonus, type TalentKey } from "../data/mechanics";

export interface OwnedHorse {
  key: string;
  level: number;
  xp: number;
  /** Étoiles de fusion (0..5). */
  stars: number;
  /** Stade d'évolution (0..2). */
  stage: number;
  copies: number;
  skillLevel: number;
  passiveLevel: number;
  /** Branches choisies à chaque évolution (rang 2 si deux fois la même). */
  talents: (TalentKey | null)[];
  /** Bonus de statistiques réglés dans le panel administrateur (ajout plat). */
  bonus?: Partial<Stats>;
}

/** Talents vides, pour les chevaux créés avant la refonte. */
export const noTalents = (): (TalentKey | null)[] => Array.from({ length: TALENT_SLOTS }, () => null);
export const talentsOf = (h: Pick<OwnedHorse, "talents">): (TalentKey | null)[] =>
  Array.from({ length: TALENT_SLOTS }, (_, i) => h.talents?.[i] ?? null);

export interface OwnedGear {
  id: number;
  slot: Slot;
  rarity: GearRarity;
  level: number;
  roll: number;
  horse: string | null;
  /** Pouvoir unique d'une relique (équipement Secret). */
  relic: RelicKey | null;
}

export const LEVEL_CAPS = [20, 40, 60] as const;
export const STAGE_POWER = [1, 1.25, 1.6] as const;
export const MAX_STARS = 5;
export const FUSION_COST = [1, 2, 3, 4, 6] as const;
export const SKILL_MAX = 10;

export const levelCap = (stage: number): number => LEVEL_CAPS[Math.min(2, stage)];

/** Niveau maximal d'un cheval (palier de la 3e étape). */
export const MAX_LEVEL = LEVEL_CAPS[2];

/** Un cheval au niveau max débloque son titre pour l'éleveur. */
export const isMaxLevel = (h: OwnedHorse): boolean => h.level >= MAX_LEVEL;

/** Expérience nécessaire pour passer du niveau `level` au suivant. */
export const xpToNext = (level: number): number => Math.round(24 * level ** 1.45);
/** Coût en pièces d'un point d'expérience à l'entraînement. */
export const trainCost = (h: Pick<OwnedHorse, "level" | "xp">, levels: number, cap: number): { levels: number; coins: number } => {
  let xp = -h.xp;
  let l = h.level;
  while (l < cap && l - h.level < levels) xp += xpToNext(l++);
  return { levels: l - h.level, coins: Math.ceil(Math.max(0, xp) * 0.9) };
};

/** Ajoute de l'expérience en respectant le plafond d'évolution. */
export function gainXp(h: Pick<OwnedHorse, "level" | "xp" | "stage">, amount: number): { level: number; xp: number; gained: number } {
  const cap = levelCap(h.stage);
  let { level, xp } = h;
  const start = level;
  if (level >= cap) return { level, xp: 0, gained: 0 };
  xp += amount;
  while (level < cap && xp >= xpToNext(level)) xp -= xpToNext(level++);
  if (level >= cap) xp = 0;
  return { level, xp, gained: level - start };
}

export function gearBonus(g: Pick<OwnedGear, "slot" | "rarity" | "level" | "roll">): Partial<Stats> {
  const def = SLOT[g.slot];
  const base = def.values[GEAR_RARITIES.indexOf(g.rarity)];
  const main = base * (0.75 + g.roll / 200) * (1 + g.level * 0.1);
  const out: Partial<Stats> = { [def.stat]: main };
  // Le sceau secondaire apparaît sur les pièces Épiques et mieux.
  if (GEAR_RARITIES.indexOf(g.rarity) >= 2) out[def.bonus] = (out[def.bonus] ?? 0) + base * 0.22 * (1 + g.level * 0.06);
  return out;
}

export function horseStats(h: OwnedHorse, gear: readonly OwnedGear[]): Stats {
  const def = HORSE[h.key];
  const base = ROLE[def.role].base;
  const growth = 1 + 0.07 * (h.level - 1);
  const rank = RARITY[def.rarity].power * STAGE_POWER[h.stage] * (1 + 0.1 * h.stars);
  const pct: Stats = { hp: 0, atk: 0, def: 0, spd: 0, crit: 0 };
  for (const g of gear) {
    if (g.horse !== h.key) continue;
    const b = gearBonus(g);
    for (const k of STAT_KEYS) pct[k] += b[k] ?? 0;
  }
  if (def.passive.kind === "stat" && def.passive.stat) pct[def.passive.stat] += passiveValue(def, h.passiveLevel);
  const scaled = (k: StatKey) => base[k] * (def.tuning[k] ?? 1) * rank * growth * (1 + pct[k] / 100);
  const bonus = h.bonus ?? {};
  return {
    hp: Math.max(1, Math.round(scaled("hp")) + (bonus.hp ?? 0)),
    atk: Math.max(0, Math.round(scaled("atk")) + (bonus.atk ?? 0)),
    def: Math.max(0, Math.round(scaled("def")) + (bonus.def ?? 0)),
    spd: Math.max(1, Math.round(base.spd * (def.tuning.spd ?? 1) * (1 + pct.spd / 100)) + (bonus.spd ?? 0)),
    crit: Math.max(0, Math.round(base.crit * (def.tuning.crit ?? 1) + pct.crit + h.stage * 2) + (bonus.crit ?? 0)),
  };
}

export interface TeamSynergy extends SynergyBonus {}

/** Synergies actives d'une équipe, à partir du groupe et de la collection. */
export function teamSynergy(team: readonly (string | null)[], collection: number): TeamSynergy {
  return synergyBonus(synergyStates(team, collection), team);
}

/** Statistiques réellement utilisées en combat (synergies comprises). */
export function effectiveStats(h: OwnedHorse, gear: readonly OwnedGear[], synergy?: TeamSynergy | null): Stats {
  const base = horseStats(h, gear);
  const talent = talentMods(talentsOf(h));
  if (!synergy) return { ...base, hp: Math.round(base.hp * talent.hp) };
  return {
    hp: Math.round(base.hp * synergy.all * synergy.hp * talent.hp),
    atk: Math.round(base.atk * synergy.all * synergy.atk),
    def: Math.round(base.def * synergy.all),
    spd: Math.round(base.spd * synergy.all),
    crit: Math.round(base.crit * synergy.all),
  };
}

export const statPower = (s: Stats): number => s.hp * 0.26 + s.atk * 3.1 + s.def * 2.1 + s.spd * 0.5 + s.crit * 2;

export function horsePower(h: OwnedHorse, gear: readonly OwnedGear[], synergy?: TeamSynergy | null): number {
  const t = talentMods(talentsOf(h));
  return Math.round(statPower(effectiveStats(h, gear, synergy)) * (1 + (h.skillLevel - 1) * 0.02 + (h.passiveLevel - 1) * 0.015) * (1 + (t.power - 1) * 0.5 + t.hits * 0.06) * (1 + 0.1 * gear.filter((g) => g.horse === h.key && g.relic).length));
}

/** Puissance d'équipe, synergies comprises. */
export const teamPower = (horses: readonly OwnedHorse[], gear: readonly OwnedGear[], team: readonly (string | null)[], collection = horses.length): number => {
  const syn = teamSynergy(team, collection);
  return team.reduce((sum, key) => {
    const h = key ? horses.find((x) => x.key === key) : undefined;
    return sum + (h ? horsePower(h, gear, syn) : 0);
  }, 0);
};

/** Compétences : +9 % par niveau ; passifs : +10 % par niveau. */
export const skillFactor = (level: number): number => 1 + (level - 1) * 0.09;
export const passiveValue = (def: HorseDef, level: number): number => Math.round(def.passive.value * (1 + (level - 1) * 0.1) * 10) / 10;

export function describeSkill(skill: SkillDef, level: number): string {
  const f = skillFactor(level);
  const values: Record<string, number> = { degats: Math.round(skill.power * f * 100) };
  for (const e of skill.effects) {
    if (e.kind === "soin") values.soin = Math.round(e.power * f * 100);
    if (e.kind === "bouclier") values.bouclier = Math.round(e.power * f * 100);
    if (e.kind === "buff") values.buff = Math.round(e.value * f * 100);
    if (e.kind === "ralenti") values.ralenti = Math.round(e.value * 100);
    if (e.kind === "brise") values.brise = Math.round(e.value * 100);
    if (e.kind === "volVie") values.vol = Math.round(e.value * 100);
    if (e.kind === "energie") values.energie = e.value;
    if (e.kind === "etourdi" || e.kind === "gel") values.chance = Math.round(e.chance * 100);
  }
  return skill.text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? "?"));
}

export const describePassive = (def: HorseDef, level: number): string => def.passive.text.replace("{v}", String(passiveValue(def, level)));

/* ------------------------------------------------------------------- Coûts */
export const skillCost = (level: number): { coins: number; tokens: number } => ({ coins: 350 * level * level, tokens: 3 + level * 3 });
export const evolveCost = (stage: number): { coins: number; essence: number; astral: number } =>
  stage === 0 ? { coins: 6000, essence: 10, astral: 0 } : { coins: 45000, essence: 25, astral: 5 };
export const gearCost = (rarity: GearRarity, level: number): number => Math.round(140 * (GEAR_RARITIES.indexOf(rarity) + 1) ** 1.6 * (level + 1) ** 1.35);
export const gearValue = (g: Pick<OwnedGear, "rarity" | "level">): number => Math.round(220 * (GEAR_RARITIES.indexOf(g.rarity) + 1) ** 1.9 + g.level * 90);

/** Récompenses d'un run, quel que soit le mode. */
export interface RunRewards {
  coins: number;
  horseXp: number;
  playerXp: number;
  first: Reward;
  gearChance: number;
  /** Chance de relique (%). */
  relicChance: number;
}

export function runRewards(run: RunSpec, won: boolean): RunRewards {
  const k = won ? 1 : 0.22;
  return {
    coins: Math.round((run.coins * k) / 10) * 10,
    horseXp: Math.round(run.xp * (won ? 1 : 0.25)),
    playerXp: won ? 20 + run.rank * 3 + (run.mode === "histoire" ? 0 : 30) : 5,
    first: run.reward,
    gearChance: run.mode === "histoire" || run.mode === "noel" ? 0.22 : 0.55,
    relicChance: run.relic,
  };
}

export const playerXpToNext = (level: number): number => 80 + level * 45;

/* ------------------------------------------------------------ Invocations */
export const SUMMON_COST = { 1: 100, 10: 900 } as const;
export const PITY = { legendaire: 50, mythique: 180 } as const;

/** `luck` multiplie les chances de certaines raretés (portails des mondes mythiques). */
export function rollRarity(random: () => number, min: Rarity = "commun", luck: Partial<Record<Rarity, number>> = {}): Rarity {
  const rate = (r: Rarity) => RARITY[r].rate * (luck[r] ?? 1);
  const order: Rarity[] = ["xmas", "secret", "mythique", "legendaire", "epique", "rare", "commun"];
  const allowed = order.slice(0, order.indexOf(min) + 1);
  const total = allowed.reduce((s, r) => s + rate(r), 0);
  let roll = random() * total;
  for (const r of allowed) {
    roll -= rate(r);
    if (roll < 0) return r;
  }
  return min;
}

/** Récolte passive de l'écurie. */
export const IDLE_CAP_HOURS = 10;
export const idleRate = (clearedStages: number): number => Math.round(160 * (1 + clearedStages * 0.22));

/** Probabilités réelles d'un portail (%), chance du monde comprise. */
export function portalRates(luck: Partial<Record<Rarity, number>> = {}): Record<Rarity, number> {
  const raw = Object.entries(RARITY).map(([r, i]) => [r, i.rate * (luck[r as Rarity] ?? 1)] as const);
  const total = raw.reduce((s, [, v]) => s + v, 0);
  return Object.fromEntries(raw.map(([r, v]) => [r, (v / total) * 100])) as Record<Rarity, number>;
}
