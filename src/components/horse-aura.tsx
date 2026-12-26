"use client";
/** Aura physique d'un cheval : anneaux au sol, particules et éclats propres à sa signature. */
import { useMemo, type CSSProperties } from "react";
import { asset } from "@/game/assets";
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

  /** Perspective du sol (constante) : légère variation propre au cheval (graine). */
  const spinRx = burst ? 74 : 75 + (spec.seed % 5);
  /** Motifs répartis sur l'anneau externe (SVG cercle 200×200), propres à l'élément. */
  const ticks = useMemo(() => {
    const base: Record<string, number> = { braises: 18, flocons: 16, petales: 16, etincelles: 18, halo: 20, brume: 0, guirlande: 0 };
    const n = (base[spec.kind] ?? 0) + (spec.seed % 4);
    const rnd = seeded(spec.seed * 57 + 11);
    return Array.from({ length: n }, (_, i) => {
      const t = (i / Math.max(1, n)) * Math.PI * 2 + (rnd() - 0.5) * 0.1;
      return {
        x: 100 + 96 * Math.cos(t),
        y: 100 + 96 * Math.sin(t),
        dx: Math.cos(t),
        dy: Math.sin(t),
        tangent: (t * 180) / Math.PI + 90,
        tDeg: (t * 180) / Math.PI,
        size: 0.85 + rnd() * 0.4,
      };
    });
  }, [spec]);

  const strength = burst ? 1 : stage === 0 ? 0.45 : stage === 1 ? 0.75 : 1;
  const ringSize = (i: number, count: number) => (burst ? 64 : 78) + i * (30 / Math.max(1, count));

  return (
    <span aria-hidden className={cx("pointer-events-none absolute overflow-visible", className)} style={{ opacity: strength }}>
      {/* Halo au sol */}
      <span
        className="aura-glow absolute bottom-[2%] left-1/2 h-[16%] w-[72%] -translate-x-1/2 rounded-[50%]"
        style={{ background: `radial-gradient(ellipse, ${spec.colors[0]}aa, ${spec.colors[1]}55 45%, transparent 72%)` }}
      />
      {/* Anneaux concentriques : cercles tournant dans le plan du sol (jamais penchés) */}
      {Array.from({ length: spec.rings }, (_, i) => (
        <span
          key={i}
          className="aura-ring absolute top-[91%] left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2"
          style={
            {
              width: `${ringSize(i, spec.rings)}%`,
              borderColor: spec.colors[i % spec.colors.length],
              borderStyle: i === 1 ? "dashed" : "solid",
              boxShadow: `0 0 ${burst ? 22 : 12}px ${spec.colors[i % spec.colors.length]}99, inset 0 0 ${burst ? 18 : 10}px ${spec.colors[i % spec.colors.length]}55`,
              animationDuration: `${i % 2 ? spec.spinInner : spec.spinOuter}s`,
              animationDirection: i % 2 ? "reverse" : "normal",
              opacity: 0.95 - i * 0.22,
              ["--aura-rx" as string]: `${spinRx}deg`,
            } as CSSProperties
          }
        />
      ))}
      {/* Motifs de l'anneau externe, propres à l'élément (ils tournent avec lui) */}
      {spec.kind !== "guirlande" && (
        <span
          className="aura-ring absolute top-[91%] left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2"
          style={
            {
              width: `${ringSize(spec.rings - 1, spec.rings)}%`,
              animationDuration: `${(spec.rings - 1) % 2 ? spec.spinInner : spec.spinOuter}s`,
              animationDirection: (spec.rings - 1) % 2 ? "reverse" : "normal",
              ["--aura-rx" as string]: `${spinRx}deg`,
            } as CSSProperties
          }
        >
          <svg viewBox="0 0 200 200" className="h-full w-full" style={{ overflow: "visible" }}>
            {spec.kind === "brume" ? (
              <>
                <ellipse cx="100" cy="100" rx="97" ry="97" fill="none" stroke={spec.colors[0]} strokeWidth="2.6" strokeDasharray="16 12" opacity="0.8" />
                <ellipse cx="100" cy="100" rx="88" ry="88" fill="none" stroke={spec.colors[0]} strokeWidth="2" strokeDasharray="8 14" strokeDashoffset="18" opacity="0.55" />
              </>
            ) : (
              ticks.map((tk, i) => {
                const s = tk.size;
                if (spec.kind === "halo") {
                  return <line key={i} x1={tk.x} y1={tk.y} x2={tk.x + tk.dx * 11 * s} y2={tk.y + tk.dy * 11 * s} stroke={spec.colors[1]} strokeWidth="2.6" strokeLinecap="round" opacity="0.9" />;
                }
                if (spec.kind === "etincelles") {
                  const a = (-25 * Math.PI) / 180;
                  const ex = tk.dx * Math.cos(a) - tk.dy * Math.sin(a);
                  const ey = tk.dx * Math.sin(a) + tk.dy * Math.cos(a);
                  return <line key={i} x1={tk.x} y1={tk.y} x2={tk.x + ex * 9 * s} y2={tk.y + ey * 9 * s} stroke={spec.colors[1]} strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />;
                }
                if (spec.kind === "braises") {
                  const tip = `${tk.x + tk.dx * 10 * s},${tk.y + tk.dy * 10 * s}`;
                  const b1 = `${tk.x - tk.dy * 4.4 * s},${tk.y + tk.dx * 4.4 * s}`;
                  const b2 = `${tk.x + tk.dy * 4.4 * s},${tk.y - tk.dx * 4.4 * s}`;
                  return <polygon key={i} points={`${tip} ${b1} ${b2}`} fill={spec.colors[1]} opacity="0.92" />;
                }
                if (spec.kind === "flocons") {
                  const pts = Array.from({ length: 8 }, (_, k) => {
                    const ang = ((tk.tDeg + k * 45) * Math.PI) / 180;
                    const r = (k % 2 === 0 ? 6.5 : 2.6) * s;
                    return `${tk.x + r * Math.cos(ang)},${tk.y + r * Math.sin(ang)}`;
                  }).join(" ");
                  return <polygon key={i} points={pts} fill={spec.colors[1]} opacity="0.92" />;
                }
                return <ellipse key={i} cx={tk.x} cy={tk.y} rx={5.4 * s} ry={2.5 * s} fill={spec.colors[1]} opacity="0.92" transform={`rotate(${tk.tangent} ${tk.x} ${tk.y})`} />;
              })
            )}
          </svg>
        </span>
      )}
      {/* Anneaux d'expansion en mode métamorphose */}
      {burst &&
        spec.colors.map((c, i) => (
          <span
            key={`burst-${i}`}
            className="aura-burst absolute top-[91%] left-1/2 aspect-[2/1] w-[55%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2"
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

/** Décorations de Noël des pages des créatures XMAS : guirlande lumineuse en haut et chute de neige.
 *  Avec `art`, la guirlande pixel-art de l'éleveur (fil + ampoules dont les couleurs tournent) remplace les boules CSS. */
export function XmasDecor({ className, art = false }: { className?: string; art?: boolean }) {
  const bulbs = useMemo(() => {
    const rnd = seeded(20241225);
    const colors = ["#ff4455", "#ffd166", "#5dfbe0", "#ff8f5a", "#b79bff"];
    return {
      bulbs: Array.from({ length: 16 }, (_, i) => {
        const x = (i / 15) * 96 + 2;
        const sag = Math.sin(((x % 48) / 48) * Math.PI) * 17;
        return { x, top: 5 + sag, color: colors[i % colors.length], delay: -rnd() * 2 };
      }),
      snow: Array.from({ length: 20 }, () => ({ left: rnd() * 98, size: 2.5 + rnd() * 3, duration: 3.4 + rnd() * 3.4, delay: -rnd() * 5, drift: Math.round((rnd() - 0.5) * 30) })),
    };
  }, []);
  return (
    <span aria-hidden className={cx("pointer-events-none absolute overflow-visible", className)}>
      {art && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/decor/guirlande-fil.png")} alt="" draggable={false} className="absolute inset-x-0 top-0 h-auto w-full select-none" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/decor/guirlande-ampoules.png")} alt="" draggable={false} className="garland-bulbs absolute inset-x-0 top-0 h-auto w-full select-none" />
        </>
      )}
      {!art && bulbs.bulbs.map((b, i) => (
        <span key={i}>
          <span className="absolute w-px bg-[#1d5c3388]" style={{ left: `calc(${b.x}% + 3px)`, top: 0, height: b.top }} />
          <span
            className="aura-particle-twinkle absolute h-[8px] w-[8px] rounded-full"
            style={{ left: `${b.x}%`, top: b.top, background: b.color, boxShadow: `0 0 9px ${b.color}`, animationDuration: `${1.4 + (i % 3) * 0.5}s`, animationDelay: `${b.delay}s` }}
          />
        </span>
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
