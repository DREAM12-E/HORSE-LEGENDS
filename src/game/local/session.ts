"use client";
/**
 * Session locale du joueur : persiste toute la partie dans `localStorage`
 * (avec copie de secours en mémoire si le stockage du navigateur est restreint).
 */
import { CURRENCY_LABEL, STAT_KEYS, TEAM_SIZE, type Currency, type Rarity, type Stats } from "@/game/data/core";
import { EMPTY_COUNTERS, GEAR_RARITIES, RELICS, SLOTS, xmasEventActive, type CounterKey, type GearRarity, type ItemKey, type Reward, type XmasOverride } from "@/game/data/economy";
import { HORSE, HORSES, STARTER_HORSES, applyCustomHorseDefs, sanitizeHorseDef, type HorseDef } from "@/game/data/horses";
import type { GameMode } from "@/game/data/mechanics";
import { MAX_LEVEL, gainXp, noTalents, playerXpToNext, rollRarity, talentsOf, type OwnedGear, type OwnedHorse } from "@/game/logic/progression";
import {
  EMPTY_RECORDS, progressKey, today, type DailyState, type GrantedReward, type PlayerRecords, type PlayerSnapshot, type StageRecord,
} from "@/game/logic/snapshot";

export class GameError extends Error {}

const SAVE_KEY = "horse-legends:save";
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/* ----------------------------------------------------------- Hasard navigateur */
function randomBytes(n: number): Uint8Array {
  const buf = new Uint8Array(n);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  return buf;
}

export function randomInt(min: number, max: number): number {
  const range = max - min;
  if (range <= 1) return min;
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    const box = new Uint32Array(1);
    do crypto.getRandomValues(box);
    while (box[0] >= limit);
    return min + (box[0] % range);
  }
  return min + Math.floor(Math.random() * range);
}

export const random = (): number => randomInt(0, 1_000_000_000) / 1_000_000_000;

