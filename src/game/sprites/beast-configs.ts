import type { BeastConfig } from "./beast-rig";

/** Repères anatomiques des créatures, en pixels dans la cellule du sprite. */
const BASE: Record<string, BeastConfig> = {
  loup: { belly: 127, head: { pivot: [126, 95], x0: 126, x1: 150, yMax: 126 }, tail: { pivot: [56, 100], x0: 30, x1: 58, yMax: 126 } },
  sanglier: { belly: 137, head: { pivot: [114, 92], x0: 104, x1: 136, yMax: 138 }, tail: { pivot: [42, 92], x0: 22, x1: 42, yMax: 130 } },
  ronceloup: { belly: 130, head: { pivot: [131, 89], x0: 124, x1: 150, yMax: 128 }, tail: { pivot: [54, 96], x0: 25, x1: 54, yMax: 126 } },
  myconide: { belly: 150, head: { pivot: [100, 104], x0: 78, x1: 124, yMax: 0, top: true }, gait: "biped" },
  chacal: { belly: 127, head: { pivot: [134, 88], x0: 122, x1: 146, yMax: 104 }, tail: { pivot: [57, 104], x0: 28, x1: 58, yMax: 134 } },
  scorpion: { belly: 128, head: { pivot: [112, 122], x0: 118, x1: 146, yMax: 190 }, tail: { pivot: [52, 116], x0: 56, x1: 116, yMax: 0, top: true }, gait: "crawl" },
  lynx: { belly: 132, head: { pivot: [130, 100], x0: 122, x1: 146, yMax: 124 }, tail: { pivot: [52, 98], x0: 32, x1: 56, yMax: 104 } },
  golem: { belly: 130, head: { pivot: [102, 92], x0: 56, x1: 100, yMax: 0, top: true }, gait: "biped" },
  molosse: { belly: 128, head: { pivot: [134, 86], x0: 124, x1: 148, yMax: 114 }, tail: { pivot: [56, 100], x0: 28, x1: 58, yMax: 118 } },
  salamandre: { belly: 148, head: { pivot: [130, 104], x0: 124, x1: 150, yMax: 136 }, tail: { pivot: [48, 130], x0: 20, x1: 50, yMax: 140 } },
  griffon: {
    belly: 140,
    head: { pivot: [144, 88], x0: 126, x1: 146, yMax: 86 },
    tail: { pivot: [62, 110], x0: 26, x1: 60, yMax: 150 },
    wing: {
      near: [[14, 124], [16, 94], [42, 58], [60, 42], [90, 32], [106, 34], [110, 50], [108, 68], [118, 80], [129, 92], [125, 106], [95, 109], [76, 102], [60, 112], [36, 120]],
      root: [122, 92],
    },
  },
  destrier: { belly: 138, head: { pivot: [128, 88], x0: 122, x1: 148, yMax: 88 }, tail: { pivot: [47, 84], x0: 30, x1: 47, yMax: 146 } },

  grondefer: { belly: 224, head: { pivot: [160, 178], x0: 148, x1: 192, yMax: 238 }, tail: { pivot: [43, 158], x0: 16, x1: 44, yMax: 222 } },
  sylvaroth: { belly: 206, head: { pivot: [162, 158], x0: 150, x1: 186, yMax: 186, crown: { y0: 86, y1: 104, x: 104 } } },
  khephar: { belly: 214, head: { pivot: [180, 140], x0: 158, x1: 194, yMax: 166 }, tail: { pivot: [64, 160], x0: 26, x1: 62, yMax: 226 } },
  ymirr: { belly: 216, head: { pivot: [153, 130], x0: 148, x1: 186, yMax: 260 }, tail: { pivot: [34, 150], x0: 14, x1: 34, yMax: 226 } },
  vulkarn: { belly: 213, head: { pivot: [188, 146], x0: 180, x1: 212, yMax: 200 }, tail: { pivot: [50, 140], x0: 20, x1: 50, yMax: 178 } },
  nyxaron: {
    belly: 201,
    head: { pivot: [190, 132], x0: 176, x1: 212, yMax: 134 },
    tail: { pivot: [82, 144], x0: 54, x1: 82, yMax: 238 },
    wing: {
      near: [[2, 38], [12, 14], [60, 20], [110, 38], [130, 40], [142, 58], [146, 76], [140, 96], [150, 112], [166, 122], [160, 140], [120, 142], [98, 128], [86, 120], [72, 110], [46, 100], [28, 86], [12, 68]],
      far: [[98, 10], [152, 26], [188, 46], [188, 70], [172, 92], [166, 112], [152, 112], [140, 96], [146, 76], [142, 58], [130, 40], [110, 38], [96, 30]],
      root: [158, 130],
    },
  },
};

