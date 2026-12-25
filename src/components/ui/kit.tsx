"use client";
/** Briques d'interface partagées par tous les écrans. */
import { overlay } from "../viewport";
import { useEffect, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { audio } from "@/game/audio";
import { ELEMENT, RARITY, type Element, type Rarity } from "@/game/data/core";
import { ICONS, ICON_COLS, ICON_ROWS, type IconName } from "./icons.generated";

export type { IconName };
export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(" ");
export const nf = (n: number): string => Math.floor(n).toLocaleString("fr-FR");
/** Nombre compact : 12 400 → 12,4 k. */
export const short = (n: number): string =>
  n < 10_000 ? nf(n) : n < 1_000_000 ? `${(n / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} k` : `${(n / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M`;

export function Icon({ name, size = 24, className, style }: { name: string; size?: number; className?: string; style?: CSSProperties }) {
  const i = Math.max(0, ICONS.indexOf(name as IconName));
  return (
    <span
      aria-hidden
      className={cx("icon-sheet icon pixelated", className)}
      style={{
        width: size,
        height: size,
        backgroundSize: `${ICON_COLS * size}px ${ICON_ROWS * size}px`,
        backgroundPosition: `-${(i % ICON_COLS) * size}px -${Math.floor(i / ICON_COLS) * size}px`,
        ...style,
      }}
    />
  );
}

type Tone = "gold" | "violet" | "green" | "red" | "blue" | "dark";

export function Button({ tone = "violet", size, icon, children, className, onClick, silent, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: "sm" | "lg"; icon?: string; silent?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx("btn", `btn-${tone}`, size && `btn-${size}`, className)}
      onPointerEnter={() => !rest.disabled && audio.play("hover")}
      onClick={(e) => {
        if (!silent) audio.play("click");
        onClick?.(e);
      }}
    >
      {icon && <Icon name={icon} size={size === "lg" ? 48 : 24} className={size === "lg" ? "-my-3" : undefined} />}
      {children}
    </button>
  );
}

export function Panel({ children, className, gold, style }: { children: ReactNode; className?: string; gold?: boolean; style?: CSSProperties }) {
  return (
    <section className={cx("frame relative", gold ? "frame-gold" : "frame-panel", className)} style={style}>
      {children}
    </section>
  );
}

export function Title({ children, icon, right, className }: { children: ReactNode; icon?: string; right?: ReactNode; className?: string }) {
  return (
    <header className={cx("flex items-center gap-2", className)}>
      {icon && <Icon name={icon} size={48} className="-my-2" />}
      <h2 className="pixel outlined-sm min-w-0 flex-1 truncate text-2xl font-bold text-cream">{children}</h2>
      {right}
    </header>
  );
}

export function RarityTag({ rarity, className }: { rarity: Rarity; className?: string }) {
  const r = RARITY[rarity];
  return (
    <span className={cx("pixel outlined-sm inline-flex items-center px-2 pb-0.5 text-sm font-bold uppercase tracking-wide text-white", className)} style={{ background: `linear-gradient(180deg, ${r.color}, ${r.dark})`, boxShadow: `inset 0 2px 0 ${r.light}88, 0 0 0 2px #160b30` }}>
      {r.label}
    </span>
  );
}

export function ElementTag({ element, label = true }: { element: Element; label?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-bold" style={{ color: ELEMENT[element].color }}>
      <Icon name={element} size={24} />
      {label && ELEMENT[element].label}
    </span>
  );
}

export function Stars({ value, max = 5, size = 24, className }: { value: number; max?: number; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex", className)} role="img" aria-label={`${value} étoiles sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <Icon key={i} name={i < value ? "star" : "star-off"} size={size} style={{ marginLeft: i ? -size * 0.2 : 0 }} />
      ))}
    </span>
  );
}

export function Bar({ value, max, color = "#ffc94d", height = 14, label, className }: { value: number; max: number; color?: string; height?: number; label?: ReactNode; className?: string }) {
  const k = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  return (
    <div className={cx("relative overflow-hidden", className)} style={{ height, background: "#120b28", boxShadow: "0 0 0 2px #0b0618, 0 0 0 4px #4a3d8f" }}>
      <div className="h-full transition-[width] duration-300" style={{ width: `${k * 100}%`, background: `linear-gradient(180deg, color-mix(in srgb, ${color}, white 45%) 0 30%, ${color} 30% 72%, color-mix(in srgb, ${color}, black 32%) 72%)` }} />
      {label !== undefined && <span className="outlined-sm absolute inset-0 grid place-items-center text-xs font-extrabold leading-none">{label}</span>}
    </div>
  );
}

export function Price({ icon, amount, have, className }: { icon: string; amount: number; have?: number; className?: string }) {
  const short0 = have !== undefined && have < amount;
  return (
    <span className={cx("pixel inline-flex items-center gap-1 text-lg font-bold", className)} style={short0 ? { color: "#ff9aa5" } : undefined}>
      <Icon name={icon} size={24} />
      {short(amount)}
    </span>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs, className, dense }: { value: T; onChange: (v: T) => void; tabs: readonly { key: T; label: string; icon?: string; dot?: boolean }[]; className?: string; dense?: boolean }) {
  return (
    <div role="tablist" className={cx("flex flex-wrap", dense ? "gap-0.5" : "gap-1.5", className)}>
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          type="button"
          aria-selected={value === t.key}
          onClick={() => {
            audio.play("click");
            onChange(t.key);
          }}
          className={cx("frame-sm pixel relative flex items-center gap-1.5 text-base font-bold leading-none transition", value === t.key ? "btn-violet text-white" : "frame-tab text-mist hover:text-white")}
          style={{ padding: dense ? "2px 0 5px" : "2px 6px 5px" }}
        >
          {t.icon && <Icon name={t.icon} size={24} />}
          {t.label}
          {t.dot && <Dot className="-right-4 -top-4" />}
        </button>
      ))}
    </div>
  );
}

/** Pastille « quelque chose vous attend ici ». */
export function Dot({ className }: { className?: string }) {
  return <span className={cx("a-notify absolute z-10 grid h-5 w-5 place-items-center bg-[#ff3f5e] text-xs font-black text-white shadow-[0_0_0_2px_#160b30]", className)}>!</span>;
}

export function Modal({ children, onClose, wide, label }: { children: ReactNode; onClose: () => void; wide?: boolean; label: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Rendue à la racine du document pour passer au-dessus de la navigation.
  return overlay(
    <div className="a-fade fixed inset-0 z-50 grid place-items-center bg-[#0a0520cc] p-3" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={label} className={cx("a-pop frame frame-panel relative max-h-[92cqh] w-full", wide ? "max-w-4xl" : "max-w-lg")}>
        <button type="button" aria-label="Fermer" onClick={() => { audio.play("click"); onClose(); }} className="absolute -right-1 -top-1 z-10 p-1 transition hover:scale-110">
          <Icon name="close" size={24} />
        </button>
        <div className="max-h-[calc(92cqh-40px)] overflow-y-auto p-2">{children}</div>
      </div>
    </div>,
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 p-8 text-center">
      <Icon name={icon} size={72} className="opacity-60" />
      <p className="pixel text-xl font-bold text-cream">{title}</p>
      <div className="max-w-sm text-sm text-mist">{children}</div>
    </div>
  );
}
