/**
 * Regroupe tout le code source du jeu dans un (ou plusieurs) fichier(s) texte,
 * pour pouvoir le transférer ailleurs quand seuls des fichiers sont acceptés :
 *   node scripts/bundle-source.mjs
 * Produit `HORSE-LEGENDS-CODE-1.txt`, `-2.txt`, … à la racine du projet.
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const LIMIT = 480_000; // caractères par fichier
const TEXT_EXT = new Set([".ts", ".tsx", ".mjs", ".js", ".json", ".css", ".md"]);
const SKIP_DIRS = ["node_modules", ".next", "dist", "public", "art-src", ".git"];

/** Liste tous les fichiers texte du projet, en ignorant les dossiers générés ou binaires. */
async function listSources() {
  const out = [];
  const entries = await readdir(ROOT, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath ?? entry.path, entry.name);
    const rel = path.relative(ROOT, full).replaceAll("\\", "/");
    if (rel.startsWith("HORSE-LEGENDS-CODE-")) continue;
    if (rel.split("/").some((part) => SKIP_DIRS.includes(part))) continue;
    if (!TEXT_EXT.has(path.extname(rel))) continue;
    out.push(rel);
  }
  return out.sort();
}

const files = await listSources();
const blocks = [];
for (const rel of files) {
  const text = await readFile(path.join(ROOT, rel), "utf8");
  // Le contenu est conservé tel quel : la restauration est alors identique au bit près.
  blocks.push(`===== FILE: ${rel} =====\n${text}\n===== END FILE: ${rel} =====\n`);
}

const HEADER = (i, n) => `HORSE LEGENDS — CODE SOURCE COMPLET (partie ${i}/${n})

Format : chaque fichier est encadré par « ===== FILE: chemin ===== » et « ===== END FILE: chemin ===== ».
Pour reconstruire le projet : recrée l'arborescence à partir des chemins indiqués, puis copie le contenu
situé entre ces deux lignes (sans les lignes d'en-tête elles-mêmes).

Les images (public/sprites, public/backgrounds, public/ui, public/fonts) ne sont PAS dans ce texte :
elles sont toutes embarquées en base64 dans public/horse-legends.html, à transférer séparément.
`;

// Découpe en plusieurs fichiers si le total dépasse la limite.
const parts = [];
let current = "";
for (const block of blocks) {
  if (current && current.length + block.length > LIMIT) {
    parts.push(current);
    current = "";
  }
  current += block;
}
if (current) parts.push(current);

for (const f of await readdir(ROOT)) if (/^HORSE-LEGENDS-CODE-\d+\.txt$/.test(f)) await rm(path.join(ROOT, f));

for (let i = 0; i < parts.length; i++) {
  const name = `HORSE-LEGENDS-CODE-${i + 1}.txt`;
  const content = `${HEADER(i + 1, parts.length)}\n${parts[i]}`;
  await writeFile(path.join(ROOT, name), content);
  console.log(`${name} : ${(Buffer.byteLength(content) / 1024).toFixed(0)} Ko`);
}
console.log(`${files.length} fichiers sources regroupés en ${parts.length} fichier(s).`);

/* ---------------------------------------------------------------- Ressources */
/* Images, polices et icône : introuvables ailleurs, elles voyagent en base64. */
const BINARY_DIRS = ["public/sprites/horses", "public/sprites/enemies", "public/backgrounds", "public/ui", "public/fonts"];
const binaries = [];
for (const dir of BINARY_DIRS) {
  for (const name of (await readdir(path.join(ROOT, dir))).sort()) binaries.push(`${dir}/${name}`);
}
binaries.push("src/app/icon.png");

const ASSET_HEADER = (i, n) => `HORSE LEGENDS — RESSOURCES GRAPHIQUES (partie ${i}/${n})

Format : chaque ressource est encadrée par « ===== ASSET: chemin ===== » et « ===== END ASSET: chemin ===== ».
Le contenu entre les deux est le fichier en base64. Pour restaurer : décode le base64 et écris-le au chemin indiqué.
`;

const assetBlocks = [];
for (const rel of binaries) {
  const b64 = (await readFile(path.join(ROOT, rel))).toString("base64");
  assetBlocks.push(`===== ASSET: ${rel} =====\n${b64}\n===== END ASSET: ${rel} =====\n`);
}

const assetParts = [];
let buf = "";
for (const block of assetBlocks) {
  if (buf && buf.length + block.length > LIMIT) {
    assetParts.push(buf);
    buf = "";
  }
  buf += block;
}
if (buf) assetParts.push(buf);

for (const f of await readdir(ROOT)) if (/^HORSE-LEGENDS-ASSETS-\d+\.txt$/.test(f)) await rm(path.join(ROOT, f));
for (let i = 0; i < assetParts.length; i++) {
  const name = `HORSE-LEGENDS-ASSETS-${i + 1}.txt`;
  const content = `${ASSET_HEADER(i + 1, assetParts.length)}\n${assetParts[i]}`;
  await writeFile(path.join(ROOT, name), content);
  console.log(`${name} : ${(Buffer.byteLength(content) / 1024).toFixed(0)} Ko`);
}
console.log(`${binaries.length} ressources regroupées en ${assetParts.length} fichier(s).`);

/* Copie dans public/transfer/ : téléchargeable fichier par fichier depuis le navigateur. */
const TRANSFER = path.join(ROOT, "public/transfer");
await rm(TRANSFER, { recursive: true, force: true });
await mkdir(TRANSFER, { recursive: true });
const index = [];
for (const f of await readdir(ROOT)) {
  if (!/^HORSE-LEGENDS-(CODE|ASSETS)-\d+\.txt$/.test(f)) continue;
  const content = await readFile(path.join(ROOT, f));
  await writeFile(path.join(TRANSFER, f), content);
  index.push(`- <a href="/transfer/${f}">${f}</a> (${(content.length / 1024).toFixed(0)} Ko)`);
}
await writeFile(
  path.join(TRANSFER, "index.html"),
  `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Transfert HORSE LEGENDS</title>
<body style="background:#0f0a22;color:#fff6e0;font:16px system-ui;padding:24px;line-height:1.9">
<h1 style="font:700 28px system-ui">Fichiers de transfert HORSE LEGENDS</h1>
<p>Téléchargez chacun de ces ${index.length} fichiers, puis envoyez-les un par un dans le nouveau chat.</p>
<ul>${index.join("")}</ul>
<p style="opacity:.7">Régénérés par <code>node scripts/bundle-source.mjs</code>.</p>
</body></html>`,
);
console.log(`Copiés dans public/transfer/ (index : /transfer/index.html)`);
