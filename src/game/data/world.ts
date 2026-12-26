/** Monde : ennemis, boss, régions et composition des étapes. */
import type { Element, Rarity, Stats } from "./core";
import type { PassiveDef, SkillDef } from "./horses";

export interface EnemyDef {
  key: string;
  name: string;
  title?: string;
  /** Rôle ou spécialité affichée avant le combat. */
  trait?: string;
  element: Element;
  stats: Stats;
  ranged?: boolean;
  boss?: boolean;
  /** Clé du boss dans lequel cet ennemi se transformera une fois battu (événement de Noël). */
  transform?: string;
  /** L'ennemi vole : il reste en l'air tant qu'il n'attaque pas. */
  flying?: boolean;
  skill?: SkillDef;
  passive?: PassiveDef;
}

const mob = (
  key: string,
  name: string,
  element: Element,
  hp: number,
  atk: number,
  def: number,
  spd: number,
  ranged = false,
  extra?: Partial<Pick<EnemyDef, "trait" | "skill" | "passive" | "transform" | "flying">> & { crit?: number },
): EnemyDef => ({
  key,
  name,
  element,
  ranged,
  trait: extra?.trait,
  skill: extra?.skill,
  passive: extra?.passive,
  transform: extra?.transform,
  flying: extra?.flying,
  stats: { hp, atk: Math.round(atk * 1.42), def, spd, crit: extra?.crit ?? 6 },
});

const boss = (key: string, name: string, title: string, element: Element, k: number, skill: SkillDef): EnemyDef => ({
  key, name, title, element, boss: true, skill, stats: { hp: 3900 * k, atk: 124, def: 46, spd: 86, crit: 8 },
});