export function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const newCode = (): string => {
  const chars = Array.from(randomBytes(16), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `HL-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
};

const freshDaily = (): DailyState => ({ day: today(), counters: { ...EMPTY_COUNTERS }, claimed: [], bought: {} });

/* ----------------------------------------------------------- Stockage local */
let memorySave: string | null = null;
let storagePersistent = true;

export const isStoragePersistent = (): boolean => storagePersistent;

function readRaw(): string | null {
  if (typeof window === "undefined") return memorySave;
  try {
    const v = window.localStorage.getItem(SAVE_KEY);
    storagePersistent = true;
    return v ?? memorySave;
  } catch {
    storagePersistent = false;
    return memorySave;
  }
}

function writeRaw(text: string): void {
  memorySave = text;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SAVE_KEY, text);
    storagePersistent = true;
  } catch {
    storagePersistent = false;
  }
}

export function clearLocalSave(): void {
  memorySave = null;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    /* mémoire seule */
  }
}

/* ----------------------------------------------------------- Structure interne */
export interface ActiveBattle {
  id: string;
  regionKey: string;
  stage: number;
  mode: GameMode;
  params: { stage: number; boss: number; difficulty: number; day: string };
  team: string[];
  startedAt: number;
}

export interface LocalSaveData {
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
  nextGearId: number;
  items: Record<ItemKey, number>;
  progress: Record<string, StageRecord>;
  counters: typeof EMPTY_COUNTERS;
  daily: DailyState;
  claims: string[];
  records: PlayerRecords;
  pityLegendary: number;
  pityMythic: number;
  idleSince: number;
  activeBattles: Record<string, ActiveBattle>;
  /** Chevaux créés ou modifiés dans le panel administrateur. */
  customHorses: HorseDef[];
  /** Chevaux masqués du jeu (tirages et collection) par le panel administrateur. */
  disabledHorses: string[];
  /** Cheval choisi comme photo de profil (défaut : premier cheval de l'équipe). */
  avatarKey?: string;
  /** Cheval dont le titre est porté par l'éleveur (débloqué au niveau max). */
  titleKey?: string;
  /** Tickets cadeaux de l'événement XMAS DAYS. */
  xmasTickets?: number;
  /** Forçage administrateur de l'événement XMAS DAYS (`auto` = 20 déc.–5 jan.). */
  xmasOverride?: XmasOverride;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function createInitialSave(): LocalSaveData {
  const team = [...STARTER_HORSES, null, null].slice(0, TEAM_SIZE);
  return {
    code: newCode(),
    name: "Éleveur",
    level: 1,
    xp: 0,
    coins: 1200,
    gems: 1000,
    tokens: 10,
    team,
    horses: STARTER_HORSES.map((key) => ({
      key,
      level: 3,
      xp: 0,
      stars: 0,
      stage: 0,
      copies: 0,
      skillLevel: 1,
      passiveLevel: 1,
      talents: noTalents(),
    })),
    gear: [{ id: 1, slot: "fers", rarity: "commun", level: 0, roll: 62, horse: "noisette", relic: null }],
    nextGearId: 2,
    items: { carotte: 6, pomme: 0, avoine: 0, essence: 2, astral: 0 },
    progress: {},
    counters: { ...EMPTY_COUNTERS },
    daily: freshDaily(),
    claims: [],
    records: { ...EMPTY_RECORDS, endless: { ...EMPTY_RECORDS.endless }, boss: {} },
    pityLegendary: 0,
    pityMythic: 0,
    idleSince: Date.now(),
    activeBattles: {},
    customHorses: [],
    disabledHorses: [],
    xmasTickets: 0,
    xmasOverride: "auto",
  };
}

/** Normalise une sauvegarde (locale ou importée) pour garantir toutes les propriétés. */
function normalizeSave(raw: Partial<LocalSaveData & PlayerSnapshot>): LocalSaveData {
  const int = (v: unknown, min = 0) => (Number.isFinite(Number(v)) ? Math.max(min, Math.round(Number(v))) : min);
  // Les chevaux du panel d'abord : leurs clés doivent être connues pour valider l'écurie.
  const customHorses: HorseDef[] = (Array.isArray(raw.customHorses) ? raw.customHorses : [])
    .map((d) => sanitizeHorseDef(d))
    .filter((d): d is HorseDef => d !== null);
  applyCustomHorseDefs(customHorses);
  const disabledHorses: string[] = (Array.isArray(raw.disabledHorses) ? raw.disabledHorses : []).filter(
    (k): k is string => typeof k === "string" && k in HORSE,
  );
  const bonusOf = (h: OwnedHorse): Partial<Stats> | undefined => {
    const rawBonus = (h as { bonus?: Partial<Stats> }).bonus;
    if (!rawBonus || typeof rawBonus !== "object") return undefined;
    const out: Partial<Stats> = {};
    for (const k of STAT_KEYS) {
      const v = Number(rawBonus[k]);
      if (!Number.isFinite(v)) continue;
      const clamped = k === "crit" ? Math.min(100, Math.max(-90, Math.round(v))) : Math.min(1_000_000, Math.max(-100_000, Math.round(v)));
      if (clamped !== 0) out[k] = clamped;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const horses: OwnedHorse[] = (Array.isArray(raw.horses) ? raw.horses : [])
    .filter((h): h is OwnedHorse => Boolean(h && typeof h.key === "string" && h.key in HORSE))
    .map((h) => ({
      key: h.key,
      level: int(h.level, 1),
      xp: int(h.xp, 0),
      stars: Math.min(5, int(h.stars, 0)),
      stage: Math.min(2, int(h.stage, 0)),
      copies: int(h.copies, 0),
      skillLevel: Math.max(1, int(h.skillLevel, 1)),
      passiveLevel: Math.max(1, int(h.passiveLevel, 1)),
      talents: talentsOf({ talents: Array.isArray(h.talents) ? h.talents : noTalents() }),
      ...(bonusOf(h) ? { bonus: bonusOf(h) } : {}),
    }));
  if (!horses.length) throw new GameError("Sauvegarde invalide : aucun cheval.");

  const owned = new Set(horses.map((h) => h.key));
  const rawTeam = Array.isArray(raw.team) ? raw.team : [];
  const seen = new Set<string>();
  const team: (string | null)[] = Array.from({ length: TEAM_SIZE }, (_, i) => {
    const k = rawTeam[i];
    if (typeof k === "string" && owned.has(k) && !seen.has(k)) {
      seen.add(k);
      return k;
    }
    return null;
  });
  if (!team.some(Boolean)) team[0] = horses[0].key;

  let maxGearId = 0;
  const gear: OwnedGear[] = (Array.isArray(raw.gear) ? raw.gear : [])
    .filter((g): g is OwnedGear => Boolean(g && SLOTS.includes(g.slot) && GEAR_RARITIES.includes(g.rarity)))
    .map((g, idx) => {
      const id = int(g.id, idx + 1);
      if (id > maxGearId) maxGearId = id;
      return {
        id,
        slot: g.slot,
        rarity: g.rarity,
        level: int(g.level, 0),
        roll: Math.min(100, Math.max(1, int(g.roll, 50))),
        horse: typeof g.horse === "string" && owned.has(g.horse) ? g.horse : null,
        relic: g.relic && RELICS.some((r) => r.key === g.relic) ? g.relic : null,
      };
    });

  const items: Record<ItemKey, number> = {
    carotte: int(raw.items?.carotte),
    pomme: int(raw.items?.pomme),
    avoine: int(raw.items?.avoine),
    essence: int(raw.items?.essence),
    astral: int(raw.items?.astral),
  };

  const progress: Record<string, StageRecord> = {};
  if (raw.progress && typeof raw.progress === "object") {
    for (const [k, rec] of Object.entries(raw.progress)) {
      if (rec && typeof rec === "object") {
        progress[k] = { stars: Math.min(3, int(rec.stars)), best: int(rec.best), clears: int(rec.clears, 1) };
      }
    }
  }

  const daily: DailyState =
    raw.daily && raw.daily.day === today()
      ? {
          day: today(),
          counters: { ...EMPTY_COUNTERS, ...(raw.daily.counters ?? {}) },
          claimed: Array.isArray(raw.daily.claimed) ? [...raw.daily.claimed] : [],
          bought: raw.daily.bought && typeof raw.daily.bought === "object" ? { ...raw.daily.bought } : {},
        }
      : freshDaily();

  const records: PlayerRecords = {
    ...EMPTY_RECORDS,
    ...(raw.records ?? {}),
    endless: { ...EMPTY_RECORDS.endless, ...(raw.records?.endless ?? {}) },
    boss: { ...(raw.records?.boss ?? {}) },
  };

  const pityLegendary = int(raw.pityLegendary ?? raw.pity?.legendaire);
  const pityMythic = int(raw.pityMythic ?? raw.pity?.mythique);
  const avatarKey = typeof raw.avatarKey === "string" && owned.has(raw.avatarKey) ? raw.avatarKey : undefined;
  const titleKey = typeof raw.titleKey === "string" && horses.some((h) => h.key === raw.titleKey && h.level >= MAX_LEVEL) ? raw.titleKey : undefined;
  const xmasTickets = Math.min(2_000_000_000, int(raw.xmasTickets));
  const xmasOverride: XmasOverride = raw.xmasOverride === "on" || raw.xmasOverride === "off" ? raw.xmasOverride : "auto";

  return {
    code: typeof raw.code === "string" && raw.code.trim().length >= 4 ? raw.code.trim() : newCode(),
    name: typeof raw.name === "string" && raw.name.trim().length >= 2 ? raw.name.trim().slice(0, 18) : "Éleveur",
    level: int(raw.level, 1),
    xp: int(raw.xp),
    coins: int(raw.coins),
    gems: int(raw.gems),
    tokens: int(raw.tokens),
    team,
    horses,
    gear,
    nextGearId: Math.max(int(raw.nextGearId, 1), maxGearId + 1),
    items,
    progress,
    counters: { ...EMPTY_COUNTERS, ...(raw.counters ?? {}) },
    daily,
    claims: Array.isArray(raw.claims) ? [...new Set(raw.claims.filter((c): c is string => typeof c === "string"))] : [],
    records,
    pityLegendary,
    pityMythic,
    idleSince: int(raw.idleSince) || Date.now(),
    activeBattles: raw.activeBattles && typeof raw.activeBattles === "object" ? { ...raw.activeBattles } : {},
    customHorses,
    disabledHorses,
    avatarKey,
    titleKey,
    xmasTickets,
    xmasOverride,
  };
}

export function loadOrCreateSave(): { data: LocalSaveData; created: boolean } {
  const raw = readRaw();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<LocalSaveData>;
      const data = normalizeSave(parsed);
      writeRaw(JSON.stringify(data));
      return { data, created: false };
    } catch {
      /* sauvegarde corrompue : on repart d'une nouvelle partie */
    }
  }
  const data = createInitialSave();
  writeRaw(JSON.stringify(data));
  return { data, created: true };
}

export function persistSave(data: LocalSaveData): void {
  // Garde uniquement les 5 derniers combats en cours pour éviter toute croissance inutile.
  const entries = Object.entries(data.activeBattles).slice(-5);
  data.activeBattles = Object.fromEntries(entries);
  writeRaw(JSON.stringify(data));
}

export function importSaveFromText(text: string): PlayerSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GameError("Fichier de sauvegarde illisible.");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new GameError("Ce fichier n'est pas une partie de Horse Legends.");
  }
  const data = normalizeSave(parsed as Partial<LocalSaveData & PlayerSnapshot>);
  data.activeBattles = {};
  persistSave(data);
  return new LocalPlayerSession(data).snapshot();
}

export function downloadSaveFile(snapshot: PlayerSnapshot): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "horse-legends-sauvegarde.json" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ----------------------------------------------------------- Session métier */
export class LocalPlayerSession {
  readonly data: LocalSaveData;
  readonly horses: Map<string, OwnedHorse>;
  readonly gear: Map<number, OwnedGear>;
  readonly claimed: Set<string>;

  constructor(source: LocalSaveData) {
    this.data = clone(source);
    this.data.customHorses ??= [];
    this.data.disabledHorses ??= [];
    this.data.xmasTickets ??= 0;
    this.data.xmasOverride ??= "auto";
    applyCustomHorseDefs(this.data.customHorses);
    if (this.data.daily.day !== today()) this.data.daily = freshDaily();
    this.horses = new Map(this.data.horses.map((h) => [h.key, h]));
    this.gear = new Map(this.data.gear.map((g) => [g.id, g]));
    this.claimed = new Set(this.data.claims);
  }

  get items(): Record<ItemKey, number> {
    return this.data.items;
  }

  get progress(): Record<string, StageRecord> {
    return this.data.progress;
  }

  get records(): PlayerRecords {
    return this.data.records;
  }

  horse(key: string): OwnedHorse {
    const horse = this.horses.get(key);
    if (!horse) throw new GameError("Ce cheval ne fait pas partie de votre écurie.");
    return horse;
  }

  gearPiece(id: number): OwnedGear {
    const piece = this.gear.get(id);
    if (!piece) throw new GameError("Équipement introuvable.");
    return piece;
  }

  spend(currency: Currency, amount: number): void {
    if (this.data[currency] < amount) {
      throw new GameError(`${CURRENCY_LABEL[currency]} insuffisantes : il en faut ${amount.toLocaleString("fr-FR")}.`);
    }
    this.data[currency] -= amount;
  }

  earn(currency: Currency, amount: number): void {
    this.data[currency] = Math.min(2_000_000_000, this.data[currency] + Math.round(amount));
    if (currency === "coins") this.data.counters.earned += Math.round(amount);
  }

  /** Tickets cadeaux de l'événement XMAS DAYS : gagnés dans le Village de Sucre d'Orge. */
  earnXmasTickets(amount: number): void {
    this.data.xmasTickets = Math.min(2_000_000_000, (this.data.xmasTickets ?? 0) + Math.max(0, Math.round(amount)));
  }

  spendXmasTickets(amount: number): void {
    if ((this.data.xmasTickets ?? 0) < amount) {
      throw new GameError(`Il manque des tickets cadeaux : il en faut ${amount.toLocaleString("fr-FR")}.`);
    }
    this.data.xmasTickets = (this.data.xmasTickets ?? 0) - amount;
  }

  useItem(key: ItemKey, quantity: number, label: string): void {
    if (this.data.items[key] < quantity) throw new GameError(`Il manque des ressources : ${label}.`);
    this.data.items[key] -= quantity;
  }

  addItem(key: ItemKey, quantity: number): void {
    this.data.items[key] += quantity;
  }

  addHorse(key: string): { isNew: boolean; copies: number } {
    const known = this.horses.get(key);
    if (known) {
      known.copies += 1;
      return { isNew: false, copies: known.copies };
    }
    const horse: OwnedHorse = { key, level: 1, xp: 0, stars: 0, stage: 0, copies: 0, skillLevel: 1, passiveLevel: 1, talents: noTalents() };
    this.horses.set(key, horse);
    const free = this.data.team.indexOf(null);
    if (free >= 0) this.data.team = this.data.team.map((t, i) => (i === free ? key : t));
    return { isNew: true, copies: 0 };
  }

  giveXp(horse: OwnedHorse, amount: number): number {
    const next = gainXp(horse, amount);
    horse.level = next.level;
    horse.xp = next.xp;
    if (next.gained) this.bump("levels", next.gained);
    return next.gained;
  }

  givePlayerXp(amount: number): number {
    this.data.xp += amount;
    let levels = 0;
    while (this.data.xp >= playerXpToNext(this.data.level)) {
      this.data.xp -= playerXpToNext(this.data.level);
      this.data.level += 1;
      levels += 1;
      this.earn("gems", 20);
    }
    return levels;
  }

  pickHorse(rarity: Rarity, favoured: readonly string[] = []): string {
    const disabled = new Set(this.data.disabledHorses);
    const available = HORSES.filter((h) => h.rarity === rarity && !disabled.has(h.key));
    const pool = available.length ? available : HORSES.filter((h) => h.rarity === rarity);
    const local = pool.filter((h) => favoured.includes(h.key));
    const source = local.length && random() < 0.65 ? local : pool;
    return source[randomInt(0, source.length)].key;
  }

  addGear(min: GearRarity): OwnedGear {
    const from = GEAR_RARITIES.indexOf(min);
    // Les reliques ne sortent jamais d'un coffre : voir addRelic().
    const weights = [62, 26, 9, 2.6, 0.4].map((w, i) => (i < from ? 0 : w));
    let roll = random() * weights.reduce((a, b) => a + b, 0);
    let tier = Math.min(from, weights.length - 1);
    for (let i = from; i < weights.length; i++) {
      roll -= weights[i];
      if (roll < 0) {
        tier = i;
        break;
      }
    }
    const piece: OwnedGear = {
      id: this.data.nextGearId++,
      slot: SLOTS[randomInt(0, SLOTS.length)],
      rarity: GEAR_RARITIES[tier],
      level: 0,
      roll: randomInt(1, 101),
      horse: null,
      relic: null,
    };
    this.gear.set(piece.id, piece);
    return piece;
  }

  addRelic(): OwnedGear {
    const owned = new Set([...this.gear.values()].map((g) => g.relic));
    const fresh = RELICS.filter((r) => !owned.has(r.key));
    const pool = fresh.length ? fresh : RELICS;
    const def = pool[randomInt(0, pool.length)];
    const piece: OwnedGear = {
      id: this.data.nextGearId++,
      slot: def.slot,
      rarity: "secret",
      level: 0,
      roll: randomInt(70, 101),
      horse: null,
      relic: def.key,
    };
    this.gear.set(piece.id, piece);
    return piece;
  }

  removeGear(piece: OwnedGear): void {
    this.gear.delete(piece.id);
  }

  grant(reward: Reward): GrantedReward[] {
    const out: GrantedReward[] = [];
    for (const currency of ["coins", "gems", "tokens"] as const) {
      const amount = reward[currency];
      if (!amount) continue;
      this.earn(currency, amount);
      out.push({ kind: currency, amount });
    }
    for (const [key, amount] of Object.entries(reward.items ?? {}) as [ItemKey, number][]) {
      this.addItem(key, amount);
      out.push({ kind: "item", key, amount });
    }
    for (let i = 0; i < (reward.gear?.count ?? 0); i++) {
      const g = this.addGear(reward.gear!.min);
      out.push({ kind: "gear", id: g.id, slot: g.slot, rarity: g.rarity, roll: g.roll });
    }
    for (let i = 0; i < (reward.relic ?? 0); i++) {
      const g = this.addRelic();
      out.push({ kind: "gear", id: g.id, slot: g.slot, rarity: g.rarity, roll: g.roll, relic: g.relic });
    }
    if (reward.horse) {
      const rarity = rollRarity(random, reward.horse.min);
      const key = this.pickHorse(rarity);
      out.push({ kind: "horse", key, rarity, isNew: this.addHorse(key).isNew });
    }
    return out;
  }

  bump(counter: CounterKey, amount: number): void {
    this.data.counters[counter] = (this.data.counters[counter] ?? 0) + amount;
    this.data.daily.counters[counter] = (this.data.daily.counters[counter] ?? 0) + amount;
  }

  recordStage(region: string, stage: number, stars: number, time: number): { first: boolean; record: StageRecord } {
    const key = progressKey(region, stage);
    const old = this.data.progress[key];
    const record: StageRecord = {
      stars: Math.max(old?.stars ?? 0, stars),
      best: old ? Math.min(old.best || time, time) : time,
      clears: (old?.clears ?? 0) + 1,
    };
    this.data.progress[key] = record;
    return { first: !old, record };
  }

  claim(key: string): void {
    if (this.claimed.has(key)) throw new GameError("Récompense déjà récupérée.");
    this.claimed.add(key);
  }

  startBattleRecord(input: Omit<ActiveBattle, "id" | "startedAt">): ActiveBattle {
    const battle: ActiveBattle = { ...input, id: uuid(), startedAt: Date.now() };
    this.data.activeBattles[battle.id] = battle;
    return battle;
  }

  takeBattleRecord(id: string): ActiveBattle | null {
    const battle = this.data.activeBattles[id];
    if (!battle) return null;
    delete this.data.activeBattles[id];
    return battle;
  }

  /** Synchronise les collections et enregistre la partie dans `localStorage`. */
  commit(): void {
    this.data.horses = [...this.horses.values()];
    this.data.gear = [...this.gear.values()];
    this.data.claims = [...this.claimed];
    persistSave(this.data);
  }

  snapshot(): PlayerSnapshot {
    const d = this.data;
    const lead = d.team.find((k) => k && this.horses.has(k)) ?? this.horses.keys().next().value;
    const titleHorse = d.titleKey ? this.horses.get(d.titleKey) : undefined;
    return {
      code: d.code,
      name: d.name,
      level: d.level,
      xp: d.xp,
      coins: d.coins,
      gems: d.gems,
      tokens: d.tokens,
      team: [...d.team],
      horses: [...this.horses.values()],
      gear: [...this.gear.values()],
      items: { ...d.items },
      progress: { ...d.progress },
      counters: { ...EMPTY_COUNTERS, ...d.counters },
      daily: clone(d.daily),
      claims: [...this.claimed],
      records: clone(d.records),
      pity: { legendaire: d.pityLegendary, mythique: d.pityMythic },
      idleSince: d.idleSince,
      serverTime: Date.now(),
      customHorses: clone(d.customHorses ?? []),
      disabledHorses: [...(d.disabledHorses ?? [])],
      avatarKey: d.avatarKey && this.horses.has(d.avatarKey) ? d.avatarKey : lead ?? "",
      titleKey: titleHorse && titleHorse.level >= MAX_LEVEL ? (d.titleKey as string) : null,
      xmasTickets: d.xmasTickets ?? 0,
      xmasOverride: d.xmasOverride ?? "auto",
      xmasActive: xmasEventActive(d.xmasOverride),
    };
  }
}
