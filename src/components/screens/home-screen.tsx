"use client";
import { backdropUrl } from "@/game/assets";
import { RARITY } from "@/game/data/core";
import { DAILY_QUESTS } from "@/game/data/economy";
import { buildRun, recommendedFor } from "@/game/data/mechanics";
import { ENEMY, NOEL_REGION, NOEL_REGION_VIEW, REGIONS, STAGES_PER_REGION } from "@/game/data/world";
import { IDLE_CAP_HOURS, SUMMON_COST, idleRate, teamPower } from "@/game/logic/progression";
import { clearedCount, frontier } from "@/game/logic/snapshot";
import { useGame } from "@/game/store";
import { XmasDecor } from "../horse-aura";
import { useServerNow } from "../shell";
import { Portrait, Sprite } from "../sprites";
import { Bar, Button, Dot, Icon, Panel, nf, short } from "../ui/kit";

function Harvest() {
  const p = useGame((s) => s.player)!;
  const claim = useGame((s) => s.claim);
  const now = useServerNow();
  const hours = Math.min(IDLE_CAP_HOURS, Math.max(0, now - p.idleSince) / 3_600_000);
  const rate = idleRate(clearedCount(p));
  const coins = Math.floor(hours * rate);
  const full = hours >= IDLE_CAP_HOURS;
  return (
    <Panel>
      <div className="flex items-center gap-2">
        <Icon name="chest" size={48} className={coins > 20 ? "a-bob" : undefined} />
        <div className="min-w-0 flex-1">
          <h3 className="pixel text-lg font-bold leading-tight text-cream">Récolte de l&apos;écurie</h3>
          <p className="text-xs text-mist">{full ? "Le coffre déborde !" : `${nf(rate)} pièces par heure, même absent`}</p>
        </div>
      </div>
      <Bar value={hours} max={IDLE_CAP_HOURS} color={full ? "#ff7a4a" : "#ffc94d"} height={16} className="my-2.5" label={`${nf(coins)} pièces`} />
      <Button tone="green" className="w-full" disabled={coins < 1} onClick={() => void claim("claimIdle", {}, "Récolte !")}>Récolter</Button>
    </Panel>
  );
}

function Missions() {
  const p = useGame((s) => s.player)!;
  const go = useGame((s) => s.go);
  const claim = useGame((s) => s.claim);
  const open = DAILY_QUESTS.filter((q) => !p.daily.claimed.includes(q.key));
  return (
    <Panel>
      <button type="button" onClick={() => go("progression")} className="mb-2 flex w-full items-center gap-2 text-left">
        <Icon name="quest" size={24} />
        <h3 className="pixel flex-1 text-lg font-bold leading-none text-cream">Missions du jour</h3>
        <span className="pixel text-gold">{DAILY_QUESTS.length - open.length}/{DAILY_QUESTS.length}</span>
      </button>
      <ul className="grid gap-2">
        {open.slice(0, 3).map((q) => {
          const have = Math.min(q.goal, p.daily.counters[q.counter]);
          return (
            <li key={q.key} className="flex items-center gap-2">
              <Icon name={q.icon} size={24} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm leading-tight">{q.name}</p>
                <Bar value={have} max={q.goal} height={8} color="#7fd0ff" className="mt-1" />
              </div>
              {have >= q.goal ? <Button size="sm" tone="gold" onClick={() => void claim("claimQuest", { quest: q.key }, "Mission accomplie !")}>Prendre</Button> : <span className="pixel text-sm text-mist">{have}/{q.goal}</span>}
            </li>
          );
        })}
        {!open.length && <li className="text-sm text-mist">Tout est accompli pour aujourd&apos;hui. Revenez demain !</li>}
      </ul>
    </Panel>
  );
}