export const ENEMIES: readonly EnemyDef[] = [
  mob("loup", "Loup des Plaines", "nature", 330, 46, 20, 112),
  mob("sanglier", "Sanglier Enragé", "nature", 480, 42, 32, 86),
  mob("ronceloup", "Ronceloup", "nature", 370, 49, 24, 108),
  mob("myconide", "Myconide", "ombre", 440, 45, 30, 88, true),
  mob("chacal", "Chacal Doré", "lumiere", 350, 52, 24, 116),
  mob("scorpion", "Scorpion d'Ambre", "feu", 450, 48, 42, 90, true),
  mob("lynx", "Lynx de Givre", "givre", 360, 55, 24, 120),
  mob("golem", "Golem de Glace", "givre", 660, 48, 50, 74, true),
  mob("molosse", "Molosse de Braise", "feu", 400, 57, 28, 114),
  mob("salamandre", "Salamandre de Magma", "feu", 540, 51, 46, 84, true),
  mob("griffon", "Griffon Gardien", "lumiere", 500, 56, 38, 104, true),
  mob("destrier", "Destrier Déchu", "ombre", 560, 60, 42, 98),
  boss("grondefer", "Grondefer", "Le Sanglier Titan", "nature", 0.86, { name: "Charge Sismique", text: "", fx: "seisme", power: 1.7, hits: 1, area: true, effects: [{ kind: "etourdi", chance: 0.25, duration: 1.2 }] }),
  boss("sylvaroth", "Sylvaroth", "Le Cerf Millénaire", "nature", 0.95, { name: "Racines Voraces", text: "", fx: "lianes", power: 1.7, hits: 2, area: true, effects: [{ kind: "poison", power: 0.14, duration: 5 }] }),
  boss("khephar", "Khéphar", "Le Sphinx Oublié", "lumiere", 1, { name: "Regard du Soleil", text: "", fx: "zenith", power: 1.9, hits: 4, area: true, effects: [{ kind: "brise", value: 0.2, duration: 5 }] }),
  boss("ymirr", "Ymirr", "Le Mammouth des Glaces", "givre", 1.12, { name: "Avalanche", text: "", fx: "blizzard", power: 1.9, hits: 3, area: true, effects: [{ kind: "gel", chance: 0.3, duration: 1.4 }] }),
  boss("vulkarn", "Vulkarn", "Le Taureau du Cratère", "feu", 1.08, { name: "Éruption", text: "", fx: "meteores", power: 2, hits: 6, area: true, effects: [{ kind: "brulure", power: 0.16, duration: 5 }] }),
  boss("nyxaron", "Nyxaron", "Le Destrier du Néant", "ombre", 1.2, { name: "Néant Dévorant", text: "", fx: "eclipse", power: 2.2, hits: 3, area: true, effects: [{ kind: "brise", value: 0.25, duration: 6 }] }),
  mob("panthere", "Panthère Stellaire", "foudre", 470, 62, 32, 124),
  mob("colosse", "Colosse de Nacre", "givre", 760, 54, 56, 78, true),
  mob("traqueur", "Traqueur du Néant", "ombre", 480, 66, 34, 122),
  mob("templier", "Templier de l'Éclipse", "feu", 700, 62, 54, 96),
  mob("seraphin", "Séraphin Prismatique", "lumiere", 580, 64, 44, 112, true),
  mob("scarabee", "Scorpion d'Opale", "nature", 720, 60, 58, 94, true),
  boss("astraeth", "Astraëth", "Le Cerf des Constellations", "foudre", 1.2, { name: "Chute des Astres", text: "", fx: "cosmos", power: 2.1, hits: 5, area: true, effects: [{ kind: "etourdi", chance: 0.25, duration: 1.3 }] }),
  boss("obscurion", "Obscurion", "Le Dévoreur de Soleils", "ombre", 1.26, { name: "Couronne Noire", text: "", fx: "couronne", power: 2.2, hits: 4, area: true, effects: [{ kind: "brulure", power: 0.18, duration: 5 }] }),
  boss("primordia", "Primordia", "Le Premier Souffle", "lumiere", 1.34, { name: "Big Bang", text: "", fx: "aube", power: 2.4, hits: 5, area: true, effects: [{ kind: "brise", value: 0.25, duration: 6 }] }),
  /* Nouveaux méchants spécialistes — un archétype par monde. */
  mob("corbeloup", "Hurlevent Ailé", "foudre", 310, 49, 18, 126, false, {
    trait: "Esquive",
    passive: { name: "Ailes d'orage", text: "", kind: "esquive", value: 14 },
    skill: { name: "Bourrasque", text: "", fx: "eclair", power: 1.15, hits: 2, area: false, effects: [{ kind: "ralenti", value: 0.22, duration: 4 }] },
  }),
  mob("sporeant", "Druide Myconide", "nature", 410, 38, 28, 92, true, {
    trait: "Soigneur",
    passive: { name: "Sève ancienne", text: "", kind: "regen", value: 2.8 },
    skill: { name: "Spores Vitales", text: "", fx: "petales", power: 0, hits: 1, area: true, effects: [{ kind: "soin", power: 0.9 }, { kind: "bouclier", power: 0.06, duration: 5 }] },
  }),
  mob("manticore", "Manticore des Dunes", "feu", 420, 54, 28, 114, false, {
    trait: "Exécuteur",
    crit: 14,
    passive: { name: "Curée", text: "", kind: "execution", value: 22 },
    skill: { name: "Dard Solaire", text: "", fx: "mirage", power: 1.25, hits: 2, area: false, effects: [{ kind: "poison", power: 0.14, duration: 4 }, { kind: "brulure", power: 0.12, duration: 4 }] },
  }),
  mob("wyrgivre", "Wyverne de Givre", "givre", 490, 50, 36, 102, true, {
    trait: "Contrôleur",
    passive: { name: "Écailles gelées", text: "", kind: "carapace", value: 12 },
    skill: { name: "Souffle Givré", text: "", fx: "blizzard", power: 1.05, hits: 2, area: true, effects: [{ kind: "ralenti", value: 0.25, duration: 4 }, { kind: "gel", chance: 0.18, duration: 1.2 }] },
  }),
  mob("golemave", "Titan de Basalte", "feu", 670, 46, 54, 76, false, {
    trait: "Épines",
    passive: { name: "Croûte de lave", text: "", kind: "epines", value: 16 },
    skill: { name: "Secousse de Lave", text: "", fx: "seisme", power: 1.05, hits: 1, area: true, effects: [{ kind: "brulure", power: 0.14, duration: 4 }] },
  }),
  mob("valkyrie", "Destrier Séraphin", "lumiere", 560, 52, 46, 104, false, {
    trait: "Soutien",
    passive: { name: "Égide d'or", text: "", kind: "carapace", value: 14 },
    skill: { name: "Bannière d'Or", text: "", fx: "benediction", power: 0.9, hits: 1, area: true, effects: [{ kind: "buff", stat: "atk", value: 0.18, duration: 6 }, { kind: "bouclier", power: 0.08, duration: 6 }] },
  }),
  mob("hydrastre", "Chimère Nébuleuse", "ombre", 540, 58, 38, 108, true, {
    trait: "Vol de vie",
    passive: { name: "Siphon astral", text: "", kind: "volVie", value: 20 },
    skill: { name: "Marée Astrale", text: "", fx: "ames", power: 1.1, hits: 3, area: true, effects: [{ kind: "volVie", value: 0.25 }] },
  }),
  mob("faucheur", "Cavalier Squelette", "ombre", 510, 64, 34, 118, false, {
    trait: "Exécuteur",
    crit: 16,
    passive: { name: "Sentence", text: "", kind: "execution", value: 26 },
    skill: { name: "Faux de l'Éclipse", text: "", fx: "eclipse", power: 1.3, hits: 2, area: false, effects: [{ kind: "brise", value: 0.2, duration: 5 }] },
  }),
  mob("kirin", "Kirin d'Opale", "foudre", 620, 60, 48, 112, true, {
    trait: "Soutien",
    passive: { name: "Éclat éternel", text: "", kind: "regen", value: 3 },
    skill: { name: "Éclat Originel", text: "", fx: "prisme", power: 1.15, hits: 3, area: true, effects: [{ kind: "buff", stat: "spd", value: 0.18, duration: 6 }, { kind: "etourdi", chance: 0.16, duration: 1.1 }] },
  }),
  /* Événement XMAS DAYS : les méchants de Noël (skins fournis par l'éleveur).
     Trois d'entre eux se transforment en boss une fois battus ; le mammouth est un boss direct. */
  mob("husky-noel", "Husky de Noël", "givre", 520, 58, 34, 118, false, {
    trait: "Exécuteur", crit: 10,
    passive: { name: "Meute enragée", text: "", kind: "execution", value: 18 },
    skill: { name: "Crocs du Traîneau", text: "", fx: "glacier", power: 1.2, hits: 2, area: false, effects: [{ kind: "ralenti", value: 0.2, duration: 4 }] },
  }),
  mob("loup-arctique-noel", "Loup arctique de Noël", "givre", 430, 60, 28, 126, false, {
    trait: "Esquive",
    passive: { name: "Pelage de tempête", text: "", kind: "esquive", value: 14 },
    skill: { name: "Bond Glacé", text: "", fx: "blizzard", power: 1.1, hits: 2, area: false, effects: [{ kind: "gel", chance: 0.18, duration: 1.2 }] },
  }),
  mob("hibou-noel", "Hibou de Noël", "foudre", 460, 56, 34, 112, true, {
    trait: "Contrôleur", flying: true,
    passive: { name: "Regard perçant", text: "", kind: "esquive", value: 10 },
    skill: { name: "Serres de Minuit", text: "", fx: "eclair", power: 1.15, hits: 3, area: false, effects: [{ kind: "etourdi", chance: 0.18, duration: 1.1 }] },
  }),
  mob("phoque-noel", "Phoque de Noël", "givre", 760, 48, 52, 82, false, {
    trait: "Rempart",
    passive: { name: "Peau épaisse", text: "", kind: "carapace", value: 12 },
    skill: { name: "Éclaboussure Givrée", text: "", fx: "blizzard", power: 1.05, hits: 2, area: true, effects: [{ kind: "ralenti", value: 0.22, duration: 4 }] },
  }),
  mob("ours-polaire-noel", "Ours polaire de Noël", "givre", 820, 52, 44, 84, false, {
    trait: "Gardien", transform: "ours-polaire-givre",
    passive: { name: "Bedaines de givre", text: "", kind: "carapace", value: 14 },
    skill: { name: "Coup de Patte Givré", text: "", fx: "glacier", power: 1.15, hits: 1, area: false, effects: [{ kind: "brise", value: 0.18, duration: 5 }] },
  }),
  mob("cerf-noel", "Cerf de Noël", "nature", 540, 57, 36, 116, false, {
    trait: "Exécuteur", crit: 10, transform: "wendigo-noel",
    passive: { name: "Fureur des grelots", text: "", kind: "execution", value: 18 },
    skill: { name: "Charge aux Grelots", text: "", fx: "ruee", power: 1.2, hits: 2, area: false, effects: [{ kind: "ralenti", value: 0.18, duration: 4 }] },
  }),
  mob("rouge-gorge-geant", "Rouge-gorge géant de Noël", "feu", 500, 58, 30, 122, false, {
    trait: "Vol de vie", flying: true, transform: "essaim-rouges-gorges",
    passive: { name: "Poitrine ardente", text: "", kind: "volVie", value: 15 },
    skill: { name: "Cri Écarlate", text: "", fx: "phenix", power: 1.15, hits: 2, area: false, effects: [{ kind: "brulure", power: 0.14, duration: 4 }] },
  }),
  boss("ours-polaire-givre", "Ours polaire givré de Noël", "Le Colosse de Cristal", "givre", 1.12, { name: "Avalanche de Cristal", text: "", fx: "blizzard", power: 2, hits: 3, area: true, effects: [{ kind: "gel", chance: 0.3, duration: 1.5 }, { kind: "ralenti", value: 0.25, duration: 4 }] }),
  boss("wendigo-noel", "Wendigo de Noël", "L'Esprit des Bois Pétrifiés", "ombre", 1.22, { name: "Hurlement du Wendigo", text: "", fx: "eclipse", power: 2.1, hits: 3, area: true, effects: [{ kind: "brise", value: 0.25, duration: 6 }, { kind: "etourdi", chance: 0.2, duration: 1.2 }] }),
  boss("essaim-rouges-gorges", "Essaim de rouges-gorges de Noël", "La Tête Hurlante de l'Essaim", "feu", 1.3, { name: "Cri de l'Essaim", text: "", fx: "phenix", power: 2.2, hits: 5, area: true, effects: [{ kind: "etourdi", chance: 0.25, duration: 1.3 }, { kind: "brulure", power: 0.14, duration: 5 }] }),
  boss("mammouth-noel", "Mammouth de Noël", "Le Titan aux Grelots d'Or", "givre", 1.18, { name: "Piétinement aux Grelots", text: "", fx: "seisme", power: 2, hits: 4, area: true, effects: [{ kind: "etourdi", chance: 0.25, duration: 1.2 }, { kind: "brise", value: 0.2, duration: 5 }] }),
];

