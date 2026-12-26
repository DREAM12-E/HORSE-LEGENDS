"use client";
/** Racine du jeu : démarrage, écran titre, puis navigation entre les écrans. */
import { useEffect, useMemo } from "react";
import { NOEL_REGION, NOEL_REGION_VIEW, REGIONS } from "@/game/data/world";
import { currentRegionIndex, useGame } from "@/game/store";
import { AdventureScreen } from "./screens/adventure-screen";
import { BattleScreen } from "./screens/battle-screen";
import { CollectionScreen } from "./screens/collection-screen";
import { HomeScreen } from "./screens/home-screen";
import { InventoryScreen } from "./screens/inventory-screen";
import { ProgressScreen } from "./screens/progress-screen";
import { ShopScreen } from "./screens/shop-screen";
import { SummonScreen } from "./screens/summon-screen";
import { TitleScreen } from "./screens/title-screen";
import { UpgradeScreen } from "./screens/upgrade-screen";
import { Scene } from "./scene";
import { NavBar, RewardModal, Toasts, TopBar } from "./shell";
import { Button, Icon, cx } from "./ui/kit";
import { Viewport } from "./viewport";

let booted = false;

export function GameRoot() {
  return (
    <Viewport>
      <Game />
    </Viewport>
  );
}

function Game() {
  const phase = useGame((s) => s.phase);
  const error = useGame((s) => s.error);
  const boot = useGame((s) => s.boot);

  useEffect(() => {
    if (booted) return;
    booted = true;
    void boot();
  }, [boot]);

  if (phase === "boot")
    return (
      <div className="fixed inset-0 grid place-items-center bg-ink">
        <div className="grid place-items-center gap-4">
          <Icon name="horseshoe" size={96} className="a-bob" />
          <p className="pixel text-xl text-mist">Ouverture de l&apos;écurie…</p>
        </div>
      </div>
    );
  if (phase === "error")
    return (
      <div className="fixed inset-0 grid place-items-center bg-ink p-6 text-center">
        <div className="grid max-w-md place-items-center gap-4">
          <Icon name="lock" size={96} />
          <h1 className="pixel text-2xl font-bold text-cream">L&apos;écurie est fermée</h1>
          <p className="text-mist">{error}</p>
          <Button tone="gold" onClick={() => void boot()}>Réessayer</Button>
        </div>
      </div>
    );
  if (phase === "title") return <TitleScreen />;
  return <Play />;
}

function Play() {
  const player = useGame((s) => s.player)!;
  const screen = useGame((s) => s.screen);
  const battle = useGame((s) => s.battle);
  const view = useGame((s) => s.regionView);
  const cinema = useGame((s) => s.cinema);
  const region = view === NOEL_REGION_VIEW ? NOEL_REGION : REGIONS[currentRegionIndex(player, view)];
  const herd = useMemo(
    () => player.team.flatMap((key) => (key ? [{ key, stage: player.horses.find((h) => h.key === key)?.stage ?? 0 }] : [])),
    [player.team, player.horses],
  );

  if (battle)
    return (
      <>
        <BattleScreen key={battle.id} run={battle} />
        <Toasts />
      </>
    );
  return (
    <div className={cx("fixed inset-0 flex flex-col overflow-hidden", !cinema && "short:pl-[88px]")}>
      {screen === "invocation" ? <SummonScreen /> : <Scene region={region} horses={herd} dim={screen !== "accueil"} />}
      {!cinema && <TopBar />}
      {/* Le portail occupe tout l'écran derrière cette zone : elle doit laisser passer les clics. */}
      <main key={screen} className={cx("a-fade relative z-10 min-h-0 flex-1", screen === "invocation" && "pointer-events-none")}>
        {screen === "accueil" && <HomeScreen />}
        {screen === "collection" && <CollectionScreen />}
        {screen === "aventure" && <AdventureScreen />}
        {screen === "amelioration" && <UpgradeScreen />}
        {screen === "inventaire" && <InventoryScreen />}
        {screen === "boutique" && <ShopScreen />}
        {screen === "progression" && <ProgressScreen />}
      </main>
      {!cinema && <NavBar />}
      <Toasts />
      <RewardModal />
    </div>
  );
}
