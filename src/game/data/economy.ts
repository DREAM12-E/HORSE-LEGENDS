/** Économie : objets, équipements, boutique, missions et succès. */
import type { Currency, Rarity, StatKey } from "./core";

/* ------------------------------------------------------------------ Objets */
export type ItemKey = "carotte" | "pomme" | "avoine" | "essence" | "astral";

export interface ItemDef {
  key: ItemKey;
  name: string;
  text: string;
  icon: string;
  rarity: Rarity;
  xp?: number;
}

export const ITEMS: readonly ItemDef[] = [
  { key: "carotte", name: "Carotte croquante", text: "Donne 150 points d'expérience à un cheval.", icon: "carrot", rarity: "commun", xp: 150 },
  { key: "pomme", name: "Pomme vermeille", text: "Donne 800 points d'expérience à un cheval.", icon: "apple", rarity: "rare", xp: 800 },
  { key: "avoine", name: "Avoine dorée", text: "Donne 4 000 points d'expérience à un cheval.", icon: "oats", rarity: "epique", xp: 4000 },
  { key: "essence", name: "Essence d'éveil", text: "Nécessaire à la première évolution d'un cheval.", icon: "essence", rarity: "rare" },
  { key: "astral", name: "Cristal astral", text: "Nécessaire à l'évolution ultime d'un cheval.", icon: "astral", rarity: "legendaire" },
];
export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.key, i]));

/* ------------------------------------------------------------ Équipements */
export const SLOTS = ["fers", "selle", "bride", "amulette"] as const;
export type Slot = (typeof SLOTS)[number];
export type GearRarity = Rarity;
/** Le rang Secret est réservé aux reliques, qui portent un pouvoir unique. */
export const GEAR_RARITIES: readonly GearRarity[] = ["commun", "rare", "epique", "legendaire", "mythique", "secret"];

export interface SlotDef {
  label: string;
  icon: string;
  stat: StatKey;
  bonus: StatKey;
  /** Bonus de base (%) pour chaque rareté ; le critique est exprimé en points. */
  values: readonly number[];
  names: readonly string[];
}

export const SLOT: Record<Slot, SlotDef> = {
  fers: { label: "Fers", icon: "horseshoe", stat: "atk", bonus: "spd", values: [6, 10, 16, 24, 36, 50], names: ["Fers rouillés", "Fers d'acier", "Fers runiques", "Fers solaires", "Fers du Destin", "Relique"] },
  selle: { label: "Selle", icon: "saddle", stat: "hp", bonus: "def", values: [7, 12, 19, 28, 42, 58], names: ["Selle de cuir", "Selle de campagne", "Selle brodée", "Selle royale", "Selle des Titans", "Relique"] },
  bride: { label: "Bride", icon: "bridle", stat: "def", bonus: "hp", values: [7, 12, 19, 28, 42, 58], names: ["Bride usée", "Bride tressée", "Bride d'argent", "Bride impériale", "Bride des Anciens", "Relique"] },
  amulette: { label: "Amulette", icon: "amulet", stat: "crit", bonus: "atk", values: [3, 5, 8, 12, 18, 25], names: ["Pendentif simple", "Médaillon gravé", "Talisman lunaire", "Relique dorée", "Œil de l'Infini", "Relique"] },
};