export const ENEMY: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.key, e]));

export type Ambience = "petales" | "lucioles" | "sable" | "neige" | "braises" | "etoiles" | "astres" | "corona" | "prismes";

/** Loi d'un monde : un pouvoir qui s'abat à intervalles réguliers sur le champ de bataille. */
export type LawKey = "eruption" | "jugement" | "pluie" | "eclipse" | "prisme";
export interface WorldLaw {
  key: LawKey;
  name: string;
  text: string;
  /** Secondes entre deux manifestations. */
  period: number;
}

export interface RegionDef {
  key: string;
  name: string;
  /** Rareté du monde : elle monte jusqu'au Secret. */
  rarity: Rarity;
  /** Début du sol praticable dans le décor (0..540). */
  floor: number;
  law?: WorldLaw;
  /** Chances multipliées dans le portail du monde. */
  luck?: Partial<Record<Rarity, number>>;
  /** Chance de relique par victoire (%). */
  relic?: number;
  tagline: string;
  background: string;
  ambience: Ambience;
  accent: string;
  /** Ligne d'horizon du décor (0..1) à partir de laquelle le sol défile en perspective. */
  ground: number;
  mobs: readonly string[];
  boss: string;
  /** Chevaux dont l'apparition est favorisée par le portail de la région. */
  horses: readonly string[];
  /** Cheval offert à la première victoire contre le boss. */
  trophy: string;
  stages: readonly string[];
}

