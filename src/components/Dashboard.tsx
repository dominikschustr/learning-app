"use client";

import { ArrowRight, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, Flame, Info, Lock } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { duckProgress } from "@/lib/ducks";
import { useFun } from "@/lib/fun";
import { ACHIEVEMENTS, levelInfo, titleFor } from "@/lib/gamification";
import { READINESS_TARGET, countdown, examDateFor, fmtExamDate, studyPlan, type PlanEntry, type Priority } from "@/lib/plan";
import { subjectStats } from "@/lib/progress";
import type { CalendarEntry, SubjectSummary } from "@/lib/schema";
import { achievementProgress, useApp, useHydrated, visibleStreak } from "@/lib/store";
import { useMobile } from "@/lib/useMobile";
import { useNow } from "@/lib/useNow";
import { alpha, cn, dayKey } from "@/lib/utils";
import { FocusCard } from "./FocusHour";
import { Heatmap } from "./Heatmap";
import { DailyChallenge } from "./DailyChallenge";
import { WeeklyChallenge } from "./WeeklyChallenge";
import { Icon } from "./Icon";
import { ReminderPrompt } from "./ReminderSettings";
import { Bar, Chip, ProgressRing, Skeleton } from "./ui";

const PRIORITY: Record<Priority, { label: string; className: string; dot: string }> = {
  hoch: { label: "Priorität hoch", className: "bg-bad-soft text-bad", dot: "bg-bad" },
  mittel: { label: "Priorität mittel", className: "bg-warn-soft text-warn", dot: "bg-warn" },
  niedrig: { label: "Priorität niedrig", className: "bg-surface-2 text-muted", dot: "bg-line-strong" },
  sicher: { label: "Ziel erreicht", className: "bg-good-soft text-good", dot: "bg-good" },
};

function greeting(hour: number) {
  if (hour < 5) return "Späte Schicht";
  if (hour < 11) return "Guten Morgen";
  if (hour < 17) return "Hallo";
  if (hour < 22) return "Guten Abend";
  return "Späte Schicht";
}

export function Dashboard({ summaries, calendar }: { summaries: SubjectSummary[]; calendar: CalendarEntry[] }) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  }
  return <DashboardInner summaries={summaries} calendar={calendar} />;
}

