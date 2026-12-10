"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { dayKey } from "./utils";

/**
 * Fokus-Timer: eine frei startbare Lern-Session über 60 Minuten – jederzeit, beliebig oft, pausierbar.
 * Unabhängig von der Fokus-Stunde (1× pro Woche doppelte XP, siehe focus.ts). Läuft je Gerät (localStorage) und
 * übersteht Neuladen und Schließen der App.
 */

export const TIMER_MIN = 60;

/** endsAt: läuft bis dahin (ms); pausedLeft: pausiert mit so viel Restzeit (ms); beides null = kein Timer */
export type TimerRun = { endsAt: number | null; pausedLeft: number | null; minutes: number };

export type TimerView =
  | { status: "idle" }
  | { status: "running" | "paused"; remaining: number; progress: number; minutes: number }
  | { status: "done"; minutes: number };

/** Zustand des Timers zum Zeitpunkt now. */
export function timerView(run: TimerRun, now: number): TimerView {
  const total = run.minutes * 60_000;
  if (run.pausedLeft !== null) {
    return { status: "paused", remaining: run.pausedLeft, progress: 1 - run.pausedLeft / total, minutes: run.minutes };
  }
  if (run.endsAt === null) return { status: "idle" };
  const remaining = run.endsAt - now;
  if (remaining <= 0) return { status: "done", minutes: run.minutes };
  return { status: "running", remaining, progress: 1 - remaining / total, minutes: run.minutes };
}

export const IDLE: TimerRun = { endsAt: null, pausedLeft: null, minutes: TIMER_MIN };

export function startRun(now: number, minutes = TIMER_MIN): TimerRun {
  return { endsAt: now + minutes * 60_000, pausedLeft: null, minutes };
}

export function pauseRun(run: TimerRun, now: number): TimerRun {
  if (run.endsAt === null || run.pausedLeft !== null) return run;
  return { ...run, endsAt: null, pausedLeft: Math.max(0, run.endsAt - now) };
}

export function resumeRun(run: TimerRun, now: number): TimerRun {
  if (run.pausedLeft === null) return run;
  return { ...run, endsAt: now + run.pausedLeft, pausedLeft: null };
}

type TimerState = TimerRun & {
  /** geschaffte Sessions je Tag (YYYY-MM-DD) */
  done: Record<string, number>;
  start(): void;
  pause(): void;
  resume(): void;
  stop(): void;
  /** Schließt eine abgelaufene Session ab und zählt sie; false, wenn keine abgelaufen war. */
  finish(): boolean;
};

export const useTimer = create<TimerState>()(
  persist(
    (set, get) => ({
      ...IDLE,
      done: {},
      start: () => set(startRun(Date.now())),
      pause: () => set(pauseRun(get(), Date.now())),
      resume: () => set(resumeRun(get(), Date.now())),
      stop: () => set(IDLE),
      finish() {
        const s = get();
        if (timerView(s, Date.now()).status !== "done") return false;
        // gezählt wird der Tag, an dem die Session endete
        const day = dayKey(s.endsAt ?? Date.now());
        set({ ...IDLE, done: { ...s.done, [day]: (s.done[day] ?? 0) + 1 } });
        return true;
      },
    }),
    {
      name: "lernwerk-timer",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: ({ endsAt, pausedLeft, minutes, done }) => ({ endsAt, pausedLeft, minutes, done }),
    },
  ),
);

/** Kurzer Dreiklang zum Ende der Session (Web Audio, ohne Audiodatei). */
export function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = ctx.currentTime + i * 0.22;
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1);
    });
    setTimeout(() => void ctx.close(), 2000);
  } catch {
    // ohne Ton weiter
  }
}
