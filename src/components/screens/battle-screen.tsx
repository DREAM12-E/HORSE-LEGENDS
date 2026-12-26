"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { backdropUrl } from "@/game/assets";
import { audio } from "@/game/audio";
import { BattleEngine, HARMONY_MAX, type BattleEvent } from "@/game/battle/engine";
import { BattleRenderer, battleLayout, loadBackdrop, watchBattleView } from "@/game/battle/renderer";
import { allySpecs, enemySpecs, engineOpts } from "@/game/battle/setup";
import { ELEMENT, RARITY } from "@/game/data/core";
import { HORSE } from "@/game/data/horses";
import { MODE, buildRun } from "@/game/data/mechanics";
import { ENEMY, REGIONS, STAGES_PER_REGION } from "@/game/data/world";
import { teamPower, teamSynergy } from "@/game/logic/progression";
import { frontier, type BattleOutcome, type GrantedReward } from "@/game/logic/snapshot";
import { useGame, type BattleRef } from "@/game/store";
import type { View } from "@/game/view";
import { ALL_ANIMS, loadAll } from "@/game/sprites/bank";
import { RewardTile } from "../shell";
import { HorseName, isFestiveHorse } from "../horse-name";
import { Portrait, Sprite, onTick } from "../sprites";
import { Bar, Button, Icon, Modal, RarityTag, Stars, cx, nf } from "../ui/kit";

interface AllyHud {
  id: number;
  key: string;
  stage: number;
  hp: number;
  max: number;
  energy: number;
  alive: boolean;
  queued: boolean;
  row: number;
}
interface Hud {
  allies: AllyHud[];
  boss: { name: string; title: string; element: keyof typeof ELEMENT; hp: number; max: number; charge: { left: number; ratio: number } | null } | null;
  harmony: number;
  ultimate: boolean;
  wave: number;
  waves: number;
  time: number;
}
interface Banner {
  id: number;
  text: string;
  sub?: string;
  tone: "wave" | "boss" | "win" | "lose" | "break" | "galop" | "law";
}
interface CutIn {
  id: number;
  key: string;
  stage: number;
  name: string;
  owner: string;
  grand: boolean;
  foe: boolean;
}

const STEP = 1 / 60;
const GRAND = new Set(["legendaire", "mythique", "secret", "xmas"]);
const SPEEDS = [1, 2, 3];

function readHud(e: BattleEngine): Hud {
  const boss = e.boss;
  const def = boss && ENEMY[boss.spec.key];
  return {
    allies: e.units.filter((u) => u.spec.side === 0).map((u) => ({ id: u.id, key: u.spec.key, stage: u.spec.stage, hp: u.hp, max: u.maxHp, energy: u.energy, alive: u.alive, queued: u.queued, row: u.spec.row })),
    boss: boss && def ? { name: def.name, title: def.title ?? "", element: def.element, hp: boss.hp, max: boss.maxHp, charge: boss.charge ? { left: boss.charge.time, ratio: boss.charge.hp / boss.charge.max } : null } : null,
    harmony: e.harmony,
    ultimate: e.ultimateReady,
    wave: e.wave + 1,
    waves: e.waveCount,
    time: e.time,
  };
}

/** Regroupe les récompenses identiques pour un bilan compact. */
function mergeLoot(list: readonly GrantedReward[]): GrantedReward[] {
  const out: GrantedReward[] = [];
  for (const r of list) {
    if (r.kind === "gear" || r.kind === "horse") {
      out.push(r);
      continue;
    }
    const same = out.find((o): o is typeof r => o.kind === r.kind && (o.kind !== "item" || (r.kind === "item" && o.key === r.key)));
    if (same) same.amount += r.amount;
    else out.push({ ...r });
  }
  return out;
}