/** Prochaine étape à franchir et ses chiffres. */
function useNextStage() {
  const p = useGame((s) => s.player)!;
  const rank = frontier(p);
  const done = rank >= REGIONS.length * STAGES_PER_REGION;
  const shown = Math.min(rank, REGIONS.length * STAGES_PER_REGION - 1);
  const regionIndex = Math.floor(shown / STAGES_PER_REGION);
  const run = buildRun("histoire", { stage: shown + 1, frontier: rank });
  const stage = (shown % STAGES_PER_REGION) + 1;
  const isBoss = stage === STAGES_PER_REGION;
  const region = REGIONS[regionIndex];
  const power = teamPower(p.horses, p.gear, p.team);
  const foes = isBoss ? [region.boss] : [...new Set(run.waves.flat().map((w) => w.enemy))];
  const title = done ? "Tous les mondes sont libérés !" : `${regionIndex + 1}-${stage} · ${isBoss ? ENEMY[region.boss].name : region.stages[stage - 1]}`;
  return { shown, regionIndex, region, isBoss, foes, title, power, reco: recommendedFor(run) };
}

function NextStage() {
  const { go, enterRun, setRegionView } = useGame.getState();
  const { shown, regionIndex, region, isBoss, foes, title, power, reco } = useNextStage();
  return (
    <Panel gold>
      <button type="button" onClick={() => { setRegionView(regionIndex); go("aventure"); }} className="relative block h-28 w-full overflow-hidden text-left" aria-label="Ouvrir la carte">
        <span className="pixelated absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(region.background) }} />
        <span className="absolute inset-0 bg-gradient-to-t from-[#150c33] via-transparent to-[#150c3380]" />
        <span className="absolute -bottom-1 right-0 flex">
          {foes.map((f) => <Sprite key={f} kind="beast" id={f} box={isBoss ? "boss" : "card"} scale={0.5} flip className="-ml-10" />)}
        </span>
        <span className="pixel outlined-sm absolute left-2 top-1 text-sm font-bold" style={{ color: region.accent }}>{region.name}</span>
      </button>
      <h3 className="pixel mt-1.5 text-xl font-bold leading-tight text-cream">
        {title}
      </h3>
      <p className="mb-2 mt-0.5 flex items-center gap-1 text-sm text-mist">
        Puissance <b className={power >= reco ? "text-[#8df08f]" : "text-[#ff9aa5]"}>{nf(power)}</b> / {nf(reco)} conseillée
      </p>
      <Button tone="gold" size="lg" icon="swords" className="shiny w-full" onClick={() => void enterRun("histoire", { stage: shown + 1 })}>Combattre</Button>
    </Panel>
  );
}

function PortalCard() {
  const p = useGame((s) => s.player)!;
  const go = useGame((s) => s.go);
  return (
    <button type="button" onClick={() => go("invocation")} className="frame frame-epique relative flex items-center gap-3 text-left transition hover:brightness-125">
      <span className="relative">
        <Icon name="portal" size={72} className="a-spin" />
      </span>
      <span className="min-w-0 flex-1">
        <b className="pixel block text-xl leading-tight text-white">Portail des légendes</b>
        <span className="text-sm text-[#dccbff] short:hidden">Mythique dans {180 - p.pity.mythique} appels au plus</span>
        <span className="mt-1 flex items-center gap-1 text-sm font-bold" style={{ color: RARITY.rare.light }}><Icon name="gem" size={24} />{short(p.gems)} gemmes</span>
      </span>
      {p.gems >= 900 && <Dot className="-right-1 -top-1" />}
    </button>
  );
}

