/**
 * Sanctuaire d'invocation : portail de pierre animé, montée en puissance selon la
 * rareté, puis révélations. Légendaire, Mythique et Secret ont leur propre prélude.
 */
import { audio } from "../audio";
import { drawShadow, loadBackdrop } from "../battle/renderer";
import { watchView, type Backdrop, type View } from "../view";
import { ELEMENT, RARITY, rarityIndex, type Rarity, type Rgb } from "../data/core";
import { HORSE } from "../data/horses";
import { FxWorld, blend, css, glowSprite, pickOne, rnd } from "../fx/fx-world";
import type { SummonResult } from "../logic/snapshot";
import { drawFrame, drawTinted, frameAt, loadClip, peekClip, type AnimName } from "../sprites/bank";

export type SummonMode = "idle" | "charge" | "prelude" | "show" | "summary";

const IDLE: Rgb = [126, 92, 255];
const CX = 240;
const CY = 112;
const R_OUT = 74;
const R_IN = 57;
/** Hauteur du sol pendant une révélation : laisse la place au nom du cheval. */
const FEET = 404;
const RAINBOW: readonly Rgb[] = [[255, 110, 110], [255, 190, 90], [250, 250, 130], [120, 250, 170], [110, 210, 255], [160, 140, 255], [255, 140, 230]];
const PRELUDE: Record<Rarity, number> = { commun: 0.55, rare: 0.55, epique: 0.75, legendaire: 1.7, mythique: 2.3, secret: 3.7, xmas: 4.2 };

/** Constellation du premier cheval, tracée étoile après étoile pour les Secrets. */
const STARS: readonly (readonly [number, number])[] = [[186, 78], [177, 42], [161, 24], [148, 38], [127, 56], [107, 76], [85, 78], [62, 71], [46, 80], [27, 106], [18, 158], [60, 112], [41, 142], [42, 186], [74, 116], [64, 143], [76, 181], [96, 127], [121, 124], [121, 151], [125, 188], [139, 124], [136, 150], [141, 184], [151, 100], [152, 68], [170, 76]];
const LINKS: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [7, 11], [11, 12], [12, 13], [11, 14], [14, 15], [15, 16], [14, 17], [17, 18], [18, 19], [19, 20], [18, 21], [21, 22], [22, 23], [21, 24], [24, 25], [25, 26], [26, 0], [25, 3]];

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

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
    const k = Math.min(1, dt * 4);
    const target = this.goal === RARITY.secret.rgb ? RAINBOW[Math.floor(this.clock * 9) % RAINBOW.length] : this.goal;
    this.color = blend(this.color, target, k);
    const power = this.mode === "charge" ? 1 + this.t * 2.4 : this.mode === "idle" ? 0.55 : 1.4;
    this.spin += dt * power;

    if (this.mode === "charge") {
      const top = rarityIndex(this.best);
      const at = 0.9 + this.step * 0.46;
      if (this.step < top && this.t > at) {
        this.step += 1;
        const c = RARITY[(["commun", "rare", "epique", "legendaire", "mythique", "secret", "xmas"] as const)[this.step]].rgb;
        this.goal = c;
        fx.ring(480, 224, 60, 520, c, { width: 9, flat: 1, dur: 0.6, back: false });
        fx.shake = 5 + this.step * 3;
        audio.play(this.step >= 3 ? "epic" : "reveal");
      }
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * 6.28;
        const r = rnd(260, 520);
        fx.spawn({ x: 480 + Math.cos(a) * r, y: 224 + Math.sin(a) * r * 0.7, life: 0.95, size: rnd(3, 8), color: this.color, to: [255, 255, 255], pull: { x: 480, y: 224, force: 1500, swirl: 700 }, drag: 0.8 });
      }
      fx.shake = Math.max(fx.shake, Math.min(5, this.t * 1.6));
      if (this.t > 1.35 + top * 0.46) {
        fx.setFlash([255, 255, 255], 1, 2);
        this.index = 0;
        this.beginPrelude();
      }
    } else if (this.mode === "prelude") {
      const { rarity } = this.results[this.index];
      if (rarity === "legendaire" && Math.random() < dt * 9) fx.bolt(rnd(60, 900), -20, rnd(200, 760), 470, [255, 206, 90], { width: 6 });
      if (rarity === "mythique") fx.shake = Math.max(fx.shake, 2 + this.t * 4);
      if (this.t >= PRELUDE[rarity]) this.reveal();
    } else if (this.mode === "show") {
      const { rarity } = this.results[this.index];
      const i = rarityIndex(rarity);
      const colors = rarity === "secret" ? RAINBOW : [RARITY[rarity].rgb, [255, 255, 255] as Rgb];
      if (Math.random() < dt * (4 + i * 9)) fx.spawn({ x: rnd(120, 840), y: rnd(300, 520), vy: rnd(-140, -40), life: rnd(1, 2), size: rnd(3, 7), color: pickOne(colors), shape: i >= 3 ? "star" : "px", back: Math.random() < 0.5 });
      if (rarity === "legendaire" && Math.random() < dt * 16) fx.spawn({ x: rnd(0, 960), y: -10, vy: rnd(70, 150), life: 4, size: rnd(5, 8), shrink: false, color: pickOne([[255, 220, 110], [255, 246, 190]] as Rgb[]), shape: "leaf", sway: 60 });
      if (rarity === "mythique" && Math.random() < dt * 24) fx.spawn({ x: rnd(0, 960), y: 540, vy: rnd(-260, -110), life: 2.4, size: rnd(4, 9), color: pickOne([[255, 90, 110], [190, 60, 255]] as Rgb[]), to: [60, 0, 40], sway: 50 });
    } else if (Math.random() < dt * 16) {
      const a = Math.random() * 6.28;
      fx.spawn({ x: 480 + Math.cos(a) * 150, y: 224 + Math.sin(a) * 150, vx: Math.cos(a) * 26, vy: Math.sin(a) * 26 - 20, life: rnd(1, 2), size: rnd(3, 6), color: this.color, to: [255, 255, 255], shape: "star" });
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
      this.drawPortal(c);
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
      this.horse(r.horse, "run", this.clock, 480 + Math.sin(p * 3) * 30, 250 + e * (FEET - 250), 0.25 + e * 1.75, p > 0.5 ? css(blend(col, [255, 255, 255], 0.5)) : "#ffffff");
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
        this.horse(r.horse, "run", this.clock, -160 + p * 660, FEET, 2, p > 0.72 ? "#ffd977" : "#1a0d02");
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
        this.horse(r.horse, "idle", this.clock, 480, FEET, 2, p > 0.86 ? "#ff6d8a" : "#050008");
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
    this.blit();
    drawShadow(ctx, 480, FEET, 320, 0.5);
    const cast = peekClip("horse", r.horse, 0, "cast");
    const castTime = cast ? cast.frames.length / cast.fps : 0;
    const rearing = this.t < castTime;
    this.horse(r.horse, rearing ? "cast" : "idle", rearing ? this.t : this.t - castTime, 480, FEET, 2);
    if (this.t < 0.28) {
      ctx.globalAlpha = 1 - this.t / 0.28;
      this.horse(r.horse, "cast", this.t, 480, FEET, 2, "#ffffff");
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