/* --------------------------------------------------------------- Reliques */
export type RelicKey = "orage" | "meteore" | "phenix" | "aurore" | "temps" | "neant" | "singularite" | "genese";
export interface RelicDef {
  key: RelicKey;
  slot: Slot;
  name: string;
  icon: string;
  color: string;
  text: string;
}
export const RELICS: readonly RelicDef[] = [
  { key: "orage", slot: "fers", name: "Fers de l'Orage Éternel", icon: "relic-orage", color: "#8fdcff", text: "Chaque attaque a 25 % de chances de déclencher un éclair qui rebondit sur deux autres ennemis." },
  { key: "meteore", slot: "fers", name: "Fers du Météore", icon: "relic-meteore", color: "#ff9a4a", text: "Toutes les 4 attaques, un météore s'écrase sur tous les ennemis." },
  { key: "phenix", slot: "selle", name: "Selle du Phénix", icon: "relic-phenix", color: "#ffc24a", text: "Une fois par combat, le cheval renaît de ses cendres avec 45 % de ses PV." },
  { key: "aurore", slot: "selle", name: "Selle de l'Aurore", icon: "relic-aurore", color: "#7ff5dc", text: "Toutes les 8 s, un voile boréal protège toute l'équipe." },
  { key: "temps", slot: "bride", name: "Bride du Temps", icon: "relic-temps", color: "#a9bcff", text: "Après chaque compétence, remonte le temps : 40 % de l'énergie est rendue." },
  { key: "neant", slot: "bride", name: "Bride du Néant", icon: "relic-neant", color: "#ff5a86", text: "Sous 35 % de PV, le néant gèle tous les ennemis et rend 20 % de vitalité. Une fois par combat." },
  { key: "singularite", slot: "amulette", name: "Œil de la Singularité", icon: "relic-singularite", color: "#c79dff", text: "Les coups critiques implosent : 45 % des dégâts touchent aussi les autres ennemis." },
  { key: "genese", slot: "amulette", name: "Cœur de la Genèse", icon: "relic-genese", color: "#ffd6f2", text: "Chaque compétence pose une altération au hasard sur toutes ses cibles et nourrit l'Harmonie." },
];
export const RELIC: Record<RelicKey, RelicDef> = Object.fromEntries(RELICS.map((r) => [r.key, r])) as Record<RelicKey, RelicDef>;
/** Puissance d'une relique : +4 % par niveau de forge. */
export const relicPower = (level: number): number => 1 + level * 0.04;

/** Nom et icône d'une pièce, relique comprise. */
export const gearLook = (g: { slot: Slot; rarity: GearRarity; relic?: RelicKey | null }): { name: string; icon: string } =>
  g.relic ? { name: RELIC[g.relic].name, icon: RELIC[g.relic].icon } : { name: SLOT[g.slot].names[GEAR_RARITIES.indexOf(g.rarity)], icon: SLOT[g.slot].icon };

export const GEAR_MAX_LEVEL = 15;

/** Qualité du tirage (1..100) traduite en palier. */
export const gearTier = (roll: number): "S" | "A" | "B" | "C" | "D" => (roll >= 90 ? "S" : roll >= 72 ? "A" : roll >= 48 ? "B" : roll >= 24 ? "C" : "D");

/* ------------------------------------------------------------- Récompenses */
export interface Reward {
  coins?: number;
  gems?: number;
  tokens?: number;
  items?: Partial<Record<ItemKey, number>>;
  /** Coffres d'équipement à ouvrir, par qualité. */
  gear?: { count: number; min: GearRarity };
  /** Reliques garanties. */
  relic?: number;
  /** Tirage garanti d'un cheval d'une rareté minimale. */
  horse?: { min: Rarity };
}

/* ---------------------------------------------------------------- Boutique */
export interface ShopOffer {
  key: string;
  name: string;
  text: string;
  icon: string;
  category: "quotidien" | "provisions" | "equipement" | "comptoir";
  price: { currency: Currency; amount: number } | null;
  /** Achats autorisés par jour (0 = illimité). */
  limit: number;
  reward: Reward;
  rarity: Rarity;
}