function DashboardInner({ summaries, calendar }: { summaries: SubjectSummary[]; calendar: CalendarEntry[] }) {
  const s = useApp();
  const now = useNow();
  const today = s.activity[dayKey(now)] ?? 0;
  const fun = useFun();
  const unlockedCount = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).length;
  const lvl = levelInfo(s.xp);
  const streak = visibleStreak(s.streak, now);
  const subjects = summaries.map((summary) => ({ summary, st: subjectStats(summary, s.items, s.cards, now) }));
  const plan = studyPlan(
    [
      ...subjects.flatMap(({ summary: { subject }, st }) => {
        const date = examDateFor(subject.examDate, s.examDates[subject.id]);
        return date
          ? [
              {
                key: subject.id,
                name: subject.name,
                date,
                short: subject.short,
                color: subject.color,
                href: `/s/${subject.id}`,
                readiness: st.readiness,
              },
            ]
          : [];
      }),
      ...calendar.map((c) => ({ key: `cal-${c.name}`, name: c.name, date: c.date })),
    ],
    now,
  );
  const daysTo = new Map([...plan.upcoming, ...plan.past].map((e) => [e.key, e.days]));
  const planOf = new Map(plan.upcoming.map((e) => [e.key, e]));
  // Klausur geschrieben (ab 12 Uhr am Klausurtag)
  const doneOf = new Map(plan.past.map((e) => [e.key, e]));
  // Fach mit dem größten Anteil der Lernzeit heute
  const focusKey = plan.upcoming.filter((e) => e.share > 0).toSorted((a, b) => b.share - a.share)[0]?.key;
  // Klausuren ohne Fach in der App (content/calendar.json)
  const external = plan.upcoming.filter((e) => e.readiness === undefined);
  // Fächer nach Klausurtermin: anstehende zuerst, dann ohne Termin, geschriebene ganz unten
  const order = (id: string) => {
    const d = daysTo.get(id);
    return d === undefined ? 1e5 : doneOf.has(id) ? 1e6 - d : d;
  };
  const sorted = subjects.toSorted((a, b) => order(a.summary.subject.id) - order(b.summary.subject.id));
  const mobile = useMobile();
  // Aktivität und Achievements sind auf dem Handy eingeklappt
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="space-y-6 sm:space-y-10">
      <section>
        <p className="text-sm font-medium text-muted sm:text-base">{greeting(new Date(now).getHours())}</p>
        <h1 className="display mt-1 text-3xl sm:mt-1.5 sm:text-[3.4rem]">
          Was lernen wir <span className="text-accent">heute</span>?
        </h1>
      </section>

      <ReminderPrompt />

      {/* Handy: nur das Tagesziel – Streak und Level stehen schon in der Kopfleiste */}
      <section className="card p-4 sm:hidden">
        <p className="flex items-baseline justify-between text-sm">
          <span className="font-semibold">Tagesziel</span>
          <span className="tabular-nums text-muted">
            {today >= s.dailyGoal ? "geschafft · " : ""}
            {today} / {s.dailyGoal}
          </span>
        </p>
        <Bar value={today / s.dailyGoal} color="var(--good)" className="mt-2" />
      </section>

      <section className="card hidden divide-x divide-line sm:grid sm:grid-cols-[1fr_1fr_1.25fr]">
        <div className="flex items-center gap-4 p-5 lg:gap-5 lg:p-6">
          <ProgressRing value={today / s.dailyGoal} size={72} stroke={7} color="var(--good)">
            <span className="display text-lg tabular-nums">{today}</span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="eyebrow">Tagesziel</p>
            <p className="display mt-0.5 text-2xl tabular-nums">
              {today} <span className="text-muted">/ {s.dailyGoal}</span>
            </p>
            <p className="text-sm text-muted">
              {today >= s.dailyGoal ? "Geschafft – der Rest ist Bonus" : `Noch ${s.dailyGoal - today} Antworten`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 p-5 lg:gap-5 lg:p-6">
          <div className="grid size-[72px] shrink-0 place-items-center rounded-full bg-warn-soft">
            <Flame className="size-8 text-flame" fill={streak ? "currentColor" : "none"} />
          </div>
          <div className="min-w-0">
            <p className="eyebrow">Streak</p>
            <p className="display mt-0.5 text-2xl">
              {streak} {streak === 1 ? "Tag" : "Tage"}
            </p>
            <p className="text-sm text-muted">Rekord: {s.streak.best}</p>
          </div>
        </div>

        <div className="flex flex-col justify-center gap-2.5 p-5 lg:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <p className="eyebrow">Level {lvl.level}</p>
            <p className="text-sm tabular-nums text-muted">{s.xp} XP</p>
          </div>
          <p className="display text-2xl">{titleFor(lvl.level)}</p>
          <Bar value={lvl.progress} />
          <p className="text-xs text-muted">
            Noch {lvl.needed - lvl.into} XP bis Level {lvl.level + 1}
          </p>
        </div>
      </section>

      <FocusCard href={focusKey ? planOf.get(focusKey)?.href : undefined} />

      <DailyChallenge summaries={summaries} />

      <WeeklyChallenge />

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3 sm:mb-4">
          <h2 className="display text-2xl">Deine Fächer</h2>
          {plan.upcoming.length > 0 && <span className="text-xs text-muted">nach Klausurtermin</span>}
        </div>
        {external.length > 0 && (
          <ul className="mb-3 space-y-2 sm:mb-4">
            {external.map((e) => (
              <ExternalExam key={e.key} e={e} />
            ))}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {sorted.map(({ summary, st }, i) => (
            <motion.div
              key={summary.subject.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="min-w-0"
            >
              <SubjectTile
                summary={summary}
                st={st}
                days={daysTo.get(summary.subject.id)}
                entry={planOf.get(summary.subject.id)}
                done={doneOf.get(summary.subject.id)}
                focus={summary.subject.id === focusKey}
                mobile={mobile}
              />
            </motion.div>
          ))}
        </div>
        {focusKey && (
          <details className="mt-3 text-xs leading-relaxed text-muted">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-ink-2">
              <Info className="size-3.5" /> Wie wird priorisiert?
            </summary>
            <p className="mt-2 max-w-prose">
              Nahe Klausuren mit viel Rückstand bis {Math.round(READINESS_TARGET * 100)} % Readiness bekommen den größten
              Anteil der Lernzeit.
              {external.length > 0 && ` ${external.map((e) => e.name).join(" und ")} zusätzlich einplanen – nicht in der App.`}
            </p>
          </details>
        )}
      </section>

      <button
        type="button"
        onClick={() => setShowMore((v) => !v)}
        aria-expanded={showMore}
        className="flex w-full items-center justify-center gap-1.5 rounded-full border border-line py-2.5 text-sm font-semibold text-ink-2 sm:hidden"
      >
        Aktivität & Achievements
        <ChevronDown className={cn("size-4 transition", showMore && "rotate-180")} />
      </button>

      <section className={cn("gap-4 sm:grid lg:grid-cols-[1fr_1.1fr]", showMore ? "grid" : "hidden")}>
        <div className="card p-6">
          <h2 className="display text-2xl">Aktivität</h2>
          <p className="mb-4 text-sm text-muted">Beantwortete Fragen und Karten pro Tag</p>
          <Heatmap activity={s.activity} goal={s.dailyGoal} />
        </div>
        <div className="card p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="display text-2xl">Achievements</h2>
            <span className="text-sm text-muted tabular-nums">
              {unlockedCount} / {ACHIEVEMENTS.length}
            </span>
          </div>
          <Achievements
            unlocked={s.achievements}
            progress={{ ...achievementProgress(s, now), "daily-goal": today, ...duckProgress(fun) }}
            targets={{ "daily-goal": s.dailyGoal }}
          />
        </div>
      </section>
    </div>
  );
}

type Stats = ReturnType<typeof subjectStats>;

/**
 * Fachkachel mit integriertem Prüfungsplan: Priorität und Anteil der Lernzeit heute.
 * Am Desktop ersetzt die Klausurzeile die Beschreibung, auf dem Handy bleibt es bei Chip, Titel und einer Zeile.
 */
function SubjectTile({
  summary,
  st,
  days,
  entry,
  done,
  focus,
  mobile,
}: {
  summary: SubjectSummary;
  st: Stats;
  days?: number;
  entry?: PlanEntry;
  /** gesetzt = Klausur geschrieben */
  done?: PlanEntry;
  focus: boolean;
  mobile: boolean;
}) {
  const { subject } = summary;
  if (done) return <DoneTile summary={summary} st={st} done={done} mobile={mobile} />;
  const soon = days !== undefined && days >= 0 && days <= 7;
  const priority = entry?.priority ? PRIORITY[entry.priority] : null;
  const share = entry && entry.share > 0 ? Math.round(entry.share * 100) : null;
  const due = st.due + st.cardsDue;

  return (
    <Link
      href={`/s/${subject.id}`}
      className="card group relative block overflow-hidden p-4 transition hover:-translate-y-0.5 sm:p-6"
    >
      <div className="flex items-center gap-4 sm:items-start sm:gap-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-md px-2 py-0.5 text-xs font-bold"
              style={{ background: alpha(subject.color, 0.12), color: subject.color }}
            >
              {subject.short}
            </span>
            {subject.demo && <Chip>Demo-Inhalte</Chip>}
            {days !== undefined && (
              <Chip className={cn("sm:hidden", soon && "border-bad/40 text-bad")}>
                <CalendarClock className="size-3" />
                Klausur {countdown(days)}
              </Chip>
            )}
            {priority && (
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold max-sm:hidden", priority.className)}>
                {priority.label}
              </span>
            )}
          </div>
          <h3 className="display mt-2 line-clamp-2 text-xl sm:mt-3 sm:text-2xl">{subject.name}</h3>
          {/* Desktop: Klausurtermin statt Beschreibung – die steht auf der Fachseite */}
          {days !== undefined && entry ? (
            <p className={cn("mt-1 flex items-center gap-1.5 text-sm max-sm:hidden", soon ? "font-semibold text-bad" : "text-muted")}>
              <CalendarClock className="size-3.5 shrink-0" />
              Klausur {fmtExamDate(entry.date)} · {countdown(days)}
            </p>
          ) : (
            <p className="mt-1 line-clamp-2 text-sm text-muted max-sm:hidden">{subject.description}</p>
          )}
          {/* Handy: Priorität als Punkt und Anteil der Lernzeit in einer Zeile */}
          {priority && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted sm:hidden">
              <span className={cn("size-2 shrink-0 rounded-full", priority.dot)} title={priority.label} />
              {share !== null ? `${share} % der Lernzeit heute` : priority.label}
            </p>
          )}
        </div>
        <ProgressRing value={st.readiness} size={mobile ? 60 : 96} stroke={mobile ? 6 : 8} color={subject.color}>
          <span>
            <span className="display block text-base tabular-nums sm:text-xl">
              {Math.round(st.readiness * 100)}
              <span className="text-[0.6em] font-semibold text-muted"> %</span>
            </span>
            <span className="hidden text-[11px] font-medium text-muted sm:block">Readiness</span>
          </span>
        </ProgressRing>
      </div>
      <div className="mt-5 hidden items-center justify-between gap-4 sm:flex">
        <span className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: subject.color }}>
          {focus ? "Heute zuerst" : "Weiterlernen"}{" "}
          <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
          {due > 0 && <span className="ml-1 font-normal text-muted">· {due} fällig</span>}
        </span>
        {share !== null && (
          <span className="flex min-w-0 items-center gap-2 text-xs tabular-nums text-muted" title="Anteil deiner Lernzeit heute">
            <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-surface-2 lg:w-24">
              <span className="block h-full rounded-full" style={{ width: `${share}%`, background: subject.color }} />
            </span>
            {share} % Lernzeit
          </span>
        )}
      </div>
    </Link>
  );
}

