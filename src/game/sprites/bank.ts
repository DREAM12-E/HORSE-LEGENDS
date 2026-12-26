/**
 * Banque de sprites du navigateur : charge les dessins, prépare les squelettes et
 * « cuit » les animations par petites tranches pour ne jamais bloquer l'interface.
 */
import { asset } from "../assets";
import { ELEMENT } from "../data/core";
import { HORSE } from "../data/horses";
import { beastAnchor, beastAnims, buildBeastPuppet, renderBeast, type BeastAnimName, type BeastPuppet } from "./beast-rig";
import { BEAST_CONFIGS } from "./beast-configs";
import { evolveSprite } from "./evolution-look";
import { horseAnims, type HorseAnimName } from "./horse-anims";
import { RIG_OVERRIDES, buildHorsePuppet, horseAnchor, renderHorse, type HorsePuppet } from "./horse-rig";
import { addGlowOutline, cropImage, mirrorAround, opaqueBox, type PixelImage } from "./pixels";

export interface Frame {
  sx: number;
  w: number;
  h: number;
  /** Décalage du coin haut-gauche par rapport au point d'appui au sol. */
  ox: number;
  oy: number;
}

export interface Clip {
  atlas: HTMLCanvasElement;
  frames: Frame[];
  fps: number;
  loop: boolean;
}

export type AnimName = HorseAnimName & BeastAnimName;
export type SpriteKind = "horse" | "beast";
export const ALL_ANIMS: readonly AnimName[] = ["idle", "run", "attack", "cast", "hit", "ko"];

/* ----------------------------------------------------- File de cuisson */
type Job = () => void;
const urgent: Job[] = [];
const relaxed: Job[] = [];
let pumping = false;

function pump(): void {
  const start = performance.now();
  while (urgent.length && performance.now() - start < 26) urgent.shift()!();
  if (!urgent.length) while (relaxed.length && performance.now() - start < 7) relaxed.shift()!();
  if (urgent.length || relaxed.length) setTimeout(pump, urgent.length ? 0 : 12);
  else pumping = false;
}

function enqueue(job: Job, fast: boolean): void {
  (fast ? urgent : relaxed).push(job);
  if (!pumping) {
    pumping = true;
    setTimeout(pump, 0);
  }
}

/* ----------------------------------------------------- Chargement */
const images = new Map<string, Promise<PixelImage>>();

function loadPixels(url: string): Promise<PixelImage> {
  let cached = images.get(url);
  if (!cached) {
    cached = new Promise<PixelImage>((resolve, reject) => {
      const el = new Image();
      el.onload = () => {
        const c = document.createElement("canvas");
        c.width = el.naturalWidth;
        c.height = el.naturalHeight;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(el, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        resolve({ w: c.width, h: c.height, px: new Uint32Array(data.data.buffer.slice(0)) });
      };
      el.onerror = () => {
        images.delete(url);
        reject(new Error(`Image introuvable : ${url}`));
      };
      el.src = asset(url);
    });
    images.set(url, cached);
  }
  return cached;
}

const evolved = new Map<string, Promise<PixelImage>>();
/** Sprite d'un cheval, transformé selon son stade d'évolution. */
export function horsePixels(key: string, stage: number): Promise<PixelImage> {
  const id = `${key}:${stage}`;
  let p = evolved.get(id);
  if (!p) {
    const def = HORSE[key];
    p = loadPixels(`/sprites/horses/${def.spriteKey ?? key}.png`).then((img) => evolveSprite(img, def.sheet, stage, ELEMENT[def.element]));
    evolved.set(id, p);
  }
  return p;
}
export const beastPixels = (key: string): Promise<PixelImage> => loadPixels(`/sprites/enemies/${key}.png`);

const horsePuppets = new Map<string, Promise<HorsePuppet>>();
const beastPuppets = new Map<string, Promise<BeastPuppet>>();

function horsePuppet(key: string, stage: number): Promise<HorsePuppet> {
  const id = `${key}:${stage}`;
  let p = horsePuppets.get(id);
  if (!p) {
    const def = HORSE[key];
    p = horsePixels(key, stage).then((img) => buildHorsePuppet(img, def.sheet, Boolean(def.winged), def.tailShift, def.rig ? RIG_OVERRIDES[def.rig] : undefined));
    horsePuppets.set(id, p);
  }
  return p;
}

function beastPuppet(key: string): Promise<BeastPuppet> {
  let p = beastPuppets.get(key);
  if (!p) {
    p = beastPixels(key).then((img) => buildBeastPuppet(img, BEAST_CONFIGS[key]));
    beastPuppets.set(key, p);
  }
  return p;
}

/* ----------------------------------------------------- Animations */
export function toCanvas(img: PixelImage): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.w;
  c.height = img.h;
  const data = new ImageData(img.w, img.h);
  new Uint32Array(data.data.buffer).set(img.px);
  c.getContext("2d")!.putImageData(data, 0, 0);
  return c;
}

