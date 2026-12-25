"use client";
/** Composants d'affichage des sprites animés dans l'interface. */
import { useEffect, useRef } from "react";
import { ELEMENT, RARITY } from "@/game/data/core";
import { HORSE } from "@/game/data/horses";
import { drawFrame, drawTinted, frameAt, horsePixels, loadClip, PORTRAIT, portraitBox, toCanvas, type AnimName, type Clip, type SpriteKind } from "@/game/sprites/bank";

type Tick = (now: number) => void;
const listeners = new Set<Tick>();
let raf = 0;

/** Une seule boucle d'animation pour tous les sprites de l'interface. */
export function onTick(fn: Tick): () => void {
  listeners.add(fn);
  if (!raf) {
    const loop = (now: number) => {
      for (const l of listeners) l(now);
      raf = listeners.size ? requestAnimationFrame(loop) : 0;
    };
    raf = requestAnimationFrame(loop);
  }
  return () => listeners.delete(fn);
}

/** Cadres d'affichage : `card` serre l'animal au repos, `wide` laisse la place aux grandes animations. */
const BOXES = {
  card: { w: 200, h: 186, ax: 97, ay: 183 },
  wide: { w: 316, h: 244, ax: 150, ay: 232 },
  boss: { w: 330, h: 284, ax: 160, ay: 278 },
} as const;

interface SpriteProps {
  kind?: SpriteKind;
  id: string;
  stage?: number;
  anim?: AnimName;
  /** Relance l'animation quand cette valeur change. */
  nonce?: number;
  box?: keyof typeof BOXES;
  /** Taille d'un pixel du sprite, en pixels CSS. */
  scale?: number;
  silhouette?: string;
  flip?: boolean;
  className?: string;
  onEnd?: () => void;
}

export function Sprite({ kind = "horse", id, stage = 0, anim = "idle", nonce = 0, box = "card", scale = 1, silhouette, flip = false, className, onEnd }: SpriteProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const b = BOXES[box];
    let clip: Clip | null = null;
    let started = 0;
    let last = -1;
    let done = false;
    let visible = false;
    let alive = true;
    const draw = (now: number) => {
      if (!clip || !visible) return;
      started ||= now;
      const t = (now - started) / 1000;
      const f = frameAt(clip, t);
      if (f.sx !== last) {
        last = f.sx;
        ctx.clearRect(0, 0, b.w, b.h);
        if (silhouette) drawTinted(ctx, clip, f, b.ax, b.ay, silhouette, 1, flip);
        else drawFrame(ctx, clip, f, b.ax, b.ay, flip);
      }
      if (!clip.loop && !done && t > clip.frames.length / clip.fps) {
        done = true;
        end.current?.();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !clip) void loadClip(kind, id, stage, anim, box !== "card").then((c) => alive && (clip = c)).catch(() => undefined);
    });
    observer.observe(canvas);
    const stop = onTick(draw);
    return () => {
      alive = false;
      observer.disconnect();
      stop();
    };
  }, [kind, id, stage, anim, nonce, box, silhouette, flip]);

  const b = BOXES[box];
  return <canvas ref={ref} width={b.w} height={b.h} className={className} style={{ width: b.w * scale, height: b.h * scale }} />;
}

/** Portrait carré (tête et encolure) sur fond élémentaire. */
export function Portrait({ id, stage = 0, size = 76, className }: { id: string; stage?: number; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const def = HORSE[id];
  useEffect(() => {
    let alive = true;
    void horsePixels(id, stage).then((img) => {
      const canvas = ref.current;
      if (!alive || !canvas) return;
      const ctx = canvas.getContext("2d")!;
      const g = ELEMENT[def.element];
      const r = RARITY[def.rarity];
      const grad = ctx.createLinearGradient(0, 0, 0, PORTRAIT);
      grad.addColorStop(0, r.dark);
      grad.addColorStop(1, `rgb(${g.mid.join()})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, PORTRAIT, PORTRAIT);
      ctx.fillStyle = "rgba(255,255,255,.1)";
      for (let i = -2; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 22, PORTRAIT);
        ctx.lineTo(i * 22 + 11, PORTRAIT);
        ctx.lineTo(i * 22 + 49, 0);
        ctx.lineTo(i * 22 + 38, 0);
        ctx.fill();
      }
      const o = portraitBox(def.sheet);
      ctx.drawImage(toCanvas(img), o.x, o.y, PORTRAIT, PORTRAIT, 0, 0, PORTRAIT, PORTRAIT);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id, stage, def]);
  return <canvas ref={ref} width={PORTRAIT} height={PORTRAIT} aria-hidden className={className} style={{ width: size, height: size }} />;
}
