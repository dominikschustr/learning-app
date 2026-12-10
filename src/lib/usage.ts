"use client";

import type { Counter } from "./merge";
import { useApp } from "./store";
import { useTimer } from "./timer";
import { dayKey, weekKey } from "./utils";

/**
 * Lernzeit: wie lange die App aktiv genutzt wurde. Gezählt wird, solange die App sichtbar ist und in den letzten
 * IDLE_MS etwas passiert ist (Tippen, Klicken, Scrollen) – oder eine Klausur bzw. der Fokus-Timer läuft und nicht
 * pausiert ist (langes Lesen eines Falls ohne Eingabe). Jedes Gerät zählt in seinem Zähler je Tag (counters[…].timeDays), die Summe ist die Lernzeit.
 */

export const IDLE_MS = 5 * 60 * 1000;
const TICK_MS = 5_000;
/** Gezählte Sekunden werden gesammelt und nur alle FLUSH_MS (bzw. beim Verlassen) gespeichert. */
const FLUSH_MS = 30_000;

/** Startet die Zeitmessung. Gibt eine Aufräumfunktion zurück. */
export function startUsageTracking(): () => void {
  let lastInput = Date.now();
  let lastTick = Date.now();
  let pending = 0;
  let lastFlush = Date.now();

  const flush = () => {
    if (pending >= 1) useApp.getState().addUsage(pending);
    pending = 0;
    lastFlush = Date.now();
  };
  const onInput = () => {
    lastInput = Date.now();
  };
  const tick = () => {
    const now = Date.now();
    // nach Ruhezustand des Geräts nicht die ganze Lücke zählen
    const dt = Math.min(now - lastTick, 2 * TICK_MS);
    lastTick = now;
    const exam = useApp.getState().activeExam;
    const timer = useTimer.getState();
    const busy = (!!exam && !exam.pausedAt) || (timer.endsAt !== null && timer.endsAt > now);
    const active = document.visibilityState === "visible" && (now - lastInput < IDLE_MS || busy);
    if (active) pending += dt / 1000;
    if (now - lastFlush >= FLUSH_MS) flush();
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      tick();
      flush();
    } else {
      lastTick = Date.now();
      lastInput = Date.now();
    }
  };

  const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
  for (const e of events) window.addEventListener(e, onInput, { passive: true, capture: true });
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", flush);
  const timer = setInterval(tick, TICK_MS);

  return () => {
    clearInterval(timer);
    flush();
    for (const e of events) window.removeEventListener(e, onInput, { capture: true });
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", flush);
  };
}

export type UsageStats = {
  /** Sekunden insgesamt, heute, in dieser Woche (Mo–So) */
  total: number;
  today: number;
  week: number;
  /** Tage mit gemessener Lernzeit und erster gemessener Tag (YYYY-MM-DD) */
  days: number;
  since: string | null;
};

/** Lernzeit aller Geräte, aus den Gerätezählern. */
export function usageStats(counters: Record<string, Counter>, now: number = Date.now()): UsageStats {
  const perDay: Record<string, number> = {};
  for (const c of Object.values(counters)) {
    for (const [day, sec] of Object.entries(c.timeDays ?? {})) perDay[day] = (perDay[day] ?? 0) + sec;
  }
  const today = dayKey(now);
  const week = weekKey(now);
  const days = Object.keys(perDay)
    .filter((d) => perDay[d] > 0)
    .sort();
  let total = 0;
  let inWeek = 0;
  for (const [day, sec] of Object.entries(perDay)) {
    total += sec;
    const [y, m, d] = day.split("-").map(Number);
    if (weekKey(new Date(y, m - 1, d)) === week) inWeek += sec;
  }
  return { total, today: perDay[today] ?? 0, week: inWeek, days: days.length, since: days[0] ?? null };
}

/** „3 Std 12 Min“, „12 Min“, „< 1 Min“ */
export function formatDuration(sec: number): string {
  const min = Math.floor(sec / 60);
  if (min < 1) return sec > 0 ? "< 1 Min" : "0 Min";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} Min`;
  return m ? `${h} Std ${m} Min` : `${h} Std`;
}
