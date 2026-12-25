"use client";
/** Décor vivant de l'interface : région courante, particules et troupeau du joueur. */
import { useEffect, useRef } from "react";
import { audio } from "@/game/audio";
import { drawShadow, emitAmbience, loadBackdrop } from "@/game/battle/renderer";
import { ELEMENT } from "@/game/data/core";
import { HORSE } from "@/game/data/horses";
import type { RegionDef } from "@/game/data/world";
import { FxWorld, glowSprite, rnd } from "@/game/fx/fx-world";
import { drawFrame, frameAt, loadClip, peekClip, type AnimName } from "@/game/sprites/bank";
import { floorOf, ui, watchView, type Backdrop, type View } from "@/game/view";
import { onTick } from "./sprites";

export interface SceneHorse {
  key: string;
  stage: number;
}

interface Actor extends SceneHorse {
  slot: number;
  /** Écart au centre et position au sol, en unités du monde. */
  x: number;
  goal: number;
  anim: AnimName;
  t: number;
  /** Prochaine pose, en secondes. */
  wait: number;
}

/** [écart au centre, profondeur 0..1] ; ceux de droite regardent vers le centre. */
type Formation = readonly (readonly [number, number])[];
const WIDE: readonly Formation[] = [
  [[0, 0.7]],
  [[-108, 0.7], [108, 0.7]],
  [[0, 1], [-176, 0.35], [176, 0.35]],
  [[-104, 1], [104, 1], [-206, 0], [206, 0]],
  [[0, 1], [-212, 0.9], [212, 0.9], [-112, 0], [112, 0]],
];
/** Écran titre : la formation s'ouvre pour dégager les ailes de l'arrière. */
const TITLE: Formation = [[0, 1], [-272, 0.85], [272, 0.85], [-138, 0], [138, 0]];
/** Écran vertical : le troupeau se serre et s'étage, chaque tête reste visible. */
const TALL: readonly Formation[] = [
  [[0, 0.7]],
  [[-92, 0.7], [92, 0.7]],
  [[0, 0.2], [-106, 1], [106, 1]],
  [[-108, 1], [108, 1], [-84, 0.05], [84, 0.05]],
  [[0, 0.46], [-122, 1], [122, 1], [-96, 0], [96, 0]],
];

/** Une cabrade tenue : montée, équilibre, puis retombée. */
function rearTime(t: number, dur: number, hold: number): number {
  const top = dur * 0.44;
  if (t < top) return t;
  if (t < top + hold) return top + (Math.sin((t - top) * 5) * 0.5 + 0.5) * dur * 0.16;
  return top + dur * 0.16 + (t - top - hold);
}

