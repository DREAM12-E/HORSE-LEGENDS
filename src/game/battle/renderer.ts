/** Rendu du combat : décor en parallaxe, combattants, effets, caméra et chiffres de dégâts. */
import { asset } from "../assets";
import { audio, type Sfx } from "../audio";
import { ELEMENT, type Rgb } from "../data/core";
import { HORSE, type SkillFx } from "../data/horses";
import { ENEMY, type Ambience, type RegionDef } from "../data/world";
import { FxWorld, blend, css, glowSprite, pickOne, rnd } from "../fx/fx-world";
import { RELIC, RELICS } from "../data/economy";
import { REACTIONS } from "../data/mechanics";
import { playCast, playImpact, type SkillScene, type Spot } from "../fx/skills";
import { drawFrame, drawTinted, frameAt, peekClip, type AnimName, type Clip } from "../sprites/bank";
import { Backdrop, floorOf, ui, watchView, type View } from "../view";
import type { Layout } from "./engine";
import { type BattleEngine, type BattleEvent, type Unit } from "./engine";

const NUMBER_FONT = '"Jersey 10", monospace';

interface FloatText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  age: number;
  life: number;
}

/**
 * Décor en panorama pour un défilement infini. Le panorama garde la résolution
 * native de l'image du monde (480x270 en général, 960x540 pour le monde de Noël,
 * affiché sans pixelisation excessive).
 * Les mondes classiques sont doublés en miroir (sans couture) ; le monde de Noël
 * ne l'est pas : son image large défile telle quelle, dans le même sens — sinon
 * le cadrage ne montrerait qu'un seul côté de l'image, deux fois.
 */
export async function loadBackdrop(name: string): Promise<Backdrop> {
  const img = new Image();
  img.src = asset(`/backgrounds/${name}.png`);
  await img.decode();
  const single = name === "noel";
  const c = document.createElement("canvas");
  c.width = single ? img.width : img.width * 2;
  c.height = img.height;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  if (!single) {
    g.translate(img.width * 2, 0);
    g.scale(-1, 1);
    g.drawImage(img, 0, 0);
  }
  return new Backdrop(c);
}

/** Particules d'ambiance propres à chaque région. */
export function emitAmbience(fx: FxWorld, kind: Ambience, dt: number, v: View): void {
  // Coordonnées exprimées dans le cadre 960×540, reportées sur la portion visible.
  const X = (a: number, b: number) => v.x + (rnd(a, b) / 960) * v.w;
  const Y = (a: number, b: number) => v.y + (rnd(a, b) / 540) * (540 - v.y);
  const chance = (perSecond: number) => Math.random() < perSecond * dt;
  switch (kind) {
    case "petales":
      if (chance(3)) fx.spawn({ x: X(-60, 900), y: Y(-20, 260), vx: X(26, 70), vy: rnd(14, 34), life: rnd(5, 8), size: rnd(4, 6), shrink: false, color: pickOne([[255, 236, 200], [255, 190, 200], [255, 240, 140]] as Rgb[]), glow: false, shape: "leaf", sway: 34 });
      if (chance(1.6)) fx.spawn({ x: X(0, 960), y: Y(300, 520), vx: X(-8, 8), vy: rnd(-16, -4), life: rnd(3, 5), size: 3, shrink: false, color: [255, 246, 190], sway: 20, alpha: 0.8 });
      break;
    case "lucioles":
      if (chance(6)) fx.spawn({ x: X(0, 960), y: Y(160, 500), vx: X(-14, 14), vy: rnd(-16, 6), life: rnd(2.5, 5), size: rnd(3, 5), shrink: false, color: pickOne([[120, 255, 220], [190, 255, 150], [200, 150, 255]] as Rgb[]), sway: 26, back: Math.random() < 0.5 });
      break;
    case "sable":
      if (chance(16)) fx.spawn({ x: X(-200, 800), y: Y(120, 520), vx: X(220, 460), vy: rnd(-8, 22), life: rnd(1, 2.2), size: rnd(2, 4), shrink: false, color: [255, 220, 160], glow: false, alpha: 0.5, shape: "streak" });
      break;
    case "neige":
      if (chance(26)) fx.spawn({ x: X(-60, 1000), y: Y(-10, -10), vx: X(-30, 24), vy: rnd(40, 110), life: rnd(4, 7), size: rnd(2, 5), shrink: false, color: [240, 250, 255], glow: false, alpha: 0.85, sway: 22, shape: Math.random() < 0.2 ? "flake" : "px" });
      break;
    case "braises":
      if (chance(18)) fx.spawn({ x: X(0, 960), y: Y(420, 560), vx: X(-26, 40), vy: rnd(-130, -50), life: rnd(1.6, 3.6), size: rnd(3, 6), color: pickOne([[255, 160, 60], [255, 90, 40], [255, 220, 120]] as Rgb[]), to: [120, 20, 20], sway: 40 });
      break;
    case "etoiles":
      if (chance(7)) fx.spawn({ x: X(0, 960), y: Y(0, 420), vy: rnd(8, 22), life: rnd(2, 4), size: rnd(3, 5), shrink: false, color: pickOne([[255, 240, 190], [220, 190, 255], [255, 255, 255]] as Rgb[]), shape: "star", back: Math.random() < 0.6 });
      break;
    case "astres":
      if (chance(10)) fx.spawn({ x: X(0, 960), y: Y(120, 520), vy: rnd(-26, -8), life: rnd(2, 4), size: rnd(3, 6), shrink: false, color: pickOne([[140, 240, 255], [255, 150, 235], [255, 255, 255]] as Rgb[]), shape: "star", sway: 24, back: Math.random() < 0.5 });
      if (chance(0.9)) fx.spawn({ x: X(200, 1100), y: Y(-20, 90), vx: rnd(-620, -420), vy: rnd(150, 240), life: 1.1, size: 5, color: [255, 250, 255], to: [255, 120, 230], shape: "streak", back: true });
      break;
    case "corona":
      if (chance(20)) fx.spawn({ x: X(0, 960), y: Y(430, 560), vx: rnd(-20, 20), vy: rnd(-150, -50), life: rnd(1.6, 3.4), size: rnd(3, 7), color: pickOne([[255, 70, 50], [255, 190, 80], [200, 60, 255]] as Rgb[]), to: [40, 0, 30], sway: 34 });
      if (chance(0.35)) fx.bolt(X(0, 960), v.y - 10, X(0, 960), Y(200, 300), [190, 80, 255], { width: 3, dur: 0.3, jag: 50 });
      break;
    case "prismes": {
      const hue = pickOne([[255, 130, 170], [255, 210, 120], [130, 255, 210], [130, 200, 255], [210, 150, 255]] as Rgb[]);
      if (chance(13)) fx.spawn({ x: X(0, 960), y: Y(0, 500), vx: rnd(-14, 14), vy: rnd(-22, 18), life: rnd(2, 4), size: rnd(3, 6), shrink: false, color: hue, to: [255, 255, 255], shape: "star", back: Math.random() < 0.5 });
      if (chance(3)) fx.spawn({ x: X(-40, 900), y: Y(-20, 200), vx: rnd(20, 60), vy: rnd(16, 40), life: rnd(4, 7), size: rnd(5, 8), shrink: false, color: hue, shape: "leaf", glow: false, sway: 36 });
      break;
    }
  }
}