/** Sapin géant de Noël : téléporte l'écran vers le Village de Sucre d'Orge (événement XMAS DAYS). */
function SapinButton() {
  const p = useGame((s) => s.player)!;
  const { go, setRegionView } = useGame.getState();
  if (!p.xmasActive) return null;
  const done = Array.from({ length: STAGES_PER_REGION }, (_, i) => p.progress[`noel-${i + 1}`]?.stars ?? 0).reduce((a, b) => a + b, 0);
  return (
    <button
      type="button"
      onClick={() => { setRegionView(NOEL_REGION_VIEW); go("aventure"); }}
      className="frame frame-xmas pointer-events-auto relative flex items-center gap-3 overflow-hidden text-left transition hover:brightness-125"
      style={{ borderWidth: 7 }}
      aria-label="Partir au Village de Sucre d'Orge"
    >
      <span className="relative grid place-items-center">
        <svg width="56" height="64" viewBox="0 0 56 64" aria-hidden>
          <polygon points="28,4 46,32 10,32" fill="#1e9e57" />
          <polygon points="28,20 50,48 6,48" fill="#157a43" />
          <polygon points="28,34 52,60 4,60" fill="#0f5c32" />
          <rect x="24" y="58" width="8" height="6" fill="#7a4a21" />
          <circle cx="28" cy="26" r="3" fill="#ffd94d" />
          <circle cx="20" cy="42" r="3" fill="#ff4455" />
          <circle cx="36" cy="44" r="3" fill="#4da6ff" />
          <circle cx="28" cy="52" r="3" fill="#ff9ff3" />
        </svg>
        <Icon name="star" size={20} className="a-bob absolute -top-2 text-[#ffd94d]" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="pixel block text-xl font-bold text-white">Sapin Géant de Noël</span>
        <span className="text-sm text-[#ffd9e0]">{NOEL_REGION.name} · {done}/30 étoiles</span>
        <span className="mt-0.5 flex items-center gap-1 text-sm font-bold text-[#ffb3c1]">
          <Icon name="gift" size={20} />{nf(p.xmasTickets)} tickets cadeaux
        </span>
      </span>
      <Dot className="-right-1 -top-1" />
    </button>
  );
}

/** Conseil contextuel : guide les premières minutes de jeu, puis s'efface. */
function Guide() {
  const p = useGame((s) => s.player)!;
  const { go, enterRun } = useGame.getState();
  const step =
    p.counters.summons === 0 && p.gems >= SUMMON_COST[10] ? { text: "Vos 1 000 gemmes scintillent… Un portail ancien attend votre appel : dix chevaux d'un coup !", cta: "Ouvrir le portail", run: () => go("invocation") }
    : p.team.some((k) => !k) && p.horses.length > p.team.filter(Boolean).length ? { text: "Une place est libre dans l'équipe. Cinq chevaux valent mieux que trois !", cta: "Compléter l'équipe", run: () => go("collection") }
    : p.counters.wins === 0 ? { text: "Le troupeau est prêt. Le Vieux Ranch est assailli par des loups : au galop !", cta: "Premier combat", run: () => void enterRun("histoire", { stage: 1 }) }
    : p.counters.wins < 4 && p.counters.levels === 0 ? { text: "Quelques pièces en poche ? L'entraînement rend vos chevaux bien plus forts.", cta: "Entraîner", run: () => go("amelioration") }
    : null;
  if (!step) return null;
  return (
    <div className="a-rise frame frame-gold pointer-events-auto flex max-w-md items-center gap-3 short:border-0 short:[border-image:none]">
      <Portrait id={p.team.find((k) => k) ?? p.horses[0].key} size={64} className="shrink-0 tall:hidden short:hidden" />
      <div className="min-w-0 flex-1 tall:flex tall:items-center tall:gap-2">
        <p className="text-sm leading-snug tall:flex-1 tall:text-xs short:hidden">{step.text}</p>
        <Button tone="green" size="sm" className="mt-1.5 shrink-0 tall:mt-0" onClick={step.run}>{step.cta}</Button>
      </div>
    </div>
  );
}

