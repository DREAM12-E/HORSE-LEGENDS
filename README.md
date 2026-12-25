# HORSE LEGENDS

Jeu de collection, d'invocation et de combat automatique en pixel art HD, dans un univers consacré aux chevaux.
Next.js (App Router), sauvegarde locale dans le navigateur (`localStorage`), rendu Canvas 2D, son synthétisé (Web Audio). Aucune base de données ni serveur d'API requis.

## Mécaniques

| Système | Règle | Où le modifier |
| --- | --- | --- |
| Formation | 2 places en 1re ligne (au contact, +12 % de dégâts subis), 3 en 2e ligne (+10 % de dégâts, protégée). Les corps à corps ennemis doivent percer la ligne de front ; un gardien **couvre** l'arrière à hauteur de sa défense. | `data/mechanics.ts` (`ROW_*`, `COVER_MAX`), `battle/engine.ts` (`pickTarget`, `wound`) |
| Synergies | Résonance élémentaire, équilibre des rôles, sang noble, légion du bestiaire. Quatre paliers chacune. | `data/mechanics.ts` (`SYNERGIES`, `synergyBonus`) |
| Harmonie | Jauge collective (compétences, coups, éliminations, réactions). Pleine, elle déclenche le **Galop Légendaire** : charge des cinq chevaux, 4 impacts, soins et bouclier. | `battle/engine.ts` (`gainHarmony`, `ultimate`) |
| Altérations | Chaque élément pose son altération signature (feu → brûlure, givre → gel, nature → poison, foudre → étourdi, ombre → marque, lumière → ébloui). | `data/mechanics.ts` (`ELEMENT_STATUS`) |
| Réactions | Deux altérations sur une même cible déclenchent choc thermique, conduction, nuage toxique, faille ou crépuscule. | `data/mechanics.ts` (`REACTIONS`), `battle/engine.ts` (`react`) |
| Talents | Chaque évolution impose un choix définitif : Assaut, Endurance ou Arcane. Deux fois la même branche donne un rang 2. | `data/mechanics.ts` (`TALENTS`), `game/local/actions.ts` (`evolve`) |
| Rupture | Boss et élites préparent une attaque chargée ; dégâts, gel ou étourdissement brisent la jauge et immobilisent. | `battle/engine.ts` (`charge`, `breakCharge`) |
| Contre-attaque | Une compétence lancée à la main moins de 0,78 s avant un impact ennemi gagne +28 % de dégâts et de l'Harmonie. | `battle/engine.ts` (`threatEta`, `cast`) |
| Modificateurs | Chaque étape porte un modificateur déterministe (rage, peau dure, vents, brume, essaim, élite, sol sacré). Les plus rudes n'apparaissent qu'en fin de parcours. | `data/mechanics.ts` (`STAGE_MODS`, `modsFor`) |
| Mondes rares | Chaque région a une rareté, de Commun à Secret. Les cinq derniers mondes ont une **loi** qui s'abat sur le combat à intervalles réguliers, et leurs portails et leurs combats sont plus généreux. | `data/world.ts` (`REGIONS`, `law`, `luck`, `relic`), `battle/engine.ts` (`applyLaw`) |
| Reliques | Huit équipements Secrets au pouvoir unique. Jamais dans les coffres : uniquement dans les mondes rares. | `data/economy.ts` (`RELICS`), `battle/engine.ts` (`relic*`) |
| Modes | Histoire (90 étapes), Vagues Infinies (paliers), Assaut de Boss (9 boss × 3 difficultés), Défi du Jour (modificateur et royaume quotidiens, indexé sur la progression). | `data/mechanics.ts` (`buildRun`), `game/local/actions.ts` (`startRun`, `finishRun`) |

Toutes les actions sont validées et exécutées dans le navigateur (`src/game/local/`), puis persistées automatiquement dans `localStorage` (`horse-legends:save`), avec export et import au format JSON dans les réglages.

## Affichage : tous les écrans

- `components/viewport.tsx` dessine l'interface dans une fenêtre virtuelle mise à l'échelle de l'écran. Les tailles relatives s'écrivent en `cqw` / `cqh`, jamais en `vw` / `vh`.
- Variantes Tailwind : `tall:` (vertical), `flat:` (horizontal), `short:` (téléphone couché), puis `sm` à `xl`, mesurées sur la fenêtre virtuelle.
- `game/view.ts` cadre les scènes : le décor couvre toujours tout l'écran, et `floorOf` donne la hauteur réelle du sol. Le champ `floor` d'une région indique où commence le sol praticable : c'est lui qui garantit que les sabots et les ombres touchent terre.

## Fichier HTML autonome

`node scripts/build-standalone.mjs` génère `public/horse-legends.html` : tout le jeu (code, styles Tailwind, polices, 28 chevaux, 36 ennemis, 9 décors et sauvegarde `localStorage`) embarqué dans une seule page ouvrable directement par double-clic dans un navigateur, sans serveur ni connexion.

## Organisation du code

