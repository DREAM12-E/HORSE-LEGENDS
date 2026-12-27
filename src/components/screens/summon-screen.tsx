"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { audio } from "@/game/audio";
import { ELEMENT, RARITIES, RARITY, rarityIndex } from "@/game/data/core";
import { XMAS_HORSE_CHANCE, XMAS_SUMMON_COST } from "@/game/data/economy";
import { HORSE } from "@/game/data/horses";
import { NOEL_REGION, NOEL_REGION_VIEW, REGIONS } from "@/game/data/world";
import { PITY, SUMMON_COST, portalRates } from "@/game/logic/progression";
import { isUnlocked, type SummonResult } from "@/game/logic/snapshot";
import { useGame } from "@/game/store";
import { SummonScene, type SummonMode } from "@/game/summon/summon-scene";
import { RoleTag, regionOf } from "../horse-parts";
import { HorseName, isFestiveHorse } from "../horse-name";
import { Portrait, Sprite, onTick } from "../sprites";
import { Bar, Button, ElementTag, Icon, Modal, Panel, RarityTag, Title, cx, nf } from "../ui/kit";

function RatesModal({ onClose, banner }: { onClose: () => void; banner: string }) {
  const region = REGIONS.find((r) => r.key === banner);
  const noel = banner === "noel";
  const rates = portalRates(region?.luck);
  return (
    <Modal onClose={onClose} label="Probabilités">
      <Title icon={noel ? "gift" : "portal"}>Probabilités</Title>
      {noel && (
        <ul className="mt-3 grid gap-2">
          <li className="flex items-center gap-3">
            <RarityTag rarity="xmas" className="w-28 justify-center" />
            <Bar value={Math.sqrt(XMAS_HORSE_CHANCE * 100)} max={7.2} color={RARITY.xmas.color} height={12} className="flex-1" />
            <b className="pixel w-20 text-right text-lg text-[#ffb3c1]">{(XMAS_HORSE_CHANCE * 100).toLocaleString("fr-FR")} %</b>
          </li>
        </ul>
      )}
      <ul className="mt-3 grid gap-2">
        {RARITIES.filter((r) => r !== "xmas").map((r) => (
          <li key={r} className="flex items-center gap-3">
            <RarityTag rarity={r} className="w-28 justify-center" />
            <Bar value={Math.sqrt(rates[r])} max={7.2} color={RARITY[r].color} height={12} className="flex-1" />
            <b className={cx("pixel w-20 text-right text-lg", rates[r] > RARITY[r].rate * 1.02 ? "text-[#8df08f]" : "text-cream")}>{rates[r].toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %</b>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-1.5 text-sm text-mist">
        {noel && <p>Chaque ouverture de la boîte cadeau de Noël offre <b className="text-[#ffb3c1]">{XMAS_HORSE_CHANCE * 100} %</b> de chance de faire venir <b>Christophe</b> ou <b>Reindeer</b> ; en ×10, un cheval de Noël est garanti.</p>}
        {!noel && <p>Dix invocations garantissent au moins un cheval <b className="text-[#c58bff]">Épique</b>.</p>}
        {!noel && <p>Un <b className="text-gold">Légendaire</b> ou mieux est assuré au bout de {PITY.legendaire} appels, un <b className="text-[#ff7a90]">Mythique</b> ou mieux au bout de {PITY.mythique}.</p>}
        {region?.luck && <p className="text-[#8df08f]">Portail de monde rare : les hautes raretés y sont plus fréquentes.</p>}
        {region && <p>Dans ce portail, les chevaux de la région {region.name} sont privilégiés deux fois sur trois à rareté égale.</p>}
        <p>Chaque doublon sert à la fusion et renforce le cheval déjà obtenu.</p>
      </div>
    </Modal>
  );
}

function Summary({ results, onClose, onAgain, canAgain, noel = false }: { results: SummonResult[]; onClose: () => void; onAgain: () => void; canAgain: boolean; noel?: boolean }) {
  return (
    <div className="a-fade absolute inset-0 z-40 flex overflow-y-auto bg-[#0a0520c7] p-3">
      <div className="m-auto grid place-items-center gap-5 tall:gap-3 short:gap-2">
        <h2 className="gilded pixel text-center text-5xl font-bold tall:text-4xl short:text-3xl">{results.length > 1 ? "Dix galops !" : "Bienvenue !"}</h2>
        <div className={cx("grid gap-2.5", results.length > 1 ? "grid-cols-3 sm:grid-cols-5 tall:gap-1.5 short:gap-1.5" : "grid-cols-1")}>
          {results.map((r, i) => {
            const def = HORSE[r.horse];
            const rare = rarityIndex(r.rarity) >= 3;
            return (
              <article key={i} className={cx("a-pop frame relative text-center", results.length > 1 ? "w-[7.4rem] md:w-40 xl:w-52 short:!w-[8.6rem]" : "w-52", `frame-${r.rarity}`, rare && "shiny")} style={{ animationDelay: `${i * 60}ms`, filter: rare ? `drop-shadow(0 0 14px ${RARITY[r.rarity].color})` : undefined }}>
                <span className="block overflow-hidden" style={{ background: `radial-gradient(circle at 50% 75%, ${ELEMENT[def.element].color}66, transparent 70%)` }}>
                  <Sprite id={r.horse} className="mx-auto block !h-auto !w-full" />
                </span>
                <HorseName def={def} className="pixel block truncate text-lg leading-tight" style={{ color: RARITY[r.rarity].light }} />
                <span className="text-xs" style={{ color: RARITY[r.rarity].color }}>{RARITY[r.rarity].label}</span>
                {r.isNew ? <span className="pixel outlined-sm absolute -left-1 -top-1 rotate-[-6deg] bg-[#ff3f5e] px-1.5 text-sm font-bold text-white">Nouveau</span> : <span className="pixel outlined-sm absolute right-0 top-0 text-sm text-cream">×{r.copies}</span>}
              </article>
            );
          })}
        </div>
        <div className="sticky bottom-0 flex flex-wrap justify-center gap-3 tall:gap-2">
          <Button tone="dark" size="lg" className="tall:!px-2.5 tall:!text-xl" onClick={onClose}>{noel ? "Retour à la boîte cadeau" : "Retour au portail"}</Button>
          <Button tone="gold" size="lg" className="tall:!px-2.5 tall:!text-xl" disabled={!canAgain} onClick={onAgain}>Encore {noel ? <><Icon name="gift" size={24} /> {XMAS_SUMMON_COST[results.length > 1 ? 10 : 1]}</> : <><Icon name="gem" size={24} /> {SUMMON_COST[results.length > 1 ? 10 : 1]}</>}</Button>
        </div>
      </div>
    </div>
  );
}

export function SummonScreen() {
  const p = useGame((s) => s.player)!;
  const focus = useGame((s) => s.focus);
  const act = useGame((s) => s.act);
  const regionView = useGame((s) => s.regionView);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<SummonScene | null>(null);
  const [view, setView] = useState<{ mode: SummonMode; index: number }>({ mode: "idle", index: -1 });
  const [results, setResults] = useState<SummonResult[]>([]);
  const [rates, setRates] = useState(false);
  // La boîte cadeau de Noël n'existe que dans le monde de Noël (Village de Sucre d'Orge).
  const inNoelWorld = regionView === NOEL_REGION_VIEW && p.xmasActive;
  // Dans le monde de Noël, seul le gacha cadeau existe : aucun portail des autres mondes.
  const banners = inNoelWorld
    ? [{ key: "noel", name: "Boîte de Noël", color: "#ff5a6e", icon: "gift" }]
    : [{ key: "ancestral", name: "Ancestral", color: "#a98bff", icon: "portal" }, ...REGIONS.filter((_, i) => isUnlocked(p, i, 1)).map((r) => ({ key: r.key, name: r.name, color: r.accent, icon: "portal" }))];
  const [banner, setBanner] = useState(focus && banners.some((b) => b.key === focus) ? focus : inNoelWorld ? "noel" : "ancestral");
  const bannerKey = inNoelWorld ? "noel" : banner === "noel" ? "ancestral" : banner;
  const isNoel = bannerKey === "noel";
  const region = REGIONS.find((r) => r.key === bannerKey);
  const stars = isNoel ? ["christophe", "reindeer"] : region ? region.horses : ["genesia", "nebula", "prismalia", "andromede"];

  useEffect(() => {
    const scene = new SummonScene(canvasRef.current!, { onMode: (mode, index) => setView({ mode, index }) });
    sceneRef.current = scene;
    let last = 0;
    const unfit = scene.watch();
    const stop = onTick((now) => {
      scene.tick(Math.min(0.05, (now - (last || now)) / 1000));
      last = now;
    });
    return () => {
      stop();
      unfit();
    };
  }, []);

  const worldBackdrop = isNoel ? NOEL_REGION.background : region?.background;
  const worldAccent = isNoel ? NOEL_REGION.accent : region?.accent;
  useEffect(() => {
    sceneRef.current?.setWorld(worldBackdrop ? { background: worldBackdrop, accent: worldAccent ?? "#a98bff" } : null);
    sceneRef.current?.setNoel(isNoel);
  }, [worldBackdrop, worldAccent, isNoel]);

  const summon = async (count: 1 | 10) => {
    const r = await act<{ results: SummonResult[] }>("summon", { banner: bannerKey, count });
    if (!r) return;
    setResults(r.results);
    sceneRef.current?.start(r.results);
  };

  const { mode, index } = view;
  const current = mode === "show" ? results[index] : undefined;
  const grand = current ? rarityIndex(current.rarity) >= 3 : false;
  const next = useCallback(() => sceneRef.current?.next(), []);

  // En série de dix, les révélations ordinaires s'enchaînent seules.
  useEffect(() => {
    if (mode !== "show" || results.length < 2) return;
    const t = setTimeout(next, grand ? 4200 : 1150);
    return () => clearTimeout(t);
  }, [mode, index, results.length, grand, next]);

  useEffect(() => {
    if (mode !== "show") return;
    const onKey = (e: KeyboardEvent) => (e.key === " " || e.key === "Enter") && next();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, next]);

  const def = current && HORSE[current.horse];
  const busy = mode !== "idle";
  useEffect(() => {
    useGame.getState().setCinema(busy);
    return () => useGame.getState().setCinema(false);
  }, [busy]);
  return (
    <>
      <div className="absolute inset-0 bg-ink">
        <canvas ref={canvasRef} width={1920} height={1080} className="stage h-full w-full" />
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 42%, transparent 50%, #0a051cd0)" }} />
      </div>

      {!busy && (
        <div className="absolute inset-x-0 bottom-[72px] top-[68px] z-10 short:bottom-2 short:left-[88px] flex flex-col justify-between gap-2 px-2 sm:bottom-[112px] sm:top-[88px] sm:px-4 short:!bottom-2 short:!top-[72px]">
          <div className="flex min-h-0 flex-1 items-start justify-between gap-3 tall:flex-col tall:items-center tall:justify-start">
            <div className="flex max-w-full shrink-0 gap-2 overflow-x-auto pb-1 flat:max-h-full flat:w-60 flat:flex-col flat:overflow-y-auto flat:pr-1 short:w-52">
              {banners.map((b) => (
                <button key={b.key} type="button" onClick={() => { audio.play("click"); setBanner(b.key); }} className={cx("frame-sm pixel inline-flex shrink-0 items-center gap-1.5 text-left text-lg font-bold transition hover:brightness-125", b.key === bannerKey ? "btn-violet" : "frame-tab")} style={{ color: b.key === bannerKey ? "#ffffff" : b.color }}><Icon name={b.icon} size={20} />{b.name}</button>
              ))}
            </div>
            <div className="hidden items-center gap-3 tall:flex">
              {stars.map((k) => {
                const known = p.horses.some((h) => h.key === k);
                return (
                  <span key={k} className="relative" style={{ boxShadow: `0 0 0 2px #120a28, 0 0 0 4px ${RARITY[HORSE[k].rarity].color}` }}>
                    <Portrait id={k} size={46} className={known ? "block" : "block brightness-0"} />
                    {!known && <span className="pixel absolute inset-0 grid place-items-center text-2xl text-white/80">?</span>}
                  </span>
                );
              })}
            </div>
            <Panel className="hidden w-72 flat:block short:w-60">
              <h2 className="pixel flex items-center gap-2 text-xl font-bold leading-tight text-cream">{isNoel && <Icon name="gift" size={28} />}{isNoel ? "Boîte cadeau de Noël" : region ? region.name : "Portail Ancestral"}</h2>
              <p className="mb-2 text-sm text-mist">{isNoel ? "Christophe ou Reindeer à chaque appel (25 %) — un cheval de Noël garanti en ×10 !" : region?.luck ? `Monde ${RARITY[region.rarity].label.toLowerCase()} : hautes raretés plus fréquentes` : region ? "Chevaux favorisés par ce portail" : "Tous les chevaux du monde peuvent répondre à l'appel"}</p>
              <div className="flex gap-2">
                {stars.map((k) => {
                  const known = p.horses.some((h) => h.key === k);
                  return (
                    <span key={k} className="relative" style={{ boxShadow: `0 0 0 2px #120a28, 0 0 0 4px ${RARITY[HORSE[k].rarity].color}` }} title={known ? HORSE[k].name : RARITY[HORSE[k].rarity].label}>
                      <Portrait id={k} size={52} className={known ? "block" : "block brightness-0"} />
                      {!known && <span className="pixel absolute inset-0 grid place-items-center text-2xl text-white/80">?</span>}
                    </span>
                  );
                })}
              </div>
              {isNoel ? (
                <div className="mt-4 grid gap-2.5 text-xs">
                  <span className="flex items-center gap-1.5 text-sm text-[#ffb3c1]"><Icon name="gift" size={24} /><b className="pixel text-base">{nf(p.xmasTickets)} tickets cadeaux</b></span>
                  <p className="text-sm text-mist">Gagnez des tickets dans le Village de Sucre d&apos;Orge.</p>
                </div>
              ) : (
                <div className="mt-4 grid gap-2.5 text-xs">
                  <div><span className="mb-1 flex justify-between"><b className="text-gold">Légendaire garanti</b><span>{p.pity.legendaire}/{PITY.legendaire}</span></span><Bar value={p.pity.legendaire} max={PITY.legendaire} color="#ffb52e" height={8} /></div>
                  <div><span className="mb-1 flex justify-between"><b className="text-[#ff7a90]">Mythique garanti</b><span>{p.pity.mythique}/{PITY.mythique}</span></span><Bar value={p.pity.mythique} max={PITY.mythique} color="#ff4d6d" height={8} /></div>
                </div>
              )}
            </Panel>
          </div>
          <div className="grid shrink-0 place-items-center gap-2">
            <div className="flex flex-wrap items-end justify-center gap-3">
              <Button tone="violet" size="lg" disabled={isNoel ? p.xmasTickets < XMAS_SUMMON_COST[1] : p.gems < SUMMON_COST[1]} onClick={() => void summon(1)}>Invoquer ×1 <span className="flex items-center gap-1 text-gold"><Icon name={isNoel ? "gift" : "gem"} size={24} />{isNoel ? XMAS_SUMMON_COST[1] : SUMMON_COST[1]}</span></Button>
              <Button tone="gold" size="lg" className="shiny" disabled={isNoel ? p.xmasTickets < XMAS_SUMMON_COST[10] : p.gems < SUMMON_COST[10]} onClick={() => void summon(10)}>Invoquer ×10 <span className="flex items-center gap-1"><Icon name={isNoel ? "gift" : "gem"} size={24} />{isNoel ? XMAS_SUMMON_COST[10] : SUMMON_COST[10]}</span></Button>
              <Button tone="dark" onClick={() => setRates(true)}>Probabilités</Button>
            </div>
            <p className="outlined-sm text-center text-sm text-cream short:hidden">{isNoel
              ? p.xmasTickets < XMAS_SUMMON_COST[1]
                ? "Il vous manque des tickets cadeaux : combattez dans le Village de Sucre d'Orge pour en gagner."
                : `Un cheval de Noël garanti en ×10. Réserve : ${nf(p.xmasTickets)} tickets cadeaux`
              : p.gems < SUMMON_COST[1] ? "Il vous manque des gemmes : missions, premières victoires et succès en offrent." : `Dix appels d'un coup : un Épique au moins, et 100 gemmes économisées. Réserve : ${nf(p.gems)}`}</p>
          </div>
        </div>
      )}

      {(mode === "charge" || mode === "prelude" || mode === "show") && (
        <div className="absolute inset-0 z-40" onClick={mode === "show" ? next : undefined}>
          <Button tone="dark" className="absolute right-3 top-3 z-10" onClick={(e) => { e.stopPropagation(); sceneRef.current?.skip(); }}>Passer</Button>
          {results.length > 1 && index >= 0 && index < results.length && <span className="pixel outlined-sm absolute left-4 top-3 text-xl text-cream">{index + 1} / {results.length}</span>}
          {current && def && (
            <>
              {!current.isNew && <span key={`d${index}`} className="a-stamp pixel outlined-sm absolute left-[8%] top-[20%] -rotate-6 text-2xl text-cream sm:text-3xl">Doublon : prêt pour la fusion</span>}
              {current.isNew && <span key={`n${index}`} className="a-stamp pixel outlined absolute left-[10%] top-[18%] -rotate-12 text-4xl font-bold text-[#ff5a78] sm:text-6xl">Nouveau !</span>}
              <div key={index} className="a-rise absolute inset-x-0 bottom-[2%] grid place-items-center gap-0.5 text-center">
                <RarityTag rarity={current.rarity} className={grand ? "!px-4 !text-2xl" : "!text-lg"} />
                {isFestiveHorse(def) ? (
                  <h2 className={cx("pixel font-bold leading-none", grand ? "text-[clamp(3rem,8cqw,5.8rem)]" : "text-[clamp(2.4rem,6cqw,4.4rem)]")}><HorseName def={def} /></h2>
                ) : (
                  <h2 className={cx("pixel font-bold leading-none", grand ? "text-[clamp(3rem,8cqw,5.8rem)]" : "text-[clamp(2.4rem,6cqw,4.4rem)]", current.rarity === "secret" ? "prismatic" : current.rarity === "legendaire" ? "gilded" : "outlined")} style={current.rarity === "secret" ? { animation: "slide-hue 5s linear infinite, glitch 900ms steps(2) 3" } : current.rarity === "legendaire" ? undefined : { color: RARITY[current.rarity].light }}>{def.name}</h2>
                )}
                <p className="pixel outlined-sm text-xl text-cream">{def.forms[0]}</p>
                <div className="flex items-center gap-4"><ElementTag element={def.element} /><RoleTag role={def.role} /><span className="text-sm text-mist">{regionOf(def.key)?.name}</span></div>
                <span className="pixel mt-1 animate-pulse text-sm text-mist">Toucher pour continuer</span>
              </div>
            </>
          )}
        </div>
      )}

      {mode === "summary" && results.length > 0 && (
        <Summary results={results} noel={isNoel} canAgain={isNoel ? p.xmasTickets >= XMAS_SUMMON_COST[results.length > 1 ? 10 : 1] : p.gems >= SUMMON_COST[results.length > 1 ? 10 : 1]} onClose={() => sceneRef.current?.reset()} onAgain={() => void summon(results.length > 1 ? 10 : 1)} />
      )}
      {rates && <RatesModal banner={bannerKey} onClose={() => setRates(false)} />}
    </>
  );
}
