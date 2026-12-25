/** Mise en scène des compétences : une chorégraphie par effet, bâtie sur FxWorld. */
import type { ElementInfo, Rgb } from "../data/core";
import type { SkillFx } from "../data/horses";
import { blend, css, glowSprite, pickOne, rnd, type FxWorld } from "./fx-world";

export interface Spot {
  x: number;
  y: number;
  h: number;
}

export interface SkillScene {
  fx: FxWorld;
  caster: Spot;
  targets: readonly Spot[];
  allies: readonly Spot[];
  /** 1 = vers la droite (alliés), -1 = vers la gauche (ennemis). */
  dir: 1 | -1;
  glow: ElementInfo;
  index: number;
  last: boolean;
  hits: number;
  ghost: (c: CanvasRenderingContext2D, x: number, y: number, color: string, alpha: number, scale: number, time: number) => void;
}

const GOLD: Rgb = [255, 214, 96];
const WHITE: Rgb = [255, 255, 255];
const ICE: readonly [Rgb, Rgb, Rgb] = [[62, 128, 208], [128, 206, 250], [232, 252, 255]];
const AMBER: readonly [Rgb, Rgb, Rgb] = [[168, 74, 14], [255, 158, 40], [255, 236, 150]];
const PINK: readonly Rgb[] = [[255, 178, 214], [255, 226, 240], [255, 140, 190], [255, 250, 220]];
const RAINBOW: readonly Rgb[] = [[255, 90, 90], [255, 160, 60], [255, 230, 90], [110, 240, 130], [90, 210, 255], [120, 130, 255], [220, 120, 255]];

const center = (list: readonly Spot[], fallback: Spot): Spot =>
  list.length ? { x: list.reduce((s, t) => s + t.x, 0) / list.length, y: list.reduce((s, t) => s + t.y, 0) / list.length, h: Math.max(...list.map((t) => t.h)) } : fallback;

const mid = (s: Spot) => s.y - s.h * 0.45;

function explosion(fx: FxWorld, x: number, y: number, size: number, colors: readonly Rgb[]): void {
  fx.glow(x, y, size * 2.4, colors[0], 0.42);
  fx.ring(x, y + size * 0.5, 10, size * 2, colors[0], { width: 7 });
  fx.burst(x, y, 26, colors, { speed: size * 4.4, up: 90, size: 7 });
  fx.dust(x, y + size * 0.5, 6, [90, 74, 80]);
}

