/**
 * Cadrage des scènes. Le monde du jeu mesure 960×540 unités ; chaque écran en montre
 * la portion qui lui convient, sans jamais laisser de zone vide :
 * - écran large : la hauteur est pleine, le décor se prolonge sur les côtés ;
 * - écran vertical : la caméra se rapproche et le décor grandit pour couvrir la hauteur.
 */
export interface View {
  /** Pixels CSS par unité. */
  u: number;
  /** Pixels du canevas par unité (entier, pour un pixel art régulier). */
  k: number;
  /** Portion visible, en unités. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Agrandissement du décor, ancré en bas au centre. */
  r: number;
  portrait: boolean;
}

export interface Framing {
  /** Largeur du monde montrée en format vertical. */
  portraitWidth: number;
  /** Hauteur (px) réservée en bas à l'interface : le sol s'y prolonge. */
  inset?: (v: { portrait: boolean; u: number; ch: number }) => number;
}

/** Échelle de l'interface, tenue à jour par <Viewport>. */
export const ui = { scale: 1 };

const MAX_PIXELS = 3_300_000;

export function computeView(cw: number, ch: number, framing: Framing): View {
  const ratio = cw / Math.max(1, ch);
  const portrait = ratio < 0.95;
  const u = portrait ? cw / framing.portraitWidth : ratio >= 16 / 9 ? ch / 540 : cw / 960;
  const inset = framing.inset?.({ portrait, u, ch }) ?? 0;
  const w = cw / u;
  const h = ch / u;
  const above = (ch - inset) / u;
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  let k = Math.max(1, Math.min(4, Math.ceil(u * dpr - 0.08)));
  while (k > 1 && w * h * k * k > MAX_PIXELS) k -= 1;
  return { u, k, x: 480 - w / 2, y: 540 - above, w, h, r: Math.max(1, above / 540), portrait };
}

/** Garde un canevas à la bonne résolution et signale chaque changement de cadrage. */
export function watchView(canvas: HTMLCanvasElement, framing: Framing, onView: (v: View) => void): () => void {
  const fit = () => {
    const box = canvas.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    const v = computeView(box.width, box.height, framing);
    const W = Math.round(v.w * v.k);
    const H = Math.round(v.h * v.k);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    onView(v);
  };
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  window.addEventListener("resize", fit);
  fit();
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", fit);
  };
}

/** Hauteur du sol d'une région (unités du décor) reportée dans le cadrage courant. */
export const floorOf = (floor: number, v: View): number => 540 - (540 - floor) * v.r;

/**
 * Décor d'une région : défilement en perspective sur l'image unique du monde
 * (répétée dans le même sens sur les côtés, aucun double panoramique en miroir),
 * avec un miroir parallèle du premier plan sous le bord inférieur du dessin.
 */
export class Backdrop {
  private readonly low = document.createElement("canvas");
  private key = "";

  constructor(private readonly img: HTMLCanvasElement) {}

  /** À appeler avec un contexte déjà placé en unités du monde. */
  draw(ctx: CanvasRenderingContext2D, v: View, scroll: number, ground: number): void {
    const px = 2 * v.r;
    const W = Math.ceil(v.w / px / 2) * 2 + 16;
    const below = Math.max(0, Math.min(130, Math.ceil((v.y + v.h - 540) / px) + 8));
    const key = `${W}:${below}:${Math.round(scroll * 0.55)}:${ground}`;
    if (key !== this.key) {
      this.key = key;
      this.paint(W, below, scroll, Math.round(ground * 270));
    }
    ctx.drawImage(this.low, 480 - W * v.r, 540 - 540 * v.r, W * px, (270 + below) * px);
  }

  private paint(W: number, below: number, scroll: number, horizon: number): void {
    const { low, img } = this;
    if (low.width !== W) low.width = W;
    if (low.height !== 270 + below) low.height = 270 + below;
    const g = low.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    // Image unique répétée dans le même sens pour le défilement (pas de double
    // panoramique en miroir) : fenêtre ancrée à gauche quand l'image couvre toute
    // la largeur, centrée quand l'écran est plus étroit que l'image (portrait).
    const PW = img.width;
    const base = W >= PW ? 0 : (PW - W) / 2;
    const strip = (sy: number, sh: number, dy: number, factor: number) => {
      let sx = (((Math.round(scroll * factor) + base) % PW) + PW) % PW;
      for (let x = 0; x < W; ) {
        const n = Math.min(W - x, PW - sx);
        g.drawImage(img, sx, sy, n, sh, x, dy, n, sh);
        x += n;
        sx = 0;
      }
    };
    const speed = (y: number) => 0.09 + (Math.max(0, y - horizon) / (270 - horizon)) * 0.46;
    strip(0, horizon, 0, 0.09);
    for (let y = horizon; y < 270; y += 2) strip(y, Math.min(2, 270 - y), y, speed(y));
    // Sous le bord du dessin, le premier plan se reflète : aucun vide, quel que soit l'écran.
    for (let y = 0; y < below; y++) strip(269 - y, 1, 270 + y, speed(269));
  }
}
