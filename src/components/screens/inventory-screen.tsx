"use client";
import { useMemo, useState } from "react";
import { audio } from "@/game/audio";
import { RARITY, STAT_LABEL, type StatKey } from "@/game/data/core";
import { REGIONS } from "@/game/data/world";
import { GEAR_MAX_LEVEL, GEAR_RARITIES, ITEMS, RELIC, RELICS, SLOT, SLOTS, gearLook, gearTier, relicPower, type Slot } from "@/game/data/economy";
import { HORSE } from "@/game/data/horses";
import { gearBonus, gearCost, gearValue, type OwnedGear } from "@/game/logic/progression";
import { useGame } from "@/game/store";
import { STAT_ICON } from "../horse-parts";
import { HorseName } from "../horse-name";
import { Portrait } from "../sprites";
import { Button, Empty, Icon, Panel, Price, RarityTag, Tabs, Title, cx, nf } from "../ui/kit";

const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
const TIER_COLOR = { S: "#ffd257", A: "#c58bff", B: "#6fc3ff", C: "#8df08f", D: "#b7acdf" } as const;
const gearName = (g: OwnedGear) => gearLook(g).name;

function GearDetail({ g }: { g: OwnedGear }) {
  const p = useGame((s) => s.player)!;
  const { act, toast } = useGame.getState();
  const max = g.level >= GEAR_MAX_LEVEL;
  const cost = gearCost(g.rarity, g.level);
  const now = gearBonus(g);
  const next = gearBonus({ ...g, level: g.level + 1 });
  return (
    <div className="grid gap-3">
      <div className={cx("frame grid place-items-center gap-1 py-2", `frame-${g.rarity}`)}>
        <Icon name={gearLook(g).icon} size={120} className="a-bob" />
        <b className="pixel outlined-sm text-xl" style={{ color: RARITY[g.rarity].light }}>{gearName(g)} +{g.level}</b>
        <div className="flex items-center gap-2">
          <RarityTag rarity={g.rarity} />
          <span className="pixel text-lg font-bold" style={{ color: TIER_COLOR[gearTier(g.roll)] }}>Palier {gearTier(g.roll)} ({g.roll} %)</span>
        </div>
      </div>
      {g.relic && (
        <div className="frame frame-secret">
          <b className="pixel text-lg" style={{ color: RELIC[g.relic].color }}>Pouvoir unique</b>
          <p className="text-sm text-[#e8e0ff]">{RELIC[g.relic].text}</p>
          <p className="mt-1 text-xs text-mist">Puissance {Math.round(relicPower(g.level) * 100)} % · +4 % par niveau de forge</p>
        </div>
      )}
      <ul className="grid gap-1.5">
        {(Object.entries(now) as [StatKey, number][]).map(([k, v]) => (
          <li key={k} className="frame-sm frame-slot flex items-center gap-2">
            <Icon name={STAT_ICON[k]} size={24} />
            <span className="flex-1 text-sm">{STAT_LABEL[k]}</span>
            <b className="pixel text-lg text-cream">+{v.toFixed(1).replace(".", ",")} %</b>
            {!max && <b className="pixel text-base text-[#8df08f]">→ {next[k]!.toFixed(1).replace(".", ",")} %</b>}
          </li>
        ))}
      </ul>
      <Button tone="gold" icon="anvil" disabled={max || p.coins < cost} onClick={() => void act("forge", { gear: g.id }).then((r) => r && audio.play("levelup"))}>
        {max ? "Forge maximale" : <>Forger <Price icon="coin" amount={cost} have={p.coins} /></>}
      </Button>
      <label className="grid gap-1 text-sm text-mist">
        Porté par
        <select value={g.horse ?? ""} onChange={(e) => void act("equip", { gear: g.id, horse: e.target.value || null }).then((r) => r && audio.play("confirm"))} className="frame-sm frame-slot bg-[#17102f] px-1 py-1 text-base text-cream outline-none">
          <option value="">Personne</option>
          {p.horses.map((h) => <option key={h.key} value={h.key}>{HORSE[h.key].name} (niv. {h.level})</option>)}
        </select>
      </label>
      {!g.relic && <Button tone="red" disabled={Boolean(g.horse)} onClick={() => void act<{ coins: number }>("sell", { gear: [g.id] }).then((r) => { if (r) { audio.play("coin"); toast(`Vendu pour ${nf(r.coins)} pièces.`, "success"); } })}>
        Vendre <Price icon="coin" amount={gearValue(g)} />
      </Button>}
    </div>
  );
}