/** Démarrage : cercle runique, montée d'énergie, puis décor propre à la compétence. */
export function playCast(kind: SkillFx, s: SkillScene): void {
  const { fx, caster, glow, dir } = s;
  const foes = center(s.targets, { x: caster.x + dir * 380, y: caster.y, h: 120 });
  fx.rune(caster.x, caster.y, 128, glow.mid, 1.15);
  fx.glow(caster.x, mid(caster), 300, glow.mid, 0.8, 0, true);
  for (let i = 0; i < 26; i++)
    fx.spawn({ x: caster.x + rnd(-80, 80), y: caster.y + rnd(-6, 6), vy: rnd(-260, -90), life: rnd(0.4, 1), size: rnd(4, 8), color: pickOne([glow.mid, glow.light]), to: glow.deep, back: Math.random() < 0.5 });

  const dark = (color: Rgb, a: number, hold: number) => fx.setTint(color, a, hold);
  switch (kind) {
    case "ruee":
    case "phenix": {
      const big = kind === "phenix";
      if (big) dark([60, 8, 10], 0.5, 1.9);
      const from = caster.x - dir * 260;
      const to = foes.x + dir * 460;
      fx.add({
        delay: 0.5, dur: big ? 1.05 : 0.6,
        update: (_dt, p) => {
          const x = from + (to - from) * p;
          for (let i = 0; i < (big ? 9 : 4); i++) fx.spawn({ x: x + rnd(-70, 60), y: foes.y - rnd(0, big ? 210 : 130), vx: -dir * rnd(60, 260), vy: rnd(-120, 40), life: rnd(0.3, 0.8), size: rnd(5, big ? 13 : 8), color: pickOne([[255, 236, 130], [255, 150, 50], [255, 80, 40]] as Rgb[]), to: [90, 10, 20] });
        },
        draw: (c, p, t) => {
          const x = from + (to - from) * p;
          const k = big ? 1.55 : 1;
          s.ghost(c, x - dir * 26, foes.y + 2, "#ff3a1c", 0.5, k * 1.08, t);
          s.ghost(c, x, foes.y, "#ff9a2e", 0.85, k, t);
          s.ghost(c, x + dir * 8, foes.y - 2, "#fff2b0", 0.6, k * 0.94, t);
          if (big) c.drawImage(glowSprite([255, 130, 40]), x / 2 - 110, foes.y / 2 - 150, 220, 200);
        },
      });
      break;
    }
    case "mirage":
      dark([96, 48, 10], 0.3, 1.8);
      fx.add({ delay: 0.45, dur: 1.5, update: () => {
        for (let i = 0; i < 6; i++) fx.spawn({ x: foes.x + rnd(-150, 150), y: foes.y - rnd(0, 220), vx: rnd(-90, 90), vy: rnd(-60, 20), life: rnd(0.3, 0.7), size: rnd(4, 9), color: pickOne([[255, 206, 120], [230, 160, 80], [255, 120, 50]] as Rgb[]), to: [120, 60, 20], glow: Math.random() < 0.4, pull: { x: foes.x, y: foes.y - 110, force: 500, swirl: 900 } });
      }, solid: true, draw: (c, p, t) => {
        const k = Math.min(1, p * 5, (1 - p) * 4);
        for (let i = 0; i < 22; i++) {
          const v = i / 21;
          const w = (14 + v * v * 74) * k;
          const x = foes.x / 2 + Math.sin(t * 7 + v * 5) * (4 + v * 9);
          c.globalAlpha = 0.5 * k;
          c.fillStyle = css(blend([214, 146, 70], [255, 226, 160], (Math.sin(t * 22 + i * 1.3) + 1) / 2));
          c.beginPath();
          c.ellipse(x, foes.y / 2 - v * 118, w, 4 + v * 4, 0, 0, Math.PI * 2);
          c.fill();
        }
      } });
      break;
    case "brume":
      for (let i = 0; i < 34; i++) fx.spawn({ x: caster.x + rnd(-60, 60), y: foes.y - rnd(-10, 130), vx: dir * rnd(220, 560), vy: rnd(-16, 16), drag: 0.8, life: rnd(1, 1.9), size: rnd(16, 34), shrink: false, color: [206, 232, 250], to: [150, 190, 230], glow: false, alpha: 0.26, shape: "puff" });
      break;
    case "blizzard":
      dark([20, 50, 110], 0.36, 2);
      fx.add({ delay: 0.3, dur: 1.7, update: () => {
        for (let i = 0; i < 9; i++) fx.spawn({ x: dir > 0 ? rnd(-80, 500) : rnd(460, 1040), y: rnd(20, 500), vx: dir * rnd(700, 1200), vy: rnd(80, 220), life: rnd(0.4, 0.9), size: rnd(3, 7), shrink: false, color: pickOne([[255, 255, 255], [170, 225, 255]] as Rgb[]), shape: Math.random() < 0.6 ? "streak" : "flake", glow: Math.random() < 0.5 });
      } });
      break;
    case "aurore":
      dark([8, 14, 60], 0.52, 2.1);
      fx.add({ delay: 0.15, dur: 2, draw: (c, p, t) => {
        const k = Math.min(1, p * 4, (1 - p) * 4);
        for (const [i, col] of ([[90, 255, 190], [90, 200, 255], [190, 120, 255]] as Rgb[]).entries())
          for (let x = 0; x < 480; x += 4) {
            const y = 46 + i * 15 + Math.sin(x * 0.018 + t * 2 + i * 1.7) * 22;
            const h = 46 + Math.sin(x * 0.045 - t * 3 + i) * 20;
            c.globalAlpha = k * (0.16 + 0.12 * Math.sin(x * 0.11 + t * 4 + i * 2));
            c.fillStyle = css(col);
            c.fillRect(x, y - h, 4, h * 1.5);
          }
      } });
      break;
    case "lune":
    case "eclipse": {
      const black = kind === "eclipse";
      dark(black ? [6, 0, 18] : [16, 12, 60], black ? 0.72 : 0.46, 2.2);
      fx.add({ dur: 2.3, back: true, solid: true, draw: (c, p, t) => {
        const k = Math.min(1, p * 4, (1 - p) * 5);
        const cy = 88 - k * 16;
        const R = black ? 34 : 27;
        c.globalAlpha = k * 0.6;
        const halo = glowSprite(black ? [220, 60, 160] : [170, 170, 255]);
        const z = R * (black ? 6.4 + Math.sin(t * 9) * 0.3 : 5);
        c.drawImage(halo, 240 - z / 2, cy - z / 2, z, z);
        c.globalAlpha = k;
        c.fillStyle = black ? "#05010c" : "#f3f0ff";
        c.beginPath();
        c.arc(240, cy, R, 0, Math.PI * 2);
        c.fill();
        if (black) {
          c.strokeStyle = "#ffd0f0";
          c.lineWidth = 1.5;
          c.stroke();
        } else {
          c.fillStyle = "#cfc9f2";
          for (const [a, b, r] of [[-9, -6, 5], [7, 4, 7], [-4, 11, 4], [11, -10, 3]]) {
            c.beginPath();
            c.arc(240 + a, cy + b, r, 0, Math.PI * 2);
            c.fill();
          }
        }
      } });
      break;
    }
    case "orage":
      dark([10, 14, 52], 0.6, 2.1);
      break;
    case "meteores":
      dark([64, 10, 8], 0.42, 2.1);
      break;
    case "zenith":
      dark([70, 44, 6], 0.34, 2);
      fx.glow(480, 40, 900, [255, 226, 140], 1.8);
      break;
    case "prisme":
      dark([14, 6, 44], 0.58, 2.4);
      break;
    case "deferlante":
      dark([4, 34, 78], 0.36, 1.9);
      fx.add({ delay: 0.42, dur: 1.35, solid: true, update: (_dt, p) => {
        const x = dir > 0 ? -160 + p * 1320 : 1120 - p * 1320;
        for (let i = 0; i < 7; i++) fx.spawn({ x: x + rnd(-50, 40), y: rnd(250, 500), vx: dir * rnd(40, 300), vy: rnd(-280, -40), gravity: 620, life: rnd(0.4, 0.9), size: rnd(4, 10), color: pickOne([[255, 255, 255], [150, 230, 255]] as Rgb[]), to: [60, 150, 220] });
      }, draw: (c, p, t) => {
        const x0 = (dir > 0 ? -160 + p * 1320 : 1120 - p * 1320) / 2;
        for (const [shift, col, h] of [[0, "#1c5fb4", 152], [-14, "#2f8fdc", 132], [-30, "#62c8f4", 104]] as const) {
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(x0 - dir * 300, 270);
          for (let i = 0; i <= 30; i++) {
            const v = i / 30;
            const lift = v ** 2.4;
            c.lineTo(x0 + dir * (shift - 190 + v * 190), 262 - lift * h - Math.sin(t * 9 + i * 0.6) * 3);
          }
          c.quadraticCurveTo(x0 + dir * (shift + 34), 262 - h * 1.05, x0 + dir * (shift + 30), 262 - h * 0.66);
          c.quadraticCurveTo(x0 + dir * (shift + 6), 262 - h * 0.5, x0 + dir * (shift + 14), 270);
          c.fill();
        }
        c.fillStyle = "#f2fdff";
        for (let i = 0; i < 26; i++) c.fillRect(x0 + dir * (rnd(-70, 32) - 4), 262 - rnd(96, 158), rnd(2, 9), rnd(2, 5));
      } });
      break;
    case "cosmos": {
      dark([8, 4, 48], 0.68, 2.5);
      // Les étoiles s'allument au-dessus des cibles, puis se relient en constellation.
      const sky = Array.from({ length: 9 }, (_, i) => [foes.x + (i - 4) * 62 + rnd(-16, 16), 70 + Math.sin(i * 2.1) * 42 + rnd(-10, 10)] as const);
      fx.add({ delay: 0.1, dur: 2.1, draw: (c, p, t) => {
        const k = Math.min(1, (1 - p) * 5);
        const n = Math.min(sky.length, p * 16);
        c.globalAlpha = 0.7 * k;
        c.strokeStyle = "#bfe4ff";
        c.lineWidth = 1;
        c.beginPath();
        sky.forEach(([x, y], i) => i < n && (i ? c.lineTo(x / 2, y / 2) : c.moveTo(x / 2, y / 2)));
        c.stroke();
        c.globalAlpha = k;
        sky.forEach(([x, y], i) => {
          if (i >= n) return;
          const z = 22 + Math.sin(t * 9 + i) * 6;
          c.drawImage(glowSprite(i % 2 ? [255, 160, 240] : [150, 220, 255]), x / 2 - z / 2, y / 2 - z / 2, z, z);
          c.fillStyle = "#fff";
          c.fillRect(x / 2 - 3, y / 2, 7, 1);
          c.fillRect(x / 2, y / 2 - 3, 1, 7);
        });
      } });
      break;
    }
    case "couronne":
      dark([26, 0, 8], 0.74, 2.5);
      fx.add({ dur: 2.4, back: true, solid: true, draw: (c, p, t) => {
        const k = Math.min(1, p * 4, (1 - p) * 5);
        const cx = foes.x / 2, cy = 96 - k * 22, R = 30 * k;
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * 6.283 + t * 0.7;
          const L = R * (1.35 + 0.5 * Math.sin(t * 8 + i * 1.9) ** 2);
          c.globalAlpha = 0.85 * k;
          c.fillStyle = i % 3 ? "#ff5a24" : "#ffd35a";
          c.beginPath();
          c.moveTo(cx + Math.cos(a - 0.11) * R, cy + Math.sin(a - 0.11) * R);
          c.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L);
          c.lineTo(cx + Math.cos(a + 0.11) * R, cy + Math.sin(a + 0.11) * R);
          c.fill();
        }
        c.globalAlpha = k;
        c.fillStyle = "#070108";
        c.beginPath();
        c.arc(cx, cy, R, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#fff0b8";
        c.lineWidth = 1.6;
        c.stroke();
      } });
      break;
    case "aube":
      dark([10, 6, 40], 0.62, 1.1);
      fx.add({ delay: 0.3, dur: 2, back: true, draw: (c, p, t) => {
        const k = Math.min(1, p * 5, (1 - p) * 3);
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * 6.283 + t * 0.25;
          c.globalAlpha = k * (0.16 + 0.12 * Math.sin(t * 5 + i * 2));
          c.fillStyle = css(RAINBOW[i % 7]);
          c.beginPath();
          c.moveTo(caster.x / 2, mid(caster) / 2);
          c.lineTo(caster.x / 2 + Math.cos(a) * 520, mid(caster) / 2 + Math.sin(a) * 520);
          c.lineTo(caster.x / 2 + Math.cos(a + 0.12) * 520, mid(caster) / 2 + Math.sin(a + 0.12) * 520);
          c.fill();
        }
      } });
      break;
    case "singularite":
      dark([4, 0, 20], 0.78, 2.6);
      fx.add({ delay: 0.3, dur: 2, update: () => {
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * 6.28;
          const r = rnd(180, 420);
          fx.spawn({ x: foes.x + Math.cos(a) * r, y: foes.y - 90 + Math.sin(a) * r * 0.6, life: 1, size: rnd(3, 8), shrink: true, color: pickOne([[190, 120, 255], [255, 130, 230], [120, 200, 255], [255, 255, 255]] as Rgb[]), to: [60, 10, 120], pull: { x: foes.x, y: foes.y - 90, force: 1500, swirl: 1300 }, drag: 1.4 });
        }
      }, solid: true, draw: (c, p, t) => {
        const k = Math.min(1, p * 4, (1 - p) * 7);
        const cx = foes.x / 2;
        const cy = (foes.y - 90) / 2;
        for (let i = 0; i < 5; i++) {
          c.globalAlpha = k * 0.75;
          c.strokeStyle = css(blend([110, 50, 220], [255, 170, 240], (i + Math.sin(t * 6)) / 5));
          c.lineWidth = 3 - i * 0.3;
          c.beginPath();
          c.ellipse(cx, cy, (34 + i * 13) * k, (13 + i * 5) * k, -0.24 + Math.sin(t * 2 + i) * 0.05, t * (5 - i * 0.6), t * (5 - i * 0.6) + 4.6);
          c.stroke();
        }
        c.globalAlpha = 1;
        c.fillStyle = "#030008";
        c.beginPath();
        c.arc(cx, cy, 26 * k, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#ffe9ff";
        c.lineWidth = 1.4;
        c.stroke();
      } });
      break;
    default:
      break;
  }
}