export function BattleScreen({ run }: { run: BattleRef }) {
  const player = useGame((s) => s.player)!;
  // Figé au montage : les records évoluent en fin de combat (palier infini suivant).
  const [spec] = useState(() => buildRun(run.mode, { stage: run.params.stage || undefined, tier: player.records.endless.tier, boss: run.params.boss, difficulty: run.params.difficulty, day: run.params.day, frontier: frontier(player) }));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BattleEngine | null>(null);
  const pausedRef = useRef(false);
  const settings = useGame((s) => s.settings);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [cut, setCut] = useState<CutIn | null>(null);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState<{ won: boolean; mvp: { key: string; stage: number; damage: number } | null } | null>(null);
  const [outcome, setOutcome] = useState<BattleOutcome | null>(null);

  const pause = useCallback((on: boolean) => {
    pausedRef.current = on;
    setPaused(on);
  }, []);

  const settle = useCallback(async () => {
    const e = engineRef.current;
    if (!e) return;
    const result = await useGame.getState().act<BattleOutcome>("finishRun", {
      battleId: run.id, won: e.won, time: e.time, alive: e.side(0).length,
      kills: Math.min(80, e.kills), skills: Math.min(400, e.skillsUsed),
      reactions: Math.min(400, e.reactions), counters: Math.min(400, e.counters), galops: Math.min(60, e.galops),
    });
    if (result) setOutcome(result);
  }, [run.id]);

  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    let view: View | null = null;
    let renderer: BattleRenderer | null = null;
    // Rotation du téléphone en plein combat : la caméra et les combattants se replacent.
    const unfit = watchBattleView(canvasRef.current!, (v) => {
      view = v;
      renderer?.setView(v);
    });
    const { player: p, settings: opts } = useGame.getState();
    const synergy = teamSynergy(p!.team, p!.horses.length);
    const allies = allySpecs(p!.team, p!.horses, p!.gear, synergy);
    const waves = enemySpecs(spec);
    const jobs = [
      ...allies.map((a) => () => loadAll("horse", a.key, a.stage)),
      ...[...new Set(waves.flat().flatMap((w) => [w.key, ...(w.transform ? [w.transform.key] : [])]))].map((key) => () => loadAll("beast", key, 0, ALL_ANIMS)),
    ];
    let done = 0;
    let id = 0;
    let freeze = 0;
    audio.music(spec.waves.some((w) => w.some((u) => ENEMY[u.enemy].boss || ENEMY[u.enemy].transform)) ? "boss" : "battle");

    const start = async () => {
      const [backdrop] = await Promise.all([
        loadBackdrop(spec.region.background),
        document.fonts.load('400 24px "Jersey 10"'),
        ...jobs.map(async (job) => {
          await job();
          done += 1;
          if (alive) setProgress(done / jobs.length);
        }),
      ]);
      if (!alive || !canvasRef.current || !view) return;
      const engine = new BattleEngine(allies, waves, Math.floor(Math.random() * 1e9), { ...engineOpts(spec, synergy), layout: battleLayout(view, spec.region) });
      engine.auto = opts.auto;
      engineRef.current = engine;
      const stage = new BattleRenderer(canvasRef.current, engine, spec.region, backdrop, view);
      renderer = stage;
      setHud(readHud(engine));

      const announce = (e: BattleEvent) => {
        if (e.type === "wave") {
          const bossKey = waves[e.index]?.find((u) => u.boss)?.key;
          setBanner(bossKey ? { id: ++id, text: ENEMY[bossKey].name, sub: ENEMY[bossKey].title, tone: "boss" } : { id: ++id, text: `Vague ${e.index + 1} / ${e.total}`, tone: "wave" });
        }
        if (e.type === "break") setBanner({ id: ++id, text: "Rupture !", sub: "La garde est brisée", tone: "break" });
        if (e.type === "lawWarn") setBanner({ id: ++id, text: e.law.name, sub: "Le monde se réveille…", tone: "law" });
        if (e.type === "galop") {
          setCut({ id: ++id, key: engine.unit(e.units[0])?.spec.key ?? "nebula", stage: 0, name: "Galop Légendaire", owner: "L'équipe entière", grand: true, foe: false });
        }
        if (e.type === "end") {
          audio.music("none");
          audio.play(e.won ? "victory" : "defeat");
          setBanner({ id: ++id, text: e.won ? "Victoire !" : "Défaite", tone: e.won ? "win" : "lose" });
        }
        if (e.type === "cast") {
          const u = engine.unit(e.unit);
          if (!u) return;
          const foe = u.spec.side === 1;
          if (foe && !u.spec.boss) return;
          const grand = foe || GRAND.has(HORSE[u.spec.key].rarity);
          if (grand) freeze = 0.62;
          setCut({ id: ++id, key: u.spec.key, stage: u.spec.stage, name: e.skill.name, owner: e.counter ? `${u.spec.name} · Parade` : u.spec.name, grand, foe });
        }
      };

      let last = 0;
      let bank = 0;
      let hudAt = 0;
      stop = onTick((now) => {
        const dt = Math.min(0.05, (now - (last || now)) / 1000);
        last = now;
        if (pausedRef.current) return;
        const { speed } = useGame.getState().settings;
        let sim = 0;
        if (freeze > 0) freeze -= dt;
        else {
          bank += dt * speed;
          while (bank >= STEP) {
            bank -= STEP;
            sim += STEP;
            engine.step(STEP);
            for (const e of engine.events.splice(0)) {
              stage.handle(e);
              announce(e);
            }
            if (freeze > 0) {
              bank = 0;
              break;
            }
          }
        }
        stage.render(dt, sim);
        if (now - hudAt > 90) {
          hudAt = now;
          setHud(readHud(engine));
        }
        if (engine.phase === "done") {
          stop?.();
          const best = engine.units.filter((u) => u.spec.side === 0).sort((a, b) => b.damage - a.damage)[0];
          setEnded({ won: engine.won, mvp: best ? { key: best.spec.key, stage: best.spec.stage, damage: best.damage } : null });
          void settle();
        }
      });
    };
    start().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      stop?.();
      unfit();
    };
    // Le combat est entièrement réinitialisé par la clé du composant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (engineRef.current) engineRef.current.auto = settings.auto;
  }, [settings.auto]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      const engine = engineRef.current;
      if (!engine) return;
      if (n >= 1 && n <= 5) {
        const ally = engine.units.filter((u) => u.spec.side === 0)[n - 1];
        if (ally) engine.cast(ally.id, true);
      }
      if (e.key === " " || e.key.toLowerCase() === "g") engine.ultimate();
      if (e.key === "Escape" || e.key.toLowerCase() === "p") pause(!pausedRef.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pause]);

  const { tune, leaveBattle } = useGame.getState();
  const loading = !hud;
  const mode = MODE[run.mode];

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <canvas ref={canvasRef} className="stage absolute inset-0 h-full w-full" />

      {loading && (
        <div className="absolute inset-0 z-30 grid place-items-center">
          <div className="pixelated absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(spec.region.background), filter: "brightness(.5)" }} />
          <div className="relative grid w-[min(460px,86cqw)] place-items-center gap-3 text-center">
            <span className="pixel outlined text-2xl font-bold" style={{ color: mode.color }}>{mode.name}</span>
            <span className="pixel outlined-sm text-4xl font-bold" style={{ color: spec.region.accent }}>{spec.region.name}</span>
            <span className="pixel outlined-sm text-xl text-cream">{run.label}</span>
            {run.mods.key !== "calme" && <span className="frame-sm frame-slot px-2 text-sm text-[#ffd9a0]"><Icon name={run.mods.icon} size={24} className="mr-1 align-middle" />{run.mods.name} — {run.mods.text}</span>}
            {spec.region.law && <span className="frame-sm frame-slot px-2 text-sm text-[#ffc9f2]"><b className="pixel text-base">Loi du monde : {spec.region.law.name}</b><br />{spec.region.law.text}</span>}
            {failed ? <Button tone="red" onClick={leaveBattle}>Chargement impossible, retour</Button> : <Bar value={progress} max={1} height={18} className="w-full" label="Le troupeau se prépare…" />}
          </div>
        </div>
      )}

      {hud && !ended && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 p-2 sm:p-3 flat:flex-nowrap">
            <div className="frame-sm frame-panel pointer-events-auto flex items-center gap-2">
              <Icon name={mode.icon} size={24} />
              <span className="pixel max-w-[22cqw] tall:max-w-[36cqw] truncate text-lg font-bold leading-none text-cream">{run.label}</span>
              <span className="pixel hidden text-base text-mist sm:inline">Vague {hud.wave}/{hud.waves} · {Math.floor(hud.time)} s</span>
            </div>
            {hud.boss && (
              <div className="a-pop frame frame-panel min-w-0 max-w-2xl flex-1 tall:order-last tall:basis-full" style={{ borderWidth: 8 }}>
                <div className="mb-1 flex items-center gap-2">
                  <Icon name={hud.boss.element} size={24} />
                  <b className="pixel truncate text-xl leading-none text-[#ffb3bb]">{hud.boss.name}</b>
                  <span className="hidden truncate text-sm text-mist sm:inline">{hud.boss.title}</span>
                  <span className="pixel ml-auto pr-1 text-base text-cream">{nf(hud.boss.hp)}</span>
                </div>
                <Bar value={hud.boss.hp} max={hud.boss.max} color="#f0435c" height={18} />
                {hud.boss.charge && (
                  <div className="a-pop mt-2 flex items-center gap-2">
                    <Icon name="skull" size={24} className="a-notify" />
                    <Bar value={hud.boss.charge.ratio} max={1} color="#c06bff" height={14} className="flex-1" label={`Brisez la jauge ! ${hud.boss.charge.left.toFixed(1).replace(".", ",")} s`} />
                  </div>
                )}
              </div>
            )}
            <div className="pointer-events-auto flex gap-1.5">
              <Button size="sm" tone={settings.auto ? "gold" : "dark"} onClick={() => tune({ auto: !settings.auto })} aria-pressed={settings.auto}>Auto</Button>
              <Button size="sm" tone="blue" onClick={() => tune({ speed: SPEEDS[(SPEEDS.indexOf(settings.speed) + 1) % SPEEDS.length] })} aria-label={`Vitesse ×${settings.speed}`}>×{settings.speed}</Button>
              <Button size="sm" tone="dark" onClick={() => pause(true)}>Pause</Button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-center gap-3 bg-gradient-to-t from-[#0d0722cc] to-transparent px-2 pb-2 pt-10 sm:pb-3 tall:flex-col-reverse tall:items-center tall:gap-2">
            <div className="pointer-events-auto flex w-full justify-center gap-1.5 flat:w-auto flat:gap-2">
            {hud.allies.map((a, i) => <SkillCard key={a.id} a={a} index={i} onCast={() => engineRef.current?.cast(a.id, true)} />)}
            </div>
            {/* Harmonie : jauge collective et Galop Légendaire. */}
            <div className="pointer-events-auto flex items-center gap-2 flat:w-44 flat:flex-col flat:items-stretch xl:flat:w-52">
              <Button
                tone="gold" icon="crown" className={cx("shiny !text-xl transition", hud.ultimate ? "a-breathe" : "opacity-60 saturate-50")} disabled={!hud.ultimate}
                onClick={() => { if (engineRef.current?.ultimate()) audio.play("legend"); }}
                aria-label="Galop Légendaire (touche G)" title="Galop Légendaire"
              >
                Galop
              </Button>
              <div className="frame-sm frame-slot tall:w-44">
                <Bar value={hud.harmony} max={HARMONY_MAX} color={hud.ultimate ? "#fff0a0" : "#c58bff"} height={14} label={`Harmonie ${Math.floor(hud.harmony)} %`} />
              </div>
            </div>
          </div>
        </>
      )}

      {cut && !ended && <SkillCut key={cut.id} cut={cut} />}
      {banner && !outcome && <BannerView key={banner.id} b={banner} />}

      {paused && !ended && (
        <Modal onClose={() => pause(false)} label="Pause">
          <div className="grid gap-3 py-2 text-center">
            <h2 className="pixel text-3xl font-bold text-cream">Pause</h2>
            <ul className="grid gap-1 text-left text-sm text-mist">
              <li><b className="text-cream">1 à 5</b> : compétence du cheval. Lancée juste avant un impact ennemi, elle devient une <b className="text-gold">Parade</b> (+28 % de dégâts).</li>
              <li><b className="text-cream">G ou Espace</b> : Galop Légendaire quand l&apos;Harmonie est pleine.</li>
              <li>La <b className="text-cream">1re ligne</b> encaisse et couvre la 2e ; les corps à corps ennemis ne passent pas tant qu&apos;elle tient.</li>
              <li>Combinez les altérations : gel + feu, gel + foudre, ombre + lumière…</li>
            </ul>
            <Button tone="gold" size="lg" onClick={() => pause(false)}>Reprendre</Button>
            <Button tone="red" onClick={leaveBattle}>Abandonner le combat</Button>
          </div>
        </Modal>
      )}
      {ended && <Results won={ended.won} mvp={ended.mvp} outcome={outcome} run={run} onRetry={() => void settle()} />}
    </div>
  );
}

