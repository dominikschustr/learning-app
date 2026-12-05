"use client";

import { useApp } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import { WEEKLY_ALL_BONUS, WEEKLY_ALL_ID, weeklyState } from "@/lib/weekly";
import { ChallengeBonus, ChallengeRow } from "./ChallengeRow";

function claim(id: string, title: string) {
  const event = useApp.getState().claimWeekly(id);
  if (!event) return;
  refreshNow();
  useToasts.getState().push({
    kind: "goal",
    eyebrow: "Wochen-Challenge",
    icon: "gift",
    title: `+${event.xp} Bonus-XP`,
    body: title,
  });
  if (id === WEEKLY_ALL_ID) celebrate(true);
  else if (!event.levelUp) celebrate();
  announce({ ...event, goalReached: false });
}

/** Drei Aufgaben der Woche mit Bonus-XP zum Abholen, dazu ein Wochenbonus für alle drei. */
export function WeeklyChallenge() {
  const now = useNow();
  const s = useApp();
  if (!now) return null;
  const w = weeklyState(s, s.weekly, now);
  const days = Math.max(1, Math.ceil((w.endsAt - now) / 86_400_000));
  const claimedCount = w.items.filter((i) => i.claimed).length;

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display whitespace-nowrap text-xl sm:text-2xl">Wochen-Challenge</h2>
        <span className="shrink-0 text-xs text-muted sm:text-sm">
          {claimedCount}/3 · noch {days} {days === 1 ? "Tag" : "Tage"}
        </span>
      </div>

      <ul className="mt-4 divide-y divide-line">
        {w.items.map(({ challenge: ch, value, done, claimed }) => (
          <ChallengeRow
            key={ch.id}
            icon={ch.icon}
            title={ch.title}
            value={value}
            target={ch.target}
            xp={ch.xp}
            done={done}
            claimed={claimed}
            onClaim={() => claim(ch.id, ch.title)}
          />
        ))}
      </ul>

      <ChallengeBonus
        label={`Wochenbonus +${WEEKLY_ALL_BONUS} XP`}
        text={
          w.allClaimed
            ? "Abgeholt – nächste Woche gibt's neue Aufgaben."
            : w.allReady
              ? "Alle drei geschafft."
              : "Für alle drei Aufgaben dieser Woche."
        }
        ready={w.allReady}
        claimed={w.allClaimed}
        onClaim={() => claim(WEEKLY_ALL_ID, "Alle Aufgaben der Woche geschafft")}
      />
    </section>
  );
}
