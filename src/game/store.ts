"use client";
/** État client : partie enregistrée localement dans `localStorage`, navigation et retours visuels. */
import { create } from "zustand";
import { audio, type Track } from "./audio";
import type { GameMode } from "./data/mechanics";
import { REGIONS, STAGES_PER_REGION } from "./data/world";
import { openLocalSession, runLocalAction } from "./local/actions";
import { GameError, clearLocalSave, importSaveFromText } from "./local/session";
import { frontier, type GrantedReward, type PlayerSnapshot } from "./logic/snapshot";

export type Screen = "accueil" | "collection" | "invocation" | "aventure" | "amelioration" | "inventaire" | "boutique" | "progression";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "success" | "error";
}

export interface Settings {
  sfx: number;
  music: number;
  speed: number;
  auto: boolean;
}

export interface BattleRef {
  id: string;
  mode: GameMode;
  params: { stage: number; boss: number; difficulty: number; day: string };
  label: string;
  reco: number;
  mods: { key: string; name: string; text: string; icon: string };
}

interface GameStore {
  phase: "boot" | "title" | "play" | "error";
  error: string;
  screen: Screen;
  player: PlayerSnapshot | null;
  busy: boolean;
  toasts: Toast[];
  rewards: { title: string; items: GrantedReward[] } | null;
  battle: BattleRef | null;
  focus: string | null;
  regionView: number | null;
  /** Masque la coque pendant les cinématiques. */
  cinema: boolean;
  settings: Settings;
  setCinema: (on: boolean) => void;
  boot: () => Promise<void>;
  importSave: (text: string) => Promise<boolean>;
  start: () => void;
  go: (screen: Screen, focus?: string | null) => void;
  act: <T = unknown>(action: string, payload?: Record<string, unknown>) => Promise<T | null>;
  claim: (action: string, payload: Record<string, unknown>, title: string) => Promise<void>;
  toast: (text: string, tone?: Toast["tone"], ms?: number) => void;
  showRewards: (title: string, items: GrantedReward[]) => void;
  closeRewards: () => void;
  enterRun: (mode: GameMode, params?: { stage?: number; boss?: number; difficulty?: number }) => Promise<boolean>;
  leaveBattle: () => void;
  setRegionView: (index: number | null) => void;
  tune: (patch: Partial<Settings>) => void;
}

const SETTINGS_KEY = "horse-legends:settings";
const DEFAULTS: Settings = { sfx: 0.7, music: 0.4, speed: 1, auto: true };

// Certains navigateurs bloquent le stockage local dans un cadre intégré : on garde alors une copie en mémoire.
const memory = new Map<string, string>();
const storage = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key: string, value: string): void {
    memory.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* mémoire seule */
    }
  },
  remove(key: string): void {
    memory.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* mémoire seule */
    }
  },
};

const TRACKS: Partial<Record<Screen, Track>> = { invocation: "summon" };
let toastId = 0;

export const useGame = create<GameStore>((set, get) => ({
  phase: "boot",
  error: "",
  screen: "accueil",
  player: null,
  busy: false,
  toasts: [],
  rewards: null,
  battle: null,
  focus: null,
  regionView: null,
  cinema: false,
  settings: DEFAULTS,

  setCinema: (cinema) => set({ cinema }),

  boot: async () => {
    set({ phase: "boot", error: "" });
    try {
      const saved = JSON.parse(storage.get(SETTINGS_KEY) ?? "null") as Partial<Settings> | null;
      if (saved) {
        const settings = { ...DEFAULTS, ...saved };
        set({ settings });
        audio.setVolumes(settings.sfx, settings.music);
      }
    } catch {
      storage.remove(SETTINGS_KEY);
    }
    try {
      const { state } = openLocalSession();
      set({ player: state, phase: "title" });
    } catch (e) {
      set({ phase: "error", error: (e as Error).message });
    }
  },

  importSave: async (text) => {
    try {
      const state = importSaveFromText(text);
      set({ player: state, regionView: null, battle: null });
      get().toast("Partie importée. Bon retour !", "success");
      return true;
    } catch (e) {
      audio.play("error");
      get().toast((e as Error).message, "error");
      return false;
    }
  },

  start: () => {
    audio.unlock();
    audio.play("neigh");
    audio.music("menu");
    set({ phase: "play", screen: "accueil" });
  },

  go: (screen, focus = null) => {
    audio.play("click");
    audio.music(TRACKS[screen] ?? "menu");
    set({ screen, focus });
  },

  act: async <T,>(action: string, payload: Record<string, unknown> = {}) => {
    const { player, busy } = get();
    if (!player || busy) return null;
    set({ busy: true });
    try {
      const { result, state } = runLocalAction<T>(action, payload);
      set({ player: state });
      return result;
    } catch (e) {
      audio.play("error");
      get().toast(e instanceof GameError ? e.message : "Une erreur est survenue. Réessayez.", "error");
      return null;
    } finally {
      set({ busy: false });
    }
  },

  claim: async (action, payload, title) => {
    const result = await get().act<{ rewards: GrantedReward[] }>(action, payload);
    if (result?.rewards) get().showRewards(title, result.rewards);
  },

  toast: (text, tone = "info", ms = 3400) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ms);
  },

  showRewards: (title, items) => {
    audio.play("chest");
    set({ rewards: { title, items } });
  },
  closeRewards: () => {
    audio.play("coin");
    set({ rewards: null });
  },

  enterRun: async (mode, params = {}) => {
    const result = await get().act<{ battleId: string; label: string; reco: number; mods: BattleRef["mods"]; params: BattleRef["params"] }>("startRun", { mode, ...params });
    if (!result) return false;
    set({ battle: { id: result.battleId, mode, params: result.params, label: result.label, reco: result.reco, mods: result.mods } });
    return true;
  },
  leaveBattle: () => {
    audio.music("menu");
    set({ battle: null });
  },

  setRegionView: (index) => set({ regionView: index }),

  tune: (patch) => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    storage.set(SETTINGS_KEY, JSON.stringify(settings));
    audio.setVolumes(settings.sfx, settings.music);
  },
}));

/** Efface la partie enregistrée dans `localStorage`. */
export function forgetSave(): void {
  clearLocalSave();
}

/** Région affichée : la dernière consultée, sinon celle où le joueur progresse. */
export function currentRegionIndex(player: PlayerSnapshot, view: number | null): number {
  return view ?? Math.min(REGIONS.length - 1, Math.floor(frontier(player) / STAGES_PER_REGION));
}