function SkillCard({ a, index, onCast }: { a: AllyHud; index: number; onCast: () => void }) {
  const def = HORSE[a.key];
  const g = ELEMENT[def.element];
  const full = a.energy >= 100 && a.alive;
  return (
    <button type="button" onClick={onCast} disabled={!full} title={`${def.skill.name} — ${a.row === 0 ? "1re ligne" : "2e ligne"}`} className={cx("frame-sm relative w-[18.4cqw] max-w-[136px] text-left transition enabled:hover:-translate-y-2 enabled:hover:brightness-125 short:max-w-[112px]", `frame-${def.rarity}`, full && "a-ready -translate-y-1", !a.alive && "grayscale")} style={{ ["--glow" as string]: g.color }} aria-label={`${def.skill.name}, ${def.name}`}>
      <span className="relative block overflow-hidden">
        <Portrait id={a.key} stage={a.stage} size={76} className="block !h-[clamp(56px,11cqh,96px)] !w-full object-cover object-[50%_35%] tall:!h-20" />
        <span className="absolute inset-x-0 top-0 transition-[height] duration-200" style={{ height: `${100 - a.energy}%`, background: "#0a0520b8" }} />
        <span className="pixel outlined-sm absolute left-1 top-0 text-base font-bold text-white">{index + 1}</span>
        <span className="pixel outlined-sm absolute bottom-0 left-1 text-xs text-mist">{a.row === 0 ? "AV" : "AR"}</span>
        {full && <Icon name={a.queued ? "clock" : def.element} size={24} className="a-notify absolute right-0.5 top-0.5" />}
        {!a.alive && <Icon name="skull" size={48} className="absolute inset-0 m-auto" />}
      </span>
      <span className="pixel hidden truncate text-center !text-[13.5px] leading-tight !tracking-normal text-white sm:block">{def.skill.name}</span>
      <Bar value={a.hp} max={a.max} color={a.hp / a.max < 0.3 ? "#ff8a3c" : "#4fd06a"} height={8} className="mx-1 my-1" />
      <Bar value={a.energy} max={100} color={full ? "#fff0a0" : "#ffc83a"} height={5} className="mx-1 mb-1" />
    </button>
  );
}

