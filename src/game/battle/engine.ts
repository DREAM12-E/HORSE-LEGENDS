/**
 * Moteur de combat : simulation à pas fixe, sans aucune dépendance au rendu.
 *
 * Mécaniques : formation en deux lignes avec couverture, altérations et réactions
 * élémentaires, talents d'évolution, jauge d'Harmonie et Galop Légendaire,
 * contre-attaque au bon moment, jauges de rupture des boss et des élites.
 */
import { elementFactor, type Element, type Role, type Stats } from "../data/core";
import type { PassiveDef, SkillDef, SkillEffect } from "../data/horses";
import { ALTERATIONS, COVER_MAX, ELEMENT_STATUS, ROW_DEALT, ROW_TAKEN, reactionOf, type Alteration, type ReactionKey, type Row, type TalentMods } from "../data/mechanics";
import type { RelicKey } from "../data/economy";
import type { LawKey, WorldLaw } from "../data/world";
import { skillFactor } from "../logic/progression";

export type Side = 0 | 1;

export const NO_TALENT: TalentMods = { power: 1, hits: 0, hp: 1, shield: 0, status: 0, energy: 1, cooldown: 1, lifesteal: 0 };

export interface UnitSpec {
  key: string;
  name: string;
  side: Side;
  slot: number;
  /** 0 = ligne de front, 1 = ligne arrière. */
  row: Row;
  element: Element;
  role: Role | "monstre";
  ranged: boolean;
  stats: Stats;
  skill?: SkillDef;
  skillLevel: number;
  talent?: TalentMods;
  passive?: PassiveDef;
  passiveValue: number;
  /** Stade d'évolution, pour le rendu. */
  stage: number;
  boss?: boolean;
  elite?: boolean;
  /** Boss dans lequel cet ennemi se transformera une fois battu (événement de Noël). */
  transform?: UnitSpec;
  /** L'unité vole : elle reste en l'air au repos. */
  flying?: boolean;
  /** Reliques portées et leur puissance. */
  relics?: readonly { key: RelicKey; power: number }[];
}

export type StatusKind = "etourdi" | "gel" | "brulure" | "poison" | "ralenti" | "brise" | "marque" | "ebloui" | "atk" | "def" | "spd" | "crit";
export interface Status {
  kind: StatusKind;
  value: number;
  time: number;
  tick: number;
  source: number;
}

export type UnitState = "enter" | "idle" | "dash" | "strike" | "return" | "cast" | "ko" | "travel" | "transform";

export interface Unit {
  id: number;
  spec: UnitSpec;
  hp: number;
  maxHp: number;
  shield: number;
  shieldTime: number;
  energy: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  /** Hauteur du saut au-dessus du sol. */
  z: number;
  state: UnitState;
  t: number;
  cooldown: number;
  target: number;
  struck: boolean;
  statuses: Status[];
  hurt: number;
  alive: boolean;
  revived: boolean;
  regenTick: number;
  readyFor: number;
  /** Compétence demandée par le joueur, lancée dès que le cheval est disponible. */
  queued: boolean;
  /** Ce lancement bénéficie d'une contre-attaque. */
  counter: boolean;
  damage: number;
  /** Jauge de rupture pendant la préparation d'une attaque chargée. */
  charge: { time: number; total: number; hp: number; max: number } | null;
  nextCharge: number;
  /** Multiplicateur d'une frappe chargée (ennemis sans compétence). */
  chargedHit: number;
  /** Anti-rejeu des réactions, par type. */
  reactAt: Partial<Record<ReactionKey, number>>;
  /** Altérations critiques (réaction Faille). */
  vulnDot: number;
  /** Attaques portées, pour le Météore. */
  strikes: number;
  /** Minuteries des reliques ; une valeur négative marque un pouvoir déjà consommé. */
  relicAt: Partial<Record<RelicKey, number>>;
  /** Le cheval est à terre mais va se relever. */
  rising: boolean;
  /** Ennemi de Noël battu : il reste à terre sur le terrain en attendant sa transformation. */
  pendingTransform: boolean;
  /** Cet ennemi s'est déjà transformé en boss : il ne se transformera plus. */
  transformed: boolean;
}

export type BattleEvent =
  | { type: "wave"; index: number; total: number; boss: boolean }
  | { type: "strike"; unit: number; target: number }
  | { type: "projectile"; unit: number; target: number; time: number }
  | { type: "damage"; target: number; source: number; amount: number; crit: boolean; factor: number; kind: "hit" | "skill" | "dot" | "thorns" | "reaction" | "galop" | "law" }
  | { type: "dodge"; target: number }
  | { type: "heal"; target: number; amount: number }
  | { type: "shield"; target: number; amount: number }
  | { type: "status"; target: number; status: StatusKind }
  | { type: "cover"; guard: number; target: number; amount: number }
  | { type: "reaction"; key: ReactionKey; name: string; target: number; source: number }
  | { type: "counter"; unit: number }
  | { type: "cast"; unit: number; skill: SkillDef; targets: number[]; counter: boolean }
  | { type: "impact"; unit: number; skill: SkillDef; targets: number[]; index: number; last: boolean; counter: boolean }
  | { type: "galop"; units: number[]; element: Element; power: number }
  | { type: "galopImpact"; index: number; targets: number[]; element: Element }
  | { type: "relic"; unit: number; key: RelicKey; targets: number[] }
  | { type: "lawWarn"; law: WorldLaw }
  | { type: "law"; key: LawKey; targets: number[] }
  | { type: "ready"; unit: number }
  | { type: "ko"; unit: number }
  | { type: "transform"; unit: number; from: string; to: string; kind: TransformKind }
  | { type: "revive"; unit: number }
  | { type: "charge"; unit: number }
  | { type: "break"; unit: number }
  | { type: "travel"; duration: number }
  | { type: "end"; won: boolean };

/** Nature d'une transformation de Noël : l'ours gèle, le cerf devient wendigo, le rouge-gorge appelle son essaim. */
export type TransformKind = "gel" | "wendigo" | "essaim";

export type Phase = "intro" | "fight" | "travel" | "transform" | "end" | "done";

export const WORLD = { w: 960, h: 540 } as const;

/** Deux lignes : l'avant au contact, l'arrière en retrait. */
/** [x, profondeur 0..1] du côté gauche ; l'autre camp est le miroir. */
const WIDE_POS: readonly (readonly [number, number])[] = [[392, 0.48], [330, 0], [250, 0.75], [176, 0.23], [128, 1]];
/** Écran vertical : les camps se resserrent et s'étagent dans la profondeur. */
const TALL_POS: readonly (readonly [number, number])[] = [[402, 0.3], [386, 0.86], [292, 0], [280, 0.54], [290, 1]];