const WING_POLY_HIGH = [
  [10, 6], [42, 6], [84, 34], [108, 60], [110, 88], [80, 94], [48, 76], [14, 46],
] as const;
const WING_POLY_MID = [
  [10, 14], [48, 12], [96, 42], [116, 72], [112, 102], [78, 106], [44, 86], [12, 54],
] as const;

/** Les créatures des mondes mythiques et les nouveaux méchants chimériques. */
export const BEAST_CONFIGS: Record<string, BeastConfig> = {
  ...BASE,
  panthere: BASE.lynx, colosse: BASE.golem, astraeth: BASE.sylvaroth,
  traqueur: BASE.loup, templier: BASE.destrier, obscurion: BASE.vulkarn,
  seraphin: BASE.griffon, scarabee: BASE.scorpion, primordia: BASE.ymirr,

  corbeloup: { ...BASE.loup, wing: { near: WING_POLY_HIGH, root: [100, 84] } },
  sporeant: { belly: 148, head: { pivot: [100, 104], x0: 66, x1: 122, yMax: 0, top: true }, gait: "biped" },
  manticore: { ...BASE.chacal, wing: { near: WING_POLY_MID, root: [108, 92] } },
  wyrgivre: { ...BASE.salamandre, wing: { near: WING_POLY_MID, root: [104, 100] } },
  golemave: BASE.golem,
  valkyrie: { ...BASE.destrier, wing: { near: WING_POLY_HIGH, root: [104, 88] } },
  hydrastre: { ...BASE.salamandre, wing: { near: WING_POLY_MID, root: [108, 102] } },
  faucheur: {
    belly: 132,
    head: { pivot: [142, 66], x0: 128, x1: 158, yMax: 92 },
    tail: { pivot: [52, 92], x0: 26, x1: 52, yMax: 156 },
    wing: { near: WING_POLY_HIGH, root: [106, 86] },
  },
  kirin: {
    belly: 134,
    head: { pivot: [126, 98], x0: 114, x1: 146, yMax: 116, crown: { y0: 50, y1: 70, x: 84 } },
    wing: { near: WING_POLY_MID, root: [100, 100] },
  },

  /* Ennemis de Noël : corps entier préservé tel quel (skins de l'éleveur). */
  "husky-noel": { simple: true, belly: 188, head: { pivot: [150, 118], x0: 140, x1: 165, yMax: 168 } },
  "loup-arctique-noel": { simple: true, belly: 188, head: { pivot: [150, 122], x0: 140, x1: 165, yMax: 172 } },
  "hibou-noel": { simple: true, belly: 188, head: { pivot: [128, 118], x0: 112, x1: 144, yMax: 168 } },
  "phoque-noel": { simple: true, belly: 188, head: { pivot: [152, 130], x0: 140, x1: 166, yMax: 178 } },
  "ours-polaire-noel": { simple: true, belly: 188, head: { pivot: [152, 112], x0: 140, x1: 166, yMax: 162 } },
  "cerf-noel": { simple: true, belly: 188, head: { pivot: [138, 78], x0: 128, x1: 150, yMax: 122 } },
  "rouge-gorge-geant": { simple: true, belly: 188, head: { pivot: [148, 104], x0: 136, x1: 162, yMax: 150 } },
  "ours-polaire-givre": { simple: true, belly: 262, head: { pivot: [216, 160], x0: 202, x1: 236, yMax: 232 } },
  "wendigo-noel": { simple: true, belly: 262, head: { pivot: [214, 168], x0: 200, x1: 234, yMax: 240 } },
  "essaim-rouges-gorges": { simple: true, belly: 262, head: { pivot: [142, 150], x0: 120, x1: 165, yMax: 210 } },
  "mammouth-noel": { simple: true, belly: 262, head: { pivot: [222, 158], x0: 208, x1: 240, yMax: 228 } },
};
