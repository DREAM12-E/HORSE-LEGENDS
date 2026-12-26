"use client";
/**
 * Toutes les actions du jeu exécutées localement dans le navigateur
 * et enregistrées dans `localStorage` à la fin de chaque opération réussie.
 */
import { z } from "zod";
import { rarityIndex, TEAM_SIZE, type Rarity } from "@/game/data/core";
import { ACHIEVEMENTS, DAILY_BONUS, DAILY_QUESTS, GEAR_MAX_LEVEL, ITEM, SHOP, SLOTS, XMAS_HORSE_CHANCE, XMAS_SUMMON_COST, xmasEventActive } from "@/game/data/economy";
import { HORSE, applyCustomHorseDefs, builtinHorseDef, sanitizeHorseDef, slugifyHorseKey, type HorseDef } from "@/game/data/horses";
import { verifyAdminCode } from "@/game/admin-auth";
import { BOSS_DIFFICULTY, buildRun, recommendedFor, xmasTicketsFor, type GameMode } from "@/game/data/mechanics";
import { ENEMY, REGION, REGIONS, STAGES_PER_REGION } from "@/game/data/world";
import {
  FUSION_COST, IDLE_CAP_HOURS, MAX_STARS, PITY, SKILL_MAX, SUMMON_COST, evolveCost, gearBonus, gearCost, gearValue, idleRate, isMaxLevel, levelCap, passiveValue,
  playerXpToNext, rollRarity, runRewards, skillCost, talentsOf, trainCost, xpToNext, type OwnedGear,
} from "@/game/logic/progression";
import {
  clearedCount, frontier, isUnlocked, metricValue, progressKey, today, type BattleOutcome, type GrantedReward, type PlayerSnapshot, type SummonResult,
} from "@/game/logic/snapshot";
import { GameError, LocalPlayerSession, clearLocalSave, loadOrCreateSave, random } from "./session";

// Messages de validation en français pour tout ce qui n'est pas personnalisé.
z.config(z.locales.fr());

interface Action<S extends z.ZodType> {
  schema: S;
  run: (me: LocalPlayerSession, input: z.infer<S>) => unknown;
}

const action = <S extends z.ZodType>(schema: S, run: Action<S>["run"]): Action<S> => ({ schema, run });

const horseKey = z.string().refine((k) => k in HORSE, "Cheval inconnu");
const nothing = z.object({}).loose();

/* ------------------------------------------------- Utilitaires administrateur */
const tuningSchema = z.object({
  hp: z.number().min(0.3).max(3).optional(),
  atk: z.number().min(0.3).max(3).optional(),
  def: z.number().min(0.3).max(3).optional(),
  spd: z.number().min(0.3).max(3).optional(),
  crit: z.number().min(0.3).max(3).optional(),
});
const bonusSchema = z.object({
  hp: z.number().int().min(-100000).max(1000000).optional(),
  atk: z.number().int().min(-100000).max(1000000).optional(),
  def: z.number().int().min(-100000).max(1000000).optional(),
  spd: z.number().int().min(-100000).max(1000000).optional(),
  crit: z.number().int().min(-90).max(100).optional(),
});

function requireAdmin(code: string): void {
  if (!verifyAdminCode(code)) throw new GameError("Accès refusé");
}

function upsertCustomDef(me: LocalPlayerSession, def: HorseDef): void {
  const idx = me.data.customHorses.findIndex((d) => d.key === def.key);
  if (idx >= 0) me.data.customHorses[idx] = def;
  else me.data.customHorses.push(def);
  applyCustomHorseDefs(me.data.customHorses);
}

function refillTeam(me: LocalPlayerSession): void {
  if (!me.data.team.some(Boolean) && me.horses.size) {
    const first = [...me.horses.keys()][0];
    me.data.team = me.data.team.map((t, i) => (i === 0 ? first : t));
  }
}

function removeFromTeam(me: LocalPlayerSession, key: string): void {
  me.data.team = me.data.team.map((t) => (t === key ? null : t));
  refillTeam(me);
}

function removeOwnedHorse(me: LocalPlayerSession, key: string): void {
  if (!me.horses.has(key)) throw new GameError("Ce cheval ne fait pas partie de votre écurie.");
  if (me.horses.size <= 1) throw new GameError("Impossible de retirer votre dernier cheval.");
  for (const g of me.gear.values()) if (g.horse === key) g.horse = null;
  me.horses.delete(key);
  removeFromTeam(me, key);
}

