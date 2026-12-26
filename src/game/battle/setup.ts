/** Traduit la partie du joueur et le run choisi en combattants pour le moteur. */
import { ROLE, type StatKey, type Stats } from "../data/core";
import { relicPower } from "../data/economy";
import { HORSE } from "../data/horses";
import { ELEMENT_STATUS, applyMods, rowOf, talentMods, waveFactor, type RunSpec } from "../data/mechanics";
import { ENEMY } from "../data/world";
import { effectiveStats, passiveValue, type OwnedGear, type OwnedHorse } from "../logic/progression";
import { NO_TALENT, type EngineOpts, type UnitSpec } from "./engine";

/** Équipe du joueur : statistiques, talents, lignes et résonance appliqués. */
export function allySpecs(
  team: readonly (string | null)[],
  horses: readonly OwnedHorse[],
  gear: readonly OwnedGear[],
  synergy: { all: number; atk: number; hp: number; element: import("../data/core").Element | null; elementDamage: number; energy: number },
): UnitSpec[] {
  const members = team.flatMap((key, slot) => {
    const owned = key ? horses.find((h) => h.key === key) : undefined;
    return owned ? [{ owned, slot, def: HORSE[owned.key] }] : [];
  });
  // Les passifs d'équipe profitent à tous les membres présents.
  const aura: Stats = { hp: 0, atk: 0, def: 0, spd: 0, crit: 0 };
  for (const m of members) if (m.def.passive.kind === "equipe" && m.def.passive.stat) aura[m.def.passive.stat] += passiveValue(m.def, m.owned.passiveLevel);
  return members.map(({ owned, slot, def }) => {
    const s = effectiveStats(owned, gear, synergy);
    const boost = (k: StatKey) => Math.round(k === "crit" ? s.crit + aura.crit : s[k] * (1 + aura[k] / 100));
    const talent = talentMods(owned.talents);
    return {
      key: def.key,
      name: def.name,
      side: 0 as const,
      slot,
      row: rowOf(slot),
      element: def.element,
      role: def.role,
      ranged: ROLE[def.role].ranged,
      stats: { hp: boost("hp"), atk: boost("atk"), def: boost("def"), spd: boost("spd"), crit: boost("crit") },
      skill: def.skill,
      skillLevel: owned.skillLevel,
      talent,
      passive: def.passive,
      passiveValue: passiveValue(def, owned.passiveLevel),
      stage: owned.stage,
      relics: gear.filter((g) => g.horse === owned.key && g.relic).map((g) => ({ key: g.relic!, power: relicPower(g.level) })),
    };
  });
}

/** Ennemis d'un run : modificateurs d'étape et densité appliqués. */
export function enemySpecs(run: RunSpec): UnitSpec[][] {
  return run.waves.map((wave, w) =>
    wave.map((u, slot) => {
      const e = ENEMY[u.enemy];
      const elite = u.elite;
      const s = applyMods(e.stats, run.mods);
      const scale = run.scale * waveFactor(w, run.waves.length);
      const hp = scale * (elite ? 2.1 : 1);
      const atk = scale * (elite ? 1.25 : 1);
      // Forme boss d'un ennemi de Noël qui se transformera une fois battu, mêmes échelles.
      const tb = e.transform ? ENEMY[e.transform] : undefined;
      const ts = tb ? applyMods(tb.stats, run.mods) : undefined;
      const transform: UnitSpec | undefined = tb && ts ? {
        key: tb.key, name: tb.name, side: 1 as const, slot, row: rowOf(slot), element: tb.element, role: "monstre" as const,
        ranged: Boolean(tb.ranged),
        stats: { hp: Math.round(ts.hp * scale), atk: Math.round(ts.atk * scale), def: Math.round(ts.def * scale), spd: ts.spd, crit: ts.crit },
        skill: tb.skill, skillLevel: 1, talent: NO_TALENT, passive: tb.passive, passiveValue: tb.passive?.value ?? 0,
        stage: 0, boss: tb.boss, flying: tb.flying,
      } : undefined;
      return {
        key: e.key,
        name: e.name,
        side: 1 as const,
        slot,
        row: rowOf(slot),
        element: e.element,
        role: "monstre" as const,
        ranged: Boolean(e.ranged),
        stats: {
          hp: Math.round(s.hp * hp),
          atk: Math.round(s.atk * atk),
          def: Math.round(s.def * scale * (elite ? 1.15 : 1)),
          spd: s.spd,
          crit: s.crit + (elite ? 4 : 0),
        },
        skill: e.skill,
        skillLevel: 1,
        talent: NO_TALENT,
        passive: e.passive,
        passiveValue: e.passive?.value ?? 0,
        stage: 0,
        boss: e.boss,
        elite,
        transform,
        flying: e.flying,
      };
    }),
  );
}

/** Options du moteur déduites du run et des synergies. */
export function engineOpts(run: RunSpec, synergy: { element: import("../data/core").Element | null; elementDamage: number; energy: number }): EngineOpts {
  return { synergy, healMul: run.mods.aHeal, critMul: run.mods.aCrit, law: run.region.law };
}

export { ELEMENT_STATUS };
