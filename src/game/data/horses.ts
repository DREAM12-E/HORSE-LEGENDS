/** Bestiaire : chaque cheval est entièrement décrit par une entrée de cette table. */
import type { AttackStyle } from "../sprites/horse-anims";
import { ELEMENTS, RARITIES, ROLES, type Element, type Rarity, type Role, type StatKey, type Stats } from "./core";

export type SkillFx =
  | "petales" | "ruee" | "seisme" | "brume" | "damier" | "mirage" | "lianes" | "blizzard" | "eclair" | "lune" | "ambre" | "meteores"
  | "aurore" | "benediction" | "ames" | "floraison" | "orage" | "glacier" | "deferlante" | "phenix" | "zenith" | "eclipse" | "singularite" | "prisme"
  | "cosmos" | "couronne" | "aube";

export type SkillEffect =
  | { kind: "etourdi" | "gel"; chance: number; duration: number }
  | { kind: "brulure" | "poison"; power: number; duration: number }
  | { kind: "ralenti" | "brise"; value: number; duration: number }
  | { kind: "soin"; power: number }
  | { kind: "bouclier"; power: number; duration: number }
  | { kind: "buff"; stat: "atk" | "def" | "spd" | "crit"; value: number; duration: number }
  | { kind: "volVie"; value: number }
  | { kind: "energie"; value: number };

export interface SkillDef {
  name: string;
  text: string;
  fx: SkillFx;
  /** Multiplicateur d'attaque total, réparti sur les impacts. */
  power: number;
  hits: number;
  area: boolean;
  effects: readonly SkillEffect[];
}

export type PassiveKind = "stat" | "equipe" | "regen" | "epines" | "volVie" | "esquive" | "energie" | "renaissance" | "execution" | "or" | "carapace";

export interface PassiveDef {
  name: string;
  /** `{v}` est remplacé par la valeur au niveau courant. */
  text: string;
  kind: PassiveKind;
  stat?: StatKey;
  value: number;
}

export interface HorseDef {
  key: string;
  name: string;
  forms: readonly [string, string, string];
  rarity: Rarity;
  element: Element;
  role: Role;
  attack: AttackStyle;
  sheet: "a" | "b";
  winged?: boolean;
  tailShift?: number;
  /** Gabarit de squelette dédié (sprites IA hors gabarits génériques). */
  rig?: "christophe" | "reindeer" | "nebula";
  tuning: Partial<Stats>;
  skill: SkillDef;
  passive: PassiveDef;
  lore: string;
  /** Planche graphique à utiliser si elle diffère de `key` (chevaux créés dans le panel). */
  spriteKey?: string;
  /** Race affichée dans le panel administrateur (texte libre). */
  breed?: string;
  /** Présentation spéciale du nom : « XMAS » sous le nom, dégradé blanc/rouge animé. */
  nameTheme?: "xmas";
  /** Cheval créé ou modifié depuis le panel administrateur. */
  custom?: boolean;
  /** Espèce de la créature (par défaut, un cheval). */
  species?: "reindeer";
}

const h = (def: HorseDef): HorseDef => def;