/**
 * Kachel nach der Klausur: in Graustufen, mit Stempel „Abgeschlossen“ und einem Haken, der sich einmal zeichnet.
 * Bleibt anklickbar – zum Nachschlagen oder für eine Nachholklausur.
 */
function DoneTile({ summary, st, done, mobile }: { summary: SubjectSummary; st: Stats; done: PlanEntry; mobile: boolean }) {
  const { subject } = summary;
  const size = mobile ? 60 : 96;
  return (
    <Link
      href={`/s/${subject.id}`}
      className="card group relative block overflow-hidden bg-surface-2/50 p-4 transition hover:-translate-y-0.5 sm:p-6"
    >
      <div className="flex items-center gap-4 sm:items-start sm:gap-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-bold text-muted">{subject.short}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-good-soft px-2.5 py-1 text-xs font-semibold text-good">
              <Check className="size-3.5" strokeWidth={3} /> Abgeschlossen
            </span>
          </div>
          <h3 className="display mt-2 line-clamp-2 text-xl text-ink-2 sm:mt-3 sm:text-2xl">{subject.name}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted max-sm:text-xs">
            <CalendarClock className="size-3.5 shrink-0 max-sm:hidden" />
            Klausur geschrieben · {fmtExamDate(done.date)}
          </p>
        </div>
        <div
          className="relative grid shrink-0 place-items-center rounded-full border-2 border-dashed border-good/40 bg-good-soft"
          style={{ width: size, height: size }}
          title={`Endstand ${Math.round(st.readiness * 100)} % Readiness`}
        >
          <svg viewBox="0 0 24 24" className="size-1/2 text-good" fill="none" aria-hidden>
            <motion.path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 0.35, duration: 0.55, ease: "easeOut" }}
            />
          </svg>
        </div>
      </div>
      <div className="mt-5 hidden items-center justify-between gap-4 text-sm sm:flex">
        <span className="inline-flex items-center gap-1 font-semibold text-muted group-hover:text-ink-2">
          Zum Fach <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
        </span>
        <span className="text-xs tabular-nums text-muted">Endstand {Math.round(st.readiness * 100)} % Readiness</span>
      </div>
    </Link>
  );
}

