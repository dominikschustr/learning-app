"use client";

import { ArrowRight, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, Info, Lock } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { duckProgress } from "@/lib/ducks";
import { useFun } from "@/lib/fun";
import { ACHIEVEMENTS, levelInfo, titleFor } from "@/lib/gamification";
import { READINESS_TARGET, countdown, examDateFor, fmtExamDate, studyPlan, type PlanEntry } from "@/lib/plan";
import { subjectStats } from "@/lib/progress";
import type { CalendarEntry, SubjectSummary } from "@/lib/schema";
import { achievementProgress, useApp, useHydrated, visibleStreak } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { cn, dayKey, tint } from "@/lib/utils";
import { FocusCard } from "./FocusHour";
import { Heatmap } from "./Heatmap";
import { DailyChallenge } from "./DailyChallenge";
import { WeeklyChallenge } from "./WeeklyChallenge";
import { Icon } from "./Icon";
import { ReminderPrompt } from "./ReminderSettings";
import { Bar, ButtonLink, Skeleton } from "./ui";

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

  // Fach für den großen Knopf: das dringendste, sonst das zuletzt angefangene bzw. das erste
  const first =
    sorted.find((x) => x.summary.subject.id === focusKey) ??
    sorted.filter((x) => !doneOf.has(x.summary.subject.id)).toSorted((a, b) => b.st.seen - a.st.seen)[0];

  return (
    <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-y-14">
      <div className="min-w-0 space-y-10 sm:space-y-12">
        <Hero
          hour={new Date(now).getHours()}
          first={first}
          entry={first && planOf.get(first.summary.subject.id)}
        />

        {/* Handy: nur das Tagesziel – Streak und Level stehen schon in der Kopfleiste */}
        <section className="lg:hidden">
          <GoalLine today={today} goal={s.dailyGoal} />
        </section>

        <ReminderPrompt />

        <section>
          <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-2">
            <h2 className="display text-xl">Deine Fächer</h2>
            {plan.upcoming.length > 0 && <span className="text-xs text-muted">nach Klausurtermin</span>}
          </div>
          <ul className="divide-y divide-line border-b border-line">
            {external.map((e) => (
              <ExternalExam key={e.key} e={e} />
            ))}
            {sorted.map(({ summary, st }) => (
              <SubjectRow
                key={summary.subject.id}
                summary={summary}
                st={st}
                entry={planOf.get(summary.subject.id)}
                done={doneOf.has(summary.subject.id)}
              />
            ))}
          </ul>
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
      </div>

      <aside className="min-w-0 space-y-8 lg:row-span-2">
        <section className="hidden lg:block">
          <GoalLine today={today} goal={s.dailyGoal} />
          <dl className="mt-5 divide-y divide-line border-y border-line text-sm">
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-muted">Streak</dt>
              <dd>
                <span className="font-semibold">
                  {streak} {streak === 1 ? "Tag" : "Tage"}
                </span>
                <span className="text-muted"> · Rekord {s.streak.best}</span>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-muted">Level {lvl.level}</dt>
              <dd>
                <span className="font-semibold">{titleFor(lvl.level)}</span>
                <span className="tabular-nums text-muted"> · noch {lvl.needed - lvl.into} XP</span>
              </dd>
            </div>
          </dl>
        </section>
        <DailyChallenge summaries={summaries} />
        <WeeklyChallenge />
        <FocusCard href={focusKey ? planOf.get(focusKey)?.href : undefined} />
      </aside>

      <div className="min-w-0">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          aria-expanded={showMore}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-line py-2.5 text-sm font-semibold text-ink-2 sm:hidden"
        >
          Aktivität & Achievements
          <ChevronDown className={cn("size-4 transition", showMore && "rotate-180")} />
        </button>

        <div className={cn("gap-12 sm:grid", showMore ? "mt-8 grid" : "hidden")}>
          <section>
            <h2 className="display text-xl">Aktivität</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Beantwortete Fragen und Karten pro Tag</p>
            <Heatmap activity={s.activity} goal={s.dailyGoal} />
          </section>
          <section>
            <div className="flex items-baseline justify-between">
              <h2 className="display text-xl">Achievements</h2>
              <span className="text-sm text-muted tabular-nums">
                {unlockedCount} / {ACHIEVEMENTS.length}
              </span>
            </div>
            <Achievements
              unlocked={s.achievements}
              progress={{ ...achievementProgress(s, now), "daily-goal": today, ...duckProgress(fun) }}
              targets={{ "daily-goal": s.dailyGoal }}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

type Stats = ReturnType<typeof subjectStats>;

/** Begrüßung: was als Nächstes ansteht und der direkte Weg dorthin. */
function Hero({ hour, first, entry }: { hour: number; first?: { summary: SubjectSummary; st: Stats }; entry?: PlanEntry }) {
  const subject = first?.summary.subject;
  const due = first ? first.st.due + first.st.cardsDue : 0;
  const facts = first
    ? [
        due > 0 && `${due} Wiederholungen fällig`,
        `${Math.round(first.st.readiness * 100)} % bereit, Ziel ${Math.round(READINESS_TARGET * 100)} %`,
      ].filter(Boolean)
    : [];
  return (
    <section>
      <p className="text-sm text-muted">{greeting(hour)}</p>
      <h1 className="display mt-2 max-w-2xl text-3xl sm:text-5xl">
        {subject && entry ? (
          entry.days <= 0 ? (
            <>
              <span className="marker">Heute</span> ist {subject.name} dran
            </>
          ) : (
            <>
              Noch{" "}
              <span className="marker">
                {entry.days} {entry.days === 1 ? "Tag" : "Tage"}
              </span>{" "}
              bis {subject.name}
            </>
          )
        ) : subject ? (
          <>Weiter mit {subject.name}</>
        ) : (
          <>Alle Klausuren geschrieben</>
        )}
      </h1>
      {subject && (
        <>
          <p className="mt-3 text-ink-2">
            {entry ? facts.join(" · ") : "Trag auf der Fachseite deinen Klausurtermin ein, dann siehst du hier, was zuerst dran ist."}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <ButtonLink href={`/s/${subject.id}/practice?mode=smart`}>Jetzt üben</ButtonLink>
            <Link href={`/s/${subject.id}`} className="text-sm font-semibold text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
              Kapitel und Klausuren
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

function GoalLine({ today, goal }: { today: number; goal: number }) {
  return (
    <>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">Tagesziel</span>
        <span className="text-sm tabular-nums text-muted">
          <span className="font-semibold text-ink">{today}</span> von {goal}
        </span>
      </p>
      <Bar value={today / goal} color="var(--good)" className="mt-2.5" />
      <p className="mt-2 text-sm text-muted">{today >= goal ? "Geschafft, der Rest ist Bonus." : `Noch ${goal - today} Antworten`}</p>
    </>
  );
}

/**
 * Eine Zeile je Fach, überall gleich aufgebaut: Symbol, Name mit Umfang, Klausur und Stand. Den Termin trägt jede Person
 * selbst ein; ohne Termin bleibt die Spalte leer, nach der Klausur steht dort ein Haken.
 */
function SubjectRow({ summary, st, entry, done }: { summary: SubjectSummary; st: Stats; /** gesetzt = Klausur steht an */ entry?: PlanEntry; done: boolean }) {
  const { subject } = summary;
  const due = st.due + st.cardsDue;
  const exam = done ? (
    <span className="inline-flex items-center gap-1 text-good">
      <Check className="size-3.5" strokeWidth={3} /> geschrieben
    </span>
  ) : entry ? (
    <span className={cn("tabular-nums", entry.days <= 7 && "font-semibold text-bad")}>{countdown(entry.days)}</span>
  ) : null;

  return (
    <li>
      <Link
        href={`/s/${subject.id}`}
        className="group -mx-3 grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 rounded-md px-3 py-4 transition-colors hover:bg-surface-2 sm:grid-cols-[1.5rem_minmax(0,1fr)_6.5rem_8rem_1rem]"
      >
        <Icon name={subject.icon} className="size-6" strokeWidth={1.75} style={{ color: tint(subject.color) }} />
        <span className="min-w-0">
          <span className="block truncate font-semibold sm:text-[17px]">{subject.name}</span>
          <span className="block truncate text-sm text-muted">
            {subject.lectures.length} Kapitel · {summary.items.length} Fragen
            {!done && due > 0 && ` · ${due} fällig`}
            {subject.demo && " · Demo-Inhalte"}
          </span>
          {exam && <span className="mt-0.5 block text-sm text-muted sm:hidden">Klausur {exam}</span>}
        </span>
        <span className="hidden text-sm text-muted sm:block">{exam}</span>
        <span className="w-16 sm:w-auto">
          <span className="block text-right text-sm font-semibold tabular-nums sm:text-left">{Math.round(st.readiness * 100)} %</span>
          <Bar value={st.readiness} color={tint(subject.color)} className="mt-1.5" />
        </span>
        <ArrowRight className="hidden size-4 text-muted transition group-hover:translate-x-0.5 sm:block" />
      </Link>
    </li>
  );
}

/** Klausur ohne Fach in der App: schlichte Zeile ohne Statistik */
function ExternalExam({ e }: { e: PlanEntry }) {
  const soon = e.days <= 7;
  return (
    <li className="flex items-center gap-4 py-3 text-sm">
      <CalendarClock className="mx-1 size-4 shrink-0 text-muted" />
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
            aria-label="Vorherige Seite"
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