export const HORSES: readonly HorseDef[] = [
  h({
    key: "trefle", name: "Trèfle", forms: ["Porte-bonheur des prés", "Gardien Quatre-Feuilles", "Roi des Mille Prairies"],
    rarity: "commun", element: "nature", role: "soigneur", attack: "stomp", sheet: "a", tuning: { hp: 1.05 },
    skill: { name: "Souffle du Trèfle", text: "Soigne toute l'équipe à hauteur de {soin} % d'attaque.", fx: "petales", power: 0, hits: 1, area: true, effects: [{ kind: "soin", power: 1.7 }] },
    passive: { name: "Bonne étoile", text: "+{v} % de pièces gagnées en combat.", kind: "or", value: 12 },
    lore: "Un cheval de ferme sans histoire, jusqu'au jour où un trèfle à quatre feuilles poussa derrière son oreille. Depuis, la chance ne l'a plus quitté.",
  }),
  h({
    key: "noisette", name: "Noisette", forms: ["Messagère du ranch", "Comète Alezane", "Flamme des Grands Chemins"],
    rarity: "commun", element: "feu", role: "assaillant", attack: "charge", sheet: "a", tuning: { spd: 1.05 },
    skill: { name: "Ruée Flambante", text: "Charge une cible pour {degats} % de dégâts et l'enflamme.", fx: "ruee", power: 3.1, hits: 1, area: false, effects: [{ kind: "brulure", power: 0.28, duration: 4 }] },
    passive: { name: "Foulard rouge", text: "+{v} % d'attaque.", kind: "stat", stat: "atk", value: 10 },
    lore: "Elle livrait le courrier d'un village à l'autre. Son foulard rouge annonçait toujours de bonnes nouvelles, sauf pour les loups.",
  }),
  h({
    key: "galet", name: "Galet", forms: ["Voyageur au long cours", "Roc des Sentiers", "Colosse du Dernier Col"],
    rarity: "commun", element: "nature", role: "gardien", attack: "kick", sheet: "a", tuning: { def: 1.06 },
    skill: { name: "Séisme du Voyageur", text: "Frappe le sol : {degats} % à tous les ennemis et bouclier de {bouclier} % PV à l'équipe.", fx: "seisme", power: 1.35, hits: 1, area: true, effects: [{ kind: "bouclier", power: 0.09, duration: 7 }] },
    passive: { name: "Vieux cuir", text: "+{v} % de défense.", kind: "stat", stat: "def", value: 14 },
    lore: "Il a traversé six royaumes avec la même selle. Personne ne sait ce que contiennent ses sacoches, et il déteste qu'on demande.",
  }),
  h({
    key: "brume", name: "Brume", forms: ["Fille du petit matin", "Voile des Marais", "Dame du Brouillard Éternel"],
    rarity: "commun", element: "givre", role: "controleur", attack: "stomp", sheet: "a", tuning: { spd: 1.03 },
    skill: { name: "Voile Glacé", text: "{degats} % à tous les ennemis, ralentis de {ralenti} %.", fx: "brume", power: 1.4, hits: 2, area: true, effects: [{ kind: "ralenti", value: 0.3, duration: 5 }] },
    passive: { name: "Insaisissable", text: "{v} % de chances d'esquiver une attaque.", kind: "esquive", value: 9 },
    lore: "On ne la voit qu'à l'aube, quand le brouillard se lève. Beaucoup pensent d'ailleurs que c'est elle qui le lève.",
  }),
  h({
    key: "domino", name: "Domino", forms: ["Farceur bicolore", "Maître du Damier", "Arbitre du Jour et de la Nuit"],
    rarity: "commun", element: "ombre", role: "assaillant", attack: "kick", sheet: "b", tuning: { crit: 1.3 },
    skill: { name: "Double Face", text: "Deux frappes consécutives pour un total de {degats} % sur une cible.", fx: "damier", power: 3.3, hits: 2, area: false, effects: [] },
    passive: { name: "Coup de dés", text: "+{v} % de chances de critique.", kind: "stat", stat: "crit", value: 10 },
    lore: "Une moitié de lui porte chance, l'autre malheur. Il ne prévient jamais laquelle vous regarde.",
  }),
  h({
    key: "sirocco", name: "Sirocco", forms: ["Prince des caravanes", "Souffle des Dunes", "Calife du Vent Brûlant"],
    rarity: "rare", element: "feu", role: "assaillant", attack: "charge", sheet: "a", tuning: { spd: 1.08 },
    skill: { name: "Mirage Ardent", text: "Une tornade de sable inflige {degats} % à tous les ennemis et les brûle.", fx: "mirage", power: 2.1, hits: 4, area: true, effects: [{ kind: "brulure", power: 0.22, duration: 5 }] },
    passive: { name: "Vent du sud", text: "+{v} % de vitesse à toute l'équipe.", kind: "equipe", stat: "spd", value: 6 },
    lore: "Les caravaniers jurent qu'il court plus vite que son ombre. Ils ont fini par ne plus chercher l'ombre.",
  }),
  h({
    key: "sylvain", name: "Sylvain", forms: ["Esprit des sous-bois", "Druide aux Mille Lierres", "Cœur de la Forêt-Mère"],
    rarity: "rare", element: "nature", role: "controleur", attack: "stomp", sheet: "a", tuning: { hp: 1.08 },
    skill: { name: "Étreinte des Lianes", text: "{degats} % à tous les ennemis, {chance} % de chances de les immobiliser et poison.", fx: "lianes", power: 1.7, hits: 2, area: true, effects: [{ kind: "etourdi", chance: 0.4, duration: 1.8 }, { kind: "poison", power: 0.2, duration: 5 }] },
    passive: { name: "Sève vive", text: "Régénère {v} % de ses PV toutes les 2 s.", kind: "regen", value: 1.6 },
    lore: "Quand un arbre centenaire tombe sans bruit, il arrive qu'il se relève. Avec quatre sabots.",
  }),
  h({
    key: "frimas", name: "Frimas", forms: ["Montagnard des neiges", "Rempart Boréal", "Seigneur du Grand Hiver"],
    rarity: "rare", element: "givre", role: "gardien", attack: "stomp", sheet: "a", tuning: { hp: 1.08 },
    skill: { name: "Souffle Polaire", text: "{degats} % à tous les ennemis, {chance} % de chances de les geler.", fx: "blizzard", power: 1.6, hits: 3, area: true, effects: [{ kind: "gel", chance: 0.34, duration: 1.8 }] },
    passive: { name: "Fourrure épaisse", text: "+{v} % de vitalité.", kind: "stat", stat: "hp", value: 16 },
    lore: "Il garde le col depuis si longtemps que les avalanches demandent la permission avant de passer.",
  }),
  h({
    key: "voltige", name: "Voltige", forms: ["Étincelle rebelle", "Éclair Noir", "Tempête à Quatre Sabots"],
    rarity: "rare", element: "foudre", role: "assaillant", attack: "charge", sheet: "a", tuning: { spd: 1.1, hp: 0.94 },
    skill: { name: "Zigzag Foudroyant", text: "Cinq éclairs rebondissent entre les ennemis pour {degats} % au total.", fx: "eclair", power: 3.9, hits: 5, area: false, effects: [{ kind: "etourdi", chance: 0.14, duration: 1 }] },
    passive: { name: "Survoltage", text: "Commence le combat avec {v} d'énergie.", kind: "energie", value: 38 },
    lore: "Frappé par la foudre à la naissance, il lui rend la pareille depuis.",
  }),
  h({
    key: "minuit", name: "Minuit", forms: ["Rêveur nocturne", "Barde de la Lune", "Souverain des Douze Coups"],
    rarity: "rare", element: "ombre", role: "soutien", attack: "stomp", sheet: "b", tuning: { atk: 1.04 },
    skill: { name: "Sérénade Lunaire", text: "+{buff} % d'attaque à l'équipe et {degats} % de dégâts à tous les ennemis.", fx: "lune", power: 1.3, hits: 1, area: true, effects: [{ kind: "buff", stat: "atk", value: 0.28, duration: 8 }] },
    passive: { name: "Clair de lune", text: "+{v} % de critique à toute l'équipe.", kind: "equipe", stat: "crit", value: 5 },
    lore: "Ses crins ondulent même sans vent. On dit qu'ils suivent la musique que seule la lune entend.",
  }),
  h({
    key: "rocaille", name: "Rocaille", forms: ["Trait de granit", "Bastion d'Ambre", "Titan des Fondations"],
    rarity: "epique", element: "nature", role: "gardien", attack: "kick", sheet: "a", tailShift: -8, tuning: { hp: 1.1, def: 1.12, spd: 0.92 },
    skill: { name: "Rempart d'Ambre", text: "Bouclier de {bouclier} % PV à l'équipe et piques d'ambre : {degats} % à tous les ennemis.", fx: "ambre", power: 1.8, hits: 1, area: true, effects: [{ kind: "bouclier", power: 0.17, duration: 8 }] },
    passive: { name: "Peau de pierre", text: "Renvoie {v} % des dégâts subis.", kind: "epines", value: 22 },
    lore: "Les bâtisseurs du premier château le cherchent encore : il est parti avec les fondations.",
  }),
  h({
    key: "braisard", name: "Braisard", forms: ["Braise indomptée", "Fureur du Cratère", "Incarnation du Magma"],
    rarity: "epique", element: "feu", role: "assaillant", attack: "stomp", sheet: "a", tuning: { atk: 1.08 },
    skill: { name: "Pluie de Météores", text: "Six météores s'écrasent pour {degats} % à tous les ennemis et les embrasent.", fx: "meteores", power: 2.9, hits: 6, area: true, effects: [{ kind: "brulure", power: 0.32, duration: 5 }] },
    passive: { name: "Cœur de lave", text: "+{v} % de dégâts aux cibles sous 50 % de PV.", kind: "execution", value: 28 },
    lore: "Sous sa peau de roche coule une rivière de feu. Quand il galope, les volcans se taisent pour écouter.",
  }),
  h({
    key: "borealis", name: "Boréalis", forms: ["Cristal vivant", "Tisseur d'Aurores", "Miroir du Pôle Céleste"],
    rarity: "epique", element: "givre", role: "controleur", attack: "stomp", sheet: "a", tuning: { atk: 1.05 },
    skill: { name: "Aurore Boréale", text: "{degats} % à tous les ennemis, défense réduite de {brise} % et {chance} % de chances de gel.", fx: "aurore", power: 2.2, hits: 3, area: true, effects: [{ kind: "brise", value: 0.25, duration: 7 }, { kind: "gel", chance: 0.4, duration: 1.8 }] },
    passive: { name: "Prisme froid", text: "+{v} % d'attaque à toute l'équipe.", kind: "equipe", stat: "atk", value: 6 },
    lore: "Né d'une larme gelée du ciel, il porte en lui toutes les couleurs des nuits polaires.",
  }),
  h({
    key: "lueur", name: "Lueur", forms: ["Novice du temple", "Porteuse d'Aube", "Sainte du Premier Soleil"],
    rarity: "epique", element: "lumiere", role: "soigneur", attack: "stomp", sheet: "b", tuning: { atk: 1.06 },
    skill: { name: "Bénédiction Solaire", text: "Soigne l'équipe de {soin} % d'attaque et +{buff} % de défense.", fx: "benediction", power: 0, hits: 1, area: true, effects: [{ kind: "soin", power: 2.4 }, { kind: "buff", stat: "def", value: 0.25, duration: 7 }] },
    passive: { name: "Grâce matinale", text: "+{v} % de vitalité à toute l'équipe.", kind: "equipe", stat: "hp", value: 7 },
    lore: "Là où elle pose le sabot, l'aube arrive un peu plus tôt.",
  }),
  h({
    key: "ossian", name: "Ossian", forms: ["Coursier sans repos", "Faucheur Spectral", "Roi des Cavaliers Perdus"],
    rarity: "epique", element: "ombre", role: "assaillant", attack: "charge", sheet: "b", tuning: { atk: 1.05, def: 0.92 },
    skill: { name: "Moisson d'Âmes", text: "Des âmes errantes infligent {degats} % à tous les ennemis et rendent {vol} % en PV.", fx: "ames", power: 2.7, hits: 5, area: true, effects: [{ kind: "volVie", value: 0.35 }] },
    passive: { name: "Non-mort", text: "Se relève une fois par combat avec {v} % de ses PV.", kind: "renaissance", value: 32 },
    lore: "Son cavalier est tombé il y a trois cents ans. Ossian, lui, n'a pas remarqué qu'il pouvait s'arrêter.",
  }),
  h({
    key: "sylvaelle", name: "Sylvaëlle", forms: ["Licorne des clairières", "Reine des Floraisons", "Printemps Incarné"],
    rarity: "legendaire", element: "nature", role: "soigneur", attack: "charge", sheet: "a", tuning: { hp: 1.05, atk: 1.06 },
    skill: { name: "Floraison Éternelle", text: "Soigne l'équipe de {soin} %, bouclier de {bouclier} % PV et {degats} % aux ennemis.", fx: "floraison", power: 1.6, hits: 2, area: true, effects: [{ kind: "soin", power: 2.7 }, { kind: "bouclier", power: 0.12, duration: 7 }] },
    passive: { name: "Aura sylvestre", text: "+{v} % de vitalité à toute l'équipe.", kind: "equipe", stat: "hp", value: 11 },
    lore: "La dernière licorne d'or ne se montre qu'aux cœurs patients. Chaque fleur tressée dans sa crinière est un vœu exaucé.",
  }),
  h({
    key: "fulgurion", name: "Fulgurion", forms: ["Héraut du tonnerre", "Lame de l'Orage", "Avatar de la Foudre"],
    rarity: "legendaire", element: "foudre", role: "assaillant", attack: "charge", sheet: "b", tuning: { spd: 1.08, atk: 1.04 },
    skill: { name: "Jugement de l'Orage", text: "Le ciel se déchaîne : {degats} % à tous les ennemis, {chance} % de chances d'étourdir.", fx: "orage", power: 3.9, hits: 6, area: true, effects: [{ kind: "etourdi", chance: 0.32, duration: 1.5 }] },
    passive: { name: "Paratonnerre", text: "+{v} % de chances de critique.", kind: "stat", stat: "crit", value: 16 },
    lore: "Quand le tonnerre gronde, ce n'est pas l'orage que l'on entend. Ce sont ses sabots.",
  }),
  h({
    key: "permafrost", name: "Permafrost", forms: ["Chevalier de glace", "Citadelle Vivante", "Dernier Rempart du Nord"],
    rarity: "legendaire", element: "givre", role: "gardien", attack: "charge", sheet: "b", tuning: { hp: 1.08, def: 1.12 },
    skill: { name: "Citadelle de Glace", text: "{degats} % à tous les ennemis, {chance} % de gel et bouclier de {bouclier} % PV à l'équipe.", fx: "glacier", power: 2.4, hits: 2, area: true, effects: [{ kind: "gel", chance: 0.55, duration: 2 }, { kind: "bouclier", power: 0.18, duration: 8 }] },
    passive: { name: "Armure éternelle", text: "Réduit les dégâts subis de {v} %.", kind: "carapace", value: 15 },
    lore: "L'armure ne fond jamais. À l'intérieur, certains disent qu'il n'y a plus que le serment.",
  }),
  h({
    key: "mahrea", name: "Mahréa", forms: ["Fille des marées", "Déferlante Azur", "Impératrice des Abysses"],
    rarity: "legendaire", element: "givre", role: "soutien", attack: "stomp", sheet: "b", tuning: { hp: 1.05 },
    skill: { name: "Grande Déferlante", text: "{degats} % à tous les ennemis, soigne l'équipe de {soin} % et rend {energie} d'énergie.", fx: "deferlante", power: 3, hits: 2, area: true, effects: [{ kind: "soin", power: 1.1 }, { kind: "energie", value: 18 }] },
    passive: { name: "Marée montante", text: "+{v} % de vitesse à toute l'équipe.", kind: "equipe", stat: "spd", value: 10 },
    lore: "Elle galope sur la crête des vagues et n'accoste que les nuits de pleine lune, pour écouter les marins mentir.",
  }),
  h({
    key: "pyralion", name: "Pyralion", forms: ["Phénix équin", "Aile de Braise", "Soleil Renaissant"],
    rarity: "mythique", element: "feu", role: "assaillant", attack: "charge", sheet: "b", winged: true, tuning: { atk: 1.08, spd: 1.04 },
    skill: { name: "Envol du Phénix", text: "Un phénix de flammes traverse le champ de bataille : {degats} % et brûlure intense.", fx: "phenix", power: 5, hits: 4, area: true, effects: [{ kind: "brulure", power: 0.5, duration: 6 }] },
    passive: { name: "Renaissance", text: "Renaît de ses cendres une fois avec {v} % de ses PV.", kind: "renaissance", value: 60 },
    lore: "Il a brûlé sept fois et s'est relevé huit. Ses plumes servent d'étoiles aux voyageurs du désert.",
  }),
  h({
    key: "solarius", name: "Solarius", forms: ["Pégase de l'aurore", "Archange Solaire", "Trône de Lumière"],
    rarity: "mythique", element: "lumiere", role: "soutien", attack: "stomp", sheet: "b", winged: true, tuning: { hp: 1.05, atk: 1.05 },
    skill: { name: "Zénith Divin", text: "Des colonnes de lumière infligent {degats} % et offrent +{buff} % d'attaque à l'équipe.", fx: "zenith", power: 4, hits: 5, area: true, effects: [{ kind: "buff", stat: "atk", value: 0.4, duration: 9 }, { kind: "soin", power: 1 }] },
    passive: { name: "Halo", text: "+{v} % d'attaque à toute l'équipe.", kind: "equipe", stat: "atk", value: 14 },
    lore: "Le premier matin du monde, il a tiré le soleil hors de l'horizon. Il recommence chaque jour, sans se plaindre.",
  }),
  h({
    key: "eclipsion", name: "Éclipsion", forms: ["Pégase de l'éclipse", "Lune Noire", "Fin de Toute Lumière"],
    rarity: "mythique", element: "ombre", role: "assaillant", attack: "kick", sheet: "b", winged: true, tuning: { atk: 1.12, def: 0.95 },
    skill: { name: "Éclipse Totale", text: "Le soleil s'éteint : {degats} % à tous les ennemis, défense réduite de {brise} %.", fx: "eclipse", power: 5.2, hits: 3, area: true, effects: [{ kind: "brise", value: 0.3, duration: 8 }] },
    passive: { name: "Soif d'ombre", text: "Récupère {v} % des dégâts infligés.", kind: "volVie", value: 18 },
    lore: "Frère jumeau de Solarius, il voulait seulement que quelqu'un regarde la nuit.",
  }),
  h({
    key: "nebula", name: "Nébula", forms: ["Cheval des étoiles", "Galaxie en Marche", "Premier Galop de l'Univers"],
    rarity: "secret", element: "ombre", role: "controleur", attack: "stomp", sheet: "b", rig: "nebula", tuning: { atk: 1.1 },
    skill: { name: "Singularité", text: "Un trou noir aspire les ennemis : {degats} % et {chance} % de chances d'étourdir.", fx: "singularite", power: 6, hits: 6, area: true, effects: [{ kind: "etourdi", chance: 0.8, duration: 2.4 }] },
    passive: { name: "Infini", text: "+{v} % d'attaque à toute l'équipe.", kind: "equipe", stat: "atk", value: 20 },
    lore: "Avant les étoiles, il y eut un galop. Chaque battement de sabot fit naître une galaxie. Il court encore.",
  }),
  h({
    key: "prismalia", name: "Prismalia", forms: ["Joyau impossible", "Reine aux Mille Facettes", "Spectre Originel"],
    rarity: "secret", element: "lumiere", role: "soutien", attack: "charge", sheet: "b", tuning: { hp: 1.1, atk: 1.05 },
    skill: { name: "Spectre Absolu", text: "Un arc-en-ciel pur inflige {degats} %, soigne de {soin} % et +{buff} % d'attaque à l'équipe.", fx: "prisme", power: 5.4, hits: 7, area: true, effects: [{ kind: "soin", power: 1.8 }, { kind: "buff", stat: "atk", value: 0.35, duration: 9 }] },
    passive: { name: "Mille facettes", text: "+{v} % de vitalité à toute l'équipe.", kind: "equipe", stat: "hp", value: 24 },
    lore: "Aucun joaillier n'a su la tailler : c'est elle qui a taillé la lumière. On ne la rencontre pas, elle vous choisit.",
  }),
  h({
    key: "andromede", name: "Andromède", forms: ["Pégase des nébuleuses", "Voile d'Étoiles", "Constellation Vivante"],
    rarity: "mythique", element: "foudre", role: "controleur", attack: "stomp", sheet: "b", winged: true, tuning: { atk: 1.08, spd: 1.05 },
    skill: { name: "Pluie de Constellations", text: "Les étoiles s'alignent puis tombent : {degats} % à tous les ennemis, {chance} % de chances d'étourdir.", fx: "cosmos", power: 4.8, hits: 6, area: true, effects: [{ kind: "etourdi", chance: 0.45, duration: 1.8 }, { kind: "ralenti", value: 0.3, duration: 5 }] },
    passive: { name: "Poussière d'astres", text: "+{v} % de vitesse à toute l'équipe.", kind: "equipe", stat: "spd", value: 14 },
    lore: "Chaque plume tombée de ses ailes devient une étoile. Les marins de l'Océan d'Astres naviguent en suivant son envol.",
  }),
  h({
    key: "umbriel", name: "Umbriel", forms: ["Destrier de l'Éclipse", "Porteur de Couronne", "Soleil Noir"],
    rarity: "mythique", element: "feu", role: "gardien", attack: "charge", sheet: "b", tuning: { hp: 1.14, def: 1.12, atk: 1.12 },
    skill: { name: "Couronne Solaire", text: "Une couronne de feu noir inflige {degats} %, brûle les ennemis et protège l'équipe ({bouclier} % PV).", fx: "couronne", power: 4.2, hits: 4, area: true, effects: [{ kind: "brulure", power: 0.42, duration: 6 }, { kind: "bouclier", power: 0.2, duration: 8 }] },
    passive: { name: "Armure d'obsidienne", text: "Réduit les dégâts subis de {v} %.", kind: "carapace", value: 22 },
    lore: "Son armure fut forgée dans l'ombre exacte d'une éclipse. Depuis, le soleil l'évite.",
  }),
  h({
    key: "genesia", name: "Génésia", forms: ["Première Lueur", "Souffle Originel", "Mère de Toutes les Légendes"],
    rarity: "secret", element: "lumiere", role: "soigneur", attack: "stomp", sheet: "b", winged: true, tuning: { hp: 1.12, atk: 1.1 },
    skill: { name: "Aube du Monde", text: "Le monde recommence : {degats} % aux ennemis, soin de {soin} % et +{buff} % de défense à l'équipe.", fx: "aube", power: 5, hits: 5, area: true, effects: [{ kind: "soin", power: 3 }, { kind: "buff", stat: "def", value: 0.4, duration: 9 }, { kind: "energie", value: 15 }] },
    passive: { name: "Souffle premier", text: "+{v} % de vitalité à toute l'équipe.", kind: "equipe", stat: "hp", value: 28 },
    lore: "Avant elle, il n'y avait pas d'avant. Tous les chevaux du monde sont un souvenir de son premier pas.",
  }),
  h({
    key: "christophe", name: "Christophe", forms: ["Cadeau du Grand Hiver", "Gardien des Fêtes Étoilées", "Esprit du Grand Hiver Festif"],
    rarity: "xmas", element: "givre", role: "soutien", attack: "stomp", sheet: "a", rig: "christophe", nameTheme: "xmas", breed: "Cheval de trait festif",
    tuning: { hp: 1.08, atk: 1.08, def: 1.05 },
    skill: { name: "Aurore de Noël", text: "Des flocons étincelants infligent {degats} % à tous les ennemis, les gèlent parfois, soignent l'équipe de {soin} % et renforcent son attaque de {buff} %.", fx: "aurore", power: 4.6, hits: 4, area: true, effects: [{ kind: "gel", chance: 0.45, duration: 2 }, { kind: "soin", power: 1.6 }, { kind: "buff", stat: "atk", value: 0.3, duration: 8 }] },
    passive: { name: "Esprit des Fêtes", text: "+{v} % d'attaque à toute l'équipe.", kind: "equipe", stat: "atk", value: 18 },
    lore: "Il apparaît sous la première neige, bonnet rouge sur la tête et grelots à la croupe. On raconte que chaque flocon tombé pendant son galop porte un vœu pour l'hiver suivant.",
  }),
  h({
    key: "reindeer", name: "Reindeer", forms: ["Jeune Renne des Neiges", "Tireur du Traîneau Céleste", "Guide Écarlate du Grand Hiver"],
    rarity: "xmas", element: "feu", role: "assaillant", attack: "charge", sheet: "a", rig: "reindeer", species: "reindeer", breed: "Renne de Noël",
    tuning: { hp: 1.05, atk: 1.1, spd: 1.08 },
    skill: { name: "Charge du Traîneau Étoilé", text: "Son nez écarlate ouvre la voie : une charge fulgurante pour {degats} % de dégâts à une cible, qui la brûle.", fx: "ruee", power: 5.2, hits: 2, area: false, effects: [{ kind: "brulure", power: 0.45, duration: 6 }] },
    passive: { name: "Élan du Grand Hiver", text: "+{v} % de vitesse à toute l'équipe.", kind: "equipe", stat: "spd", value: 16 },
    lore: "Son nez brille plus fort quand la tempête se lève, juste assez pour guider le traîneau du Grand Hiver à travers les étoiles. On ne le voit qu'une nuit par an — mais cette nuit-là, il ne s'arrête jamais.",
  }),
];

