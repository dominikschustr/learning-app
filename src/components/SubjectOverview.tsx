"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Info,
  KeyRound,
  Layers,
  LayoutGrid,
  ListChecks,
  LockKeyhole,
  MessageCircleQuestion,
  NotebookPen,
  Pencil,
  Play,
  RotateCcw,
  Sigma,
  Table2,
  Target,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { PAYWALL } from "@/config";
import { useEffect, useState } from "react";
import { READINESS_TARGET, countdown, daysUntil, examDateFor, examOver, fmtExamDate } from "@/lib/plan";
import { subjectStats, type SubjectStats } from "@/lib/progress";
import type { SubjectSummary } from "@/lib/schema";
import { useAuth } from "@/lib/auth";
import { cloudConfigured } from "@/lib/cloud";
import { GRADE_MAX, toGrade } from "@/lib/readiness";
import { highlightedIn, highlightersOf, splitMarks, useHighlightIndex, useHighlights, whoText } from "@/lib/highlights";
import { chapterBests, examScore, markedIds, useApp, useHydrated, type ExamRecord } from "@/lib/store";
import { LevelBadge } from "./ChapterView";
import { useAccessState } from "./Paywall";
import { PaperChoice, type PaperChoiceTarget } from "./PaperChoice";
import { fmtPoints } from "./Papers";
import { useMobile } from "@/lib/useMobile";
import { useNow } from "@/lib/useNow";
import { isDue, statusCounts } from "@/lib/srs";
import { taskSetHref } from "@/lib/tasksets";
import { cn, itemKey, pct, tint } from "@/lib/utils";
import { Icon } from "./Icon";
import { Bar, ButtonLink, Chip, Skeleton } from "./ui";

export function SubjectOverview({ summary }: { summary: SubjectSummary }) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  return <Inner summary={summary} />;
}

function readinessLabel(r: number) {
  if (r < 0.25) return "Just starting";
  if (r < 0.5) return "On the way";
  if (r < 0.7) return "Solid";
  if (r < 0.85) return "Exam-ready";
  return "Very secure";
}

type Tab = "chapters" | "exams" | "training";
const TABS: Tab[] = ["chapters", "exams", "training"];

/** Gewählter Bereich steht im Hash (#exams), damit „Zurück“ aus einer Klausur wieder dort landet. */
function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>(() => {
    const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
    return TABS.includes(h as Tab) ? (h as Tab) : "chapters";
  });
  useEffect(() => {
    const url = tab === "chapters" ? window.location.pathname + window.location.search : `#${tab}`;
    window.history.replaceState(window.history.state, "", url);
  }, [tab]);
  return [tab, setTab];
}