function healing(s: SkillScene, colors: readonly Rgb[], leaf: boolean): void {
  for (const a of s.allies) {
    s.fx.ring(a.x, a.y, 20, 110, colors[0], { width: 5 });
    s.fx.ring(a.x, a.y, 10, 74, colors[colors.length - 1], { width: 3, delay: 0.16 });
    s.fx.beam(a.x, a.y, 92, colors[0], { dur: 0.85, top: a.y - a.h - 110, soft: true });
    for (let i = 0; i < 20; i++) s.fx.spawn({ x: a.x + rnd(-64, 64), y: a.y - rnd(0, a.h), vy: rnd(-120, -30), life: rnd(0.6, 1.3), size: rnd(4, 8), color: pickOne(colors), shape: leaf ? pickOne(["leaf", "px", "star"] as const) : pickOne(["star", "px"] as const), sway: 28 });
  }
}

/** Un impact de compétence (peut être appelé plusieurs fois par lancement). */
export function playImpact(kind: SkillFx, s: SkillScene): void {
  const { fx, targets, dir, glow, index, last } = s;
  const foes = center(targets, { x: s.caster.x + dir * 380, y: s.caster.y, h: 120 });
  const each = (run: (t: Spot, i: number) => void) => targets.forEach(run);
  const quake = (v: number) => (fx.shake = Math.max(fx.shake, v));
  const colors: readonly Rgb[] = [glow.mid, glow.light];
  switch (kind) {
    case "petales":
      healing(s, [[120, 230, 130], [220, 255, 170], [90, 200, 110]], true);
      break;
    case "benediction":
      healing(s, [GOLD, [255, 250, 220]], false);
      fx.setFlash([255, 240, 190], 0.3);
      break;
    case "floraison":
      if (index === 0) {
        healing(s, PINK, true);
        for (let i = 0; i < 70; i++) fx.spawn({ x: rnd(-40, 700), y: rnd(-40, 300), vx: rnd(120, 340), vy: rnd(30, 120), life: rnd(1.2, 2.2), size: rnd(5, 9), shrink: false, color: pickOne(PINK), shape: "leaf", glow: false, sway: 60 });
      }
      each((t) => { fx.glow(t.x, mid(t), 200, [255, 170, 220], 0.4); fx.burst(t.x, mid(t), 16, PINK, { shape: "leaf", gravity: 80, life: 1 }); });
      quake(5);
      break;
    case "ruee":
      each((t) => { explosion(fx, t.x, mid(t), 74, [[255, 170, 60], [255, 236, 150], [255, 80, 40]]); fx.slash(t.x, mid(t), 190, [255, 150, 50], dir > 0 ? -0.4 : 2.6, 0.3); });
      quake(11);
      break;
    case "seisme":
      each((t) => {
        fx.ring(t.x, t.y, 16, 200, [255, 214, 150], { width: 8 });
        fx.spikes(t.x, t.y, 6, 78, [[92, 66, 52], [156, 118, 84], [214, 180, 130]], { spread: 62, dur: 0.8 });
        fx.burst(t.x, t.y, 18, [[150, 112, 80], [214, 180, 130]], { speed: 300, up: 240, gravity: 900, glow: false, size: 8 });
        fx.dust(t.x, t.y, 9);
      });
      quake(17);
      break;
    case "brume":
    case "blizzard":
      each((t) => { fx.burst(t.x, mid(t), 12, ICE, { shape: "flake", speed: 190, gravity: 60 }); fx.glow(t.x, mid(t), 160, [150, 220, 255], 0.3); if (last) fx.spikes(t.x, t.y, 4, 60, ICE, { spread: 48 }); });
      quake(5);
      break;
    case "damier":
      each((t) => { const light = index % 2 === 0; fx.slash(t.x, mid(t), 220, light ? WHITE : [150, 90, 240], light ? -0.8 : 0.9, 0.3); fx.burst(t.x, mid(t), 18, light ? [WHITE] : [[90, 50, 160], [30, 20, 50]], { speed: 330, size: 9, glow: light }); });
      quake(8);
      break;
    case "mirage":
      each((t) => fx.burst(t.x, mid(t), 10, [[255, 206, 120], [255, 120, 50]], { speed: 240, up: 120 }));
      quake(4);
      break;
    case "lianes":
      each((t) => {
        fx.add({ dur: 1.2, solid: true, draw: (c, p, time) => {
          const k = Math.min(1, p * 4) * (p > 0.8 ? (1 - p) * 5 : 1);
          for (let v = 0; v < 5; v++) {
            const bx = (t.x + (v - 2) * 26) / 2;
            for (let i = 0; i < 26 * k; i++) {
              const q = i / 26;
              const x = bx + Math.sin(q * 7 + v * 1.9 + time * 1.4) * 9 * (1 - q * 0.3);
              const y = t.y / 2 - q * t.h * 0.46;
              c.fillStyle = i % 5 === 0 ? "#b7ec7a" : i % 2 ? "#3f9a4c" : "#256a3c";
              c.fillRect(x, y, 4 - q * 2, 4);
              if (i % 5 === 0) c.fillRect(x + (i % 10 ? 3 : -4), y - 1, 4, 3);
            }
          }
        } });
        fx.burst(t.x, mid(t), 12, [[120, 220, 110], [60, 150, 70]], { shape: "leaf", gravity: 120, life: 1, glow: false });
      });
      quake(6);
      break;
    case "eclair":
      each((t) => { fx.bolt(s.caster.x + dir * 60, mid(s.caster), t.x, mid(t), [255, 220, 80], { width: 5, jag: 40 }); fx.bolt(t.x + rnd(-60, 60), -20, t.x, t.y - 20, [255, 236, 130], { width: 6, delay: 0.04 }); fx.burst(t.x, mid(t), 14, [[255, 230, 110], WHITE], { speed: 340, gravity: 0, shape: "streak" }); });
      fx.setFlash([255, 250, 200], 0.28, 5);
      quake(6);
      break;
    case "orage": {
      const extra = { x: foes.x + rnd(-200, 200), y: foes.y + rnd(-40, 30), h: 0 };
      for (const t of [...targets, extra]) {
        fx.bolt(t.x + rnd(-140, 140), -30, t.x, t.y, [90, 190, 255], { width: 8, jag: 34, delay: rnd(0, 0.08) });
        fx.ring(t.x, t.y, 8, 120, [130, 210, 255], { width: 5 });
        fx.burst(t.x, t.y - 20, 12, [[140, 220, 255], WHITE, [255, 220, 110]], { speed: 380, shape: "streak", gravity: 200 });
      }
      fx.setFlash([200, 230, 255], 0.42, 4.6);
      quake(12);
      break;
    }
    case "lune":
      each((t) => { fx.beam(t.x, t.y, 60, [170, 150, 255], { dur: 0.6 }); fx.burst(t.x, mid(t), 12, [[200, 180, 255], WHITE], { shape: "star", gravity: -40 }); });
      for (const a of s.allies) for (let i = 0; i < 12; i++) fx.spawn({ x: a.x + rnd(-60, 60), y: a.y - rnd(0, 60), vy: rnd(-190, -80), life: rnd(0.6, 1.2), size: rnd(4, 7), color: pickOne([[190, 160, 255], [255, 240, 255]] as Rgb[]), shape: "star" });
      quake(6);
      break;
    case "ambre":
      each((t) => { fx.spikes(t.x, t.y, 8, 128, AMBER, { spread: 72, dur: 1.05 }); fx.burst(t.x, t.y - 20, 16, AMBER, { up: 200, speed: 260 }); });
      for (const a of s.allies) { fx.glow(a.x, mid(a), 200, [255, 180, 70], 0.7, 0, false, 0.32); fx.ring(a.x, a.y, 90, 60, [255, 200, 90], { width: 6, dur: 0.7 }); }
      quake(12);
      break;
    case "meteores": {
      const t = targets.length ? targets[index % targets.length] : foes;
      const x = t.x + rnd(-46, 46);
      const y = t.y - 8;
      fx.comet(x - dir * 330, -110, x, y, 0.2, 46, [[255, 140, 50], [255, 240, 170]], 0, () => {
        explosion(fx, x, y, 96, [[255, 140, 50], [255, 236, 150], [255, 70, 30]]);
        fx.shake = Math.max(fx.shake, 14);
      });
      break;
    }
    case "aurore":
      each((t) => { fx.beam(t.x, t.y, 84, pickOne([[110, 255, 200], [110, 210, 255], [200, 140, 255]] as Rgb[]), { dur: 0.6 }); fx.spikes(t.x, t.y, 5, 84, ICE, { spread: 54, dur: 0.9 }); fx.burst(t.x, mid(t), 14, [[160, 255, 220], [200, 170, 255], WHITE], { shape: "star", gravity: 20 }); });
      quake(8);
      break;
    case "ames":
      each((t) => { for (let i = 0; i < 5; i++) fx.spawn({ x: t.x + rnd(-50, 50), y: mid(t) + rnd(-50, 50), vx: rnd(-160, 160), vy: rnd(-220, -60), life: 1.3, size: rnd(9, 15), shrink: false, color: [170, 160, 255], to: [90, 240, 230], pull: { x: s.caster.x, y: mid(s.caster), force: 900, swirl: 420 }, drag: 1 }); fx.slash(t.x, mid(t), 200, [150, 130, 255], rnd(-1, 1), 0.3); });
      quake(6);
      break;
    case "glacier":
      each((t) => { fx.spikes(t.x, t.y, 9, last ? 176 : 110, ICE, { spread: 82, dur: 1.15 }); fx.glow(t.x, mid(t), 280, [130, 210, 255], 0.5); fx.burst(t.x, mid(t), 22, ICE, { speed: 320, shape: "flake" }); });
      for (const a of s.allies) fx.ring(a.x, a.y, 100, 64, [170, 230, 255], { width: 6, dur: 0.7 });
      fx.setFlash([200, 236, 255], 0.3);
      quake(14);
      break;
    case "deferlante":
      each((t) => fx.burst(t.x, mid(t), 18, [[150, 230, 255], WHITE, [70, 160, 230]], { up: 180, gravity: 640, speed: 280 }));
      if (last) healing(s, [[110, 220, 255], [220, 250, 255]], false);
      quake(10);
      break;
    case "phenix":
      each((t) => { explosion(fx, t.x + rnd(-30, 30), mid(t), 92, [[255, 150, 50], [255, 240, 160], [255, 60, 30]]); fx.burst(t.x, mid(t), 10, [[255, 210, 90], [255, 110, 40]], { shape: "leaf", gravity: 60, life: 1.2 }); });
      quake(13);
      break;
    case "zenith":
      each((t) => { fx.beam(t.x + rnd(-26, 26), t.y, last ? 150 : 90, [255, 222, 120], { dur: 0.55 }); fx.ring(t.x, t.y, 12, 130, [255, 232, 150], { width: 6 }); fx.burst(t.x, t.y - 30, 12, [GOLD, WHITE], { up: 220, gravity: 100, shape: "star" }); });
      if (last) { fx.setFlash([255, 246, 210], 0.5, 2.4); for (const a of s.allies) fx.glow(a.x, mid(a), 220, GOLD, 0.8, 0, false, 0.35); }
      quake(10);
      break;
    case "eclipse":
      each((t) => { fx.beam(t.x, t.y, last ? 170 : 96, [190, 50, 220], { dur: 0.6 }); fx.slash(t.x, mid(t), 260, [255, 70, 150], -0.7 + index * 0.8, 0.34); fx.burst(t.x, mid(t), 20, [[190, 60, 230], [255, 90, 160], [40, 0, 60]], { speed: 380 }); });
      fx.setFlash(last ? [255, 210, 240] : [120, 0, 90], last ? 0.5 : 0.25, 3);
      quake(last ? 20 : 10);
      break;
    case "cosmos":
      each((t, i) => {
        const col = pickOne([[150, 220, 255], [255, 160, 240], [255, 240, 180]] as Rgb[]);
        fx.comet(t.x - dir * 120 + rnd(-60, 60), 40, t.x + rnd(-24, 24), mid(t), 0.16, 34, [col, WHITE], i * 0.03, () => {
          fx.ring(t.x, t.y, 10, 150, col, { width: 6 });
          fx.burst(t.x, mid(t), 18, [col, WHITE], { speed: 380, shape: "star", gravity: 60 });
          fx.glow(t.x, mid(t), 220, col, 0.36);
        });
      });
      if (last) fx.setFlash([210, 225, 255], 0.5, 2.6);
      quake(last ? 18 : 9);
      break;
    case "couronne":
      each((t) => {
        fx.beam(t.x, t.y, last ? 160 : 92, [255, 90, 40], { dur: 0.6 });
        fx.spikes(t.x, t.y, 6, last ? 150 : 90, [[40, 6, 22], [190, 30, 50], [255, 200, 90]], { spread: 66, dur: 0.9 });
        fx.burst(t.x, mid(t), 20, [[255, 90, 40], [255, 214, 96], [60, 0, 30]], { speed: 400, up: 80 });
      });
      for (const a of s.allies) fx.ring(a.x, a.y, 96, 62, [255, 150, 70], { width: 6, dur: 0.7 });
      fx.setFlash(last ? [255, 226, 170] : [140, 10, 20], last ? 0.5 : 0.24, 3);
      quake(last ? 21 : 11);
      break;
    case "aube": {
      const hue = RAINBOW[(index * 2) % RAINBOW.length];
      each((t) => {
        fx.beam(t.x, t.y, last ? 170 : 90, hue, { dur: 0.6 });
        fx.beam(t.x, t.y, 34, WHITE, { dur: 0.5 });
        fx.burst(t.x, mid(t), 16, [hue, WHITE], { speed: 360, shape: "star", gravity: 40 });
        fx.ring(t.x, t.y, 12, 170, hue, { width: 6 });
      });
      if (last) {
        fx.setFlash(WHITE, 0.8, 1.7);
        fx.ring(480, 440, 20, 1100, WHITE, { width: 16, dur: 1, back: false });
        healing(s, RAINBOW, false);
      }
      quake(last ? 22 : 8);
      break;
    }
    case "singularite":
      each((t) => { fx.bolt(foes.x, foes.y - 90, t.x, mid(t), [200, 130, 255], { width: 4 }); fx.burst(t.x, mid(t), 8, [[200, 130, 255], [120, 200, 255]], { speed: 240, gravity: 0 }); });
      if (last) {
        fx.setFlash(WHITE, 0.95, 1.6);
        fx.ring(foes.x, foes.y - 70, 20, 760, [230, 190, 255], { width: 14, flat: 0.5, dur: 0.9, back: false });
        fx.burst(foes.x, foes.y - 90, 90, [WHITE, [200, 130, 255], [120, 210, 255], [255, 150, 230]], { speed: 760, gravity: 0, shape: "star", life: 1.2, size: 7 });
        quake(26);
      } else quake(8);
      break;
    case "prisme": {
      const color = RAINBOW[index % RAINBOW.length];
      const ox = s.caster.x + dir * 70;
      const oy = mid(s.caster) - 40;
      each((t) => {
        fx.add({ dur: 0.34, draw: (c, p) => {
          c.globalAlpha = 1 - p;
          c.lineCap = "round";
          for (const [w, st] of [[13, css(color, 0.35)], [7, css(color)], [2.4, "#fff"]] as const) {
            c.strokeStyle = st;
            c.lineWidth = w * (1 - p * 0.5);
            c.beginPath();
            c.moveTo(ox / 2, oy / 2);
            c.lineTo(t.x / 2, mid(t) / 2);
            c.stroke();
          }
        } });
        fx.burst(t.x, mid(t), 12, [color, WHITE], { speed: 320, shape: "star", gravity: 60 });
        fx.glow(t.x, mid(t), 190, color, 0.34);
      });
      if (last) { fx.setFlash(WHITE, 0.6, 2); healing(s, RAINBOW, false); }
      quake(last ? 18 : 7);
      break;
    }
    default:
      each((t) => explosion(fx, t.x, mid(t), 70, colors));
      quake(8);
  }
}
