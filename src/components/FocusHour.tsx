"use client";

import { ArrowRight, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FOCUS_MS, FOCUS_MULTIPLIER, focusState, type FocusState } from "@/lib/focus";
import { useApp, useHydrated } from "@/lib/store";
import { useTimer } from "@/lib/timer";
import { celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow, useSecondNow } from "@/lib/useNow";
import { cn, formatClock } from "@/lib/utils";
import { Button, ButtonLink } from "./ui";

/** Zustand der Fokus-Stunde; tickt sekündlich, solange eine laufen könnte. */
export function useFocus(): FocusState | null {
  const hydrated = useHydrated();
  const log = useApp((s) => s.focus);
  const slow = useNow();
  const live = Object.values(log ?? {}).some((r) => r.start + FOCUS_MS > slow - 5000);
  const now = useSecondNow(hydrated && live);
  return hydrated && now ? focusState(log, now) : null;
}

const clock = (ms: number) => formatClock(Math.ceil(ms / 1000));
const time = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function startFocus() {
  if (!useApp.getState().startFocus()) return;
  refreshNow();
  useToasts.getState().push({
    kind: "focus",
    icon: "zap",
    title: "60 minutes of double XP",
    body: "Every answer counts double now. Let’s go!",
  });
  celebrate();
}

/** Ring: zeigt die verbleibende Zeit. */
function FocusRing({ value, size = 104, stroke = 9, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--mark)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 1s linear" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Karte auf der Startseite: starten, Countdown, Rückblick. */
export function FocusCard({ href }: { href?: string }) {
  const f = useFocus();
  const now = useNow();
  const [confirm, setConfirm] = useState(false);
  if (!f) return null;

  if (f.status === "active") {
    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="rounded-lg border border-mark bg-surface p-5 sm:p-6"
        aria-live="polite"
      >
        <div className="relative flex flex-wrap items-center gap-5">
          <FocusRing value={1 - f.progress}>
            <span className="display text-3xl">{FOCUS_MULTIPLIER}×</span>
          </FocusRing>
          <div className="min-w-0 flex-1">
            <p className="eyebrow flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-flame" aria-hidden />
              Focus Hour running
            </p>
            <p className="display mt-1 text-5xl tabular-nums sm:text-6xl">{clock(f.remaining)}</p>
            <p className="mt-1 text-sm text-muted">Double XP until {time(f.endsAt)} – keep going!</p>
          </div>
          <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:flex-col sm:items-end">
            <div className="sm:text-right">
              <p className="display text-3xl tabular-nums">+{f.run.xp} XP</p>
              <p className="text-xs text-muted">this hour</p>
            </div>
            {href && (
              <ButtonLink href={href} variant="mark">
                Keep studying <ArrowRight className="size-4" />
              </ButtonLink>
            )}
          </div>
        </div>
      </motion.section>
    );
  }

  if (f.status === "used") {
    const days = Math.ceil((f.nextAt - now) / 86_400_000);
    return (
      <section className="card flex items-center gap-4 p-4 sm:p-5">
        <Zap className="size-5 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">This week’s Focus Hour is used</p>
          <p className="text-sm text-muted">
            <span className="font-semibold text-ink-2">+{f.run.xp} XP</span> with double XP · next one{" "}
            {days <= 1 ? "from tomorrow" : `in ${days} days (Monday)`}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4 sm:gap-5">
        <Zap className="size-7 shrink-0 max-sm:hidden" strokeWidth={1.75} />
        <div className="min-w-[12rem] flex-1">
          <p className="eyebrow">Focus Hour · once a week</p>
          <h2 className="display mt-0.5 text-xl sm:text-2xl">60 minutes of double XP</h2>
          <p className="mt-1 text-sm text-muted max-sm:hidden">
            Questions, cards, blitz rounds and tests count double, in the weekly league too.
          </p>
        </div>
        {!confirm && (
          <Button onClick={() => setConfirm(true)} variant="mark" className="w-full sm:w-auto">
            <Zap className="size-4" fill="currentColor" /> Start Focus Hour
          </Button>
        )}
      </div>
      <AnimatePresence>
        {confirm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="relative overflow-hidden"
          >
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <p className="min-w-[14rem] flex-1 text-sm text-ink-2">
                The hour runs in one go and can’t be paused. Phone on silent, tab open. Ready?
              </p>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setConfirm(false)}>
                  Later
                </Button>
                <Button onClick={startFocus} variant="mark">
                  Start now
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** Countdown in der Kopfleiste, solange die Fokus-Stunde läuft; meldet ihr Ende. */
export function FocusPill() {
  const f = useFocus();
  // Läuft zugleich der Fokus-Timer, reicht auf schmalen Handys dessen Anzeige (2× steht in der Lernleiste)
  const timerOn = useTimer((s) => s.endsAt !== null || s.pausedLeft !== null);
  const prev = useRef<FocusState | null>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = f;
    if (before?.status === "active" && f?.status === "used") {
      useToasts.getState().push({
        kind: "focus",
        icon: "zap",
        title: "Focus Hour complete",
        body: `+${f.run.xp} XP earned. See you next week!`,
      });
      celebrate(true);
    }
  }, [f]);

  if (f?.status !== "active") return null;
  return (
    <Link
      href="/"
      title={`Focus Hour: double XP until ${time(f.endsAt)}`}
      className={cn(
        "inline-flex h-9 items-center gap-1 rounded-md bg-mark px-2.5 text-sm font-bold text-mark-ink",
        timerOn && "max-[399px]:hidden",
      )}
    >
      <Zap className="size-3.5" fill="currentColor" />
      <span>{FOCUS_MULTIPLIER}×</span>
      <span className="hidden tabular-nums min-[400px]:inline">{clock(f.remaining)}</span>
    </Link>
  );
}

/** Kleines „2×“ in der Lernleiste. */
export function FocusBadge({ className }: { className?: string }) {
  const f = useFocus();
  if (f?.status !== "active") return null;
  return (
    <span
      title="Focus Hour: double XP"
      className={cn("inline-flex shrink-0 items-center gap-0.5 rounded bg-mark px-2 py-0.5 text-xs font-bold text-mark-ink", className)}
    >
      <Zap className="size-3" fill="currentColor" />
      {FOCUS_MULTIPLIER}×
    </span>
  );
}
