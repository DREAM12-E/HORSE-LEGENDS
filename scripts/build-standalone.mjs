/**
 * Fabrique la version HTML autonome de HORSE LEGENDS (100 % hors ligne, sauvegarde localStorage) :
 *   node scripts/build-standalone.mjs   →   public/horse-legends.html
 *   (copie identique en index.html à la racine pour l'URL courte GitHub Pages)
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const ROOT = process.cwd();
const OUT = "public/horse-legends.html";
const at = (p) => path.join(ROOT, p);
const MIME = { ".png": "image/png", ".woff2": "font/woff2" };
const inline = async (file) => `data:${MIME[path.extname(file)]};base64,${(await readFile(at(file))).toString("base64")}`;

/* 1. Bundle JS complet du jeu (React, moteur, données, sauvegarde localStorage). */
const { outputFiles } = await build({
  entryPoints: [at("src/standalone.tsx")],
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  target: ["chrome105", "firefox110", "safari16"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
  logOverride: { "unsupported-directive": "silent" },
});
const js = outputFiles[0].text;

/* 2. Sprites (chevaux + 36 ennemis) et décors des 9 mondes en data URI. */
const assets = {};
for (const dir of ["sprites/horses", "sprites/enemies", "backgrounds", "decor"]) {
  const files = (await readdir(at(`public/${dir}`))).filter((n) => n.endsWith(".png")).sort();
  for (const f of files) {
    assets[`/${dir}/${f}`] = await inline(`public/${dir}/${f}`);
  }
}

/* 3. Feuille de styles Tailwind avec polices, cadres et planche d'icônes embarqués. */
const from = at("src/app/globals.css");
let { css } = await postcss([tailwind({ base: ROOT, optimize: true })]).process(await readFile(from, "utf8"), { from });
const cssUrls = [...new Set([...css.matchAll(/url\(["']?(\/[^"')]+)["']?\)/g)].map((m) => m[0] + "\0" + m[1]))];
for (const entry of cssUrls) {
  const [match, file] = entry.split("\0");
  css = css.replaceAll(match, `url("${await inline(`public${file}`)}")`);
}
const font = async (family, file, weight) =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url("${await inline(`node_modules/${file}`)}") format("woff2")}`;
css += await font("Pixelify Sans", "@fontsource/pixelify-sans/files/pixelify-sans-latin-700-normal.woff2", "700");
css += await font("Nunito Variable", "@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2", "200 1000");
css += `:root{${Object.keys(assets)
  .filter((k) => k.startsWith("/backgrounds/"))
  .map((k) => `--bg-${path.basename(k, ".png")}:url("${assets[k]}")`)
  .join(";")}}`;

/* 4. Assemblage en un seul fichier HTML autonome. */
const script = (code) => `<script>${code.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--")}</script>`;
const html = [
  '<!doctype html><html lang="fr"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">',
  '<meta name="theme-color" content="#0f0a22">',
  `<title>Horse Legends</title><link rel="icon" href="${await inline("src/app/icon.png")}"><link rel="apple-touch-icon" href="${await inline("public/apple-touch-icon.png")}"><link rel="manifest" href="manifest.webmanifest"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Horse Legends"><style>${css}</style></head>`,
  '<body class="antialiased"><div id="app"></div><noscript>Horse Legends nécessite JavaScript.</noscript>',
  script(`window.__HL_ASSETS__=${JSON.stringify(assets)};`),
  script(js),
  script("if('serviceWorker' in navigator){addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})})}"),
  "</body></html>",
].join("\n");

await writeFile(at(OUT), html);
await writeFile(at("index.html"), html);
const totalMo = (Buffer.byteLength(html) / 1e6).toFixed(2);
const jsMo = (js.length / 1e6).toFixed(2);
const cssMo = (css.length / 1e6).toFixed(2);
console.log(`${OUT} : ${totalMo} Mo (code ${jsMo} Mo, styles ${cssMo} Mo, ${Object.keys(assets).length} images)`);
