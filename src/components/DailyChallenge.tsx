"use client";

import { useMemo } from "react";
import { DAILY_ALL_BONUS, DAILY_ALL_ID, dailyContent, dailyState, type DailyContent } from "@/lib/daily";
import type { SubjectSummary } from "@/lib/schema";
import { useApp } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import { ChallengeBonus, ChallengeRow } from "./ChallengeRow";
import { useAccessState } from "./Paywall";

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
 * Gleicher Aufbau wie die Wochen-Challenge (Zeilen mit Balken), damit beide nebeneinander ruhig wirken.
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
    <section className="card flex flex-col p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display whitespace-nowrap text-xl">Daily challenge</h2>
        <span className="shrink-0 text-xs tabular-nums text-muted sm:text-sm">
          {claimedCount}/3 · {hours} h left
        </span>
      </div>

      <ul className="mt-2 flex-1 divide-y divide-line">
        {d.items.map(({ challenge: ch, value, done, claimed }) => (
          <ChallengeRow
            key={ch.id}
            icon={ch.icon}
            title={ch.title}
            value={value}
            target={ch.target}
            xp={ch.xp}
            done={done}
            claimed={claimed}
            onClaim={() => claim(ch.id, ch.title, content)}
          />
        ))}
      </ul>

      <ChallengeBonus
        label={`Daily bonus +${DAILY_ALL_BONUS} XP`}
        text={d.allClaimed ? "Claimed. New tasks tomorrow." : d.allReady ? "All three done." : "For all three tasks today."}
        ready={d.allReady}
        claimed={d.allClaimed}
        onClaim={() => claim(DAILY_ALL_ID, "All tasks of the day done", content)}
      />
    </section>
  );
}
