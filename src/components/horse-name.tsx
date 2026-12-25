"use client";
/** Nom d'un cheval, avec présentation spéciale pour les montures festives (Christophe). */
import type { CSSProperties } from "react";
import type { HorseDef } from "@/game/data/horses";
import { cx } from "./ui/kit";

/** Vrai si le cheval porte la présentation « XMAS » (nom blanc/rouge animé, sous-titre centré). */
export const isFestiveHorse = (def: HorseDef): boolean => def.nameTheme === "xmas" || def.rarity === "xmas";

export function HorseName({
  def,
  className,
  style,
  withTag = true,
}: {
  def: HorseDef;
  className?: string;
  style?: CSSProperties;
  /** Affiche le petit « XMAS » centré sous le nom (désactivé dans une phrase). */
  withTag?: boolean;
}) {
  if (!isFestiveHorse(def)) {
    return (
      <span className={className} style={style}>
        {def.name}
      </span>
    );
  }
  return (
    <span className={cx("inline-flex max-w-full flex-col items-center leading-none", className)} style={style}>
      <span className="christophe-name max-w-full truncate">{def.name}</span>
      {withTag && <span className="xmas-tag">XMAS</span>}
    </span>
  );
}
