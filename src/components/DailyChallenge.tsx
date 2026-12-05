"use client";

import { useMemo } from "react";
import { DAILY_ALL_BONUS, DAILY_ALL_ID, dailyContent, dailyState, type DailyContent } from "@/lib/daily";
import type { SubjectSummary } from "@/lib/schema";
import { useApp } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import { ChallengeBonus, ChallengeRow } from "./ChallengeRow";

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

/** Drei Aufgaben des Tages, die gezielt wirksames Lernen belohnen, dazu ein Tagesbonus für alle drei. */
export function DailyChallenge({ summaries }: { summaries: SubjectSummary[] }) {
  const now = useNow();
  const s = useApp();
  const content = useMemo(() => dailyContent(summaries), [summaries]);
  if (!now) return null;
  const d = dailyState(s, content, s.daily, now);
  const hours = Math.max(1, Math.ceil((d.endsAt - now) / 3_600_000));
  const claimedCount = d.items.filter((i) => i.claimed).length;

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display whitespace-nowrap text-xl sm:text-2xl">Tageschallenge</h2>
        <span className="shrink-0 text-xs text-muted sm:text-sm">
          {claimedCount}/3 · noch {hours} {hours === 1 ? "Stunde" : "Std."}
        </span>
      </div>

      <ul className="mt-4 divide-y divide-line">
        {d.items.map(({ challenge: ch, value, done, claimed }) => (
          <ChallengeRow
            key={ch.id}
            icon={ch.icon}
            title={ch.title}
            hint={ch.why}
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
        label={`Tagesbonus +${DAILY_ALL_BONUS} XP`}
        text={
          d.allClaimed
            ? "Abgeholt – morgen gibt's neue Aufgaben."
            : d.allReady
              ? "Alle drei geschafft."
              : "Für alle drei Aufgaben von heute."
        }
        ready={d.allReady}
        claimed={d.allClaimed}
        onClaim={() => claim(DAILY_ALL_ID, "Alle Aufgaben des Tages geschafft", content)}
      />
    </section>
  );
}
