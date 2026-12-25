/**
 * Génère l'habillage pixel art de l'interface :
 *   node scripts/art/build-ui.mjs
 *
 * - `public/ui/icons.png` : planche d'icônes 24×24 avec relief calculé.
 * - `public/ui/*.png`     : cadres étirables (border-image) des panneaux, cartes et boutons.
 * - `src/components/ui/icons.generated.ts` : noms des icônes, pour l'autocomplétion.
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const OUT = "public/ui";
const S = 24;
const K = 8;
const N = S * K;

const GOLD = "#f7b733", STEEL = "#b8c8de", WOOD = "#a5642f", RED = "#e8475a", BLUE = "#4b8df0", GREEN = "#55c763", VIOLET = "#a55be8", BONE = "#efe6d2", DARK = "#2b1d4a";
const STAR = "M12 2.6 L14.9 8.9 L21.6 9.6 L16.6 14.2 L18.1 21 L12 17.5 L5.9 21 L7.4 14.2 L2.4 9.6 L9.1 8.9 Z";
const p = (color, d, bevel = 1.6) => ({ color, svg: `<path d="${d}" fill="#fff"/>`, bevel });
const st = (color, d, w, bevel = 1, cap = "round") => ({ color, svg: `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`, bevel });
const c = (color, x, y, r, bevel = 1.6) => ({ color, svg: `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`, bevel });
const e = (color, x, y, rx, ry, rot = 0, bevel = 1) => ({ color, svg: `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${x} ${y})" fill="#fff"/>`, bevel });

const chest = (body, lid, band) => [p(body, "M3 11 H21 V20.5 H3 Z", 1.4), p(lid, "M3 11.5 C3 6 5.5 4 8 4 H16 C18.5 4 21 6 21 11.5 Z", 2.4), p(band, "M5.2 4.6 H7.8 V20.5 H5.2 Z", 0.8), p(band, "M16.2 4.6 H18.8 V20.5 H16.2 Z", 0.8), p(band, "M3 10.6 H21 V12.4 H3 Z", 0.6), p("#ffe9a0", "M10 9 H14 V14.6 H10 Z", 1), p(DARK, "M11.4 11 H12.6 V13.2 H11.4 Z", 0)];

const ICONS = {
  coin: [c("#d98a16", 12, 12, 10, 1.4), c(GOLD, 12, 12, 8, 1.4), st("#fff0a8", "M8.6 15.8 C7.2 12 8 7.6 12 7.6 C16 7.6 16.8 12 15.4 15.8", 2.4, 0.8)],
  gem: [p("#2f97e6", "M4 9 L8 3.6 H16 L20 9 L12 21 Z", 0), p("#c4f4ff", "M8 3.6 H16 L14.6 9 H9.4 Z", 0), p("#86dfff", "M4 9 L8 3.6 L9.4 9 Z", 0), p("#48b4f2", "M20 9 L16 3.6 L14.6 9 Z", 0), p("#63cbfb", "M4 9 H9.4 L12 21 Z", 0), p("#2382d6", "M9.4 9 H14.6 L12 21 Z", 0), p("#1a5fb4", "M20 9 H14.6 L12 21 Z", 0), p("#ffffff", "M9.2 5 H12 L11.2 7 H8.8 Z", 0)],
  token: [p("#8a34c9", "M12 2 L20.8 7 V17 L12 22 L3.2 17 V7 Z", 1.6), p("#c26bf2", "M12 4.6 L18.4 8.4 V15.6 L12 19.4 L5.6 15.6 V8.4 Z", 1), p("#ffd65c", "M12 6.8 L13.6 10.2 L17.2 10.6 L14.5 13 L15.3 16.6 L12 14.8 L8.7 16.6 L9.5 13 L6.8 10.6 L10.4 10.2 Z", 0.8)],
  heart: [p(RED, "M12 20.8 L3.8 12.4 A5 5 0 0 1 12 6 A5 5 0 0 1 20.2 12.4 Z", 2.4)],
  sword: [p("#dce9f8", "M20.8 2.6 V6 L10.6 16.4 L7.6 13.4 L17.6 3 Z", 1.2), p(GOLD, "M5.6 11.2 L12.8 18.4 L11 20.2 L3.8 13 Z", 1), p(WOOD, "M6 15.2 L8.8 18 L5.2 21.4 L2.6 18.8 Z", 1)],
  shield: [p("#2f62bd", "M12 2.4 L20.6 5.6 V12 C20.6 17 16.4 20.4 12 21.8 C7.6 20.4 3.4 17 3.4 12 V5.6 Z", 1.4), p("#6fb0ff", "M12 5 L18 7.2 V12 C18 15.6 15 18 12 19 Z", 1), p("#4b8df0", "M12 5 L6 7.2 V12 C6 15.6 9 18 12 19 Z", 1)],
  speed: [p("#46d6e8", "M3.4 4.6 L11 12 L3.4 19.4 V14.6 L6 12 L3.4 9.4 Z", 1.2), p("#8ff2f6", "M11.4 4.6 L19 12 L11.4 19.4 V14.6 L14 12 L11.4 9.4 Z", 1.2)],
  crit: [p("#ff8a2e", "M12 1.6 L14.6 9.4 L22.4 12 L14.6 14.6 L12 22.4 L9.4 14.6 L1.6 12 L9.4 9.4 Z", 1.2), p("#ffe27a", "M12 6.6 L13.5 10.5 L17.4 12 L13.5 13.5 L12 17.4 L10.5 13.5 L6.6 12 L10.5 10.5 Z", 0.8)],
  star: [p("#ffc93c", STAR, 1.8)],
  "star-off": [p("#473c74", STAR, 1.4)],
  carrot: [p("#4fbb52", "M13.4 9.6 C13 5 15.4 2.6 17.6 2 C18 4.6 17.4 6 16.6 7.2 C18.6 6 20.6 5.6 22 6.4 C21 9.4 18.2 10.8 15 10.4 Z", 1), p("#ff8a2b", "M15 8.4 C17.4 10.8 16 13.2 13.4 15 L4.8 21.2 C3.4 22 2.2 20.8 2.8 19.4 L9 10.6 C10.8 8 13.2 6.8 15 8.4 Z", 1.8), st("#c85a12", "M8.4 13.4 L10.4 14.8 M6.4 16.6 L8 17.8 M11.4 10.8 L13.4 12.2", 1, 0)],
  apple: [p(RED, "M12 7.6 C14.6 5.4 20.6 6.4 20.6 12.2 C20.6 17.2 17 21.4 14.6 21.4 C13.4 21.4 13 20.8 12 20.8 C11 20.8 10.6 21.4 9.4 21.4 C7 21.4 3.4 17.2 3.4 12.2 C3.4 6.4 9.4 5.4 12 7.6 Z", 2.6), st(WOOD, "M12 8 C12 5.6 12.4 4.4 13.4 3.2", 1.6, 0.5), p("#5fce62", "M13.4 5.4 C14.6 2.4 18 1.8 19.6 2.4 C19 5.4 16.4 6.8 13.4 5.4 Z", 0.8)],
  oats: [st("#c98a1e", "M12 22 V8", 1.8, 0.5), ...[[12, 4.4, 0], [8.4, 7.4, -32], [15.6, 7.4, 32], [8, 11.8, -36], [16, 11.8, 36], [8.4, 16.2, -40], [15.6, 16.2, 40]].map(([x, y, r]) => e("#ffcf4a", x, y, 2.1, 3.2, r, 1.2))],
  essence: [p("#bfe8ff", "M9.6 3 H14.4 V8.4 L19 16.8 C20.2 19.4 18.6 21.6 16.2 21.6 H7.8 C5.4 21.6 3.8 19.4 5 16.8 L9.6 8.4 Z", 1), p("#3fe0a8", "M7.6 13.4 H16.4 L18 17 C18.8 19 17.6 20.4 16 20.4 H8 C6.4 20.4 5.2 19 6 17 Z", 1.2), c("#d6ffe9", 9.8, 16.6, 1.1, 0), c("#d6ffe9", 13.8, 18, 0.8, 0), p(WOOD, "M9 1.6 H15 V4.4 H9 Z", 0.8)],
  astral: [p("#7a4be0", "M12 1.4 L17 7.6 L15.4 20.6 H8.6 L7 7.6 Z", 0), p("#c79dff", "M12 1.4 L7 7.6 L8.6 20.6 H11 L10.4 8 Z", 0), p("#efdcff", "M12 1.4 L10.4 8 L11 20.6 H12.4 L13 8 Z", 0), p("#9a6bf2", "M4.4 11 L7 14.2 L6.6 21.4 H3.4 L2.2 14.4 Z", 1), p("#9a6bf2", "M19.4 10 L22 13.8 L20.8 21.4 H17.4 L16.8 13.8 Z", 1)],
  horseshoe: [st("#93a6c4", "M6.8 19 C3.4 12.8 4 4.6 12 4.6 C20 4.6 20.6 12.8 17.2 19", 5.2, 1.8, "butt"), p("#cfdcee", "M3.8 17.8 L9.2 17 L9.8 21.4 H4.4 Z", 0.8), p("#cfdcee", "M20.2 17.8 L14.8 17 L14.2 21.4 H19.6 Z", 0.8), ...[[5.2, 12.4], [7, 7.6], [12, 5], [17, 7.6], [18.8, 12.4]].map(([x, y]) => c("#3c3a63", x, y, 0.8, 0))],
  saddle: [p("#c8433e", "M4.6 11 H19.6 L18.4 20.6 H6 Z", 0.8), p(GOLD, "M5.4 18.4 H18.6 L18.3 20.8 H5.9 Z", 0.4), p(WOOD, "M2.8 8.6 C5.6 6.4 8 9.8 12 9.8 C16 9.8 17 5.4 20.4 4.4 C22.4 8 21 12.4 18 14 C14 16.2 9 16 6 14 C3.6 12.6 2.2 10.6 2.8 8.6 Z", 2), st("#6b3a1c", "M12 14.6 V18", 1.4, 0), st(STEEL, "M10 18 H14 L14.6 21.6 H9.4 Z", 1.2, 0.4)],
  bridle: [st("#8a4c22", "M6.4 3.6 C13 1.8 18.6 5.6 18.6 12 V17", 2.8, 1), st("#a5642f", "M6.4 3.6 L5.4 13.6 C7 18.6 13.6 19.6 18.6 17", 2.6, 1), st("#a5642f", "M5.8 9.4 C10 11 14.4 11 18.4 9.8", 2.2, 0.8), st(GOLD, "M7.6 14.4 m-2.6 0 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0", 1.7, 0.6), c(GOLD, 18.4, 17, 2, 0.8), c(GOLD, 6.4, 3.8, 1.7, 0.6)],
  amulet: [st("#e0a02a", "M4.4 2.4 C4.8 9 8.4 11.4 12 12.6 C15.6 11.4 19.2 9 19.6 2.4", 1.7, 0.5), c(GOLD, 12, 16.2, 5.8, 1.4), c("#7d3be0", 12, 16.2, 3.6, 0.5), c("#d9b0ff", 11, 15, 1.2, 0)],
  chest: chest("#8a4f24", "#b06a32", "#d9a53a"),
  "chest-royal": chest("#5a2fa8", "#7d4be0", "#ffd257"),
  gift: [p("#d93a56", "M4 10.4 H20 V21.4 H4 Z", 1), p("#f2627a", "M2.8 7 H21.2 V11.4 H2.8 Z", 1), p("#ffd257", "M10.2 7 H13.8 V21.4 H10.2 Z", 0.6), p("#ffe08a", "M12 7.4 C7.4 0.6 3.4 5 7 7.4 Z", 0.8), p("#ffe08a", "M12 7.4 C16.6 0.6 20.6 5 17 7.4 Z", 0.8)],
  home: [p("#b5713a", "M4.6 11 L12 5 L19.4 11 V21.4 H4.6 Z", 0.8), p("#d6485a", "M12 1.8 L22.8 10.8 L20.6 13.4 L12 6.2 L3.4 13.4 L1.2 10.8 Z", 1), p("#6d3d1d", "M8.6 13.6 H15.4 V21.4 H8.6 Z", 0.4), st("#f4dcb4", "M8.9 14 L15.1 21 M15.1 14 L8.9 21", 1, 0), p("#ffe39a", "M10.6 8.6 H13.4 V11.2 H10.6 Z", 0.3)],
  book: [p("#3a62c9", "M3.8 3.4 H18.6 C20 3.4 20.6 4.4 20.6 5.6 V20.8 H6.4 C4.6 20.8 3.8 19.8 3.8 18.4 Z", 1.2), p("#fff1d0", "M6.2 17.4 H20.6 V20 H6.2 C5 20 5 17.4 6.2 17.4 Z", 0.4), p("#29479a", "M3.8 3.4 H6.4 V17.4 C5 17.4 3.8 18 3.8 18.6 Z", 0.3), st("#ffd257", "M10.4 13.6 C9 10.4 9.8 6.6 13.2 6.6 C16.6 6.6 17.4 10.4 16 13.6", 2, 0.6)],
  portal: [c("#7a6fa8", 12, 12, 10.6, 1.4), c("#3a1f8a", 12, 12, 7.8, 0), c("#7b3bf0", 12, 12, 6.8, 2), st("#d9b8ff", "M12 12 m0.4 -0.4 a1.8 1.8 0 1 1 -2.4 1.6 a4.2 4.2 0 1 1 4.6 3.6", 1.6, 0), c("#ffffff", 12, 11.8, 1.1, 0), c("#5df0e0", 12, 1.9, 1.5, 0), c("#5df0e0", 1.9, 12, 1.5, 0), c("#5df0e0", 22.1, 12, 1.5, 0), c("#5df0e0", 12, 22.1, 1.5, 0)],
  swords: [p("#dce9f8", "M2.4 2.2 H5.6 L17 13.6 L14.2 16.4 L2.4 5.2 Z", 1), p("#c4d5ea", "M21.6 2.2 H18.4 L7 13.6 L9.8 16.4 L21.6 5.2 Z", 1), p(GOLD, "M18.6 11.6 L20.4 13.4 L14 19.8 L12.2 18 Z", 0.8), p(GOLD, "M5.4 11.6 L3.6 13.4 L10 19.8 L11.8 18 Z", 0.8), p(RED, "M17.4 16.4 L21.8 20.4 L20.4 22 L16 17.8 Z", 0.6), p(RED, "M6.6 16.4 L2.2 20.4 L3.6 22 L8 17.8 Z", 0.6)],
  upgrade: [p("#3fb457", "M12 2 L21.6 11.6 H16.4 V16 H7.6 V11.6 H2.4 Z", 1.6), p("#8df08f", "M7.6 17.4 H16.4 V19 H7.6 Z", 0.4), p("#8df08f", "M7.6 20.4 H16.4 V22 H7.6 Z", 0.4)],
  anvil: [p("#8797b5", "M2.4 6.4 H20 C21.6 6.4 22.4 7.6 22.4 7.6 C21 11.4 16.6 12 15.4 12.6 V15.4 L18.8 18.2 V21 H5.6 V18.2 L9 15.4 V12.8 C5.4 12.6 2.4 10 2.4 6.4 Z", 1.8), p("#ff9b3a", "M12 4 L16 5.4 H10 Z", 0.2)],
  bag: [p("#9a5a2a", "M7 8 H17 C20.4 12 21.8 15.4 20.8 18.8 C20.2 20.8 18.6 21.6 16.4 21.6 H7.6 C5.4 21.6 3.8 20.8 3.2 18.8 C2.2 15.4 3.6 12 7 8 Z", 2.6), p("#c17a3e", "M7.4 2.6 L9.8 4.4 L12 2.4 L14.2 4.4 L16.6 2.6 L16.4 7.4 H7.6 Z", 0.8), p("#ffd257", "M6.4 6.8 H17.6 V9 H6.4 Z", 0.6), c("#ffd257", 12, 14.8, 2.8, 0.8)],
  shop: [p("#a5642f", "M3.6 9.6 H20.4 V21.4 H3.6 Z", 0.8), p("#3c2146", "M6 12.4 H12.4 V17.4 H6 Z", 0), p("#6d3d1d", "M14.6 12.4 H18.6 V21.4 H14.6 Z", 0.4), p("#e8475a", "M3.4 2.6 H20.6 L22.4 9.6 C22.4 12 18.6 12 18.4 10 C18 12.2 14 12.2 13.6 10 C13.2 12.2 10.8 12.2 10.4 10 C10 12.2 6 12.2 5.6 10 C5.4 12 1.6 12 1.6 9.6 Z", 0.8), p("#fff1e0", "M7 2.6 H10 L9 10.4 C8 12 6 11.6 5.6 10 Z", 0.5), p("#fff1e0", "M14 2.6 H17 L18.4 10 C18 11.6 16 12 15 10.4 Z", 0.5)],
  trophy: [st("#e0a02a", "M7 5 H3.4 C3.4 9.4 5 11.4 8 11.6 M17 5 H20.6 C20.6 9.4 19 11.4 16 11.6", 1.9, 0.6), p(GOLD, "M6.4 2.4 H17.6 V9.6 C17.6 13.8 15 15.6 12 15.6 C9 15.6 6.4 13.8 6.4 9.6 Z", 2), p("#d98a16", "M10.8 15 H13.2 V18.6 H10.8 Z", 0.4), p("#7a4320", "M7 18.2 H17 V21.6 H7 Z", 0.8)],
  crown: [p(GOLD, "M2.6 7.4 L7.4 11.6 L12 3.6 L16.6 11.6 L21.4 7.4 L19.4 19.6 H4.6 Z", 1.4), p("#d98a16", "M4.4 16.8 H19.6 L19.2 20 H4.8 Z", 0.6), c("#ff5a78", 12, 14, 1.6, 0.4), c("#5fd0ff", 7.4, 14.4, 1.2, 0.3), c("#5fd0ff", 16.6, 14.4, 1.2, 0.3), c("#ffe9a0", 12, 3.8, 1.4, 0.3)],
  skull: [p(BONE, "M12 2.4 C17.4 2.4 21 6.2 21 11 C21 14 19.6 15.8 17.8 16.8 V21 H6.2 V16.8 C4.4 15.8 3 14 3 11 C3 6.2 6.6 2.4 12 2.4 Z", 2.2), e(DARK, 8.2, 11.2, 2.4, 2.8, 0, 0), e(DARK, 15.8, 11.2, 2.4, 2.8, 0, 0), p(DARK, "M12 13.6 L13.6 16.4 H10.4 Z", 0), st(DARK, "M9.4 18.6 V21 M12 18.6 V21 M14.6 18.6 V21", 0.9, 0)],
  bolt: [p("#ffd23c", "M14.4 1.6 L4.4 13.4 H10.4 L8.4 22.4 L19.6 9.4 H13.2 Z", 1.2)],
  lock: [st(STEEL, "M7.8 11 V8 a4.2 4.2 0 0 1 8.4 0 V11", 2.6, 0.8), p("#d9a53a", "M4.4 10.4 H19.6 V21.4 H4.4 Z", 1.4), c(DARK, 12, 15, 1.7, 0), p(DARK, "M11.2 15 H12.8 V18.8 H11.2 Z", 0)],
  gear: [{ color: "#a9b7d6", bevel: 1.4, svg: `<g fill="#fff"><circle cx="12" cy="12" r="7.4"/>${Array.from({ length: 8 }, (_, i) => `<rect x="10" y="1.6" width="4" height="5" transform="rotate(${i * 45} 12 12)"/>`).join("")}</g>` }, c(DARK, 12, 12, 3.2, 0)],
  clock: [c("#e0a02a", 12, 12, 10, 1.4), c("#fff4d8", 12, 12, 7.6, 0), st("#4a2f6b", "M12 7 V12 L15.6 14", 1.8, 0)],
  check: [p("#5fdc6e", "M2.8 12.4 L6 9.2 L10 13.2 L18.6 4.4 L21.6 7.6 L10 19.4 Z", 1)],
  close: [p("#ff6b7d", "M4.4 7.4 L7.4 4.4 L12 9 L16.6 4.4 L19.6 7.4 L15 12 L19.6 16.6 L16.6 19.6 L12 15 L7.4 19.6 L4.4 16.6 L9 12 Z", 1)],
  quest: [p("#f1d9a4", "M5 3 H19 V21 H5 Z", 0.6), p("#d8b26c", "M3.4 2.2 H20.6 V5.2 H3.4 Z", 1), p("#d8b26c", "M3.4 18.8 H20.6 V21.8 H3.4 Z", 1), st("#8a5a2c", "M8 9 H16 M8 12 H16 M8 15 H13", 1.2, 0)],
  map: [p("#e9d19a", "M2.4 5 L8.6 2.6 L15.4 5 L21.6 2.6 V19 L15.4 21.4 L8.6 19 L2.4 21.4 Z", 0.6), p("#7ccf7a", "M8.6 2.6 L15.4 5 V21.4 L8.6 19 Z", 0.3), st(RED, "M5 15 L9 11 L12.4 14 L17 8.4", 1.5, 0), c(RED, 18, 7.4, 1.8, 0.5)],
  sound: [p("#cfd9f0", "M2.6 8.4 H7 L13 3 V21 L7 15.6 H2.6 Z", 1), st("#8fd0ff", "M15.8 8.4 C17.6 10.4 17.6 13.6 15.8 15.6 M18.4 5.6 C22 9.4 22 14.6 18.4 18.4", 1.8, 0.4)],
  music: [st("#ffb6f0", "M8.6 17.6 V5.4 L19 3 V15.2", 2.2, 0.6), e("#ff7fdc", 6.4, 18, 3.2, 2.5, -12, 0.8), e("#ff7fdc", 16.8, 15.8, 3.2, 2.5, -12, 0.8)],
  plus: [p("#8df08f", "M9.6 3.4 H14.4 V9.6 H20.6 V14.4 H14.4 V20.6 H9.6 V14.4 H3.4 V9.6 H9.6 Z", 1)],
  swap: [p("#8fd0ff", "M2.6 8 L8.6 2.8 V6 H21 V10 H8.6 V13.2 Z", 0.8), p("#ffc766", "M21.4 16 L15.4 10.8 V14 H3 V18 H15.4 V21.2 Z", 0.8)],
  nature: [p("#4cc45f", "M3.4 20.6 C1.4 9 8 3 21 2.8 C21.4 14 15.6 21.6 5.6 19.4 Z", 2), st("#d5ffb8", "M4.4 20.4 C7.6 14.6 11.4 10.8 17 7", 1.3, 0)],
  feu: [p("#ff5a2e", "M12.6 1.4 C13.6 6 19.6 8.4 19.6 14.6 C19.6 19 16.2 22 12 22 C7.8 22 4.4 19 4.4 14.8 C4.4 11.8 6 9.8 7.6 8 C7.8 10 8.6 11 9.6 11.4 C9 7.4 10.4 3.8 12.6 1.4 Z", 1.6), p("#ffd35c", "M12.4 11 C13 13.4 16 14.4 16 17.2 C16 19.6 14.2 21 12 21 C9.8 21 8 19.6 8 17.4 C8 15.6 9.2 14.6 10 13.6 C10.4 14.6 11 15 11.6 15 C11.2 13.6 11.6 12 12.4 11 Z", 0.8)],
  givre: [st("#7fdcff", "M12 2.4 V21.6 M3.7 7.2 L20.3 16.8 M20.3 7.2 L3.7 16.8", 2.4, 0.6), st("#e6fbff", "M9.4 4.2 L12 6.6 L14.6 4.2 M9.4 19.8 L12 17.4 L14.6 19.8 M4 11 L7.4 10 L6.6 6.6 M20 11 L16.6 10 L17.4 6.6 M4 13 L7.4 14 L6.6 17.4 M20 13 L16.6 14 L17.4 17.4", 1.4, 0)],
  foudre: [p("#ffd23c", "M14.4 1.6 L4.4 13.4 H10.4 L8.4 22.4 L19.6 9.4 H13.2 Z", 1.2)],
  lumiere: [{ color: "#ffc93c", bevel: 0.8, svg: `<g fill="#fff">${Array.from({ length: 8 }, (_, i) => `<path d="M12 0.8 L14 6 H10 Z" transform="rotate(${i * 45} 12 12)"/>`).join("")}</g>` }, c("#fff0a0", 12, 12, 5.4, 2)],
  ombre: [p("#9a62f2", "M15.6 2.4 C8.6 2 3 6.6 3 12.4 C3 18.4 8 22 13.4 21.6 C17 21.4 20 19.4 21.4 16.4 C15.4 18.4 10.6 14.8 10.6 9.8 C10.6 6.6 12.6 3.8 15.6 2.4 Z", 1.8), p("#f0dcff", "M18 5 L18.8 7.2 L21 8 L18.8 8.8 L18 11 L17.2 8.8 L15 8 L17.2 7.2 Z", 0)],
  wind: [st("#a8f0e0", "M2.6 8 H13.6 C17.4 8 17 3 13.6 3.8 M2.6 12 H18.4 C22.4 12 22 17.4 18.4 16.6 M2.6 16 H11.6 C15 16 14.6 21 11.4 20.2", 2, 0.6)],
  banner: [st(WOOD, "M5 2.6 V21.8", 2, 0.6), p("#f0556b", "M6 3.6 H20.4 L17 8.6 L20.4 13.6 H6 Z", 1.2), p("#ffd257", "M10.6 5.8 L11.6 7.8 L13.8 8 L12.2 9.5 L12.6 11.6 L10.6 10.5 L8.6 11.6 L9 9.5 L7.4 8 L9.6 7.8 Z", 0.3)],
};

/** Reliques : les pièces de base, retaillées dans des matières impossibles. */
const recast = (name, colors) => ICONS[name].map((l, i) => ({ ...l, color: colors[i % colors.length] }));
const spark = (color) => p(color, "M19 1 L20 4.2 L23.2 5.2 L20 6.2 L19 9.4 L18 6.2 L14.8 5.2 L18 4.2 Z", 0);
Object.assign(ICONS, {
  "relic-orage": [...recast("horseshoe", ["#3b7bff", "#bff3ff", "#bff3ff", "#ffffff"]), p("#ffe14a", "M13.4 6.6 L8.4 13 H11.4 L10.2 18.6 L16 11.4 H12.6 Z", 0.8)],
  "relic-meteore": [...recast("horseshoe", ["#d2341f", "#ffb14a", "#ffb14a", "#fff0a8"]), c("#ff7a22", 12, 13, 3.6, 1.4), c("#fff3b0", 11.4, 12.4, 1.4, 0)],
  "relic-phenix": [...recast("saddle", ["#ff7a22", "#ffe27a", "#c81f2e", "#fff0a8", "#ffc93c"]), spark("#fff3b0")],
  "relic-aurore": [...recast("saddle", ["#35d6c0", "#d9b8ff", "#5a7bff", "#eafff8", "#b9fff0"]), spark("#ffffff")],
  "relic-temps": [...recast("bridle", ["#4a62d8", "#7fa0ff", "#7fa0ff", "#fff0a8", "#fff0a8", "#fff0a8"]), c("#fff4d8", 12, 12, 4, 0.8), st("#4a2f6b", "M12 9.6 V12 L13.8 13", 1.2, 0)],
  "relic-neant": [...recast("bridle", ["#2a1440", "#5a2a86", "#5a2a86", "#ff3f6a", "#ff3f6a", "#ff3f6a"]), c("#0a0412", 12, 12.4, 3.6, 0), st("#ff5a86", "M12 12.4 m-3.8 0 a3.8 3.8 0 1 0 7.6 0 a3.8 3.8 0 1 0 -7.6 0", 1, 0)],
  "relic-singularite": [...recast("amulet", ["#8a5bff", "#5a34c8", "#07030f", "#ffffff"]), st("#ffb3f2", "M5.6 17.4 C8 20.6 16 20 18.6 14.6", 1.3, 0), spark("#dcc6ff")],
  "relic-genese": [...recast("amulet", ["#ffe9a0", "#ffffff", "#ff8fd0", "#9ff5ff"]), p("#a7ffd8", "M12 13 L14.8 16.2 L12 19.6 Z", 0), spark("#ffffff")],
});

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function toneOf(base, v) {
  const q = Math.round(v * 6) / 6;
  const dark = lerp(base, [38, 16, 74], 0.72);
  const light = lerp(base, [255, 250, 226], 0.72);
  return q < 0.5 ? lerp(base, dark, (0.5 - q) * 1.7) : lerp(base, light, (q - 0.5) * 1.5);
}

