/**
 * Sanctuaire d'invocation : portail de pierre animé, montée en puissance selon la
 * rareté, puis révélations. Légendaire, Mythique et Secret ont leur propre prélude.
 * Dans le monde de Noël, une boîte cadeau en forme de cheval remplace le portail
 * et un cheval XMAS se révèle entre guirlandes lumineuses et sapins enneigés.
 */
import { asset } from "../assets";
import { audio } from "../audio";
import { drawShadow, loadBackdrop } from "../battle/renderer";
import { watchView, type Backdrop, type View } from "../view";
import { ELEMENT, RARITY, rarityIndex, type Rarity, type Rgb } from "../data/core";
import { HORSE } from "../data/horses";
import { FxWorld, blend, css, glowSprite, pickOne, rnd } from "../fx/fx-world";
import type { SummonResult } from "../logic/snapshot";
import { drawFrame, drawTinted, frameAt, loadClip, peekClip, type AnimName } from "../sprites/bank";

export type SummonMode = "idle" | "charge" | "prelude" | "show" | "summary";

/** Éléments détourés du paysage de révélation XMAS fourni par l'éleveur. */
type XmasArt = {
  fond: HTMLImageElement;
  garland: HTMLImageElement;
  trees: HTMLImageElement[];
};

const IDLE: Rgb = [126, 92, 255];
const CX = 240;
const CY = 112;
const R_OUT = 74;
const R_IN = 57;
/** Hauteur du sol pendant une révélation : laisse la place au nom du cheval. */
const FEET = 412;
const RAINBOW: readonly Rgb[] = [[255, 110, 110], [255, 190, 90], [250, 250, 130], [120, 250, 170], [110, 210, 255], [160, 140, 255], [255, 140, 230]];
const PRELUDE: Record<Rarity, number> = { commun: 0.55, rare: 0.55, epique: 0.75, legendaire: 1.7, mythique: 2.3, secret: 3.7, xmas: 3.4 };
const XMAS_BULBS: readonly Rgb[] = [[255, 68, 85], [255, 209, 102], [110, 255, 150], [96, 180, 255], [255, 150, 214]];