function Inner({ summary }: { summary: SubjectSummary }) {
  const { subject } = summary;
  const s = useApp();
  const now = useNow();
  const st = subjectStats(summary, s.items, s.cards, now, chapterBests(s.exams, subject.id));
  const [tab, setTab] = useTab();
  const base = `/s/${subject.id}`;
  const active = s.activeExam?.subjectId === subject.id ? s.activeExam : null;
  const hasPapers = summary.papers.length > 0;
  const locked = useAccessState(subject.id) === "free";

  return (
    <div className="space-y-6 sm:space-y-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Overview
      </Link>

      {/* Kopf des Fachs: Thema, Klausurtermin und Stand – für jedes Fach gleich aufgebaut */}
      <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-14">
        <div className="min-w-0">
          <Icon name={subject.icon} className="size-8 sm:size-9" strokeWidth={1.75} style={{ color: tint(subject.color) }} />
          <h1 className="display mt-3 text-3xl sm:text-5xl">{subject.name}</h1>
          <p className="mt-3 max-w-xl text-ink-2 max-sm:text-sm">{subject.description}</p>
          <ExamCountdown subjectId={subject.id} date={examDateFor(s.examDates[subject.id])} readiness={st.readiness} now={now} />
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            {locked ? (
              <ButtonLink href={`${base}/c/${subject.lectures[0].id}`}>Start chapter 1</ButtonLink>
            ) : (
              <ButtonLink href={`${base}/practice?mode=smart`}>Recommended session</ButtonLink>
            )}
            <Link
              href={`${base}/insights`}
              className="text-sm font-semibold text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink"
            >
              Mistake analysis
            </Link>
          </div>
        </div>
        <div className="card p-5 lg:self-end">
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-semibold">Where you stand</span>
            <span className="text-sm text-muted">{readinessLabel(st.readiness)}</span>
          </p>
          <p className="display mb-4 mt-2 text-5xl">{Math.round(st.readiness * 100)}%</p>
          <StandBreakdown st={st} color={tint(subject.color)} />
        </div>
      </section>

      {locked && (
        <Link href="/access" className="card group flex items-center gap-3 p-4 text-sm">
          <LockKeyhole className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Chapter 1 is free.</span>{" "}
            <span className="text-muted">Unlock the semester for €{PAYWALL.price} to open everything else.</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
        </Link>
      )}

      {subject.demo && (
        <div className="flex gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-warn" />
          <p>
            <strong>Demo content</strong> – placeholder until the course material is in.
          </p>
        </div>
      )}

      {active && (
        <Link
          href={active.lecture ? `${base}/exam?chapter=${active.lecture}` : `${base}/exam`}
          className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-surface p-4 text-sm font-semibold text-accent"
        >
          <Play className="size-4" /> Resume your {active.paper ? "exam" : active.lecture ? "chapter test" : "final test"}
          <ArrowRight className="ml-auto size-4" />
        </Link>
      )}

      <div>
        <div
          role="tablist"
          aria-label="Sections"
          className="flex gap-6 border-b border-line sm:gap-8"
        >
          {(
            [
              ["chapters", "Chapters", `${st.lectures.filter((l) => l.level.level === 5).length}/${st.lectures.length}`],
              ["exams", hasPapers ? "Exams" : "Final test", hasPapers ? `${st.papersDone}/${summary.papers.length}` : ""],
              ["training", "Training", st.due + st.cardsDue ? String(st.due + st.cardsDue) : ""],
            ] as const
          ).map(([t, label, count]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "-mb-px inline-flex h-11 items-center gap-2 whitespace-nowrap border-b-2 font-semibold transition-colors",
                tab === t ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {label}
              {count && (
                <span
                  className={cn(
                    "text-sm font-normal tabular-nums text-muted",
                    // Auf dem Handy ist nur Platz für die fälligen; die anderen Zahlen stehen schon oben bzw. in der Liste.
                    t !== "training" && "hidden sm:inline",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="mt-5 sm:mt-6" role="tabpanel">
          {tab === "chapters" && <ChaptersTab summary={summary} st={st} locked={locked} />}
          {tab === "exams" && <ExamsTab summary={summary} st={st} />}
          {tab === "training" && <TrainingTab summary={summary} st={st} />}
        </div>
      </div>
    </div>
  );
}

/** Woraus sich der Gesamtstand zusammensetzt: Übungsfragen (Prognose) und bearbeitete Probeklausuren. */
function StandBreakdown({ st, color }: { st: SubjectStats; color: string }) {
  const rows = [
    {
      label: "Practice questions",
      value: st.questionReadiness,
      right: `${Math.round(st.questionReadiness * 100)}%`,
      hint: "Confidence per question type. Multiple choice counts extra, full marks from an average confidence of 80%",
    },
    ...(st.paperWeight
      ? [
          {
            label: "Exams",
            value: st.paperProgress,
            right: `${st.papersDone}/${st.papers.length}`,
            hint: "Share of questions worked on, as a full exam or one by one. Past exams count double",
          },
        ]
      : []),
  ];
  return (
    <div className="w-full max-w-md">
      <div className="grid gap-2.5">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-sm" title={r.hint}>
            <span className="text-ink-2">{r.label}</span>
            <Bar value={r.value} color={color} />
            <span className="text-right tabular-nums text-muted">{r.right}</span>
          </div>
        ))}
      </div>
      {st.paperWeight > 0 && (
        <details className="mt-3 text-xs text-muted">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium hover:text-ink">
            <Info className="size-3.5" /> How is this calculated?
          </summary>
          <p className="mt-1.5">
            {Math.round((1 - st.paperWeight) * 100)}% practice questions + {Math.round(st.paperWeight * 100)}% exams (past exams count double).
            Flashcards don’t count.
          </p>
        </details>
      )}
    </div>
  );
}

/** Kapitel als Lernpfad: Level, Stand der Fragen und der Klausuraufgaben je Kapitel. */
function ChaptersTab({ summary, st, locked }: { summary: SubjectSummary; st: SubjectStats; locked: boolean }) {
  const { subject } = summary;
  const items = useApp((s) => s.items);
  const mobile = useMobile();
  const base = `/s/${subject.id}`;
  return (
    <ol className="card divide-y divide-line px-2 sm:px-3">
      {st.lectures.map((l, i) => {
        const [code, ...rest] = l.title.split(" · ");
        const paperQs = summary.paperItems.filter((p) => p.lecture === l.id);
        const paperDone = paperQs.filter((p) => items[itemKey(subject.id, p.id)]).length;
        // Das Level zeigt schon das Abzeichen links
        const facts = [
          `${l.seen}/${l.total} questions`,
          paperQs.length > 0 && `${paperDone}/${paperQs.length} exam questions`,
          l.testBest > 0 && `Test ${pct(l.testBest)}`,
        ].filter(Boolean);
        return (
          <li key={l.id}>
            <Link
              href={`${base}/c/${l.id}`}
              className="group flex items-center gap-3 rounded-lg px-2 py-3.5 transition-colors hover:bg-surface-2 sm:gap-5 sm:px-3"
            >
              <LevelBadge ch={l} color={tint(subject.color)} size={mobile ? 40 : 46} />
              <span className="min-w-0 flex-1">
                <span className="eyebrow block">
                  Chapter {i + 1} · {code}
                </span>
                <span className="block line-clamp-2 font-semibold leading-snug sm:text-lg">{rest.join(" · ") || l.title}</span>
                <span className="mt-0.5 block truncate text-xs text-muted">{facts.join(" · ")}</span>
              </span>
              <span className="hidden w-28 shrink-0 sm:block">
                <span className="flex justify-between text-xs text-muted">
                  <span>confidence</span>
                  <span className="tabular-nums">{Math.round(l.combined * 100)}%</span>
                </span>
                <Bar value={l.combined} color={tint(subject.color)} className="mt-1" />
              </span>
              {locked && i > 0 ? (
                <LockKeyhole className="size-4 shrink-0 text-muted" aria-label="Included with the full semester" />
              ) : (
                <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** Probeklausuren mit Stand, Klausuraufgaben nach Kapitel und geschriebene Klausuren. */
function ExamsTab({ summary, st }: { summary: SubjectSummary; st: SubjectStats }) {
  const { subject } = summary;
  const s = useApp();
  const base = `/s/${subject.id}`;
  const f = subject.examFormat;
  // Klick auf ein Kapitel unter „Klausuraufgaben nach Kapitel“: zufällig üben oder aus der Tabelle wählen
  const [paperChoice, setPaperChoice] = useState<PaperChoiceTarget | null>(null);
  const exams = s.exams.filter((e) => e.subjectId === subject.id && !e.lecture).toReversed();
  const progress = new Map(st.papers.map((p) => [p.id, p.progress]));
  const bestOf = (id: string) =>
    exams.filter((e) => e.paper === id).reduce((b, e) => Math.max(b, examScore(e).score), -1);
  const shown = summary.papers;
  const paperChapters = subject.lectures
    .map((l, i) => {
      const qs = summary.paperItems.filter((p) => p.lecture === l.id);
      const c = statusCounts(qs.map((p) => s.items[itemKey(subject.id, p.id)]));
      return { id: l.id, n: i + 1, code: l.title.split(" · ")[0], name: l.title.split(" · ").slice(1).join(" · "), total: qs.length, done: qs.length - c.new, open: c.new };
    })
    .filter((c) => c.total > 0);

  return (
    <div className="space-y-8">
      {shown.length > 0 ? (
        <section>
          <SectionHead
            title="Exams"
            sub={`${st.papersDone} of ${shown.length} fully worked through`}
            link={{ href: `${base}/exam`, icon: FileText, label: "All exams" }}
            color={subject.color}
          />
          <div className="card divide-y divide-line">
            {shown.map((p) => {
              const prog = progress.get(p.id) ?? 0;
              const best = bestOf(p.id);
              const alt = p.kind === "altklausur";
              return (
                <Link
                  key={p.id}
                  href={`${base}/exam#paper-${p.id}`}
                  className="group flex items-center gap-3 p-3 hover:bg-surface-2/60 sm:gap-4 sm:p-4"
                >
                  <span className="shrink-0 max-sm:hidden" style={{ color: prog >= 1 ? "var(--good)" : tint(subject.color) }}>
                    {prog >= 1 ? <CheckCircle2 className="size-5" /> : alt ? <History className="size-5" /> : <FileText className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug sm:truncate">{p.title}</span>
                    <span className="block text-xs text-muted">
                      {alt ? "Past exam" : "Written for this app"} · {p.minutes} min · {fmtPoints(p.points)} pts
                    </span>
                  </span>
                  <span className="w-20 shrink-0 text-right text-xs sm:w-32">
                    {best >= 0 ? (
                      <span className="font-semibold tabular-nums" style={{ color: scoreColor(best) }}>
                        <span className="max-sm:hidden">Best score </span>
                        {pct(best)}
                      </span>
                    ) : prog >= 1 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-good">
                        <CheckCircle2 className="size-3.5 sm:hidden" /> all questions done
                      </span>
                    ) : prog > 0 ? (
                      <>
                        <span className="tabular-nums text-ink-2">{pct(prog)} done</span>
                        <Bar value={prog} color={subject.color} className="mt-1" />
                      </>
                    ) : (
                      <span className="text-muted">open</span>
                    )}
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        </section>
      ) : (
        <Link
          href={`${base}/exam`}
          className="group flex items-center gap-4 rounded-lg bg-ink p-4 pr-5 text-bg"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-bg/10">
            <Trophy className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium opacity-60">
              Final test · {f.name}
            </span>
            <span className="block font-semibold sm:text-lg">Questions from all {st.lectures.length} chapters</span>
            <span className="mt-0.5 block text-xs opacity-70">
              {f.short + f.mc + f.tf} questions · {f.minutes} min
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 opacity-70 transition group-hover:translate-x-0.5" />
        </Link>
      )}

      {paperChapters.length > 0 && (
        <section>
          <SectionHead
            title="Exam questions by chapter"
            sub="Practise single questions from the exams. They count towards the exams too"
            link={{ href: `${base}/exam?view=tasks`, icon: Table2, label: "Question table" }}
            color={subject.color}
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {paperChapters.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() =>
                  setPaperChoice({ id: c.id, label: `Chapter ${c.n} · ${c.code}`, title: c.name, total: c.total, open: c.open })
                }
                className="card group flex flex-col p-3 text-left sm:p-4"
              >
                <span className="eyebrow">Chapter {c.n} · {c.code}</span>
                <span className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">{c.name}</span>
                <span className="mt-auto pt-2">
                  <Bar value={c.done / c.total} color={subject.color} />
                  <span className="mt-1 block text-xs text-muted">
                    <span className="font-semibold text-ink-2">{c.done}</span>/{c.total} done
                  </span>
                </span>
              </button>
            ))}
          </div>
          <PaperChoice subjectId={subject.id} target={paperChoice} color={subject.color} onClose={() => setPaperChoice(null)} />
        </section>
      )}

      {exams.length > 0 && <ExamHistory exams={exams} summary={summary} />}
    </div>
  );
}

function ExamHistory({ exams, summary }: { exams: ExamRecord[]; summary: SubjectSummary }) {
  const base = `/s/${summary.subject.id}`;
  const best = exams.reduce((b, e) => Math.max(b, examScore(e).score), 0);
  return (
    <section>
      <h2 className="display mb-3 text-xl sm:text-2xl">History</h2>
      <div className="card divide-y divide-line">
        {exams.slice(0, 6).map((e) => {
          const sc = examScore(e);
          return (
            <Link key={e.id} href={`${base}/exam?review=${e.id}`} className="flex items-center gap-4 p-4 hover:bg-surface-2/60">
              <span className="display w-14 text-2xl tabular-nums" style={{ color: scoreColor(sc.score) }}>
                {Math.round(sc.score * 100)}
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-semibold">
                  {e.paper
                    ? `${summary.papers.find((p) => p.id === e.paper)?.title ?? "Exam"} · ${fmtPoints(toGrade(sc.score))}/${GRADE_MAX} pts`
                    : `Final test · ${sc.correct}/${sc.total} correct`}
                  {sc.score === best && <Chip className="ml-2">Best score</Chip>}
                </span>
                <span className="text-muted">
                  {new Date(e.finishedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                  {Math.round(e.durationSec / 60)} min
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Training: oben, was heute fällig ist, darunter Aufgaben, gezieltes Wiederholen und Nachschlagen als Listen. */
function TrainingTab({ summary, st }: { summary: SubjectSummary; st: SubjectStats }) {
  const { subject } = summary;
  const s = useApp();
  const base = `/s/${subject.id}`;
  const qIds = new Set(summary.items.map((i) => i.id));
  const cIds = new Set(summary.cards.map((c) => c.id));
  const markedC = [...markedIds(s.marks, "c", subject.id)].filter((id) => cIds.has(id)).length;
  // Markierte Fragen – deine und die der Lerngruppe (auch reine Klausuraufgaben)
  const markIdx = useHighlightIndex();
  const pIds = new Set([...qIds, ...summary.paperItems.map((p) => p.id)]);
  const { mine, others } = splitMarks(new Map([...highlightedIn(markIdx, subject.id)].filter(([id]) => pIds.has(id))));
  const otherNames = highlightersOf(others, others.keys());
  const groupOn = useAuth((a) => !!a.session) && cloudConfigured();
  const groupState = useHighlights((h) => (h.loadedAt === null && h.status === "loading" ? "loading" : h.status === "error" && h.loadedAt === null ? "error" : "ok"));
  const set = (pick: (i: SubjectSummary["items"][number]) => boolean) => {
    const qs = summary.items.filter(pick);
    const c = statusCounts(qs.map((i) => s.items[itemKey(subject.id, i.id)]));
    return { n: qs.length, meta: `${c.first + c.recovered}/${qs.length} correct` };
  };
  const checkup = set((i) => i.checkup);
  const quiz = set((i) => i.quiz);
  const tutorial = set((i) => i.tutorial);
  const mc = set((i) => i.mcSet);
  const hasTf = summary.items.some((i) => i.type === "tf");
  // Karten mit eigenem Deck (z. B. „Key Frameworks“) haben im Training eine eigene Zeile
  const now = useNow();
  const dueCards = (cs: SubjectSummary["cards"]) => cs.filter((c) => isDue(s.cards[itemKey(subject.id, c.id)], now)).length;
  const newCards = (cs: SubjectSummary["cards"]) => cs.filter((c) => !s.cards[itemKey(subject.id, c.id)]).length;
  const decks = [...new Set(summary.cards.flatMap((c) => (c.deck ? [c.deck] : [])))];
  const plainCards = summary.cards.filter((c) => !c.deck);

  type Row = { href: string; icon: typeof Layers; title: string; note?: string; meta?: string };

  // Oben nur, was heute dran ist: fällige Fragen und fällige Karten
  const today = [
    {
      href: `${base}/practice?mode=due`,
      icon: RotateCcw,
      title: "Review questions",
      count: st.due,
      empty: "No questions are due right now",
    },
    ...(plainCards.length
      ? [
          {
            href: `${base}/cards`,
            icon: Layers,
            title: "Flashcards",
            count: dueCards(plainCards),
            empty: newCards(plainCards) ? `${newCards(plainCards)} new cards waiting` : "No cards are due right now",
          },
        ]
      : []),
  ];

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Questions",
      rows: [
        {
          href: taskSetHref(subject.id, "all"),
          icon: Table2,
          title: "All exercises",
          note: "Filter by chapter and pick",
          meta: `${summary.items.filter((i) => s.items[itemKey(subject.id, i.id)]).length}/${summary.items.length}`,
        },
        ...(quiz.n
          ? [
              {
                // mit Aufgaben-Tabelle: einzelne Aufgaben wählen wie bei den Klausuraufgaben
                href: subject.quizTable ? taskSetHref(subject.id, "quiz") : `${base}/practice?mode=quiz`,
                icon: MessageCircleQuestion,
                title: subject.quizLabel,
                note: subject.quizNote,
                meta: quiz.meta,
              },
            ]
          : []),
        ...(tutorial.n
          ? [{ href: taskSetHref(subject.id, "tutorial"), icon: NotebookPen, title: subject.tutorialLabel, note: subject.tutorialNote, meta: tutorial.meta }]
          : []),
        ...(checkup.n
          ? [{ href: `${base}/practice?mode=checkup`, icon: ClipboardCheck, title: "Check-up questions", note: "Short questions at the end of each chapter", meta: checkup.meta }]
          : []),
        ...(mc.n ? [{ href: `${base}/practice?mode=mc`, icon: ListChecks, title: subject.mcLabel, note: subject.mcNote, meta: mc.meta }] : []),
        ...(hasTf
          ? [
              {
                href: `${base}/blitz`,
                icon: Zap,
                title: "Blitz round",
                note: "60 seconds of true/false",
                meta: s.blitzBest[subject.id] ? `Record ${s.blitzBest[subject.id]}` : undefined,
              },
            ]
          : []),
      ],
    },
    {
      title: "Targeted review",
      rows: [
        {
          href: `${base}/practice?mode=weak`,
          icon: Target,
          title: "Weak spots",
          note: st.seen ? "The questions you’re least sure about" : "Available after a few questions",
        },
        ...decks.map((d) => {
          const cs = summary.cards.filter((c) => c.deck === d);
          return { href: `${base}/cards?deck=${encodeURIComponent(d)}`, icon: KeyRound, title: d, note: `${newCards(cs)} new cards`, meta: `${dueCards(cs)} due` };
        }),
        ...(mine.size
          ? [{ href: `${base}/practice?mode=marked`, icon: Bookmark, title: "Marked by me", meta: String(mine.size) }]
          : []),
        // immer sichtbar, sobald die Lerngruppe verfügbar ist – auch wenn noch niemand etwas markiert hat
        ...(others.size || groupOn
          ? [
              {
                href: `${base}/practice?mode=others`,
                icon: Users,
                title: "Marked by others",
                note: others.size
                  ? whoText(otherNames)
                  : groupState === "loading"
                    ? "Loading …"
                    : groupState === "error"
                      ? "Not available right now"
                      : "None yet",
                meta: others.size ? String(others.size) : undefined,
              },
            ]
          : []),
        ...(markedC ? [{ href: `${base}/cards?marked=1`, icon: Bookmark, title: "Marked cards", meta: String(markedC) }] : []),
      ],
    },
    {
      title: "Look it up",
      rows: [
        ...(summary.formulas.length ? [{ href: `${base}/formulas`, icon: Sigma, title: "Formula overview" }] : []),
        ...(summary.frameworks.length ? [{ href: `${base}/frameworks`, icon: LayoutGrid, title: "Framework overview" }] : []),
        ...(summary.casebook ? [{ href: `${base}/cases`, icon: Briefcase, title: "Case studies" }] : []),
      ],
    },
  ].filter((g) => g.rows.length);
  const [tasks, ...side] = groups;

  return (
    <div className="space-y-6 sm:space-y-8">
      <section>
        <h2 className="display mb-3 text-xl">Due today</h2>
        <div className={cn("grid gap-2 sm:gap-3", today.length > 1 && "sm:grid-cols-2")}>
          {today.map((m) => (
            <Link key={m.href} href={m.href} className="card group flex items-center gap-4 p-4 sm:p-5">
              <m.icon className="size-6 shrink-0" strokeWidth={1.75} style={{ color: tint(subject.color) }} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold sm:text-lg">{m.title}</span>
                <span className={cn("block text-sm", m.count ? "font-semibold text-ink" : "text-muted")}>{m.count ? `${m.count} due` : m.empty}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TrainingList {...tasks} color={subject.color} />
        <div className="grid gap-6">
          {side.map((g) => (
            <TrainingList key={g.title} {...g} color={subject.color} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Übungsmodi als ruhige Liste: Symbol, Titel mit Hinweis, Stand rechts. */
function TrainingList({
  title,
  rows,
  color,
}: {
  title: string;
  rows: { href: string; icon: typeof Layers; title: string; note?: string; meta?: string }[];
  color: string;
}) {
  return (
    <section>
      <h2 className="display mb-3 text-xl">{title}</h2>
      <ul className="card divide-y divide-line overflow-hidden">
        {rows.map((r) => (
          <li key={r.href}>
            <Link href={r.href} className="group flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2/60">
              <r.icon className="size-5 shrink-0" style={{ color: tint(color) }} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{r.title}</span>
                {r.note && <span className="block text-xs leading-snug text-muted">{r.note}</span>}
              </span>
              {r.meta && <span className="shrink-0 text-sm tabular-nums text-muted">{r.meta}</span>}
              <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionHead({
  title,
  sub,
  link,
  color,
}: {
  title: string;
  sub: string;
  link: { href: string; icon: typeof FileText; label: string };
  color: string;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="display text-xl sm:text-2xl">{title}</h2>
        <p className="mt-1 text-sm text-muted">{sub}</p>
      </div>
      <Link href={link.href} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <link.icon className="size-4" style={{ color: tint(color) }} /> {link.label}
      </Link>
    </div>
  );
}

const scoreColor = (x: number) => (x >= 0.8 ? "var(--good)" : x >= 0.5 ? "var(--ink)" : "var(--bad)");

/**
 * Klausurtermin mit Countdown und Lerntempo. Den Termin trägt jede Person selbst ein (gilt für das eigene Konto);
 * ab 12 Uhr am Klausurtag ist die Klausur geschrieben.
 */
function ExamCountdown({
  subjectId,
  date,
  readiness,
  now,
}: {
  subjectId: string;
  /** eigener Termin, undefined = keiner */
  date?: string;
  readiness: number;
  now: number;
}) {
  const setExamDate = useApp((s) => s.setExamDate);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (editing) {
    const save = () => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(draft)) setExamDate(subjectId, draft);
      setEditing(false);
    };
    return (
      <form
        className="mt-4 flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="inline-flex items-center gap-1.5 font-semibold">
          <CalendarClock className="size-4" /> Exam on
          <input
            type="date"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            required
            className="h-9 rounded-lg border border-line bg-surface px-2 font-normal tabular-nums text-ink"
          />
        </label>
        <button type="submit" className="h-9 rounded-md bg-ink px-4 font-semibold text-bg">
          Save
        </button>
        <button type="button" onClick={() => setEditing(false)} className="h-9 rounded-md px-3 font-semibold text-muted hover:text-ink">
          Cancel
        </button>
        {date && (
          <button
            type="button"
            onClick={() => {
              setExamDate(subjectId, "");
              setEditing(false);
            }}
            className="h-9 rounded-md px-3 text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Remove date
          </button>
        )}
      </form>
    );
  }

  const edit = (
    <button
      type="button"
      onClick={() => {
        setDraft(date ?? "");
        setEditing(true);
      }}
      className="-mx-1 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
      aria-label={date ? "Change exam date" : "Add exam date"}
    >
      <Pencil className="size-3.5" />
      {date ? "Change date" : "Add exam date"}
    </button>
  );

  if (!date) return <p className="mt-4 text-sm">{edit}</p>;

  if (examOver(date, now)) {
    return (
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1 rounded bg-good-soft px-2.5 py-1 text-xs font-semibold text-good">
          <Check className="size-3.5" strokeWidth={3} /> Completed
        </span>
        <span className="text-muted">Exam taken · {fmtExamDate(date, true)}</span>
        {edit}
      </p>
    );
  }

  const days = daysUntil(date, now);
  const need = Math.max(0, READINESS_TARGET - readiness);
  const target = Math.round(READINESS_TARGET * 100);
  let pace: string;
  if (!need) pace = `${target}% goal reached`;
  else {
    const perDay = ((need / Math.max(1, days)) * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 });
    pace = `For ${target}% readiness: +${perDay} points per day`;
  }
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={cn("inline-flex items-center gap-1.5 font-semibold", days <= 7 && "text-bad")}>
        <CalendarClock className="size-4" />
        Exam {fmtExamDate(date, true)} · {countdown(days)}
      </span>
      <span className="text-muted">{pace}</span>
      {edit}
    </p>
  );
}
