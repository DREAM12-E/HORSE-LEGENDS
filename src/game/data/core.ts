/** Vocabulaire commun du jeu : raretés, éléments, rôles et monnaies. */
export type Rgb = readonly [number, number, number];

export const RARITIES = ["commun", "rare", "epique", "legendaire", "mythique", "secret", "xmas"] as const;
export type Rarity = (typeof RARITIES)[number];

export interface RarityInfo {
  label: string;
  /** Probabilité d'invocation (%). */
  rate: number;
  /** Multiplicateur de statistiques. */
  power: number;
  stars: number;
  color: string;
  dark: string;
  light: string;
  rgb: Rgb;
}

export const RARITY: Record<Rarity, RarityInfo> = {
  commun: { label: "Commun", rate: 51, power: 1, stars: 1, color: "#9db0c9", dark: "#3d4d66", light: "#e6eefb", rgb: [157, 176, 201] },
  rare: { label: "Rare", rate: 30.5, power: 1.2, stars: 2, color: "#4aa8ff", dark: "#143f86", light: "#c4e6ff", rgb: [74, 168, 255] },
  epique: { label: "Épique", rate: 13.5, power: 1.46, stars: 3, color: "#b56bff", dark: "#46178a", light: "#ecd2ff", rgb: [181, 107, 255] },
  legendaire: { label: "Légendaire", rate: 4, power: 1.82, stars: 4, color: "#ffb52e", dark: "#8a4a04", light: "#fff0b8", rgb: [255, 181, 46] },
  mythique: { label: "Mythique", rate: 0.9, power: 2.25, stars: 5, color: "#ff4d6d", dark: "#7a0f35", light: "#ffd0d0", rgb: [255, 77, 109] },
  secret: { label: "Secret", rate: 0.1, power: 2.8, stars: 6, color: "#5dfbe0", dark: "#1d2a7a", light: "#ffffff", rgb: [93, 251, 224] },
  // Classe exclusive des créatures de Noël : jamais dans les portails classiques (taux 0).
  xmas: { label: "XMAS", rate: 0, power: 3.4, stars: 6, color: "#ff4455", dark: "#7a0f1e", light: "#ffe3e3", rgb: [255, 68, 85] },
};

export const rarityIndex = (r: Rarity): number => RARITIES.indexOf(r);

export const ELEMENTS = ["nature", "feu", "givre", "foudre", "lumiere", "ombre"] as const;
export type Element = (typeof ELEMENTS)[number];

export interface ElementInfo {
  label: string;
  color: string;
  beats: Element;
  deep: Rgb;
  mid: Rgb;
  light: Rgb;
}

export const ELEMENT: Record<Element, ElementInfo> = {
  nature: { label: "Nature", color: "#5fd46a", beats: "foudre", deep: [16, 74, 48], mid: [72, 200, 96], light: [226, 255, 160] },
  feu: { label: "Feu", color: "#ff7a3c", beats: "nature", deep: [122, 22, 18], mid: [255, 116, 44], light: [255, 236, 150] },
  givre: { label: "Givre", color: "#6fd3ff", beats: "feu", deep: [20, 66, 120], mid: [90, 200, 250], light: [232, 252, 255] },
  foudre: { label: "Foudre", color: "#ffd84a", beats: "givre", deep: [110, 70, 10], mid: [255, 206, 60], light: [255, 252, 200] },
  lumiere: { label: "Lumière", color: "#fff0a8", beats: "ombre", deep: [140, 92, 24], mid: [255, 222, 120], light: [255, 255, 236] },
  ombre: { label: "Ombre", color: "#a874ff", beats: "lumiere", deep: [48, 20, 96], mid: [150, 84, 240], light: [238, 196, 255] },
};

export const ELEMENT_BONUS = 1.25;
export const ELEMENT_MALUS = 0.85;

export function elementFactor(attacker: Element, defender: Element): number {
  if (ELEMENT[attacker].beats === defender) return ELEMENT_BONUS;
  if (ELEMENT[defender].beats === attacker) return ELEMENT_MALUS;
  return 1;
}

export const ROLES = ["assaillant", "gardien", "soigneur", "soutien", "controleur"] as const;
export type Role = (typeof ROLES)[number];

export interface RoleInfo {
  label: string;
  hint: string;
  ranged: boolean;
  base: Stats;
}

export interface Stats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
}
export type StatKey = keyof Stats;
export const STAT_KEYS: readonly StatKey[] = ["hp", "atk", "def", "spd", "crit"];

export const STAT_LABEL: Record<StatKey, string> = { hp: "Vitalité", atk: "Attaque", def: "Défense", spd: "Vitesse", crit: "Critique" };

export const ROLE: Record<Role, RoleInfo> = {
  assaillant: { label: "Assaillant", hint: "Inflige de lourds dégâts au corps à corps.", ranged: false, base: { hp: 540, atk: 94, def: 32, spd: 106, crit: 14 } },
  gardien: { label: "Gardien", hint: "Encaisse les coups et protège le troupeau.", ranged: false, base: { hp: 900, atk: 58, def: 60, spd: 88, crit: 5 } },
  soigneur: { label: "Soigneur", hint: "Rend de la vitalité à l'équipe.", ranged: true, base: { hp: 620, atk: 66, def: 40, spd: 98, crit: 6 } },
  soutien: { label: "Soutien", hint: "Renforce ses alliés.", ranged: true, base: { hp: 600, atk: 72, def: 38, spd: 102, crit: 8 } },
  controleur: { label: "Contrôleur", hint: "Ralentit, gèle et entrave les ennemis.", ranged: true, base: { hp: 580, atk: 78, def: 36, spd: 100, crit: 8 } },
};

export type Currency = "coins" | "gems" | "tokens";
export const CURRENCY_LABEL: Record<Currency, string> = { coins: "Pièces", gems: "Gemmes", tokens: "Jetons" };

export const TEAM_SIZE = 5;