export const HORSE: Record<string, HorseDef> = Object.fromEntries(HORSES.map((x) => [x.key, x]));
export const STARTER_HORSES = ["galet", "noisette", "trefle"] as const;

/* ------------------------------------------------- Chevaux du panel admin */
/**
 * Registre dynamique : les chevaux créés (ou modifiés) dans le panel
 * administrateur sont fusionnés dans HORSE/HORSES pour que tout le jeu
 * (combat, collection, invocation…) les reconnaisse comme les autres,
 * sans dupliquer la logique d'accès aux définitions.
 */
const BUILTIN_DEFS: ReadonlyMap<string, HorseDef> = new Map(HORSES.map((x) => [x.key, x]));
const appliedCustomKeys = new Set<string>();
const mutableHorses = HORSES as HorseDef[];

/** Applique (ou remplace) l'ensemble des définitions personnalisées de la partie. */
export function applyCustomHorseDefs(defs: readonly HorseDef[]): void {
  for (const key of [...appliedCustomKeys]) {
    const builtin = BUILTIN_DEFS.get(key);
    const idx = mutableHorses.findIndex((x) => x.key === key);
    if (builtin) {
      if (idx >= 0) mutableHorses[idx] = builtin;
      else mutableHorses.push(builtin);
      HORSE[key] = builtin;
    } else {
      if (idx >= 0) mutableHorses.splice(idx, 1);
      delete HORSE[key];
    }
    appliedCustomKeys.delete(key);
  }
  for (const def of defs) {
    const idx = mutableHorses.findIndex((x) => x.key === def.key);
    if (idx >= 0) mutableHorses[idx] = def;
    else mutableHorses.push(def);
    HORSE[def.key] = def;
    appliedCustomKeys.add(def.key);
  }
}

