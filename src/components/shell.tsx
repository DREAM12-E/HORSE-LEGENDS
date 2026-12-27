"use client";
/** Coque permanente : monnaies, navigation, notifications, récompenses et réglages. */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { audio } from "@/game/audio";
import { CURRENCY_LABEL, RARITY, type Currency } from "@/game/data/core";
import { ACHIEVEMENTS, DAILY_QUESTS, ITEM, gearLook, gearTier } from "@/game/data/economy";
import { HORSE, horseTitle } from "@/game/data/horses";
import { FUSION_COST, MAX_STARS, SUMMON_COST, evolveCost, levelCap, playerXpToNext } from "@/game/logic/progression";
import { metricValue, type GrantedReward, type PlayerSnapshot } from "@/game/logic/snapshot";
import { STANDALONE } from "@/game/assets";
import { downloadSaveFile, isStoragePersistent } from "@/game/local/session";
import { forgetSave, useGame, type Screen } from "@/game/store";
import { NOEL_REGION_VIEW } from "@/game/data/world";
import { Portrait, Sprite } from "./sprites";
import { HorseName } from "./horse-name";
import { ProfilePanel } from "./profile-panel";
import { AdminAccess } from "./admin-panel";
import { Bar, Button, Dot, Icon, Modal, Title, cx, nf, short } from "./ui/kit";

