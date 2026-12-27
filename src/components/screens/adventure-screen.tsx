"use client";
import { useEffect, useRef, useState } from "react";
import { backdropUrl } from "@/game/assets";
import { audio } from "@/game/audio";
import { ELEMENT, ELEMENT_BONUS, RARITY, type Element } from "@/game/data/core";
import { HORSE } from "@/game/data/horses";
import { BOSS_DIFFICULTY, MODE, MODES, buildRun, dailyChallenge, modsLabel, recommendedFor, xmasTicketsFor, type GameMode } from "@/game/data/mechanics";
import { ENEMY, NOEL_REGION, NOEL_REGION_VIEW, REGIONS, STAGES_PER_REGION, stageRank } from "@/game/data/world";
import { runRewards, teamPower } from "@/game/logic/progression";
import { clearedCount, frontier, isUnlocked, progressKey, today } from "@/game/logic/snapshot";
import { currentRegionIndex, useGame } from "@/game/store";
import { Portrait, Sprite } from "../sprites";
import { HorseName } from "../horse-name";
import { Bar, Button, Icon, Panel, RarityTag, Stars, Tabs, cx, nf, short } from "../ui/kit";

/** Tracé du sentier sur la carte, en pourcentage. */
/** Élément qui contre la majorité des ennemis présents. */
function counterOf(foes: readonly string[]): Element {
  const tally = new Map<Element, number>();
  for (const f of foes) tally.set(ENEMY[f].element, (tally.get(ENEMY[f].element) ?? 0) + 1);
  const main = [...tally].sort((a, b) => b[1] - a[1])[0][0];
  return (Object.keys(ELEMENT) as Element[]).find((e) => ELEMENT[e].beats === main) ?? main;
}

const PATH: readonly (readonly [number, number])[] = [[8, 80], [17, 62], [27, 76], [36, 57], [46, 73], [55, 53], [64, 70], [73, 50], [82, 66], [90, 42]];