export const ACTIONS = {
  /* --------------------------------------------------------- Invocation */
  summon: action(z.object({ banner: z.string(), count: z.union([z.literal(1), z.literal(10)]) }), (me, { banner, count }) => {
    if (banner === "noel") {
      // Portail de l'événement XMAS DAYS : payé en tickets cadeaux, chevaux de Noël en vedette.
      if (!xmasEventActive(me.data.xmasOverride)) throw new GameError("L'événement XMAS DAYS n'est pas actif.");
      me.spendXmasTickets(XMAS_SUMMON_COST[count]);
      const results: SummonResult[] = [];
      for (let i = 0; i < count; i++) {
        const forced = count === 10 && i === 9 && results.every((r) => r.rarity !== "xmas");
        const isXmas = forced || random() < XMAS_HORSE_CHANCE;
        const rarity: Rarity = isXmas ? "xmas" : rollRarity(random, "commun");
        const horse = me.pickHorse(rarity, isXmas ? ["christophe", "reindeer"] : []);
        results.push({ horse, rarity, ...me.addHorse(horse) });
      }
      me.bump("summons", count);
      return { results };
    }
    const region = REGION[banner];
    if (banner !== "ancestral" && !region) throw new GameError("Portail inconnu.");
    if (region && !isUnlocked(me, REGIONS.indexOf(region), 1)) throw new GameError("Ce portail est encore scellé.");
    me.spend("gems", SUMMON_COST[count]);
    const results: SummonResult[] = [];
    for (let i = 0; i < count; i++) {
      me.data.pityLegendary += 1;
      me.data.pityMythic += 1;
      let min: Rarity = "commun";
      const lastOfTen = count === 10 && i === 9 && results.every((r) => rarityIndex(r.rarity) < rarityIndex("epique"));
      if (me.data.pityMythic >= PITY.mythique) min = "mythique";
      else if (me.data.pityLegendary >= PITY.legendaire) min = "legendaire";
      else if (lastOfTen) min = "epique";
      const rarity = rollRarity(random, min, region?.luck);
      if (rarityIndex(rarity) >= rarityIndex("legendaire")) me.data.pityLegendary = 0;
      if (rarityIndex(rarity) >= rarityIndex("mythique")) me.data.pityMythic = 0;
      const horse = me.pickHorse(rarity, region?.horses);
      results.push({ horse, rarity, ...me.addHorse(horse) });
    }
    me.bump("summons", count);
    return { results };
  }),

  /* -------------------------------------------------------------- Équipe */
  setTeam: action(z.object({ team: z.array(horseKey.nullable()).length(TEAM_SIZE) }), (me, { team }) => {
    const picked = team.filter((k): k is string => k !== null);
    if (!picked.length) throw new GameError("L'équipe doit compter au moins un cheval.");
    if (new Set(picked).size !== picked.length) throw new GameError("Un cheval ne peut occuper qu'une seule place.");
    picked.forEach((k) => me.horse(k));
    me.data.team = team;
    return {};
  }),

  /* ------------------------------------------------------------- Combats */
  startRun: action(
    z.object({
      mode: z.enum(["histoire", "infini", "boss", "defi", "noel"]),
      stage: z.number().int().min(1).max(REGIONS.length * STAGES_PER_REGION).optional(),
      boss: z.number().int().min(0).max(REGIONS.length - 1).optional(),
      difficulty: z.number().int().min(1).max(3).optional(),
    }),
    (me, input) => {
      const team = me.data.team.filter((k): k is string => k !== null);
      if (!team.length) throw new GameError("Placez au moins un cheval dans l'équipe.");
      const day = today();
      const front = frontier(me);
      const stage = input.mode === "histoire" ? input.stage ?? Math.min(REGIONS.length * STAGES_PER_REGION, front + 1) : input.mode === "noel" ? Math.max(1, Math.min(STAGES_PER_REGION, input.stage ?? 1)) : 0;
      const run = buildRun(input.mode, {
        stage: stage || undefined,
        tier: me.records.endless.tier,
        boss: input.boss ?? 0,
        difficulty: input.difficulty ?? 1,
        day,
        frontier: front,
      });
      if (input.mode === "histoire") {
        const regionIndex = Math.floor((stage - 1) / STAGES_PER_REGION);
        const inRegion = ((stage - 1) % STAGES_PER_REGION) + 1;
        if (!isUnlocked(me, regionIndex, inRegion)) throw new GameError("Terminez d'abord l'étape précédente.");
      }
      if (input.mode === "infini" && me.records.endless.tier < 1) me.records.endless.tier = 1;
      if (input.mode === "boss") {
        const index = input.boss ?? 0;
        const difficulty = input.difficulty ?? 1;
        const previousBeaten =
          (me.records.boss[String(index - 1)] ?? 0) >= 1 ||
          Boolean(me.progress[progressKey(REGIONS[index - 1]?.key ?? "", STAGES_PER_REGION)]);
        if (index > 0 && !previousBeaten) throw new GameError(`Vainquez d'abord ${ENEMY[REGIONS[index - 1].boss].name}.`);
        if (difficulty > 1 && (me.records.boss[`${index}:${difficulty - 1}`] ?? 0) < 1) {
          throw new GameError(`Terminez d'abord ${BOSS_DIFFICULTY[difficulty - 2]}.`);
        }
      }
      if (input.mode === "defi") {
        if (me.records.daily === day) throw new GameError("Le défi du jour est déjà relevé. Revenez demain.");
        if (clearedCount(me) < 3) throw new GameError("Remportez trois étapes d'histoire pour débloquer le Défi du Jour.");
      }
      if (input.mode === "noel") {
        if (!xmasEventActive(me.data.xmasOverride)) throw new GameError("L'événement XMAS DAYS n'est pas actif.");
        if (stage > 1 && !me.progress[progressKey("noel", stage - 1)]) throw new GameError("Terminez d'abord l'étape précédente du Village de Sucre d'Orge.");
      }
      const params = { stage, boss: input.boss ?? 0, difficulty: input.difficulty ?? 1, day };
      const battle = me.startBattleRecord({ regionKey: run.region.key, stage, mode: input.mode, params, team });
      return {
        battleId: battle.id,
        mode: input.mode,
        label: run.label,
        region: run.region.key,
        waves: run.waves.length,
        reco: recommendedFor(run),
        mods: { key: run.mods.key, name: run.mods.name, text: run.mods.text, icon: run.mods.icon },
        params,
      };
    },
  ),

  finishRun: action(
    z.object({
      battleId: z.string().uuid(),
      won: z.boolean(),
      time: z.number().min(0).max(3600),
      alive: z.number().int().min(0).max(TEAM_SIZE),
      kills: z.number().int().min(0).max(80),
      skills: z.number().int().min(0).max(400),
      reactions: z.number().int().min(0).max(400),
      counters: z.number().int().min(0).max(400),
      galops: z.number().int().min(0).max(60),
    }),
    (me, input): BattleOutcome => {
      const battle = me.takeBattleRecord(input.battleId);
      if (!battle) throw new GameError("Ce combat est déjà terminé.");
      const params = battle.params ?? { stage: 0, boss: 0, difficulty: 1, day: today() };
      const mode = (battle.mode ?? "histoire") as GameMode;
      const run = buildRun(mode, {
        stage: params.stage || undefined,
        tier: me.records.endless.tier,
        boss: params.boss ?? 0,
        difficulty: params.difficulty ?? 1,
        day: params.day ?? today(),
        frontier: frontier(me),
      });
      const total = run.waves.reduce((s, w) => s + w.length, 0);
      const elapsed = (Date.now() - battle.startedAt) / 1000;
      const won = input.won && elapsed > 0.8 + run.waves.length * 0.6;

      const rw = runRewards(run, won);
      const lucky = battle.team.map((k) => HORSE[k]).find((h) => h?.passive.kind === "or");
      const coins = Math.round(rw.coins * (lucky ? 1 + passiveValue(lucky, me.horse(lucky.key).passiveLevel) / 100 : 1));
      me.earn("coins", coins);
      const horseXp = battle.team.map((key) => {
        const horse = me.horse(key);
        const from = horse.level;
        me.giveXp(horse, rw.horseXp);
        return { key, amount: rw.horseXp, from, to: horse.level };
      });
      me.bump("kills", Math.min(total, input.kills));
      me.bump("skills", Math.min(160, input.skills));
      me.records.reactions = Math.min(999999, me.records.reactions + Math.min(200, input.reactions));
      me.records.counters = Math.min(999999, me.records.counters + Math.min(200, input.counters));
      me.records.galops = Math.min(99999, me.records.galops + Math.min(40, input.galops));
      const playerLevels = me.givePlayerXp(rw.playerXp);

      const outcome: BattleOutcome = {
        won, mode, label: run.label, stars: 0, bestStars: 0, coins, horseXp, playerXp: rw.playerXp, playerLevels,
        firstClear: [], drops: [], records: me.records,
      };
      if (!won) {
        if (mode === "infini") me.records.endless.tier = 1;
        return outcome;
      }

      const drops: GrantedReward[] = [];
      if (random() < rw.gearChance) drops.push(...me.grant({ gear: { count: 1, min: mode === "histoire" ? "rare" : "epique" } }));
      if (random() * 100 < rw.relicChance) drops.push(...me.grant({ relic: 1 }));
      if (random() < 0.4) drops.push(...me.grant({ items: random() < 0.22 + run.rank * 0.006 ? { pomme: 1 } : { carotte: 1 + Math.floor(random() * 3) } }));
      if (mode !== "histoire" || random() < 0.3) drops.push(...me.grant({ tokens: mode === "histoire" ? 2 : 6 + Math.floor(run.rank / 6) }));
      me.bump("wins", 1);
      if (run.waves.some((w) => w.some((u) => ENEMY[u.enemy].boss))) me.bump("bosses", 1);

      if (mode === "histoire") {
        const stage = params.stage || 1;
        const regionIndex = Math.floor((stage - 1) / STAGES_PER_REGION);
        const inRegion = ((stage - 1) % STAGES_PER_REGION) + 1;
        const region = REGIONS[regionIndex];
        const par = inRegion === STAGES_PER_REGION ? 75 : 25 + run.waves.length * 14;
        const stars = 1 + (input.alive >= battle.team.length ? 1 : 0) + (input.time <= par ? 1 : 0);
        const { first, record } = me.recordStage(region.key, inRegion, stars, Math.round(input.time));
        outcome.stars = stars;
        outcome.bestStars = record.stars;
        outcome.firstClear = first ? me.grant(rw.first) : [];
        if (first && inRegion === STAGES_PER_REGION) {
          const key = region.trophy;
          outcome.firstClear.push({ kind: "horse", key, rarity: HORSE[key].rarity, isNew: me.addHorse(key).isNew });
        }
      } else if (mode === "noel") {
        const stage = params.stage || 1;
        const par = [5, 7, 9, 10].includes(stage) ? 110 : 25 + run.waves.length * 14;
        const stars = 1 + (input.alive >= battle.team.length ? 1 : 0) + (input.time <= par ? 1 : 0);
        const { first, record } = me.recordStage("noel", stage, stars, Math.round(input.time));
        outcome.stars = stars;
        outcome.bestStars = record.stars;
        outcome.firstClear = first ? me.grant(rw.first) : [];
        const tickets = xmasTicketsFor(stage, first);
        me.earnXmasTickets(tickets);
        outcome.firstClear.push({ kind: "xmasTicket", amount: tickets });
        if (first) {
          // Événements spéciaux : Christophe et Reindeer ne sont offerts que s'ils ne sont pas déjà possédés.
          const missing = stage === 5 ? ["christophe"] : stage === 7 ? ["reindeer"] : stage === STAGES_PER_REGION ? ["christophe", "reindeer"] : [];
          for (const key of missing) {
            if (!me.horses.has(key)) outcome.firstClear.push({ kind: "horse", key, rarity: HORSE[key].rarity, isNew: me.addHorse(key).isNew });
          }
          if (stage === 5 || stage === 7 || stage === STAGES_PER_REGION) me.bump("bosses", 1);
        }
      } else {
        outcome.firstClear = me.grant(rw.first);
        if (mode === "infini") {
          const tier = me.records.endless.tier;
          me.records.endless.best = Math.max(me.records.endless.best, tier);
          me.records.endless.tier = tier + 1;
        }
        if (mode === "boss") {
          const k = String(params.boss ?? 0);
          const d = params.difficulty ?? 1;
          me.records.boss[k] = Math.max(me.records.boss[k] ?? 0, d);
          me.records.boss[`${k}:${d}`] = 1;
        }
        if (mode === "defi") me.records.daily = params.day ?? today();
      }
      outcome.drops = drops;
      outcome.records = me.records;
      return outcome;
    },
  ),

  /* -------------------------------------------------------- Améliorations */
  train: action(z.object({ horse: horseKey, levels: z.number().int().min(1).max(60) }), (me, { horse, levels }) => {
    const h = me.horse(horse);
    const cap = levelCap(h.stage);
    if (h.level >= cap) throw new GameError("Niveau maximal atteint : faites évoluer ce cheval.");
    let plan = trainCost(h, levels, cap);
    while (plan.levels > 1 && plan.coins > me.data.coins) plan = trainCost(h, plan.levels - 1, cap);
    me.spend("coins", plan.coins);
    h.level += plan.levels;
    h.xp = 0;
    me.bump("levels", plan.levels);
    return { gained: plan.levels };
  }),

  feed: action(z.object({ horse: horseKey, item: z.enum(["carotte", "pomme", "avoine"]), count: z.number().int().min(1).max(99) }), (me, { horse, item, count }) => {
    const h = me.horse(horse);
    if (h.level >= levelCap(h.stage)) throw new GameError("Niveau maximal atteint : faites évoluer ce cheval.");
    me.useItem(item, count, ITEM[item].name);
    return { gained: me.giveXp(h, (ITEM[item].xp ?? 0) * count) };
  }),

  evolve: action(z.object({ horse: horseKey, talent: z.enum(["assaut", "endurance", "arcane"]) }), (me, { horse, talent }) => {
    const h = me.horse(horse);
    if (h.stage >= 2) throw new GameError("Ce cheval a atteint sa forme ultime.");
    if (h.level < levelCap(h.stage)) throw new GameError(`Atteignez d'abord le niveau ${levelCap(h.stage)}.`);
    const cost = evolveCost(h.stage);
    me.useItem("essence", cost.essence, ITEM.essence.name);
    if (cost.astral) me.useItem("astral", cost.astral, ITEM.astral.name);
    me.spend("coins", cost.coins);
    h.stage += 1;
    h.xp = 0;
    const list = talentsOf(h);
    list[h.stage - 1] = talent;
    h.talents = list;
    me.bump("evolutions", 1);
    return { stage: h.stage, talent };
  }),

  fuse: action(z.object({ horse: horseKey }), (me, { horse }) => {
    const h = me.horse(horse);
    if (h.stars >= MAX_STARS) throw new GameError("Ce cheval possède déjà toutes ses étoiles.");
    const need = FUSION_COST[h.stars];
    if (h.copies < need) throw new GameError(`Il faut ${need} doublon${need > 1 ? "s" : ""} de ce cheval.`);
    h.copies -= need;
    h.stars += 1;
    me.bump("fusions", 1);
    return { stars: h.stars };
  }),

  upgradeSkill: action(z.object({ horse: horseKey, which: z.enum(["skill", "passive"]) }), (me, { horse, which }) => {
    const h = me.horse(horse);
    const field = which === "skill" ? "skillLevel" : "passiveLevel";
    if (h[field] >= SKILL_MAX) throw new GameError("Cette compétence est à son maximum.");
    const cost = skillCost(h[field]);
    me.spend("coins", cost.coins);
    me.spend("tokens", cost.tokens);
    h[field] += 1;
    return { level: h[field] };
  }),

  /* ---------------------------------------------------------- Équipement */
  equip: action(z.object({ gear: z.number().int(), horse: horseKey.nullable() }), (me, { gear, horse }) => {
    const piece = me.gearPiece(gear);
    if (horse) {
      me.horse(horse);
      for (const other of me.gear.values()) {
        if (other.id !== piece.id && other.horse === horse && other.slot === piece.slot) other.horse = null;
      }
    }
    piece.horse = horse;
    return {};
  }),

  autoEquip: action(z.object({ horse: horseKey }), (me, { horse }) => {
    me.horse(horse);
    let changed = 0;
    const score = (g: OwnedGear) => Object.values(gearBonus(g)).reduce((a, b) => a + b, 0) + (g.relic ? 1000 : 0);
    for (const slot of SLOTS) {
      const options = [...me.gear.values()].filter((g) => g.slot === slot && (!g.horse || g.horse === horse)).sort((a, b) => score(b) - score(a));
      if (!options.length || options[0].horse === horse) continue;
      for (const g of options) if (g.horse === horse) g.horse = null;
      options[0].horse = horse;
      changed += 1;
    }
    if (!changed) throw new GameError("Ce cheval porte déjà son meilleur équipement disponible.");
    return { changed };
  }),

  forge: action(z.object({ gear: z.number().int() }), (me, { gear }) => {
    const piece = me.gearPiece(gear);
    if (piece.level >= GEAR_MAX_LEVEL) throw new GameError("Cet équipement est au niveau maximal.");
    me.spend("coins", gearCost(piece.rarity, piece.level));
    piece.level += 1;
    me.bump("forges", 1);
    return { level: piece.level };
  }),

  sell: action(z.object({ gear: z.array(z.number().int()).min(1).max(200) }), (me, { gear }) => {
    let coins = 0;
    for (const id of new Set(gear)) {
      const piece = me.gearPiece(id);
      if (piece.relic) throw new GameError("Une relique est unique : elle ne se vend pas.");
      if (piece.horse) throw new GameError("Retirez d'abord cet équipement du cheval qui le porte.");
      coins += gearValue(piece);
      me.removeGear(piece);
    }
    me.earn("coins", coins);
    return { coins };
  }),

  /* ------------------------------------------------ Boutique et missions */
  buy: action(z.object({ offer: z.string() }), (me, { offer }) => {
    const o = SHOP.find((x) => x.key === offer);
    if (!o) throw new GameError("Offre indisponible.");
    const bought = me.data.daily.bought[o.key] ?? 0;
    if (o.limit && bought >= o.limit) throw new GameError("Cette offre revient demain.");
    if (o.price) me.spend(o.price.currency, o.price.amount);
    me.data.daily.bought[o.key] = bought + 1;
    return { rewards: me.grant(o.reward) };
  }),

  claimQuest: action(z.object({ quest: z.string() }), (me, { quest }) => {
    const { daily } = me.data;
    if (daily.claimed.includes(quest)) throw new GameError("Récompense déjà récupérée.");
    if (quest === "bonus") {
      if (!DAILY_QUESTS.every((q) => daily.claimed.includes(q.key))) throw new GameError("Terminez toutes les missions du jour.");
      daily.claimed.push("bonus");
      return { rewards: me.grant(DAILY_BONUS) };
    }
    const q = DAILY_QUESTS.find((x) => x.key === quest);
    if (!q || daily.counters[q.counter] < q.goal) throw new GameError("Mission inachevée.");
    daily.claimed.push(q.key);
    return { rewards: me.grant(q.reward) };
  }),

  claimAchievement: action(z.object({ key: z.string(), tier: z.number().int().min(0) }), (me, { key, tier }) => {
    const def = ACHIEVEMENTS.find((a) => a.key === key);
    const step = def?.tiers[tier];
    if (!def || !step || metricValue(me.snapshot(), def.metric) < step.goal) throw new GameError("Succès inachevé.");
    me.claim(`${key}:${tier}`);
    return { rewards: me.grant(step.reward) };
  }),

  claimStars: action(z.object({ region: z.string(), goal: z.union([z.literal(10), z.literal(20), z.literal(30)]) }), (me, { region, goal }) => {
    if (!REGION[region]) throw new GameError("Région inconnue.");
    let stars = 0;
    for (let s = 1; s <= STAGES_PER_REGION; s++) stars += me.progress[progressKey(region, s)]?.stars ?? 0;
    if (stars < goal) throw new GameError("Il manque des étoiles dans cette région.");
    me.claim(`stars:${region}:${goal}`);
    const k = REGIONS.indexOf(REGION[region]) + 1;
    return {
      rewards: me.grant(
        goal === 10 ? { gems: 60 + k * 15 } : goal === 20 ? { gems: 100 + k * 20, items: { essence: 3 } } : { gems: 200 + k * 40, gear: { count: 1, min: "epique" } },
      ),
    };
  }),

  claimIdle: action(nothing, (me) => {
    const hours = Math.min(IDLE_CAP_HOURS, (Date.now() - me.data.idleSince) / 3_600_000);
    const coins = Math.floor(hours * idleRate(clearedCount(me)));
    if (coins < 1) throw new GameError("La récolte vient tout juste de commencer.");
    me.data.idleSince = Date.now();
    const carottes = Math.floor(hours * 1.2);
    return {
      rewards: me.grant({
        coins,
        ...(carottes ? { items: { carotte: carottes } } : {}),
        ...(hours >= 4 ? { tokens: Math.floor(hours / 2) } : {}),
      }),
    };
  }),

  /* -------------------------------------------------------------- Compte */
  setAvatar: action(z.object({ horse: horseKey }), (me, { horse }) => {
    me.horse(horse);
    me.data.avatarKey = horse;
    return {};
  }),

  setTitle: action(z.object({ horse: horseKey.nullable() }), (me, { horse }) => {
    if (horse === null) {
      me.data.titleKey = undefined;
      return {};
    }
    if (!isMaxLevel(me.horse(horse))) throw new GameError("Ce titre se débloque en atteignant le niveau max avec ce cheval.");
    me.data.titleKey = horse;
    return {};
  }),

  rename: action(z.object({ name: z.string().trim().min(2).max(18) }), (me, { name }) => {
    me.data.name = name.replace(/\s+/g, " ");
    return {};
  }),

  /* ------------------------------------------------- Panel administrateur */
  adminSetCurrency: action(
    z.object({ code: z.string().min(1).max(64), currency: z.enum(["coins", "gems", "tokens"]), amount: z.number().int().min(0).max(2_000_000_000) }),
    (me, { code, currency, amount }) => {
      requireAdmin(code);
      me.data[currency] = amount;
      return { currency, amount };
    },
  ),

  adminAddCurrency: action(
    z.object({ code: z.string().min(1).max(64), currency: z.enum(["coins", "gems", "tokens"]), delta: z.number().int().min(-2_000_000_000).max(2_000_000_000) }),
    (me, { code, currency, delta }) => {
      requireAdmin(code);
      me.data[currency] = Math.min(2_000_000_000, Math.max(0, me.data[currency] + delta));
      if (delta > 0 && currency === "coins") me.data.counters.earned += delta;
      return { currency, amount: me.data[currency] };
    },
  ),

  adminSetXmasOverride: action(
    z.object({ code: z.string().min(1).max(64), mode: z.enum(["auto", "on", "off"]) }),
    (me, { code, mode }) => {
      requireAdmin(code);
      me.data.xmasOverride = mode;
      return { mode, active: xmasEventActive(mode) };
    },
  ),

  adminSetXmasTickets: action(
    z.object({ code: z.string().min(1).max(64), amount: z.number().int().min(0).max(2_000_000_000) }),
    (me, { code, amount }) => {
      requireAdmin(code);
      me.data.xmasTickets = amount;
      return { amount };
    },
  ),

  adminAddXmasTickets: action(
    z.object({ code: z.string().min(1).max(64), delta: z.number().int().min(-2_000_000_000).max(2_000_000_000) }),
    (me, { code, delta }) => {
      requireAdmin(code);
      me.data.xmasTickets = Math.min(2_000_000_000, Math.max(0, (me.data.xmasTickets ?? 0) + delta));
      return { amount: me.data.xmasTickets };
    },
  ),

  adminGrantHorse: action(z.object({ code: z.string().min(1).max(64), horse: horseKey }), (me, { code, horse }) => {
    requireAdmin(code);
    me.data.disabledHorses = me.data.disabledHorses.filter((k) => k !== horse);
    const { isNew } = me.addHorse(horse);
    return { horse, isNew };
  }),

  adminCreateHorse: action(
    z.object({
      code: z.string().min(1).max(64),
      name: z.string().trim().min(1).max(24),
      breed: z.string().trim().max(32).optional(),
      rarity: z.enum(["commun", "rare", "epique", "legendaire", "mythique", "secret", "xmas"]),
      element: z.enum(["nature", "feu", "givre", "foudre", "lumiere", "ombre"]),
      role: z.enum(["assaillant", "gardien", "soigneur", "soutien", "controleur"]),
      spriteKey: z.string().min(1),
      winged: z.boolean().optional(),
      nameThemeXmas: z.boolean().optional(),
      forms: z.array(z.string().trim().min(1).max(40)).length(3).optional(),
      lore: z.string().max(400).optional(),
      skillName: z.string().trim().min(1).max(32).optional(),
      passiveName: z.string().trim().min(1).max(32).optional(),
      tuning: tuningSchema.optional(),
      level: z.number().int().min(1).max(60).optional(),
      stage: z.number().int().min(0).max(2).optional(),
      skillLevel: z.number().int().min(1).max(SKILL_MAX).optional(),
      passiveLevel: z.number().int().min(1).max(SKILL_MAX).optional(),
    }),
    (me, input) => {
      requireAdmin(input.code);
      const template = builtinHorseDef(input.spriteKey) ?? HORSE[input.spriteKey];
      if (!template) throw new GameError("Apparence inconnue.");
      let key = slugifyHorseKey(input.name);
      let suffix = 2;
      while (key in HORSE || me.data.customHorses.some((d) => d.key === key)) key = `${slugifyHorseKey(input.name)}-${suffix++}`;
      const def = sanitizeHorseDef({
        ...template,
        key,
        name: input.name,
        breed: input.breed || undefined,
        rarity: input.rarity,
        element: input.element,
        role: input.role,
        spriteKey: input.spriteKey,
        winged: input.winged ?? template.winged,
        nameTheme: input.nameThemeXmas ? "xmas" : undefined,
        forms: input.forms ?? template.forms,
        lore: input.lore || template.lore,
        tuning: input.tuning ?? template.tuning,
        skill: { ...template.skill, name: input.skillName || template.skill.name },
        passive: { ...template.passive, name: input.passiveName || template.passive.name },
      });
      if (!def) throw new GameError("Cheval invalide.");
      upsertCustomDef(me, def);
      me.data.disabledHorses = me.data.disabledHorses.filter((k) => k !== key);
      me.addHorse(key);
      const owned = me.horse(key);
      owned.stage = Math.min(2, Math.max(0, input.stage ?? 0));
      owned.level = Math.min(levelCap(owned.stage), Math.max(1, input.level ?? 1));
      owned.xp = 0;
      if (input.skillLevel) owned.skillLevel = input.skillLevel;
      if (input.passiveLevel) owned.passiveLevel = input.passiveLevel;
      return { key };
    },
  ),

  adminUpdateHorseDef: action(
    z.object({
      code: z.string().min(1).max(64),
      horse: horseKey,
      patch: z.object({
        name: z.string().trim().min(1).max(24).optional(),
        breed: z.string().trim().max(32).nullable().optional(),
        rarity: z.enum(["commun", "rare", "epique", "legendaire", "mythique", "secret", "xmas"]).optional(),
        element: z.enum(["nature", "feu", "givre", "foudre", "lumiere", "ombre"]).optional(),
        role: z.enum(["assaillant", "gardien", "soigneur", "soutien", "controleur"]).optional(),
        spriteKey: z.string().min(1).optional(),
        winged: z.boolean().optional(),
        nameThemeXmas: z.boolean().optional(),
        forms: z.array(z.string().trim().min(1).max(40)).length(3).optional(),
        lore: z.string().max(400).optional(),
        tuning: tuningSchema.optional(),
      }),
    }),
    (me, { code, horse, patch }) => {
      requireAdmin(code);
      const current = HORSE[horse];
      if (!current) throw new GameError("Cheval inconnu.");
      const template = patch.spriteKey ? (builtinHorseDef(patch.spriteKey) ?? HORSE[patch.spriteKey]) : undefined;
      if (patch.spriteKey && !template) throw new GameError("Apparence inconnue.");
      const merged: HorseDef = {
        ...current,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.breed !== undefined ? { breed: patch.breed ?? undefined } : {}),
        ...(patch.rarity !== undefined ? { rarity: patch.rarity } : {}),
        ...(patch.element !== undefined ? { element: patch.element } : {}),
        ...(patch.role !== undefined ? { role: patch.role } : {}),
        ...(patch.forms !== undefined ? { forms: [patch.forms[0], patch.forms[1], patch.forms[2]] as HorseDef["forms"] } : {}),
        ...(patch.lore !== undefined ? { lore: patch.lore } : {}),
        ...(patch.tuning !== undefined ? { tuning: patch.tuning } : {}),
        ...(patch.winged !== undefined ? { winged: patch.winged } : {}),
        ...(patch.nameThemeXmas !== undefined ? { nameTheme: patch.nameThemeXmas ? "xmas" as const : undefined } : {}),
        ...(template ? { spriteKey: patch.spriteKey, sheet: template.sheet, attack: template.attack } : {}),
      };
      const def = sanitizeHorseDef(merged);
      if (!def) throw new GameError("Cheval invalide.");
      upsertCustomDef(me, def);
      return { horse };
    },
  ),

  adminResetHorseDef: action(z.object({ code: z.string().min(1).max(64), horse: horseKey }), (me, { code, horse }) => {
    requireAdmin(code);
    if (!builtinHorseDef(horse)) throw new GameError("Ce cheval ne vient pas du jeu d'origine.");
    me.data.customHorses = me.data.customHorses.filter((d) => d.key !== horse);
    applyCustomHorseDefs(me.data.customHorses);
    return { horse };
  }),

  adminEditOwned: action(
    z.object({
      code: z.string().min(1).max(64),
      horse: horseKey,
      patch: z.object({
        level: z.number().int().min(1).max(60).optional(),
        xp: z.number().int().min(0).max(1_000_000).optional(),
        stage: z.number().int().min(0).max(2).optional(),
        stars: z.number().int().min(0).max(MAX_STARS).optional(),
        copies: z.number().int().min(0).max(9999).optional(),
        skillLevel: z.number().int().min(1).max(SKILL_MAX).optional(),
        passiveLevel: z.number().int().min(1).max(SKILL_MAX).optional(),
        bonus: bonusSchema.optional(),
      }),
    }),
    (me, { code, horse, patch }) => {
      requireAdmin(code);
      const h = me.horse(horse);
      if (patch.stage !== undefined) {
        h.stage = patch.stage;
        const list = talentsOf(h);
        for (let i = h.stage; i < list.length; i++) list[i] = null;
        h.talents = list;
      }
      if (patch.level !== undefined) h.level = Math.min(levelCap(h.stage), patch.level);
      if (patch.xp !== undefined) h.xp = h.level >= levelCap(h.stage) ? 0 : Math.min(patch.xp, Math.max(0, xpToNext(h.level) - 1));
      if (patch.stars !== undefined) h.stars = patch.stars;
      if (patch.copies !== undefined) h.copies = patch.copies;
      if (patch.skillLevel !== undefined) h.skillLevel = patch.skillLevel;
      if (patch.passiveLevel !== undefined) h.passiveLevel = patch.passiveLevel;
      if (patch.bonus !== undefined) {
        const clean = Object.fromEntries(Object.entries(patch.bonus).filter(([, v]) => v !== undefined && v !== 0));
        h.bonus = Object.keys(clean).length ? (clean as typeof h.bonus) : undefined;
      }
      return { horse };
    },
  ),

  adminAddXp: action(
    z.object({ code: z.string().min(1).max(64), horse: horseKey, amount: z.number().int().min(1).max(10_000_000) }),
    (me, { code, horse, amount }) => {
      requireAdmin(code);
      const gained = me.giveXp(me.horse(horse), amount);
      return { gained };
    },
  ),

  adminSetHorseEnabled: action(
    z.object({ code: z.string().min(1).max(64), horse: horseKey, enabled: z.boolean() }),
    (me, { code, horse, enabled }) => {
      requireAdmin(code);
      me.data.disabledHorses = enabled
        ? me.data.disabledHorses.filter((k) => k !== horse)
        : [...new Set([...me.data.disabledHorses, horse])];
      if (!enabled) removeFromTeam(me, horse);
      return { horse, enabled };
    },
  ),

  adminRemoveOwned: action(z.object({ code: z.string().min(1).max(64), horse: horseKey }), (me, { code, horse }) => {
    requireAdmin(code);
    removeOwnedHorse(me, horse);
    return { horse };
  }),

  adminDeleteCustomHorse: action(z.object({ code: z.string().min(1).max(64), horse: horseKey }), (me, { code, horse }) => {
    requireAdmin(code);
    if (builtinHorseDef(horse) || !me.data.customHorses.some((d) => d.key === horse)) {
      throw new GameError("Seuls les chevaux créés dans le panel peuvent être supprimés définitivement.");
    }
    if (me.horses.has(horse)) removeOwnedHorse(me, horse);
    me.data.customHorses = me.data.customHorses.filter((d) => d.key !== horse);
    me.data.disabledHorses = me.data.disabledHorses.filter((k) => k !== horse);
    applyCustomHorseDefs(me.data.customHorses);
    return { horse };
  }),

  deleteSave: action(z.object({ confirm: z.literal("EFFACER") }), () => {
    clearLocalSave();
    return { deleted: true };
  }),
} as const;