const IMPACT_SFX: Partial<Record<SkillFx, Sfx>> = {
  petales: "heal", benediction: "heal", floraison: "heal", seisme: "boom", meteores: "boom", phenix: "boom", ruee: "boom", eclair: "bolt", orage: "bolt", zenith: "bolt",
  blizzard: "ice", glacier: "ice", brume: "ice", aurore: "ice", ambre: "boom", eclipse: "boom", singularite: "bolt", deferlante: "whoosh", mirage: "whoosh", ames: "whoosh", prisme: "ice",
};

let shadow: HTMLCanvasElement | null = null;
/** Ombre portée ovale, commune à toutes les scènes. */
export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, a = 0.4): void {
  if (!shadow) {
    shadow = document.createElement("canvas");
    shadow.width = 80;
    shadow.height = 14;
    const g = shadow.getContext("2d")!;
    g.fillStyle = "#0b0820";
    for (let r = 0; r < 14; r++) {
      const k = Math.sqrt(Math.max(0, 1 - ((r - 6.5) / 7) ** 2));
      g.fillRect(Math.round(40 - 40 * k), r, Math.round(80 * k), 1);
    }
  }
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.drawImage(shadow, Math.round(x - w / 2), Math.round(y - w * 0.075), w, w * 0.17);
  ctx.restore();
}

/** Hauteur du bas de l'écran réservée aux cartes de compétence. */
const FRAMING = {
  portraitWidth: 596,
  inset: ({ portrait, u, ch }: { portrait: boolean; u: number; ch: number }) => (portrait ? Math.min(ch * 0.27, 208 * ui.scale) : 58 * u),
};
export const watchBattleView = (canvas: HTMLCanvasElement, onView: (v: View) => void) => watchView(canvas, FRAMING, onView);

export function battleLayout(v: View, region: RegionDef): Layout {
  const floor = floorOf(region.floor, v);
  return v.portrait ? { tall: true, top: Math.max(floor + 4, 336), bottom: 530 } : { tall: false, top: Math.max(404, floor + 2), bottom: 494 };
}

const RELIC_RGB = Object.fromEntries(RELICS.map((r) => [r.key, [1, 3, 5].map((i) => parseInt(r.color.slice(i, i + 2), 16))])) as unknown as Record<string, Rgb>;
const PRISM: readonly Rgb[] = [[255, 110, 140], [255, 190, 90], [250, 245, 140], [120, 250, 180], [110, 210, 255], [170, 140, 255], [255, 140, 230]];

