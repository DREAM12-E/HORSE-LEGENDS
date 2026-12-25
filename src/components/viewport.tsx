"use client";
/**
 * Fenêtre du jeu. L'interface est dessinée dans un espace virtuel confortable, puis mise
 * à l'échelle de l'écran réel : téléphone debout ou couché, tablette, ordinateur, télévision.
 * Les tailles relatives utilisent donc `cqw` / `cqh` (cette fenêtre) et non `vw` / `vh`.
 */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ui } from "@/game/view";

export function interfaceScale(w: number, h: number): number {
  if (h > w) return w < 600 ? w / 400 : Math.max(0.8, w / 800);
  if (w < 1024 || h < 560) return Math.min(w / 1024, h / 560);
  return Math.max(1, Math.min(w / 1600, h / 900));
}

export function Viewport({ children }: { children: ReactNode }) {
  const [box, setBox] = useState<{ w: number; h: number; s: number } | null>(null);
  useEffect(() => {
    const fit = () => {
      const w = document.documentElement.clientWidth;
      const h = window.innerHeight;
      const s = interfaceScale(w, h);
      ui.scale = s;
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h, s }));
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    document.addEventListener("fullscreenchange", fit);
    document.addEventListener("webkitfullscreenchange", fit);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      document.removeEventListener("fullscreenchange", fit);
      document.removeEventListener("webkitfullscreenchange", fit);
    };
  }, []);
  return (
    <div
      id="ui-root"
      className="ui-root"
      style={box ? { width: box.w / box.s, height: box.h / box.s, transform: box.s === 1 ? undefined : `scale(${box.s})` } : { width: "100vw", height: "100dvh" }}
    >
      {box && children}
    </div>
  );
}

/** Affiche une fenêtre au-dessus de tout le jeu, dans le même espace virtuel. */
export const overlay = (node: ReactNode) => createPortal(node, document.getElementById("ui-root") ?? document.body);
