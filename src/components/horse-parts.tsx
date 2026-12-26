"use client";
/** Éléments d'interface centrés sur un cheval : cartes, scène de présentation, statistiques. */
import { useState, type ReactNode } from "react";
import { asset, backdropUrl } from "@/game/assets";
import { audio } from "@/game/audio";
import { ELEMENT, RARITY, ROLE, STAT_KEYS, STAT_LABEL, type Stats, type StatKey } from "@/game/data/core";
import { HORSE, type HorseDef } from "@/game/data/horses";
import { REGIONS } from "@/game/data/world";
import { SYNERGIES, synergyStates, talentLabel, type TalentKey } from "@/game/data/mechanics";
import { teamSynergy } from "@/game/logic/progression";
import { horsePower, type OwnedHorse } from "@/game/logic/progression";
import { useGame } from "@/game/store";
import type { AnimName } from "@/game/sprites/bank";
import { Portrait, Sprite } from "./sprites";
import { HorseAura, XmasDecor } from "./horse-aura";
import { HorseName } from "./horse-name";
import { Bar, Button, Icon, Stars, cx, nf } from "./ui/kit";

export const STAT_ICON: Record<StatKey, string> = { hp: "heart", atk: "sword", def: "shield", spd: "speed", crit: "crit" };
export const ROLE_ICON: Record<HorseDef["role"], string> = { assaillant: "swords", gardien: "shield", soigneur: "heart", soutien: "banner", controleur: "wind" };
const STAT_COLOR: Record<StatKey, string> = { hp: "#ff6b7d", atk: "#ffb04d", def: "#6fb0ff", spd: "#5fe3e8", crit: "#ffd84a" };

export const regionOf = (key: string) => REGIONS.find((r) => r.horses.includes(key));

/** Fond rouge marron uniforme des cartes XMAS (celui du cadre de Noël, voir scripts/art/build-cadre-noel.py). */
export const XMAS_CARD_BG = "#5f1120";

/** Carte de collection ; en silhouette tant que le cheval n'est pas découvert. */
export function HorseCard({ def, owned, selected, inTeam, festive = false, onClick }: { def: HorseDef; owned?: OwnedHorse; selected?: boolean; inTeam?: boolean; festive?: boolean; onClick: () => void }) {
  const r = RARITY[def.rarity];
  const rare = ["legendaire", "mythique", "secret", "xmas"].includes(def.rarity);
  // Cartes XMAS (Christophe, Reindeer…) : cadre de Noël de l'éleveur sur fond rouge marron, en permanence.
  const xmas = def.rarity === "xmas";
  return (
    <button
      type="button"
      onClick={() => { audio.play("click"); onClick(); }}
      onPointerEnter={() => audio.play("hover")}
      className={cx("group relative block text-left transition duration-150 hover:-translate-y-1 hover:brightness-110", !xmas && "frame", !xmas && `frame-${def.rarity}`, owned && rare && "shiny", selected && "z-10 -translate-y-1 brightness-125")}
      style={xmas ? { backgroundColor: XMAS_CARD_BG, filter: selected ? `drop-shadow(0 0 14px ${r.color})` : undefined } : { borderWidth: 6, filter: selected ? `drop-shadow(0 0 14px ${r.color})` : undefined }}
      aria-label={owned ? `${def.name}, ${r.label}, niveau ${owned.level}` : `Cheval inconnu, ${r.label}`}
    >
      <span className={cx("relative block overflow-hidden", xmas && "flex items-center justify-center")} style={xmas ? { background: XMAS_CARD_BG, aspectRatio: "640 / 815" } : { background: owned ? `radial-gradient(circle at 50% 78%, ${ELEMENT[def.element].color}55, transparent 68%)` : undefined }}>
        <Sprite id={def.key} stage={owned?.stage} silhouette={owned ? undefined : "#0d0722"} className={xmas ? "mx-auto block h-auto w-[58%]" : "mx-auto block !h-auto !w-full sm:!h-[186px] sm:!w-[200px]"} />
        {xmas && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset("/decor/cadre-noel.png")} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" style={{ imageRendering: "pixelated" }} />
        )}
        {festive && !xmas && (
          <>
            <span aria-hidden className="absolute inset-x-0 top-0 h-3 bg-[#0a281466]" style={{
              backgroundImage: "radial-gradient(circle at 10px 55%, #ff4455 2.6px, transparent 3.4px), radial-gradient(circle at 26px 75%, #ffd166 2.6px, transparent 3.4px), radial-gradient(circle at 42px 45%, #5dfbe0 2.6px, transparent 3.4px), radial-gradient(circle at 58px 70%, #ff8f5a 2.6px, transparent 3.4px), radial-gradient(circle at 74px 50%, #b79bff 2.6px, transparent 3.4px)",
              backgroundSize: "84px 12px",
              backgroundRepeat: "repeat-x",
            }} />
            <span className="absolute left-1/2 top-2.5 -translate-x-1/2"><Icon name="star" size={18} className="a-bob text-[#ffd94d]" /></span>
          </>
        )}
        {owned && <Icon name={def.element} size={24} className="absolute left-0 top-0" />}
        {inTeam && <span className="pixel outlined-sm absolute right-0 top-0 bg-[#1f7a3e] px-1.5 text-xs font-bold text-white">Équipe</span>}
        {owned && owned.copies > 0 && <span className="pixel outlined-sm absolute bottom-0 right-0 text-sm font-bold text-cream">+{owned.copies}</span>}
        {!owned && <span className="pixel absolute inset-0 grid place-items-center text-5xl font-bold" style={{ color: `${r.color}99` }}>?</span>}
      </span>
      <span className="mt-1 flex items-start justify-between gap-1">
        {owned ? (
          <HorseName def={def} className="pixel min-w-0 truncate text-lg leading-tight" style={{ color: r.light }} />
        ) : (
          <b className="pixel outlined-sm min-w-0 truncate text-lg leading-tight" style={{ color: r.light }}>???</b>
        )}
        {owned && <span className="pixel shrink-0 text-sm text-gold">Niv. {owned.level}</span>}
      </span>
      {owned ? <Stars value={owned.stars} size={16} /> : <span className="block h-4 text-xs leading-4 text-[#b9addf]">{r.label}</span>}
    </button>
  );
}