/** Vrai si la définition est intégrée au jeu de base (et non créée dans le panel). */
export const isBuiltinHorse = (key: string): boolean => BUILTIN_DEFS.has(key);

/** Définition d'origine d'un cheval intégré, ou `undefined` s'il est créé dans le panel. */
export const builtinHorseDef = (key: string): HorseDef | undefined => BUILTIN_DEFS.get(key);

/** Clé « slug » sûre pour un cheval créé dans le panel. */
export const slugifyHorseKey = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28) || "cheval";

const num = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/**
 * Valide/normalise une définition de cheval venue de la sauvegarde ou du panel.
 * Retourne `null` si l'entrée est inexploitable. Le modèle (compétence, passif,
 * planche) est repris du cheval de référence `spriteKey` quand il manque.
 */
/** Titre déblocable d'un cheval : sa forme ultime, portée par l'éleveur quand il atteint le niveau max. */
export const horseTitle = (def: HorseDef): string => def.forms[def.forms.length - 1] ?? def.name;

export function sanitizeHorseDef(raw: unknown): HorseDef | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<HorseDef>;
  const key = typeof d.key === "string" ? d.key.trim().toLowerCase() : "";
  if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(key)) return null;
  const spriteKey =
    typeof d.spriteKey === "string" && BUILTIN_DEFS.has(d.spriteKey) ? d.spriteKey : BUILTIN_DEFS.has(key) ? key : "galet";
  const template = BUILTIN_DEFS.get(spriteKey)!;
  const name = typeof d.name === "string" && d.name.trim().length >= 1 ? d.name.trim().slice(0, 24) : key;
  const formsRaw = Array.isArray(d.forms) ? d.forms : [];
  const forms = [0, 1, 2].map((i) => {
    const f = formsRaw[i];
    return typeof f === "string" && f.trim().length >= 1 ? f.trim().slice(0, 40) : (template.forms[i] ?? name);
  }) as [string, string, string];
  const tuning: Partial<Stats> = {};
  for (const k of ["hp", "atk", "def", "spd", "crit"] as const) {
    const v = d.tuning?.[k];
    if (v !== undefined) tuning[k] = num(v, 0.3, 3, 1);
  }
  const validSkill = d.skill && typeof d.skill.name === "string" && typeof d.skill.fx === "string" && Number.isFinite(Number(d.skill.power));
  const validPassive = d.passive && typeof d.passive.name === "string" && typeof d.passive.text === "string";
  return {
    key,
    name,
    forms,
    rarity: RARITIES.includes(d.rarity as Rarity) ? (d.rarity as Rarity) : template.rarity,
    element: ELEMENTS.includes(d.element as Element) ? (d.element as Element) : template.element,
    role: ROLES.includes(d.role as Role) ? (d.role as Role) : template.role,
    attack: template.attack,
    sheet: template.sheet,
    winged: d.winged ?? template.winged,
    tailShift: typeof d.tailShift === "number" ? d.tailShift : template.tailShift,
    rig: d.rig === "christophe" || d.rig === "reindeer" || d.rig === "nebula" ? d.rig : template.rig,
    tuning,
    skill: validSkill ? (d.skill as SkillDef) : template.skill,
    passive: validPassive ? (d.passive as PassiveDef) : template.passive,
    lore: typeof d.lore === "string" ? d.lore.slice(0, 400) : template.lore,
    spriteKey: spriteKey === key ? undefined : spriteKey,
    breed: typeof d.breed === "string" && d.breed.trim().length >= 1 ? d.breed.trim().slice(0, 32) : undefined,
    nameTheme: d.nameTheme === "xmas" ? "xmas" : template.nameTheme,
    species: d.species === "reindeer" ? "reindeer" : undefined,
    custom: true,
  };
}