export class BattleRenderer {
  readonly fx = new FxWorld();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly numbers: FloatText[] = [];
  private readonly shown = new Map<number, number>();
  private clock = 0;
  /** Reste positif pendant le Galop Légendaire. */
  private galopT = 0;
  private readonly stacks = new Map<number, { n: number; at: number }>();
  private camera = { x: 480, y: 300, zoom: 1, tx: 480, ty: 300, tz: 1, hold: 0 };

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly engine: BattleEngine,
    private readonly region: RegionDef,
    private readonly backdrop: Backdrop,
    private view: View,
  ) {
    this.ctx = canvas.getContext("2d")!;
  }

  setView(view: View): void {
    this.view = view;
    this.engine.setLayout(battleLayout(view, this.region));
  }

  private clip(u: Unit, anim: AnimName): Clip | undefined {
    const kind = u.spec.side === 0 ? "horse" : "beast";
    return peekClip(kind, u.spec.key, u.spec.stage, anim) ?? peekClip(kind, u.spec.key, u.spec.stage, "idle");
  }

  private spot(u: Unit): Spot {
    const c = this.clip(u, "idle");
    return { x: u.x, y: u.y - u.z, h: c ? -c.frames[0].oy : 130 };
  }

  focus(x: number, y: number, zoom: number, hold: number): void {
    Object.assign(this.camera, { tx: x, ty: y, tz: zoom, hold });
  }

  /* ----------------------------------------------------------- Évènements */
  handle(e: BattleEvent): void {
    const { engine, fx } = this;
    const get = (id: number) => engine.unit(id);
    switch (e.type) {
      case "strike": {
        const u = get(e.unit);
        if (u && !u.spec.ranged) fx.dust(u.x, u.y, 5);
        break;
      }
      case "projectile": {
        const u = get(e.unit);
        const t = get(e.target);
        if (!u || !t) break;
        const g = ELEMENT[u.spec.element];
        const a = this.spot(u);
        const b = this.spot(t);
        const dir = u.spec.side === 0 ? 1 : -1;
        fx.comet(a.x + dir * 62, a.y - a.h * 0.62, b.x, b.y - b.h * 0.45, e.time, 22, [g.mid, g.light], 0, () => fx.burst(b.x, b.y - b.h * 0.45, 12, [g.mid, g.light], { speed: 200 }));
        audio.play("whoosh");
        break;
      }
      case "damage": {
        const t = get(e.target);
        if (!t) break;
        const s = this.spot(t);
        const source = get(e.source);
        const y = s.y - s.h * 0.6;
        if (e.kind === "hit" && source) {
          const g = ELEMENT[source.spec.element];
          fx.slash(s.x, s.y - s.h * 0.45, e.crit ? 170 : 120, g.light, source.spec.side === 0 ? rnd(-1, 0.4) : rnd(2.2, 3.6));
          fx.burst(s.x, s.y - s.h * 0.45, e.crit ? 16 : 8, [g.mid, g.light], { speed: e.crit ? 330 : 210 });
          fx.shake = Math.max(fx.shake, e.crit ? 7 : t.spec.boss ? 3 : 2);
          audio.play(e.crit ? "crit" : "hit");
        }
        const strong = e.factor > 1;
        const color = e.kind === "law" ? "#ffd6f6" : e.kind === "dot" ? "#c79bff" : e.kind === "thorns" ? "#d8b48a" : t.spec.side === 0 ? "#ff8a7a" : e.crit ? "#ffb12e" : strong ? "#ffe66b" : "#ffffff";
        const [fx0, fy0] = e.kind === "dot" ? [rnd(-40, 40), 34] : this.fan(t.id, Boolean(t.spec.boss));
        this.float(s.x + fx0, y + fy0, `${e.amount.toLocaleString("fr-FR")}${e.crit ? " !" : ""}`, color, e.kind === "dot" ? 22 : e.crit ? 44 : e.kind === "skill" ? 34 : 29);
        break;
      }
      case "dodge": {
        const t = get(e.target);
        if (t) this.float(t.x, t.y - 120, "Esquive", "#a9e4ff", 26);
        break;
      }
      case "heal": {
        const t = get(e.target);
        if (!t) break;
        const s = this.spot(t);
        if (e.amount >= t.maxHp * 0.03) this.float(s.x + rnd(-18, 18), s.y - s.h * 0.7, `+${e.amount.toLocaleString("fr-FR")}`, "#7df08a", 28);
        break;
      }
      case "shield": {
        const t = get(e.target);
        if (!t) break;
        fx.glow(t.x, t.y - 80, 180, [120, 200, 255], 0.5, 0, false, 0.28);
        fx.ring(t.x, t.y, 84, 60, [150, 220, 255], { width: 4, dur: 0.6 });
        break;
      }
      case "status": {
        const t = get(e.target);
        if (!t) break;
        const s = this.spot(t);
        if (e.status === "gel") audio.play("ice");
        if (e.status === "atk" || e.status === "def" || e.status === "spd")
          for (let i = 0; i < 8; i++) fx.spawn({ x: s.x + rnd(-50, 50), y: s.y - rnd(0, 40), vy: rnd(-200, -110), life: rnd(0.4, 0.8), size: 6, color: e.status === "atk" ? [255, 140, 90] : [130, 200, 255], shape: "streak" });
        break;
      }
      case "cast": {
        const u = get(e.unit);
        if (!u) break;
        playCast(e.skill.fx, this.scene(u, e.targets, 0, false, e.skill.hits));
        audio.play("cast");
        if (u.spec.side === 1 && !u.spec.boss) {
          const s = this.spot(u);
          this.float(s.x, s.y - s.h - 14, e.skill.name, ELEMENT[u.spec.element].color, 24);
        }
        const grand = u.spec.boss || (u.spec.side === 0 && ["legendaire", "mythique", "secret", "xmas"].includes(HORSE[u.spec.key]?.rarity));
        if (grand) {
          audio.play("neigh");
          this.focus(u.x + (u.spec.side === 0 ? 70 : -70), u.y - 90, 1.24, 0.72);
        }
        break;
      }
      case "impact": {
        const u = get(e.unit);
        if (!u) break;
        playImpact(e.skill.fx, this.scene(u, e.targets, e.index, e.last, e.skill.hits));
        audio.play(IMPACT_SFX[e.skill.fx] ?? "hit");
        break;
      }
      case "ko": {
        const u = get(e.unit);
        if (!u) break;
        const s = this.spot(u);
        const g = ELEMENT[u.spec.element];
        fx.burst(s.x, s.y - s.h * 0.4, u.spec.boss ? 90 : 26, [g.mid, g.light, [255, 255, 255]], { speed: u.spec.boss ? 480 : 220, gravity: -60, life: 1.1, spread: 40 });
        if (u.spec.side === 1) fx.burst(s.x, s.y - 40, u.spec.boss ? 40 : 7, [[255, 214, 80], [255, 246, 170]], { up: 260, gravity: 800, speed: 200, size: 7, life: 0.9 });
        if (u.spec.boss) {
          fx.setFlash([255, 255, 255], 0.9, 1.4);
          fx.shake = 24;
          audio.play("boom");
        }
        audio.play("ko");
        break;
      }
      case "transform": {
        const u = get(e.unit);
        if (!u) break;
        const s = this.spot(u);
        const bossDef = ENEMY[e.to];
        const conf = e.kind === "gel"
          ? { colors: [[140, 220, 255], [220, 248, 255], [90, 170, 240]] as Rgb[], text: "Il gèle ! Des cristaux poussent sur son corps…", sfx: "ice" as Sfx }
          : e.kind === "wendigo"
            ? { colors: [[190, 160, 255], [255, 255, 255], [120, 90, 180]] as Rgb[], text: "Ses bois poussent… le Wendigo se réveille !", sfx: "boom" as Sfx }
            : { colors: [[255, 120, 90], [255, 214, 80], [255, 80, 80]] as Rgb[], text: "Il s'envole en criant et appelle l'essaim !", sfx: "legend" as Sfx };
        fx.setFlash(conf.colors[1], 0.75, 1.8);
        fx.shake = Math.max(fx.shake, 16);
        fx.glow(s.x, s.y - s.h * 0.45, 340, conf.colors[0], 0.9, 0, false, 0.7);
        fx.ring(s.x, s.y - s.h * 0.35, 24, 230, conf.colors[0], { width: 8, dur: 0.9 });
        fx.burst(s.x, s.y - s.h * 0.45, 70, conf.colors, { speed: 420, gravity: e.kind === "gel" ? 160 : -40, life: 1.3, size: 8 });
        fx.beam(s.x, s.y, 170, conf.colors[0], { dur: 1.1 });
        this.focus(s.x + 60, s.y - s.h * 0.4, 1.22, 0.9);
        this.float(s.x, s.y - s.h - 24, bossDef?.name ?? e.to, "#ffffff", 40);
        this.float(s.x, s.y - s.h - 58, conf.text, "#ffe9a8", 26);
        audio.play(conf.sfx);
        break;
      }
      case "revive": {
        const u = get(e.unit);
        if (!u) break;
        fx.beam(u.x, u.y, 150, [255, 200, 90], { dur: 1 });
        fx.burst(u.x, u.y - 60, 40, [[255, 210, 90], [255, 120, 50]], { shape: "leaf", gravity: -40, life: 1.3 });
        this.float(u.x, u.y - 150, "Renaissance !", "#ffcf6b", 34);
        audio.play("legend");
        break;
      }
      case "charge":
        audio.play("charge");
        break;
      case "break": {
        const u = get(e.unit);
        if (!u) break;
        const s = this.spot(u);
        fx.setFlash([255, 255, 255], 0.6, 2.6);
        fx.shake = 18;
        fx.burst(s.x, s.y - s.h * 0.5, 50, [[220, 180, 255], [255, 255, 255], [160, 110, 255]], { speed: 480, size: 9 });
        this.float(s.x, s.y - s.h * 0.9, "RUPTURE !", "#e7c4ff", 56);
        audio.play("break");
        break;
      }
      case "cover": {
        const g = get(e.guard);
        if (!g) break;
        const s = this.spot(g);
        fx.ring(s.x, s.y - s.h * 0.4, 40, 96, [140, 210, 255], { width: 5, dur: 0.36 });
        fx.burst(s.x, s.y - s.h * 0.4, 6, [[170, 225, 255], [255, 255, 255]], { speed: 150, size: 5 });
        this.float(s.x, s.y - s.h * 0.95, `-${e.amount}`, "#9fdcff", 20);
        break;
      }
      case "reaction": {
        const t = get(e.target);
        const def = REACTIONS.find((r) => r.key === e.key);
        if (!t || !def) break;
        const s = this.spot(t);
        const col = def.color;
        const rgb = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)] as [number, number, number];
        fx.glow(s.x, s.y - s.h * 0.45, 260, rgb, 0.5, 0, false, 0.6);
        fx.ring(s.x, s.y - s.h * 0.45, 16, 190, rgb, { width: 8, dur: 0.5 });
        fx.burst(s.x, s.y - s.h * 0.45, 26, [rgb, [255, 255, 255]], { speed: 380, size: 8, gravity: 90 });
        fx.shake = Math.max(fx.shake, 9);
        this.float(s.x, s.y - s.h * 1.05, def.name, col, 30);
        audio.play(e.key === "crepuscule" || e.key === "choc" ? "boom" : "bolt");
        break;
      }
      case "relic": {
        const u = get(e.unit);
        if (!u) break;
        const s = this.spot(u);
        const c = RELIC_RGB[e.key];
        const hits = e.targets.flatMap((id) => (get(id) ? [this.spot(get(id)!)] : []));
        const at = (t: Spot) => t.y - t.h * 0.45;
        fx.ring(s.x, s.y, 20, 120, c, { width: 5, dur: 0.5 });
        this.float(s.x, s.y - s.h * 1.12, RELIC[e.key].name, RELIC[e.key].color, 21);
        switch (e.key) {
          case "orage":
            hits.reduce((a, b) => { fx.bolt(a.x, at(a), b.x, at(b), c, { width: 6, jag: 30 }); return b; }, s);
            for (const t of hits) fx.burst(t.x, at(t), 14, [c, [255, 255, 255]], { shape: "streak", speed: 340, gravity: 0 });
            audio.play("bolt");
            break;
          case "meteore": {
            const x = hits.reduce((a, t) => a + t.x, 0) / Math.max(1, hits.length);
            const y = Math.max(...hits.map((t) => t.y), s.y - 40);
            fx.setTint([70, 16, 4], 0.34, 0.7);
            fx.comet(x - 420, -160, x, y - 10, 0.42, 96, [[255, 140, 50], [255, 244, 190]], 0, () => {
              fx.glow(x, y - 30, 520, [255, 150, 60], 0.5);
              fx.ring(x, y, 20, 420, [255, 180, 90], { width: 12, dur: 0.7 });
              fx.burst(x, y - 20, 60, [[255, 140, 50], [255, 236, 150], [90, 40, 30]], { speed: 560, up: 180, size: 10 });
              fx.shake = 20;
              audio.play("boom");
            });
            break;
          }
          case "phenix":
            fx.beam(s.x, s.y, 190, c, { dur: 1.1 });
            fx.burst(s.x, at(s), 60, [[255, 210, 90], [255, 110, 40], [255, 250, 210]], { shape: "leaf", gravity: -60, speed: 340, life: 1.5 });
            break;
          case "aurore":
            for (const t of hits) { fx.ring(t.x, t.y, 92, 58, c, { width: 6, dur: 0.8 }); fx.ring(t.x, at(t), 70, 100, [190, 160, 255], { width: 3, flat: 0.9, dur: 0.6, back: false }); for (let i = 0; i < 8; i++) fx.spawn({ x: t.x + rnd(-70, 70), y: t.y - rnd(0, 40), vy: rnd(-170, -70), life: rnd(0.6, 1.1), size: 5, color: pickOne([c, [190, 160, 255], [160, 220, 255]] as Rgb[]), shape: "star" }); }
            audio.play("ice");
            break;
          case "temps":
            for (const [r0, r1] of [[150, 30], [110, 20], [70, 10]]) fx.ring(s.x, at(s), r0, r1, c, { width: 4, flat: 1, dur: 0.6, back: false });
            audio.play("ready");
            break;
          case "neant":
            fx.setTint([10, 0, 26], 0.72, 1.1);
            fx.ring(s.x, at(s), 20, 900, c, { width: 14, flat: 0.6, dur: 0.9, back: false });
            for (const t of hits) { fx.spikes(t.x, t.y, 7, 120, [[60, 128, 208], [128, 206, 250], [232, 252, 255]], { spread: 66, dur: 1.3 }); fx.glow(t.x, at(t), 220, c, 0.6, 0, false, 0.6); }
            fx.shake = 14;
            audio.play("break");
            break;
          case "singularite": {
            const [first, ...rest] = hits;
            if (!first) break;
            for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28; fx.spawn({ x: first.x + Math.cos(a) * 150, y: at(first) + Math.sin(a) * 110, life: 0.5, size: 6, color: c, to: [40, 0, 90], pull: { x: first.x, y: at(first), force: 2600, swirl: 1500 } }); }
            fx.ring(first.x, at(first), 120, 10, c, { width: 7, flat: 0.8, dur: 0.35, back: false });
            for (const t of rest) fx.bolt(first.x, at(first), t.x, at(t), c, { width: 4 });
            audio.play("whoosh");
            break;
          }
          case "genese":
            hits.forEach((t, i) => { fx.beam(t.x, t.y, 80, PRISM[i % 7], { dur: 0.6 }); fx.burst(t.x, at(t), 18, [PRISM[i % 7], PRISM[(i + 3) % 7], [255, 255, 255]], { shape: "star", speed: 300, gravity: 20 }); });
            audio.play("reveal");
            break;
        }
        break;
      }
      case "lawWarn":
        audio.play("charge");
        fx.setTint(({ eruption: [70, 14, 4], jugement: [70, 50, 10], pluie: [20, 8, 70], eclipse: [30, 0, 8], prisme: [30, 14, 60] } as Record<string, Rgb>)[e.law.key], 0.3, 1.5);
        break;
      case "law": {
        const hits = e.targets.flatMap((id) => (get(id) ? [this.spot(get(id)!)] : []));
        const at = (t: Spot) => t.y - t.h * 0.45;
        switch (e.key) {
          case "eruption":
            hits.forEach((t, i) => fx.comet(t.x + rnd(-240, 240), -140, t.x, t.y - 14, 0.5, 52, [[255, 120, 40], [255, 236, 160]], i * 0.04, () => {
              fx.burst(t.x, t.y - 20, 26, [[255, 130, 40], [255, 226, 120], [80, 30, 24]], { speed: 360, up: 160, gravity: 700, size: 9 });
              fx.ring(t.x, t.y, 10, 170, [255, 150, 60], { width: 7 });
              fx.shake = Math.max(fx.shake, 13);
              audio.play("boom");
            }));
            break;
          case "jugement":
            hits.forEach((t, i) => { fx.beam(t.x, t.y, 170, i ? [255, 214, 90] : [170, 255, 210], { dur: 0.9, soft: !i }); fx.burst(t.x, at(t), 30, [[255, 236, 160], [255, 255, 255]], { shape: "star", speed: 300, gravity: -30 }); });
            fx.setFlash([255, 248, 220], 0.4, 2.4);
            fx.shake = 10;
            audio.play("bolt");
            break;
          case "pluie":
            fx.setTint([16, 6, 66], 0.55, 1.2);
            for (let i = 0; i < 16; i++) fx.comet(rnd(200, 1100), -120, rnd(140, 860), rnd(400, 520), 0.5, rnd(16, 30), [pickOne([[140, 230, 255], [255, 150, 235]] as Rgb[]), [255, 255, 255]], rnd(0, 0.35), () => undefined);
            for (const t of hits) fx.comet(t.x + 260, -120, t.x, at(t), 0.55, 40, [[190, 220, 255], [255, 255, 255]], 0.05, () => { fx.burst(t.x, at(t), 20, [[150, 230, 255], [255, 160, 240], [255, 255, 255]], { shape: "star", speed: 320 }); fx.ring(t.x, t.y, 10, 130, [170, 220, 255], { width: 5 }); });
            fx.shake = 8;
            audio.play("reveal");
            break;
          case "eclipse":
            fx.setTint([12, 0, 6], 0.8, 1.6);
            fx.ring(480, 150, 40, 1100, [255, 70, 50], { width: 16, flat: 0.8, dur: 1.1, back: true });
            for (const t of hits) { fx.beam(t.x, t.y, 80, [255, 60, 60], { dur: 0.8, delay: 0.45 }); for (let i = 0; i < 9; i++) fx.spawn({ x: t.x + rnd(-40, 40), y: at(t) + rnd(-40, 40), life: 1.1, size: 7, color: [255, 90, 70], to: [40, 0, 20], pull: { x: 480, y: 120, force: 900, swirl: 200 } }); }
            fx.shake = 12;
            audio.play("boom");
            break;
          case "prisme":
            PRISM.forEach((c, i) => fx.ring(480, 440, 20, 900, c, { width: 9, dur: 0.9, delay: i * 0.07, back: i % 2 === 0 }));
            hits.forEach((t, i) => { fx.beam(t.x, t.y, 90, PRISM[i % 7], { dur: 0.7 }); fx.burst(t.x, at(t), 18, [PRISM[i % 7], [255, 255, 255]], { shape: "star", speed: 320, gravity: 10 }); });
            fx.setFlash([255, 250, 255], 0.35, 2.4);
            audio.play("epic");
            break;
        }
        break;
      }
      case "counter": {
        const u = get(e.unit);
        if (!u) break;
        const s = this.spot(u);
        fx.ring(s.x, s.y - s.h * 0.4, 30, 150, [255, 240, 170], { width: 7, dur: 0.4, back: false });
        fx.burst(s.x, s.y - s.h * 0.5, 14, [[255, 246, 200], [255, 200, 90]], { speed: 300, shape: "streak" });
        this.float(s.x, s.y - s.h * 1.1, "Parade !", "#ffe89a", 32);
        audio.play("ready");
        break;
      }
      case "galop": {
        this.galopT = 1.4;
        const g = ELEMENT[e.element];
        fx.setTint(g.deep, 0.4, 1.5);
        fx.ring(480, 470, 40, 900, g.mid, { width: 16, dur: 0.9, back: true });
        for (const u of e.units) {
          const unit = get(u);
          if (!unit) continue;
          const s = this.spot(unit);
          fx.comet(s.x - 320, s.y - 20, 1180, s.y - 20, 0.62, 40, [g.mid, g.light], 0.05 * u, () => fx.dust(s.x + 200, s.y, 10));
          fx.burst(s.x, s.y - 10, 14, [g.mid, g.light], { speed: 260, up: 60, gravity: 500 });
        }
        fx.shake = Math.max(fx.shake, 12);
        audio.play("gallop");
        audio.play("neigh");
        this.focus(560, 430, 1.12, 1);
        break;
      }
      case "galopImpact": {
        const g = ELEMENT[e.element];
        for (const id of e.targets) {
          const t = get(id);
          if (!t) continue;
          const s = this.spot(t);
          fx.slash(s.x, s.y - s.h * 0.45, 240, g.light, rnd(-1.2, 1.2), 0.3);
          fx.burst(s.x, s.y - s.h * 0.45, 18, [g.mid, g.light, [255, 255, 255]], { speed: 420, size: 8 });
          fx.glow(s.x, s.y - s.h * 0.45, 220, g.mid, 0.35, 0, false, 0.5);
        }
        fx.shake = Math.max(fx.shake, 15);
        fx.setFlash(g.light, 0.24, 4);
        audio.play("boom");
        break;
      }
      case "travel":
        audio.play("gallop");
        break;
      case "ready":
        audio.play("ready");
        break;
      default:
        break;
    }
  }

  private scene(u: Unit, targets: readonly number[], index: number, last: boolean, hits: number): SkillScene {
    const flip = u.spec.side === 1;
    return {
      fx: this.fx,
      caster: this.spot(u),
      targets: targets.flatMap((id) => (this.engine.unit(id) ? [this.spot(this.engine.unit(id)!)] : [])),
      allies: this.engine.side(u.spec.side).map((a) => this.spot(a)),
      dir: flip ? -1 : 1,
      glow: ELEMENT[u.spec.element],
      index,
      last,
      hits,
      ghost: (c, x, y, color, alpha, scale, time) => {
        const clip = this.clip(u, "run");
        if (clip) drawTinted(c, clip, frameAt(clip, time), x / 2, y / 2, color, alpha, flip, scale / 2);
      },
    };
  }

  /** Répartit les chiffres d'une même cible en éventail pour qu'ils restent lisibles. */
  private fan(id: number, wide: boolean): [number, number] {
    const s = this.stacks.get(id);
    const n = s && this.clock - s.at < 0.55 ? s.n + 1 : 0;
    this.stacks.set(id, { n, at: this.clock });
    const step = wide ? 46 : 24;
    return [[0, -1, 1, -2, 2][n % 5] * step, -(n % 4) * 26 - (n % 2) * 8];
  }

  private float(x: number, y: number, text: string, color: string, size: number): void {
    this.numbers.push({ x, y, vy: -120, text, color, size, age: 0, life: 0.95 });
    if (this.numbers.length > 44) this.numbers.shift();
  }

  /* ----------------------------------------------------------- Dessin */
  render(dt: number, sim: number): void {
    const { ctx, engine, fx, camera: cam } = this;
    this.clock += sim;
    this.galopT = Math.max(0, this.galopT - dt);
    emitAmbience(fx, this.region.ambience, dt, this.view);
    if (engine.phase === "travel") for (const u of engine.side(0)) if (Math.random() < 0.25) fx.dust(u.x - 40, u.y, 1);
    this.ambientStatus(dt);
    fx.update(dt);

    cam.hold -= dt;
    if (cam.hold <= 0) Object.assign(cam, { tx: 480, ty: 300, tz: 1 });
    const k = Math.min(1, dt * (cam.hold > 0 ? 9 : 5));
    cam.x += (cam.tx - cam.x) * k;
    cam.y += (cam.ty - cam.y) * k;
    cam.zoom += (cam.tz - cam.zoom) * k;
    if (Math.abs(cam.zoom - 1) < 0.004 && cam.tz === 1) cam.zoom = 1;

    const v = this.view;
    ctx.setTransform(v.k, 0, 0, v.k, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    const sx = fx.shake ? Math.round(rnd(-fx.shake, fx.shake)) : 0;
    const sy = fx.shake ? Math.round(rnd(-fx.shake, fx.shake) * 0.7) : 0;
    const halfW = v.w / 2 / cam.zoom;
    const halfH = v.h / 2 / cam.zoom;
    const cx = Math.min(v.x + v.w - halfW, Math.max(v.x + halfW, cam.x));
    const cy = Math.min(v.y + v.h - halfH, Math.max(v.y + halfH, cam.y));
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(halfW - cx + sx, halfH - cy + sy);
    this.backdrop.draw(ctx, v, engine.scroll, this.region.ground);
    fx.drawTint(ctx);
    fx.drawBack(ctx);

    const units = [...engine.units].sort((a, b) => a.y - b.y || a.id - b.id);
    for (const u of units) this.drawUnit(u);
    fx.drawFront(ctx);
    for (const u of units) if (u.alive && !u.spec.boss) this.drawBar(u);
    this.drawNumbers(dt);
    ctx.restore();
    fx.drawOverlay(ctx);
  }

  /** Particules continues des altérations d'état. */
  private ambientStatus(dt: number): void {
    for (const u of this.engine.units) {
      if (!u.alive) continue;
      const s = this.spot(u);
      for (const st of u.statuses) {
        if (Math.random() > dt * 14) continue;
        const x = s.x + rnd(-46, 46);
        const y = s.y - rnd(10, s.h * 0.8);
        if (st.kind === "brulure") this.fx.spawn({ x, y, vy: rnd(-90, -40), life: 0.6, size: 7, color: [255, 170, 60], to: [200, 30, 20] });
        else if (st.kind === "poison") this.fx.spawn({ x, y, vy: rnd(-40, -14), life: 0.8, size: 6, color: [150, 230, 90], to: [60, 110, 40] });
        else if (st.kind === "ralenti") this.fx.spawn({ x, y, vy: rnd(10, 30), life: 0.8, size: 4, color: [190, 230, 255], shape: "flake" });
        else if (st.kind === "brise") this.fx.spawn({ x, y, vy: rnd(40, 90), life: 0.5, size: 5, color: [190, 110, 230], shape: "streak" });
        else if (st.kind === "atk") this.fx.spawn({ x, y: s.y, vy: rnd(-150, -80), life: 0.6, size: 4, color: [255, 150, 90] });
      }
      if (u.charge && Math.random() < dt * 60) {
        const a = Math.random() * 6.28;
        const cy = s.y - s.h * 0.5;
        this.fx.spawn({ x: s.x + Math.cos(a) * 210, y: cy + Math.sin(a) * 150, life: 0.9, size: 7, color: [200, 110, 255], to: [255, 200, 255], pull: { x: s.x, y: cy, force: 1100, swirl: 240 } });
      }
      const stage = u.spec.side === 0 ? u.spec.stage : u.spec.elite ? 1 : 0;
      if (stage && Math.random() < dt * 7 * stage) {
        const g = ELEMENT[u.spec.element];
        this.fx.spawn({ x: s.x + rnd(-62, 62), y: s.y - rnd(0, s.h * 0.8), vy: rnd(-60, -20), life: rnd(0.6, 1.2), size: 4, color: g.mid, to: g.light, shape: stage > 1 ? "star" : "px", back: Math.random() < 0.5 });
      }
    }
  }

  private drawUnit(u: Unit): void {
    const { ctx } = this;
    const flip = u.spec.side === 1;
    let anim: AnimName = "idle";
    let time = this.clock + u.id * 0.41;
    let alpha = 1;
    const frozen = u.statuses.some((s) => s.kind === "gel");
    const dazed = u.statuses.some((s) => s.kind === "etourdi");
    switch (u.state) {
      case "enter":
      case "travel":
      case "dash":
        anim = "run";
        break;
      case "strike":
        anim = "attack";
        time = u.t * 1.05;
        break;
      case "cast":
      case "transform":
        anim = "cast";
        time = u.t;
        break;
      case "return":
        anim = "run";
        time = 0.49;
        break;
      case "ko":
        anim = "ko";
        time = u.t;
        // Un ennemi de Noël à terre en attente de transformation reste bien visible sur le terrain.
        alpha = u.pendingTransform ? 0.96 : Math.max(0, 1 - Math.max(0, u.t - 0.45) * 2.2);
        break;
      default:
        if (u.hurt > 0) {
          anim = "hit";
          time = 0.3 - u.hurt;
        }
    }
    // Le troupeau se cabre pour saluer la victoire.
    const cheer = this.engine.phase === "end" && this.engine.won && flip === false && u.state === "idle";
    if (cheer) {
      anim = "cast";
      time = Math.max(0, this.engine.phaseTime - 0.15 - u.spec.slot * 0.09);
    }
    if (this.galopT > 0 && u.spec.side === 0 && u.alive && u.state === "cast") {
      anim = "run";
      time = this.clock * 1.4;
    }
    if (u.charge) {
      anim = "cast";
      time = 0.28 + (Math.floor(this.clock * 12) % 3) * 0.05;
    }
    if (alpha <= 0) return;
    const clip = this.clip(u, anim);
    if (!clip) return;
    if (frozen) time = 0;
    if (anim === "cast" && !u.charge && !cheer) time *= clip.frames.length / clip.fps / 0.95;
    if (anim === "attack") time *= clip.frames.length / clip.fps / 0.55;
    const f = frameAt(clip, time);
    const x = Math.round(u.x);
    const y = Math.round(u.y - u.z);
    ctx.save();
    ctx.globalAlpha = alpha;
    drawShadow(ctx, x, u.y, (u.spec.boss ? 250 : 150) * (1 - u.z / 160), 0.42);
    const g = ELEMENT[u.spec.element];
    if (u.spec.stage || u.spec.elite || u.charge) {
      const c = u.charge ? ([190, 90, 255] as Rgb) : u.spec.elite ? ([255, 90, 90] as Rgb) : g.mid;
      const size = (u.spec.boss ? 460 : 270) * (1 + Math.sin(this.clock * (u.charge ? 12 : 3)) * 0.05);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = alpha * (u.charge ? 0.6 : 0.16 + u.spec.stage * 0.1);
      ctx.drawImage(glowSprite(c, true), x - size / 2, y - size * 0.72, size, size);
      ctx.restore();
    }
    drawFrame(ctx, clip, f, x, y, flip);
    if (u.pendingTransform) {
      // Anneau pulsant au sol : l'ennemi à terre attend la fin de la vague pour se transformer.
      const pulse = 1 + Math.sin(this.clock * 5) * 0.12;
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y - 4, (u.spec.boss ? 150 : 96) * pulse, (u.spec.boss ? 150 : 96) * pulse * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (u.hurt > 0.2) drawTinted(ctx, clip, f, x, y, "#ffffff", 0.72, flip);
    if (frozen) drawTinted(ctx, clip, f, x, y, "#8fdcff", 0.5, flip);
    if (u.charge) drawTinted(ctx, clip, f, x, y, "#c06bff", 0.22 + 0.2 * Math.sin(this.clock * 16), flip);
    if (u.shield > 0) {
      ctx.globalCompositeOperation = "lighter";
      drawTinted(ctx, clip, f, x, y, "#4fa8ff", 0.2 + 0.08 * Math.sin(this.clock * 6), flip);
    }
    ctx.restore();
    if (dazed && u.alive) {
      const top = y + (this.clip(u, "idle")?.frames[0].oy ?? -120) - 6;
      for (let i = 0; i < 4; i++) {
        const a = this.clock * 5 + (i * Math.PI) / 2;
        ctx.fillStyle = i % 2 ? "#ffe66b" : "#fff";
        ctx.fillRect(Math.round(x + (flip ? -40 : 40) + Math.cos(a) * 34) - 3, Math.round(top + Math.sin(a) * 9) - 3, 6, 6);
      }
    }
  }

  private drawBar(u: Unit): void {
    const { ctx } = this;
    const idle = this.clip(u, "idle");
    const w = u.spec.elite ? 92 : 70;
    const x = Math.round(u.x - w / 2);
    const y = Math.round(u.y - u.z + (idle?.frames[0].oy ?? -140) - 16);
    const ratio = u.hp / u.maxHp;
    const shown = this.shown.get(u.id) ?? ratio;
    const next = shown + (ratio - shown) * 0.09;
    this.shown.set(u.id, Math.abs(next - ratio) < 0.003 ? ratio : next);
    ctx.fillStyle = "#0d0a22";
    ctx.fillRect(x - 3, y - 1, w + 6, 10);
    ctx.fillRect(x - 1, y - 3, w + 2, 14);
    ctx.fillStyle = "#33294d";
    ctx.fillRect(x, y, w, 8);
    ctx.fillStyle = "#fff3c4";
    ctx.fillRect(x, y, Math.round(w * Math.max(ratio, next)), 8);
    const c: readonly [string, string] = u.spec.side === 0 ? (ratio < 0.3 ? ["#ff9a3c", "#ffd08a"] : ["#43c95e", "#a9f58c"]) : ["#e23b4c", "#ff8f7d"];
    ctx.fillStyle = c[0];
    ctx.fillRect(x, y, Math.round(w * ratio), 8);
    ctx.fillStyle = c[1];
    ctx.fillRect(x, y, Math.round(w * ratio), 2);
    if (u.shield > 0) {
      ctx.fillStyle = "#9fe0ff";
      ctx.fillRect(x, y + 6, Math.round(w * Math.min(1, u.shield / (u.maxHp * 0.3))), 2);
    }
    // Pastille d'élément.
    const e = ELEMENT[u.spec.element];
    ctx.fillStyle = "#0d0a22";
    ctx.fillRect(x - 14, y - 3, 14, 14);
    ctx.fillStyle = css(e.mid);
    ctx.fillRect(x - 12, y - 1, 10, 10);
    ctx.fillStyle = css(blend(e.mid, [255, 255, 255], 0.55));
    ctx.fillRect(x - 12, y - 1, 10, 3);
    if (u.spec.side === 0 && u.spec.skill) {
      ctx.fillStyle = "#0d0a22";
      ctx.fillRect(x - 1, y + 9, w + 2, 6);
      ctx.fillStyle = u.energy >= 100 && Math.floor(this.clock * 6) % 2 ? "#ffffff" : "#ffc83a";
      ctx.fillRect(x, y + 10, Math.round((w * u.energy) / 100), 3);
    }
  }

  private drawNumbers(dt: number): void {
    const { ctx } = this;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "miter";
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.age += dt;
      if (n.age >= n.life) {
        this.numbers.splice(i, 1);
        continue;
      }
      const k = n.age / n.life;
      n.y += n.vy * dt;
      n.vy *= 1 - dt * 3.4;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.75 : k < 0.24 ? 1.35 - ((k - 0.12) / 0.12) * 0.35 : 1;
      ctx.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
      ctx.font = `400 ${Math.round(n.size * pop)}px ${NUMBER_FONT}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#130b2b";
      ctx.strokeText(n.text, Math.round(n.x), Math.round(n.y));
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, Math.round(n.x), Math.round(n.y));
    }
    ctx.globalAlpha = 1;
  }
}