export const STAGES_PER_REGION = 10;

export const REGIONS: readonly RegionDef[] = [
  {
    key: "prairie", rarity: "commun", floor: 404, name: "Prairie des Débuts", tagline: "Là où commence chaque légende", background: "prairie", ambience: "petales", accent: "#7fd66b", ground: 0.7,
    mobs: ["loup", "sanglier", "corbeloup"], boss: "grondefer", horses: ["trefle", "noisette", "galet", "domino"], trophy: "sylvain",
    stages: ["Le Vieux Ranch", "Clôtures Brisées", "Colline aux Coquelicots", "Moulin Silencieux", "La Meute Grise", "Sentier des Éleveurs", "Marais aux Roseaux", "Champ de Bataille", "Tanière du Titan", "Grondefer"],
  },
  {
    key: "foret", rarity: "rare", floor: 404, name: "Forêt Enchantée", tagline: "Les arbres murmurent votre nom", background: "forest", ambience: "lucioles", accent: "#4fe0c0", ground: 0.7,
    mobs: ["ronceloup", "myconide", "sporeant"], boss: "sylvaroth", horses: ["brume", "sylvain", "minuit", "sylvaelle"], trophy: "rocaille",
    stages: ["Lisière Bleutée", "Arche des Anciens", "Cercle de Champignons", "Racines Mouvantes", "Le Vieux Chêne", "Cascade d'Argent", "Clairière aux Runes", "Ronces Hurlantes", "Autel du Cerf", "Sylvaroth"],
  },
  {
    key: "desert", rarity: "rare", floor: 410, name: "Désert Oublié", tagline: "Un empire dort sous le sable", background: "desert", ambience: "sable", accent: "#ffb454", ground: 0.68,
    mobs: ["chacal", "scorpion", "manticore"], boss: "khephar", horses: ["sirocco", "voltige", "rocaille", "lueur"], trophy: "borealis",
    stages: ["Porte des Dunes", "Oasis Trompeuse", "Obélisques Jumeaux", "Caravane Perdue", "Nid d'Ambre", "Tempête Rousse", "Temple Englouti", "Cour des Statues", "Seuil du Sphinx", "Khéphar"],
  },
  {
    key: "glace", rarity: "epique", floor: 416, name: "Royaume Glacé", tagline: "Le silence y est coupant", background: "ice", ambience: "neige", accent: "#7fd8ff", ground: 0.74,
    mobs: ["lynx", "golem", "wyrgivre"], boss: "ymirr", horses: ["frimas", "borealis", "permafrost", "mahrea", "christophe"], trophy: "fulgurion",
    stages: ["Lac Gelé", "Pins Blancs", "Pont de Cristal", "Gorge aux Échos", "Forge de Givre", "Champ d'Aurores", "Remparts Bleus", "Cour du Château", "Glacier Ancien", "Ymirr"],
  },
  {
    key: "volcan", rarity: "epique", floor: 404, relic: 0.1, law: { key: "eruption", name: "Éruption", text: "Toutes les 15 s, des bombes de lave tombent au hasard et brûlent les deux camps.", period: 15 }, name: "Terres Volcaniques", tagline: "Même la nuit y brûle", background: "volcano", ambience: "braises", accent: "#ff7448", ground: 0.73,
    mobs: ["molosse", "salamandre", "golemave"], boss: "vulkarn", horses: ["braisard", "ossian", "fulgurion", "pyralion"], trophy: "sylvaelle",
    stages: ["Plaine de Cendres", "Colonnes de Basalte", "Rivière Rouge", "Forge Abandonnée", "Chaînes du Titan", "Pluie de Braises", "Caldeira", "Trône d'Obsidienne", "Gueule du Cratère", "Vulkarn"],
  },
  {
    key: "celeste", rarity: "legendaire", floor: 442, relic: 0.4, luck: { legendaire: 1.25 }, law: { key: "jugement", name: "Jugement divin", text: "Toutes les 14 s, la lumière soigne votre cheval le plus blessé et foudroie l'ennemi le plus fort.", period: 14 }, name: "Royaume Céleste", tagline: "Au-delà des nuages, l'éternité", background: "celestial", ambience: "etoiles", accent: "#e6b6ff", ground: 0.72,
    mobs: ["griffon", "destrier", "valkyrie"], boss: "nyxaron", horses: ["solarius", "eclipsion", "nebula", "prismalia"], trophy: "eclipsion",
    stages: ["Escalier de Nuages", "Jardin d'Or", "Pont d'Arc-en-ciel", "Temple Flottant", "Garde Céleste", "Chute des Étoiles", "Observatoire", "Salle des Légendes", "Porte du Néant", "Nyxaron"],
  },
  {
    key: "astral", rarity: "mythique", floor: 412, relic: 1, luck: { legendaire: 1.4, mythique: 1.6 },
    law: { key: "pluie", name: "Pluie d'étoiles", text: "Toutes les 13 s, les étoiles tombent : 6 % des PV à tous, et 20 d'énergie à vos chevaux.", period: 13 },
    name: "Océan d'Astres", tagline: "La mer où se lavent les étoiles", background: "astral", ambience: "astres", accent: "#ff9be8", ground: 0.72,
    mobs: ["panthere", "colosse", "hydrastre"], boss: "astraeth", horses: ["andromede", "nebula", "mahrea", "voltige"], trophy: "andromede",
    stages: ["Rivage de Saphir", "Récif de Cristal", "Marée Violette", "Pont des Comètes", "Palais Englouti", "Anneaux du Géant", "Spirale Muette", "Forêt de Verre", "Seuil des Constellations", "Astraëth"],
  },
  {
    key: "eclipse", rarity: "mythique", floor: 404, relic: 1.8, luck: { legendaire: 1.6, mythique: 2.4, secret: 1.5 },
    law: { key: "eclipse", name: "Éclipse dévorante", text: "Toutes les 14 s, l'éclipse arrache 7 % des PV à tous et marque les deux camps : dégâts subis +18 %.", period: 14 },
    name: "Trône de l'Éclipse", tagline: "Le dernier soleil s'y est éteint", background: "eclipse", ambience: "corona", accent: "#ff5a4a", ground: 0.73,
    mobs: ["traqueur", "templier", "faucheur"], boss: "obscurion", horses: ["umbriel", "eclipsion", "pyralion", "ossian"], trophy: "umbriel",
    stages: ["Porte Brisée", "Dalles d'Obsidienne", "Chaînes du Ciel", "Fleuve d'Or Noir", "Garde du Trône", "Tours Renversées", "Faille Pourpre", "Couronne de Feu", "Antichambre du Néant", "Obscurion"],
  },
  {
    key: "genese", rarity: "secret", floor: 442, relic: 3, luck: { legendaire: 2, mythique: 3.5, secret: 5 },
    law: { key: "prisme", name: "Réfraction", text: "Toutes les 12 s, un prisme frappe chaque combattant d'une altération au hasard et renforce vos chevaux.", period: 12 },
    name: "Genèse Prismatique", tagline: "Là où la première légende a ouvert les yeux", background: "genese", ambience: "prismes", accent: "#8ff5e0", ground: 0.72,
    mobs: ["seraphin", "scarabee", "kirin"], boss: "primordia", horses: ["genesia", "prismalia", "nebula", "solarius"], trophy: "genesia",
    stages: ["Première Lueur", "Jardin d'Opale", "Rivière de Lumière", "Prismes Dormants", "Chœur des Couleurs", "Temple Sans Âge", "Miroir du Temps", "Berceau des Étoiles", "Dernier Secret", "Primordia"],
  },
];