export const SHOP: readonly ShopOffer[] = [
  { key: "cadeau", name: "Cadeau du jour", text: "Offert chaque jour aux éleveurs fidèles.", icon: "gift", category: "quotidien", price: null, limit: 1, rarity: "legendaire", reward: { gems: 80, coins: 1200, items: { carotte: 3 } } },
  { key: "gemmes-pieces", name: "Poignée de gemmes", text: "50 gemmes contre des pièces.", icon: "gem", category: "quotidien", price: { currency: "coins", amount: 4000 }, limit: 2, rarity: "rare", reward: { gems: 50 } },
  { key: "coffre-jour", name: "Coffre du forgeron", text: "Un équipement Rare ou mieux.", icon: "chest", category: "quotidien", price: { currency: "coins", amount: 3200 }, limit: 3, rarity: "rare", reward: { gear: { count: 1, min: "rare" } } },
  { key: "carottes", name: "Panier de carottes", text: "8 carottes croquantes.", icon: "carrot", category: "provisions", price: { currency: "coins", amount: 1000 }, limit: 0, rarity: "commun", reward: { items: { carotte: 8 } } },
  { key: "pommes", name: "Caisse de pommes", text: "6 pommes vermeilles.", icon: "apple", category: "provisions", price: { currency: "coins", amount: 4200 }, limit: 0, rarity: "rare", reward: { items: { pomme: 6 } } },
  { key: "avoines", name: "Sac d'avoine dorée", text: "4 rations d'avoine dorée.", icon: "oats", category: "provisions", price: { currency: "gems", amount: 160 }, limit: 0, rarity: "epique", reward: { items: { avoine: 4 } } },
  { key: "bourse", name: "Bourse du marchand", text: "9 000 pièces sonnantes.", icon: "coin", category: "provisions", price: { currency: "gems", amount: 120 }, limit: 0, rarity: "rare", reward: { coins: 9000 } },
  { key: "coffre-simple", name: "Coffre de cuir", text: "Un équipement aléatoire.", icon: "chest", category: "equipement", price: { currency: "coins", amount: 1500 }, limit: 0, rarity: "commun", reward: { gear: { count: 1, min: "commun" } } },
  { key: "coffre-royal", name: "Coffre royal", text: "Un équipement Épique ou mieux.", icon: "chest-royal", category: "equipement", price: { currency: "gems", amount: 180 }, limit: 0, rarity: "epique", reward: { gear: { count: 1, min: "epique" } } },
  { key: "coffre-legende", name: "Coffre des légendes", text: "Un équipement Légendaire ou Mythique.", icon: "chest-royal", category: "equipement", price: { currency: "gems", amount: 650 }, limit: 0, rarity: "legendaire", reward: { gear: { count: 1, min: "legendaire" } } },
  { key: "jetons-gemmes", name: "Écrin de gemmes", text: "120 gemmes contre des jetons.", icon: "gem", category: "comptoir", price: { currency: "tokens", amount: 40 }, limit: 0, rarity: "rare", reward: { gems: 120 } },
  { key: "jetons-essence", name: "Fioles d'éveil", text: "5 essences d'éveil.", icon: "essence", category: "comptoir", price: { currency: "tokens", amount: 30 }, limit: 0, rarity: "rare", reward: { items: { essence: 5 } } },
  { key: "jetons-astral", name: "Éclat astral", text: "1 cristal astral.", icon: "astral", category: "comptoir", price: { currency: "tokens", amount: 55 }, limit: 0, rarity: "legendaire", reward: { items: { astral: 1 } } },
  { key: "jetons-cheval", name: "Licol mystérieux", text: "Un cheval Épique ou mieux, garanti.", icon: "bridle", category: "comptoir", price: { currency: "tokens", amount: 160 }, limit: 0, rarity: "mythique", reward: { horse: { min: "epique" } } },
];

/* --------------------------------------------------------------- Compteurs */
export interface Counters {
  wins: number;
  kills: number;
  bosses: number;
  summons: number;
  skills: number;
  levels: number;
  fusions: number;
  evolutions: number;
  forges: number;
  earned: number;
}
export type CounterKey = keyof Counters;
export const EMPTY_COUNTERS: Counters = { wins: 0, kills: 0, bosses: 0, summons: 0, skills: 0, levels: 0, fusions: 0, evolutions: 0, forges: 0, earned: 0 };

