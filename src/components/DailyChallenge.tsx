"use client";

import { Check, Gift, Sun } from "lucide-react";
import { motion } from "motion/react";
import { useMemo } from "react";
import { DAILY_ALL_BONUS, DAILY_ALL_ID, dailyContent, dailyState, type DailyContent } from "@/lib/daily";
import type { SubjectSummary } from "@/lib/schema";
import { useApp } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";
import { ProgressRing } from "./ui";

function claim(id: string, title: string, content: DailyContent) {
  const event = useApp.getState().claimDaily(id, content);
  if (!event) return;
  refreshNow();
  useToasts.getState().push({
    kind: "goal",
    eyebrow: "Tageschallenge",
    icon: "gift",
    title: `+${event.xp} Bonus-XP`,
    body: title,
  });
  if (id === DAILY_ALL_ID) celebrate(true);
  else if (!event.levelUp) celebrate();
  announce({ ...event, goalReached: false });
}

/**
 * Drei Aufgaben des Tages, die gezielt wirksames Lernen belohnen, dazu ein Tagesbonus für alle drei.
 * Bewusst anders als die Wochen-Challenge (Liste mit Balken): warm getönte Karte mit drei Kacheln und Fortschrittsringen.
 */
export function DailyChallenge({ summaries }: { summaries: SubjectSummary[] }) {
  const now = useNow();
  const s = useApp();
  const content = useMemo(() => dailyContent(summaries), [summaries]);
  if (!now) return null;
  const d = dailyState(s, content, s.daily, now);
  const hours = Math.max(1, Math.ceil((d.endsAt - now) / 3_600_000));
  const claimedCount = d.items.filter((i) => i.claimed).length;

  return (
    <section
      className="card relative overflow-clip p-5 sm:p-6"
      style={{ background: "linear-gradient(160deg, color-mix(in srgb, var(--flame) 11%, var(--surface)) 0%, var(--surface) 60%)" }}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-flame text-white">
          <Sun className="size-5" strokeWidth={2.25} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-flame">Heute</p>
          <h2 className="display whitespace-nowrap text-xl leading-tight sm:text-2xl">Tageschallenge</h2>
        </div>
        <span className="shrink-0 rounded-full bg-surface/80 px-2.5 py-1 text-xs font-semibold tabular-nums text-ink-2">
          noch {hours} Std.
        </span>
      </div>

      <ul className="mt-4 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
        {d.items.map(({ challenge: ch, value, done, claimed }) => (
          <li
            key={ch.id}
            className={cn(
              "flex items-center gap-3 rounded-2xl border p-3 sm:flex-col sm:items-start sm:gap-3 sm:p-4",
              claimed ? "border-transparent bg-good-soft" : done ? "border-flame/50 bg-surface" : "border-line bg-surface/90",
            )}
          >
            <ProgressRing value={claimed ? 1 : value / ch.target} size={52} stroke={5} color={claimed ? "var(--good)" : "var(--flame)"}>
              {claimed ? (
                <Check className="size-5 text-good" strokeWidth={2.5} />
              ) : (
                <Icon name={ch.icon} className={cn("size-5", done ? "text-flame" : "text-ink-2")} />
              )}
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-semibold leading-snug", claimed && "text-muted line-through decoration-1")}>{ch.title}</p>
              {!claimed && <p className="mt-0.5 text-xs leading-snug text-muted">{ch.why}</p>}
              {!claimed && (
                <p className="mt-1 text-xs font-semibold tabular-nums text-flame">
                  {Math.min(value, ch.target).toLocaleString("de-DE")} von {ch.target.toLocaleString("de-DE")}
                </p>
              )}
            </div>
            <div className="shrink-0 sm:mt-auto">
              {claimed ? (
                <span className="text-xs font-semibold tabular-nums text-good">+{ch.xp} XP</span>
              ) : done ? (
                <motion.button
                  type="button"
                  onClick={() => claim(ch.id, ch.title, content)}
                  initial={{ scale: 0.9 }}
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{ repeat: Infinity, duration: 1.8 }}
                  className="h-9 rounded-full bg-flame px-3.5 text-sm font-semibold text-white"
                >
                  +{ch.xp} XP holen
                </motion.button>
              ) : (
                <span className="rounded-full bg-flame/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-flame">+{ch.xp} XP</span>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center gap-3 border-t border-line/70 pt-3">
        <Gift className={cn("size-4 shrink-0", d.allClaimed ? "text-good" : d.allReady ? "text-flame" : "text-muted")} />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Tagesbonus +{DAILY_ALL_BONUS} XP</span>
          <span className="text-muted">
            {" · "}
            {d.allClaimed ? "abgeholt – morgen gibt's neue Aufgaben" : d.allReady ? "alle drei geschafft" : "für alle drei Aufgaben"}
          </span>
        </p>
        {d.allReady ? (
          <button
            type="button"
            onClick={() => claim(DAILY_ALL_ID, "Alle Aufgaben des Tages geschafft", content)}
            className="h-8 shrink-0 rounded-full bg-flame px-3 text-sm font-semibold text-white"
          >
            Abholen
          </button>
        ) : (
          <span className="flex shrink-0 gap-1" aria-label={`${claimedCount} von 3 abgeholt`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={cn("size-2 rounded-full", i < claimedCount ? (d.allClaimed ? "bg-good" : "bg-flame") : "bg-line-strong")} />
            ))}
          </span>
        )}
      </div>
    </section>
  );
}