/**
 * Monde de l'événement XMAS DAYS : le Village de Sucre d'Orge.
 * Hors de `REGIONS` pour ne jamais perturber la progression de l'histoire :
 * ses étapes ont leur propre fil (`noel-1` à `noel-10`) et seuls les ennemis
 * de Noël y apparaissent.
 */
export const NOEL_STAGES = STAGES_PER_REGION;
export const NOEL_REGION: RegionDef = {
  key: "noel", rarity: "xmas", floor: 410, name: "Village de Sucre d'Orge", tagline: "Les méchants de Noël ont volé les cadeaux du village", background: "noel", ambience: "neige", accent: "#ff5a6e", ground: 0.72,
  mobs: ["husky-noel", "loup-arctique-noel", "hibou-noel", "phoque-noel", "ours-polaire-noel", "cerf-noel", "rouge-gorge-geant"],
  boss: "essaim-rouges-gorges",
  horses: ["christophe", "reindeer"], trophy: "christophe",
  stages: ["Rue des Sucres d'Orge", "Place du Traîneau", "Marché aux Bonbons", "Forêt de Sucre d'Orge", "L'Ours qui Gèle", "Quartier des Hiboux", "Clairière du Wendigo", "Colline des Grelots", "Trône du Mammouth", "Ciel Rouge-gorge"],
};
/** Valeur sentinelle de `regionView` : la scène affiche alors le monde de Noël. */
export const NOEL_REGION_VIEW = 999;

export const REGION: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.key, r]));

export const stageRank = (regionIndex: number, stage: number): number => regionIndex * STAGES_PER_REGION + stage - 1;
