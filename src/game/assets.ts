/**
 * Résolution des ressources graphiques :
 * - En mode Next.js, les chemins pointent vers `public/`.
 * - Dans le fichier HTML autonome (`horse-legends.html`), les images sont
 *   embarquées dans `window.__HL_ASSETS__` et les décors dans des variables CSS.
 */
const embedded = (): Record<string, string> | undefined =>
  (globalThis as { __HL_ASSETS__?: Record<string, string> }).__HL_ASSETS__;

/** Vrai lorsque le jeu est ouvert depuis le fichier HTML autonome. */
export const STANDALONE = Boolean(embedded());

/** Résout une image chargée par JS (sprites, décors sur canvas). */
export const asset = (path: string): string => embedded()?.[path] ?? path;

/** Résout un décor utilisé dans un `style={{ backgroundImage }}`. */
export const backdropUrl = (name: string): string =>
  embedded() ? `var(--bg-${name})` : `url(/backgrounds/${name}.png)`;