const PREVIEWS: readonly { anim: AnimName; label: string }[] = [{ anim: "run", label: "Galop" }, { anim: "attack", label: "Attaque" }, { anim: "cast", label: "Cabré" }];

/** Présentation grand format, avec aperçu des animations. */
export function HorseStage({ def, stage = 0, silhouette, height = 380, controls = true, festive = false, children }: { def: HorseDef; stage?: number; silhouette?: boolean; height?: number | string; controls?: boolean; festive?: boolean; children?: ReactNode }) {
  const [play, setPlay] = useState<{ anim: AnimName; nonce: number }>({ anim: "idle", nonce: 0 });
  const r = RARITY[def.rarity];
  const region = regionOf(def.key);
  return (
    <div className="relative min-h-[300px] w-full overflow-hidden" style={{ height, boxShadow: `inset 0 0 0 3px #120a28, inset 0 0 0 5px ${r.color}` }}>
      <span className="pixelated absolute inset-0 scale-110 bg-cover bg-bottom" style={{ backgroundImage: backdropUrl(region?.background ?? "prairie"), filter: silhouette ? "brightness(.25) saturate(.4)" : "brightness(.72)" }} />
      <span className="rays a-spin absolute left-1/2 top-1/2 h-[150%] w-[150%] -translate-x-1/2 -translate-y-1/2 opacity-30" style={{ ["--ray" as string]: r.color, translate: "-50% -50%" }} />
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0d0722cc] to-transparent" />
      <span className="absolute bottom-4 left-1/2 h-9 w-72 -translate-x-1/2 rounded-[50%]" style={{ background: `radial-gradient(ellipse, ${ELEMENT[def.element].color}aa, transparent 70%)` }} />
      {!silhouette && (def.rarity === "xmas" || festive) && <XmasDecor className="inset-x-0 top-0 h-16" />}
      {!silhouette && <HorseAura def={def} stage={stage} className="inset-x-[4%] bottom-2 top-[16%] sm:inset-x-[10%]" />}
      <Sprite id={def.key} stage={stage} anim={play.anim} nonce={play.nonce} box="wide" scale={2} silhouette={silhouette ? "#07030f" : undefined} onEnd={() => setPlay((s) => ({ anim: "idle", nonce: s.nonce + 1 }))} className="absolute bottom-3 left-1/2 max-w-none origin-bottom -translate-x-[47%] tall:scale-[0.78] short:scale-[0.72]" />
      {children}
      {controls && !silhouette && (
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
          {PREVIEWS.map((v) => (
            <Button key={v.anim} size="sm" tone={play.anim === v.anim ? "gold" : "dark"} onClick={() => { if (v.anim === "cast") audio.play("neigh"); if (v.anim === "run") audio.play("gallop"); setPlay((s) => ({ anim: s.anim === v.anim && v.anim === "run" ? "idle" : v.anim, nonce: s.nonce + 1 })); }}>
              {v.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Bloc de statistiques, avec comparaison optionnelle. */
export function StatList({ stats, next, compact }: { stats: Stats; next?: Stats; compact?: boolean }) {
  const caps: Stats = { hp: 24000, atk: 2600, def: 1600, spd: 170, crit: 60 };
  return (
    <ul className={cx("grid", compact ? "gap-1" : "gap-1.5")}>
      {STAT_KEYS.map((k) => (
        <li key={k} className="flex items-center gap-2">
          <Icon name={STAT_ICON[k]} size={24} />
          <span className="w-16 text-sm text-mist">{STAT_LABEL[k]}</span>
          <span className="relative h-2.5 min-w-8 flex-1 bg-[#120b28] shadow-[0_0_0_2px_#0b0618]">
            <span className="absolute inset-y-0 left-0" style={{ width: `${Math.min(100, 100 * Math.sqrt(stats[k] / caps[k]))}%`, background: STAT_COLOR[k] }} />
          </span>
          <b className="pixel w-14 text-right text-lg leading-none text-cream">{nf(stats[k])}{k === "crit" ? " %" : ""}</b>
          {next && <b className="pixel w-14 text-lg leading-none text-[#8df08f]">{next[k] > stats[k] ? `+${nf(next[k] - stats[k])}` : "—"}</b>}
        </li>
      ))}
    </ul>
  );
}

/** Les quatre liens d'équipe, avec leur progression vers le palier suivant. */
export function SynergyStrip({ team, collection, compact }: { team: readonly (string | null)[]; collection: number; compact?: boolean }) {
  const states = synergyStates(team, collection);
  const bonus = teamSynergy(team, collection);
  return (
    <div className={cx("grid gap-1.5", compact ? "grid-cols-2 short:grid-cols-4" : "sm:grid-cols-2")}>
      {states.map((s) => {
        const maxTier = SYNERGIES.find((x) => x.key === s.key)!.tiers.length;
        return (
          <div key={s.key} className={cx("frame-sm relative", s.tier ? "frame-gold" : "frame-slot")} title={`${s.name} — ${s.text}`}>
            <div className="flex items-center gap-2">
              <Icon name={s.icon} size={24} className={s.tier ? undefined : "opacity-40 grayscale"} />
              <div className="min-w-0 flex-1 leading-tight">
                <b className="pixel block truncate text-base text-cream tall:text-sm">{s.name}</b>
                <span className="text-xs text-mist">{s.detail}{s.tier ? ` · +${s.bonus} %` : ""}</span>
              </div>
              <span className="flex shrink-0 tall:hidden short:hidden">{Array.from({ length: maxTier }, (_, i) => <Icon key={i} name={i < s.tier ? "star" : "star-off"} size={16} />)}</span>
            </div>
            {!s.tier && <Bar value={s.value} max={s.next} height={6} color="#8f7be0" className="mt-1" />}
          </div>
        );
      })}
      {!compact && (
        <p className="text-xs text-mist">
          Effets actifs : toutes statistiques ×{bonus.all.toFixed(2).replace(".", ",")} · attaque ×{bonus.atk.toFixed(2).replace(".", ",")} · vitalité ×{bonus.hp.toFixed(2).replace(".", ",")}
          {bonus.element ? ` · dégâts ${ELEMENT[bonus.element].label} ×${bonus.elementDamage.toFixed(2).replace(".", ",")} et énergie ×${bonus.energy.toFixed(2).replace(".", ",")}` : ""}
        </p>
      )}
    </div>
  );
}

/** Les deux talents choisis aux évolutions. */
export function TalentTags({ talents }: { talents: readonly (TalentKey | null)[] }) {
  const labels = [0, 1].map((i) => talentLabel(talents, i));
  if (!labels.some(Boolean)) return <span className="text-xs text-mist">Aucun talent : faites évoluer ce cheval pour en choisir un.</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {labels.map((l, i) => l && (
        <span key={i} className="pixel flex items-center gap-1 bg-[#2a1f5e] px-1.5 text-sm text-[#dccbff]">
          <Icon name={l.startsWith("Assaut") ? "swords" : l.startsWith("Endurance") ? "shield" : "bolt"} size={16} />{l}
        </span>
      ))}
    </span>
  );
}

/** Emplacement d'équipe ou ligne de liste : portrait, niveau et puissance. */
export function HorseChip({ owned, active, onClick, badge, dot }: { owned: OwnedHorse; active?: boolean; onClick?: () => void; badge?: ReactNode; dot?: boolean }) {
  const gear = useGame((s) => s.player!.gear);
  const def = HORSE[owned.key];
  return (
    <button type="button" onClick={() => { audio.play("click"); onClick?.(); }} className={cx("frame-sm relative flex w-full items-center gap-2 text-left transition hover:brightness-125", active ? "btn-violet" : "frame-tab")}>
      <span className="relative shrink-0" style={{ boxShadow: `0 0 0 2px #120a28, 0 0 0 4px ${RARITY[def.rarity].color}` }}>
        <Portrait id={owned.key} stage={owned.stage} size={48} className="block" />
        <Icon name={def.element} size={24} className="absolute -bottom-2 -right-2" />
      </span>
      <span className="min-w-0 flex-1 pl-1 leading-tight">
        <HorseName def={def} className="pixel max-w-full truncate text-lg text-cream" />
        <span className="flex items-center gap-1.5 text-xs text-mist">Niv. {owned.level}<Stars value={owned.stars} size={12} /></span>
      </span>
      <span className="pixel text-right text-base font-bold text-gold">{nf(horsePower(owned, gear))}</span>
      {badge}
      {dot && <span className="a-notify absolute -right-1 -top-1 h-3.5 w-3.5 bg-[#ff3f5e] shadow-[0_0_0_2px_#160b30]" />}
    </button>
  );
}

export function RoleTag({ role }: { role: HorseDef["role"] }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-bold text-cream" title={ROLE[role].hint}>
      <Icon name={ROLE_ICON[role]} size={24} />
      {ROLE[role].label}
    </span>
  );
}