async function renderIcon(layers) {
  const color = new Float32Array(N * N * 3);
  const owner = new Int8Array(N * N).fill(-1);
  for (let l = 0; l < layers.length; l++) {
    const { svg, bevel } = layers[l];
    const base = hex(layers[l].color);
    const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="0 0 ${S} ${S}">${svg}</svg>`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N && data[(y * N + x) * 4 + 3] > 127;
    // Distance au bord (chanfrein deux passes) → hauteur → éclairage venant du haut à gauche.
    const d = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d[y * N + x] = inside(x, y) ? 1e4 : 0;
    const relax = (i, j, w) => { if (d[j] + w < d[i]) d[i] = d[j] + w; };
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; relax(i, i - 1, 1); relax(i, i - N, 1); relax(i, i - N - 1, 1.41); relax(i, i - N + 1, 1.41); }
    for (let y = N - 2; y > 0; y--) for (let x = N - 2; x > 0; x--) { const i = y * N + x; relax(i, i + 1, 1); relax(i, i + N, 1); relax(i, i + N + 1, 1.41); relax(i, i + N - 1, 1.41); }
    const R = Math.max(0.01, bevel * K);
    const height = (i) => { const t = Math.min(1, d[i] / R); return Math.sin((t * Math.PI) / 2) * R; };
    for (let y = 1; y < N - 1; y++)
      for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        if (!inside(x, y)) continue;
        let v = 0.5;
        if (bevel > 0) {
          const gx = height(i + 1) - height(i - 1);
          const gy = height(i + N) - height(i - N);
          v = 0.56 + (gx * 0.6 + gy * 0.85) * 0.3 + (0.5 - y / N) * 0.24;
        }
        const t = toneOf(base, Math.max(0, Math.min(1, v)));
        color.set(t, i * 3);
        owner[i] = l;
      }
  }
  const px = Buffer.alloc(S * S * 4);
  const top = new Int8Array(S * S).fill(-1);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const votes = new Map();
      for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const o = owner[(y * K + j) * N + x * K + i]; votes.set(o, (votes.get(o) ?? 0) + 1); }
      const empty = votes.get(-1) ?? 0;
      if (empty > K * K * 0.52) continue;
      votes.delete(-1);
      const best = [...votes].sort((a, b) => b[1] - a[1])[0][0];
      const sum = [0, 0, 0];
      let n = 0;
      for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const q = (y * K + j) * N + x * K + i; if (owner[q] === best) { for (let k = 0; k < 3; k++) sum[k] += color[q * 3 + k]; n++; } }
      top[y * S + x] = best;
      px.set([...sum.map((v) => Math.round(v / n)), 255], (y * S + x) * 4);
    }
  // Séparation des matières puis contour sombre extérieur.
  for (let y = 0; y < S - 1; y++)
    for (let x = 0; x < S - 1; x++) {
      const a = top[y * S + x];
      if (a < 0) continue;
      const r = top[y * S + x + 1];
      const b = top[(y + 1) * S + x];
      if ((r >= 0 && r !== a && layers[a].bevel > 0) || (b >= 0 && b !== a && layers[a].bevel > 0)) for (let k = 0; k < 3; k++) px[(y * S + x) * 4 + k] *= 0.74;
    }
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      if (top[y * S + x] >= 0) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < S && Y < S && top[Y * S + X] >= 0; });
      if (near) px.set([24, 13, 48, 255], (y * S + x) * 4);
    }
  return px;
}

/* ------------------------------------------------------------- Cadres */
const CORNER = [4, 2, 1, 1];

/** Peint un cadre concentrique ; `rings` va de l'extérieur vers l'intérieur : [haut, côté, bas]. */
async function frame(name, size, rings, fill, extra) {
  const inside = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return false;
    const cx = Math.min(x, size - 1 - x);
    const cy = Math.min(y, size - 1 - y);
    return cy >= CORNER.length || cx >= CORNER[cy];
  };
  const depth = new Int16Array(size * size).fill(-1);
  let edge = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) { depth[y * size + x] = 0; edge.push([x, y]); }
  for (let d = 1; edge.length; d++) {
    const next = [];
    for (const [x, y] of edge) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (inside(X, Y) && depth[Y * size + X] < 0) { depth[Y * size + X] = d; next.push([X, Y]); } }
    edge = next;
  }
  const buf = Buffer.alloc(size * size * 4);
  const put = (x, y, col, a = 255) => { if (x >= 0 && y >= 0 && x < size && y < size) buf.set([...hex(col), a], (y * size + x) * 4); };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = depth[y * size + x];
      if (d < 0) continue;
      if (d < rings.length) {
        const [top, side, bottom] = rings[d];
        const dy = Math.min(y, size - 1 - y);
        const dx = Math.min(x, size - 1 - x);
        put(x, y, dy <= dx ? (y < size / 2 ? top : bottom) : side);
      } else put(x, y, typeof fill === "function" ? fill(x, y, d) : fill[0], typeof fill === "function" ? 255 : fill[1]);
    }
  extra?.(put, size);
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } }).resize(size * 2, size * 2, { kernel: "nearest" }).png({ compressionLevel: 9 }).toFile(`${OUT}/${name}.png`);
}

/** Clous dorés aux quatre coins d'un panneau. */
const studs = (a, b, c0) => (put, s) => {
  const art = [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1], [0, 0], [2, 2], [0, 2], [2, 0]];
  for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]])
    for (const [i, j] of art) {
      const x = 4 + i, y = 4 + j;
      const col = i + j < 2 ? a : i + j === 2 ? b : c0;
      put(fx ? s - 1 - (4 + 2 - i) : x, fy ? s - 1 - (4 + 2 - j) : y, col);
    }
};

const button = (name, light, main, deep) =>
  frame(name, 24, [["#170c30", "#170c30", "#170c30"], [light, main, deep]], (x, y) => (y >= 24 - 5 ? deep : y < 4 ? light : main));

await mkdir(OUT, { recursive: true });
const names = Object.keys(ICONS);
const COLS = 10;
const comps = [];
for (let i = 0; i < names.length; i++) comps.push({ input: await renderIcon(ICONS[names[i]]), raw: { width: S, height: S, channels: 4 }, left: (i % COLS) * S, top: Math.floor(i / COLS) * S });
const rows = Math.ceil(names.length / COLS);
await sharp({ create: { width: COLS * S, height: rows * S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comps).png({ compressionLevel: 9 }).toFile(`${OUT}/icons.png`);

await frame("panel", 36, [["#120a28"], ["#8f7be0", "#6a58bd", "#4a3b92"], ["#54459f", "#4a3c90", "#3b2f78"], ["#1a1238"]].map((r) => (r.length === 1 ? [r[0], r[0], r[0]] : r)), ["#211a4a", 244], studs("#fff0b0", "#f7b733", "#a8620f"));
await frame("panel-gold", 36, [["#1f0f1c", "#1f0f1c", "#1f0f1c"], ["#ffeaa0", "#f0ac35", "#a8620f"], ["#c98320", "#b57218", "#8a5210"], ["#241540", "#241540", "#241540"]], ["#2a2058", 248], studs("#ffffff", "#8fe6ff", "#2f7fd6"));
await frame("slot", 24, [["#0d0820", "#0d0820", "#5a4aa6"], ["#0d0820", "#150e30", "#2f2664"]], ["#17102f", 225]);
await frame("tab", 24, [["#120a28", "#120a28", "#120a28"], ["#6f5dc4", "#5445a0", "#3a2f78"]], ["#30276a", 235]);
await button("btn-gold", "#ffe48a", "#f7b02e", "#b9660e");
await button("btn-violet", "#c49bff", "#8450e6", "#4d2799");
await button("btn-green", "#a6f29a", "#45bd58", "#1f7a3e");
await button("btn-red", "#ffa3a8", "#e4485c", "#931f3d");
await button("btn-blue", "#a4dbff", "#3f8ef0", "#1f4fa8");
await button("btn-dark", "#7264b8", "#463a86", "#2a2158");
for (const [rarity, light, main, deep, inner] of [
  ["commun", "#dfe8f6", "#8fa3bf", "#4b5d7a", "#232c44"], ["rare", "#b5e0ff", "#3f9cf5", "#1a4f9e", "#152a54"], ["epique", "#e6c6ff", "#a659f7", "#552099", "#2b1656"],
  ["legendaire", "#fff2b0", "#ffb52e", "#a25a08", "#4a2a10"], ["mythique", "#ffc9cf", "#ff4668", "#9c123c", "#4a0f2c"], ["secret", "#ffffff", "#54f0d8", "#4a4fe0", "#16204e"],
])
  await frame(`card-${rarity}`, 36, [["#0f0822", "#0f0822", "#0f0822"], [light, main, deep], [main, deep, deep], ["#120a26", "#120a26", "#120a26"]], [inner, 250], ["legendaire", "mythique", "secret"].includes(rarity) ? studs("#ffffff", light, main) : undefined);

await writeFile("src/components/ui/icons.generated.ts", `// Fichier généré par scripts/art/build-ui.mjs — ne pas modifier à la main.\nexport const ICONS = ${JSON.stringify(names)} as const;\nexport type IconName = (typeof ICONS)[number];\nexport const ICON_COLS = ${COLS};\nexport const ICON_ROWS = ${rows};\n`);
console.log(names.length, "icones");