/* ----------------------------------------------------------- Horloge */
const clockSubscribers = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;
let clockNow = 0;
function subscribeClock(fn: () => void): () => void {
  clockSubscribers.add(fn);
  clockNow = Date.now();
  clockTimer ??= setInterval(() => {
    clockNow = Date.now();
    clockSubscribers.forEach((f) => f());
  }, 1000);
  return () => {
    clockSubscribers.delete(fn);
    if (!clockSubscribers.size && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}
/** Horloge locale, rafraîchie chaque seconde. */
export function useServerNow(): number {
  return useSyncExternalStore(subscribeClock, () => clockNow || (clockNow = Date.now()), () => 0);
}

/* ------------------------------------------------------ Notifications */
export function notices(p: PlayerSnapshot): Partial<Record<Screen, boolean>> {
  const quests = DAILY_QUESTS.some((q) => p.daily.counters[q.counter] >= q.goal && !p.daily.claimed.includes(q.key)) || (DAILY_QUESTS.every((q) => p.daily.claimed.includes(q.key)) && !p.daily.claimed.includes("bonus"));
  const achievements = ACHIEVEMENTS.some((a) => a.tiers.some((t, i) => metricValue(p, a.metric) >= t.goal && !p.claims.includes(`${a.key}:${i}`)));
  const grow = p.horses.some((h) => {
    if (h.stars < MAX_STARS && h.copies >= FUSION_COST[h.stars]) return true;
    if (h.stage >= 2 || h.level < levelCap(h.stage)) return false;
    const c = evolveCost(h.stage);
    return p.items.essence >= c.essence && p.items.astral >= c.astral && p.coins >= c.coins;
  });
  return { progression: quests || achievements, boutique: !p.daily.bought.cadeau, invocation: p.gems >= SUMMON_COST[10], amelioration: grow };
}

/* ------------------------------------------------------- Barre haute */
const PURSES: readonly { key: Currency; icon: string }[] = [{ key: "coins", icon: "coin" }, { key: "gems", icon: "gem" }, { key: "tokens", icon: "token" }];

export function TopBar() {
  const p = useGame((s) => s.player)!;
  const go = useGame((s) => s.go);
  const [settings, setSettings] = useState(false);
  const [profile, setProfile] = useState(false);
  const avatar = p.horses.find((h) => h.key === p.avatarKey) ?? p.horses[0];
  const wornTitle = p.titleKey ? HORSE[p.titleKey] : undefined;
  const need = playerXpToNext(p.level);
  return (
    <header className="relative z-20 flex items-center gap-2 px-2 pt-2 sm:gap-3 sm:px-4 sm:pt-3">
      <button type="button" onClick={() => setProfile(true)} className="frame frame-panel flex min-w-0 items-center gap-2 transition hover:brightness-110" style={{ borderWidth: 6 }} aria-label="Profil de l’éleveur">
        <Portrait id={avatar.key} stage={avatar.stage} size={44} />
        <span className="hidden min-w-0 pr-1 text-left sm:block">
          <span className="pixel block truncate text-lg font-bold leading-tight text-cream">{p.name}</span>
          {wornTitle && <span className="pixel block max-w-[11rem] truncate text-[11px] leading-tight text-gold">« {horseTitle(wornTitle)} »</span>}
          <span className="flex items-center gap-2 text-xs text-mist">
            <b className="pixel text-gold">Niv. {p.level}</b>
            <Bar value={p.xp} max={need} color="#7fd0ff" height={8} className="w-24" />
          </span>
        </span>
      </button>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
        {PURSES.map(({ key, icon }) => (
          <button key={key} type="button" onClick={() => go("boutique")} title={`${CURRENCY_LABEL[key]} : ${nf(p[key])}`} className="frame-sm frame-slot flex items-center gap-1 transition hover:brightness-125 sm:gap-1.5" style={{ padding: "0 4px 0 0" }}>
            <Icon name={icon} size={24} className="-my-1 sm:-ml-1" />
            <span className="pixel min-w-8 whitespace-nowrap text-right text-base font-bold leading-none text-cream sm:min-w-14 sm:text-xl">{short(p[key])}</span>
          </button>
        ))}
        <button type="button" aria-label="Réglages" onClick={() => { audio.play("click"); setSettings(true); }} className="p-1 transition hover:rotate-45">
          <Icon name="gear" size={24} className="sm:hidden" />
          <Icon name="gear" size={48} className="hidden sm:block" />
        </button>
      </div>
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
      {profile && <ProfilePanel onClose={() => setProfile(false)} />}
    </header>
  );
}

/* -------------------------------------------------------- Navigation */
const NAV: readonly { key: Screen; label: string; icon: string }[] = [
  { key: "accueil", label: "Écurie", icon: "home" },
  { key: "collection", label: "Collection", icon: "book" },
  { key: "invocation", label: "Invocation", icon: "portal" },
  { key: "aventure", label: "Combat", icon: "swords" },
  { key: "amelioration", label: "Amélioration", icon: "upgrade" },
  { key: "inventaire", label: "Inventaire", icon: "bag" },
  { key: "boutique", label: "Boutique", icon: "shop" },
  { key: "progression", label: "Progression", icon: "trophy" },
];

export function NavBar() {
  const p = useGame((s) => s.player)!;
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const regionView = useGame((s) => s.regionView);
  // Dans le monde de Noël, le logo du gacha devient un cadeau au lieu d'un portail.
  const inNoelWorld = regionView === NOEL_REGION_VIEW && p.xmasActive;
  const alerts = useMemo(() => notices(p), [p]);
  // Téléphone couché : le menu passe en barre latérale pour laisser toute la hauteur au jeu.
  return (
    <nav className="relative z-20 flex justify-center px-1 pb-1 sm:px-4 sm:pb-3 short:absolute short:inset-y-0 short:left-0 short:w-[88px] short:p-1.5" aria-label="Menu principal">
      <div className="frame frame-panel flex w-full max-w-5xl justify-between gap-0.5 overflow-visible short:flex-col" style={{ borderWidth: 6 }}>
        {NAV.map((n) => {
          const on = n.key === screen;
          const icon = n.key === "invocation" && inNoelWorld ? "gift" : n.icon;
          return (
            <button key={n.key} type="button" aria-current={on ? "page" : undefined} onClick={() => go(n.key)} onPointerEnter={() => audio.play("hover")} className={cx("group relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 pb-0.5 pt-1 transition short:min-h-0 short:justify-center short:pt-0", on ? "text-gold" : "text-mist hover:text-white")}>
              {on && <span className="frame-sm btn-violet absolute inset-x-0 inset-y-0 -z-0" />}
              <Icon name={icon} size={36} className="relative transition-transform group-hover:-translate-y-0.5 sm:hidden" />
              <Icon name={icon} size={48} className={cx("relative hidden transition-transform group-hover:-translate-y-1.5 sm:block short:-my-1.5", on ? "-mt-3" : "-mt-1")} />
              <span className="pixel outlined-sm relative hidden max-w-full truncate text-sm font-bold leading-none sm:block lg:text-base short:text-xs">{n.label}</span>
              {alerts[n.key] && <Dot className="right-0 top-0 short:!right-0 !h-3.5 !w-3.5 !text-[9px] sm:right-3 sm:!h-5 sm:!w-5 sm:!text-xs" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ---------------------------------------------------- Notifications */
export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex flex-col items-center gap-2" role="status">
      {toasts.map((t) => (
        <p key={t.id} className={cx("a-pop frame-sm pixel max-w-[92cqw] text-center text-lg font-bold text-white", t.tone === "error" ? "btn-red" : t.tone === "success" ? "btn-green" : "btn-violet")} style={{ padding: "0 10px 6px" }}>
          {t.text}
        </p>
      ))}
    </div>
  );
}

/* ------------------------------------------------------ Récompenses */
export function RewardTile({ r, delay = 0, small }: { r: GrantedReward; delay?: number; small?: boolean }) {
  const view =
    r.kind === "item" ? { rarity: ITEM[r.key].rarity, icon: ITEM[r.key].icon, name: ITEM[r.key].name, count: `×${r.amount}` }
    : r.kind === "gear" ? { rarity: r.rarity, ...gearLook(r), count: r.relic ? "RELIQUE" : `Palier ${gearTier(r.roll)}` }
    : r.kind === "horse" ? { rarity: r.rarity, icon: "", name: HORSE[r.key].name, count: r.isNew ? "Nouveau !" : "Doublon" }
    : r.kind === "xmasTicket" ? { rarity: "xmas" as const, icon: "gift", name: "Ticket cadeau", count: `+${short(r.amount)}` }
    : { rarity: r.kind === "coins" ? ("commun" as const) : r.kind === "gems" ? ("rare" as const) : ("epique" as const), icon: r.kind === "coins" ? "coin" : r.kind === "gems" ? "gem" : "token", name: CURRENCY_LABEL[r.kind], count: `+${short(r.amount)}` };
  return (
    <div className={cx("a-pop frame relative grid place-items-center gap-0.5 text-center", small ? "w-[6.6rem]" : "w-28 sm:w-[7.4rem]", `frame-${view.rarity}`)} style={{ animationDelay: `${delay}ms` }}>
      {r.kind === "horse" ? <Sprite id={r.key} scale={0.4} /> : <Icon name={view.icon} size={small ? 48 : 72} />}
      <b className="pixel outlined-sm text-lg leading-none" style={{ color: RARITY[view.rarity].light }}>{view.count}</b>
      {r.kind === "horse" ? <HorseName def={HORSE[r.key]} className="pixel text-sm leading-tight" /> : <span className="text-xs leading-tight text-[#e8e0ff]">{view.name}</span>}
    </div>
  );
}

export function RewardModal() {
  const rewards = useGame((s) => s.rewards);
  const close = useGame((s) => s.closeRewards);
  if (!rewards) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={rewards.title} className="a-fade fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-[#0a0520d9] p-4" onClick={close}>
      <div className="rays a-spin pointer-events-none absolute h-[150cqmax] w-[150cqmax] opacity-25" />
      <div className="relative grid place-items-center gap-6">
        <h2 className="gilded pixel a-stamp text-center text-5xl font-bold">{rewards.title}</h2>
        <div className="flex max-w-2xl flex-wrap justify-center gap-3">
          {rewards.items.map((r, i) => <RewardTile key={i} r={r} delay={120 + i * 90} />)}
        </div>
        <Button tone="gold" size="lg" onClick={close} silent autoFocus>Récupérer</Button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- Réglages */
function Slider({ label, icon, value, onChange }: { label: string; icon: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3">
      <Icon name={icon} size={24} />
      <span className="w-20 text-sm">{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-2 flex-1 accent-[#ffc94d]" />
      <span className="pixel w-12 text-right text-gold">{Math.round(value * 100)} %</span>
    </label>
  );
}

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

const isFullscreenNow = (): boolean => {
  if (typeof document === "undefined") return false;
  const d = document as FullscreenDoc;
  return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement);
};

function SettingsModal({ onClose }: { onClose: () => void }) {
  const p = useGame((s) => s.player)!;
  const settings = useGame((s) => s.settings);
  const { tune, act, toast, importSave } = useGame.getState();
  const [admin, setAdmin] = useState(false);
  const [erase, setErase] = useState("");
  const [fullscreen, setFullscreen] = useState(isFullscreenNow);

  useEffect(() => {
    const sync = () => setFullscreen(isFullscreenNow());
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  const toggleFullscreen = async () => {
    const d = document as FullscreenDoc;
    const root = document.documentElement as FullscreenEl;
    try {
      if (isFullscreenNow()) {
        if (d.exitFullscreen) await d.exitFullscreen();
        else if (d.webkitExitFullscreen) await d.webkitExitFullscreen();
      } else {
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
        else {
          toast("Le plein écran n'est pas pris en charge par ce navigateur.", "error");
          return;
        }
      }
      setFullscreen(isFullscreenNow());
    } catch {
      toast("Le plein écran est bloqué dans cette fenêtre.", "error");
    }
  };

  const field = "frame-sm frame-slot min-w-0 flex-1 bg-transparent px-1 py-0.5 text-base text-cream outline-none placeholder:text-[#7a6db0]";
  return (
    <Modal onClose={onClose} label="Réglages">
      <Title icon="gear">Réglages</Title>
      <div className="mt-4 grid gap-5">
        <div className="grid gap-3">
          <Slider label="Effets" icon="sound" value={settings.sfx} onChange={(sfx) => tune({ sfx })} />
          <Slider label="Musique" icon="music" value={settings.music} onChange={(music) => tune({ music })} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="leading-tight">
            <span className="block text-sm text-mist">Affichage</span>
            <span className="text-xs text-mist">{fullscreen ? "Mode plein écran actif" : "Afficher le jeu en plein écran"}</span>
          </div>
          <Button tone={fullscreen ? "violet" : "gold"} aria-pressed={fullscreen} onClick={() => void toggleFullscreen()}>
            {fullscreen ? "Quitter le plein écran" : "Plein écran"}
          </Button>
        </div>
        <div className="grid gap-1.5">
          <span className="text-sm text-mist">Sauvegarde locale</span>
          <div className="flex flex-wrap gap-2">
            {!STANDALONE && (
              <a href="/api/download" download="horse-legends.html" className="btn btn-gold">
                Télécharger (.html)
              </a>
            )}
            <Button tone="blue" onClick={() => { downloadSaveFile(p); toast("Sauvegarde exportée.", "success"); }}>Exporter (.json)</Button>
            <label className="btn btn-violet cursor-pointer">
              Importer (.json)
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void file.text().then(importSave).then((ok) => ok && onClose());
                }}
              />
            </label>
          </div>
          <p className="text-xs text-mist">
            {isStoragePersistent()
              ? "La partie est enregistrée automatiquement dans votre navigateur (localStorage). Exportez-la si vous souhaitez la transférer ailleurs."
              : "Attention : ce navigateur bloque localStorage. Exportez votre partie avant de fermer l'onglet."}
          </p>
        </div>
        <div className="grid gap-1.5 border-t-2 border-[#3a2f78] pt-3">
          <span className="text-sm text-mist">Administration</span>
          <div className="flex items-center justify-between gap-3">
            <div className="leading-tight">
              <span className="block text-sm text-mist">Accès restreint</span>
              <span className="text-xs text-mist">Panel administrateur réservé — code requis</span>
            </div>
            <Button tone="dark" icon="lock" onClick={() => setAdmin(true)}>Accès restreint</Button>
          </div>
        </div>
        <form className="grid gap-1 border-t-2 border-[#3a2f78] pt-3" onSubmit={(e) => { e.preventDefault(); void act("deleteSave", { confirm: erase }).then((r) => { if (r) { forgetSave(); window.location.reload(); } }); }}>
          <label htmlFor="efface" className="text-sm text-mist">Tout recommencer : tapez EFFACER pour confirmer</label>
          <div className="flex gap-2">
            <input id="efface" value={erase} onChange={(e) => setErase(e.target.value.toUpperCase())} className={field} />
            <Button type="submit" tone="red" disabled={erase !== "EFFACER"}>Effacer</Button>
          </div>
        </form>
      </div>
      {admin && <AdminAccess onClose={() => setAdmin(false)} />}
    </Modal>
  );
}