export function Scene({ region, horses, dim = false, title = false, onHorse }: { region: RegionDef; horses: readonly SceneHorse[]; dim?: boolean; title?: boolean; onHorse?: (key: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View | null>(null);
  const actors = useRef<Actor[]>([]);
  const signature = horses.map((h) => `${h.key}:${h.stage}`).join();

  useEffect(() => {
    // Les nouveaux venus entrent au galop, ceux déjà présents restent en place.
    actors.current = horses.map((h, slot) => {
      const old = actors.current.find((a) => a.key === h.key);
      for (const anim of ["idle", "run", "cast"] as const) void loadClip("horse", h.key, h.stage, anim, title || anim !== "cast").catch(() => undefined);
      return old ? { ...old, slot, stage: h.stage } : { ...h, slot, x: -560 - slot * 90, goal: 0, anim: "run", t: Math.random(), wait: title ? 0.6 + slot * 0.9 : rnd(5, 14) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, title]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const fx = new FxWorld();
    let backdrop: Backdrop | null = null;
    let alive = true;
    let last = 0;
    let scroll = 0;
    let pointer = 0;
    let drawn = 0;
    void loadBackdrop(region.background).then((b) => alive && (backdrop = b)).catch(() => undefined);
    const move = (e: PointerEvent) => (pointer = (e.clientX / window.innerWidth - 0.5) * 40);
    window.addEventListener("pointermove", move);
    // Le bas réservé dépend de ce qui recouvre la scène : bouton du titre ou panneaux d'accueil.
    const inset = ({ portrait, ch }: { portrait: boolean; ch: number }) =>
      title ? (portrait ? 118 : 66) * ui.scale : portrait ? Math.min(ch * 0.4, 268 * ui.scale) : 78 * ui.scale;
    const unwatch = watchView(canvas, { portraitWidth: 440, inset }, (v) => (viewRef.current = v));

    const stop = onTick((now) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const v = viewRef.current;
      if (!backdrop || !v) return;
      // Derrière les menus, une cadence réduite suffit et ménage la batterie.
      if (dim && now - drawn < 60) return;
      drawn = now;
      scroll += (pointer - scroll) * Math.min(1, dt * 3);
      emitAmbience(fx, region.ambience, dt, v);
      fx.update(dt);
      ctx.setTransform(v.k, 0, 0, v.k, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.translate(-v.x, -v.y);
      backdrop.draw(ctx, v, scroll, region.ground);
      fx.drawBack(ctx);
      if (!dim) {
        const sets = v.portrait ? TALL : WIDE;
        const spots = title && !v.portrait ? TITLE : sets[Math.max(0, Math.min(sets.length, actors.current.length) - 1)];
        // Bornes du sol réellement praticable dans ce décor et ce cadrage.
        const top = Math.max(v.portrait ? 372 : 430, floorOf(region.floor, v) + 6);
        const bottom = v.portrait ? 526 : 490;
        const placed = actors.current.map((a) => ({ a, y: Math.round(top + (bottom - top) * spots[a.slot % spots.length][1]) }));
        for (const { a, y } of placed.sort((p, q) => p.y - q.y)) {
          a.t += dt;
          a.goal = spots[a.slot % spots.length][0];
          const dx = a.goal - a.x;
          if (Math.abs(dx) > 4) {
            a.x += Math.sign(dx) * Math.min(Math.abs(dx), 430 * dt);
            if (a.anim !== "run") Object.assign(a, { anim: "run", t: 0 });
            if (Math.random() < 0.2) fx.dust(480 + a.x - 40 * Math.sign(dx), y, 1);
          } else if (a.anim === "run") Object.assign(a, { anim: "idle", t: Math.random() });
          const clip = peekClip("horse", a.key, a.stage, a.anim) ?? peekClip("horse", a.key, a.stage, "idle");
          if (!clip) continue;
          const dur = clip.frames.length / clip.fps;
          const hold = title ? 1.7 : 0.5;
          let time = a.t;
          if (a.anim === "cast") {
            time = rearTime(a.t, dur, hold);
            if (time > dur) Object.assign(a, { anim: "idle", t: 0, wait: title ? rnd(2.2, 4.4) : rnd(9, 20) });
          } else if (a.anim === "idle" && (a.wait -= dt) <= 0) Object.assign(a, { anim: "cast", t: 0 });
          const flip = a.anim === "run" ? dx < 0 : a.goal > 0;
          const x = 480 + a.x;
          drawShadow(ctx, x, y, 154, 0.45);
          const g = ELEMENT[HORSE[a.key].element];
          if (a.stage || title) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = title ? 0.2 : 0.2 + a.stage * 0.08;
            ctx.drawImage(glowSprite(g.mid, true), x - 140, y - 210, 280, 280);
            ctx.restore();
            if (Math.random() < dt * 6 * (a.stage || 0.6)) fx.spawn({ x: x + rnd(-70, 70), y: y - rnd(0, 140), vy: rnd(-50, -16), life: rnd(0.8, 1.5), size: 5, color: g.mid, to: g.light, shape: "star" });
          }
          drawFrame(ctx, clip, frameAt(clip, time), x, y, flip);
        }
      }
      fx.drawFront(ctx);
    });
    return () => {
      alive = false;
      stop();
      unwatch();
      window.removeEventListener("pointermove", move);
    };
  }, [region, dim, title]);

  const poke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = viewRef.current;
    if (dim || !v) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = v.x + (e.clientX - box.left) / v.u - 480;
    const y = v.y + (e.clientY - box.top) / v.u;
    if (y < 180) return;
    const hit = [...actors.current].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).find((a) => Math.abs(a.x - x) < 80);
    if (!hit || hit.anim === "run") return;
    audio.play("neigh");
    Object.assign(hit, { anim: "cast", t: 0 });
    onHorse?.(hit.key);
  };

  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      <canvas ref={ref} onPointerDown={poke} className="stage h-full w-full" />
      <div className="pointer-events-none absolute inset-0 transition-opacity duration-500" style={{ opacity: dim ? 1 : 0, background: "linear-gradient(180deg, #120a2ed9, #160c38bf 40%, #0d0722e6)" }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 58%, #0a051c80)" }} />
    </div>
  );
}
