"use client";
import { useState } from "react";
import { backdropUrl } from "@/game/assets";
import { ACHIEVEMENTS, DAILY_BONUS, DAILY_QUESTS, ITEM, type ItemKey, type Reward } from "@/game/data/economy";
import { REGIONS, STAGES_PER_REGION } from "@/game/data/world";
import { isUnlocked, metricValue, progressKey } from "@/game/logic/snapshot";
import { useGame } from "@/game/store";
import { notices } from "../shell";
import { Bar, Button, Icon, Panel, Tabs, Title, cx, nf, short } from "../ui/kit";

function RewardLine({ r }: { r: Reward }) {
  const parts: { icon: string; text: string }[] = [];
  if (r.coins) parts.push({ icon: "coin", text: short(r.coins) });
  if (r.gems) parts.push({ icon: "gem", text: short(r.gems) });
  if (r.tokens) parts.push({ icon: "token", text: short(r.tokens) });
  for (const [k, n] of Object.entries(r.items ?? {})) parts.push({ icon: ITEM[k as ItemKey].icon, text: `×${n}` });
  if (r.gear) parts.push({ icon: "chest", text: `×${r.gear.count}` });
  return (
    <span className="flex flex-wrap gap-x-2">
      {parts.map((x, i) => <span key={i} className="pixel flex items-center gap-0.5 text-base font-bold text-cream"><Icon name={x.icon} size={24} />{x.text}</span>)}
    </span>
  );
}

function Quests() {
  const p = useGame((s) => s.player)!;
  const claim = useGame((s) => s.claim);
  const done = DAILY_QUESTS.filter((q) => p.daily.claimed.includes(q.key)).length;
  const bonusTaken = p.daily.claimed.includes("bonus");
  return (
    <div className="grid gap-2">
      <div className="frame frame-gold flex flex-wrap items-center gap-3">
        <Icon name="chest-royal" size={72} className={done === DAILY_QUESTS.length && !bonusTaken ? "a-bob" : undefined} />
        <div className="min-w-40 flex-1">
          <b className="pixel text-xl text-cream">Coffre des missions</b>
          <Bar value={done} max={DAILY_QUESTS.length} height={16} label={`${done} / ${DAILY_QUESTS.length}`} className="my-1.5" />
          <RewardLine r={DAILY_BONUS} />
        </div>
        <Button tone="gold" disabled={done < DAILY_QUESTS.length || bonusTaken} onClick={() => void claim("claimQuest", { quest: "bonus" }, "Coffre des missions !")}>{bonusTaken ? "Ouvert" : "Ouvrir"}</Button>
      </div>
      {DAILY_QUESTS.map((q) => {
        const have = Math.min(q.goal, p.daily.counters[q.counter]);
        const taken = p.daily.claimed.includes(q.key);
        return (
          <article key={q.key} className={cx("frame frame-slot flex flex-wrap items-center gap-3", taken && "opacity-55")}>
            <Icon name={q.icon} size={48} />
            <div className="min-w-40 flex-1">
              <b className="block leading-tight">{q.name}</b>
              <Bar value={have} max={q.goal} height={12} color="#7fd0ff" className="my-1.5" label={`${have} / ${q.goal}`} />
              <RewardLine r={q.reward} />
            </div>
            <Button tone="green" disabled={taken || have < q.goal} onClick={() => void claim("claimQuest", { quest: q.key }, "Mission accomplie !")}>{taken ? "Reçu" : "Récupérer"}</Button>
          </article>
        );
      })}
    </div>
  );
}

