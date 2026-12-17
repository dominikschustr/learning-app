"use client";

import { Check, Gift } from "lucide-react";
import { useMemo } from "react";
import { DAILY_ALL_BONUS, DAILY_ALL_ID, dailyContent, dailyState, type DailyContent } from "@/lib/daily";
import type { SubjectSummary } from "@/lib/schema";
import { useApp } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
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
 * Bewusst anders als die Wochen-Challenge (Liste mit Balken): Fortschrittsringe statt Balken, mit Begründung.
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
    <section>
      <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-2">
        <h2 className="font-semibold">Tageschallenge</h2>
        <span className="text-xs text-muted">noch {hours} Std.</span>
      </div>

      <ul className="divide-y divide-line">
        {d.items.map(({ challenge: ch, value, done, claimed }) => (
          <li key={ch.id} className="flex items-start gap-3 py-3.5">
            <ProgressRing value={claimed ? 1 : value / ch.target} size={36} stroke={4} color={claimed ? "var(--good)" : "var(--flame)"}>
              {claimed ? (
                <Check className="size-4 text-good" strokeWidth={3} />
              ) : (
                <span className="text-xs font-semibold tabular-nums">{Math.min(value, ch.target)}</span>
              )}
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-semibold leading-snug", claimed && "text-muted line-through decoration-1")}>{ch.title}</p>
              {!claimed && <p className="mt-0.5 text-xs leading-snug text-muted">{ch.why}</p>}
              {done && !claimed && (
                <button
                  type="button"
                  onClick={() => claim(ch.id, ch.title, content)}
                  className="mt-2 h-9 rounded-md bg-ink px-3.5 text-sm font-semibold text-bg"
                >
                  +{ch.xp} XP holen
                </button>
              )}
            </div>
            {(claimed || !done) && (
              <span className={cn("shrink-0 text-xs font-semibold tabular-nums", claimed ? "text-good" : "text-ink-2")}>+{ch.xp} XP</span>
            )}
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-3 border-t border-line pt-3">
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
            className="h-8 shrink-0 rounded-md bg-ink px-3 text-sm font-semibold text-bg"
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