export function AdventureScreen() {
  const p = useGame((s) => s.player)!;
  const view = useGame((s) => s.regionView);
  const setRegionView = useGame((s) => s.setRegionView);
  // Le Sapin de l'accueil téléporte ici : on ouvre directement sur le monde de Noël.
  const [mode, setMode] = useState<GameMode>(() => (view === NOEL_REGION_VIEW && p.xmasActive ? "noel" : "histoire"));
  const effectiveMode = mode === "noel" && !p.xmasActive ? "histoire" : mode;
  const changeMode = (m: GameMode) => {
    setMode(m);
    if (m === "noel") setRegionView(NOEL_REGION_VIEW);
    else if (view === NOEL_REGION_VIEW) setRegionView(null);
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-2 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <Tabs value={effectiveMode} onChange={changeMode} tabs={MODES.filter((m) => m.key !== "noel" || p.xmasActive).map((m) => ({ key: m.key, label: m.name, icon: m.icon }))} />
        <span className="pixel hidden text-lg text-mist lg:block">Puissance {nf(teamPower(p.horses, p.gear, p.team, p.horses.length))}</span>
      </div>
      <div key={effectiveMode} className="a-fade min-h-0 flex-1">
        {effectiveMode === "histoire" && <StoryMode />}
        {effectiveMode === "infini" && <EndlessMode />}
        {effectiveMode === "boss" && <BossMode />}
        {effectiveMode === "defi" && <DailyMode />}
        {effectiveMode === "noel" && <NoelMode />}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Histoire */
function StoryMode() {
  const p = useGame((s) => s.player)!;
  const view = useGame((s) => s.regionView);
  const busy = useGame((s) => s.busy);
  const { setRegionView, enterRun, go } = useGame.getState();
  const index = currentRegionIndex(p, view);
  const region = REGIONS[index];
  const open = isUnlocked(p, index, 1);
  const front = frontier(p);
  const suggested = Math.floor(front / STAGES_PER_REGION) === index ? (front % STAGES_PER_REGION) + 1 : front > stageRank(index, STAGES_PER_REGION) ? STAGES_PER_REGION : 1;
  const [choice, setChoice] = useState<number | null>(null);
  const stage = choice ?? suggested;
  const globalStage = index * STAGES_PER_REGION + stage;
  const run = buildRun("histoire", { stage: globalStage, frontier: front });
  const available = isUnlocked(p, index, stage);
  const record = p.progress[progressKey(region.key, stage)];
  const rewards = runRewards(run, true);
  const power = teamPower(p.horses, p.gear, p.team, p.horses.length);
  const reco = recommendedFor(run);
  const verdict = power >= reco * 1.15 ? { text: "Facile", color: "#8df08f" } : power >= reco * 0.85 ? { text: "Équilibré", color: "#ffd84a" } : power >= reco * 0.6 ? { text: "Risqué", color: "#ffa04d" } : { text: "Périlleux", color: "#ff7a8a" };
  const foes = [...new Set(run.waves.flat().map((u) => u.enemy))];
  const bossStage = stage === STAGES_PER_REGION;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const tab = el?.children[index] as HTMLElement | undefined;
    if (el && tab) el.scrollTo({ left: tab.offsetLeft - el.clientWidth / 2 + tab.offsetWidth / 2, behavior: "smooth" });
  }, [index]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div ref={strip} className="flex shrink-0 gap-2.5 overflow-x-auto px-1 pb-1.5 pt-1">
        {REGIONS.map((r, i) => {
          const unlocked = isUnlocked(p, i, 1);
          const stars = Array.from({ length: STAGES_PER_REGION }, (_, s) => p.progress[progressKey(r.key, s + 1)]?.stars ?? 0).reduce((a, b) => a + b, 0);
          return (
            <button key={r.key} type="button" onClick={() => { audio.play("click"); setRegionView(i); setChoice(null); }} className={cx("frame-sm relative h-[74px] min-w-[8.6rem] flex-1 overflow-hidden text-left transition hover:brightness-125 short:h-[62px]", i === index ? "btn-gold" : `frame-${r.rarity}`, unlocked && `world-${r.rarity}`, r.rarity === "secret" && unlocked && "iridescent")} aria-current={i === index}>
              <span className="pixelated absolute inset-0 bg-cover bg-center" style={{ backgroundImage: backdropUrl(r.background), filter: unlocked ? "brightness(.8)" : "saturate(.5) brightness(.32)" }} />
              <span className="pixel outlined-sm relative block text-xs leading-none pl-1" style={{ color: RARITY[r.rarity].light }}>{RARITY[r.rarity].label}</span>
              <span className="pixel outlined-sm relative block truncate pl-1 text-base font-bold leading-tight" style={{ color: r.accent }}>{r.name}</span>
              {unlocked ? <span className="pixel outlined-sm relative flex items-center gap-1 pl-1 text-sm text-cream"><Icon name="star" size={16} />{stars}/30</span> : <Icon name="lock" size={24} className="relative ml-1" />}
            </button>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 tall:overflow-y-auto flat:flex-row">
      <Panel className={cx("relative min-h-[300px] flex-1 overflow-hidden tall:h-[380px] tall:flex-none", open && region.rarity === "secret" && "iridescent")}>
        <span className="pixelated absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(region.background), filter: open ? "brightness(.82)" : "grayscale(.9) brightness(.35)" }} />
        <span className="absolute inset-0 bg-gradient-to-b from-[#120a2eb3] via-transparent to-[#120a2e99]" />
        <div className="absolute left-3 top-2">
          <h2 className="pixel outlined text-3xl font-bold sm:text-4xl" style={{ color: region.accent }}>{region.name}</h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-2"><RarityTag rarity={region.rarity} className="!text-xs" /><p className="outlined-sm text-sm text-cream">{region.tagline}</p></div>
        </div>
        <div className="absolute right-3 top-2 z-[2] hidden items-center gap-1 md:flex" title="Chevaux favorisés par le portail de la région">
          {region.horses.map((k) => {
            const known = p.horses.some((h) => h.key === k);
            return (
              <button key={k} type="button" onClick={() => go("collection", k)} className="relative shadow-[0_0_0_2px_#120a28] transition hover:-translate-y-1" aria-label={known ? HORSE[k].name : "Cheval inconnu"}>
                <Portrait id={k} size={48} className={known ? "block" : "block brightness-0"} />
                {!known && <span className="pixel absolute inset-0 grid place-items-center text-2xl text-white/70">?</span>}
              </button>
            );
          })}
        </div>
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline points={PATH.map((q) => q.join()).join(" ")} fill="none" stroke="#120a28" strokeWidth="9" vectorEffect="non-scaling-stroke" strokeDasharray="4 14" strokeLinecap="square" />
          <polyline points={PATH.map((q) => q.join()).join(" ")} fill="none" stroke="#fff0b8" strokeWidth="5" vectorEffect="non-scaling-stroke" strokeDasharray="4 14" strokeLinecap="square" />
        </svg>
        {PATH.map(([x, y], i) => {
          const s = i + 1;
          const free = isUnlocked(p, index, s);
          const rec = p.progress[progressKey(region.key, s)];
          const boss = s === STAGES_PER_REGION;
          const here = stageRank(index, s) === front;
          return (
            <button key={s} type="button" disabled={!free} onClick={() => { audio.play("click"); setChoice(s); }} className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center transition hover:scale-110 disabled:hover:scale-100" style={{ left: `${x}%`, top: `${y}%` }} aria-label={`Étape ${s} : ${region.stages[i]}`}>
              {here && <Icon name="horseshoe" size={48} className="a-bob absolute -top-12" />}
              <span className={cx("frame-sm pixel outlined-sm grid place-items-center font-bold text-white", boss ? "h-14 w-14 text-3xl sm:h-20 sm:w-20" : "h-9 w-9 text-xl sm:h-14 sm:w-14 sm:text-2xl", stage === s ? "btn-gold" : !free ? "btn-dark" : boss ? "btn-red" : rec ? "btn-green" : "btn-violet", here && "a-ready")}>
                {!free ? <Icon name="lock" size={24} /> : boss ? <Icon name="skull" size={48} /> : s}
              </span>
              {rec && <Stars value={rec.stars} max={3} size={24} className="absolute -bottom-4" />}
            </button>
          );
        })}
        {!open && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="frame frame-panel grid place-items-center gap-1 text-center">
              <Icon name="lock" size={72} />
              <b className="pixel text-xl text-cream">Région scellée</b>
              <p className="text-sm text-mist">Terrassez {ENEMY[REGIONS[index - 1].boss].name} pour ouvrir le passage.</p>
            </div>
          </div>
        )}
      </Panel>

      <Panel gold className="flex shrink-0 flex-col gap-2.5 flat:w-[380px] flat:overflow-y-auto short:w-[350px]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs text-mist">Étape {index + 1}-{stage} · {run.waves.length} vague{run.waves.length > 1 ? "s" : ""}</span>
            <h3 className="pixel text-2xl font-bold leading-tight text-cream">{bossStage ? `${ENEMY[region.boss].name}, ${ENEMY[region.boss].title}` : region.stages[stage - 1]}</h3>
          </div>
          <Stars value={record?.stars ?? 0} max={3} />
        </div>
        {modsLabel(run.mods) && <p className="frame-sm frame-slot flex items-center gap-2 text-sm text-[#ffd9a0]"><Icon name={run.mods.icon} size={24} />{modsLabel(run.mods)}</p>}
        {region.law && (
          <p className="frame-sm frame-slot text-sm leading-snug text-[#f3d6ff]">
            <b className="pixel flex items-center gap-1 text-base" style={{ color: region.accent }}><Icon name="astral" size={24} />Loi du monde : {region.law.name}</b>
            {region.law.text}
          </p>
        )}
        <div className="relative flex h-36 shrink-0 items-end justify-center overflow-hidden" style={{ background: `linear-gradient(180deg, #150c33, ${region.accent}44)`, boxShadow: "inset 0 0 0 3px #120a28" }}>
          {(bossStage ? [region.boss] : foes).map((f) => (
            <Sprite key={f} kind="beast" id={f} box={bossStage ? "boss" : "card"} scale={bossStage ? 0.5 : foes.length > 2 ? 0.64 : 0.75} flip className={bossStage ? undefined : foes.length > 2 ? "-mx-7" : "-mx-4"} />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {foes.map((f) => (
            <li key={f} className="flex items-center gap-1">
              <Icon name={ENEMY[f].element} size={24} />
              <span style={{ color: ELEMENT[ENEMY[f].element].color }}>{ENEMY[f].name}</span>
              {ENEMY[f].trait && <span className="rounded bg-[#2b205a] px-1.5 text-xs text-mist">{ENEMY[f].trait}</span>}
            </li>
          ))}
        </ul>
        <p className="text-sm" style={{ color: ELEMENT[counterOf(foes)].color }}>
          <Icon name={counterOf(foes)} size={24} className="mr-1 align-middle" />
          Faiblesse du royaume : {ELEMENT[counterOf(foes)].label} — alignez vos chevaux pour frapper ×{ELEMENT_BONUS}.
        </p>
        <div className="frame-sm frame-slot flex items-center gap-3">
          <Icon name="sword" size={48} className="-my-1" />
          <div className="flex-1 leading-tight">
            <span className="text-xs text-mist">Votre puissance / conseillée</span>
            <b className="pixel block text-xl text-cream">{nf(power)} <span className="text-mist">/ {nf(reco)}</span></b>
          </div>
          <b className="pixel text-lg" style={{ color: verdict.color }}>{verdict.text}</b>
        </div>
        <div className="grid gap-1.5 text-sm">
          <div className="flex flex-wrap items-center gap-x-3">
            <span className="text-mist">Butin</span>
            <span className="pixel flex items-center gap-1 text-lg text-cream"><Icon name="coin" size={24} />{short(rewards.coins)}</span>
            <span className="pixel flex items-center gap-1 text-lg text-cream"><Icon name="upgrade" size={24} />{short(rewards.horseXp)} XP</span>
            <span className="flex items-center gap-1 text-mist"><Icon name="chest" size={24} />{Math.round(rewards.gearChance * 100)} %</span>
            {rewards.relicChance > 0 && <span className="flex items-center gap-1 text-[#8ff5e0]" title="Chance de relique"><Icon name="relic-genese" size={24} />{rewards.relicChance.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span>}
          </div>
          <div className={cx("frame-sm frame-slot flex flex-wrap items-center gap-x-3", record && "opacity-50")}>
            <span className="w-full text-xs text-gold">{record ? "Première victoire : déjà reçue" : "Première victoire"}</span>
            {rewards.first.gems && <span className="pixel flex items-center gap-1 text-lg"><Icon name="gem" size={24} />{rewards.first.gems}</span>}
            {rewards.first.tokens && <span className="pixel flex items-center gap-1 text-lg"><Icon name="token" size={24} />{rewards.first.tokens}</span>}
            {rewards.first.items?.essence && <span className="pixel flex items-center gap-1 text-lg"><Icon name="essence" size={24} />{rewards.first.items.essence}</span>}
            {rewards.first.gear && <Icon name="chest-royal" size={24} />}
            {rewards.first.relic && <span className="pixel flex items-center gap-1 text-lg text-[#8ff5e0]"><Icon name="relic-singularite" size={24} />Relique garantie</span>}
            {bossStage && (
              <span className="mt-1 flex w-full items-center gap-2 border-t-2 border-[#33296b] pt-1.5">
                <Portrait id={region.trophy} size={48} />
                <span className="leading-tight"><HorseName def={HORSE[region.trophy]} className="pixel block text-lg text-cream" /><RarityTag rarity={HORSE[region.trophy].rarity} className="!text-xs" /></span>
              </span>
            )}
          </div>
        </div>
        <div className="mt-auto grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex gap-1">{p.team.map((k, i) => (k ? <Portrait key={k} id={k} stage={p.horses.find((h) => h.key === k)?.stage} size={48} /> : <span key={i} className="frame-sm frame-slot h-12 w-12" />))}</span>
            <Button size="sm" tone="dark" onClick={() => go("collection")}>Équipe</Button>
          </div>
          <Button tone="gold" size="lg" icon="swords" className="shiny" disabled={!available || busy} onClick={() => void enterRun("histoire", { stage: globalStage })}>{record ? "Rejouer" : "Combattre"}</Button>
        </div>
      </Panel>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Vagues infinies */
/* ------------------------------------------------------------------- Noël */
/** Carte de l'événement XMAS DAYS : seuls les méchants de Noël rôdent dans le Village de Sucre d'Orge. */
function NoelMode() {
  const p = useGame((s) => s.player)!;
  const enterRun = useGame((s) => s.enterRun);
  const go = useGame((s) => s.go);
  const region = NOEL_REGION;
  const unlocked = (s: number) => s === 1 || !!p.progress[progressKey("noel", s - 1)];
  const suggested = (() => {
    for (let s = 1; s <= STAGES_PER_REGION; s++) if (!p.progress[progressKey("noel", s)]) return s;
    return STAGES_PER_REGION;
  })();
  const [choice, setChoice] = useState<number | null>(null);
  const stage = choice ?? suggested;
  const run = buildRun("noel", { stage, frontier: frontier(p) });
  const record = p.progress[progressKey("noel", stage)];
  const rewards = runRewards(run, true);
  const power = teamPower(p.horses, p.gear, p.team, p.horses.length);
  const reco = recommendedFor(run);
  const verdict = power >= reco * 1.15 ? { text: "Facile", color: "#8df08f" } : power >= reco * 0.85 ? { text: "Équilibré", color: "#ffd84a" } : power >= reco * 0.6 ? { text: "Risqué", color: "#ffa04d" } : { text: "Périlleux", color: "#ff7a8a" };
  const foes = [...new Set(run.waves.flat().map((u) => u.enemy))];
  const bossStage = [5, 7, 9, 10].includes(stage);
  const tickets = xmasTicketsFor(stage, !record);
  const special = stage === 5 ? "christophe" : stage === 7 ? "reindeer" : stage === STAGES_PER_REGION ? "both" : null;
  const specialMissing = special === "both"
    ? ["christophe", "reindeer"].filter((k) => !p.horses.some((h) => h.key === k))
    : special && !p.horses.some((h) => h.key === special) ? [special] : [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 tall:overflow-y-auto flat:flex-row">
      <Panel gold className={cx("relative min-h-[300px] flex-1 overflow-hidden tall:h-[380px] tall:flex-none")}>
        <span className="pixelated absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(region.background), filter: "brightness(.85)" }} />
        <span className="absolute inset-0 bg-gradient-to-b from-[#120a2eb3] via-transparent to-[#120a2e99]" />
        <div className="absolute left-3 top-2">
          <h2 className="pixel outlined text-3xl font-bold sm:text-4xl" style={{ color: region.accent }}>{region.name}</h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-2"><RarityTag rarity="xmas" className="!text-xs" /><p className="outlined-sm text-sm text-cream">{region.tagline}</p></div>
        </div>
        <div className="absolute right-3 top-2 z-[2] flex items-center gap-1" title="Tickets cadeaux de l'événement">
          <span className="frame-sm frame-panel pixel flex items-center gap-1.5 px-2 py-1 text-base font-bold text-[#ffb3c1]"><Icon name="gift" size={24} />{nf(p.xmasTickets)}</span>
        </div>
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline points={PATH.map((q) => q.join()).join(" ")} fill="none" stroke="#120a28" strokeWidth="9" vectorEffect="non-scaling-stroke" strokeDasharray="4 14" strokeLinecap="square" />
          <polyline points={PATH.map((q) => q.join()).join(" ")} fill="none" stroke="#fff0b8" strokeWidth="5" vectorEffect="non-scaling-stroke" strokeDasharray="4 14" strokeLinecap="square" />
        </svg>
        {PATH.map(([x, y], i) => {
          const s = i + 1;
          const free = unlocked(s);
          const rec = p.progress[progressKey("noel", s)];
          const boss = [5, 7, 9, 10].includes(s);
          const here = s === suggested;
          return (
            <button key={s} type="button" disabled={!free} onClick={() => { audio.play("click"); setChoice(s); }} className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center transition hover:scale-110 disabled:hover:scale-100" style={{ left: `${x}%`, top: `${y}%` }} aria-label={`Étape ${s} : ${region.stages[i]}`}>
              {here && <Icon name="horseshoe" size={48} className="a-bob absolute -top-12" />}
              <span className={cx("frame-sm pixel outlined-sm grid place-items-center font-bold text-white", boss ? "h-14 w-14 text-3xl sm:h-20 sm:w-20" : "h-9 w-9 text-xl sm:h-14 sm:w-14 sm:text-2xl", stage === s ? "btn-gold" : !free ? "btn-dark" : boss ? "btn-red" : rec ? "btn-green" : "btn-violet", here && "a-ready")}>
                {!free ? <Icon name="lock" size={24} /> : boss ? <Icon name="skull" size={48} /> : s}
              </span>
              {rec && <Stars value={rec.stars} max={3} size={24} className="absolute -bottom-4" />}
            </button>
          );
        })}
      </Panel>

      <Panel gold className="flex shrink-0 flex-col gap-2.5 flat:w-[380px] flat:overflow-y-auto short:w-[350px]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs text-mist">Noël {stage} · {run.waves.length} vague{run.waves.length > 1 ? "s" : ""}</span>
            <h3 className="pixel text-2xl font-bold leading-tight text-cream">{bossStage ? `${ENEMY[NOEL_STAGE_BOSS[stage]].name}, ${ENEMY[NOEL_STAGE_BOSS[stage]].title}` : region.stages[stage - 1]}</h3>
          </div>
          <Stars value={record?.stars ?? 0} max={3} />
        </div>
        {modsLabel(run.mods) && <p className="frame-sm frame-slot flex items-center gap-2 text-sm text-[#ffd9a0]"><Icon name={run.mods.icon} size={24} />{modsLabel(run.mods)}</p>}
        <div className="relative flex h-36 shrink-0 items-end justify-center overflow-hidden" style={{ background: `linear-gradient(180deg, #150c33, ${region.accent}44)`, boxShadow: "inset 0 0 0 3px #120a28" }}>
          {(bossStage ? [NOEL_STAGE_BOSS[stage]] : foes).map((f) => (
            <Sprite key={f} kind="beast" id={f} box={bossStage ? "boss" : "card"} scale={bossStage ? 0.5 : foes.length > 2 ? 0.64 : 0.75} flip className={bossStage ? undefined : foes.length > 2 ? "-mx-7" : "-mx-4"} />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {foes.map((f) => (
            <li key={f} className="flex items-center gap-1">
              <Icon name={ENEMY[f].element} size={24} />
              <span style={{ color: ELEMENT[ENEMY[f].element].color }}>{ENEMY[f].name}</span>
              {ENEMY[f].trait && <span className="rounded bg-[#2b205a] px-1.5 text-xs text-mist">{ENEMY[f].trait}</span>}
              {ENEMY[f].transform && (
                <span className="flex items-center gap-1 rounded bg-[#7a0f1e] px-1.5 text-xs text-[#ffb3c1]" title="Se transformera en boss une fois battu">
                  <Icon name="star" size={16} />→ {ENEMY[ENEMY[f].transform].name}
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className="text-sm" style={{ color: ELEMENT[counterOf(foes)].color }}>
          <Icon name={counterOf(foes)} size={24} className="mr-1 align-middle" />
          Faiblesse du royaume : {ELEMENT[counterOf(foes)].label} — alignez vos chevaux pour frapper ×{ELEMENT_BONUS}.
        </p>
        <div className="frame-sm frame-slot flex items-center gap-3">
          <Icon name="sword" size={48} className="-my-1" />
          <div className="flex-1 leading-tight">
            <span className="text-xs text-mist">Votre puissance / conseillée</span>
            <b className="pixel block text-xl text-cream">{nf(power)} <span className="text-mist">/ {nf(reco)}</span></b>
          </div>
          <b className="pixel text-lg" style={{ color: verdict.color }}>{verdict.text}</b>
        </div>
        <div className="grid gap-1.5 text-sm">
          <div className="flex flex-wrap items-center gap-x-3">
            <span className="text-mist">Butin</span>
            <span className="pixel flex items-center gap-1 text-lg text-cream"><Icon name="coin" size={24} />{short(rewards.coins)}</span>
            <span className="pixel flex items-center gap-1 text-lg text-cream"><Icon name="upgrade" size={24} />{short(rewards.horseXp)} XP</span>
            <span className="flex items-center gap-1 text-mist"><Icon name="chest" size={24} />{Math.round(rewards.gearChance * 100)} %</span>
            <span className="pixel flex items-center gap-1 text-lg text-[#ffb3c1]" title="Tickets cadeaux pour la boîte cadeau de Noël"><Icon name="gift" size={24} />+{tickets}</span>
          </div>
          {specialMissing.length > 0 && !record && (
            <p className="flex items-center gap-2 text-[#ffd9e0]">
              <Icon name="star" size={24} />
              Première victoire : {specialMissing.map((k) => HORSE[k].name).join(" et ")}{specialMissing.length > 1 ? " vous rejoignent" : " vous rejoint"} !
            </p>
          )}
          <Button tone="red" size="lg" icon="swords" className="shiny w-full" disabled={!unlocked(stage)} onClick={() => void enterRun("noel", { stage })}>Combattre</Button>
          <Button tone="dark" size="sm" className="w-full" onClick={() => go("invocation", "noel")}>Boîte cadeau de Noël · tickets cadeaux</Button>
        </div>
      </Panel>
    </div>
  );
}

/** Boss de chaque étape-boss de Noël : l'ours givré, le wendigo, le mammouth, puis l'essaim en finale. */
const NOEL_STAGE_BOSS: Record<number, string> = { 5: "ours-polaire-givre", 7: "wendigo-noel", 9: "mammouth-noel", 10: "essaim-rouges-gorges" };

function EndlessMode() {
  const p = useGame((s) => s.player)!;
  const busy = useGame((s) => s.busy);
  const { enterRun } = useGame.getState();
  const tier = Math.max(1, p.records.endless.tier);
  const run = buildRun("infini", { tier, frontier: frontier(p) });
  const rewards = runRewards(run, true);
  const power = teamPower(p.horses, p.gear, p.team, p.horses.length);
  const reco = recommendedFor(run);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 tall:overflow-y-auto flat:flex-row">
      <Panel className="relative min-h-[280px] flex-1 overflow-hidden tall:flex-none short:overflow-y-auto">
        <span className="pixelated absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(run.region.background), filter: "brightness(.6) saturate(1.2)" }} />
        <span className="absolute inset-0 bg-gradient-to-t from-[#150c33] via-[#2a0a3acc] to-transparent" />
        <div className="relative flex min-h-full flex-col items-center justify-center gap-2 p-2 text-center sm:p-4">
          <Icon name="skull" size={96} className="a-bob" />
          <h2 className="pixel outlined text-5xl tall:text-4xl font-bold text-[#e6c6ff]">Vagues Infinies</h2>
          <p className="max-w-xl text-cream">{MODE.infini.text} Chaque palier franchi rapporte davantage ; la chute ne coûte que le palier en cours.</p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <span className="frame-sm frame-slot px-3"><span className="block text-xs text-mist">Palier actuel</span><b className="pixel text-3xl text-gold">{tier}</b></span>
            <span className="frame-sm frame-slot px-3"><span className="block text-xs text-mist">Meilleur palier</span><b className="pixel text-3xl text-[#c79dff]">{p.records.endless.best}</b></span>
            <span className="frame-sm frame-slot px-3"><span className="block text-xs text-mist">Royaume</span><b className="pixel text-xl" style={{ color: run.region.accent }}>{run.region.name}</b></span>
          </div>
          <div className="mt-3 flex items-end justify-center">
            {run.waves.flat().slice(0, 6).map((u, i) => <Sprite key={i} kind="beast" id={u.enemy} scale={0.62} flip className="-mx-5" />)}
          </div>
        </div>
      </Panel>
      <Panel gold className="flex shrink-0 flex-col gap-2.5 flat:w-[360px] flat:overflow-y-auto short:w-[330px]">
        <h3 className="pixel text-2xl font-bold text-cream">Palier {tier}</h3>
        {modsLabel(run.mods) && <p className="frame-sm frame-slot flex items-center gap-2 text-sm text-[#ffd9a0]"><Icon name={run.mods.icon} size={24} />{modsLabel(run.mods)}</p>}
        <div className="frame-sm frame-slot flex items-center gap-3">
          <Icon name="sword" size={48} className="-my-1" />
          <div className="flex-1 leading-tight">
            <span className="text-xs text-mist">Puissance / conseillée</span>
            <b className="pixel block text-xl text-cream">{nf(power)} <span className="text-mist">/ {nf(reco)}</span></b>
          </div>
        </div>
        <ul className="grid gap-1 text-sm text-mist">
          <li className="flex items-center gap-2"><Icon name="coin" size={24} />{short(rewards.coins)} pièces et {short(rewards.horseXp)} XP par cheval</li>
          <li className="flex items-center gap-2"><Icon name="gem" size={24} />{rewards.first.gems} gemmes, {rewards.first.tokens} jetons</li>
          {tier % 5 === 0 && <li className="flex items-center gap-2 text-gold"><Icon name="chest-royal" size={24} />Coffre d&apos;équipement en bonus (palier multiple de 5)</li>}
          {tier % 4 === 1 && <li className="flex items-center gap-2 text-[#ff9aa5]"><Icon name="skull" size={24} />Un boss garde ce palier</li>}
        </ul>
        <Bar value={p.records.endless.best} max={Math.max(10, tier)} color="#c79dff" height={14} label={`Record : palier ${p.records.endless.best}`} />
        <Button tone="gold" size="lg" icon="swords" className="shiny mt-auto" disabled={busy} onClick={() => void enterRun("infini")}>Entrer dans les vagues</Button>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------- Assaut de boss */
function BossMode() {
  const p = useGame((s) => s.player)!;
  const busy = useGame((s) => s.busy);
  const { enterRun } = useGame.getState();
  const [picked, setPicked] = useState(0);
  const power = teamPower(p.horses, p.gear, p.team, p.horses.length);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto flat:flex-row flat:overflow-visible">
      <div className="flex shrink-0 gap-2 overflow-x-auto pb-1 flat:min-h-0 flat:w-80 flat:flex-col flat:overflow-y-auto flat:overflow-x-hidden flat:pr-1 short:w-64">
        {REGIONS.map((r, i) => {
          const beaten = p.records.boss[String(i)] ?? 0;
          const prev = i === 0 || (p.records.boss[String(i - 1)] ?? 0) >= 1 || Boolean(p.progress[progressKey(REGIONS[i - 1].key, STAGES_PER_REGION)]);
          const e = ENEMY[r.boss];
          return (
            <button key={r.key} type="button" disabled={!prev} onClick={() => { audio.play("click"); setPicked(i); }} className={cx("frame flex w-64 shrink-0 items-center gap-3 text-left transition hover:brightness-125 disabled:opacity-45 flat:w-full", picked === i ? "frame-gold" : "frame-slot")}>
              <Sprite kind="beast" id={r.boss} box="card" scale={0.42} flip className="shrink-0" />
              <span className="min-w-0 flex-1">
                <b className="pixel block truncate text-xl leading-tight" style={{ color: r.accent }}>{e.name}</b>
                <span className="block truncate text-xs text-mist">{e.title} · {r.name}</span>
                <span className="mt-0.5 flex gap-1">{[1, 2, 3].map((d) => <Icon key={d} name={beaten >= d ? "star" : "star-off"} size={16} />)}</span>
              </span>
              {!prev && <Icon name="lock" size={24} />}
            </button>
          );
        })}
      </div>
      {REGIONS.map((r, i) => {
        if (i !== picked) return null;
        const e = ENEMY[r.boss];
        return (
          <Panel key={r.key} gold className="flex min-w-0 flex-1 flex-col gap-3 tall:flex-none flat:overflow-y-auto">
            <div className="relative flex min-h-[220px] flex-1 shrink-0 items-end short:min-h-[150px] justify-center overflow-hidden" style={{ background: `linear-gradient(180deg, #1a0c33, ${r.accent}55)`, boxShadow: "inset 0 0 0 3px #120a28" }}>
              <span className="pixelated absolute inset-0 bg-cover bg-bottom opacity-45" style={{ backgroundImage: backdropUrl(r.background) }} />
              <Sprite kind="beast" id={r.boss} box="boss" scale={1.15} flip className="relative mb-2" />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="pixel text-3xl font-bold leading-none text-cream">{e.name}</h3>
                <p className="text-sm" style={{ color: ELEMENT[e.element].color }}>{e.title} · {e.element === "ombre" ? "Ombre" : ELEMENT[e.element].label}</p>
              </div>
              <span className="pixel text-lg text-mist">Puissance {nf(power)}</span>
            </div>
            <p className="text-sm text-mist">Le boss prépare une attaque chargée : frappez, gelez ou étourdissez pour briser sa jauge et l&apos;immobiliser. Ses gardes apparaissent en difficulté héroïque et mythique.</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {[1, 2, 3].map((d) => {
                const run = buildRun("boss", { boss: i, difficulty: d, frontier: frontier(p) });
                const done = (p.records.boss[`${i}:${d}`] ?? 0) >= 1;
                const locked = d > 1 && (p.records.boss[`${i}:${d - 1}`] ?? 0) < 1;
                const rewards = runRewards(run, true);
                return (
                  <article key={d} className={cx("frame grid gap-1", done ? "frame-gold" : "frame-slot", locked && "opacity-50")}>
                    <b className="pixel text-xl text-cream">{BOSS_DIFFICULTY[d - 1]}</b>
                    <span className="text-xs text-mist">Conseillé {short(recommendedFor(run))} · {run.waves.length} vague{run.waves.length > 1 ? "s" : ""}</span>
                    <span className="pixel flex flex-wrap items-center gap-x-2 text-base text-gold"><Icon name="gem" size={24} />{rewards.first.gems}<Icon name="token" size={24} />{rewards.first.tokens}<Icon name="astral" size={24} />{rewards.first.items?.astral ?? 0}</span>
                    <Button tone={done ? "green" : "gold"} disabled={busy || locked} onClick={() => void enterRun("boss", { boss: i, difficulty: d })}>{done ? "Rejouer" : locked ? "Verrouillé" : "Assaut"}</Button>
                  </article>
                );
              })}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- Défi du jour */
function DailyMode() {
  const p = useGame((s) => s.player)!;
  const busy = useGame((s) => s.busy);
  const { enterRun } = useGame.getState();
  const day = today();
  const done = p.records.daily === day;
  const open = clearedCount(p) >= 3;
  const run = buildRun("defi", { day, frontier: frontier(p) });
  const rewards = runRewards(run, true);
  const power = teamPower(p.horses, p.gear, p.team, p.horses.length);
  const reco = recommendedFor(run);
  return (
    <div className="grid h-full min-h-0 place-items-center overflow-y-auto">
      <Panel gold className="w-full max-w-2xl">
        <div className="relative mb-3 flex h-44 items-end justify-center overflow-hidden" style={{ boxShadow: "inset 0 0 0 3px #120a28" }}>
          <span className="pixelated absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(run.region.background), filter: done ? "grayscale(.7) brightness(.5)" : "brightness(.75)" }} />
          <span className="absolute inset-0 bg-gradient-to-t from-[#150c33] to-transparent" />
          <Sprite kind="beast" id={run.region.boss} box="boss" scale={0.8} flip className="relative mb-1" />
          {done && <span className="absolute inset-0 grid place-items-center"><Icon name="check" size={96} /></span>}
        </div>
        <h2 className="pixel text-3xl font-bold text-cream">Défi du Jour</h2>
        <p className="mb-3 text-sm text-mist">{MODE.defi.text} — aujourd&apos;hui : <b style={{ color: run.region.accent }}>{run.region.name}</b>.</p>
        <div className="frame-sm frame-slot mb-3 flex items-center gap-3">
          <Icon name={run.mods.icon} size={48} className="-my-1" />
          <div><b className="pixel block text-xl text-[#ffd9a0]">{run.mods.name}</b><span className="text-sm text-mist">{run.mods.text}</span></div>
        </div>
        <ul className="mb-3 grid gap-1 text-sm text-mist">
          <li className="flex items-center gap-2"><Icon name="gem" size={24} />{rewards.first.gems} gemmes · <Icon name="token" size={24} />{rewards.first.tokens} jetons · <Icon name="astral" size={24} />{rewards.first.items?.astral ?? 0} cristaux astraux</li>
          <li className="flex items-center gap-2"><Icon name="chest-royal" size={24} />Coffre légendaire garanti · <Icon name="coin" size={24} />{short(rewards.coins)} pièces</li>
          <li className="flex items-center gap-2"><Icon name="sword" size={24} />Puissance {nf(power)} / conseillée {nf(reco)}</li>
        </ul>
        <Button tone="gold" size="lg" icon="swords" className={cx("w-full", !done && open && "shiny")} disabled={busy || done || !open} onClick={() => void enterRun("defi")}>
          {done ? "Relevé aujourd'hui" : open ? "Relever le défi" : `Encore ${3 - clearedCount(p)} étape(s) d'histoire`}
        </Button>
        <p className="mt-2 text-center text-xs text-mist">{dailyChallenge(day).mods.name} change chaque jour, ainsi que le royaume attaqué.</p>
      </Panel>
    </div>
  );
}