function SkillCut({ cut }: { cut: CutIn }) {
  const g = cut.foe ? ELEMENT[ENEMY[cut.key].element] : ELEMENT[HORSE[cut.key].element];
  if (!cut.grand)
    return (
      <div className="pointer-events-none absolute left-0 top-[17%] z-20 flex items-center gap-2 pr-6" style={{ animation: "cutin 1.25s cubic-bezier(.2,.9,.3,1) both", background: `linear-gradient(90deg, ${g.color}, ${g.color}99 70%, transparent)` }}>
        <Portrait id={cut.key} stage={cut.stage} size={64} />
        <span className="skew-x-[10deg] leading-tight">
          <b className="pixel outlined-sm block text-2xl text-white">{cut.name}</b>
          <span className="outlined-sm text-sm text-cream">{!cut.foe && isFestiveHorse(HORSE[cut.key]) ? <><HorseName def={HORSE[cut.key]} withTag={false} />{cut.owner.includes("Parade") ? " · Parade" : ""}</> : cut.owner}</span>
        </span>
      </div>
    );
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <div className="a-fade absolute inset-0 bg-[#0a0520a6]" style={{ animation: "banner 1.15s ease both" }} />
      <div className="absolute -inset-x-10 top-[27%] h-[42%] overflow-hidden tall:top-[33%] tall:h-[20%]" style={{ animation: "cutin 1.15s cubic-bezier(.2,.9,.3,1) both", background: `linear-gradient(180deg, rgb(${g.deep.join()}), ${g.color} 50%, rgb(${g.deep.join()}))`, boxShadow: `0 0 0 5px #fff, 0 0 0 10px ${cut.foe ? "#7a0f35" : "#160b30"}, 0 0 60px ${g.color}` }}>
        <div className="streaks absolute inset-0" />
        <div className="absolute -bottom-[46%] left-[8%] h-[200%] skew-x-[10deg] tall:-bottom-[30%] tall:left-[2%] tall:h-[165%]" style={{ animation: "cutin-horse 1.15s ease-out both" }}>
          {cut.foe ? <Sprite kind="beast" id={cut.key} box="boss" scale={2} className="!h-full !w-auto" /> : <Sprite id={cut.key} stage={cut.stage} anim="run" box="wide" scale={3} className="!h-full !w-auto" />}
        </div>
        <div className="absolute inset-y-0 right-[9%] flex max-w-[58%] skew-x-[10deg] flex-col items-end justify-center text-right tall:right-[13%] tall:justify-end tall:pb-2">
          <span className="pixel outlined-sm text-[clamp(1rem,2.4cqw,1.8rem)] font-bold text-cream">{!cut.foe && isFestiveHorse(HORSE[cut.key]) ? <><HorseName def={HORSE[cut.key]} withTag={false} />{cut.owner.includes("Parade") ? " · Parade" : ""}</> : cut.owner}</span>
          <b className="pixel outlined a-stamp text-[clamp(1.9rem,6cqw,5rem)] leading-[0.95] text-white">{cut.name}</b>
        </div>
      </div>
    </div>
  );
}