/** Placement des combattants, fourni par la caméra selon la forme de l'écran. */
export interface Layout {
  tall: boolean;
  /** Bornes du sol praticable, en unités. */
  top: number;
  bottom: number;
}

export const TRAVEL_TIME = 1.7;
const CAST_TIME = 0.95;
const CAST_IMPACT = 0.52;
const STRIKE_TIME = 0.52;
const STRIKE_HIT = 0.3;
const TIME_LIMIT = 200;
export const ENERGY_MAX = 100;
export const HARMONY_MAX = 100;
/** Fenêtre pendant laquelle un lancement manuel devient une contre-attaque. */
const COUNTER_WINDOW = 0.78;
const GALOP_IMPACTS = 4;

export interface EngineOpts {
  /** Résonance élémentaire de l'équipe. */
  synergy?: { element: Element | null; elementDamage: number; energy: number };
  /** Multiplicateur de soins du modificateur d'étape. */
  healMul?: number;
  /** Multiplicateur de critiques du modificateur d'étape. */
  critMul?: number;
  /** Pouvoir du monde. */
  law?: WorldLaw;
  layout?: Layout;
}

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Scheduled {
  at: number;
  run: () => void;
}

export class BattleEngine {
  readonly units: Unit[] = [];
  readonly events: BattleEvent[] = [];
  phase: Phase = "intro";
  phaseTime = 0;
  time = 0;
  wave = -1;
  scroll = 0;
  auto = true;
  kills = 0;
  skillsUsed = 0;
  counters = 0;
  reactions = 0;
  galops = 0;
  won = false;
  /** Jauge collective de l'équipe du joueur. */
  harmony = 0;
  harmonyLock = 0;
  private layout: Layout;
  private lawT = 0;
  private lawWarned = false;
  private readonly rand: () => number;
  private queue: Scheduled[] = [];
  private nextId = 1;

  constructor(
    allies: readonly UnitSpec[],
    private readonly waves: readonly (readonly UnitSpec[])[],
    seed: number,
    private readonly opts: EngineOpts = {},
  ) {
    this.rand = mulberry(seed);
    this.layout = opts.layout ?? { tall: false, top: 404, bottom: 492 };
    for (const spec of allies) this.spawn(spec);
    this.nextWave();
  }

  /** Position au sol d'un combattant dans le cadrage courant. */
  private place(spec: UnitSpec, solo: boolean): [number, number] {
    const { tall, top, bottom } = this.layout;
    const [x, d] = spec.side === 1 && (spec.boss || solo) ? [tall ? 338 : 256, 0.7] : (tall ? TALL_POS : WIDE_POS)[spec.slot % 5];
    return [spec.side === 0 ? x : 960 - x, Math.round(top + (bottom - top) * d)];
  }

  /** L'écran a changé de forme : chacun rejoint sa nouvelle place. */
  setLayout(layout: Layout): void {
    this.layout = layout;
    const solo = this.units.filter((u) => u.spec.side === 1).length === 1;
    for (const u of this.units) {
      [u.homeX, u.homeY] = this.place(u.spec, solo);
      if (u.state === "idle" || u.state === "enter" || u.state === "travel" || u.state === "ko") {
        u.y = u.homeY;
        if (u.state !== "enter") u.x = u.homeX;
      }
    }
  }