export function InventoryScreen() {
  const p = useGame((s) => s.player)!;
  const { act, go, toast } = useGame.getState();
  const [tab, setTab] = useState<"equipements" | "reliques" | "objets">("equipements");
  const [slot, setSlot] = useState<Slot | "tous">("tous");
  const [picked, setPicked] = useState<number | null>(null);
  const list = useMemo(
    () => p.gear.filter((g) => slot === "tous" || g.slot === slot).sort((a, b) => GEAR_RARITIES.indexOf(b.rarity) - GEAR_RARITIES.indexOf(a.rarity) || b.level - a.level || b.roll - a.roll),
    [p.gear, slot],
  );
  const current = list.find((g) => g.id === picked) ?? list[0];
  const junk = p.gear.filter((g) => !g.horse && g.rarity === "commun" && g.level === 0);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-2 sm:p-4 lg:flex-row lg:overflow-visible">
      <Panel className="flex min-w-0 flex-1 flex-col">
        <Title icon="bag" className="mb-3" right={<Tabs value={tab} onChange={setTab} tabs={[{ key: "equipements", label: `Équipements (${p.gear.length})`, icon: "horseshoe" }, { key: "reliques", label: `Reliques (${new Set(p.gear.flatMap((g) => g.relic ?? [])).size}/${RELICS.length})`, icon: "relic-genese" }, { key: "objets", label: "Objets", icon: "carrot" }]} />}>Inventaire</Title>
        {tab === "equipements" ? (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <Tabs value={slot} onChange={setSlot} tabs={[{ key: "tous", label: "Tout" }, ...SLOTS.map((s) => ({ key: s, label: SLOT[s].label, icon: SLOT[s].icon }))]} />
              <Button size="sm" tone="red" disabled={!junk.length} onClick={() => void act<{ coins: number }>("sell", { gear: junk.map((g) => g.id) }).then((r) => { if (r) { audio.play("coin"); toast(`${junk.length} pièces communes vendues : +${nf(r.coins)}.`, "success"); } })}>
                Vendre les communs ({junk.length})
              </Button>
            </div>
            <div className="grid min-h-0 flex-1 content-start justify-center gap-2 overflow-y-auto pr-1 grid-cols-[repeat(auto-fill,112px)] sm:justify-start">
              {list.map((g) => (
                <button key={g.id} type="button" onClick={() => { audio.play("click"); setPicked(g.id); }} className={cx("frame relative grid place-items-center gap-1 transition hover:-translate-y-0.5 hover:brightness-125", `frame-${g.rarity}`, current?.id === g.id && "brightness-125 drop-shadow-[0_0_8px_#fff]")} aria-label={`${gearName(g)} +${g.level}`}>
                  <Icon name={gearLook(g).icon} size={72} />
                  <b className="pixel outlined-sm absolute left-0 top-0 text-lg leading-none" style={{ color: TIER_COLOR[gearTier(g.roll)] }}>{gearTier(g.roll)}</b>
                  <span className="pixel outlined-sm text-lg font-bold leading-none text-cream">+{g.level}</span>
                  {g.horse && <Portrait id={g.horse} size={32} className="absolute -right-1.5 -top-1.5 shadow-[0_0_0_2px_#120a28,0_0_0_4px_#45bd58]" />}
                </button>
              ))}
            </div>
            {!list.length && (
              <Empty icon="horseshoe" title="Aucun équipement ici">
                Les monstres en laissent tomber et la boutique vend des coffres.
                <Button tone="gold" className="mt-3" icon="shop" onClick={() => go("boutique")}>Voir les coffres</Button>
              </Empty>
            )}
          </>
        ) : tab === "reliques" ? (
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <p className="mb-3 text-sm text-mist">Huit pièces uniques, chacune avec un pouvoir qui transforme les combats. Elles ne sortent d&apos;aucun coffre : seuls les mondes les plus rares en cachent.</p>
            <div className="grid gap-2 md:grid-cols-2">
              {RELICS.map((r) => {
                const own = p.gear.find((g) => g.relic === r.key);
                return (
                  <article key={r.key} className={cx("frame flex items-center gap-3", own ? "frame-secret shiny relative" : "frame-slot")}>
                    <Icon name={r.icon} size={72} className={own ? "a-bob" : "opacity-60 brightness-0"} />
                    <div className="min-w-0 flex-1">
                      <span className="text-xs text-mist">{SLOT[r.slot].label}{own?.horse ? <> · portée par <HorseName def={HORSE[own.horse]} withTag={false} /></> : ""}</span>
                      <b className="pixel block text-xl leading-tight" style={{ color: own ? r.color : "#8f84bf" }}>{r.name}</b>
                      <p className="text-sm leading-snug text-[#dcd3ff]">{r.text}</p>
                    </div>
                  </article>
                );
              })}
            </div>
            <h3 className="pixel mb-2 mt-4 text-xl text-gold">Où les trouver</h3>
            <ul className="grid gap-1.5 md:grid-cols-2">
              {REGIONS.filter((r) => r.relic).map((r) => (
                <li key={r.key} className="frame-sm frame-slot flex items-center gap-2 text-sm">
                  <span className="pixel flex-1 text-lg" style={{ color: r.accent }}>{r.name}</span>
                  <span className="text-mist">étape {pct(r.relic!)} · boss {pct(r.relic! * 3)} · assaut mythique {pct(r.relic! * 5)}</span>
                </li>
              ))}
              <li className="frame-sm frame-slot text-sm text-[#8ff5e0]">Garantie : première victoire contre Primordia</li>
            </ul>
          </div>
        ) : (
          <div className="grid content-start gap-2 overflow-y-auto sm:grid-cols-2">
            {ITEMS.map((i) => (
              <article key={i.key} className={cx("frame flex items-center gap-3", `frame-${i.rarity}`)}>
                <Icon name={i.icon} size={72} />
                <div className="min-w-0 flex-1">
                  <b className="pixel outlined-sm text-xl" style={{ color: RARITY[i.rarity].light }}>{i.name}</b>
                  <p className="text-sm text-[#e8e0ff]">{i.text}</p>
                </div>
                <b className="pixel outlined-sm text-3xl text-cream">{nf(p.items[i.key])}</b>
              </article>
            ))}
            <div className="sm:col-span-2">
              <Button tone="gold" icon="upgrade" onClick={() => go("amelioration")}>Utiliser à l&apos;écurie</Button>
            </div>
          </div>
        )}
      </Panel>
      {tab === "equipements" && current && (
        <Panel gold className="shrink-0 overflow-y-auto lg:w-[360px]">
          <GearDetail g={current} />
        </Panel>
      )}
    </div>
  );
}
