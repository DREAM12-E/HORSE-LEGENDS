"use client";
/** Aura physique d'un cheval : anneaux au sol, particules et éclats propres à sa signature. */
import { useMemo, type CSSProperties } from "react";
import type { HorseDef } from "@/game/data/horses";
import { auraFor, seeded } from "@/game/fx/aura";
import { cx } from "./ui/kit";

const PARTICLE_CLASS: Record<string, string> = {
  braises: "aura-particle-rise",
  flocons: "aura-particle-fall",
  petales: "aura-particle-fall",
  etincelles: "aura-particle-twinkle",
  halo: "aura-particle-twinkle",
  brume: "aura-particle-rise",
  guirlande: "aura-particle-twinkle",
};

export function HorseAura({
  def,
  stage = 0,
  burst = false,
  className,
}: {
  def: HorseDef;
  stage?: number;
  /** Version spectaculaire utilisée pendant les métamorphoses. */
  burst?: boolean;
  className?: string;
}) {
  const spec = auraFor(def, stage);
  const particles = useMemo(() => {
    const rnd = seeded(spec.seed * 31 + 7);
    return Array.from({ length: spec.particles }, (_, i) => ({
      id: i,
      left: 12 + rnd() * 76,
      bottom: 4 + rnd() * 30,
      size: 3 + rnd() * (burst ? 7 : 5),
      color: spec.colors[i % spec.colors.length],
      duration: 1.8 + rnd() * (spec.kind === "flocons" || spec.kind === "petales" ? 3.4 : 1.8),
      delay: -rnd() * 4,
      drift: Math.round((rnd() - 0.5) * 36),
      star: rnd() > 0.55,
    }));
  }, [spec, burst]);

  const strength = burst ? 1 : stage === 0 ? 0.45 : stage === 1 ? 0.75 : 1;
  const ringSize = (i: number, count: number) => 46 + i * ((burst ? 30 : 22) / Math.max(1, count));

  return (
    <span aria-hidden className={cx("pointer-events-none absolute overflow-visible", className)} style={{ opacity: strength }}>
      {/* Halo au sol */}
      <span
        className="aura-glow absolute bottom-[6%] left-1/2 h-[16%] w-[72%] -translate-x-1/2 rounded-[50%]"
        style={{ background: `radial-gradient(ellipse, ${spec.colors[0]}aa, ${spec.colors[1]}55 45%, transparent 72%)` }}
      />
      {/* Anneaux concentriques en perspective, en rotation */}
      {Array.from({ length: spec.rings }, (_, i) => (
        <span
          key={i}
          className="aura-ring absolute bottom-[9%] left-1/2 aspect-[2/1] -translate-x-1/2 rounded-[50%] border-2"
          style={{
            width: `${ringSize(i, spec.rings)}%`,
            borderColor: spec.colors[i % spec.colors.length],
            borderStyle: i === 1 ? "dashed" : "solid",
            boxShadow: `0 0 ${burst ? 22 : 12}px ${spec.colors[i % spec.colors.length]}99, inset 0 0 ${burst ? 18 : 10}px ${spec.colors[i % spec.colors.length]}55`,
            animationDuration: `${i % 2 ? spec.spinInner : spec.spinOuter}s`,
            animationDirection: i % 2 ? "reverse" : "normal",
            opacity: 0.95 - i * 0.22,
            ["--aura-rx" as string]: burst ? "58deg" : "64deg",
          } as CSSProperties}
        />
      ))}
      {/* Anneaux d'expansion en mode métamorphose */}
      {burst &&
        spec.colors.map((c, i) => (
          <span
            key={`burst-${i}`}
            className="aura-burst absolute bottom-[10%] left-1/2 aspect-[2/1] w-[55%] -translate-x-1/2 rounded-[50%] border-2"
            style={{ borderColor: c, animationDelay: `${i * 0.22}s`, ["--aura-rx" as string]: "60deg" } as CSSProperties}
          />
        ))}
      {/* Balayage de brillance */}
      <span className="aura-shine absolute inset-y-[18%] left-0 w-[26%]" style={{ background: `linear-gradient(100deg, transparent, ${spec.colors[1]}55, transparent)` }} />
      {/* Particules élémentaires */}
      {particles.map((p) => (
        <span
          key={p.id}
          className={cx(PARTICLE_CLASS[spec.kind], "absolute")}
          style={
            {
              left: `${p.left}%`,
              bottom: `${p.bottom}%`,
              width: p.size,
              height: p.size,
              background: p.color,
              boxShadow: `0 0 ${p.size * 1.6}px ${p.color}`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              "--aura-drift": `${p.drift}px`,
              borderRadius: p.star ? "1px" : "50%",
              clipPath: p.star ? "polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%)" : undefined,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/** Décorations de Noël des pages des créatures XMAS : guirlande lumineuse en haut et chute de neige. */
export function XmasDecor({ className }: { className?: string }) {
  const bulbs = useMemo(() => {
    const rnd = seeded(20241225);
    const colors = ["#ff4455", "#ffd166", "#5dfbe0", "#ff8f5a", "#b79bff"];
    return {
      bulbs: Array.from({ length: 16 }, (_, i) => {
        const x = (i / 15) * 96 + 2;
        const sag = Math.sin(((x % 48) / 48) * Math.PI) * 13;
        return { x, top: 3 + sag, color: colors[i % colors.length], delay: -rnd() * 2 };
      }),
      snow: Array.from({ length: 20 }, () => ({ left: rnd() * 98, size: 2.5 + rnd() * 3, duration: 3.4 + rnd() * 3.4, delay: -rnd() * 5, drift: Math.round((rnd() - 0.5) * 30) })),
    };
  }, []);
  return (
    <span aria-hidden className={cx("pointer-events-none absolute overflow-visible", className)}>
      <span className="absolute inset-x-0 top-0 h-1 rounded bg-[#14532d]" />
      {bulbs.bulbs.map((b, i) => (
        <span
          key={i}
          className="aura-particle-twinkle absolute h-[7px] w-[7px] rounded-full"
          style={{ left: `${b.x}%`, top: b.top, background: b.color, boxShadow: `0 0 9px ${b.color}`, animationDuration: `${1.4 + (i % 3) * 0.5}s`, animationDelay: `${b.delay}s` }}
        />
      ))}
      {bulbs.snow.map((f, i) => (
        <span
          key={`s${i}`}
          className="aura-particle-fall absolute rounded-full bg-white"
          style={{ left: `${f.left}%`, top: -4, width: f.size, height: f.size, boxShadow: "0 0 4px #ffffffcc", animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, ["--aura-drift" as string]: `${f.drift}px` } as CSSProperties}
        />
      ))}
    </span>
  );
}