/* ---------------------------------------------------------------- Missions */
export interface QuestDef {
  key: string;
  name: string;
  icon: string;
  counter: CounterKey;
  goal: number;
  reward: Reward;
}

export const DAILY_QUESTS: readonly QuestDef[] = [
  { key: "q-wins", name: "Remporter 3 combats", icon: "swords", counter: "wins", goal: 3, reward: { gems: 50 } },
  { key: "q-kills", name: "Vaincre 25 ennemis", icon: "skull", counter: "kills", goal: 25, reward: { tokens: 10 } },
  { key: "q-skills", name: "Déclencher 12 compétences", icon: "bolt", counter: "skills", goal: 12, reward: { coins: 1800 } },
  { key: "q-summons", name: "Invoquer 1 cheval", icon: "portal", counter: "summons", goal: 1, reward: { items: { carotte: 5 } } },
  { key: "q-levels", name: "Gagner 5 niveaux de cheval", icon: "upgrade", counter: "levels", goal: 5, reward: { items: { pomme: 1 }, coins: 600 } },
];
export const DAILY_BONUS: Reward = { gems: 120, tokens: 10 };

/* ------------------------------------------------------- Événement XMAS DAYS */
/** Forçage administrateur de l'événement (`auto` = fenêtre du 20 décembre au 5 janvier). */
export type XmasOverride = "auto" | "on" | "off";
/** Monnaie de l'événement XMAS DAYS. */
export const XMAS_TICKET_NAME = "Tickets cadeaux";
/** Fenêtre automatique de l'événement : du 20 décembre au 5 janvier inclus (heure locale). */
export function xmasInWindow(now = new Date()): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  return (m === 11 && d >= 20) || (m === 0 && d <= 5);
}
/** L'événement est-il actif, compte tenu du forçage administrateur ? */
export function xmasEventActive(override: XmasOverride | undefined, now = new Date()): boolean {
  if (override === "on") return true;
  if (override === "off") return false;
  return xmasInWindow(now);
}
/** Coût du portail XMAS DAYS, en tickets cadeaux. */
export const XMAS_SUMMON_COST = { 1: 10, 10: 90 } as const;
/** Chance qu'un appel du portail XMAS DAYS donne un cheval de Noël (Christophe ou Reindeer). */
export const XMAS_HORSE_CHANCE = 0.25;

/* ------------------------------------------------------------------ Succès */
export type AchievementMetric = CounterKey | "collection" | "regions" | "bestLevel" | "stars" | "reactions" | "counters" | "galops" | "endless" | "bossRush";

