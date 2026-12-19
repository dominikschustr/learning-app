"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { useAuth, useAuthHydrated } from "@/lib/auth";
import { startFunAudio, useFun } from "@/lib/fun";
import { startHighlights, useHighlights } from "@/lib/highlights";
import { startAutoPublish } from "@/lib/leaderboard";
import { loadLeagues } from "@/lib/leagues";
import { refreshReminder } from "@/lib/push";
import { useAccess } from "@/lib/access";
import { useApp, useHydrated } from "@/lib/store";
import { startAutoSync } from "@/lib/sync";
import { useTimer } from "@/lib/timer";
import { useToasts } from "@/lib/toast";
import { startUsageTracking } from "@/lib/usage";
import { FunLayer } from "./FunLayer";
import { Icon } from "./Icon";
import { useAccessSync } from "./Paywall";
import { WeekWinner } from "./WeekWinner";

/** site: die öffentliche Website, die alle ohne Anmeldung sehen (Startseite, Auswahl, Anmeldung). */
export function Providers({ children, site }: { children: React.ReactNode; site: React.ReactNode }) {
  const hydrated = useHydrated();
  const authHydrated = useAuthHydrated();
  const signedIn = useAuth((s) => !!s.session);
  useEffect(() => {
    void useAuth.persist.rehydrate();
    void useApp.persist.rehydrate();
    void useHighlights.persist.rehydrate();
    void useTimer.persist.rehydrate();
    void useFun.persist.rehydrate();
    void useAccess.persist.rehydrate();
  }, []);
  // Automatische Synchronisation erst, wenn der lokale Stand geladen ist
  useEffect(() => (hydrated ? startAutoSync() : undefined), [hydrated]);
  useEffect(() => (hydrated ? startAutoPublish() : undefined), [hydrated]);
  // Lernzeit messen (für die Anzeige in den Einstellungen)
  useEffect(() => (hydrated ? startUsageTracking() : undefined), [hydrated]);
  // Markierte Fragen der Lerngruppe laden und aktuell halten
  useEffect(() => (hydrated ? startHighlights() : undefined), [hydrated]);
  useAccessSync(hydrated);
  // Töne des Spaßmodus bei der ersten Eingabe freischalten
  useEffect(() => startFunAudio(), []);
  // Erinnerung ans Tagesziel: Abo dieses Geräts beim Start (und nach Kontowechsel) prüfen und melden
  const uid = useAuth((s) => s.session?.uid);
  // Einladungen in private Ligen beim Start holen (Punkt am Pokal in der Kopfleiste)
  useEffect(() => {
    if (uid) void loadLeagues();
  }, [uid]);
  useEffect(() => {
    if (hydrated && uid) refreshReminder().catch(() => undefined);
  }, [hydrated, uid]);

  // Die App gibt es nur mit Konto: bis die Sitzung geladen ist nichts zeigen, ohne Sitzung die Website
  if (!authHydrated) return <div className="min-h-dvh" />;
  if (!signedIn) return site;

  return (
    <>
      {children}
      <Toaster />
      <FunLayer />
      {hydrated && <WeekWinner />}
    </>
  );
}

function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            onClick={() => dismiss(t.id)}
            className="card pointer-events-auto flex w-full max-w-sm items-center gap-3 px-4 py-3 text-left"
          >
            <span
              className={
                "grid size-10 shrink-0 place-items-center rounded-xl " +
                (t.kind === "level"
                  ? "bg-accent text-white dark:text-bg"
                  : t.kind === "focus"
                    ? "bg-mark text-mark-ink"
                  : t.kind === "goal"
                    ? "bg-good-soft text-good"
                    : "bg-warn-soft text-warn")
              }
            >
              <Icon name={t.icon} className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="eyebrow block">
                {t.eyebrow ??
                  (t.kind === "achievement"
                  ? "Achievement unlocked"
                  : t.kind === "level"
                    ? "Level up"
                    : t.kind === "rank"
                      ? "Leaderboard"
                      : t.kind === "focus"
                        ? "Focus Hour"
                        : "Done")}
              </span>
              <span className="block font-semibold">{t.title}</span>
              {t.body && <span className="block text-sm text-muted">{t.body}</span>}
            </span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
