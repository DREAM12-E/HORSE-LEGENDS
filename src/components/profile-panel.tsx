"use client";
/** Profil de l'éleveur : photo (parmi les chevaux débloqués), nom modifiable et titre au niveau max. */
import { useState } from "react";
import { audio } from "@/game/audio";
import { RARITY } from "@/game/data/core";
import { HORSE, horseTitle } from "@/game/data/horses";
import { MAX_LEVEL, isMaxLevel } from "@/game/logic/progression";
import { useGame } from "@/game/store";
import { HorseName } from "./horse-name";
import { Portrait } from "./sprites";
import { Button, Icon, Modal, Title, cx } from "./ui/kit";

export function ProfilePanel({ onClose }: { onClose: () => void }) {
  const p = useGame((s) => s.player)!;
  const act = useGame((s) => s.act);
  const avatar = p.horses.find((h) => h.key === p.avatarKey) ?? p.horses[0];
  const wornDef = p.titleKey ? HORSE[p.titleKey] : undefined;
  const unlocked = p.horses.filter(isMaxLevel).length;
  const byTitle = [...p.horses].sort((a, b) => Number(isMaxLevel(b)) - Number(isMaxLevel(a)) || b.level - a.level);
  const pick = (action: string, payload: Record<string, unknown>) =>
    void act(action, payload).then((r) => {
      if (r) audio.play("click");
    });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(p.name);
  const startEdit = () => {
    setDraft(p.name);
    setEditing(true);
  };
  const saveName = async () => {
    const r = await act("rename", { name: draft.trim() });
    if (r) {
      audio.play("click");
      setEditing(false);
    }
  };

  return (
    <Modal wide label="Profil de l'éleveur" onClose={onClose}>
      <Title icon="star">Profil de l’éleveur</Title>
      <div className="mt-4 grid gap-5">
        <div className="frame-sm frame-gold relative flex flex-wrap items-center gap-4 overflow-hidden p-3">
          <span className="relative shrink-0">
            <Portrait id={avatar.key} stage={avatar.stage} size={96} className="block" />
          </span>
          <span className="relative min-w-0 flex-1 leading-tight">
            {editing ? (
              <>
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveName();
                  }}
                >
                  <input
                    autoFocus
                    value={draft}
                    maxLength={18}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setEditing(false);
                    }}
                    className="frame-sm frame-slot min-w-0 flex-1 bg-transparent px-2 py-1 text-xl text-cream outline-none placeholder:text-[#7a6db0]"
                    placeholder="Nom de l'éleveur"
                    aria-label="Nouveau nom d'éleveur"
                  />
                  <Button type="submit" size="sm" tone="green" icon="check" disabled={draft.trim().length < 2}>
                    Valider
                  </Button>
                  <Button size="sm" tone="dark" icon="close" onClick={() => setEditing(false)}>
                    Annuler
                  </Button>
                </form>
                <span className="block text-xs text-mist">Entre 2 et 18 caractères — il s’affiche en haut à gauche de l’écran.</span>
              </>
            ) : (
              <span className="flex flex-wrap items-center gap-2">
                <span className="pixel min-w-0 truncate text-3xl font-bold text-cream">{p.name}</span>
                <Button size="sm" tone="dark" icon="gear" onClick={startEdit}>
                  Changer
                </Button>
              </span>
            )}
            {wornDef ? (
              <span className="pixel block truncate text-lg text-gold">« {horseTitle(wornDef)} »</span>
            ) : (
              <span className="block text-sm text-mist">
                Aucun titre pour le moment : atteins le niveau max ({MAX_LEVEL}) avec un cheval pour débloquer le sien.
              </span>
            )}
            <span className="mt-1 block text-sm text-mist">
              <b className="pixel text-gold">Niv. {p.level}</b> · {p.horses.length} chevaux · {unlocked} titre{unlocked > 1 ? "s" : ""} débloqué{unlocked > 1 ? "s" : ""}
            </span>
          </span>
        </div>

        <div className="grid gap-2">
          <h3 className="pixel text-lg font-bold text-cream">Photo de profil</h3>
          <p className="text-xs text-mist">Choisis parmi tes chevaux débloqués : elle s’affiche en haut à gauche de l’écran.</p>
          <div className="grid max-h-72 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
            {p.horses.map((h) => {
              const def = HORSE[h.key];
              const selected = h.key === avatar.key;
              return (
                <button
                  key={h.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => pick("setAvatar", { horse: h.key })}
                  className={cx("frame-sm relative flex flex-col items-center gap-1 p-1.5 transition hover:brightness-125", selected ? "btn-gold" : "frame-tab")}
                >
                  <Portrait id={h.key} stage={h.stage} size={56} className="block" />
                  <HorseName def={def} className="pixel block w-full truncate text-center text-xs" style={{ color: RARITY[def.rarity].light }} />
                  {selected && <Icon name="check" size={18} className="absolute right-1 top-1 text-gold" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="pixel text-lg font-bold text-cream">Titres des chevaux</h3>
            {wornDef && (
              <Button size="sm" tone="dark" onClick={() => pick("setTitle", { horse: null })}>
                Retirer le titre
              </Button>
            )}
          </div>
          <p className="text-xs text-mist">Chaque cheval débloque son titre (sa forme ultime) en atteignant le niveau max {MAX_LEVEL}. Les titres débloqués sont en premier.</p>
          <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
            {byTitle.map((h) => {
              const def = HORSE[h.key];
              const maxed = isMaxLevel(h);
              const worn = wornDef?.key === def.key;
              return (
                <div key={h.key} className={cx("frame-sm flex items-center gap-3 p-2", worn ? "frame-gold" : "frame-tab", !maxed && "opacity-75")}>
                  <Portrait id={h.key} stage={h.stage} size={44} className="block shrink-0" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <HorseName def={def} className="pixel block truncate text-base" style={{ color: RARITY[def.rarity].light }} />
                    <span className={cx("block truncate text-sm", maxed ? "text-gold" : "text-mist")}>« {horseTitle(def)} »</span>
                  </span>
                  {maxed ? (
                    worn ? (
                      <Button size="sm" tone="green" disabled>
                        Porté
                      </Button>
                    ) : (
                      <Button size="sm" tone="gold" onClick={() => pick("setTitle", { horse: h.key })}>
                        Porter
                      </Button>
                    )
                  ) : (
                    <span className="pixel shrink-0 text-xs text-mist">
                      Niv. {h.level}/{MAX_LEVEL}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
