"use client";
/**
 * Panel administrateur (accès restreint) : monnaies, écurie, création et
 * catalogue de chevaux. Chaque action repasse par le code administrateur
 * et est sauvegardée automatiquement dans la partie locale.
 */
import { useMemo, useState, type ReactNode } from "react";
import { audio } from "@/game/audio";
import { verifyAdminCode } from "@/game/admin-auth";
import { ELEMENTS, RARITIES, RARITY, ROLES, STAT_KEYS, STAT_LABEL, type Element, type Rarity, type Role, type Stats } from "@/game/data/core";
import { HORSES, builtinHorseDef, type HorseDef } from "@/game/data/horses";
import { horseStats, levelCap, type OwnedHorse } from "@/game/logic/progression";
import { useGame } from "@/game/store";
import { HorseAura } from "./horse-aura";
import { HorseName } from "./horse-name";
import { StatList } from "./horse-parts";
import { Portrait, Sprite } from "./sprites";
import { Button, ElementTag, Icon, Modal, RarityTag, Tabs, Title, cx, nf } from "./ui/kit";

const field = "frame-sm frame-slot min-w-0 w-full bg-transparent px-2 py-1 text-base text-cream outline-none placeholder:text-[#7a6db0]";
const toInt = (v: string, fallback = 0): number => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
};
const toFloat = (v: string, fallback = 1): number => {
  const n = parseFloat(v.replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
};

/* ------------------------------------------------------------ Champs */
function NumField({ label, value, onChange, min, max, step = 1 }: { label: string; value: string; onChange: (v: string) => void; min?: number; max?: number; step?: number }) {
  return (
    <label className="grid gap-0.5">
      <span className="text-xs text-mist">{label}</span>
      <input type="number" inputMode="decimal" className={field} value={value} min={min} max={max} step={step} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function TextField({ label, value, onChange, maxLength, placeholder }: { label: string; value: string; onChange: (v: string) => void; maxLength?: number; placeholder?: string }) {
  return (
    <label className="grid gap-0.5">
      <span className="text-xs text-mist">{label}</span>
      <input className={field} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function SelectField<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly { value: T; label: string }[] }) {
  return (
    <label className="grid gap-0.5">
      <span className="text-xs text-mist">{label}</span>
      <select className={field} style={{ colorScheme: "dark" }} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-cream">
      <input type="checkbox" className="h-5 w-5 accent-[#ffc94d]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="pixel flex items-center gap-1.5 text-lg font-bold text-gold">
        <Icon name={icon} size={24} />
        {title}
      </h3>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------ Porte d'accès */
function AdminGate({ onClose, onOk }: { onClose: () => void; onOk: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [denied, setDenied] = useState(0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyAdminCode(code)) {
      audio.play("epic");
      onOk(code.trim());
    } else {
      audio.play("error");
      setDenied((n) => n + 1);
    }
  };
  return (
    <Modal onClose={onClose} label="Accès restreint">
      <Title icon="lock">Accès restreint</Title>
      <form key={denied} className={cx("mt-4 grid gap-3", denied > 0 && "a-shake")} onSubmit={submit}>
        <p className="text-sm text-mist">Cette zone est réservée à l&apos;administrateur du jeu. Saisissez le code d&apos;accès pour ouvrir le panel.</p>
        <label className="grid gap-1" htmlFor="admin-code">
          <span className="text-sm text-mist">Code administrateur</span>
          <input
            id="admin-code"
            type="password"
            autoComplete="off"
            autoFocus
            inputMode="numeric"
            className={field}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="••••••••"
          />
        </label>
        {denied > 0 && (
          <p className="pixel text-center text-xl font-bold text-[#ff7d8f]" role="alert">
            Accès refusé
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button tone="dark" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" tone="gold" icon="lock" disabled={!code.trim()}>
            Entrer
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------ Monnaies */
function CurrencyRow({ code, currency, icon, label }: { code: string; currency: "coins" | "gems" | "tokens"; icon: string; label: string }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const [amount, setAmount] = useState("1000");
  const value = toInt(amount, 0);
  const done = (text: string) => {
    audio.play("coin");
    toast(text, "success");
  };
  return (
    <div className="frame-sm frame-slot grid gap-2 p-2">
      <div className="flex items-center gap-2">
        <Icon name={icon} size={32} />
        <span className="flex-1 text-sm text-mist">{label}</span>
        <b className="pixel text-xl text-gold">{nf(p[currency])}</b>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="number" min={0} inputMode="numeric" className={cx(field, "!w-28")} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={`Montant de ${label}`} />
        {[100, 1000, 10000, 100000].map((n) => (
          <Button key={n} size="sm" tone="dark" onClick={() => setAmount(String(n))}>
            {nf(n)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button tone="green" size="sm" disabled={value <= 0} onClick={() => void act("adminAddCurrency", { code, currency, delta: value }).then((r) => r && done(`${label} : +${nf(value)}`))}>
          + Ajouter
        </Button>
        <Button tone="red" size="sm" disabled={value <= 0} onClick={() => void act("adminAddCurrency", { code, currency, delta: -value }).then((r) => r && done(`${label} : −${nf(value)}`))}>
          − Retirer
        </Button>
        <Button tone="gold" size="sm" disabled={value < 0} onClick={() => void act("adminSetCurrency", { code, currency, amount: value }).then((r) => r && done(`${label} portée à ${nf(value)}`))}>
          Définir la quantité
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------- Événement XMAS DAYS */
function XmasTicketRow({ code }: { code: string }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const [amount, setAmount] = useState("100");
  const value = toInt(amount, 0);
  const done = (text: string) => {
    audio.play("coin");
    toast(text, "success");
  };
  return (
    <div className="frame-sm frame-slot grid gap-2 p-2">
      <div className="flex items-center gap-2">
        <Icon name="gift" size={32} />
        <span className="flex-1 text-sm text-mist">Tickets cadeaux</span>
        <b className="pixel text-xl text-gold">{nf(p.xmasTickets)}</b>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="number" min={0} inputMode="numeric" className={cx(field, "!w-28")} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Montant de tickets cadeaux" />
        {[10, 50, 100, 500].map((n) => (
          <Button key={n} size="sm" tone="dark" onClick={() => setAmount(String(n))}>
            {nf(n)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button tone="green" size="sm" disabled={value <= 0} onClick={() => void act("adminAddXmasTickets", { code, delta: value }).then((r) => r && done(`Tickets cadeaux : +${nf(value)}`))}>
          + Ajouter
        </Button>
        <Button tone="red" size="sm" disabled={value <= 0} onClick={() => void act("adminAddXmasTickets", { code, delta: -value }).then((r) => r && done(`Tickets cadeaux : −${nf(value)}`))}>
          − Retirer
        </Button>
        <Button tone="gold" size="sm" disabled={value < 0} onClick={() => void act("adminSetXmasTickets", { code, amount: value }).then((r) => r && done(`Tickets cadeaux portés à ${nf(value)}`))}>
          Définir la quantité
        </Button>
      </div>
    </div>
  );
}

function XmasDaysSection({ code }: { code: string }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const modes = [
    { mode: "auto", label: "Automatique" },
    { mode: "on", label: "Activé" },
    { mode: "off", label: "Désactivé" },
  ] as const;
  return (
    <div className="frame-sm frame-gold grid gap-2 p-3">
      <div className="flex items-center gap-2">
        <Icon name="gift" size={32} />
        <b className="pixel flex-1 text-lg leading-tight text-gold">Événement XMAS DAYS</b>
        <span className={cx("pixel text-sm", p.xmasActive ? "text-[#8df08f]" : "text-mist")}>{p.xmasActive ? "ACTIF" : "INACTIF"}</span>
      </div>
      <p className="text-xs text-mist">Automatique du 20 décembre au 5 janvier inclus. Le forçage ci-dessous est prioritaire et conservé après rechargement.</p>
      <div className="flex flex-wrap gap-1.5">
        {modes.map(({ mode, label }) => (
          <Button
            key={mode}
            size="sm"
            tone={p.xmasOverride === mode ? "gold" : "dark"}
            onClick={() =>
              void act("adminSetXmasOverride", { code, mode }).then((r) => {
                if (r) {
                  audio.play("click");
                  const now = new Date();
                  const inWindow = (now.getMonth() === 11 && now.getDate() >= 20) || (now.getMonth() === 0 && now.getDate() <= 5);
                  const active = mode === "on" || (mode === "auto" && inWindow);
                  toast(`XMAS DAYS : ${label.toLowerCase()} — événement ${active ? "actif" : "inactif"}`, "success");
                }
              })
            }
          >
            {label}
          </Button>
        ))}
      </div>
      {p.xmasActive ? (
        <XmasTicketRow code={code} />
      ) : (
        <p className="text-xs text-mist">Activez l’événement pour modifier les tickets cadeaux.</p>
      )}
    </div>
  );
}

function CurrenciesTab({ code }: { code: string }) {
  return (
    <div className="grid gap-3">
      <XmasDaysSection code={code} />
      <CurrencyRow code={code} currency="coins" icon="coin" label="Pièces" />
      <CurrencyRow code={code} currency="gems" icon="gem" label="Diamants (gemmes)" />
      <CurrencyRow code={code} currency="tokens" icon="token" label="Jetons" />
      <p className="text-xs text-mist">Chaque modification est enregistrée automatiquement dans la sauvegarde locale et conservée après rechargement.</p>
    </div>
  );
}

/* ------------------------------------------------------------ Écurie (possédés) */
function OwnedEditor({ code, owned, onRemoved }: { code: string; owned: OwnedHorse; onRemoved: () => void }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const def = HORSES.find((h) => h.key === owned.key);
  const [level, setLevel] = useState(String(owned.level));
  const [xp, setXp] = useState(String(owned.xp));
  const [stage, setStage] = useState(String(owned.stage));
  const [stars, setStars] = useState(String(owned.stars));
  const [copies, setCopies] = useState(String(owned.copies));
  const [skillLevel, setSkillLevel] = useState(String(owned.skillLevel));
  const [passiveLevel, setPassiveLevel] = useState(String(owned.passiveLevel));
  const [bonus, setBonus] = useState<Record<keyof Stats, string>>({
    hp: String(owned.bonus?.hp ?? 0),
    atk: String(owned.bonus?.atk ?? 0),
    def: String(owned.bonus?.def ?? 0),
    spd: String(owned.bonus?.spd ?? 0),
    crit: String(owned.bonus?.crit ?? 0),
  });
  const [armed, setArmed] = useState(false);

  const draft: OwnedHorse = {
    ...owned,
    level: Math.max(1, toInt(level, 1)),
    xp: Math.max(0, toInt(xp, 0)),
    stage: Math.min(2, Math.max(0, toInt(stage, 0))),
    stars: Math.min(5, Math.max(0, toInt(stars, 0))),
    copies: Math.max(0, toInt(copies, 0)),
    skillLevel: Math.max(1, toInt(skillLevel, 1)),
    passiveLevel: Math.max(1, toInt(passiveLevel, 1)),
    bonus: { hp: toInt(bonus.hp), atk: toInt(bonus.atk), def: toInt(bonus.def), spd: toInt(bonus.spd), crit: toInt(bonus.crit) },
  };

  const apply = () =>
    void act("adminEditOwned", {
      code,
      horse: owned.key,
      patch: {
        level: draft.level,
        xp: draft.xp,
        stage: draft.stage,
        stars: draft.stars,
        copies: draft.copies,
        skillLevel: draft.skillLevel,
        passiveLevel: draft.passiveLevel,
        bonus: draft.bonus,
      },
    }).then((r) => r && (audio.play("confirm"), toast("Cheval mis à jour et sauvegardé.", "success")));

  if (!def) return null;
  return (
    <div className="grid gap-3">
      <div className="frame-sm frame-slot relative flex items-center gap-3 overflow-hidden p-2">
        <div className="relative shrink-0">
          <HorseAura def={def} stage={owned.stage} className="inset-0" />
          <Portrait id={owned.key} stage={owned.stage} size={72} className="relative block" />
        </div>
        <div className="min-w-0 leading-tight">
          <HorseName def={def} className="pixel text-2xl font-bold" style={{ color: RARITY[def.rarity].light }} />
          <p className="text-xs text-mist">
            {def.forms[owned.stage]} · Niv. {owned.level} · {def.lore.slice(0, 60)}…
          </p>
        </div>
        <span className="ml-auto shrink-0">
          <RarityTag rarity={def.rarity} />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <NumField label="Niveau" value={level} min={1} max={60} onChange={setLevel} />
        <NumField label="Expérience (XP)" value={xp} min={0} onChange={setXp} />
        <NumField label="Stade d'évolution (0-2)" value={stage} min={0} max={2} onChange={setStage} />
        <NumField label="Étoiles (0-5)" value={stars} min={0} max={5} onChange={setStars} />
        <NumField label="Doublons (fusion)" value={copies} min={0} onChange={setCopies} />
        <NumField label="Plafond de niveau" value={String(levelCap(draft.stage))} onChange={() => undefined} />
        <NumField label="Niveau de compétence" value={skillLevel} min={1} max={10} onChange={setSkillLevel} />
        <NumField label="Niveau du passif" value={passiveLevel} min={1} max={10} onChange={setPassiveLevel} />
      </div>
      <Section title="Bonus de statistiques (ajout plat, durable)" icon="upgrade">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STAT_KEYS.map((k) => (
            <NumField key={k} label={`${STAT_LABEL[k]} ${k === "crit" ? "(pts %)" : ""}`} value={bonus[k]} onChange={(v) => setBonus((b) => ({ ...b, [k]: v }))} />
          ))}
        </div>
      </Section>
      <Section title="Aperçu des statistiques résultantes" icon="sword">
        <div className="frame-sm frame-slot p-2">
          <StatList stats={horseStats(draft, p.gear)} compact />
        </div>
      </Section>
      <div className="flex flex-wrap gap-2">
        <Button tone="gold" onClick={apply}>
          Appliquer les modifications
        </Button>
        <Button tone="blue" onClick={() => void act("adminAddXp", { code, horse: owned.key, amount: 1000 }).then((r) => r && (audio.play("levelup"), toast("Expérience ajoutée.", "success")))}>
          +1 000 XP
        </Button>
        <Button tone="blue" onClick={() => void act("adminAddXp", { code, horse: owned.key, amount: 10000 }).then((r) => r && (audio.play("levelup"), toast("Expérience ajoutée.", "success")))}>
          +10 000 XP
        </Button>
        <Button
          tone="red"
          onClick={() => {
            if (!armed) {
              setArmed(true);
              return;
            }
            void act("adminRemoveOwned", { code, horse: owned.key }).then((r) => r && onRemoved());
          }}
        >
          {armed ? "Confirmer le retrait de l'écurie ?" : "Retirer de l'écurie"}
        </Button>
      </div>
      <p className="text-xs text-mist">
        Le niveau est limité par le stade d&apos;évolution (stade 0 : niv. 20, stade 1 : niv. 40, stade 2 : niv. 60). L&apos;XP ne dépasse jamais le seuil du niveau suivant.
      </p>
    </div>
  );
}

function StableTab({ code, selected, onSelect }: { code: string; selected: string; onSelect: (k: string) => void }) {
  const p = useGame((s) => s.player)!;
  const owned = p.horses.find((h) => h.key === selected) ?? p.horses[0];
  return (
    <div className="grid gap-3">
      <label className="grid gap-0.5">
        <span className="text-xs text-mist">Cheval possédé</span>
        <select className={field} style={{ colorScheme: "dark" }} value={owned.key} onChange={(e) => onSelect(e.target.value)}>
          {p.horses.map((h) => {
            const d = HORSES.find((x) => x.key === h.key);
            return (
              <option key={h.key} value={h.key}>
                {d?.name ?? h.key} — niv. {h.level} ({RARITY[d?.rarity ?? "commun"].label})
              </option>
            );
          })}
        </select>
      </label>
      <OwnedEditor key={owned.key} code={code} owned={owned} onRemoved={() => onSelect(p.horses.find((h) => h.key !== owned.key)?.key ?? owned.key)} />
    </div>
  );
}

/* ------------------------------------------------------------ Création */
const builtinTemplates = (): HorseDef[] => {
  const seen = new Set<string>();
  const out: HorseDef[] = [];
  for (const h of HORSES) {
    const b = builtinHorseDef(h.key);
    if (b && !seen.has(b.key)) {
      seen.add(b.key);
      out.push(b);
    }
  }
  return out;
};

function CreateTab({ code, onCreated }: { code: string; onCreated: (key: string) => void }) {
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const templates = useMemo(() => builtinTemplates(), []);
  const [name, setName] = useState("");
  const [breed, setBreed] = useState("");
  const [rarity, setRarity] = useState<Rarity>("legendaire");
  const [element, setElement] = useState<Element>("givre");
  const [role, setRole] = useState<Role>("soutien");
  const [spriteKey, setSpriteKey] = useState("frimas");
  const [winged, setWinged] = useState(false);
  const [xmas, setXmas] = useState(false);
  const [forms, setForms] = useState<string[]>(["Étoile montante", "Champion couronné", "Légende éternelle"]);
  const [lore, setLore] = useState("");
  const [skillName, setSkillName] = useState("");
  const [passiveName, setPassiveName] = useState("");
  const [tuning, setTuning] = useState<Record<keyof Stats, string>>({ hp: "1", atk: "1", def: "1", spd: "1", crit: "1" });
  const [stage, setStage] = useState("0");
  const [level, setLevel] = useState("1");

  const template = templates.find((t) => t.key === spriteKey) ?? templates[0];
  const pickTemplate = (key: string) => {
    setSpriteKey(key);
    const t = templates.find((x) => x.key === key);
    if (t) {
      setSkillName(t.skill.name);
      setPassiveName(t.passive.name);
      setWinged(Boolean(t.winged));
      setTuning({ hp: String(t.tuning.hp ?? 1), atk: String(t.tuning.atk ?? 1), def: String(t.tuning.def ?? 1), spd: String(t.tuning.spd ?? 1), crit: String(t.tuning.crit ?? 1) });
    }
  };
  const previewDef: HorseDef = { ...template, name: name.trim() || "Nouveau cheval", nameTheme: xmas ? "xmas" : undefined };

  const create = () =>
    void act<{ key: string }>("adminCreateHorse", {
      code,
      name: name.trim(),
      breed: breed.trim() || undefined,
      rarity,
      element,
      role,
      spriteKey,
      winged,
      nameThemeXmas: xmas,
      forms: forms.map((f) => f.trim()).filter(Boolean),
      lore: lore.trim() || undefined,
      skillName: skillName.trim() || undefined,
      passiveName: passiveName.trim() || undefined,
      tuning: { hp: toFloat(tuning.hp), atk: toFloat(tuning.atk), def: toFloat(tuning.def), spd: toFloat(tuning.spd), crit: toFloat(tuning.crit) },
      level: Math.max(1, toInt(level, 1)),
      stage: Math.min(2, Math.max(0, toInt(stage, 0))),
    }).then((r) => {
      if (r?.key) {
        audio.play("epic");
        toast("Cheval créé et ajouté à l'écurie !", "success");
        onCreated(r.key);
      }
    });

  return (
    <div className="grid gap-3">
      <div className="frame-sm frame-slot relative grid place-items-center gap-1 overflow-hidden p-2 text-center">
        <HorseAura def={previewDef} stage={2} burst className="inset-0" />
        <Sprite id={template.key} stage={2} scale={0.9} className="relative mx-auto block !h-auto" />
        <HorseName def={previewDef} className="pixel relative text-2xl font-bold" style={{ color: RARITY[rarity].light }} />
        <span className="relative text-xs text-mist">
          <ElementTag element={element} />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TextField label="Nom du cheval" value={name} maxLength={24} onChange={setName} placeholder="Ex. Tempête" />
        <TextField label="Race" value={breed} maxLength={32} onChange={setBreed} placeholder="Ex. Frison, Percheron…" />
        <SelectField label="Rareté" value={rarity} onChange={setRarity} options={RARITIES.map((r) => ({ value: r, label: RARITY[r].label }))} />
        <SelectField label="Élément" value={element} onChange={setElement} options={ELEMENTS.map((e) => ({ value: e, label: ELEMENTS.includes(e) ? e[0].toUpperCase() + e.slice(1) : e }))} />
        <SelectField label="Rôle" value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: r[0].toUpperCase() + r.slice(1) }))} />
        <NumField label="Niveau initial" value={level} min={1} max={60} onChange={setLevel} />
        <NumField label="Stade d'évolution initial (0-2)" value={stage} min={0} max={2} onChange={setStage} />
        <TextField label="Nom de la compétence" value={skillName} maxLength={32} onChange={setSkillName} placeholder={template.skill.name} />
        <TextField label="Nom du passif" value={passiveName} maxLength={32} onChange={setPassiveName} placeholder={template.passive.name} />
      </div>
      <Section title="Apparence (modèle graphique)" icon="horseshoe">
        <div className="grid max-h-44 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6">
          {templates.map((t) => (
            <button key={t.key} type="button" onClick={() => pickTemplate(t.key)} className={cx("frame-sm relative grid place-items-center p-1 transition hover:brightness-125", spriteKey === t.key ? "frame-gold" : "frame-slot")} aria-pressed={spriteKey === t.key} title={t.name}>
              <Sprite id={t.key} scale={0.42} className="!h-auto max-w-full" />
              <span className="pixel block w-full truncate text-center text-xs leading-tight text-cream">{t.name}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-4">
          <CheckField label="Ailé" checked={winged} onChange={setWinged} />
          <CheckField label="Thème festif XMAS (nom blanc/rouge animé)" checked={xmas} onChange={setXmas} />
        </div>
      </Section>
      <Section title="Formes d'évolution" icon="upgrade">
        <div className="grid gap-2 sm:grid-cols-3">
          {forms.map((f, i) => (
            <TextField key={i} label={`Forme ${i + 1}`} value={f} maxLength={40} onChange={(v) => setForms(forms.map((x, j) => (j === i ? v : x)))} />
          ))}
        </div>
      </Section>
      <Section title="Multiplicateurs de statistiques de base" icon="sword">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STAT_KEYS.map((k) => (
            <NumField key={k} label={STAT_LABEL[k]} value={tuning[k]} step={0.05} onChange={(v) => setTuning((t) => ({ ...t, [k]: v }))} />
          ))}
        </div>
      </Section>
      <label className="grid gap-0.5">
        <span className="text-xs text-mist">Histoire (lore)</span>
        <textarea className={field} rows={3} maxLength={400} value={lore} onChange={(e) => setLore(e.target.value)} placeholder="L'histoire de ce cheval…" />
      </label>
      <Button tone="gold" size="lg" disabled={!name.trim()} onClick={create}>
        Créer le cheval et l&apos;ajouter à l&apos;écurie
      </Button>
      <p className="text-xs text-mist">Le nouveau cheval est immédiatement jouable : collection, équipe, combats, entraînement et évolutions — comme les autres chevaux du jeu.</p>
    </div>
  );
}

/* ------------------------------------------------------------ Catalogue */
function CatalogueEditor({ code, def, onDeleted }: { code: string; def: HorseDef; onDeleted: () => void }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const templates = useMemo(() => builtinTemplates(), []);
  const [name, setName] = useState(def.name);
  const [breed, setBreed] = useState(def.breed ?? "");
  const [rarity, setRarity] = useState<Rarity>(def.rarity);
  const [element, setElement] = useState<Element>(def.element);
  const [role, setRole] = useState<Role>(def.role);
  const [spriteKey, setSpriteKey] = useState(def.spriteKey ?? def.key);
  const [winged, setWinged] = useState(Boolean(def.winged));
  const [xmas, setXmas] = useState(def.nameTheme === "xmas");
  const [enabled, setEnabled] = useState(!p.disabledHorses.includes(def.key));
  const [forms, setForms] = useState<string[]>([...def.forms]);
  const [lore, setLore] = useState(def.lore);
  const [tuning, setTuning] = useState<Record<keyof Stats, string>>({
    hp: String(def.tuning.hp ?? 1),
    atk: String(def.tuning.atk ?? 1),
    def: String(def.tuning.def ?? 1),
    spd: String(def.tuning.spd ?? 1),
    crit: String(def.tuning.crit ?? 1),
  });
  const [armedDel, setArmedDel] = useState(false);
  const owned = p.horses.some((h) => h.key === def.key);
  const isCustomOnly = !builtinHorseDef(def.key);
  const isOverridden = Boolean(builtinHorseDef(def.key)) && p.customHorses.some((d) => d.key === def.key);

  const save = async () => {
    const r = await act("adminUpdateHorseDef", {
      code,
      horse: def.key,
      patch: {
        name: name.trim(),
        breed: breed.trim() ? breed.trim() : null,
        rarity,
        element,
        role,
        spriteKey,
        winged,
        nameThemeXmas: xmas,
        forms: forms.map((f) => f.trim()),
        lore: lore.trim(),
        tuning: { hp: toFloat(tuning.hp), atk: toFloat(tuning.atk), def: toFloat(tuning.def), spd: toFloat(tuning.spd), crit: toFloat(tuning.crit) },
      },
    });
    if (!r) return;
    if (enabled === p.disabledHorses.includes(def.key)) {
      await act("adminSetHorseEnabled", { code, horse: def.key, enabled });
    }
    audio.play("confirm");
    toast("Modifications enregistrées et sauvegardées.", "success");
  };

  return (
    <div className="grid gap-3">
      <div className="frame-sm frame-slot flex items-center gap-3 p-2">
        <Portrait id={def.key} size={64} className="block shrink-0" />
        <div className="min-w-0 leading-tight">
          <HorseName def={{ ...def, name: name.trim() || def.name, nameTheme: xmas ? "xmas" : undefined }} className="pixel text-2xl font-bold" style={{ color: RARITY[rarity].light }} />
          <p className="text-xs text-mist">
            {RARITY[rarity].label} · {element} · {role}
            {isCustomOnly ? " · créé dans le panel" : isOverridden ? " · modifié dans le panel" : " · cheval d'origine"}
            {owned ? "" : " · pas encore dans l'écurie"}
          </p>
        </div>
        <span className="ml-auto shrink-0">
          <RarityTag rarity={rarity} />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TextField label="Nom" value={name} maxLength={24} onChange={setName} />
        <TextField label="Race" value={breed} maxLength={32} onChange={setBreed} placeholder="Race du cheval" />
        <SelectField label="Rareté" value={rarity} onChange={setRarity} options={RARITIES.map((r) => ({ value: r, label: RARITY[r].label }))} />
        <SelectField label="Élément" value={element} onChange={setElement} options={ELEMENTS.map((e) => ({ value: e, label: e[0].toUpperCase() + e.slice(1) }))} />
        <SelectField label="Rôle" value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: r[0].toUpperCase() + r.slice(1) }))} />
        <SelectField
          label="Apparence"
          value={spriteKey}
          onChange={setSpriteKey}
          options={templates.map((t) => ({ value: t.key, label: t.name }))}
        />
      </div>
      <div className="flex flex-wrap gap-4">
        <CheckField label="Ailé" checked={winged} onChange={setWinged} />
        <CheckField label="Thème festif XMAS" checked={xmas} onChange={setXmas} />
        <CheckField label="Visible dans le jeu (collection & invocation)" checked={enabled} onChange={setEnabled} />
      </div>
      <Section title="Formes d'évolution" icon="upgrade">
        <div className="grid gap-2 sm:grid-cols-3">
          {forms.map((f, i) => (
            <TextField key={i} label={`Forme ${i + 1}`} value={f} maxLength={40} onChange={(v) => setForms(forms.map((x, j) => (j === i ? v : x)))} />
          ))}
        </div>
      </Section>
      <Section title="Multiplicateurs de statistiques" icon="sword">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STAT_KEYS.map((k) => (
            <NumField key={k} label={STAT_LABEL[k]} value={tuning[k]} step={0.05} onChange={(v) => setTuning((t) => ({ ...t, [k]: v }))} />
          ))}
        </div>
      </Section>
      <label className="grid gap-0.5">
        <span className="text-xs text-mist">Histoire (lore)</span>
        <textarea className={field} rows={3} maxLength={400} value={lore} onChange={(e) => setLore(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button tone="gold" disabled={!name.trim()} onClick={() => void save()}>
          Enregistrer les modifications
        </Button>
        <Button tone="green" onClick={() => void act("adminGrantHorse", { code, horse: def.key }).then((r) => r && (audio.play("epic"), toast(owned ? "Doublon ajouté." : "Cheval ajouté à l'écurie !", "success"), setEnabled(true)))}>
          {owned ? "Ajouter un doublon" : "Ajouter à mon écurie"}
        </Button>
        {isOverridden && (
          <Button tone="blue" onClick={() => void act("adminResetHorseDef", { code, horse: def.key }).then((r) => r && toast("Cheval restauré à son état d'origine.", "success"))}>
            Restaurer l&apos;original
          </Button>
        )}
        {isCustomOnly && (
          <Button
            tone="red"
            onClick={() => {
              if (!armedDel) {
                setArmedDel(true);
                return;
              }
              void act("adminDeleteCustomHorse", { code, horse: def.key }).then((r) => r && onDeleted());
            }}
          >
            {armedDel ? "Confirmer la suppression définitive ?" : "Supprimer ce cheval"}
          </Button>
        )}
      </div>
      <p className="text-xs text-mist">Modifier un cheval d&apos;origine crée une version personnalisée conservée dans la sauvegarde ; « Restaurer l&apos;original » annule ces changements.</p>
    </div>
  );
}

function CatalogueTab({ code, selected, onSelect }: { code: string; selected: string; onSelect: (k: string) => void }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const [search, setSearch] = useState("");
  const specials = HORSES.filter((h) => h.key === "christophe" || h.key === "reindeer");
  const list = HORSES.filter((h) => h.name.toLowerCase().includes(search.trim().toLowerCase()));
  const def = HORSES.find((h) => h.key === selected) ?? HORSES[0];
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {specials.map((sp) => {
          const ownedSp = p.horses.some((o) => o.key === sp.key);
          const sub = sp.key === "reindeer" ? "Renne exclusif · XMAS · Feu · Guide Écarlate du Grand Hiver" : "Cheval spécial · XMAS · Givre · Esprit du Grand Hiver Festif";
          return (
            <div key={sp.key} className="frame-sm frame-gold relative flex flex-wrap items-center gap-3 overflow-hidden p-2">
              <HorseAura def={sp} stage={2} className="inset-0" />
              <span className="relative shrink-0">
                <Portrait id={sp.key} stage={2} size={64} className="block" />
              </span>
              <span className="relative min-w-0 flex-1 leading-tight">
                <HorseName def={sp} className="pixel block text-2xl font-bold" />
                <span className="block text-xs text-mist">{sub}</span>
              </span>
              <span className="relative flex shrink-0 gap-2">
                <Button size="sm" tone="dark" onClick={() => onSelect(sp.key)}>
                  Personnaliser
                </Button>
                <Button size="sm" tone="gold" onClick={() => void act("adminGrantHorse", { code, horse: sp.key }).then((r) => r && audio.play("epic"))}>
                  {ownedSp ? "Doublon +1" : "Ajouter à l'écurie"}
                </Button>
              </span>
            </div>
          );
        })}
      </div>
      <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
        <div className="grid content-start gap-2">
          <TextField label="Rechercher un cheval" value={search} onChange={setSearch} placeholder="Nom…" />
          <div className="grid max-h-80 content-start gap-1.5 overflow-y-auto pr-1">
            {list.map((h) => {
              const disabled = p.disabledHorses.includes(h.key);
              const owned = p.horses.some((o) => o.key === h.key);
              return (
                <button key={h.key} type="button" onClick={() => onSelect(h.key)} className={cx("frame-sm flex items-center gap-2 p-1 text-left transition hover:brightness-125", selected === h.key ? "btn-violet" : "frame-tab")} aria-pressed={selected === h.key}>
                  <Portrait id={h.key} size={40} className={cx("block shrink-0", disabled && "brightness-50 grayscale")} />
                  <span className="min-w-0 flex-1 leading-tight">
                    <HorseName def={h} className="pixel block truncate text-base" style={{ color: RARITY[h.rarity].light }} />
                    <span className="block truncate text-[11px] text-mist">
                      {RARITY[h.rarity].label} · {h.element}
                      {owned ? " · dans l'écurie" : ""}
                      {disabled ? " · masqué" : ""}
                      {!builtinHorseDef(h.key) ? " · créé ici" : ""}
                    </span>
                  </span>
                </button>
              );
            })}
            {!list.length && <p className="p-2 text-sm text-mist">Aucun cheval ne correspond à cette recherche.</p>}
          </div>
        </div>
        <CatalogueEditor key={def.key} code={code} def={def} onDeleted={() => onSelect("christophe")} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Panel */
type AdminTab = "monnaies" | "ecurie" | "creation" | "catalogue";

export function AdminAccess({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  if (!code) return <AdminGate onClose={onClose} onOk={setCode} />;
  return <AdminPanel code={code} onClose={onClose} />;
}

function AdminPanel({ code, onClose }: { code: string; onClose: () => void }) {
  const p = useGame((s) => s.player)!;
  const [tab, setTab] = useState<AdminTab>("monnaies");
  const [ownedSel, setOwnedSel] = useState(p.horses[0]?.key ?? "");
  const [catalogueSel, setCatalogueSel] = useState("christophe");
  return (
    <Modal onClose={onClose} label="Panel administrateur" wide>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Title icon="crown" className="flex-1">
            Panel administrateur
          </Title>
          <span className="pixel inline-flex items-center gap-1 bg-[#1f7a3e] px-2 py-1 text-sm font-bold text-white">
            <Icon name="check" size={16} />
            Sauvegarde automatique
          </span>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "monnaies", label: "Monnaies" },
            { key: "ecurie", label: "Mon écurie" },
            { key: "creation", label: "Créer un cheval" },
            { key: "catalogue", label: "Tous les chevaux" },
          ]}
        />
        {tab === "monnaies" && <CurrenciesTab code={code} />}
        {tab === "ecurie" && (
          <StableTab
            code={code}
            selected={ownedSel}
            onSelect={setOwnedSel}
          />
        )}
        {tab === "creation" && (
          <CreateTab
            code={code}
            onCreated={(key) => {
              setOwnedSel(key);
              setCatalogueSel(key);
              setTab("ecurie");
            }}
          />
        )}
        {tab === "catalogue" && <CatalogueTab code={code} selected={catalogueSel} onSelect={setCatalogueSel} />}
        <p className="text-center text-xs text-mist">Ce panel n&apos;est accessible qu&apos;avec le code administrateur. Fermez-le pour verrouiller l&apos;accès.</p>
      </div>
    </Modal>
  );
}