/** Accueil vertical : le troupeau reste bien visible, les raccourcis tiennent sous le pouce. */
function TallHome() {
  const p = useGame((s) => s.player)!;
  const { go, enterRun, setRegionView, claim } = useGame.getState();
  const next = useNextStage();
  const now = useServerNow();
  const hours = Math.min(IDLE_CAP_HOURS, Math.max(0, now - p.idleSince) / 3_600_000);
  const coins = Math.floor(hours * idleRate(clearedCount(p)));
  const ready = DAILY_QUESTS.some((q) => p.daily.counters[q.counter] >= q.goal && !p.daily.claimed.includes(q.key));
  const chip = "frame-sm frame-panel relative grid place-items-center gap-0.5 text-center transition active:translate-y-0.5";
  return (
    <div className="pointer-events-auto grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className={chip} disabled={coins < 1} onClick={() => void claim("claimIdle", {}, "Récolte !")}>
          <Icon name="chest" size={48} className="-my-1.5" />
          <b className="pixel text-base leading-none text-gold">{short(coins)} pièces</b>
          <span className="text-xs leading-none text-mist">Récolter</span>
          {hours >= IDLE_CAP_HOURS && <Dot className="-right-2 -top-2" />}
        </button>
        <button type="button" className={chip} onClick={() => go("progression")}>
          <Icon name="quest" size={48} className="-my-1.5" />
          <b className="pixel text-base leading-none text-gold">{p.daily.claimed.filter((k) => k !== "bonus").length} / {DAILY_QUESTS.length}</b>
          <span className="text-xs leading-none text-mist">Missions</span>
          {ready && <Dot className="-right-2 -top-2" />}
        </button>
        <button type="button" className={chip} onClick={() => go("invocation")}>
          <Icon name="portal" size={48} className="-my-1.5" />
          <b className="pixel text-base leading-none text-gold">{short(p.gems)} gemmes</b>
          <span className="text-xs leading-none text-mist">Portail</span>
          {p.gems >= SUMMON_COST[10] && <Dot className="-right-2 -top-2" />}
        </button>
      </div>
      <Panel gold className="flex items-center gap-2">
        <button type="button" aria-label="Ouvrir la carte" onClick={() => { setRegionView(next.regionIndex); go("aventure"); }} className="min-w-0 flex-1 text-left">
          <span className="pixel block truncate text-sm leading-tight" style={{ color: next.region.accent }}>{next.region.name}</span>
          <b className="pixel block truncate text-xl leading-tight text-cream">{next.title}</b>
          <span className="text-xs text-mist">Puissance <b className={next.power >= next.reco ? "text-[#8df08f]" : "text-[#ff9aa5]"}>{nf(next.power)}</b> / {nf(next.reco)}</span>
        </button>
        <Button tone="gold" size="lg" className="shiny !px-3" onClick={() => void enterRun("histoire", { stage: next.shown + 1 })}>Combattre</Button>
      </Panel>
    </div>
  );
}

export function HomeScreen() {
  const p = useGame((s) => s.player)!;
  const go = useGame((s) => s.go);
  const gift = !p.daily.bought.cadeau;
  const claim = useGame((s) => s.claim);
  return (
    <div className="pointer-events-none relative flex h-full flex-col justify-between gap-3 p-2 sm:p-4 flat:flex-row">
      {p.xmasActive && <XmasDecor art className="inset-x-0 top-0 -z-10 h-14 sm:h-[72px]" />}
      <div className="pointer-events-auto hidden w-72 content-start gap-3 flat:grid short:w-64">
        <Harvest />
        <Missions />
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button type="button" onClick={() => go("collection")} className="frame frame-panel pointer-events-auto flex items-center gap-3 transition hover:brightness-125" style={{ borderWidth: 7 }}>
            <Icon name="swords" size={48} className="-my-2" />
            <span className="text-left leading-tight">
              <span className="block text-xs text-mist">Puissance de l&apos;équipe</span>
              <b className="pixel text-3xl leading-none text-gold">{nf(teamPower(p.horses, p.gear, p.team))}</b>
            </span>
            <span className="pixel whitespace-nowrap pr-1 text-lg leading-tight text-mist">{p.team.filter(Boolean).length} / 5</span>
          </button>
        {gift && (
          <button type="button" onClick={() => void claim("buy", { offer: "cadeau" }, "Cadeau du jour !")} className="a-bob pointer-events-auto relative grid place-items-center">
            <Icon name="gift" size={72} />
            <span className="pixel outlined-sm text-lg font-bold text-gold">Cadeau du jour</span>
            <Dot className="right-2 top-0" />
          </button>
        )}
        </div>
        <SapinButton />
        <Guide />
      </div>
      <div className="hidden tall:block"><TallHome /></div>
      <div className="pointer-events-auto hidden w-80 content-start gap-3 flat:grid short:w-72">
        <NextStage />
        <PortalCard />
      </div>
    </div>
  );
}