/** Constellation du premier cheval, tracée étoile après étoile pour les Secrets. */
const STARS: readonly (readonly [number, number])[] = [[186, 78], [177, 42], [161, 24], [148, 38], [127, 56], [107, 76], [85, 78], [62, 71], [46, 80], [27, 106], [18, 158], [60, 112], [41, 142], [42, 186], [74, 116], [64, 143], [76, 181], [96, 127], [121, 124], [121, 151], [125, 188], [139, 124], [136, 150], [141, 184], [151, 100], [152, 68], [170, 76]];
const LINKS: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [7, 11], [11, 12], [12, 13], [11, 14], [14, 15], [15, 16], [14, 17], [17, 18], [18, 19], [19, 20], [18, 21], [21, 22], [22, 23], [21, 24], [24, 25], [25, 26], [26, 0], [25, 3]];

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function hueDeg(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  let h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

function saturation01(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const d = (max - Math.min(r, g, b)) / 255;
  if (!d) return 0;
  const l = (max + Math.min(r, g, b)) / 510;
  return d / (1 - Math.abs(2 * l - 1));
}

function rgbFromHsl(h: number, s01: number, l01: number): Rgb {
  const c = (1 - Math.abs(2 * l01 - 1)) * s01;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l01 - c / 2;
  const seg = Math.floor(h / 60) % 6;
  const rgb = seg === 0 ? [c, x, 0] : seg === 1 ? [x, c, 0] : seg === 2 ? [0, c, x] : seg === 3 ? [0, x, c] : seg === 4 ? [x, 0, c] : [c, 0, x];
  return [Math.round((rgb[0] + m) * 255), Math.round((rgb[1] + m) * 255), Math.round((rgb[2] + m) * 255)];
}

/** Arche de pierre gravée ; les runes sont rendues à part pour être teintées. */
function buildArch(): { stone: HTMLCanvasElement; runes: HTMLCanvasElement } {
  const make = () => Object.assign(document.createElement("canvas"), { width: 480, height: 270 });
  const stone = make();
  const runes = make();
  const g = stone.getContext("2d")!;
  const r = runes.getContext("2d")!;
  const ramp: readonly Rgb[] = [[34, 26, 66], [54, 44, 96], [80, 70, 130], [112, 102, 164], [150, 142, 198], [198, 192, 232]];
  const px = (x: number, y: number, v: number) => {
    const i = Math.max(0, Math.min(ramp.length - 1, Math.round(v * (ramp.length - 1) + (((x + y) & 1) - 0.5) * 0.35)));
    g.fillStyle = css(ramp[i]);
    g.fillRect(x, y, 1, 1);
  };
  // Marches.
  for (let s = 0; s < 4; s++) {
    const w = 78 + s * 20;
    const y0 = 184 + s * 11;
    for (let y = 0; y < 11; y++)
      for (let x = -w; x <= w; x++) {
        const joint = (x + s * 13 + 400) % 26 === 0;
        px(CX + x, y0 + y, y < 3 ? 0.86 - s * 0.05 : (joint ? 0.12 : 0.42 - y * 0.02) + hash(x, y0 + y) * 0.1);
      }
  }
  // Anneau en voussoirs.
  const blocks = 20;
  for (let y = CY - R_OUT - 3; y <= CY + R_OUT + 3; y++)
    for (let x = CX - R_OUT - 3; x <= CX + R_OUT + 3; x++) {
      const d = Math.hypot(x - CX, y - CY);
      if (d < R_IN || d > R_OUT) continue;
      const a = Math.atan2(y - CY, x - CX);
      const f = ((a / (Math.PI * 2)) * blocks + blocks + 0.5) % 1;
      const edge = Math.min(d - R_IN, R_OUT - d);
      const joint = f < 0.045 || f > 0.955;
      const lit = Math.cos(a + 2.2) * (d > (R_IN + R_OUT) / 2 ? 0.26 : -0.2);
      px(x, y, joint || edge < 1 ? 0.04 : 0.5 + lit + hash(x, y) * 0.12 - (edge < 2.4 ? 0.18 : 0));
    }
  const glyphs = [0b010111010101101, 0b111100111001111, 0b101010101010101, 0b110101110100100, 0b011110011101110];
  for (let b = 0; b < blocks; b++) {
    const a = (b / blocks) * Math.PI * 2;
    const x = Math.round(CX + Math.cos(a) * (R_IN + R_OUT) * 0.5) - 1;
    const y = Math.round(CY + Math.sin(a) * (R_IN + R_OUT) * 0.5) - 2;
    r.fillStyle = "#fff";
    for (let i = 0; i < 15; i++) if ((glyphs[b % glyphs.length] >> i) & 1) r.fillRect(x + (i % 3), y + Math.floor(i / 3), 1, 1);
  }
  // Colonnes.
  for (const cx of [84, 396])
    for (let y = 104; y < 222; y++) {
      const cap = y < 114 || y > 210;
      const w = cap ? 15 : 10;
      for (let x = -w; x <= w; x++) px(cx + x, y, (Math.abs(x) === w || y === 104 || y === 113 || y === 210 ? 0.08 : 0.62 - ((x + w) / (2 * w)) * 0.46 + ((x + 40) % 5 === 0 && !cap ? -0.12 : 0)) + hash(x + cx, y) * 0.08);
    }
  return { stone, runes };
}

export class SummonScene {
  readonly fx = new FxWorld();
  mode: SummonMode = "idle";
  index = -1;
  results: SummonResult[] = [];
  private readonly ctx: CanvasRenderingContext2D;
  private readonly low = Object.assign(document.createElement("canvas"), { width: 480, height: 270 });
  private readonly swirl = Object.assign(document.createElement("canvas"), { width: R_IN * 2, height: R_IN * 2 });
  private readonly swirlData: ImageData;
  private readonly polar: Float32Array;
  private readonly arch = buildArch();
  private backdrop: Backdrop | null = null;
  private view: View | null = null;
  private world = "";
  /** Mode événement : la boîte cadeau de Noël remplace l'arche de pierre. */
  private noel = false;
  private giftSprite: HTMLImageElement | null = null;
  private giftSpriteFailed = false;
  private giftTint: HTMLCanvasElement | null = null;
  private giftTintBase: Uint8ClampedArray | null = null;
  private giftTintKey = "";
  private xmasArt: XmasArt | null = null;
  private xmasArtFailed = false;
  private idle: Rgb = IDLE;
  /** Marges du calque basse définition, pour les écrans très hauts ou très larges. */
  private px = 0;
  private py = 0;
  private clock = 0;
  private t = 0;
  private spin = 0;
  private color: Rgb = IDLE;
  private goal: Rgb = IDLE;
  private step = 0;
  private cracks: [number, number][][] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: { onMode: (mode: SummonMode, index: number) => void },
  ) {
    this.ctx = canvas.getContext("2d")!;
    const n = R_IN * 2;
    this.swirlData = new ImageData(n, n);
    this.polar = new Float32Array(n * n * 2);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = x - R_IN + 0.5;
        const dy = y - R_IN + 0.5;
        this.polar[(y * n + x) * 2] = Math.hypot(dx, dy) / R_IN;
        this.polar[(y * n + x) * 2 + 1] = Math.atan2(dy, dx);
      }
    this.setWorld(null);
  }

  /** Suit la taille de l'écran ; à libérer au démontage. */
  watch(): () => void {
    return watchView(this.canvas, { portraitWidth: 430, inset: ({ portrait, ch }) => (portrait ? ch * 0.2 : 0) }, (v) => {
      this.view = v;
      this.px = Math.ceil(Math.max(0, -v.x) / 2) + 6;
      this.py = Math.ceil(Math.max(0, -v.y, v.y + v.h - 540) / 2) + 6;
      this.low.width = 480 + this.px * 2;
      this.low.height = 270 + this.py * 2;
    });
  }

  /** Le sanctuaire prend le décor et la couleur du monde choisi. */
  setWorld(world: { background: string; accent: string } | null): void {
    const name = world?.background ?? "celestial";
    this.idle = world ? ([1, 3, 5].map((i) => parseInt(world.accent.slice(i, i + 2), 16)) as unknown as Rgb) : IDLE;
    if (this.mode === "idle") this.goal = this.idle;
    if (name === this.world) return;
    this.world = name;
    void loadBackdrop(name).then((b) => name === this.world && (this.backdrop = b)).catch(() => undefined);
  }

  /** Bascule entre l'arche de pierre et la boîte cadeau de Noël. */
  setNoel(on: boolean): void {
    this.noel = on;
    if (on) {
      this.ensureGiftSprite();
      this.ensureXmasArt();
    }
    if (this.mode === "idle") this.goal = this.idle;
  }

  /** Sprite du cadeau-cheval de Noël, chargé une seule fois puis réutilisé. */
  private ensureGiftSprite(): HTMLImageElement | null {
    if (this.giftSpriteFailed) return null;
    if (!this.giftSprite) {
      const img = new Image();
      img.onerror = () => {
        this.giftSpriteFailed = true;
      };
      img.src = asset("/decor/cadeau-cheval-noel.png");
      this.giftSprite = img;
    }
    return this.giftSprite.complete && this.giftSprite.naturalWidth > 0 ? this.giftSprite : null;
  }

  /**
   * Le même sprite, reteinté dans la couleur de rareté en cours : la teinte du
   * cadeau change vraiment pendant le défilement, en gardant ses ombres, son ruban
   * clair, ses blancs et le fer doré. Recalcul seulement quand la couleur bouge.
   */
  private giftSpriteTinted(sprite: HTMLImageElement): HTMLCanvasElement | null {
    try {
      if (!this.giftTint || !this.giftTintBase) {
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = Math.round((256 * sprite.naturalHeight) / sprite.naturalWidth);
        const g = c.getContext("2d")!;
        g.imageSmoothingEnabled = false;
        g.drawImage(sprite, 0, 0, c.width, c.height);
        this.giftTintBase = new Uint8ClampedArray(g.getImageData(0, 0, c.width, c.height).data);
        this.giftTint = c;
        this.giftTintKey = "";
      }
      const key = this.color.map((v) => Math.round(v)).join(",");
      if (key === this.giftTintKey) return this.giftTint;
      const c = this.giftTint;
      const g = c.getContext("2d")!;
      const img = g.createImageData(c.width, c.height);
      img.data.set(this.giftTintBase);
      const d = img.data;
      const hue = hueDeg(this.color[0], this.color[1], this.color[2]);
      const satScale = 0.45 + 0.55 * saturation01(this.color[0], this.color[1], this.color[2]);
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const r = d[i];
        const gr = d[i + 1];
        const b = d[i + 2];
        // Le fer à cheval doré garde sa couleur dans toutes les raretés.
        if (r > 175 && gr > 125 && b < 120 && r > gr && gr > b) continue;
        const max = Math.max(r, gr, b);
        const min = Math.min(r, gr, b);
        if (max - min < 16) continue; // noirs, blancs et gris intacts
        const ns = Math.min(1, saturation01(r, gr, b) * satScale);
        const [nr, ng, nb] = rgbFromHsl(hue, ns, (max + min) / 510);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
      g.putImageData(img, 0, 0);
      this.giftTintKey = key;
      return c;
    } catch {
      return null;
    }
  }

  /** Éléments du paysage de révélation XMAS, chargés une seule fois. */
  private ensureXmasArt(): XmasArt | null {
    if (this.xmasArtFailed) return null;
    if (!this.xmasArt) {
      const load = (src: string) => {
        const img = new Image();
        img.onerror = () => {
          this.xmasArtFailed = true;
        };
        img.src = asset(src);
        return img;
      };
      this.xmasArt = {
        fond: load("/decor/noel-revelation-fond.png"),
        garland: load("/decor/noel-revelation-guirlande.png"),
        trees: [
          load("/decor/noel-revelation-sapins-gauche.png"),
          load("/decor/noel-revelation-sapins-droite.png"),
        ],
      };
    }
    const all = [this.xmasArt.fond, this.xmasArt.garland, ...this.xmasArt.trees];
    return all.every((i) => i.complete && i.naturalWidth > 0) ? this.xmasArt : null;
  }

  private setMode(mode: SummonMode): void {
    this.mode = mode;
    this.t = 0;
    this.events.onMode(mode, this.index);
  }

  private get best(): Rarity {
    return this.results.reduce<Rarity>((b, r) => (rarityIndex(r.rarity) > rarityIndex(b) ? r.rarity : b), "commun");
  }

  start(results: SummonResult[]): void {
    this.results = results;
    this.index = -1;
    this.step = 0;
    this.goal = RARITY.commun.rgb;
    for (const r of results) for (const anim of ["idle", "run", "cast"] as const) void loadClip("horse", r.horse, 0, anim, true);
    audio.play("riser");
    this.setMode("charge");
  }

  /** Passe à la révélation suivante, ou au bilan. */
  next(): void {
    if (this.mode === "charge" || this.mode === "summary") return;
    this.index += 1;
    this.fx.tint = null;
    if (this.index >= this.results.length) return this.finish();
    this.beginPrelude();
  }

  /** Saute aux révélations exceptionnelles restantes, sinon au bilan. */
  skip(): void {
    const from = this.mode === "prelude" || this.mode === "show" ? this.index + 1 : 0;
    const rare = this.results.findIndex((r, i) => i >= from && rarityIndex(r.rarity) >= rarityIndex("legendaire"));
    if (rare < 0) return this.finish();
    this.index = rare;
    this.beginPrelude();
  }

  private finish(): void {
    this.index = this.results.length;
    this.goal = RARITY[this.best].rgb;
    audio.play("confirm");
    this.setMode("summary");
  }

  reset(): void {
    this.results = [];
    this.index = -1;
    this.goal = this.idle;
    this.setMode("idle");
  }

  private beginPrelude(): void {
    const { rarity } = this.results[this.index];
    this.goal = RARITY[rarity].rgb;
    if (rarity === "legendaire") audio.play("charge");
    if (rarity === "mythique") {
      audio.play("charge");
      this.cracks = Array.from({ length: 15 }, (_, i) => {
        let a = (i / 15) * Math.PI * 2 + rnd(-0.2, 0.2);
        let x = 240;
        let y = 135;
        const line: [number, number][] = [[x, y]];
        for (let s = 0; s < 9; s++) {
          a += rnd(-0.55, 0.55);
          x += Math.cos(a) * rnd(20, 42);
          y += Math.sin(a) * rnd(14, 30);
          line.push([x, y]);
        }
        return line;
      });
    }
    if (rarity === "secret") audio.play("secret");
    this.setMode("prelude");
  }

  private reveal(): void {
    const { rarity } = this.results[this.index];
    const { fx } = this;
    const c = RARITY[rarity].rgb;
    const light: Rgb = [255, 255, 255];
    const grand = rarityIndex(rarity) >= 3;
    fx.setFlash(grand ? light : blend(c, light, 0.6), grand ? 1 : 0.7, grand ? 1.3 : 2.4);
    fx.ring(480, FEET - 10, 20, grand ? 900 : 460, c, { width: grand ? 18 : 10, dur: grand ? 1.1 : 0.7, back: false });
    fx.shake = [3, 5, 9, 18, 24, 28][rarityIndex(rarity)];
    const colors: readonly Rgb[] = rarity === "secret" ? RAINBOW : [c, blend(c, light, 0.6)];
    fx.burst(480, 330, [18, 28, 46, 90, 130, 170][rarityIndex(rarity)], colors, { speed: grand ? 760 : 420, gravity: grand ? 120 : 260, life: grand ? 1.5 : 0.9, size: 8, shape: grand ? "star" : "px" });
    if (rarity === "legendaire") for (const x of [180, 330, 640, 790]) fx.bolt(x, -20, x + rnd(-40, 40), 450, [255, 214, 96], { width: 9, dur: 0.5, delay: rnd(0, 0.2) });
    if (rarity === "mythique") fx.burst(480, 300, 60, [[255, 90, 120], [120, 20, 60], [255, 200, 210]], { speed: 900, size: 16, gravity: 700, glow: false, life: 1.2 });
    audio.play(rarity === "secret" ? "legend" : grand ? "legend" : rarity === "epique" ? "epic" : "reveal");
    if (rarityIndex(rarity) >= 2) audio.play("neigh");
    this.setMode("show");
  }

  /* --------------------------------------------------------------- Boucle */
  tick(dt: number): void {
    const { fx } = this;
    this.clock += dt;
    this.t += dt;
    // Monde de Noël : la couleur du cadeau s'installe plus vite, mais chaque
    // couleur reste affichée plus longtemps (voir le pas de charge plus bas).
    const k = Math.min(1, dt * (this.noel ? 9 : 4));
    const rainbowRate = this.noel ? 5 : 9;
    const target = this.goal === RARITY.secret.rgb ? RAINBOW[Math.floor(this.clock * rainbowRate) % RAINBOW.length] : this.goal;
    this.color = blend(this.color, target, k);
    const power = this.mode === "charge" ? 1 + this.t * 2.4 : this.mode === "idle" ? 0.55 : 1.4;
    this.spin += dt * power;
    // Centre des particules : le cœur du portail, ou le milieu de la boîte cadeau.
    const cy = this.noel ? 302 : 224;

    if (this.mode === "charge") {
      const top = rarityIndex(this.best);
      const pace = this.noel ? 0.7 : 0.46;
      const at = 0.9 + this.step * pace;
      if (this.step < top && this.t > at) {
        this.step += 1;
        const c = RARITY[(["commun", "rare", "epique", "legendaire", "mythique", "secret", "xmas"] as const)[this.step]].rgb;
        this.goal = c;
        fx.ring(480, cy, 60, 520, c, { width: 9, flat: 1, dur: 0.6, back: false });
        fx.shake = 5 + this.step * 3;
        audio.play(this.step >= 3 ? "epic" : "reveal");
      }
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * 6.28;
        const r = rnd(260, 520);
        fx.spawn({ x: 480 + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.7, life: 0.95, size: rnd(3, 8), color: this.color, to: [255, 255, 255], pull: { x: 480, y: cy, force: 1500, swirl: 700 }, drag: 0.8 });
      }
      fx.shake = Math.max(fx.shake, Math.min(5, this.t * 1.6));
      if (this.t > 1.35 + top * pace) {
        fx.setFlash([255, 255, 255], 1, 2);
        this.index = 0;
        this.beginPrelude();
      }
    } else if (this.mode === "prelude") {
      const { rarity } = this.results[this.index];
      if (rarity === "legendaire" && Math.random() < dt * 9) fx.bolt(rnd(60, 900), -20, rnd(200, 760), 470, [255, 206, 90], { width: 6 });
      if (rarity === "mythique") fx.shake = Math.max(fx.shake, 2 + this.t * 4);
      if (rarity === "xmas" && Math.random() < dt * 26) fx.spawn({ x: rnd(0, 960), y: -10, vy: rnd(60, 140), life: rnd(2, 4), size: rnd(3, 6), shrink: false, color: pickOne([[255, 255, 255], [220, 238, 255]] as Rgb[]), shape: "leaf", sway: 50 });
      if (this.t >= PRELUDE[rarity]) this.reveal();
    } else if (this.mode === "show") {
      const { rarity } = this.results[this.index];
      const i = rarityIndex(rarity);
      const colors = rarity === "secret" ? RAINBOW : [RARITY[rarity].rgb, [255, 255, 255] as Rgb];
      if (Math.random() < dt * (4 + i * 9)) fx.spawn({ x: rnd(120, 840), y: rnd(300, 520), vy: rnd(-140, -40), life: rnd(1, 2), size: rnd(3, 7), color: pickOne(colors), shape: i >= 3 ? "star" : "px", back: Math.random() < 0.5 });
      if (rarity === "legendaire" && Math.random() < dt * 16) fx.spawn({ x: rnd(0, 960), y: -10, vy: rnd(70, 150), life: 4, size: rnd(5, 8), shrink: false, color: pickOne([[255, 220, 110], [255, 246, 190]] as Rgb[]), shape: "leaf", sway: 60 });
      if (rarity === "mythique" && Math.random() < dt * 24) fx.spawn({ x: rnd(0, 960), y: 540, vy: rnd(-260, -110), life: 2.4, size: rnd(4, 9), color: pickOne([[255, 90, 110], [190, 60, 255]] as Rgb[]), to: [60, 0, 40], sway: 50 });
      if (rarity === "xmas" && Math.random() < dt * 22) fx.spawn({ x: rnd(0, 960), y: -10, vy: rnd(60, 140), life: rnd(2, 4), size: rnd(3, 6), shrink: false, color: pickOne([[255, 255, 255], [220, 238, 255]] as Rgb[]), shape: "leaf", sway: 50 });
    } else if (Math.random() < dt * 16) {
      const a = Math.random() * 6.28;
      fx.spawn({ x: 480 + Math.cos(a) * 150, y: cy + Math.sin(a) * 150, vx: Math.cos(a) * 26, vy: Math.sin(a) * 26 - 20, life: rnd(1, 2), size: rnd(3, 6), color: this.color, to: [255, 255, 255], shape: "star" });
    }
    if (Math.random() < dt * 5) fx.spawn({ x: rnd(0, 960), y: rnd(0, 300), life: rnd(1.5, 3), size: rnd(2, 5), shrink: false, color: [220, 210, 255], shape: "star", back: true });
    fx.update(dt);
    this.draw();
  }

  /* --------------------------------------------------------------- Dessin */
  private drawPortal(c: CanvasRenderingContext2D): void {
    const n = R_IN * 2;
    const { data } = this.swirlData;
    const deep = blend([14, 6, 44], this.color, 0.28);
    const s = this.spin;
    const boost = this.mode === "charge" ? Math.min(0.42, this.t * 0.16) : 0;
    for (let i = 0; i < n * n; i++) {
      const r = this.polar[i * 2];
      if (r > 1) {
        data[i * 4 + 3] = 0;
        continue;
      }
      const a = this.polar[i * 2 + 1] + s * 0.9 + (1 - r) * 5.2;
      let v = 0.5 + 0.3 * Math.sin(a * 3 + r * 9 - s * 2.2) + 0.2 * Math.sin(a * 5 - r * 14 + s * 1.6) + 0.12 * Math.sin(a * 11 + s * 3);
      v = v * (0.62 + r * 0.3) + Math.max(0, 0.42 - r) * 1.7 + boost;
      v = Math.round(Math.max(0, Math.min(1, v)) * 7) / 7;
      const q = v < 0.55 ? blend(deep, this.color, v / 0.55) : blend(this.color, [255, 255, 255], (v - 0.55) / 0.45);
      data[i * 4] = q[0];
      data[i * 4 + 1] = q[1];
      data[i * 4 + 2] = q[2];
      data[i * 4 + 3] = 255;
    }
    this.swirl.getContext("2d")!.putImageData(this.swirlData, 0, 0);
    // Halo derrière l'arche, disque, puis pierre et runes.
    c.save();
    c.globalCompositeOperation = "lighter";
    const z = 330 * (1 + Math.sin(this.clock * 2) * 0.03 + boost);
    c.globalAlpha = 0.7;
    c.drawImage(glowSprite(this.color, true), CX - z / 2, CY - z / 2, z, z);
    c.restore();
    c.drawImage(this.swirl, CX - R_IN, CY - R_IN);
    c.drawImage(this.arch.stone, 0, 0);
    const t = this.runeTint.getContext("2d")!;
    t.globalCompositeOperation = "copy";
    t.drawImage(this.arch.runes, 0, 0);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = css(blend(this.color, [255, 255, 255], 0.35));
    t.fillRect(0, 0, 480, 270);
    c.globalAlpha = 0.65 + 0.35 * Math.sin(this.clock * 3);
    c.drawImage(this.runeTint, 0, 0);
    c.globalAlpha = 1;
    // Cristaux flottants au sommet des colonnes.
    for (const [i, x] of [84, 396].entries()) {
      const y = 86 + Math.sin(this.clock * 2 + i * 2) * 4;
      c.save();
      c.globalCompositeOperation = "lighter";
      c.drawImage(glowSprite(this.color), x - 34, y - 34, 68, 68);
      c.restore();
      c.fillStyle = css(this.color);
      c.beginPath();
      c.moveTo(x, y - 15);
      c.lineTo(x + 7, y);
      c.lineTo(x, y + 15);
      c.lineTo(x - 7, y);
      c.fill();
      c.fillStyle = css(blend(this.color, [255, 255, 255], 0.65));
      c.beginPath();
      c.moveTo(x, y - 15);
      c.lineTo(x, y + 15);
      c.lineTo(x - 7, y);
      c.fill();
    }
    // Cercle au sol.
    c.save();
    c.globalCompositeOperation = "lighter";
    c.translate(CX, 236);
    c.scale(1, 0.2);
    c.strokeStyle = css(this.color, 0.75);
    c.lineWidth = 3;
    for (const r of [196, 176, 120]) {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.rotate(this.spin * 0.5);
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      c.beginPath();
      c.moveTo(124, 0);
      c.lineTo(172, 0);
      c.stroke();
    }
    c.restore();
  }

  /**
   * Sprite du cadeau-cheval de Noël fourni par l'éleveur, redressé en PNG transparent
   * et dessiné en basse définition comme le portail. Le halo garde la couleur de la
   * rareté en cours ; la boîte sautille pendant la charge et se soulève à l'ouverture.
   */
  private drawGiftBox(c: CanvasRenderingContext2D, open = 0): void {
    const t = this.color;
    const charge = this.mode === "charge";
    const bob = this.mode === "idle" ? Math.round(Math.sin(this.clock * 2.2) * 2) : 0;
    const shakeX = charge ? Math.round(rnd(-1, 1) * Math.min(3, this.t * 1.6)) : 0;
    const cx = 240 + shakeX;
    const bottom = 214 + bob;
    // Halo derrière la boîte et ombre au sol.
    c.save();
    c.globalCompositeOperation = "lighter";
    const z = 300 * (1 + Math.sin(this.clock * 2) * 0.04 + (charge ? Math.min(0.3, this.t * 0.12) : 0));
    c.globalAlpha = 0.5;
    c.drawImage(glowSprite(t, true), cx - z / 2, bottom - 62 - z / 2, z, z);
    c.restore();
    c.beginPath();
    c.ellipse(cx, bottom + 4, 92, 10, 0, 0, Math.PI * 2);
    c.fillStyle = css([8, 4, 20], 0.5);
    c.fill();

    const sprite = this.ensureGiftSprite();
    if (!sprite) {
      // Repli le temps du chargement (ou si l'image manque) : une boîte simple en pixels.
      const dark: Rgb = [26, 10, 38];
      const R = (x: number, y: number, w: number, h: number, col: Rgb) => {
        c.fillStyle = css(col);
        c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };
      const bodyX = cx - 62;
      const bodyTop = bottom - 58;
      R(bodyX, bodyTop, 124, 58, blend(t, dark, 0.34));
      R(cx - 71, bodyTop - 24, 142, 24, blend(t, dark, 0.2));
      R(cx - 8, bodyTop - 24, 16, 82, blend(t, [255, 255, 255], 0.62));
      R(cx - 14, bodyTop - 32, 28, 8, blend(t, [255, 255, 255], 0.82));
      return;
    }

    const tinted = this.giftSpriteTinted(sprite);
    const shown = tinted ?? sprite;
    const iw = tinted ? tinted.width : sprite.naturalWidth;
    const ih = tinted ? tinted.height : sprite.naturalHeight;
    const w = 204 + open * 6;
    const h = (w * ih) / iw;
    const rattle = charge ? Math.abs(Math.sin(this.clock * 28)) * Math.min(4, this.t * 1.8) : 0;
    const lift = open * 10 + rattle;
    c.save();
    c.translate(cx, bottom - lift);
    c.rotate((charge ? Math.sin(this.clock * 28) * 0.012 * Math.min(1, this.t) : 0) + open * 0.02);
    c.drawImage(shown, -w / 2, -h, w, h);
    c.restore();
    // La lumière s'échappe à la couture du couvercle quand la boîte s'ouvre.
    if (open > 0) {
      c.globalAlpha = Math.min(0.85, open);
      c.fillStyle = css(blend(t, [255, 255, 255], 0.55));
      c.fillRect(cx - 62, bottom - 62 - lift, 124, 3);
      c.globalAlpha = 1;
    }
  }

  /** Sapin de Noël en pixels : couches vertes enneigées, boules et étoile au sommet. */
  private drawFir(c: CanvasRenderingContext2D, x: number, groundY: number, height: number, phase: number): void {
    const R = (x0: number, y0: number, w: number, h: number, col: Rgb, a = 1) => {
      c.globalAlpha = a;
      c.fillStyle = css(col);
      c.fillRect(Math.round(x0), Math.round(y0), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      c.globalAlpha = 1;
    };
    const gold: Rgb = [255, 209, 102];
    R(x - 3, groundY - 8, 6, 8, [110, 70, 34]);
    const ay = groundY - height;
    // Silhouette triangulaire en trois étages : la largeur saute à chaque palier.
    const halfAt = (t: number) => {
      const tier = Math.min(2, Math.floor(t * 3));
      const local = t * 3 - tier;
      return Math.max(2, height * (0.03 + tier * 0.105 + local * 0.085));
    };
    for (let y = ay + 1; y < groundY - 4; y += 2) {
      const t = (y - ay) / height;
      const half = halfAt(t);
      const tier = Math.min(2, Math.floor(t * 3));
      R(x - half, y, half * 2, 2, tier % 2 ? [20, 104, 56] : [15, 88, 46]);
      if (t * 3 - tier < 0.14)
        for (let sx = x - half; sx < x + half - 3; sx += 6) if (hash(sx, y) > 0.35) R(sx, y, 4, 2, [240, 248, 255], 0.85);
      R(x - half, y, 3, 2, [34, 150, 82], 0.8);
      R(x + half - 4, y, 4, 2, [10, 60, 34], 0.7);
    }
    // Boules colorées qui scintillent.
    for (let k = 0; k < 14; k++) {
      const yy = groundY - height * (0.1 + 0.8 * hash(k, phase + 1));
      const half = halfAt((yy - ay) / height);
      const xx = x + (hash(k * 3 + 1, phase) - 0.5) * 2 * Math.max(1, half - 3);
      R(xx - 1, yy - 1, 3, 3, XMAS_BULBS[k % XMAS_BULBS.length]);
      if (Math.sin(this.clock * 5 + k * 1.7 + phase) > 0.35) R(xx - 1, yy - 1, 1, 1, [255, 255, 255], 0.9);
    }
    // Étoile dorée au sommet.
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.8;
    c.drawImage(glowSprite(gold), x - 14, ay - 18, 28, 28);
    c.restore();
    R(x - 1, ay - 6, 3, 5, gold);
    R(x - 4, ay - 4, 9, 2, gold);
    R(x - 2, ay - 7, 5, 1, gold);
  }

  /**
   * Paysage de révélation XMAS détouré du dessin de l'éleveur : le fond lumineux
   * apparaît en fondu, la neige monte, les sapins poussent depuis le sol et la
   * guirlande descend du haut — rien n'est figé d'un coup. `p` suit le prélude.
   */
  private drawChristmasArt(c: CanvasRenderingContext2D, p: number, art: XmasArt): void {
    const R = (x: number, y: number, w: number, h: number, col: Rgb, a = 1) => {
      c.globalAlpha = a;
      c.fillStyle = css(col);
      c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      c.globalAlpha = 1;
    };
    const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
    // Les éléments détourés sont réduits en douceur (pas d'échantillonnage qui
    // briserait le fil de la guirlande ni les bords des sapins).
    c.imageSmoothingEnabled = true;
    // Fond étoilé (neige incluse), en fondu puis il monte en place.
    const fondF = ease(p * 1.3);
    c.save();
    c.globalAlpha = fondF;
    c.drawImage(art.fond, -30, -50 + (1 - fondF) * 8, 540, 320);
    c.restore();
    // Petits flocons scintillants dans le ciel.
    for (let i = 0; i < 26; i++) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.clock * 2.4 + i * 1.3));
      R(hash(i, 11) * 480, hash(i, 13) * 150 + 8, 2, 2, [255, 255, 255], tw * Math.min(1, p * 3));
    }
    // Sapins qui poussent depuis le sol, les grands d'abord.
    const treeDefs = [
      { img: art.trees[0], cx: 66, h: 126, d: 0, by: 211 },
      { img: art.trees[1], cx: 414, h: 126, d: 0.06, by: 211 },
    ] as const;
    for (const t of treeDefs) {
      const g = ease((p - t.d) * 1.25);
      if (g <= 0.03) continue;
      const dh = t.h * g;
      const dw = (dh * t.img.naturalWidth) / t.img.naturalHeight;
      c.drawImage(t.img, t.cx - dw / 2, t.by - dh, dw, dh);
    }
    // Une seule guirlande en trois morceaux attachés, tous au même niveau :
    // le centre dans le sens normal (l'arc pend, ampoules vers le bas) et les
    // côtés inversés (retournés haut-bas, ampoules vers le haut) — les
    // extrémités se rejoignent bout à bout et le fil forme une seule vague.
    const gf = ease((p - 0.04) * 1.7);
    if (gf > 0.01) {
      const natW = art.garland.naturalWidth;
      const natH = art.garland.naturalHeight;
      const hook = 0.1; // hauteur des attaches du fil dans l'image source
      const edgeL = 66 / 1100; // marge transparente avant la première ampoule
      const effW = 960 / 1100; // largeur utile, d'une attaches à l'autre
      const lineY = 20; // même niveau pour toutes les attaches
      const overlap = 5; // léger recouvrement aux jonctions pour bien les fermer
      const yOff = -16 * (1 - gf);
      const pieces = [
        { w: 160, inv: true },
        { w: 220, inv: false },
        { w: 160, inv: true },
      ];
      const totalSpan = pieces.reduce((a, pc) => a + effW * pc.w, 0) - overlap * (pieces.length - 1);
      const startX = (480 - totalSpan) / 2;
      let cursor = startX;
      const drawPiece = (w: number, inv: boolean) => {
        const h = (w * natH) / natW;
        const x = cursor - edgeL * w;
        const y = inv ? lineY + yOff - (1 - hook) * h : lineY + yOff - hook * h;
        c.save();
        if (inv) {
          c.translate(x + w / 2, y + h / 2);
          c.scale(1, -1);
          c.drawImage(art.garland, -w / 2, -h / 2, w, h);
        } else {
          c.drawImage(art.garland, x, y, w, h);
        }
        c.restore();
        cursor += effW * w - overlap;
      };
      c.save();
      c.globalAlpha = Math.min(1, gf * 1.6);
      for (const pc of pieces) drawPiece(pc.w, pc.inv);
      if (gf >= 1) {
        // Halo doux qui respire une fois la guirlande en place.
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = 0.08 + 0.05 * Math.sin(this.clock * 3);
        cursor = startX;
        for (const pc of pieces) drawPiece(pc.w, pc.inv);
      }
      c.restore();
    }
    c.imageSmoothingEnabled = false;
  }

  /**
   * Décor de Noël de la révélation XMAS : le sol se couvre de neige, les sapins
   * poussent sur les côtés et les guirlandes lumineuses s'allument en haut.
   * `p` vaut 0 → 1 pendant le prélude (tout est en place à p = 1, état « show »).
   */
  private drawChristmas(c: CanvasRenderingContext2D, p: number): void {
    const R = (x: number, y: number, w: number, h: number, col: Rgb, a = 1) => {
      c.globalAlpha = a;
      c.fillStyle = css(col);
      c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      c.globalAlpha = 1;
    };
    const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
    const groundY = 206;
    const art = this.ensureXmasArt();
    if (art) {
      this.drawChristmasArt(c, p, art);
      return;
    }
    // Sol enneigé.
    R(-30, groundY, 540, 60, [233, 242, 255]);
    for (let x = -24; x < 500; x += 16) {
      const h = hash(x, 7);
      R(x, groundY - 2 - h * 3, 16, 4 + h * 3, [246, 250, 255]);
    }
    // Petits flocons scintillants dans le ciel.
    for (let i = 0; i < 26; i++) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.clock * 2.4 + i * 1.3));
      R(hash(i, 11) * 480, hash(i, 13) * 150 + 8, 2, 2, [255, 255, 255], tw * Math.min(1, p * 3));
    }
    // Sapins qui grandissent, des bords vers le centre.
    const trees: readonly (readonly [number, number, number])[] = [
      [34, 102, 0],
      [76, 66, 0.12],
      [404, 66, 0.12],
      [446, 102, 0],
      [116, 46, 0.28],
      [364, 46, 0.28],
    ];
    for (const [x, h, d] of trees) {
      const g = ease((p - d) * 1.7);
      if (g > 0.03) this.drawFir(c, x, groundY, h * g, d * 10);
    }
    // Guirlandes : fil vert tendu en festons, ampoules qui changent d'éclat.
    const swags: readonly (readonly [number, number, number, number, number])[] = [
      [-16, 176, 4, 30, 0],
      [152, 328, -2, 34, 0.08],
      [304, 496, 4, 30, 0.16],
    ];
    swags.forEach(([x0, x1, y0, sag, delay], si) => {
      const f = ease((p - delay) * 2.6);
      if (f <= 0.01) return;
      const yAt = (u: number) => y0 + sag * (1 - Math.pow(2 * u - 1, 2));
      const steps = Math.max(2, Math.round(64 * f));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        R(x0 + (x1 - x0) * u - 1, yAt(u), 2, 2, [18, 84, 44]);
      }
      for (let i = 1; i < 12; i++) {
        const u = (i / 12) * f;
        if (u <= 0 || u >= 1) continue;
        const x = x0 + (x1 - x0) * u;
        const y = yAt(u);
        const col = XMAS_BULBS[(i + si * 2) % XMAS_BULBS.length];
        const tw = 0.5 + 0.5 * Math.sin(this.clock * 6 + i * 1.9 + si * 2.1);
        R(x, y + 1, 1, 3, [18, 84, 44]);
        R(x - 2, y + 4, 5, 5, blend(col, [255, 255, 255], tw * 0.45));
        R(x - 1, y + 3, 2, 1, [255, 255, 255], 0.35 + tw * 0.5);
      }
    });
  }

  private readonly runeTint = Object.assign(document.createElement("canvas"), { width: 480, height: 270 });

  private rays(c: CanvasRenderingContext2D, colors: readonly Rgb[], count: number, alpha: number): void {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.translate(240, 134);
    c.rotate(this.clock * 0.22);
    for (let i = 0; i < count; i++) {
      c.rotate((Math.PI * 2) / count);
      const w = 0.1 + 0.05 * Math.sin(this.clock * 2 + i * 2.4);
      c.fillStyle = css(colors[i % colors.length], alpha * (0.6 + 0.4 * Math.sin(this.clock * 1.7 + i)));
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(420, -420 * w);
      c.lineTo(420, 420 * w);
      c.fill();
    }
    c.restore();
  }

  private horse(key: string, anim: AnimName, time: number, x: number, y: number, scale: number, tint?: string): void {
    const clip = peekClip("horse", key, 0, anim) ?? peekClip("horse", key, 0, "idle");
    if (!clip) return;
    const f = frameAt(clip, time);
    if (tint) drawTinted(this.ctx, clip, f, x, y, tint, 1, false, scale);
    else drawFrame(this.ctx, clip, f, x, y, false, scale);
  }

  private draw(): void {
    const { ctx, fx, view: v } = this;
    if (!v) return;
    const c = this.low.getContext("2d")!;
    ctx.setTransform(v.k, 0, 0, v.k, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(-v.x, -v.y);
    if (fx.shake) ctx.translate(Math.round(rnd(-fx.shake, fx.shake)), Math.round(rnd(-fx.shake, fx.shake)));
    this.backdrop?.draw(ctx, v, 0, 0.72);
    const g = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
    g.addColorStop(0, "rgba(12,6,46,.8)");
    g.addColorStop(0.62, "rgba(30,12,72,.6)");
    g.addColorStop(1, "rgba(10,4,32,.84)");
    ctx.fillStyle = g;
    ctx.fillRect(-3000, -3000, 8000, 8000);

    const current = this.results[this.index];
    const staging = (this.mode === "prelude" || this.mode === "show") && current;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.low.width, this.low.height);
    c.translate(this.px, this.py);
    c.imageSmoothingEnabled = false;
    if (!staging || (this.mode === "prelude" && rarityIndex(current.rarity) < 3)) {
      if (this.noel) this.drawGiftBox(c, this.mode === "prelude" ? Math.min(1, this.t / PRELUDE[current.rarity]) : 0);
      else this.drawPortal(c);
      this.blit();
    }
    fx.drawBack(ctx);
    if (staging) this.drawReveal(c, current);
    fx.drawFront(ctx);
    ctx.restore();
    fx.drawOverlay(ctx);
  }

  private blit(): void {
    this.ctx.drawImage(this.low, -this.px * 2, -this.py * 2, this.low.width * 2, this.low.height * 2);
  }

  private drawReveal(c: CanvasRenderingContext2D, r: SummonResult): void {
    const { ctx } = this;
    const col = RARITY[r.rarity].rgb;
    const grand = rarityIndex(r.rarity) >= 3;
    const p = Math.min(1, this.t / PRELUDE[r.rarity]);

    if (this.mode === "prelude" && !grand) {
      // Une silhouette lumineuse jaillit du portail.
      const e = p * p;
      this.horse(r.horse, "run", this.clock, 480 + Math.sin(p * 3) * 30, 250 + e * (FEET - 250), 0.25 + e * 1.5, p > 0.5 ? css(blend(col, [255, 255, 255], 0.5)) : "#ffffff");
      return;
    }
    if (this.mode === "prelude") {
      ctx.fillStyle = r.rarity === "secret" ? "#020108" : "#07030f";
      ctx.globalAlpha = Math.min(1, p * 5);
      ctx.fillRect(-3000, -3000, 8000, 8000);
      ctx.globalAlpha = 1;
      if (r.rarity === "legendaire") {
        c.save();
        this.rays(c, [[255, 180, 60]], 9, 0.1 + p * 0.4);
        c.restore();
        this.blit();
        this.horse(r.horse, "run", this.clock, -160 + p * 660, FEET, 1.75, p > 0.72 ? "#ffd977" : "#1a0d02");
      } else if (r.rarity === "mythique") {
        const beat = Math.max(0, Math.sin(this.t * 7)) ** 6;
        c.save();
        c.globalCompositeOperation = "lighter";
        const z = 180 + beat * 90 + p * 260;
        c.globalAlpha = 0.35 + p * 0.5;
        c.drawImage(glowSprite([255, 40, 80], true), 240 - z / 2, 145 - z / 2, z, z);
        c.lineWidth = 1 + p * 3;
        for (const line of this.cracks) {
          const n = line.length * Math.min(1, p * 1.25);
          c.strokeStyle = p > 0.8 ? "#fff" : css([255, 70 + beat * 120, 110]);
          c.beginPath();
          line.forEach(([x, y], i) => i < n && (i ? c.lineTo(x, y) : c.moveTo(x, y)));
          c.stroke();
        }
        c.restore();
        this.blit();
        this.horse(r.horse, "idle", this.clock, 480, FEET, 1.75, p > 0.86 ? "#ff6d8a" : "#050008");
      } else if (r.rarity === "xmas") {
        // Noël : les sapins poussent et les guirlandes s'allument autour du cheval.
        this.drawChristmas(c, p);
        this.blit();
        this.horse(r.horse, "idle", this.clock, 480, FEET, 1.75, p > 0.8 ? "#ff9db0" : "#0a0518");
      } else {
        this.constellation(c, p);
        this.blit();
      }
      return;
    }

    // Révélation.
    const colors: readonly Rgb[] = r.rarity === "secret" || r.rarity === "xmas" ? RAINBOW : r.rarity === "mythique" ? [col, [170, 60, 255]] : [col];
    const z = grand ? 620 : 440;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.55;
    c.drawImage(glowSprite(r.rarity === "secret" ? this.color : col, true), 240 - z / 2, 146 - z / 2, z, z);
    c.restore();
    this.rays(c, colors, [0, 8, 12, 16, 20, 21][rarityIndex(r.rarity)], grand ? 0.32 : 0.16);
    c.save();
    c.globalCompositeOperation = "lighter";
    const g = ELEMENT[HORSE[r.horse].element];
    c.globalAlpha = 0.8;
    c.drawImage(glowSprite(g.mid, true), 120, 178, 240, 46);
    c.restore();
    if (r.rarity === "xmas" && this.noel) this.drawChristmas(c, 1);
    this.blit();
    drawShadow(ctx, 480, FEET, 320, 0.5);
    const cast = peekClip("horse", r.horse, 0, "cast");
    const castTime = cast ? cast.frames.length / cast.fps : 0;
    const rearing = this.t < castTime;
    this.horse(r.horse, rearing ? "cast" : "idle", rearing ? this.t : this.t - castTime, 480, FEET, 1.75);
    if (this.t < 0.28) {
      ctx.globalAlpha = 1 - this.t / 0.28;
      this.horse(r.horse, "cast", this.t, 480, FEET, 1.75, "#ffffff");
      ctx.globalAlpha = 1;
    }
  }

  private constellation(c: CanvasRenderingContext2D, p: number): void {
    const at = (i: number): [number, number] => [STARS[i][0] + 140, STARS[i][1] + 14];
    const collapse = p > 0.86 ? (p - 0.86) / 0.14 : 0;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.translate(240, 124);
    c.scale(1 - collapse * 0.96, 1 - collapse * 0.96);
    c.translate(-240, -124);
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = (0.2 + 0.6 * hash(i, 3)) * (0.5 + 0.5 * Math.sin(this.clock * 3 + i)) * Math.min(1, p * 5);
      c.fillStyle = css(RAINBOW[i % RAINBOW.length]);
      c.fillRect(Math.round(hash(i, 1) * this.low.width - this.px), Math.round(hash(i, 2) * this.low.height - this.py), 1, 1);
    }
    const drawn = Math.min(1, p / 0.74) * LINKS.length;
    LINKS.forEach(([a, b], i) => {
      const k = Math.max(0, Math.min(1, drawn - i));
      if (!k) return;
      const [x0, y0] = at(a);
      const [x1, y1] = at(b);
      c.globalAlpha = 0.85;
      c.strokeStyle = css(blend(RAINBOW[i % RAINBOW.length], [255, 255, 255], 0.35));
      c.lineWidth = 1 + collapse * 3;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
      c.stroke();
      for (const [x, y] of k >= 1 ? [[x0, y0], [x1, y1]] : [[x0, y0]]) {
        const s = 14 + Math.sin(this.clock * 6 + x) * 4;
        c.globalAlpha = 1;
        c.drawImage(glowSprite([190, 220, 255]), x - s / 2, y - s / 2, s, s);
        c.fillStyle = "#fff";
        c.fillRect(x - 1, y - 1, 2, 2);
      }
    });
    if (p > 0.74) {
      const z = (p - 0.74) * 1500;
      c.globalAlpha = Math.min(1, (p - 0.74) * 5);
      c.drawImage(glowSprite([255, 255, 255], true), 240 - z / 2, 124 - z / 2, z, z);
    }
    c.restore();
  }
}
