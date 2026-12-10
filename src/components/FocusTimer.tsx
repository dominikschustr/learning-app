"use client";

import { Pause, Play, Square, Timer } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { chime, TIMER_MIN, timerView, useTimer } from "@/lib/timer";
import { celebrate, useToasts } from "@/lib/toast";
import { useSecondNow } from "@/lib/useNow";
import { cn, dayKey, formatClock } from "@/lib/utils";
import { useFocus } from "./FocusHour";
import { Button } from "./ui";

const subscribeHydration = (cb: () => void) => useTimer.persist.onFinishHydration(cb);

function useTimerHydrated(): boolean {
  return useSyncExternalStore(subscribeHydration, () => useTimer.persist.hasHydrated(), () => false);
}

const clock = (ms: number) => formatClock(Math.ceil(ms / 1000));
const time = (ms: number) => new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

/** Fokus-Timer in der Kopfleiste: 60 Minuten starten, pausieren, beenden; meldet das Ende mit Ton und Hinweis. */
export function FocusTimer() {
  const hydrated = useTimerHydrated();
  const run = useTimer();
  // Kopfleiste auf schmalen Handys: während der Fokus-Stunde (eigene Anzeige) bleibt kein Platz für das Timer-Symbol
  const weeklyFocus = useFocus()?.status === "active";
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = hydrated && (run.endsAt !== null || run.pausedLeft !== null);
  const now = useSecondNow(active);
  const view = hydrated && now ? timerView(run, now) : { status: "idle" as const };

  // Ende: abschließen, zählen, melden (auch wenn die Session ablief, während die App zu war)
  const status = view.status;
  const minutes = "minutes" in view ? view.minutes : TIMER_MIN;
  useEffect(() => {
    if (status !== "done") return;
    if (!useTimer.getState().finish()) return;
    const late = now - (run.endsAt ?? now) > 60_000;
    useToasts.getState().push({
      kind: "focus",
      icon: "timer",
      eyebrow: "Fokus-Timer",
      title: late ? `${minutes} Minuten Fokus geschafft` : "Geschafft – Zeit für eine Pause!",
      body: late ? `Die Session endete um ${time(run.endsAt ?? now)} Uhr.` : `${minutes} Minuten konzentriert gelernt. Kurz aufstehen, Wasser trinken.`,
    });
    if (!late) {
      chime();
      celebrate();
    }
  }, [status, minutes, now, run.endsAt]);

  // Schließen bei Klick daneben oder Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const running = view.status === "running";
  const paused = view.status === "paused";
  const todayDone = now ? (run.done[dayKey(now)] ?? 0) : 0;

  return (
    <div ref={ref} className="relative">
      {running || paused ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          title={paused ? "Fokus-Timer pausiert" : `Fokus-Timer läuft bis ${time(run.endsAt!)} Uhr`}
          className={cn(
            "inline-flex h-9 items-center gap-1 rounded-full border px-2 text-sm font-bold tabular-nums transition sm:h-8 min-[400px]:px-2.5",
            paused ? "border-line bg-surface-2 text-muted" : "border-accent/40 bg-accent/10 text-accent",
          )}
        >
          {paused ? <Pause className="size-3.5 max-[399px]:hidden" /> : <Timer className="size-3.5 max-[399px]:hidden" />}
          {clock(view.remaining)}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Fokus-Timer"
          title="Fokus-Timer (60 Minuten)"
          className={cn(
            "grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2 sm:size-8",
            weeklyFocus && "max-[399px]:hidden",
          )}
        >
          <Timer className="size-4" />
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="card fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top))] z-50 p-5 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
          >
            <p className="eyebrow">Fokus-Timer</p>
            {running || paused ? (
              <>
                <div className="mt-3 flex items-center gap-4">
                  <Ring value={1 - view.progress} paused={paused} />
                  <div className="min-w-0">
                    <p className="display text-4xl tabular-nums">{clock(view.remaining)}</p>
                    <p className="text-sm text-muted">
                      {paused ? "pausiert" : `bis ${time(run.endsAt!)} Uhr`} · von {view.minutes} Min
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex gap-2">
                  {paused ? (
                    <Button className="flex-1" onClick={() => useTimer.getState().resume()}>
                      <Play className="size-4" /> Weiter
                    </Button>
                  ) : (
                    <Button variant="secondary" className="flex-1" onClick={() => useTimer.getState().pause()}>
                      <Pause className="size-4" /> Pause
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (window.confirm("Fokus-Session beenden? Sie zählt dann nicht als geschafft.")) {
                        useTimer.getState().stop();
                        setOpen(false);
                      }
                    }}
                  >
                    <Square className="size-4" /> Beenden
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="display mt-1 text-2xl">{TIMER_MIN} Minuten Fokus</h2>
                <p className="mt-1 text-sm text-muted">
                  Handy weg, ein Thema, keine Ablenkung. Der Timer läuft auch weiter, wenn du die Seite wechselst oder die App
                  schließt – am Ende gibt es ein Signal.
                </p>
                <Button
                  className="mt-4 w-full"
                  onClick={() => {
                    useTimer.getState().start();
                    setOpen(false);
                  }}
                >
                  <Play className="size-4" /> {TIMER_MIN}-Minuten-Session starten
                </Button>
              </>
            )}
            {todayDone > 0 && (
              <p className="mt-3 text-center text-xs text-muted">
                Heute {todayDone === 1 ? "eine Session" : `${todayDone} Sessions`} geschafft
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Ring({ value, paused }: { value: number; paused: boolean }) {
  const size = 64;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width={size} height={size} className="shrink-0 -rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={paused ? "var(--muted)" : "var(--accent)"}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - v)}
        style={{ transition: "stroke-dashoffset 1s linear" }}
      />
    </svg>
  );
}