function Achievements() {
  const p = useGame((s) => s.player)!;
  const claim = useGame((s) => s.claim);
  return (
    <div className="grid gap-2 lg:grid-cols-2">
      {ACHIEVEMENTS.map((a) => {
        const have = metricValue(p, a.metric);
        const next = a.tiers.findIndex((_, i) => !p.claims.includes(`${a.key}:${i}`));
        const tier = next < 0 ? a.tiers.length - 1 : next;
        const step = a.tiers[tier];
        const ready = next >= 0 && have >= step.goal;
        return (
          <article key={a.key} className={cx("frame flex items-center gap-3", ready ? "frame-gold" : "frame-slot")}>
            <Icon name={a.icon} size={48} className={ready ? "a-bob" : undefined} />
            <div className="min-w-0 flex-1">
              <b className="pixel block truncate text-lg leading-tight text-cream">{a.name}</b>
              <span className="text-xs text-mist">{a.text}</span>
              <Bar value={have} max={step.goal} height={12} color="#c58bff" className="my-1.5" label={`${nf(Math.min(have, step.goal))} / ${nf(step.goal)}`} />
              <div className="flex items-center justify-between gap-2">
                <RewardLine r={step.reward} />
                <span className="flex">{a.tiers.map((_, i) => <Icon key={i} name={p.claims.includes(`${a.key}:${i}`) ? "star" : "star-off"} size={16} />)}</span>
              </div>
            </div>
            <Button size="sm" tone="gold" disabled={!ready} onClick={() => void claim("claimAchievement", { key: a.key, tier }, a.name)}>{next < 0 ? "Fini" : "Prendre"}</Button>
          </article>
        );
      })}
    </div>
  );
}

function Regions() {
  const p = useGame((s) => s.player)!;
  const { go, setRegionView, claim } = useGame.getState();
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {REGIONS.map((r, i) => {
        const open = isUnlocked(p, i, 1);
        let stars = 0;
        let clears = 0;
        for (let s = 1; s <= STAGES_PER_REGION; s++) {
          const rec = p.progress[progressKey(r.key, s)];
          if (rec) {
            clears += 1;
            stars += rec.stars;
          }
        }
        return (
          <article key={r.key} className="frame frame-panel relative">
            <button type="button" disabled={!open} onClick={() => { setRegionView(i); go("aventure"); }} className="relative block h-32 w-full overflow-hidden text-left">
              <span className="pixelated absolute inset-0 bg-cover bg-center transition duration-500 hover:scale-105" style={{ backgroundImage: backdropUrl(r.background), filter: open ? undefined : "grayscale(1) brightness(.35)" }} />
              <span className="absolute inset-0 bg-gradient-to-t from-[#150c33] to-transparent" />
              <b className="pixel outlined-sm absolute bottom-1 left-2 text-2xl" style={{ color: r.accent }}>{r.name}</b>
              {!open && <Icon name="lock" size={72} className="absolute inset-0 m-auto" />}
            </button>
            <div className="mt-2 flex items-center justify-between text-sm text-mist">
              <span>{open ? `${clears} / ${STAGES_PER_REGION} étapes` : `Battez le boss de ${REGIONS[i - 1].name}`}</span>
              <span className="pixel flex items-center gap-1 text-lg text-gold"><Icon name="star" size={24} />{stars} / 30</span>
            </div>
            <div className="relative mb-1 mt-3">
              <Bar value={stars} max={30} height={12} />
              {([10, 20, 30] as const).map((goal) => {
                const key = `stars:${r.key}:${goal}`;
                const taken = p.claims.includes(key);
                const ready = stars >= goal && !taken;
                return (
                  <button key={goal} type="button" disabled={!ready} title={`${goal} étoiles`} onClick={() => void claim("claimStars", { region: r.key, goal }, "Coffre d'étoiles !")} className="absolute -top-3 -translate-x-1/2 disabled:cursor-default" style={{ left: `${(goal / 30) * 96}%` }} aria-label={`Coffre à ${goal} étoiles`}>
                    <Icon name={goal === 30 ? "chest-royal" : "chest"} size={36} className={ready ? "a-notify" : taken ? "opacity-40 grayscale" : "opacity-80"} />
                  </button>
                );
              })}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function ProgressScreen() {
  const p = useGame((s) => s.player)!;
  const [tab, setTab] = useState<"missions" | "succes" | "regions">("missions");
  return (
    <div className="h-full p-2 sm:p-4">
      <Panel className="mx-auto flex h-full max-w-5xl flex-col">
        <Title icon="trophy" className="mb-3">Progression</Title>
        <Tabs value={tab} onChange={setTab} className="mb-3" tabs={[{ key: "missions", label: "Missions", icon: "quest", dot: Boolean(notices(p).progression) && tab !== "missions" }, { key: "succes", label: "Succès", icon: "crown" }, { key: "regions", label: "Régions", icon: "map" }]} />
        <div key={tab} className="a-fade min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === "missions" && <Quests />}
          {tab === "succes" && <Achievements />}
          {tab === "regions" && <Regions />}
        </div>
      </Panel>
    </div>
  );
}