  get waveCount(): number {
    return this.waves.length;
  }
  get healMul(): number {
    return this.opts.healMul ?? 1;
  }
  unit(id: number): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }
  side(side: Side): Unit[] {
    return this.units.filter((u) => u.spec.side === side && u.alive);
  }
  /** Ligne encore debout d'un camp. */
  row(side: Side, row: Row): Unit[] {
    return this.side(side).filter((u) => u.spec.row === row);
  }
  get boss(): Unit | undefined {
    return this.units.find((u) => u.spec.boss && u.state !== "ko");
  }

  private emit(e: BattleEvent): void {
    this.events.push(e);
  }

  private spawn(spec: UnitSpec, solo = false): Unit {
    const pos = this.place(spec, solo);
    const from = spec.side === 0 ? -260 : 260;
    const energy = spec.side === 0 ? 18 + (spec.passive?.kind === "energie" ? spec.passiveValue : 0) : spec.skill && !spec.boss && !spec.elite ? 35 : 0;
    const u: Unit = {
      id: this.nextId++, spec, hp: spec.stats.hp, maxHp: spec.stats.hp, shield: 0, shieldTime: 0, energy: Math.min(ENERGY_MAX, energy),
      x: pos[0] + from - (spec.side === 0 ? 180 : -120), y: pos[1], homeX: pos[0], homeY: pos[1], z: 0, state: "enter", t: 0,
      cooldown: 0.5 + this.rand() * 1.1, target: 0, struck: false, statuses: [], hurt: 0, alive: true, revived: false, regenTick: 0,
      readyFor: 0, queued: false, counter: false, chargedHit: 1, damage: 0, charge: null, nextCharge: spec.boss ? 9 : 12, reactAt: {}, vulnDot: 0, strikes: 0, relicAt: {}, rising: false,
      pendingTransform: false, transformed: false,
    };
    this.units.push(u);
    return u;
  }

  private nextWave(): void {
    this.wave += 1;
    const specs = this.waves[this.wave];
    for (let i = this.units.length - 1; i >= 0; i--) if (this.units[i].spec.side === 1) this.units.splice(i, 1);
    const solo = specs.length === 1;
    for (const s of specs) this.spawn(s, solo);
    this.emit({ type: "wave", index: this.wave, total: this.waves.length, boss: specs.some((s) => s.boss) });
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    this.phaseTime = 0;
  }

  /* ---------------------------------------------------------- Statistiques */
  private status(u: Unit, kind: StatusKind): number {
    let v = 0;
    for (const s of u.statuses) if (s.kind === kind) v = Math.max(v, s.value);
    return v;
  }
  stunned(u: Unit): boolean {
    return u.statuses.some((s) => s.kind === "etourdi" || s.kind === "gel");
  }
  private atk(u: Unit): number {
    return u.spec.stats.atk * (1 + this.status(u, "atk")) * (1 - Math.min(0.6, this.status(u, "ebloui"))) * ROW_DEALT[u.spec.row];
  }
  private def(u: Unit): number {
    return u.spec.stats.def * (1 + this.status(u, "def")) * (1 - this.status(u, "brise"));
  }
  private haste(u: Unit): number {
    return (u.spec.stats.spd / 100) * (1 + this.status(u, "spd")) * (1 - this.status(u, "ralenti"));
  }
  private talent(u: Unit): TalentMods {
    return u.spec.talent ?? NO_TALENT;
  }

  /* -------------------------------------------------------------- Dégâts */
  private hit(source: Unit, target: Unit, power: number, kind: "hit" | "skill" | "galop", counter = false): number {
    if (!target.alive) return 0;
    if (kind === "hit" && target.spec.passive?.kind === "esquive" && this.rand() * 100 < target.spec.passiveValue) {
      this.emit({ type: "dodge", target: target.id });
      return 0;
    }
    const atk = this.atk(source);
    const syn = this.opts.synergy;
    const factor = elementFactor(source.spec.element, target.spec.element) * (syn?.element === source.spec.element ? syn.elementDamage : 1);
    const crit = this.rand() * 100 < (source.spec.stats.crit + this.status(source, "crit") * 100) * (source.spec.side === 0 ? this.opts.critMul ?? 1 : 1);
    let amount = atk * power * (atk / (atk + this.def(target) * 0.9)) * factor * (crit ? 1.65 : 1) * (0.92 + this.rand() * 0.16) * ROW_TAKEN[target.spec.row];
    if (counter) amount *= 1.28;
    if (source.spec.passive?.kind === "execution" && target.hp / target.maxHp < 0.5) amount *= 1 + source.spec.passiveValue / 100;
    if (target.spec.passive?.kind === "carapace") amount *= 1 - Math.min(60, target.spec.passiveValue) / 100;
    // Une cible marquée encaisse davantage.
    amount *= 1 + this.status(target, "marque");
    if ((target.spec.boss || target.spec.elite) && this.stunned(target)) amount *= 1.4;
    const dealt = this.wound(target, amount, source, crit, factor, kind);
    const steal = (source.spec.passive?.kind === "volVie" ? source.spec.passiveValue / 100 : 0) + this.talent(source).lifesteal;
    if (steal > 0) this.heal(source, dealt * steal);
    if (target.spec.passive?.kind === "epines" && kind === "hit" && source.alive) this.wound(source, (dealt * target.spec.passiveValue) / 100, target, false, 1, "thorns");
    this.relicOnHit(source, target, dealt, crit, kind);
    if (source.spec.side === 0 && dealt > 0) this.gainHarmony(kind === "hit" ? 1.6 : kind === "galop" ? 0 : 3);
    return dealt;
  }

  private wound(target: Unit, raw: number, source: Unit | null, crit: boolean, factor: number, kind: "hit" | "skill" | "dot" | "thorns" | "reaction" | "galop" | "law", cover = true): number {
    let amount = Math.max(1, Math.round(raw));
    // Couverture : la ligne de front absorbe une part des coups destinés à l'arrière.
    if (cover && target.spec.row === 1 && kind !== "dot" && kind !== "law") {
      const guard = this.side(target.spec.side)
        .filter((u) => u.spec.row === 0 && u.id !== target.id)
        .sort((a, b) => this.def(b) - this.def(a))[0];
      if (guard) {
        const frac = Math.min(COVER_MAX, 0.16 + this.def(guard) / (this.def(guard) + this.def(target) + 240));
        const moved = Math.round(amount * frac);
        if (moved > 0) {
          amount -= moved;
          guard.hurt = Math.max(guard.hurt, 0.22);
          this.emit({ type: "cover", guard: guard.id, target: target.id, amount: moved });
          this.applyDamage(guard, moved, source, false, factor, kind, false);
        }
      }
    }
    return this.applyDamage(target, amount, source, crit, factor, kind, false);
  }

  private applyDamage(target: Unit, amount: number, source: Unit | null, crit: boolean, factor: number, kind: "hit" | "skill" | "dot" | "thorns" | "reaction" | "galop" | "law", _unused: boolean): number {
    if (!target.alive || amount <= 0) return 0;
    let rest = amount;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, rest);
      target.shield -= absorbed;
      rest -= absorbed;
    }
    target.hp = Math.max(0, target.hp - rest);
    if (kind !== "dot") target.hurt = 0.3;
    if (source) source.damage += amount;
    if (target.spec.side === 0 && target.spec.skill && kind !== "dot") {
      const gain = 6 * this.talent(target).energy * (this.opts.synergy?.energy ?? 1);
      const before = target.energy;
      target.energy = Math.min(ENERGY_MAX, target.energy + gain);
      if (before < ENERGY_MAX && target.energy >= ENERGY_MAX) this.emit({ type: "ready", unit: target.id });
    }
    if (target.charge) {
      target.charge.hp -= amount * (kind === "skill" || kind === "galop" ? 1.8 : kind === "reaction" ? 1.4 : 1);
      if (target.charge.hp <= 0) this.breakCharge(target);
    }
    this.emit({ type: "damage", target: target.id, source: source?.id ?? 0, amount, crit, factor, kind });
    const abyss = this.relic(target, "neant");
    if (abyss && target.hp > 0 && target.hp < target.maxHp * 0.35 && target.relicAt.neant === undefined) {
      target.relicAt.neant = -1;
      const foes = this.side(target.spec.side === 0 ? 1 : 0);
      this.emit({ type: "relic", unit: target.id, key: "neant", targets: foes.map((f) => f.id) });
      this.heal(target, target.maxHp * 0.2 * abyss);
      for (const f of foes) this.addStatus(f, "gel", 1, (f.spec.boss ? 1.1 : 2.2) * abyss, target);
    }
    if (target.hp <= 0) this.knockOut(target);
    return amount;
  }

  private heal(target: Unit, raw: number): void {
    if (!target.alive || raw < 1) return;
    const amount = Math.min(Math.round(raw * (target.spec.side === 0 ? this.healMul : 1)), target.maxHp - target.hp);
    if (amount <= 0) return;
    target.hp += amount;
    this.emit({ type: "heal", target: target.id, amount });
  }

  private knockOut(u: Unit): void {
    if (!u.alive) return;
    u.alive = false;
    u.state = "ko";
    u.t = 0;
    u.statuses = [];
    u.queued = false;
    u.charge = null;
    u.z = 0;
    // Un ennemi de Noël qui peut se transformer reste à terre, bien présent sur le terrain :
    // il se relèvera en boss une fois tous les autres ennemis de la vague battus.
    const willTransform = u.spec.side === 1 && !!u.spec.transform && !u.transformed;
    if (willTransform) u.pendingTransform = true;
    this.emit({ type: "ko", unit: u.id });
    if (u.spec.side === 1) {
      this.kills += 1;
      this.gainHarmony(u.spec.boss ? 22 : u.spec.elite ? 12 : 8);
    }
    const ember = this.relic(u, "phenix");
    const byPassive = !willTransform && u.spec.passive?.kind === "renaissance" && !u.revived;
    const byRelic = !willTransform && !byPassive && ember > 0 && u.relicAt.phenix === undefined;
    if (byPassive || byRelic) {
      if (byPassive) u.revived = true;
      else u.relicAt.phenix = -1;
      u.rising = true;
      const share = byPassive ? u.spec.passiveValue / 100 : Math.min(0.9, 0.45 * ember);
      this.later(1.1, () => {
        u.rising = false;
        if (this.phase === "end" || this.phase === "done") return;
        u.alive = true;
        u.state = "idle";
        u.x = u.homeX;
        u.y = u.homeY;
        u.z = 0;
        u.hp = Math.round(u.maxHp * share);
        u.cooldown = 0.6;
        if (byRelic) this.emit({ type: "relic", unit: u.id, key: "phenix", targets: [u.id] });
        this.emit({ type: "revive", unit: u.id });
      });
    }
  }

  /* ------------------------------------------------------------ Reliques */
  /** Puissance de la relique portée, 0 si absente. */
  private relic(u: Unit, key: RelicKey): number {
    return u.spec.relics?.find((r) => r.key === key)?.power ?? 0;
  }

  private relicOnHit(source: Unit, target: Unit, dealt: number, crit: boolean, kind: "hit" | "skill" | "galop"): void {
    if (!source.spec.relics?.length || dealt <= 0) return;
    const foes = this.side(source.spec.side === 0 ? 1 : 0);
    const others = foes.filter((f) => f.id !== target.id);
    const atk = this.atk(source);
    if (kind === "hit") {
      const storm = this.relic(source, "orage");
      if (storm && this.rand() < 0.25) {
        const hit = [target, ...others].filter((t) => t.alive).slice(0, 3);
        this.emit({ type: "relic", unit: source.id, key: "orage", targets: hit.map((t) => t.id) });
        for (const t of hit) this.wound(t, atk * 0.6 * storm, source, false, 1, "reaction");
      }
      const meteor = this.relic(source, "meteore");
      if (meteor && ++source.strikes % 4 === 0) {
        this.emit({ type: "relic", unit: source.id, key: "meteore", targets: foes.map((t) => t.id) });
        this.later(0.42, () => {
          for (const t of this.side(source.spec.side === 0 ? 1 : 0)) this.wound(t, atk * 1.25 * meteor, source, false, 1, "reaction");
        });
      }
    }
    const hole = crit ? this.relic(source, "singularite") : 0;
    if (hole && (source.relicAt.singularite ?? -9) < this.time - 0.35) {
      source.relicAt.singularite = this.time;
      this.emit({ type: "relic", unit: source.id, key: "singularite", targets: [target.id, ...others.map((t) => t.id)] });
      for (const t of others) this.wound(t, dealt * 0.45 * hole, source, false, 1, "reaction");
    }
  }

  /** Altération tirée au hasard, à une force raisonnable. */
  private randomAlteration(t: Unit, source: Unit, atk: number): void {
    const kind = ALTERATIONS[Math.floor(this.rand() * ALTERATIONS.length)];
    const hard = kind === "gel" || kind === "etourdi";
    const soft = kind === "marque" || kind === "ebloui";
    this.addStatus(t, kind, hard ? 1 : soft ? 0.2 : atk * 0.28, hard ? (t.spec.boss ? 0.7 : 1.3) : 5, source);
  }

  /* ------------------------------------------------------- Loi du monde */
  private applyLaw(law: WorldLaw): void {
    const allies = this.side(0);
    const foes = this.side(1);
    const all = [...allies, ...foes];
    if (!allies.length || !foes.length) return;
    const share = (u: Unit, k: number) => u.maxHp * k * (u.spec.boss ? 0.22 : 1);
    // Une loi blesse mais n'achève jamais un cheval du joueur.
    const strike = (u: Unit, k: number) => {
      const raw = share(u, k);
      const cap = u.spec.side === 0 ? u.hp + u.shield - 1 : raw;
      if (cap >= 1) this.wound(u, Math.min(raw, cap), null, false, 1, "law");
    };
    switch (law.key) {
      case "eruption": {
        const hit = all.filter(() => this.rand() < 0.5);
        this.emit({ type: "law", key: law.key, targets: hit.map((u) => u.id) });
        this.later(0.55, () => {
          for (const u of hit) {
            if (!u.alive) continue;
            strike(u, 0.05);
            this.addStatus(u, "brulure", share(u, 0.012), 4, u);
          }
        });
        break;
      }
      case "jugement": {
        const weak = allies.reduce((a, b) => (a.hp / a.maxHp <= b.hp / b.maxHp ? a : b));
        const strong = foes.reduce((a, b) => (a.hp >= b.hp ? a : b));
        this.emit({ type: "law", key: law.key, targets: [weak.id, strong.id] });
        this.heal(weak, weak.maxHp * 0.22);
        strike(strong, 0.16);
        break;
      }
      case "pluie":
        this.emit({ type: "law", key: law.key, targets: all.map((u) => u.id) });
        this.later(0.6, () => {
          for (const u of all) if (u.alive) strike(u, 0.06);
          for (const u of this.side(0)) u.energy = Math.min(ENERGY_MAX, u.energy + 20);
        });
        break;
      case "eclipse":
        this.emit({ type: "law", key: law.key, targets: all.map((u) => u.id) });
        this.later(0.5, () => {
          for (const u of all) {
            if (!u.alive) continue;
            strike(u, 0.07);
            this.addStatus(u, "marque", 0.18, 5, u);
          }
        });
        break;
      case "prisme":
        this.emit({ type: "law", key: law.key, targets: all.map((u) => u.id) });
        for (const u of all) this.randomAlteration(u, u, u.spec.side === 0 ? this.atk(u) * 0.22 : this.atk(allies[0]));
        for (const u of allies) this.addStatus(u, (["atk", "def", "spd", "crit"] as const)[Math.floor(this.rand() * 4)], 0.2, 7, u);
        break;
    }
  }

  private later(delay: number, run: () => void): void {
    this.queue.push({ at: this.time + delay, run });
  }

  /* ------------------------------------------------------------ Harmonie */
  gainHarmony(amount: number): void {
    if (this.harmonyLock > 0) return;
    const before = this.harmony;
    this.harmony = Math.min(HARMONY_MAX, this.harmony + amount);
    if (before < HARMONY_MAX && this.harmony >= HARMONY_MAX) this.harmonyLock = 0.001;
  }

  get ultimateReady(): boolean {
    return this.harmony >= HARMONY_MAX && this.phase === "fight" && this.harmonyLock <= 0;
  }

  /** Galop Légendaire : toute l'équipe charge ensemble. */
  ultimate(): boolean {
    const alive = this.side(0);
    if (!this.ultimateReady || !alive.length) return false;
    const foes = this.side(1);
    if (!foes.length) return false;
    this.harmony = 0;
    this.harmonyLock = 1.5;
    this.galops += 1;
    const lead = alive.reduce((a, b) => (this.atk(a) >= this.atk(b) ? a : b));
    const total = alive.reduce((s, u) => s + this.atk(u), 0) * 2.9;
    for (const u of alive) {
      u.state = "cast";
      u.t = -0.5;
      u.queued = false;
      u.counter = false;
    }
    this.emit({ type: "galop", units: alive.map((u) => u.id), element: lead.spec.element, power: Math.round(total) });
    for (let i = 0; i < GALOP_IMPACTS; i++)
      this.later(0.5 + i * 0.21, () => {
        if (this.phase === "end" || this.phase === "done") return;
        const list = this.side(1);
        if (!list.length) return;
        const each = total / GALOP_IMPACTS / list.length;
        this.emit({ type: "galopImpact", index: i, targets: list.map((t) => t.id), element: lead.spec.element });
        for (const t of list) this.hit(lead, t, each / Math.max(1, this.atk(lead)), "galop");
        if (i === GALOP_IMPACTS - 1) {
          const alt = ELEMENT_STATUS[lead.spec.element];
          if (alt) for (const t of this.side(1)) if (this.rand() < 0.65) this.addStatus(t, alt, this.atk(lead) * 0.3, 5, lead);
          for (const a of this.side(0)) {
            this.heal(a, a.maxHp * 0.09);
            a.shield = Math.max(a.shield, Math.round(a.maxHp * 0.08));
            a.shieldTime = 8;
            this.emit({ type: "shield", target: a.id, amount: Math.round(a.maxHp * 0.08) });
          }
        }
      });
    return true;
  }

  /* --------------------------------------------------------- Compétences */
  canCast(u: Unit): boolean {
    return this.phase === "fight" && u.alive && !!u.spec.skill && u.energy >= ENERGY_MAX && !this.stunned(u) && u.state === "idle";
  }

  /** Délai avant qu'un ennemi ne frappe : sert à la contre-attaque. */
  threatEta(): number | null {
    let best: number | null = null;
    for (const u of this.side(1)) {
      let eta: number | null = null;
      if (u.state === "strike" && !u.struck) eta = Math.max(0, STRIKE_HIT - u.t);
      else if (u.state === "dash") eta = 0.34;
      else if (u.charge) eta = u.charge.time;
      if (eta !== null) best = best === null ? eta : Math.min(best, eta);
    }
    return best;
  }

  /** Déclenche la compétence d'un allié. `manual` ouvre la fenêtre de contre-attaque. */
  cast(id: number, manual = true): boolean {
    const u = this.unit(id);
    if (!u?.alive || !u.spec.skill || u.energy < ENERGY_MAX || this.phase === "end" || this.phase === "done") return false;
    if (this.canCast(u)) {
      const eta = this.threatEta();
      const counter = manual && eta !== null && eta <= COUNTER_WINDOW;
      this.beginCast(u, counter);
      return true;
    }
    u.queued = true;
    return true;
  }

  private beginCast(u: Unit, counter: boolean): void {
    const skill = u.spec.skill;
    if (!skill) return this.chargedStrike(u);
    u.energy = 0;
    u.readyFor = 0;
    u.state = "cast";
    u.t = 0;
    u.counter = counter;
    if (u.spec.side === 0) {
      this.skillsUsed += 1;
      if (counter) {
        this.counters += 1;
        this.gainHarmony(7);
        this.emit({ type: "counter", unit: u.id });
      }
    }
    const foes = this.side(u.spec.side === 0 ? 1 : 0);
    const main = skill.area ? foes : foes.slice(0, 1);
    this.emit({ type: "cast", unit: u.id, skill, targets: main.map((f) => f.id), counter });
    const hits = skill.hits + this.talent(u).hits;
    const spread = hits > 1 ? Math.min(1.1, 0.2 * hits) : 0;
    for (let i = 0; i < hits; i++) this.later(CAST_IMPACT + 0.28 + (hits > 1 ? (spread * i) / (hits - 1) : 0), () => this.impact(u, skill, i, hits));
    const clock = this.relic(u, "temps");
    if (clock)
      this.later(1.05, () => {
        if (!u.alive) return;
        u.energy = Math.min(ENERGY_MAX, u.energy + 40 * clock);
        this.emit({ type: "relic", unit: u.id, key: "temps", targets: [u.id] });
      });
    // Talent Endurance : bouclier offert à l'équipe au lancement.
    const sh = this.talent(u).shield;
    if (sh > 0)
      for (const a of this.side(u.spec.side)) {
        a.shield = Math.max(a.shield, Math.round(a.maxHp * sh));
        a.shieldTime = 7;
        this.emit({ type: "shield", target: a.id, amount: Math.round(a.maxHp * sh) });
      }
  }

  private impact(u: Unit, skill: SkillDef, index: number, hits: number): void {
    if (this.phase === "end" || this.phase === "done" || !u.alive) return;
    const talent = this.talent(u);
    const f = skillFactor(u.spec.skillLevel) * talent.power * (u.counter ? 1.28 : 1);
    const foes = this.side(u.spec.side === 0 ? 1 : 0);
    const last = index === hits - 1;
    let targets = foes;
    if (!skill.area) targets = skill.fx === "eclair" ? (foes.length ? [foes[Math.floor(this.rand() * foes.length)]] : []) : this.priority(foes, 1);
    this.emit({ type: "impact", unit: u.id, skill, targets: targets.map((t) => t.id), index, last, counter: u.counter });
    let dealt = 0;
    if (skill.power > 0) for (const t of targets) dealt += this.hit(u, t, (skill.power * f) / hits, "skill", u.counter);
    for (const e of skill.effects) this.applyEffect(u, e, targets, dealt, f, last, skill);
    // Altération signature de l'élément du lanceur.
    const alt = ELEMENT_STATUS[u.spec.element];
    if (alt && last && skill.power > 0) {
      const chance = 0.28 + talent.status / 100;
      for (const t of targets) if (this.rand() < chance) this.addStatus(t, alt, this.atk(u) * (alt === "marque" || alt === "ebloui" ? 0.18 : 0.24), alt === "gel" || alt === "etourdi" ? 1.5 : 5, u);
    }
    const seed = last ? this.relic(u, "genese") : 0;
    if (seed && targets.length) {
      this.emit({ type: "relic", unit: u.id, key: "genese", targets: targets.map((t) => t.id) });
      for (const t of targets) if (t.alive) this.randomAlteration(t, u, this.atk(u) * seed);
      this.gainHarmony(12 * seed);
    }
    if (last) u.counter = false;
  }

  /** Cibles prioritaires : la plus faible en vie, ou la ligne de front pour un corps à corps. */
  private priority(foes: Unit[], count: number): Unit[] {
    if (!foes.length) return [];
    return [...foes].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, count);
  }

  private applyEffect(u: Unit, e: SkillEffect, targets: Unit[], dealt: number, f: number, last: boolean, skill: SkillDef): void {
    const friends = this.side(u.spec.side);
    const talent = this.talent(u);
    if (e.kind === "volVie") {
      this.heal(u, dealt * e.value);
      return;
    }
    // L'étourdissement de l'éclair en chaîne est testé à chaque rebond, le reste une seule fois.
    if (!last && !(skill.fx === "eclair" && e.kind === "etourdi")) return;
    const atk = this.atk(u);
    const chance = (p: number) => Math.min(1, p + talent.status / 100);
    switch (e.kind) {
      case "etourdi":
      case "gel":
        for (const t of targets) {
          if (!t.alive || this.rand() > chance(e.chance)) continue;
          if (t.charge) {
            t.charge.hp -= t.charge.max * 0.42;
            if (t.charge.hp <= 0) this.breakCharge(t);
          } else this.addStatus(t, e.kind, 1, t.spec.boss ? e.duration * 0.5 : e.duration, u);
        }
        break;
      case "brulure":
      case "poison":
        for (const t of targets) this.addStatus(t, e.kind, atk * e.power * f, e.duration, u);
        break;
      case "ralenti":
      case "brise":
        for (const t of targets) this.addStatus(t, e.kind, e.value, e.duration, u);
        break;
      case "soin":
        for (const a of friends) this.heal(a, atk * e.power * f);
        break;
      case "bouclier":
        for (const a of friends) {
          const amount = Math.round(a.maxHp * e.power * f);
          a.shield = Math.max(a.shield, amount);
          a.shieldTime = e.duration;
          this.emit({ type: "shield", target: a.id, amount });
        }
        break;
      case "buff":
        for (const a of friends) this.addStatus(a, e.stat, e.value * f, e.duration, u);
        break;
      case "energie":
        for (const a of friends) if (a !== u) a.energy = Math.min(ENERGY_MAX, a.energy + e.value * talent.energy);
        break;
    }
  }

  /* ------------------------------------------- Altérations et réactions */
  private addStatus(t: Unit, kind: StatusKind, value: number, time: number, source: Unit): void {
    if (!t.alive) return;
    this.react(t, kind, source);
    const old = t.statuses.find((s) => s.kind === kind);
    if (old) {
      old.value = Math.max(old.value, value);
      old.time = Math.max(old.time, time);
    } else t.statuses.push({ kind, value, time, tick: 1, source: source.id });
    this.emit({ type: "status", target: t.id, status: kind });
  }

  private react(t: Unit, incoming: StatusKind, source: Unit): void {
    if (!ALTERATION_SET.has(incoming)) return;
    for (const s of t.statuses) {
      if (s.kind === incoming || !ALTERATION_SET.has(s.kind)) continue;
      const r = reactionOf(s.kind, incoming);
      if (!r) continue;
      if ((t.reactAt[r.key] ?? -99) > this.time - 1.6) continue;
      t.reactAt[r.key] = this.time;
      this.reactions += 1;
      if (source.spec.side === 0) this.gainHarmony(5);
      this.emit({ type: "reaction", key: r.key, name: r.name, target: t.id, source: source.id });
      const atk = this.atk(source);
      switch (r.key) {
        case "choc":
          this.wound(t, atk * r.power, source, true, 1, "reaction");
          this.addRaw(t, "etourdi", 1, 1.2);
          break;
        case "conduction":
          for (const other of this.side(t.spec.side)) this.wound(other, atk * r.power, source, false, 1, "reaction");
          break;
        case "toxique": {
          const p = t.statuses.find((x) => x.kind === "poison");
          if (p) {
            p.time += 3;
            p.value *= 1.4;
          }
          break;
        }
        case "faille":
          t.vulnDot = 5;
          break;
        case "crepuscule":
          this.wound(t, atk * r.power, source, true, 1, "reaction");
          t.statuses = t.statuses.filter((x) => !BUFFS.has(x.kind));
          break;
      }
      if (r.consume) t.statuses = t.statuses.filter((x) => x.kind !== s.kind && x.kind !== incoming);
      return;
    }
  }

  private addRaw(t: Unit, kind: StatusKind, value: number, time: number): void {
    if (!t.alive) return;
    const old = t.statuses.find((s) => s.kind === kind);
    if (old) old.time = Math.max(old.time, time);
    else t.statuses.push({ kind, value, time, tick: 1, source: t.id });
    this.emit({ type: "status", target: t.id, status: kind });
  }

  private breakCharge(u: Unit): void {
    u.charge = null;
    u.nextCharge = u.spec.boss ? 15 : 18;
    u.state = "idle";
    this.emit({ type: "break", unit: u.id });
    this.addRaw(u, "etourdi", 1, u.spec.boss ? 3.6 : 2.2);
  }

  /* ------------------------------------------------------------- Boucle */
  step(dt: number): void {
    if (this.phase === "done") return;
    this.time += dt;
    this.phaseTime += dt;
    this.harmonyLock = Math.max(0, this.harmonyLock - dt);
    if (this.queue.length) {
      const due = this.queue.filter((q) => q.at <= this.time);
      if (due.length) {
        this.queue = this.queue.filter((q) => q.at > this.time);
        for (const q of due) q.run();
      }
    }
    if (this.phase === "travel") {
      this.scroll += dt * 430 * Math.min(1, this.phaseTime * 3, (TRAVEL_TIME - this.phaseTime) * 3 + 0.15);
      if (this.phaseTime >= TRAVEL_TIME) {
        this.setPhase("intro");
        this.nextWave();
      }
    } else if (this.phase === "transform" && this.phaseTime >= 2.3) this.setPhase("intro");
    else if (this.phase === "intro" && this.phaseTime > 0.85) this.setPhase("fight");
    else if (this.phase === "end" && this.phaseTime > 2.4) this.setPhase("done");
    for (const u of this.units) this.updateUnit(u, dt);
    const law = this.opts.law;
    if (this.phase === "fight" && law) {
      this.lawT += dt;
      if (!this.lawWarned && this.lawT > law.period - 1.4) {
        this.lawWarned = true;
        this.emit({ type: "lawWarn", law });
      }
      if (this.lawT >= law.period) {
        this.lawT = 0;
        this.lawWarned = false;
        this.applyLaw(law);
      }
    }
    if (this.phase === "fight") {
      if (this.auto && this.ultimateReady && this.phaseTime > 1.2 && (this.side(1).length >= 2 || this.boss)) this.ultimate();
      this.checkEnd();
    }
  }

  private checkEnd(): void {
    const reviving = this.units.some((u) => u.spec.side === 0 && u.rising);
    if (!this.side(0).length && !reviving) return this.finish(false);
    if (this.time > TIME_LIMIT) return this.finish(false);
    if (this.side(1).length) return;
    if (this.units.some((u) => u.spec.side === 0 && u.alive && u.state !== "idle")) return;
    if (this.units.some((u) => u.spec.side === 1 && u.t < 0.6)) return;
    // Tous les ennemis debout sont battus : celui qui gisait à terre se transforme en boss.
    const fallen = this.units.find((u) => u.spec.side === 1 && u.pendingTransform && !u.alive);
    if (fallen) return this.transformFallen(fallen);
    if (this.wave + 1 < this.waves.length) {
      this.setPhase("travel");
      this.emit({ type: "travel", duration: TRAVEL_TIME });
      for (const u of this.side(0)) {
        u.state = "travel";
        u.t = 0;
        this.heal(u, u.maxHp * 0.06);
      }
    } else this.finish(true);
  }

  /** Un ennemi de Noël battu se relève en boss : nouvelle forme, plus grande, vie repartie à 100 %. */
  private transformFallen(u: Unit): void {
    const boss = u.spec.transform;
    if (!boss) return;
    const from = u.spec.key;
    const kind: TransformKind = boss.key === "ours-polaire-givre" ? "gel" : boss.key === "wendigo-noel" ? "wendigo" : "essaim";
    u.spec = { ...boss, slot: u.spec.slot, row: u.spec.row };
    u.pendingTransform = false;
    u.transformed = true;
    u.alive = true;
    u.maxHp = boss.stats.hp;
    u.hp = u.maxHp;
    u.shield = 0;
    u.shieldTime = 0;
    u.energy = 0;
    u.statuses = [];
    u.charge = null;
    u.nextCharge = boss.boss ? 9 : 12;
    u.queued = false;
    u.counter = false;
    u.rising = false;
    u.cooldown = 1.4;
    u.reactAt = {};
    u.vulnDot = 0;
    u.relicAt = {};
    [u.homeX, u.homeY] = this.place(u.spec, true);
    u.x = u.homeX;
    u.y = u.homeY;
    u.z = boss.flying ? 84 : 0;
    u.state = "transform";
    u.t = 0;
    this.emit({ type: "transform", unit: u.id, from, to: boss.key, kind });
    // Le round suivant commence normalement : l'équipe souffle un peu, comme entre deux vagues.
    for (const a of this.side(0)) this.heal(a, a.maxHp * 0.06);
    this.setPhase("transform");
  }

  private finish(won: boolean): void {
    this.won = won;
    this.setPhase("end");
    this.emit({ type: "end", won });
  }

  private updateUnit(u: Unit, dt: number): void {
    u.t += dt;
    u.hurt = Math.max(0, u.hurt - dt);
    u.vulnDot = Math.max(0, u.vulnDot - dt);
    if (!u.alive) return;
    if (u.shield > 0) {
      u.shieldTime -= dt;
      if (u.shieldTime <= 0) u.shield = 0;
    }
    for (const s of u.statuses) {
      s.time -= dt;
      if (s.kind === "brulure" || s.kind === "poison") {
        s.tick -= dt;
        if (s.tick <= 0 && this.phase === "fight") {
          s.tick += 1;
          // Réaction Faille : les altérations deviennent critiques.
          this.wound(u, s.value * (u.vulnDot > 0 ? 1.6 : 1), this.unit(s.source) ?? null, u.vulnDot > 0, 1, "dot");
          if (!u.alive) return;
        }
      }
    }
    if (u.statuses.length) u.statuses = u.statuses.filter((s) => s.time > 0);
    if (u.spec.passive?.kind === "regen" && this.phase === "fight") {
      u.regenTick += dt;
      if (u.regenTick >= 2) {
        u.regenTick = 0;
        this.heal(u, (u.maxHp * u.spec.passiveValue) / 100);
      }
    }

    const veil = this.relic(u, "aurore");
    if (veil && this.phase === "fight") {
      u.relicAt.aurore = (u.relicAt.aurore ?? 5) + dt;
      if (u.relicAt.aurore >= 8) {
        u.relicAt.aurore = 0;
        const team = this.side(u.spec.side);
        this.emit({ type: "relic", unit: u.id, key: "aurore", targets: team.map((a) => a.id) });
        for (const a of team) {
          a.shield = Math.max(a.shield, Math.round(a.maxHp * 0.09 * veil));
          a.shieldTime = 7;
        }
      }
    }

    const speed = this.haste(u);
    switch (u.state) {
      case "enter": {
        const dir = Math.sign(u.homeX - u.x);
        u.x += dir * 560 * dt;
        if (dir === 0 || (u.homeX - u.x) * dir <= 0) {
          u.x = u.homeX;
          u.state = "idle";
          u.t = 0;
        }
        return;
      }
      case "travel":
        if (this.phase !== "travel") {
          u.state = "idle";
          u.t = 0;
        }
        return;
      case "idle":
        if (u.spec.flying) u.z = 30 + Math.sin(this.time * 2.2 + u.id * 1.7) * 5;
        break;
      case "transform": {
        if (this.phase !== "transform") {
          u.state = "idle";
          u.t = 0;
          u.z = u.spec.flying ? 30 : 0;
          break;
        }
        const k = Math.min(1, u.t / 2.1);
        u.z = u.spec.flying ? 84 * (1 - k) + 26 * k + Math.sin(k * Math.PI) * 26 : Math.sin(k * Math.PI) * 8;
        break;
      }
      case "dash": {
        u.z *= Math.max(0, 1 - dt * 2.5);
        const target = this.unit(u.target);
        if (!target?.alive || this.stunned(u)) {
          this.goHome(u);
          return;
        }
        const gap = (target.spec.boss ? 168 : 124) * (u.spec.boss ? 1.25 : 1);
        const tx = target.x + (u.spec.side === 0 ? -gap : gap);
        const ty = target.y + 3;
        const d = Math.hypot(tx - u.x, ty - u.y);
        const move = 860 * dt * Math.max(0.6, speed);
        if (d <= move) {
          u.x = tx;
          u.y = ty;
          u.state = "strike";
          u.t = 0;
          u.struck = false;
        } else {
          u.x += ((tx - u.x) / d) * move;
          u.y += ((ty - u.y) / d) * move;
        }
        return;
      }
      case "strike":
        u.z = 0;
        if (!u.struck && u.t >= STRIKE_HIT) {
          u.struck = true;
          this.release(u);
        }
        if (u.t >= STRIKE_TIME) this.goHome(u);
        return;
      case "return": {
        const k = Math.min(1, u.t / 0.34);
        u.x += (u.homeX - u.x) * Math.min(1, dt * 11);
        u.y += (u.homeY - u.y) * Math.min(1, dt * 11);
        u.z = Math.sin(k * Math.PI) * 34;
        if (k >= 1) {
          u.x = u.homeX;
          u.y = u.homeY;
          u.z = 0;
          u.state = "idle";
          u.t = 0;
        }
        return;
      }
      case "cast":
        if (u.t >= CAST_TIME) {
          u.state = "idle";
          u.t = 0;
          u.counter = false;
          u.cooldown = Math.max(u.cooldown, 0.5 * this.talent(u).cooldown);
        }
        return;
      default:
        return;
    }

    if (this.phase !== "fight" || this.stunned(u)) return;
    if (u.spec.side === 0 && u.spec.skill) {
      const gain = dt * 3.4 * this.talent(u).energy * (this.opts.synergy?.energy ?? 1);
      const before = u.energy;
      u.energy = Math.min(ENERGY_MAX, u.energy + gain);
      if (before < ENERGY_MAX && u.energy >= ENERGY_MAX) this.emit({ type: "ready", unit: u.id });
      if (u.energy >= ENERGY_MAX) {
        if (u.queued) return this.beginCast(u, false);
        u.readyFor += dt;
        // L'entrée en scène d'un boss n'est jamais couverte par une compétence.
        const opening = this.boss ? 1.5 : 0.4;
        if (this.auto && u.readyFor > 0.35 && this.phaseTime > opening && this.wantsToCast(u)) return this.beginCast(u, false);
      }
    }
    if (u.spec.boss || u.spec.elite) {
      if (u.charge) {
        u.charge.time -= dt;
        if (u.charge.time <= 0) {
          u.charge = null;
          u.nextCharge = u.spec.boss ? 13 : 17;
          if (u.spec.skill) this.beginCast(u, false);
          else this.chargedStrike(u);
        }
        return;
      }
      u.nextCharge -= dt;
      if (u.nextCharge <= 0 && this.side(0).length) {
        const max = u.maxHp * (u.spec.boss ? 0.085 : 0.13);
        u.charge = { time: u.spec.boss ? 5.5 : 3.6, total: u.spec.boss ? 5.5 : 3.6, hp: max, max };
        this.emit({ type: "charge", unit: u.id });
        return;
      }
    } else if (u.spec.side === 1 && u.spec.skill) {
      // Les méchants spécialistes chargent leur compétence à leur rythme.
      u.energy = Math.min(ENERGY_MAX, u.energy + dt * 9.5);
      if (u.energy >= ENERGY_MAX && this.phaseTime > 2.5 && this.wantsToCast(u)) return this.beginCast(u, false);
    }
    u.cooldown -= dt * speed;
    if (u.cooldown <= 0) {
      const target = this.pickTarget(u);
      if (!target) return;
      u.cooldown = (u.spec.boss ? 2.5 : 2.05) * (0.92 + this.rand() * 0.16) * this.talent(u).cooldown;
      u.target = target.id;
      u.t = 0;
      u.struck = false;
      u.state = u.spec.ranged ? "strike" : "dash";
      this.emit({ type: "strike", unit: u.id, target: target.id });
    }
  }

  /** Les élites sans compétence libèrent leur charge en un coup renforcé. */
  private chargedStrike(u: Unit): void {
    const target = this.pickTarget(u);
    if (!target) {
      u.state = "idle";
      return;
    }
    u.target = target.id;
    u.state = u.spec.ranged ? "strike" : "dash";
    u.t = 0;
    u.struck = false;
    u.chargedHit = 2.3;
    u.cooldown = 2.2;
    this.emit({ type: "strike", unit: u.id, target: target.id });
  }

  /** IA : soigne au bon moment, casse les charges, évite de gâcher un soin. */
  private wantsToCast(u: Unit): boolean {
    const s = u.spec.skill!;
    const foes = this.side(u.spec.side === 0 ? 1 : 0);
    if (!foes.length) return false;
    const friends = this.side(u.spec.side);
    if (s.power <= 0) {
      const hurt = friends.some((a) => a.hp / a.maxHp < 0.72);
      return hurt || u.readyFor > 8;
    }
    if (foes.some((f) => f.charge)) return true;
    const healish = s.effects.some((e) => e.kind === "soin" || e.kind === "bouclier");
    if (healish && friends.some((a) => a.hp / a.maxHp < 0.5)) return true;
    if (s.area) return foes.length >= 2 || u.readyFor > 4.5;
    return true;
  }

  /** Ciblage : les corps à corps doivent percer la ligne de front. */
  private pickTarget(u: Unit): Unit | undefined {
    const all = this.side(u.spec.side === 0 ? 1 : 0).filter((f) => f.state !== "enter");
    if (!all.length) return undefined;
    let foes = all;
    if (!u.spec.ranged && !u.spec.boss) {
      const front = this.row(u.spec.side === 0 ? 1 : 0, 0).filter((f) => f.state !== "enter");
      if (front.length && this.rand() < 0.88) foes = front;
    }
    const weights = foes.map((f) => (f.spec.row === 0 ? 2.4 : 1) * (f.spec.slot === 0 ? 1.4 : 1) * (f.spec.role === "gardien" ? 2 : 1) * (f.spec.boss ? 2.6 : 1) * (u.spec.side === 0 && f.hp / f.maxHp < 0.4 ? 2.4 : 1) * (f.hp / f.maxHp < 0.25 ? 1.6 : 1));
    let roll = this.rand() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < foes.length; i++) if ((roll -= weights[i]) < 0) return foes[i];
    return foes[0];
  }

  private goHome(u: Unit): void {
    u.state = Math.hypot(u.x - u.homeX, u.y - u.homeY) < 6 ? "idle" : "return";
    u.t = 0;
  }

  private release(u: Unit): void {
    const target = this.unit(u.target);
    if (!target) return;
    if (u.spec.side === 0 && u.spec.skill) u.energy = Math.min(ENERGY_MAX, u.energy + 13 * this.talent(u).energy);
    else if (u.spec.side === 1 && !u.spec.boss && !u.spec.elite && u.spec.skill) u.energy = Math.min(ENERGY_MAX, u.energy + 8);
    else u.energy = 0;
    const power = u.chargedHit;
    u.chargedHit = 1;
    if (!u.spec.ranged) {
      this.hit(u, target, power, "hit");
      return;
    }
    const time = Math.hypot(target.x - u.x, target.y - u.y) / 780;
    this.emit({ type: "projectile", unit: u.id, target: target.id, time });
    this.later(time, () => {
      if (target.alive && this.phase === "fight") this.hit(u, target, 0.92 * power, "hit");
    });
  }
}

const ALTERATION_SET = new Set<string>(["brulure", "poison", "gel", "etourdi", "marque", "ebloui"]);
const BUFFS = new Set<string>(["atk", "def", "spd", "crit"]);
export type { Alteration, Row };