function bakeClip(count: number, fps: number, loop: boolean, anchor: readonly [number, number], render: (t: number) => PixelImage, fast: boolean): Promise<Clip> {
  return new Promise((resolve) => {
    const cells: { img: PixelImage; frame: Frame }[] = [];
    let sx = 0;
    for (let i = 0; i < count; i++)
      enqueue(() => {
        const full = render(loop ? i / count : i / Math.max(1, count - 1));
        const box = opaqueBox(full);
        cells.push({ img: cropImage(full, box), frame: { sx, w: box.w, h: box.h, ox: box.x - anchor[0], oy: box.y - anchor[1] } });
        sx += box.w + 1;
        if (cells.length < count) return;
        const atlas = document.createElement("canvas");
        atlas.width = sx;
        atlas.height = Math.max(...cells.map((c) => c.img.h));
        const ctx = atlas.getContext("2d")!;
        for (const c of cells) {
          const data = new ImageData(c.img.w, c.img.h);
          new Uint32Array(data.data.buffer).set(c.img.px);
          ctx.putImageData(data, c.frame.sx, 0);
        }
        resolve({ atlas, frames: cells.map((c) => c.frame), fps, loop });
      }, fast);
  });
}

const clips = new Map<string, Promise<Clip>>();
const ready = new Map<string, Clip>();

const clipId = (kind: SpriteKind, key: string, stage: number, anim: AnimName) => `${kind}:${key}:${stage}:${anim}`;

export function loadClip(kind: SpriteKind, key: string, stage: number, anim: AnimName, fast = false): Promise<Clip> {
  const id = clipId(kind, key, stage, anim);
  let p = clips.get(id);
  if (!p) {
    if (kind === "horse") {
      const def = HORSE[key];
      const a = horseAnims(def.attack)[anim];
      const anchor = horseAnchor(def.sheet);
      p = horsePuppet(key, stage).then((puppet) =>
        bakeClip(a.frames, a.fps, a.loop, anchor, (t) => {
          let img = renderHorse(puppet, a.pose(t));
          if (a.mirror?.(t)) img = mirrorAround(img, anchor[0]);
          if (stage >= 2) addGlowOutline(img, ELEMENT[def.element].mid, 150);
          return img;
        }, fast),
      );
    } else {
      const a = beastAnims[anim];
      p = beastPuppet(key).then((puppet) => bakeClip(a.frames, a.fps, a.loop, beastAnchor(puppet), (t) => renderBeast(puppet, a.pose(t)), fast));
    }
    p = p.then((clip) => {
      ready.set(id, clip);
      return clip;
    });
    p.catch(() => clips.delete(id));
    clips.set(id, p);
  }
  return p;
}

/** Animation déjà prête, ou `undefined` si elle est encore en préparation. */
export const peekClip = (kind: SpriteKind, key: string, stage: number, anim: AnimName): Clip | undefined => ready.get(clipId(kind, key, stage, anim));

export const loadAll = (kind: SpriteKind, key: string, stage: number, anims: readonly AnimName[] = ALL_ANIMS): Promise<Clip[]> =>
  Promise.all(anims.map((a) => loadClip(kind, key, stage, a, true)));

export function frameAt(clip: Clip, time: number): Frame {
  const i = Math.floor(time * clip.fps);
  return clip.frames[clip.loop ? ((i % clip.frames.length) + clip.frames.length) % clip.frames.length : Math.min(clip.frames.length - 1, Math.max(0, i))];
}

export function drawFrame(ctx: CanvasRenderingContext2D, clip: Clip, f: Frame, x: number, y: number, flip = false, scale = 1): void {
  if (flip) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(-1, 1);
    ctx.drawImage(clip.atlas, f.sx, 0, f.w, f.h, Math.round(f.ox * scale), Math.round(f.oy * scale), f.w * scale, f.h * scale);
    ctx.restore();
  } else ctx.drawImage(clip.atlas, f.sx, 0, f.w, f.h, Math.round(x + f.ox * scale), Math.round(y + f.oy * scale), f.w * scale, f.h * scale);
}

let scratch: HTMLCanvasElement | null = null;
/** Dessine la silhouette unie d'une frame (éclat d'impact, spectre, révélation). */
export function drawTinted(ctx: CanvasRenderingContext2D, clip: Clip, f: Frame, x: number, y: number, color: string, opacity: number, flip = false, scale = 1): void {
  scratch ??= document.createElement("canvas");
  if (scratch.width < f.w || scratch.height < f.h) {
    scratch.width = Math.max(scratch.width, f.w);
    scratch.height = Math.max(scratch.height, f.h);
  }
  const s = scratch.getContext("2d")!;
  s.globalCompositeOperation = "copy";
  s.drawImage(clip.atlas, f.sx, 0, f.w, f.h, 0, 0, f.w, f.h);
  s.globalCompositeOperation = "source-atop";
  s.fillStyle = color;
  s.fillRect(0, 0, f.w, f.h);
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(scratch, 0, 0, f.w, f.h, Math.round(f.ox * scale), Math.round(f.oy * scale), f.w * scale, f.h * scale);
  ctx.restore();
}

/** Cadre du portrait (tête et encolure) dans la cellule du sprite. */
export const PORTRAIT = 76;
export const portraitBox = (sheet: "a" | "b") => (sheet === "a" ? { x: 114, y: 20 } : { x: 109, y: 27 });
