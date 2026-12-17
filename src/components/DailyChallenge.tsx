"use client";

import { Check, Gift } from "lucide-react";
import { useMemo } from "react";
import { DAILY_ALL_BONUS, DAILY_ALL_ID, dailyContent, dailyState, type DailyContent } from "@/lib/daily";
import type { SubjectSummary } from "@/lib/schema";
import { useApp } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";
import { useAccessState } from "./Paywall";
import { ProgressRing } from "./ui";

function claim(id: string, title: string, content: DailyContent) {
  const event = useApp.getState().claimDaily(id, content);
  if (!event) return;
  refreshNow();
  useToasts.getState().push({
    kind: "goal",
    eyebrow: "Daily challenge",
    icon: "gift",
    title: `+${event.xp} bonus XP`,
    body: title,
  });
  if (id === DAILY_ALL_ID) celebrate(true);
  else if (!event.levelUp) celebrate();
  announce({ ...event, goalReached: false });
}

/**
 * Drei Aufgaben des Tages, die gezielt wirksames Lernen belohnen, dazu ein Tagesbonus für alle drei.
 * Bewusst anders als die Wochen-Challenge (Liste mit Balken): drei Kacheln mit Fortschrittsringen und Begründung.
 */
export function DailyChallenge({ summaries, subjects }: { summaries: SubjectSummary[]; subjects: string[] }) {
  const now = useNow();
  const s = useApp();
  const free = useAccessState() === "free";
  // Zur Wahl stehen nur Aufgaben, die im gewählten Semester und mit dem eigenen Zugang zu schaffen sind
  const content = useMemo(() => {
    const first = new Map(summaries.map((x) => [x.subject.id, x.subject.lectures[0].id]));
    return dailyContent(summaries, (subject, lecture) => subjects.includes(subject) && (!free || first.get(subject) === lecture));
  }, [summaries, subjects, free]);
  if (!now) return null;
  const d = dailyState(s, content, s.daily, now);
  const hours = Math.max(1, Math.ceil((d.endsAt - now) / 3_600_000));
  const claimedCount = d.items.filter((i) => i.claimed).length;

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display whitespace-nowrap text-xl sm:text-2xl">Daily challenge</h2>
        <span className="shrink-0 text-xs text-muted sm:text-sm">{hours} h left</span>
      </div>

      <ul className="mt-4 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
        {d.items.map(({ challenge: ch, value, done, claimed }) => (
          <li
            key={ch.id}
            className={cn(
              "flex items-center gap-3 rounded-md border p-3 sm:flex-col sm:items-start sm:p-4",
              claimed ? "border-transparent bg-good-soft" : done ? "border-ink" : "border-line",
            )}
          >
            <ProgressRing value={claimed ? 1 : value / ch.target} size={48} stroke={5} color={claimed ? "var(--good)" : "var(--flame)"}>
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
                <p className="mt-1 text-xs font-semibold tabular-nums text-ink-2">
                  {Math.min(value, ch.target).toLocaleString("en-GB")} of {ch.target.toLocaleString("en-GB")}
                </p>
              )}
            </div>
            {done && !claimed ? (
              <button
                type="button"
                onClick={() => claim(ch.id, ch.title, content)}
                className="h-9 shrink-0 rounded-md bg-ink px-3.5 text-sm font-semibold text-bg"
              >
                Claim +{ch.xp} XP
              </button>
            ) : (
              <span className={cn("shrink-0 text-xs font-semibold tabular-nums", claimed ? "text-good" : "text-ink-2")}>+{ch.xp} XP</span>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center gap-3 border-t border-line pt-3">
        <Gift className={cn("size-4 shrink-0", d.allClaimed ? "text-good" : d.allReady ? "text-flame" : "text-muted")} />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Daily bonus +{DAILY_ALL_BONUS} XP</span>
          <span className="text-muted">
            {" · "}
            {d.allClaimed ? "claimed, new tasks tomorrow" : d.allReady ? "all three done" : "for all three tasks"}
          </span>
        </p>
        {d.allReady ? (
          <button
            type="button"
            onClick={() => claim(DAILY_ALL_ID, "All tasks of the day done", content)}
            className="h-8 shrink-0 rounded-md bg-ink px-3 text-sm font-semibold text-bg"
          >
            Claim
          </button>
        ) : (
          <span className="flex shrink-0 gap-1" aria-label={`${claimedCount} of 3 claimed`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={cn("size-2 rounded-full", i < claimedCount ? (d.allClaimed ? "bg-good" : "bg-flame") : "bg-line-strong")} />
            ))}
          </span>
        )}
      </div>
    </section>
  );
}