export type ActionName = keyof typeof ACTIONS;

/** Ouvre la partie sauvegardée dans `localStorage`, ou en initialise une nouvelle. */
export function openLocalSession(): { state: PlayerSnapshot; created: boolean } {
  const { data, created } = loadOrCreateSave();
  return { state: new LocalPlayerSession(data).snapshot(), created };
}

/** Exécute une action validée sur la sauvegarde locale et la persiste atomiquement. */
export function runLocalAction<T = unknown>(name: string, payload: Record<string, unknown> = {}): { result: T; state: PlayerSnapshot } {
  if (!Object.hasOwn(ACTIONS, name)) throw new GameError("Action inconnue.");
  const handler = ACTIONS[name as ActionName] as { schema: z.ZodType; run: (me: LocalPlayerSession, input: unknown) => unknown };
  const parsed = handler.schema.safeParse(payload);
  if (!parsed.success) throw new GameError(parsed.error.issues[0]?.message ?? "Requête invalide.");
  const { data } = loadOrCreateSave();
  const me = new LocalPlayerSession(data);
  const result = handler.run(me, parsed.data) as T;
  if (name === "deleteSave") {
    const fresh = openLocalSession();
    return { result, state: fresh.state };
  }
  me.commit();
  return { result, state: me.snapshot() };
}
