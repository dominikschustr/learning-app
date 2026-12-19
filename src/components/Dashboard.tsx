"use client";

import { ArrowRight, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, Flame, Info, Lock } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { duckProgress } from "@/lib/ducks";
import { useFun } from "@/lib/fun";
import { ACHIEVEMENTS, levelInfo, titleFor } from "@/lib/gamification";
import { READINESS_TARGET, countdown, examDateFor, fmtExamDate, studyPlan, type PlanEntry } from "@/lib/plan";
import { subjectStats } from "@/lib/progress";
import { findSemester } from "@/lib/catalog";
import type { CalendarEntry, Catalog, Semester, SubjectSummary } from "@/lib/schema";
import { achievementProgress, useApp, useHydrated, visibleStreak } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { cn, count, dayKey, tint } from "@/lib/utils";
import { FocusCard } from "./FocusHour";
import { Heatmap } from "./Heatmap";
import { DailyChallenge } from "./DailyChallenge";
import { WeeklyChallenge } from "./WeeklyChallenge";
import { Icon } from "./Icon";
import { useAccessState } from "./Paywall";
import { ReminderPrompt } from "./ReminderSettings";
import { SemesterPicker, SemesterSwitch, useCoursePending } from "./SemesterPicker";
import { Bar, Chip, ProgressRing, Skeleton } from "./ui";

function greeting(hour: number) {
  if (hour < 5) return "Late shift";
  if (hour < 11) return "Good morning";
  if (hour < 17) return "Hello";
  if (hour < 22) return "Good evening";
  return "Late shift";
}

type Props = { summaries: SubjectSummary[]; calendar: CalendarEntry[]; catalog: Catalog };

export function Dashboard(props: Props) {
  const hydrated = useHydrated();
  const semester = findSemester(props.catalog, useApp((s) => s.course));
  const pending = useCoursePending();
  if (!hydrated || (!semester && pending)) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  }
  if (!semester) return <SemesterPicker catalog={props.catalog} summaries={props.summaries} />;
  return <DashboardInner {...props} semester={semester} />;
}

