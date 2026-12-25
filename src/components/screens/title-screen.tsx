"use client";
import { useEffect } from "react";
import { REGION } from "@/game/data/world";
import { useGame } from "@/game/store";
import { Scene } from "../scene";
import { Icon } from "../ui/kit";

/** Ordre de la formation : centre, avant gauche, avant droite, arrière gauche, arrière droite. */
const STARS = ["solarius", "nebula", "sylvaelle", "pyralion", "eclipsion"].map((key) => ({ key, stage: 0 }));

export function TitleScreen() {
  const start = useGame((s) => s.start);
  const player = useGame((s) => s.player);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => (e.key === "Enter" || e.key === " ") && start();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [start]);
  const returning = (player?.counters.wins ?? 0) > 0;
  return (
    <div className="fixed inset-0 overflow-hidden">
      <Scene region={REGION.celeste} horses={STARS} title />
      <button type="button" onClick={start} className="absolute inset-0 flex flex-col items-center justify-start pt-[2.5cqh] tall:pt-[7cqh] text-center" aria-label="Commencer la partie">
        <span className="a-pop relative grid place-items-center">
          <Icon name="horseshoe" size={72} className="a-bob -mb-2 short:hidden" />
          <span className="gilded logo text-[clamp(3.6rem,min(12cqw,19cqh),10rem)] tall:text-[6.4rem] font-bold leading-[0.82] tracking-tight">HORSE</span>
          <span className="gilded logo text-[clamp(3rem,min(9.8cqw,15.6cqh),8.2rem)] tall:text-[5.2rem] font-bold leading-[0.9] tracking-tight">LEGENDS</span>
        </span>
        <span className="pixel outlined-sm a-rise mt-3 px-10 text-[clamp(1.1rem,2.2cqw,1.6rem)] text-cream" style={{ animationDelay: "240ms" }}>
          Le premier galop de l&apos;univers n&apos;attend que vous
        </span>
        <span className="absolute bottom-[3.5cqh] tall:bottom-[4cqh] grid place-items-center gap-2">
          <span className="btn btn-gold btn-lg a-breathe">{returning ? `Reprendre, ${player?.name}` : "Commencer l'aventure"}</span>
        </span>
      </button>
    </div>
  );
}