function BannerView({ b }: { b: Banner }) {
  const boss = b.tone === "boss";
  const color = { wave: "#fff6e0", boss: "#ff5a70", win: "#ffd257", lose: "#a9b7d6", break: "#e2b8ff", galop: "#ffe89a", law: "#ffb0ee" }[b.tone];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[30%] z-20 grid place-items-center" style={{ animation: `banner ${boss || b.tone === "galop" ? 2.1 : b.tone === "win" || b.tone === "lose" ? 2.6 : 1.4}s ease both` }}>
      <div className="w-full py-3 text-center" style={{ background: `linear-gradient(90deg, transparent, ${boss ? "#4a0a22e6" : "#120a2ed9"} 22% 78%, transparent)`, boxShadow: boss ? "0 -3px 0 #ff5a7088, 0 3px 0 #ff5a7088" : undefined }}>
        {boss && <span className="pixel text-lg tracking-[0.4em] text-[#ffb3bb]">DANGER</span>}
        <b className="pixel outlined block text-[clamp(2.2rem,7cqw,5rem)] leading-none" style={{ color }}>{b.text}</b>
        {b.sub && <span className="pixel outlined-sm text-xl text-cream">{b.sub}</span>}
      </div>
    </div>
  );
}

function Results({ won, mvp, outcome, run, onRetry }: { onRetry: () => void; won: boolean; mvp: { key: string; stage: number; damage: number } | null; outcome: BattleOutcome | null; run: BattleRef }) {
  const player = useGame((s) => s.player)!;
  const busy = useGame((s) => s.busy);
  const { enterRun, leaveBattle, go, setRegionView } = useGame.getState();
  if (!outcome)
    return (
      <div className="a-fade absolute inset-0 z-30 grid place-items-center bg-[#0a0520b3]">
        <div className="grid place-items-center gap-3 text-center">
          <Icon name="chest" size={96} className="a-bob" />
          <p className="pixel text-xl text-cream">{busy ? "Partage du butin…" : "Le butin n'a pas pu être enregistré."}</p>
          {!busy && <div className="flex gap-2"><Button tone="gold" onClick={onRetry}>Réessayer</Button><Button tone="dark" onClick={leaveBattle}>Quitter</Button></div>}
        </div>
      </div>
    );
  const loot = mergeLoot([...outcome.firstClear, ...outcome.drops]);
  const recruit = loot.find((l) => l.kind === "horse");
  const stage = run.params.stage;
  const nextStory = run.mode === "histoire" && won && stage < REGIONS.length * STAGES_PER_REGION ? stage + 1 : null;
  const nextNoel = run.mode === "noel" && won && stage > 0 && stage < STAGES_PER_REGION ? stage + 1 : null;
  const again =
    run.mode === "infini" ? { label: won ? `Palier ${outcome.records.endless.tier}` : "Repartir du palier 1", run: () => void enterRun("infini") }
    : run.mode === "boss" ? { label: "Assaut suivant", run: () => void enterRun("boss", { boss: run.params.boss, difficulty: run.params.difficulty }) }
    : run.mode === "defi" ? { label: "Retour aux modes", run: () => { leaveBattle(); go("aventure"); } }
    : nextNoel ? { label: "Étape suivante", run: () => void enterRun("noel", { stage: nextNoel }) }
    : nextStory ? { label: "Étape suivante", run: () => void enterRun("histoire", { stage: nextStory }) } : null;
  return (
    <div className="a-fade absolute inset-0 z-30 grid place-items-center overflow-hidden bg-[#0a0520d9] p-3">
      {won && <div className="rays a-spin pointer-events-none absolute h-[150cqmax] w-[150cqmax] opacity-30" />}
      <div className="a-pop frame frame-gold relative flex max-h-[calc(100cqh-24px)] w-full max-w-4xl flex-col">
        <div className="grid place-items-center gap-1 text-center">
          <span className="pixel text-lg" style={{ color: MODE[run.mode].color }}>{MODE[run.mode].name} · {run.label}</span>
          <h2 className={cx("pixel text-6xl font-bold tall:text-5xl short:text-4xl", won ? "gilded" : "outlined text-[#a9b7d6]")}>{won ? "Victoire !" : "Défaite"}</h2>
          {(run.mode === "histoire" || run.mode === "noel") && won ? (
            <span className="flex">{[1, 2, 3].map((s) => <Icon key={s} name={outcome.stars >= s ? "star" : "star-off"} size={72} className="a-stamp tall:-my-1.5 short:-my-3" style={{ animationDelay: `${s * 180}ms` }} />)}</span>
          ) : run.mode === "infini" ? (
            <span className="pixel text-xl text-[#c79dff]">{won ? `Palier ${outcome.records.endless.tier - 1} franchi — meilleur : ${outcome.records.endless.best}` : `Retour au palier 1 · meilleur : ${outcome.records.endless.best}`}</span>
          ) : (
            <p className="max-w-md text-mist">{won ? "Bel exploit." : "Le troupeau se relève toujours : entraînez, équipez, ou tentez le portail."}</p>
          )}
        </div>
        <div className="mt-3 grid min-h-0 flex-1 gap-4 overflow-y-auto pr-1 md:grid-cols-2">
          <section className="grid content-start gap-2">
            {outcome.horseXp.map((x) => {
              const h = player.horses.find((o) => o.key === x.key);
              return (
                <div key={x.key} className="frame-sm frame-slot flex items-center gap-2">
                  <Portrait id={x.key} stage={h?.stage} size={44} />
                  <HorseName def={HORSE[x.key]} className="pixel min-w-0 flex-1 truncate text-lg" style={{ color: RARITY[HORSE[x.key].rarity].light }} />
                  {mvp?.key === x.key && <span className="flex items-center gap-1 text-xs text-gold" title={`${nf(mvp.damage)} dégâts`}><Icon name="crown" size={24} />{nf(mvp.damage)}</span>}
                  <span className="pixel text-base text-mist">+{nf(x.amount)} XP</span>
                  <span className={cx("pixel text-lg", x.to > x.from ? "a-stamp text-[#8df08f]" : "text-cream")}>{x.to > x.from ? `Niv. ${x.from} → ${x.to}` : `Niv. ${x.to}`}</span>
                </div>
              );
            })}
            {recruit && recruit.kind === "horse" && (
              <div className={cx("a-stamp frame shiny relative flex items-center gap-3", `frame-${recruit.rarity}`)} style={{ animationDelay: "700ms" }}>
                <Sprite id={recruit.key} anim="cast" scale={0.6} />
                <div className="min-w-0">
                  <RarityTag rarity={recruit.rarity} />
                  <HorseName def={HORSE[recruit.key]} className="pixel outlined-sm block text-2xl leading-tight" style={{ color: RARITY[recruit.rarity].light }} />
                  <span className="text-sm text-[#e8e0ff]">{recruit.isNew ? "rejoint votre écurie !" : "offre un doublon pour la fusion."}</span>
                </div>
              </div>
            )}
          </section>
          <section className="grid content-start gap-2">
            <div className="frame-sm frame-slot flex flex-wrap items-center gap-x-4">
              <span className="pixel flex items-center gap-1 text-2xl text-cream"><Icon name="coin" size={24} />+{nf(outcome.coins)}</span>
              <span className="pixel flex items-center gap-1 text-base text-[#9fdcff]">Éleveur +{outcome.playerXp} XP</span>
              {outcome.playerLevels > 0 && <span className="pixel w-full text-lg text-gold">Niveau d&apos;éleveur {player.level} ! +{outcome.playerLevels * 20} gemmes</span>}
            </div>
            {loot.filter((l) => l.kind !== "horse").length > 0 && (
              <div className="flex flex-wrap justify-center gap-2 p-1">
                {loot.filter((l) => l.kind !== "horse").map((l, i) => <RewardTile key={i} r={l} delay={500 + i * 110} small />)}
              </div>
            )}
            <p className="text-center text-xs text-mist">Puissance d&apos;équipe : {nf(teamPower(player.horses, player.gear, player.team, player.horses.length))} · conseillée {nf(run.reco)}</p>
          </section>
        </div>
        <div className="mt-3 flex shrink-0 flex-wrap justify-center gap-2">
          <Button tone="dark" onClick={() => { leaveBattle(); setRegionView(null); go("aventure"); }}>Carte</Button>
          {!won && <Button tone="violet" icon="upgrade" onClick={() => { leaveBattle(); go("amelioration"); }}>Améliorer</Button>}
          {run.mode === "histoire" && <Button tone="blue" disabled={busy} onClick={() => void enterRun("histoire", { stage })}>Rejouer</Button>}
          {again && <Button tone="gold" size="lg" disabled={busy} className="shiny" onClick={again.run}>{again.label}</Button>}
        </div>
      </div>
    </div>
  );
}

