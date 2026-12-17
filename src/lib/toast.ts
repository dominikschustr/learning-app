"use client";

import { create } from "zustand";
import type { AnswerEvent } from "./store";

export type Toast = {
  id: number;
  kind: "achievement" | "level" | "goal" | "info" | "rank" | "focus";
  title: string;
  body?: string;
  icon?: string;
  /** Überschrift statt der zur Art passenden (z. B. „Markieren“) */
  eyebrow?: string;
};

type ToastState = {
  toasts: Toast[];
  push(t: Omit<Toast, "id">): void;
  dismiss(id: number): void;
};

let nextId = 1;

export const useToasts = create<ToastState>()((set, get) => ({
  toasts: [],
  push(t) {
    const id = nextId++;
    set({ toasts: [...get().toasts, { ...t, id }] });
    setTimeout(() => get().dismiss(id), 4200);
  },
  dismiss(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
}));

async function confetti(opts: { particleCount: number; spread: number; angle?: number; origin?: { x?: number; y: number } }) {
  if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { default: fire } = await import("canvas-confetti");
  fire({ ...opts, colors: ["#2f5bea", "#16865b", "#ee6a22", "#f2c14e", "#b04ae0"], disableForReducedMotion: true });
}

/** Konfetti von beiden Seiten in mehreren Salven – für den Wochensieger. */
export function celebrateWinner() {
  const burst = (x: number, angle: number) =>
    void confetti({ particleCount: 70, spread: 70, angle, origin: { x, y: 0.75 } });
  [0, 450, 900].forEach((ms) =>
    setTimeout(() => {
      burst(0, 60);
      burst(1, 120);
    }, ms),
  );
}

export function celebrate(big = false) {
  void confetti({ particleCount: big ? 160 : 70, spread: big ? 100 : 65, origin: { y: 0.7 } });
}

/** Zeigt Level-Up, Achievements und Tagesziel eines Store-Events an. */
export function announce(e: AnswerEvent) {
  const { push } = useToasts.getState();
  if (e.levelUp) {
    push({ kind: "level", title: `Level ${e.levelUp}!`, body: "Keep it up, you’re climbing.", icon: "trending-up" });
    celebrate(true);
  }
  if (e.goalReached) {
    push({ kind: "goal", title: "Daily goal reached", body: "Everything beyond this is a bonus.", icon: "target" });
    if (!e.levelUp) celebrate();
  }
  for (const a of e.achievements) {
    push({ kind: "achievement", title: a.title, body: a.description, icon: a.icon });
  }
}

/** Mehrere Events (z. B. Prüfungsabgabe) zu einer Ankündigung zusammenfassen. */
export function announceAll(events: AnswerEvent[]) {
  const seen = new Set<string>();
  announce({
    xp: events.reduce((s, e) => s + e.xp, 0),
    levelUp: events.reduce<number | null>((m, e) => (e.levelUp && e.levelUp > (m ?? 0) ? e.levelUp : m), null),
    goalReached: events.some((e) => e.goalReached),
    achievements: events.flatMap((e) => e.achievements).filter((a) => !seen.has(a.id) && !!seen.add(a.id)),
  });
}