/** Klausur ohne Fach in der App: schlichte Zeile ohne Statistik */
function ExternalExam({ e }: { e: PlanEntry }) {
  const soon = e.days <= 7;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-2.5 text-sm">
      <CalendarClock className="size-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-semibold text-ink-2">{e.name}</span>
        <span className="text-muted max-sm:hidden"> · nicht in der App</span>
      </span>
      <span className={cn("shrink-0 text-xs tabular-nums", soon ? "font-semibold text-bad" : "text-muted")}>
        <span className="max-sm:hidden">{fmtExamDate(e.date)} · </span>
        {countdown(e.days)}
      </span>
    </li>
  );
}

/** Achievements je Seite: 3 bzw. 4 Spalten × 3–4 Reihen, damit die Karte so hoch bleibt wie „Aktivität“ daneben */
const ACHIEVEMENTS_PER_PAGE = 12;

/** Kompakte Kacheln zum Blättern; Antippen zeigt, wie man das Achievement freischaltet, und den Fortschritt. */
function Achievements({
  unlocked,
  progress,
  targets,
}: {
  unlocked: Record<string, number>;
  progress: Record<string, number>;
  /** abweichende Zielwerte für die Anzeige (z. B. Tagesziel) */
  targets: Record<string, number>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(0);
  const open = ACHIEVEMENTS.find((a) => a.id === openId);
  // Freigeschaltete zuerst, dann die, denen am wenigsten fehlt
  const sorted = ACHIEVEMENTS.toSorted((a, b) => {
    const done = (x: typeof a) => (unlocked[x.id] ? 1 : 0);
    const share = (x: typeof a) => Math.min(1, (progress[x.id] ?? 0) / (targets[x.id] ?? x.target));
    return done(b) - done(a) || share(b) - share(a);
  });
  const pages = Math.ceil(sorted.length / ACHIEVEMENTS_PER_PAGE);
  const go = (to: number) => {
    const next = Math.max(0, Math.min(pages - 1, to));
    if (next === page) return;
    setDir(next > page ? 1 : -1);
    setPage(next);
    setOpenId(null);
  };
  const shown = sorted.slice(page * ACHIEVEMENTS_PER_PAGE, (page + 1) * ACHIEVEMENTS_PER_PAGE);

  return (
    <>
      <div className="mt-4 overflow-hidden">
        <motion.div
          key={page}
          initial={dir ? { opacity: 0, x: dir * 40 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
          // Wischen auf dem Handy
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.15}
          onDragEnd={(_, info) => {
            if (info.offset.x < -50) go(page + 1);
            else if (info.offset.x > 50) go(page - 1);
          }}
          className="grid touch-pan-y grid-cols-3 gap-2 sm:grid-cols-4"
        >
          {shown.map((a) => {
            const got = !!unlocked[a.id];
            const active = a.id === openId;
            return (
              <button
                key={a.id}
                type="button"
                aria-expanded={active}
                onClick={() => setOpenId(active ? null : a.id)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition",
                  got ? "border-warn/30 bg-warn-soft" : "border-line",
                  !got && !active && "opacity-55 hover:opacity-80",
                  active && "ring-2 ring-accent/40",
                )}
              >
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-full",
                    got ? "bg-surface text-warn" : "bg-surface-2 text-muted",
                  )}
                >
                  {got ? <Icon name={a.icon} className="size-4" /> : <Lock className="size-3.5" />}
                </span>
                <span className="text-[11px] font-semibold leading-tight">{a.title}</span>
              </button>
            );
          })}
        </motion.div>
      </div>

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => go(page - 1)}
            disabled={page === 0}
            aria-label="Vorherige Seite"
            className="grid size-9 place-items-center rounded-full text-ink-2 transition hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Seite ${i + 1}`}
                aria-current={i === page}
                className={cn("h-2 rounded-full transition-all", i === page ? "w-5 bg-ink" : "w-2 bg-line-strong hover:bg-muted")}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(page + 1)}
            disabled={page === pages - 1}
            aria-label="Nächste Seite"
            className="grid size-9 place-items-center rounded-full text-ink-2 transition hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key={open.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <AchievementDetail
              a={open}
              at={unlocked[open.id]}
              value={progress[open.id] ?? 0}
              target={targets[open.id] ?? open.target}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function AchievementDetail({
  a,
  at,
  value,
  target,
}: {
  a: (typeof ACHIEVEMENTS)[number];
  at?: number;
  value: number;
  target: number;
}) {
  return (
    <div className="mt-3 flex gap-3 rounded-xl bg-surface-2 p-4">
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-full",
          at ? "bg-warn-soft text-warn" : "bg-surface text-muted",
        )}
      >
        <Icon name={a.icon} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2">
          <span className="font-semibold">{a.title}</span>
          {at ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-warn">
              <Check className="size-3.5" />
              {new Date(at).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}
            </span>
          ) : (
            <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">
              {Math.min(value, target)} / {target}
              {a.unit === "%" && " %"}
            </span>
          )}
        </p>
        <p className="text-sm text-ink-2">{at ? a.description : a.howTo}</p>
        {!at && <Bar value={value / target} className="mt-2.5 h-1.5" />}
      </div>
    </div>
  );
}
