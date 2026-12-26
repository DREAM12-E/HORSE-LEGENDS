"use client";
import { useMemo, useState } from "react";
import { audio } from "@/game/audio";
import { ELEMENT, RARITIES, RARITY, TEAM_SIZE, type Rarity } from "@/game/data/core";
import { HORSE, HORSES } from "@/game/data/horses";
import { describePassive, describeSkill, horsePower, horseStats, teamPower } from "@/game/logic/progression";
import { useGame } from "@/game/store";
import { asset } from "@/game/assets";
import { XmasDecor } from "../horse-aura";
import { HorseCard, HorseStage, RoleTag, StatList, SynergyStrip, TalentTags, regionOf } from "../horse-parts";
import { HorseName, isFestiveHorse } from "../horse-name";
import { Portrait } from "../sprites";
import { Button, ElementTag, Icon, Modal, Panel, RarityTag, Stars, Tabs, Title, cx, nf } from "../ui/kit";

/** Bandeau des cinq places de l'équipe. Les premières sont en première ligne. */
export function TeamStrip({ selected, onSlot }: { selected?: string | null; onSlot?: (slot: number) => void }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const best = async () => {
    const ranked = [...p.horses].sort((a, b) => horsePower(b, p.gear) - horsePower(a, p.gear)).slice(0, TEAM_SIZE);
    // Les gardiens ouvrent la marche, les soigneurs restent à l'arrière.
    const order = { gardien: 0, assaillant: 1, controleur: 2, soutien: 3, soigneur: 4 };
    const team: (string | null)[] = ranked.sort((a, b) => order[HORSE[a.key].role] - order[HORSE[b.key].role]).map((h) => h.key);
    while (team.length < TEAM_SIZE) team.push(null);
    if (await act("setTeam", { team })) audio.play("confirm");
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="relative flex gap-1.5 pt-4 sm:gap-2">
        <span className="pixel absolute left-0 top-0 text-xs text-mist">1re ligne au contact · 2e ligne protégée</span>
        {p.team.map((key, slot) => {
          const owned = key ? p.horses.find((h) => h.key === key) : undefined;
          return (
            <button key={slot} type="button" onClick={() => { audio.play("click"); onSlot?.(slot); }} className={cx("frame-sm frame-slot relative grid h-[58px] w-[58px] place-items-center sm:h-[68px] sm:w-[68px] transition hover:brightness-150", key && key === selected && "brightness-150")} aria-label={owned ? `Place ${slot + 1} : ${HORSE[owned.key].name}` : `Place ${slot + 1} libre`}>
              {owned ? <Portrait id={owned.key} stage={owned.stage} size={56} className="absolute inset-0 m-auto !h-[46px] !w-[46px] sm:!h-14 sm:!w-14" /> : <Icon name="plus" size={24} className="opacity-50" />}
              {owned && <span className="pixel outlined-sm absolute -bottom-1.5 left-0 right-0 text-center text-sm font-bold text-gold">{owned.level}</span>}
              {slot === 0 && <Icon name="shield" size={24} className="absolute -left-2.5 -top-2.5" />}
            </button>
          );
        })}
      </div>
      <div className="leading-tight">
        <span className="block text-xs text-mist">Puissance d&apos;équipe</span>
        <b className="pixel text-2xl text-gold">{nf(teamPower(p.horses, p.gear, p.team))}</b>
      </div>
      <Button tone="blue" size="sm" icon="swap" onClick={() => void best()}>Équipe optimale</Button>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const p = useGame((s) => s.player)!;
  const { act, go } = useGame.getState();
  const def = HORSE[id];
  // Fiche d'un cheval XMAS : le cadre de Noël de l'éleveur l'entoure entièrement (couleurs d'origine conservées).
  const xmas = def.rarity === "xmas";
  const sheetClass = cx("grid gap-3", xmas && "px-10 xl:px-14");
  const owned = p.horses.find((h) => h.key === id);
  const region = regionOf(id);
  const slot = p.team.indexOf(id);
  const toggleTeam = async () => {
    const team = [...p.team];
    if (slot >= 0) team[slot] = null;
    else {
      const free = team.indexOf(null);
      // Équipe complète : le cheval le moins puissant cède sa place.
      const weakest = team.map((k, i) => ({ i, power: k ? horsePower(p.horses.find((h) => h.key === k)!, p.gear) : 0 })).sort((a, b) => a.power - b.power)[0].i;
      team[free >= 0 ? free : weakest] = id;
    }
    if (await act("setTeam", { team })) audio.play("confirm");
  };
  if (!owned)
    return (
      <div className={sheetClass}>
        <HorseStage def={def} silhouette />
        <div className="flex items-center justify-between gap-2">
          <h3 className="pixel text-3xl font-bold" style={{ color: RARITY[def.rarity].light }}>???</h3>
          <RarityTag rarity={def.rarity} />
        </div>
        <p className="text-mist">
          {def.rarity === "xmas" ? "Créature exclusive de la classe XMAS : elle ne répond à aucun portail classique et n'apparaît qu'aux nuits du Grand Hiver festif." : def.rarity === "secret" ? "Aucun éleveur n'a jamais décrit cette créature. On murmure qu'elle répond parfois à l'appel d'un portail, une fois sur mille." : <>Des traces de sabots inconnues ont été relevées. Ce cheval apparaît plus souvent dans le portail de la région <b className="text-cream">{region?.name}</b>.</>}
        </p>
        <Button tone="gold" icon="portal" onClick={() => go("invocation", region?.key)}>Tenter de l&apos;invoquer</Button>
      </div>
    );
  return (
    <div className={sheetClass}>
      <HorseStage key={id} def={def} stage={owned.stage} festive={p.xmasActive}>
        <div className="absolute left-3 top-3 grid justify-items-start gap-1">
          <RarityTag rarity={def.rarity} />
          <span className="bg-[#120a2ecc] pr-2"><ElementTag element={def.element} /></span>
        </div>
        <Stars value={owned.stars} className="absolute right-2 top-2 bg-[#120a2ecc] px-1" />
      </HorseStage>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="pixel text-3xl font-bold leading-none"><HorseName def={def} className={def.rarity === "secret" && !isFestiveHorse(def) ? "prismatic" : undefined} style={def.rarity === "secret" ? undefined : { color: RARITY[def.rarity].light }} /></h3>
          <p className="text-sm" style={{ color: ELEMENT[def.element].color }}>{def.forms[owned.stage]}</p>
        </div>
        <div className="text-right leading-tight">
          <span className="text-xs text-mist">Niv. {owned.level} · Puissance</span>
          <b className="pixel block text-2xl text-gold">{nf(horsePower(owned, p.gear))}</b>
        </div>
      </div>
      <div className="flex gap-2">
        <Button tone={slot >= 0 ? "red" : "green"} className="flex-1" onClick={() => void toggleTeam()}>{slot >= 0 ? "Retirer de l'équipe" : "Ajouter à l'équipe"}</Button>
        <Button tone="gold" icon="upgrade" className="flex-1" onClick={() => go("amelioration", id)}>Améliorer</Button>
      </div>
      <StatList stats={horseStats(owned, p.gear)} />
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2"><RoleTag role={def.role} /><TalentTags talents={owned.talents} /></div>
        <div className="frame-sm frame-slot">
          <b className="pixel text-lg text-gold">{def.skill.name} <span className="text-sm text-mist">niv. {owned.skillLevel}</span></b>
          <p className="text-sm text-[#dcd3ff]">{describeSkill(def.skill, owned.skillLevel)}</p>
        </div>
        <div className="frame-sm frame-slot">
          <b className="pixel text-lg text-[#8fe6ff]">{def.passive.name} <span className="text-sm text-mist">passif, niv. {owned.passiveLevel}</span></b>
          <p className="text-sm text-[#dcd3ff]">{describePassive(def, owned.passiveLevel)}</p>
        </div>
      </div>
      <p className="border-l-4 pl-3 text-sm italic text-mist" style={{ borderColor: RARITY[def.rarity].color }}>{def.lore}</p>
    </div>
  );
}

type Filter = "tous" | Rarity;

export function CollectionScreen() {
  const p = useGame((s) => s.player)!;
  const focus = useGame((s) => s.focus);
  const [filter, setFilter] = useState<Filter>("tous");
  const [picked, setPicked] = useState<string | null>(focus ?? p.team.find((k) => k) ?? null);
  const [sheet, setSheet] = useState(false);
  const owned = useMemo(() => new Map(p.horses.map((h) => [h.key, h])), [p.horses]);
  const groups = RARITIES.filter((r) => filter === "tous" || filter === r);
  const pick = (key: string) => {
    setPicked(key);
    setSheet(true);
  };
  return (
    <div className="relative flex h-full min-h-0 gap-3 p-2 sm:p-4">
      {p.xmasActive && <XmasDecor art className="inset-x-0 top-0 z-10 h-12 sm:h-16" />}
      <Panel className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3">
          <Title icon="book" className="shrink-0">Collection <span className="text-gold">{p.horses.length}/{HORSES.filter((h) => !p.disabledHorses.includes(h.key)).length}</span></Title>
          <TeamStrip selected={picked} onSlot={(slot) => p.team[slot] && pick(p.team[slot]!)} />
        </div>
        <div className="pb-3"><SynergyStrip team={p.team} collection={p.horses.length} compact /></div>
        <Tabs value={filter} onChange={setFilter} tabs={[{ key: "tous", label: "Tous" }, ...RARITIES.map((r) => ({ key: r, label: RARITY[r].label }))]} className="pb-3" />
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {groups.map((rarity) => {
            const list = HORSES.filter((h) => h.rarity === rarity && !p.disabledHorses.includes(h.key));
            return (
              <section key={rarity} className="mb-4">
                <h3 className="pixel mb-2 flex items-center gap-2 text-lg font-bold" style={{ color: RARITY[rarity].color }}>
                  {RARITY[rarity].label}
                  <span className="text-sm text-mist">{list.filter((h) => owned.has(h.key)).length}/{list.length}</span>
                  <span className="h-0.5 flex-1" style={{ background: `linear-gradient(90deg, ${RARITY[rarity].color}88, transparent)` }} />
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,212px)]">
                  {list.map((h) => <HorseCard key={h.key} def={h} owned={owned.get(h.key)} selected={picked === h.key} inTeam={p.team.includes(h.key)} festive={p.xmasActive} onClick={() => pick(h.key)} />)}
                </div>
              </section>
            );
          })}
        </div>
      </Panel>
      {picked && (HORSE[picked].rarity === "xmas" ? (
        <div className="frame frame-gold relative hidden w-[460px] shrink-0 overflow-hidden xl:block">
          <div className="h-full overflow-y-auto">
            <Detail id={picked} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/decor/cadre-noel.png")} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" style={{ imageRendering: "pixelated" }} />
        </div>
      ) : (
        <Panel gold className="hidden w-[460px] shrink-0 overflow-y-auto xl:block">
          <Detail id={picked} />
        </Panel>
      ))}
      {picked && sheet && (
        <div className="xl:hidden">
          {HORSE[picked].rarity === "xmas" ? (
            <div className="a-fade fixed inset-0 z-50 grid place-items-center bg-[#0a0520cc] p-3" onPointerDown={(e) => e.target === e.currentTarget && setSheet(false)}>
              <div role="dialog" aria-modal="true" aria-label={HORSE[picked].name} className="a-pop frame frame-panel relative flex max-h-[92cqh] w-full max-w-lg flex-col overflow-hidden">
                <button type="button" aria-label="Fermer" onClick={() => { audio.play("click"); setSheet(false); }} className="absolute -right-1 -top-1 z-30 p-1 transition hover:scale-110">
                  <Icon name="close" size={24} />
                </button>
                <div className="min-h-0 flex-1 overflow-y-auto p-2">
                  <Detail id={picked} />
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset("/decor/cadre-noel.png")} alt="" draggable={false} className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none" style={{ imageRendering: "pixelated" }} />
              </div>
            </div>
          ) : (
            <Modal onClose={() => setSheet(false)} label={HORSE[picked].name}>
              <Detail id={picked} />
            </Modal>
          )}
        </div>
      )}
    </div>
  );
}
