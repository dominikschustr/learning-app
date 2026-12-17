"use client";

import { Check, Gift } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";
import { Bar } from "./ui";

/** Eine Aufgabe der Tages- oder Wochen-Challenge: Fortschritt, dann Bonus-XP zum Abholen. */
export function ChallengeRow({
  icon,
  title,
  hint,
  value,
  target,
  xp,
  done,
  claimed,
  onClaim,
}: {
  icon: string;
  title: string;
  /** kurzer Zusatz unter dem Titel, z. B. warum die Aufgabe hilft */
  hint?: string;
  value: number;
  target: number;
  xp: number;
  done: boolean;
  claimed: boolean;
  onClaim: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-3.5 sm:gap-4">
      <span
        className={cn(
          "shrink-0",
          claimed ? "text-good" : done ? "text-warn" : "text-muted",
        )}
      >
        {claimed ? <Check className="size-5" strokeWidth={2.5} /> : <Icon name={icon} className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-semibold leading-snug sm:text-base", claimed && "text-muted line-through decoration-1")}>
          {title}
        </p>
        {hint && !claimed && <p className="mt-0.5 text-xs leading-snug text-muted">{hint}</p>}
        {!claimed && (
          <div className="mt-1.5 flex items-center gap-2.5">
            <Bar value={value / target} color={done ? "var(--good)" : "var(--accent)"} className="h-1.5" />
            <span className="shrink-0 text-xs tabular-nums text-muted">
              {Math.min(value, target).toLocaleString("en-GB")}/{target.toLocaleString("en-GB")}
            </span>
          </div>
        )}
      </div>
      {claimed ? (
        <span className="shrink-0 text-xs font-semibold tabular-nums text-good">+{xp} XP</span>
      ) : done ? (
        <button
          type="button"
          onClick={onClaim}
          className="h-9 shrink-0 rounded-md bg-ink px-3.5 text-sm font-semibold text-bg"
        >
          Claim +{xp} XP
        </button>
      ) : (
        <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-2">
          +{xp} XP
        </span>
      )}
    </li>
  );
}

/** Extra-Bonus für alle Aufgaben (Tagesbonus bzw. Wochenbonus). */
export function ChallengeBonus({
  label,
  text,
  ready,
  claimed,
  onClaim,
}: {
  label: string;
  text: string;
  ready: boolean;
  claimed: boolean;
  onClaim: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border-t border-line pt-4 sm:gap-4">
      <span
        className={cn(
          "shrink-0",
          claimed ? "text-good" : ready ? "text-warn" : "text-muted",
        )}
      >
        <Gift className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="block text-muted">{text}</span>
      </p>
      {ready && (
        <button type="button" onClick={onClaim} className="h-9 shrink-0 rounded-md bg-ink px-3.5 text-sm font-semibold text-bg">
          Claim
        </button>
      )}
    </div>
  );
}
