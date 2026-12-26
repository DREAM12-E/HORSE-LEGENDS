"use client";
import { useEffect, useMemo, useState } from "react";
import { overlay } from "../viewport";
import { audio } from "@/game/audio";
import { RARITY, STAT_LABEL } from "@/game/data/core";
import { GEAR_RARITIES, ITEM, RELIC, SLOT, SLOTS, gearLook, gearTier, type Slot } from "@/game/data/economy";
import { HORSE } from "@/game/data/horses";
import { TALENTS, type TalentKey } from "@/game/data/mechanics";
import {
  FUSION_COST, MAX_STARS, SKILL_MAX, describePassive, describeSkill, evolveCost, gearBonus, horsePower, horseStats, levelCap, skillCost, teamSynergy, trainCost, xpToNext, type OwnedHorse,
} from "@/game/logic/progression";
import { useGame } from "@/game/store";
import { HorseChip, HorseStage, StatList, TalentTags } from "../horse-parts";
import { HorseAura } from "../horse-aura";
import { HorseName } from "../horse-name";
import { Sprite } from "../sprites";
import { Bar, Button, ElementTag, Icon, Panel, Price, RarityTag, Stars, Tabs, Title, cx, nf } from "../ui/kit";

type Tab = "niveau" | "evolution" | "fusion" | "competences" | "equipement";

function Requirement({ icon, label, have, need }: { icon: string; label: string; have: number; need: number }) {
  const ok = have >= need;
  return (
    <li className="frame-sm frame-slot flex items-center gap-2">
      <Icon name={icon} size={24} />
      <span className="flex-1 text-sm">{label}</span>
      <b className="pixel text-lg" style={{ color: ok ? "#8df08f" : "#ff9aa5" }}>{nf(have)} / {nf(need)}</b>
      <Icon name={ok ? "check" : "close"} size={24} />
    </li>
  );
}

