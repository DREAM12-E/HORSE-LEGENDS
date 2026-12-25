/**
 * Effets visuels : particules et formes animées. Tout ce qui est vectoriel est
 * dessiné sur un calque 480×270 puis agrandi sans lissage, ce qui conserve le
 * grain pixel art du jeu.
 */
import type { Rgb } from "../data/core";

export const FX_W = 480;
export const FX_H = 270;

export const css = (c: Rgb, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
export const pickOne = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export type ParticleShape = "px" | "leaf" | "flake" | "streak" | "star" | "puff";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  age: number;
  life: number;
  size: number;
  shrink: boolean;
  color: Rgb;
  to: Rgb;
  glow: boolean;
  shape: ParticleShape;
  sway: number;
  phase: number;
  alpha: number;
  back: boolean;
  /** Point d'attraction optionnel (vortex, aspiration). */
  pull?: { x: number; y: number; force: number; swirl: number };
}

export interface Effect {
  t: number;
  delay: number;
  dur: number;
  back?: boolean;
  /** Mélange normal au lieu d'additif. */
  solid?: boolean;
  draw?: (c: CanvasRenderingContext2D, p: number, t: number) => void;
  update?: (dt: number, p: number) => void;
  start?: () => void;
}

const MAX_PARTICLES = 1400;

function layer(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = FX_W;
  c.height = FX_H;
  return [c, c.getContext("2d")!];
}

const glows = new Map<string, HTMLCanvasElement>();
/** Halo radial en paliers, mis en cache par couleur ; `fine` pour les très grands halos. */
export function glowSprite(color: Rgb, fine = false): HTMLCanvasElement {
  const n = fine ? 256 : 64;
  const steps = fine ? 14 : 7;
  const id = `${color.map((v) => v >> 3).join()}:${n}`;
  let c = glows.get(id);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d")!;
    const d = g.createImageData(n, n);
    const half = n / 2;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const r = Math.hypot(x - half + 0.5, y - half + 0.5) / half;
        const dither = ((x + y) & 1) * 0.05;
        const v = Math.max(0, Math.round((1 - r - dither) * steps) / steps);
        const i = (y * n + x) * 4;
        const white = Math.max(0, v - 0.6) * 1.6;
        d.data[i] = color[0] + (255 - color[0]) * white;
        d.data[i + 1] = color[1] + (255 - color[1]) * white;
        d.data[i + 2] = color[2] + (255 - color[2]) * white;
        d.data[i + 3] = v * v * 255;
      }
    g.putImageData(d, 0, 0);
    glows.set(id, c);
  }
  return c;
}

export class FxWorld {
  readonly particles: Particle[] = [];
  readonly effects: Effect[] = [];
  private readonly back = layer();
  private readonly front = layer();
  private readonly solid = layer();
  /** Animations réduites : secousses et éclairs fortement atténués. */
  private readonly calm = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private tremor = 0;
  get shake(): number {
    return this.tremor;
  }
  set shake(v: number) {
    this.tremor = this.calm ? Math.min(v, 1.5) : v;
  }
  flash: { color: Rgb; a: number; decay: number } | null = null;
  tint: { color: Rgb; a: number; target: number; hold: number } | null = null;