export interface AchievementDef {
  key: string;
  name: string;
  text: string;
  icon: string;
  metric: AchievementMetric;
  tiers: readonly { goal: number; reward: Reward }[];
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { key: "collection", name: "Maître du bestiaire", text: "Chevaux différents découverts", icon: "book", metric: "collection", tiers: [{ goal: 5, reward: { gems: 100 } }, { goal: 10, reward: { gems: 250 } }, { goal: 15, reward: { gems: 500, tokens: 40 } }, { goal: 20, reward: { gems: 900, items: { astral: 3 } } }, { goal: 24, reward: { gems: 2500, items: { astral: 10 } } }, { goal: 27, reward: { gems: 5000, relic: 1 } }] },
  { key: "regions", name: "Libérateur des royaumes", text: "Boss de région vaincus", icon: "crown", metric: "regions", tiers: [{ goal: 1, reward: { gems: 150 } }, { goal: 2, reward: { gems: 200, items: { essence: 5 } } }, { goal: 3, reward: { gems: 300 } }, { goal: 4, reward: { gems: 400, items: { astral: 2 } } }, { goal: 6, reward: { gems: 1500, items: { astral: 8 } } }, { goal: 7, reward: { gems: 1800, items: { astral: 6 } } }, { goal: 9, reward: { gems: 4000, relic: 1 } }] },
  { key: "summons", name: "Appel des plaines", text: "Invocations réalisées", icon: "portal", metric: "summons", tiers: [{ goal: 10, reward: { gems: 100 } }, { goal: 50, reward: { gems: 300 } }, { goal: 120, reward: { gems: 600 } }, { goal: 300, reward: { gems: 1200 } }] },
  { key: "kills", name: "Terreur des monstres", text: "Ennemis vaincus", icon: "skull", metric: "kills", tiers: [{ goal: 50, reward: { coins: 1500 } }, { goal: 250, reward: { gems: 150 } }, { goal: 1000, reward: { gems: 400 } }, { goal: 4000, reward: { gems: 1000 } }] },
  { key: "bestLevel", name: "Dressage d'élite", text: "Niveau du meilleur cheval", icon: "upgrade", metric: "bestLevel", tiers: [{ goal: 10, reward: { gems: 80, items: { essence: 4 } } }, { goal: 20, reward: { gems: 160, items: { essence: 8 } } }, { goal: 40, reward: { gems: 400, items: { astral: 3 } } }, { goal: 60, reward: { gems: 1000, items: { astral: 6 } } }] },
  { key: "stars", name: "Sang pur", text: "Étoiles de fusion obtenues", icon: "star", metric: "stars", tiers: [{ goal: 1, reward: { gems: 60 } }, { goal: 6, reward: { gems: 200 } }, { goal: 20, reward: { gems: 600 } }] },
  { key: "evolutions", name: "Métamorphoses", text: "Évolutions accomplies", icon: "essence", metric: "evolutions", tiers: [{ goal: 1, reward: { gems: 150 } }, { goal: 5, reward: { gems: 400, items: { astral: 2 } } }, { goal: 15, reward: { gems: 1000 } }] },
  { key: "reactions", name: "Alchimiste", text: "Réactions élémentaires déclenchées", icon: "bolt", metric: "reactions", tiers: [{ goal: 10, reward: { gems: 120 } }, { goal: 60, reward: { gems: 300, items: { essence: 6 } } }, { goal: 250, reward: { gems: 800, items: { astral: 3 } } }] },
  { key: "counters", name: "Parade parfaite", text: "Contre-attaques réussies", icon: "shield", metric: "counters", tiers: [{ goal: 10, reward: { tokens: 12 } }, { goal: 50, reward: { gems: 250, tokens: 20 } }, { goal: 200, reward: { gems: 700, tokens: 60 } }] },
  { key: "galops", name: "Galop Légendaire", text: "Charges d'équipe déclenchées", icon: "crown", metric: "galops", tiers: [{ goal: 5, reward: { gems: 150 } }, { goal: 25, reward: { gems: 400 } }, { goal: 100, reward: { gems: 1200, items: { astral: 4 } } }] },
  { key: "endless", name: "Sans fin", text: "Meilleur palier des Vagues Infinies", icon: "skull", metric: "endless", tiers: [{ goal: 3, reward: { gems: 150 } }, { goal: 8, reward: { gems: 400, tokens: 30 } }, { goal: 15, reward: { gems: 1000, items: { astral: 4 } } }, { goal: 25, reward: { gems: 2500, items: { astral: 10 } } }] },
  { key: "bossRush", name: "Chasseur de titans", text: "Boss vaincus en Assaut", icon: "crown", metric: "bossRush", tiers: [{ goal: 2, reward: { gems: 200 } }, { goal: 6, reward: { gems: 500, tokens: 40 } }, { goal: 12, reward: { gems: 1500, items: { astral: 6 } } }] },
  { key: "skills", name: "Maître de manège", text: "Compétences déclenchées", icon: "bolt", metric: "skills", tiers: [{ goal: 30, reward: { tokens: 15 } }, { goal: 200, reward: { tokens: 40 } }, { goal: 1000, reward: { tokens: 120 } }] },
];