function LevelTab({ h }: { h: OwnedHorse }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const cap = levelCap(h.stage);
  const maxed = h.level >= cap;
  const run = async (action: string, payload: Record<string, unknown>) => {
    const r = await act<{ gained: number }>(action, { horse: h.key, ...payload });
    if (r) audio.play(r.gained ? "levelup" : "coin");
  };
  // « Max » : on cherche le plus grand nombre de niveaux finançable.
  const max = useMemo(() => {
    let n = 1;
    while (h.level + n < cap && trainCost(h, n + 1, cap).coins <= p.coins) n += 1;
    return n;
  }, [h, cap, p.coins]);
  return (
    <div className="grid gap-4">
      <div>
        <div className="mb-1 flex items-end justify-between">
          <span className="pixel text-2xl font-bold text-cream">Niveau {h.level} <span className="text-base text-mist">/ {cap}</span></span>
          <span className="text-sm text-mist">{maxed ? "Plafond atteint" : `${nf(h.xp)} / ${nf(xpToNext(h.level))} XP`}</span>
        </div>
        <Bar value={maxed ? 1 : h.xp} max={maxed ? 1 : xpToNext(h.level)} color="#7fd0ff" height={16} />
      </div>
      <StatList stats={horseStats(h, p.gear)} next={maxed ? undefined : horseStats({ ...h, level: h.level + 1 }, p.gear)} />
      {maxed ? (
        <p className="frame-sm frame-slot text-sm text-gold">{h.stage < 2 ? "Ce cheval est prêt à évoluer. Ouvrez l'onglet Évolution." : "Niveau ultime atteint. Quelle monture !"}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[1, 5, max].map((n, i) => {
              const plan = trainCost(h, n, cap);
              return (
                <Button key={i} tone={i === 2 ? "gold" : "green"} disabled={plan.coins > p.coins} onClick={() => void run("train", { levels: n })} className="flex-col !gap-0">
                  <span>{i === 2 ? "Max" : `+${plan.levels}`}</span>
                  <Price icon="coin" amount={plan.coins} className="!text-sm" />
                </Button>
              );
            })}
          </div>
          <div className="grid gap-2">
            <h4 className="pixel text-lg font-bold text-cream">Nourrir</h4>
            {(["carotte", "pomme", "avoine"] as const).map((key) => (
              <div key={key} className="frame-sm frame-slot flex items-center gap-2">
                <Icon name={ITEM[key].icon} size={48} className="-my-2" />
                <div className="min-w-0 flex-1 leading-tight">
                  <b className="block truncate text-sm">{ITEM[key].name}</b>
                  <span className="text-xs text-mist">+{nf(ITEM[key].xp!)} XP · en réserve : {p.items[key]}</span>
                </div>
                <Button size="sm" tone="green" disabled={p.items[key] < 1} onClick={() => void run("feed", { item: key, count: 1 })}>×1</Button>
                <Button size="sm" tone="green" disabled={p.items[key] < 5} onClick={() => void run("feed", { item: key, count: 5 })}>×5</Button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function EvolutionTab({ h, onEvolve }: { h: OwnedHorse; onEvolve: (talent: TalentKey) => void }) {
  const [pick, setPick] = useState<TalentKey | null>(null);
  const p = useGame((s) => s.player)!;
  const def = HORSE[h.key];
  if (h.stage >= 2)
    return (
      <div className="grid place-items-center gap-2 py-6 text-center">
        <Icon name="crown" size={96} className="a-bob" />
        <p className="pixel text-2xl font-bold text-gold">Forme ultime</p>
        <p className="text-mist"><HorseName def={def} withTag={false} />, {def.forms[2]}, a atteint le sommet de sa légende.</p>
      </div>
    );
  const cost = evolveCost(h.stage);
  const cap = levelCap(h.stage);
  const ready = h.level >= cap && p.items.essence >= cost.essence && p.items.astral >= cost.astral && p.coins >= cost.coins;
  const now = horseStats(h, p.gear);
  const next = horseStats({ ...h, stage: h.stage + 1 }, p.gear);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-center gap-1">
        <div className="relative min-w-0 flex-1">
          <HorseAura def={def} stage={h.stage} className="inset-0" />
          <Sprite id={h.key} stage={h.stage} className="relative mx-auto block min-w-0 max-w-full !h-auto" />
        </div>
        <Icon name="upgrade" size={48} className="shrink-0 rotate-90" />
        <div className="relative min-w-0 flex-1">
          <HorseAura def={def} stage={h.stage + 1} burst className="inset-0" />
          <Sprite id={h.key} stage={h.stage + 1} className="relative mx-auto block min-w-0 max-w-full !h-auto" />
        </div>
      </div>
      <p className="text-center text-sm text-mist">Nouvelle forme : <b className="pixel text-lg text-gold">{def.forms[h.stage + 1]}</b></p>
      <StatList stats={now} next={next} compact />
      <div className="grid gap-2">
        <h4 className="pixel text-lg font-bold text-cream">Choisir un talent <span className="text-sm text-mist">(définitif · emplacement {h.stage + 1} sur 2)</span></h4>
        <div className="grid gap-2 sm:grid-cols-3">
          {TALENTS.map((t) => {
            const rank = h.talents.filter((x) => x === t.key).length + 1;
            const on = pick === t.key;
            return (
              <button key={t.key} type="button" onClick={() => { audio.play("click"); setPick(t.key); }} className={cx("frame grid gap-1 text-left transition hover:brightness-125", on ? "frame-gold" : "frame-slot")} aria-pressed={on}>
                <span className="flex items-center gap-2"><Icon name={t.icon} size={24} /><b className="pixel text-lg" style={{ color: t.color }}>{t.name}{rank > 1 ? ` · rang ${rank}` : ""}</b></span>
                <span className="text-sm text-[#dcd3ff]">{t.text(rank)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <ul className="grid gap-1.5">
        <Requirement icon="upgrade" label="Niveau du cheval" have={h.level} need={cap} />
        <Requirement icon="essence" label={ITEM.essence.name} have={p.items.essence} need={cost.essence} />
        {cost.astral > 0 && <Requirement icon="astral" label={ITEM.astral.name} have={p.items.astral} need={cost.astral} />}
        <Requirement icon="coin" label="Pièces" have={p.coins} need={cost.coins} />
      </ul>
      <Button tone="gold" size="lg" disabled={!ready || !pick} onClick={() => pick && onEvolve(pick)} className={ready && pick ? "shiny" : undefined}>{pick ? "Évoluer" : "Choisissez un talent"}</Button>
    </div>
  );
}

function FusionTab({ h }: { h: OwnedHorse }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const full = h.stars >= MAX_STARS;
  const need = full ? 0 : FUSION_COST[h.stars];
  const [burst, setBurst] = useState(false);
  const fuse = async () => {
    if (await act("fuse", { horse: h.key })) {
      audio.play("epic");
      setBurst(true);
      setTimeout(() => setBurst(false), 1800);
      useGame.getState().toast(`${HORSE[h.key].name} gagne une étoile !`, "success");
    }
  };
  return (
    <div className="grid gap-4">
      <div className="relative grid place-items-center gap-2 py-2">
        {burst && <HorseAura def={HORSE[h.key]} stage={h.stage} burst className="inset-0" />}
        <Stars value={h.stars} size={48} />
        <p className="text-center text-sm text-mist">Chaque étoile renforce toutes les statistiques de 10 %. Les doublons obtenus au portail servent de matière à la fusion.</p>
      </div>
      {full ? (
        <p className="pixel text-center text-xl text-gold">Toutes les étoiles sont réunies !</p>
      ) : (
        <>
          <StatList stats={horseStats(h, p.gear)} next={horseStats({ ...h, stars: h.stars + 1 }, p.gear)} compact />
          <Requirement icon="swap" label={`Doublons de ${HORSE[h.key].name}`} have={h.copies} need={need} />
          <Button tone="gold" size="lg" disabled={h.copies < need} onClick={() => void fuse()}>Fusionner</Button>
        </>
      )}
    </div>
  );
}

function SkillTab({ h }: { h: OwnedHorse }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const def = HORSE[h.key];
  const rows = [
    { which: "skill", name: def.skill.name, level: h.skillLevel, color: "#ffc94d", tag: "Compétence active", now: describeSkill(def.skill, h.skillLevel), next: describeSkill(def.skill, h.skillLevel + 1) },
    { which: "passive", name: def.passive.name, level: h.passiveLevel, color: "#8fe6ff", tag: "Talent passif", now: describePassive(def, h.passiveLevel), next: describePassive(def, h.passiveLevel + 1) },
  ] as const;
  return (
    <div className="grid gap-3">
      {rows.map((r) => {
        const cost = skillCost(r.level);
        const max = r.level >= SKILL_MAX;
        return (
          <article key={r.which} className="frame frame-slot grid gap-2">
            <header className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs text-mist">{r.tag}</span>
                <h4 className="pixel text-xl font-bold leading-tight" style={{ color: r.color }}>{r.name}</h4>
              </div>
              <span className="pixel text-lg text-cream">{r.level}/{SKILL_MAX}</span>
            </header>
            <p className="text-sm text-[#dcd3ff]">{r.now}</p>
            {!max && <p className="text-sm text-[#8df08f]">Ensuite : {r.next}</p>}
            <Button tone="violet" disabled={max || p.coins < cost.coins || p.tokens < cost.tokens} onClick={() => void act("upgradeSkill", { horse: h.key, which: r.which }).then((ok) => ok && audio.play("levelup"))}>
              {max ? "Maîtrise totale" : <>Améliorer <Price icon="coin" amount={cost.coins} have={p.coins} className="!text-base" /><Price icon="token" amount={cost.tokens} have={p.tokens} className="!text-base" /></>}
            </Button>
          </article>
        );
      })}
      <p className="text-xs text-mist">Les jetons se gagnent dans les combats, contre les boss et grâce aux missions quotidiennes.</p>
    </div>
  );
}

const describeBonus = (g: Parameters<typeof gearBonus>[0]) =>
  Object.entries(gearBonus(g)).map(([k, v]) => `+${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % ${STAT_LABEL[k as keyof typeof STAT_LABEL].toLowerCase()}`).join(" · ");

function GearTab({ h }: { h: OwnedHorse }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const [slot, setSlot] = useState<Slot>("fers");
  const worn = (s: Slot) => p.gear.find((g) => g.slot === s && g.horse === h.key);
  const list = p.gear.filter((g) => g.slot === slot).sort((a, b) => GEAR_RARITIES.indexOf(b.rarity) - GEAR_RARITIES.indexOf(a.rarity) || b.roll - a.roll);
  const equip = async (id: number, horse: string | null) => {
    if (await act("equip", { gear: id, horse })) audio.play("confirm");
  };
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-4 gap-2">
        {SLOTS.map((s) => {
          const g = worn(s);
          return (
            <button key={s} type="button" onClick={() => { audio.play("click"); setSlot(s); }} className={cx("frame relative grid place-items-center gap-1 transition hover:brightness-125", g ? `frame-${g.rarity}` : "frame-slot", slot === s && "brightness-125 drop-shadow-[0_0_8px_#ffc94d]")}>
              <Icon name={g ? gearLook(g).icon : SLOT[s].icon} size={48} className={g ? undefined : "opacity-30 grayscale"} />
              <span className="pixel text-sm leading-none">{g ? `+${g.level}` : SLOT[s].label}</span>
            </button>
          );
        })}
      </div>
      <Button tone="blue" icon="swap" onClick={() => void act("autoEquip", { horse: h.key }).then((r) => r && audio.play("confirm"))}>Équiper le meilleur</Button>
      <ul className="grid gap-1.5">
        {list.map((g) => {
          const mine = g.horse === h.key;
          return (
            <li key={g.id} className="frame-sm frame-slot flex items-center gap-2">
              <Icon name={gearLook(g).icon} size={48} className="-my-1" />
              <div className="min-w-0 flex-1 leading-tight">
                <b className="pixel block truncate" style={{ color: RARITY[g.rarity].color }}>{gearLook(g).name} +{g.level}</b>
                <span className="text-xs text-mist">Palier {gearTier(g.roll)} · {describeBonus(g)}</span>
                {g.relic && <span className="block text-xs leading-snug" style={{ color: RELIC[g.relic].color }}>{RELIC[g.relic].text}</span>}
                {g.horse && !mine && <span className="block text-xs text-gold">Porté par <HorseName def={HORSE[g.horse]} withTag={false} /></span>}
              </div>
              <Button size="sm" tone={mine ? "red" : "green"} onClick={() => void equip(g.id, mine ? null : h.key)}>{mine ? "Retirer" : "Équiper"}</Button>
            </li>
          );
        })}
        {!list.length && <li className="p-3 text-center text-sm text-mist">Aucune pièce de ce type. Les coffres de la boutique et les combats en contiennent.</li>}
      </ul>
    </div>
  );
}

/** Séquence de métamorphose jouée après une évolution réussie. */
function Metamorphosis({ id, stage, talent, onDone }: { id: string; stage: number; talent: TalentKey; onDone: () => void }) {
  const [shown, setShown] = useState(false);
  const def = HORSE[id];
  useEffect(() => {
    audio.play("riser");
    const t = setTimeout(() => {
      audio.play("evolve");
      audio.play("neigh");
      setShown(true);
    }, 1900);
    return () => clearTimeout(t);
  }, []);
  return overlay(
    <div className="a-fade fixed inset-0 z-[65] grid place-items-center overflow-hidden bg-[#0a0520f2]" onClick={() => shown && onDone()}>
      <div className="rays a-spin absolute h-[160cqmax] w-[160cqmax] transition-opacity duration-700" style={{ ["--ray" as string]: RARITY[def.rarity].color, opacity: shown ? 0.5 : 0.12, animationDuration: shown ? "26s" : "5s" }} />
      {shown && <div className="absolute inset-0 bg-white" style={{ animation: "fade 700ms ease reverse both" }} />}
      <div className="relative grid place-items-center gap-3 text-center">
        <div className={cx("relative", shown ? "a-stamp" : "animate-pulse")} style={{ filter: shown ? undefined : "drop-shadow(0 0 24px #fff)" }}>
          {shown && <HorseAura def={def} stage={stage} burst className="inset-0" />}
          <Sprite id={id} stage={shown ? stage : stage - 1} anim={shown ? "cast" : "idle"} silhouette={shown ? undefined : "#ffffff"} box="wide" scale={2} className="relative max-w-[96cqw] !h-auto" />
        </div>
        {shown && (
          <div className="a-rise grid gap-1" style={{ animationDelay: "250ms" }}>
            <p className="gilded pixel text-5xl font-bold">Évolution !</p>
            <p className="pixel grid justify-items-center gap-1 text-2xl text-cream"><HorseName def={def} /><span>{def.forms[stage]}</span></p>
            <p className="max-w-md text-lg" style={{ color: TALENTS.find((t) => t.key === talent)!.color }}>Talent {TALENTS.find((t) => t.key === talent)!.name} — {TALENTS.find((t) => t.key === talent)!.text(1)}</p>
            <Button tone="gold" size="lg" className="mx-auto mt-3" onClick={onDone}>Magnifique</Button>
          </div>
        )}
      </div>
    </div>,
  );
}

export function UpgradeScreen() {
  const p = useGame((s) => s.player)!;
  const focus = useGame((s) => s.focus);
  const act = useGame((s) => s.act);
  const [id, setId] = useState(focus ?? p.team.find((k) => k) ?? p.horses[0].key);
  const [tab, setTab] = useState<Tab>("niveau");
  const [morph, setMorph] = useState<{ stage: number; talent: TalentKey } | null>(null);
  const h = p.horses.find((x) => x.key === id) ?? p.horses[0];
  const def = HORSE[h.key];
  const list = useMemo(() => [...p.horses].sort((a, b) => horsePower(b, p.gear) - horsePower(a, p.gear)), [p.horses, p.gear]);
  const canFuse = (x: OwnedHorse) => x.stars < MAX_STARS && x.copies >= FUSION_COST[x.stars];
  const canEvolve = (x: OwnedHorse) => {
    if (x.stage >= 2 || x.level < levelCap(x.stage)) return false;
    const c = evolveCost(x.stage);
    return p.items.essence >= c.essence && p.items.astral >= c.astral && p.coins >= c.coins;
  };
  const evolve = async (talent: TalentKey) => {
    const r = await act<{ stage: number; talent: TalentKey }>("evolve", { horse: h.key, talent });
    if (r) setMorph({ stage: r.stage, talent });
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-2 sm:p-4 lg:flex-row lg:overflow-visible">
      <Panel className="flex max-h-60 shrink-0 flex-col lg:max-h-none lg:w-72">
        <Title icon="upgrade" className="mb-2">Écurie</Title>
        <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto p-1">
          {list.map((x) => <HorseChip key={x.key} owned={x} active={x.key === h.key} dot={canFuse(x) || canEvolve(x)} onClick={() => setId(x.key)} />)}
        </div>
      </Panel>
      <Panel className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="h-[380px] lg:h-auto lg:min-h-0 lg:flex-1">
          <HorseStage key={h.key} def={def} stage={h.stage} height="100%" festive={p.xmasActive}>
            <div className="absolute left-3 top-3 grid justify-items-start gap-1">
              <RarityTag rarity={def.rarity} />
              <span className="bg-[#120a2ecc] pr-2"><ElementTag element={def.element} /></span>
            </div>
            <Stars value={h.stars} className="absolute right-2 top-2 bg-[#120a2ecc] px-1" />
          </HorseStage>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="pixel text-3xl font-bold leading-none"><HorseName def={def} style={{ color: RARITY[def.rarity].light }} /></h2>
            <p className="text-sm text-mist">{def.forms[h.stage]}</p>
          </div>
          <div className="grid justify-items-end gap-1 text-right leading-tight">
            <span className="text-xs text-mist">Puissance</span>
            <b className="pixel block text-3xl text-gold">{nf(horsePower(h, p.gear, teamSynergy(p.team, p.horses.length)))}</b>
            <TalentTags talents={h.talents} />
          </div>
        </div>
      </Panel>
      <Panel gold className="flex min-h-0 shrink-0 flex-col lg:w-[452px]">
        <Tabs
          value={tab}
          onChange={setTab}
          dense
          className="mb-3 pt-1"
          tabs={[{ key: "niveau", label: "Niveau" }, { key: "evolution", label: "Évolution", dot: canEvolve(h) }, { key: "fusion", label: "Fusion", dot: canFuse(h) }, { key: "competences", label: "Compétences" }, { key: "equipement", label: "Équipement" }]}
        />
        <div key={`${h.key}-${tab}`} className="a-fade min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === "niveau" && <LevelTab h={h} />}
          {tab === "evolution" && <EvolutionTab key={`${h.key}-${h.stage}`} h={h} onEvolve={(t) => void evolve(t)} />}
          {tab === "fusion" && <FusionTab h={h} />}
          {tab === "competences" && <SkillTab h={h} />}
          {tab === "equipement" && <GearTab h={h} />}
        </div>
      </Panel>
      {morph !== null && <Metamorphosis id={h.key} stage={morph.stage} talent={morph.talent} onDone={() => setMorph(null)} />}
    </div>
  );
}