function DashboardInner({ summaries: all, calendar, catalog, semester }: Props & { semester: Semester }) {
  // Nur die Fächer des gewählten Semesters; die Tages-Challenge zählt weiter über alle
  const summaries = all.filter((x) => semester.subjects.includes(x.subject.id));
  const free = useAccessState() === "free";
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
        const date = examDateFor(s.examDates[subject.id]);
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
  // Aktivität und Achievements sind auf dem Handy eingeklappt
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="space-y-6 sm:space-y-10">
      <section>
        <p className="text-sm text-muted sm:text-base">{greeting(new Date(now).getHours())}</p>
        <h1 className="display mt-1 text-3xl sm:mt-2 sm:text-5xl">
          What are we studying <span className="marker">today</span>?
        </h1>
      </section>

      <ReminderPrompt />

      {/* Handy: nur das Tagesziel – Streak und Level stehen schon in der Kopfleiste */}
      <section className="card p-4 sm:hidden">
        <p className="flex items-baseline justify-between text-sm">
          <span className="font-semibold">Daily goal</span>
          <span className="tabular-nums text-muted">
            {today >= s.dailyGoal ? "done · " : ""}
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
            <p className="eyebrow">Daily goal</p>
            <p className="display mt-0.5 text-2xl tabular-nums">
              {today} <span className="text-muted">/ {s.dailyGoal}</span>
            </p>
            <p className="text-sm text-muted">
              {today >= s.dailyGoal ? "Done. The rest is a bonus." : `${count(s.dailyGoal - today, "answer")} to go`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 p-5 lg:gap-5 lg:p-6">
          <Flame className={cn("size-10 shrink-0", streak ? "text-flame" : "text-muted")} strokeWidth={1.75} fill={streak ? "currentColor" : "none"} />
          <div className="min-w-0">
            <p className="eyebrow">Streak</p>
            <p className="display mt-0.5 text-2xl">{count(streak, "day")}</p>
            <p className="text-sm text-muted">Record: {s.streak.best}</p>
          </div>
        </div>

        <div className="flex flex-col justify-center gap-2.5 p-5 lg:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <p className="eyebrow">Level {lvl.level}</p>
            <p className="text-sm tabular-nums text-muted">{s.xp.toLocaleString("en-GB")} XP</p>
          </div>
          <p className="display text-2xl">{titleFor(lvl.level)}</p>
          <Bar value={lvl.progress} />
          <p className="text-xs text-muted">
            {(lvl.needed - lvl.into).toLocaleString("en-GB")} XP to level {lvl.level + 1}
          </p>
        </div>
      </section>

      <FocusCard href={focusKey ? planOf.get(focusKey)?.href : undefined} />

      {/* Tages- und Wochen-Challenge nebeneinander statt zwei voller Blöcke übereinander */}
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-4">
        <DailyChallenge summaries={all} subjects={semester.subjects} />
        <WeeklyChallenge />
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 sm:mb-4">
          <h2 className="display text-2xl">
            Your subjects
            {plan.upcoming.length > 0 && <span className="ml-3 font-sans text-xs font-normal tracking-normal text-muted">by exam date</span>}
          </h2>
          <SemesterSwitch catalog={catalog} />
        </div>
        {external.length > 0 && (
          <ul className="mb-3 space-y-2 sm:mb-4">
            {external.map((e) => (
              <ExternalExam key={e.key} e={e} />
            ))}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {sorted.map(({ summary, st }) => (
            <SubjectTile
              key={summary.subject.id}
              summary={summary}
              st={st}
              entry={planOf.get(summary.subject.id)}
              done={doneOf.has(summary.subject.id)}
              focus={summary.subject.id === focusKey}
              free={free}
            />
          ))}
        </div>
        {focusKey && (
          <details className="mt-3 text-xs leading-relaxed text-muted">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-ink-2">
              <Info className="size-3.5" /> How is this prioritised?
            </summary>
            <p className="mt-2 max-w-prose">
              Exams that are close and still far from {Math.round(READINESS_TARGET * 100)}% readiness get the largest share of your study time.
              {external.length > 0 && ` Also plan time for ${external.map((e) => e.name).join(" and ")}, which is not in the app.`}
            </p>
          </details>
        )}
      </section>

      <button
        type="button"
        onClick={() => setShowMore((v) => !v)}
        aria-expanded={showMore}
        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-line py-2.5 text-sm font-semibold text-ink-2 sm:hidden"
      >
        Activity & achievements
        <ChevronDown className={cn("size-4 transition", showMore && "rotate-180")} />
      </button>

      <section className={cn("gap-4 sm:grid lg:grid-cols-[1fr_1.1fr]", showMore ? "grid" : "hidden")}>
        <div className="card min-w-0 p-5 sm:p-6">
          <h2 className="display text-2xl">Activity</h2>
          <p className="mb-4 mt-1 text-sm text-muted">Questions and cards answered per day</p>
          <Heatmap activity={s.activity} goal={s.dailyGoal} />
        </div>
        <div className="card min-w-0 p-5 sm:p-6">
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
 * Fachkachel, für jedes Fach gleich aufgebaut: Symbol, Name, Umfang und Stand. Mit eigenem Klausurtermin kommen
 * Countdown und Anteil der Lernzeit dazu; nach der Klausur bekommt die Kachel einen Haken.
 */
function SubjectTile({
  summary,
  st,
  entry,
  done,
  focus,
  free,
}: {
  summary: SubjectSummary;
  st: Stats;
  /** gesetzt = Klausur steht an */
  entry?: PlanEntry;
  done: boolean;
  focus: boolean;
  /** kein voller Zugang: nur das erste Kapitel ist offen */
  free: boolean;
}) {
  const { subject } = summary;
  const share = entry && entry.share > 0 ? Math.round(entry.share * 100) : null;
  const due = st.due + st.cardsDue;

  return (
    <Link href={`/s/${subject.id}`} className="card group flex min-w-0 flex-col p-4 sm:p-5">
      <span className="flex min-h-7 items-start justify-between gap-3">
        <Icon name={subject.icon} className="size-7 shrink-0" strokeWidth={1.75} style={{ color: tint(subject.color) }} />
        {done ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-good">
            <Check className="size-3.5" strokeWidth={3} /> Exam taken
          </span>
        ) : entry ? (
          <Chip className={cn(entry.days <= 7 && "border-bad/40 text-bad")}>
            <CalendarClock className="size-3" /> Exam {countdown(entry.days)}
          </Chip>
        ) : free ? (
          <Chip>Chapter 1 free</Chip>
        ) : (
          subject.demo && <Chip>Demo content</Chip>
        )}
      </span>

      <h3 className="mt-4 text-lg font-semibold leading-tight sm:text-xl">{subject.name}</h3>
      <p className="mt-1 text-sm text-muted">
        {subject.lectures.length} chapters · {summary.items.length} questions
      </p>

      <span className="mt-auto block pt-5">
        <Bar value={st.readiness} color={tint(subject.color)} />
        <span className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
          <span className="tabular-nums">
            <span className="font-semibold text-ink-2">{Math.round(st.readiness * 100)}%</span> ready
            {!done && due > 0 && ` · ${due} due`}
          </span>
          <span className={cn("inline-flex items-center gap-1 tabular-nums", focus && "font-semibold text-ink")}>
            {focus ? "First today" : !done && share !== null ? `${share}% of study time` : null}
            <ArrowRight className="size-3.5 shrink-0 transition group-hover:translate-x-0.5" />
          </span>
        </span>
      </span>
    </Link>
  );
}

/** Klausur ohne Fach in der App: schlichte Zeile ohne Statistik */
function ExternalExam({ e }: { e: PlanEntry }) {
  const soon = e.days <= 7;
  return (
    <li className="flex items-center gap-3 rounded-md border border-dashed border-line px-4 py-2.5 text-sm">
      <CalendarClock className="size-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-semibold text-ink-2">{e.name}</span>
        <span className="text-muted max-sm:hidden"> · not in the app</span>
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
                  "flex flex-col items-center gap-1.5 rounded-md border border-line p-2.5 text-center transition",
                  got && "bg-warn-soft",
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
            aria-label="Previous page"
            className="grid size-9 place-items-center rounded-md text-ink-2 transition hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Page ${i + 1}`}
                aria-current={i === page}
                className={cn("h-2 rounded-full transition-all", i === page ? "w-5 bg-ink" : "w-2 bg-line-strong hover:bg-muted")}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(page + 1)}
            disabled={page === pages - 1}
            aria-label="Next page"
            className="grid size-9 place-items-center rounded-md text-ink-2 transition hover:bg-surface-2 disabled:opacity-30"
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
              {new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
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
