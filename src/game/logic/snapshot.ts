/** Formes d'échange entre le serveur et le client. */
import type { Rarity } from "../data/core";
import type { HorseDef } from "../data/horses";
import type { Counters, GearRarity, ItemKey, RelicKey, Slot, XmasOverride } from "../data/economy";
import { REGIONS, STAGES_PER_REGION, stageRank } from "../data/world";
import type { OwnedGear, OwnedHorse } from "./progression";

export interface DailyState {
  day: string;
  counters: Counters;
  claimed: string[];
  bought: Record<string, number>;
}

/** Progression des modes de jeu. */
export interface PlayerRecords {
  /** Vagues infinies : meilleur palier atteint et palier courant. */
  endless: { best: number; tier: number };
  /** Assaut de boss : difficulté vaincue par index de région. */
  boss: Record<string, number>;
  /** Jour du dernier défi remporté. */
  daily: string;
  /** Compteurs de mécaniques, pour les succès. */
  reactions: number;
  counters: number;
  galops: number;
}

export const EMPTY_RECORDS: PlayerRecords = { endless: { best: 0, tier: 1 }, boss: {}, daily: "", reactions: 0, counters: 0, galops: 0 };

export interface StageRecord {
  stars: number;
  best: number;
  clears: number;
}

export interface PlayerSnapshot {
  code: string;
  name: string;
  level: number;
  xp: number;
  coins: number;
  gems: number;
  tokens: number;
  team: (string | null)[];
  horses: OwnedHorse[];
  gear: OwnedGear[];
  items: Record<ItemKey, number>;
  /** Clé : `region-etape`. */
  progress: Record<string, StageRecord>;
  counters: Counters;
  daily: DailyState;
  claims: string[];
  records: PlayerRecords;
  pity: { legendaire: number; mythique: number };
  idleSince: number;
  serverTime: number;
  /** Chevaux créés ou modifiés dans le panel administrateur. */
  customHorses: HorseDef[];
  /** Chevaux masqués du jeu par le panel administrateur. */
  disabledHorses: string[];
  /** Cheval choisi comme photo de profil (repli : premier cheval de l'équipe). */
  avatarKey: string;
  /** Cheval dont le titre est porté par l'éleveur (niveau max atteint), sinon null. */
  titleKey: string | null;
  /** Tickets cadeaux de l'événement XMAS DAYS. */
  xmasTickets: number;
  /** Forçage administrateur de l'événement XMAS DAYS. */
  xmasOverride: XmasOverride;
  /** Événement XMAS DAYS actuellement actif (forçage ou fenêtre automatique). */
  xmasActive: boolean;
}

export type GrantedReward =
  | { kind: "coins" | "gems" | "tokens"; amount: number }
  | { kind: "xmasTicket"; amount: number }
  | { kind: "item"; key: ItemKey; amount: number }
  | { kind: "gear"; id: number; slot: Slot; rarity: GearRarity; roll: number; relic?: RelicKey | null }
  | { kind: "horse"; key: string; rarity: Rarity; isNew: boolean };

export interface SummonResult {
  horse: string;
  rarity: Rarity;
  isNew: boolean;
  copies: number;
}

export interface BattleOutcome {
  won: boolean;
  mode: string;
  label: string;
  records: PlayerRecords;
  stars: number;
  bestStars: number;
  coins: number;
  horseXp: { key: string; amount: number; from: number; to: number }[];
  playerXp: number;
  playerLevels: number;
  firstClear: GrantedReward[];
  drops: GrantedReward[];
}

/** Clé du jour, identique côté client et côté serveur. */
export const today = (): string => new Date().toISOString().slice(0, 10);

export const progressKey = (region: string, stage: number): string => `${region}-${stage}`;

type ProgressView = Pick<PlayerSnapshot, "progress">;

/** Rang de la prochaine étape à franchir (60 = tout est terminé). */
export function frontier(p: ProgressView): number {
  for (let r = 0; r < REGIONS.length; r++)
    for (let s = 1; s <= STAGES_PER_REGION; s++) if (!p.progress[progressKey(REGIONS[r].key, s)]) return stageRank(r, s);
  return REGIONS.length * STAGES_PER_REGION;
}

export const isUnlocked = (p: ProgressView, regionIndex: number, stage: number): boolean => {
  if (regionIndex === 0 && stage === 1) return true;
  const prev = stage > 1 ? progressKey(REGIONS[regionIndex].key, stage - 1) : progressKey(REGIONS[regionIndex - 1].key, STAGES_PER_REGION);
  return Boolean(p.progress[prev]);
};

export const clearedCount = (p: ProgressView): number => Object.keys(p.progress).length;
export const regionsCleared = (p: ProgressView): number => REGIONS.filter((r) => p.progress[progressKey(r.key, STAGES_PER_REGION)]).length;

export function metricValue(p: PlayerSnapshot, metric: string): number {
  if (metric === "reactions" || metric === "counters" || metric === "galops") return p.records[metric] ?? 0;
  if (metric === "endless") return p.records.endless?.best ?? 0;
  if (metric === "bossRush") return Object.keys(p.records.boss ?? {}).filter((k) => k.includes(":")).length;
  if (metric === "collection") return p.horses.length;
  if (metric === "regions") return regionsCleared(p);
  if (metric === "bestLevel") return Math.max(0, ...p.horses.map((h) => h.level));
  if (metric === "stars") return p.horses.reduce((s, h) => s + h.stars, 0);
  return p.counters[metric as keyof Counters] ?? 0;
}