```
src/
  app/                    page principale, styles, route /api/health
  game/
    data/                 core, horses, world, economy, mechanics
    local/                session.ts (persistance localStorage) et actions.ts (règles du jeu)
    logic/                progression (règles pures), snapshot (formes d'échange)
    battle/               engine.ts (simulation), renderer.ts (affichage), setup.ts
    fx/                   particules et chorégraphies des compétences
    sprites/              squelettes, animations, évolutions, banque de sprites
    summon/               portail et révélations
    audio.ts  store.ts    son et état client (Zustand)
  components/             interface React (screens/, ui/, sprites, scène)
scripts/art/              pipeline graphique
art-src/                  planches sources, à leur résolution native
```

## Ajouter du contenu

- **Un cheval** : le dessiner sur une planche de `art-src/` (cellule 200×200, profil droit), le nommer dans `scripts/art/extract-art.mjs`, lancer le script, puis ajouter une entrée dans `src/game/data/horses.ts` et l'associer à une région dans `src/game/data/world.ts`. Galop, cabré, attaque, chute et formes évoluées sont produits automatiquement.
- **Un ennemi** : son sprite, une ligne dans `ENEMIES`, ses repères anatomiques dans `src/game/sprites/beast-configs.ts`.
- **Une région** : un décor 480×270 et une entrée dans `REGIONS` ; les étapes et leur difficulté en découlent.
- **Une compétence ou une réaction** : `data/horses.ts` (`SkillDef`, `SkillFx`) et `fx/skills.ts` pour la mise en scène.
- **Un monde mythique** : `node scripts/art/build-mythic.mjs` repeint un décor et des sprites existants (peaux galaxie, éclipse, prisme).
- **Icônes et cadres** : `node scripts/art/build-ui.mjs`.

## Équilibrage

Les constantes de difficulté sont concentrées dans `data/mechanics.ts` :
`enemyScaleAt` (histoire), `endlessScale` (paliers), `bossScale` (assauts), le facteur du Défi du Jour,
et `ELEMENT_BONUS` / `ELEMENT_MALUS` dans `data/core.ts`.
La calibration a été mesurée par simulation : environ 100 % de victoire sur les étapes de farm,
60 à 90 % sur les boss de région avec l'équipe attendue, environ 70 % sur les boss des mondes 8 et 9 avec une équipe adaptée, et un mur assumé en Vagues Infinies vers le palier 20.

## Commandes en combat

`1` à `5` : compétences. `G` ou `Espace` : Galop Légendaire. `P` ou `Échap` : pause.
Les réglages Auto et ×1 / ×2 / ×3 sont mémorisés.


## Panel administrateur

Les réglages (roue dentée, ou portrait de l'éleveur) contiennent un accès **« Accès restreint »** protégé par un code administrateur : le code n'est jamais affiché dans le jeu, seule son empreinte est conservée dans le code source, et chaque action du panel la revérifie avant modification (`src/game/admin-auth.ts`, `src/game/local/actions.ts`).

Le panel permet, avec sauvegarde automatique dans `localStorage` :

- d'ajouter, retirer ou définir les pièces, diamants (gemmes) et jetons, et d'ajuster le niveau/l'XP de l'éleveur ;
- de modifier chaque cheval possédé : niveau, XP, stade d'évolution, étoiles, doublons, niveaux de compétence/passif et bonus de statistiques durables ;
- de créer de nouveaux chevaux entièrement personnalisés (nom, race, rareté, élément, rôle, apparence parmi les planches du jeu, ailes, thème festif, formes d'évolution, multiplicateurs de statistiques, histoire) — ils sont alors de vrais chevaux du jeu (collection, équipe, combats, invocations) ;
- d'éditer ou restaurer les chevaux d'origine, de masquer/réaffiche un cheval dans le jeu, d'ajouter un cheval ou un doublon à l'écurie, et de supprimer définitivement un cheval créé dans le panel.

## Christophe et auras d'évolution

**Christophe** est un cheval Secret de Givre (rivalité festive du Royaume Glacé) : robe blanche et crème repeinte aux couleurs de la référence (couverture rouge à liseré doré, bonnet de Noël, guirlande lumineuse — voir `scripts/art/build-christophe.py`), compétence « Aurore de Noël ». Son nom s'affiche en blanc et rouge avec un défilement de couleurs animé et la mention « XMAS » centrée en dessous, partout où il apparaît.

Chaque cheval possède en outre une **aura physique** propre (anneaux concentriques au sol, particules élémentaires, balayage de brillance), déterminée par son élément, sa rareté, son stade d'évolution et son identité : braises pour le Feu, flocons pour le Givre, pétales pour la Nature, étincelles pour la Foudre, halo pour la Lumière, brume pour l'Ombre — et une guirlande rouge et or pour Christophe. L'aura s'intensifie avec le stade du cheval et devient spectaculaire (anneaux d'expansion) pendant les évolutions, les aperçus d'évolution et les fusions réussies (`src/game/fx/aura.ts`, `src/components/horse-aura.tsx`).