  /* ------------------------------------------------------- Particules */
  spawn(p: Partial<Particle> & { x: number; y: number; color: Rgb }): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      vx: 0, vy: 0, gravity: 0, drag: 0, age: 0, life: 0.8, size: 4, shrink: true, to: p.color, glow: true, shape: "px", sway: 0, phase: Math.random() * 6.28, alpha: 1, back: false, ...p,
    });
  }

  burst(x: number, y: number, n: number, colors: readonly Rgb[], o: { speed?: number; up?: number; life?: number; size?: number; gravity?: number; shape?: ParticleShape; glow?: boolean; drag?: number; spread?: number } = {}): void {
    const { speed = 220, up = 0, life = 0.7, size = 5, gravity = 260, shape = "px", glow = true, drag = 1.6, spread = 10 } = o;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.25 + Math.random() * 0.75);
      const c = pickOne(colors);
      this.spawn({ x: x + rnd(-spread, spread), y: y + rnd(-spread, spread), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - up, gravity, drag, life: life * rnd(0.6, 1.3), size: size * rnd(0.6, 1.4), color: c, to: blend(c, [30, 20, 50], 0.4), shape, glow, sway: shape === "leaf" ? 30 : 0 });
    }
  }

  dust(x: number, y: number, n: number, color: Rgb = [196, 172, 140]): void {
    for (let i = 0; i < n; i++) this.spawn({ x: x + rnd(-26, 26), y: y + rnd(-4, 4), vx: rnd(-70, 70), vy: rnd(-50, -8), gravity: 40, drag: 2.4, life: rnd(0.35, 0.8), size: rnd(5, 11), color, to: color, glow: false, shape: "puff", alpha: 0.55 });
  }

  /* ------------------------------------------------------- Formes */
  add(e: Partial<Effect> & { dur: number }): void {
    this.effects.push({ t: 0, delay: 0, ...e });
  }

  at(delay: number, start: () => void): void {
    this.add({ delay, dur: 0.01, start });
  }

  glow(x: number, y: number, r: number, color: Rgb, dur = 0.4, delay = 0, back = false, strength = 1): void {
    const img = glowSprite(color, r > 170);
    this.add({ delay, dur, back, draw: (c, p) => {
      const s = (r / 2) * (0.7 + 0.5 * p) * 2;
      c.globalAlpha = (1 - p) ** 1.3 * strength;
      c.drawImage(img, x / 2 - s / 2, y / 2 - s / 2, s, s);
    } });
  }

  ring(x: number, y: number, r0: number, r1: number, color: Rgb, o: { dur?: number; width?: number; flat?: number; delay?: number; back?: boolean } = {}): void {
    const { dur = 0.55, width = 5, flat = 0.34, delay = 0, back = true } = o;
    this.add({ delay, dur, back, draw: (c, p) => {
      const e = 1 - (1 - p) ** 3;
      const r = (r0 + (r1 - r0) * e) / 2;
      c.globalAlpha = 1 - p;
      c.strokeStyle = css(color);
      c.lineWidth = Math.max(1, width * (1 - p));
      c.beginPath();
      c.ellipse(x / 2, y / 2, r, r * flat, 0, 0, Math.PI * 2);
      c.stroke();
    } });
  }

  /** Cercle runique au sol sous un lanceur de compétence. */
  rune(x: number, y: number, r: number, color: Rgb, dur = 1): void {
    this.add({ dur, back: true, draw: (c, p, t) => {
      const a = Math.min(1, p * 6, (1 - p) * 4);
      c.save();
      c.translate(x / 2, y / 2);
      c.scale(1, 0.34);
      c.globalAlpha = a;
      c.strokeStyle = css(color);
      c.lineWidth = 1.6;
      const R = (r / 2) * Math.min(1, 0.5 + p * 4);
      for (const k of [1, 0.82, 0.45]) {
        c.beginPath();
        c.arc(0, 0, R * k, 0, Math.PI * 2);
        c.stroke();
      }
      c.rotate(t * 1.6);
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(R * 0.45, 0);
        c.lineTo(R * 0.82, 0);
        c.moveTo(R * 0.9, -R * 0.06);
        c.lineTo(R * 0.9, R * 0.06);
        c.stroke();
      }
      c.beginPath();
      for (let i = 0; i <= 6; i++) {
        const b = (i * Math.PI * 2 * 2) / 6 + (i > 2 ? Math.PI / 3 : 0);
        if (i === 0 || i === 3) c.moveTo(Math.cos(b) * R * 0.8, Math.sin(b) * R * 0.8);
        else c.lineTo(Math.cos(b) * R * 0.8, Math.sin(b) * R * 0.8);
      }
      c.stroke();
      c.restore();
    } });
  }

  bolt(x0: number, y0: number, x1: number, y1: number, color: Rgb, o: { dur?: number; width?: number; delay?: number; jag?: number } = {}): void {
    const { dur = 0.26, width = 4, delay = 0, jag = 26 } = o;
    let path: [number, number][] = [];
    let seedAt = -1;
    this.add({ delay, dur, draw: (c, p, t) => {
      const slot = Math.floor(t / 0.05);
      if (slot !== seedAt) {
        seedAt = slot;
        const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 34));
        path = Array.from({ length: n + 1 }, (_, i) => {
          const k = i / n;
          const off = i === 0 || i === n ? 0 : rnd(-jag, jag);
          return [(x0 + (x1 - x0) * k + off) / 2, (y0 + (y1 - y0) * k + off * 0.3) / 2];
        });
      }
      const line = (w: number, s: string) => {
        c.strokeStyle = s;
        c.lineWidth = w;
        c.lineJoin = "miter";
        c.beginPath();
        path.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      c.globalAlpha = 1 - p * p;
      line(width * 1.7, css(color, 0.35));
      line(width * 0.8, css(color));
      line(Math.max(1, width * 0.35), "#fff");
    } });
  }

  beam(x: number, y: number, w: number, color: Rgb, o: { dur?: number; delay?: number; top?: number; soft?: boolean } = {}): void {
    const { dur = 0.6, delay = 0, top = -20, soft = false } = o;
    const force = soft ? 0.34 : 1;
    this.add({ delay, dur, draw: (c, p, t) => {
      const k = p < 0.18 ? p / 0.18 : (1 - (p - 0.18) / 0.82) ** 0.8;
      const W = (w / 2) * k;
      for (const [f, a, s] of [[1.6, 0.22, css(color)], [1, 0.5, css(color)], [0.45, 0.95, "#fff"]] as const) {
        c.globalAlpha = a * k * force;
        c.fillStyle = s;
        const j = Math.sin(t * 46) * 0.8;
        c.fillRect(x / 2 - (W * f) / 2 + j, top / 2, W * f, (y - top) / 2);
      }
      c.globalAlpha = k * force;
      c.drawImage(glowSprite(color), x / 2 - w * 0.62, y / 2 - w * 0.3, w * 1.24, w * 0.6);
    } });
  }

  slash(x: number, y: number, size: number, color: Rgb, angle = -0.6, dur = 0.24): void {
    this.add({ dur, draw: (c, p) => {
      const r = size / 2;
      c.save();
      c.translate(x / 2, y / 2);
      c.rotate(angle);
      c.globalAlpha = 1 - p ** 2;
      const a0 = -1.9 + p * 1.7;
      const span = 1.7 * (1 - p * 0.6);
      for (const [w, s] of [[0.34, css(color, 0.55)], [0.18, css(color)], [0.07, "#fff"]] as const) {
        c.fillStyle = s;
        c.beginPath();
        c.arc(0, 0, r, a0, a0 + span);
        c.arc(r * w * 0.4, 0, r * (1 - w), a0 + span, a0, true);
        c.fill();
      }
      c.restore();
    } });
  }

  /** Cristaux, piques ou roches jaillissant du sol. */
  spikes(x: number, y: number, n: number, height: number, ramp: readonly [Rgb, Rgb, Rgb], o: { dur?: number; delay?: number; spread?: number } = {}): void {
    const { dur = 0.95, delay = 0, spread = 70 } = o;
    const items = Array.from({ length: n }, (_, i) => ({ dx: ((i + 0.5) / n - 0.5) * spread * 2 + rnd(-6, 6), dy: rnd(-7, 9), h: height * rnd(0.55, 1.1), w: rnd(9, 17), lean: rnd(-0.28, 0.28), at: rnd(0, 0.12) })).sort((a, b) => a.dy - b.dy);
    this.add({ delay, dur, solid: true, draw: (c, p) => {
      for (const s of items) {
        const k = Math.min(1, Math.max(0, (p - s.at) * 9));
        const out = p > 0.75 ? (p - 0.75) * 4 : 0;
        const H = (s.h / 2) * (1 - (1 - k) ** 3) * (1 - out);
        if (H < 1) continue;
        const bx = (x + s.dx) / 2;
        const by = (y + s.dy) / 2;
        const w = s.w / 2;
        const tx = bx + s.lean * H;
        const poly = (pts: number[][], col: Rgb) => {
          c.fillStyle = css(col);
          c.beginPath();
          pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
          c.fill();
        };
        c.globalAlpha = 1;
        poly([[bx - w - 1, by + 1], [tx, by - H - 2], [bx + w + 1, by + 1]], blend(ramp[0], [10, 8, 24], 0.6));
        poly([[bx - w, by], [tx, by - H], [bx + w, by]], ramp[0]);
        poly([[bx - w, by], [tx, by - H], [bx + w * 0.15, by]], ramp[1]);
        poly([[bx - w, by], [tx, by - H], [bx - w * 0.45, by]], ramp[2]);
      }
    } });
  }

  comet(x0: number, y0: number, x1: number, y1: number, dur: number, size: number, colors: readonly [Rgb, Rgb], delay: number, land: () => void): void {
    let last = 0;
    this.add({ delay, dur, update: (dt, p) => {
      last += dt;
      if (last < 0.016) return;
      last = 0;
      const x = x0 + (x1 - x0) * p;
      const y = y0 + (y1 - y0) * p;
      for (let i = 0; i < 3; i++) this.spawn({ x: x + rnd(-size, size) * 0.3, y: y + rnd(-size, size) * 0.3, vx: (x0 - x1) * 0.12, vy: (y0 - y1) * 0.12, life: rnd(0.2, 0.5), size: size * rnd(0.25, 0.6), color: pickOne(colors), to: [80, 20, 20], drag: 2 });
    }, draw: (c, p) => {
      const x = (x0 + (x1 - x0) * p) / 2;
      const y = (y0 + (y1 - y0) * p) / 2;
      c.drawImage(glowSprite(colors[0]), x - size, y - size, size * 2, size * 2);
      c.fillStyle = css(colors[1]);
      c.beginPath();
      c.arc(x, y, size * 0.26, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fff";
      c.fillRect(x - size * 0.12, y - size * 0.14, size * 0.18, size * 0.18);
    } });
    this.at(delay + dur, land);
  }

  setTint(color: Rgb, a: number, hold: number): void {
    this.tint = { color, a: this.tint?.a ?? 0, target: a, hold };
  }
  setFlash(color: Rgb, a: number, decay = 3.2): void {
    const level = this.calm ? a * 0.25 : a;
    if (!this.flash || level > this.flash.a) this.flash = { color, a: level, decay };
  }

  /* ------------------------------------------------------- Mise à jour */
  update(dt: number): void {
    this.shake = Math.max(0, this.shake - this.shake * dt * 7 - dt * 2);
    if (this.flash) {
      this.flash.a -= dt * this.flash.decay;
      if (this.flash.a <= 0) this.flash = null;
    }
    if (this.tint) {
      const t = this.tint;
      t.hold -= dt;
      const goal = t.hold > 0 ? t.target : 0;
      t.a += (goal - t.a) * Math.min(1, dt * 6);
      if (t.hold <= 0 && t.a < 0.01) this.tint = null;
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      if (e.delay > 0) {
        e.delay -= dt;
        if (e.delay > 0) continue;
        e.start?.();
      } else if (e.t === 0) e.start?.();
      e.t += dt;
      e.update?.(dt, Math.min(1, e.t / e.dur));
      if (e.t >= e.dur) this.effects.splice(i, 1);
    }
    const ps = this.particles;
    let n = 0;
    for (const p of ps) {
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.pull) {
        const dx = p.pull.x - p.x;
        const dy = p.pull.y - p.y;
        const d = Math.max(12, Math.hypot(dx, dy));
        p.vx += ((dx / d) * p.pull.force - (dy / d) * p.pull.swirl) * dt;
        p.vy += ((dy / d) * p.pull.force + (dx / d) * p.pull.swirl) * dt;
        if (d < 14) p.age = p.life;
      }
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k + p.gravity * dt;
      p.x += (p.vx + (p.sway ? Math.sin(p.age * 3.4 + p.phase) * p.sway : 0)) * dt;
      p.y += p.vy * dt;
      ps[n++] = p;
    }
    ps.length = n;
  }

  /* ------------------------------------------------------- Dessin */
  private drawEffects(ctx: CanvasRenderingContext2D, back: boolean): void {
    let additive = false;
    let opaque = false;
    const [bc, b] = back ? this.back : this.front;
    const [sc, s] = this.solid;
    b.clearRect(0, 0, FX_W, FX_H);
    s.clearRect(0, 0, FX_W, FX_H);
    for (const e of this.effects) {
      if (e.delay > 0 || !e.draw || Boolean(e.back) !== back) continue;
      const c = e.solid ? s : b;
      c.save();
      if (!e.solid) c.globalCompositeOperation = "lighter";
      e.draw(c, Math.min(1, e.t / e.dur), e.t);
      c.restore();
      if (e.solid) opaque = true;
      else additive = true;
    }
    if (opaque) ctx.drawImage(sc, 0, 0, FX_W * 2, FX_H * 2);
    if (additive) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(bc, 0, 0, FX_W * 2, FX_H * 2);
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, back: boolean): void {
    ctx.save();
    for (const glow of [false, true]) {
      ctx.globalCompositeOperation = glow ? "lighter" : "source-over";
      for (const p of this.particles) {
        if (p.glow !== glow || p.back !== back) continue;
        const k = p.age / p.life;
        const size = Math.max(2, Math.round((p.shrink ? p.size * (1 - k * 0.8) : p.size) / 2) * 2);
        ctx.globalAlpha = p.alpha * (k < 0.12 ? k / 0.12 : 1 - Math.max(0, k - 0.6) * 2.5);
        ctx.fillStyle = css(blend(p.color, p.to, k));
        const x = Math.round(p.x / 2) * 2;
        const y = Math.round(p.y / 2) * 2;
        switch (p.shape) {
          case "leaf": {
            const f = Math.sin(p.age * 7 + p.phase);
            ctx.fillRect(x - size * Math.abs(f) * 0.9, y - size * 0.3, Math.max(2, size * 1.8 * Math.abs(f)), Math.max(2, size * 0.6));
            ctx.fillRect(x - size * 0.4, y - size * 0.6, Math.max(2, size * 0.8), Math.max(2, size * 1.1));
            break;
          }
          case "flake":
            ctx.fillRect(x - size, y - 1, size * 2, 2);
            ctx.fillRect(x - 1, y - size, 2, size * 2);
            break;
          case "streak": {
            const v = Math.hypot(p.vx, p.vy) || 1;
            const L = Math.min(46, v * 0.06);
            for (let i = 0; i < 4; i++) ctx.fillRect(Math.round((p.x - (p.vx / v) * L * i * 0.25) / 2) * 2, Math.round((p.y - (p.vy / v) * L * i * 0.25) / 2) * 2, size, Math.max(2, size * 0.6));
            break;
          }
          case "star": {
            const s2 = size * (0.7 + 0.5 * Math.sin(p.age * 12 + p.phase));
            ctx.fillRect(x - s2, y - 1, s2 * 2, 2);
            ctx.fillRect(x - 1, y - s2, 2, s2 * 2);
            ctx.fillRect(x - 2, y - 2, 4, 4);
            break;
          }
          case "puff":
            ctx.fillRect(x - size, y - size * 0.5, size * 2, size);
            ctx.fillRect(x - size * 0.6, y - size, size * 1.2, size * 1.8);
            break;
          default:
            ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
    }
    ctx.restore();
  }

  drawBack(ctx: CanvasRenderingContext2D): void {
    this.drawEffects(ctx, true);
    this.drawParticles(ctx, true);
  }

  drawFront(ctx: CanvasRenderingContext2D): void {
    this.drawEffects(ctx, false);
    this.drawParticles(ctx, false);
  }

  /** Éclairs et teintes débordent largement : ils couvrent tous les formats d'écran. */
  drawOverlay(ctx: CanvasRenderingContext2D): void {
    if (!this.flash) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.flash.a);
    ctx.fillStyle = css(this.flash.color);
    ctx.fillRect(-3000, -3000, 8000, 8000);
    ctx.restore();
  }

  drawTint(ctx: CanvasRenderingContext2D): void {
    if (!this.tint) return;
    ctx.save();
    ctx.globalAlpha = this.tint.a;
    ctx.fillStyle = css(this.tint.color);
    ctx.fillRect(-3000, -3000, 8000, 8000);
    ctx.restore();
  }
}
