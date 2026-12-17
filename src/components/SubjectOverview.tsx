"use client";

import {
  ChartNoAxesColumn,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Briefcase,
  Brain,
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
import { motion } from "motion/react";
import Link from "next/link";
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
import { alpha, cn, itemKey, pct, tint } from "@/lib/utils";
import { Icon } from "./Icon";
import { Bar, ButtonLink, Chip, ProgressRing, Skeleton } from "./ui";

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
  if (r < 0.25) return "Am Anfang";
  if (r < 0.5) return "Auf dem Weg";
  if (r < 0.7) return "Solide";
  if (r < 0.85) return "Prüfungsreif";
  return "Sehr sicher";
}

type Tab = "kapitel" | "klausuren" | "training";
const TABS: Tab[] = ["kapitel", "klausuren", "training"];

/** Gewählter Bereich steht im Hash (#klausuren), damit „Zurück“ aus einer Klausur wieder dort landet. */
function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>(() => {
    const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
    return TABS.includes(h as Tab) ? (h as Tab) : "kapitel";
  });
  useEffect(() => {
    const url = tab === "kapitel" ? window.location.pathname + window.location.search : `#${tab}`;
    window.history.replaceState(window.history.state, "", url);
  }, [tab]);
  return [tab, setTab];
}

function Inner({ summary }: { summary: SubjectSummary }) {
  const { subject } = summary;
  const s = useApp();
  const now = useNow();
  const mobile = useMobile();
  const st = subjectStats(summary, s.items, s.cards, now, chapterBests(s.exams, subject.id));
  const [tab, setTab] = useTab();
  const base = `/s/${subject.id}`;
  const active = s.activeExam?.subjectId === subject.id ? s.activeExam : null;
  const hasPapers = summary.papers.length > 0;
  const locked = useAccessState() === "free";

  return (
    <div className="space-y-6 sm:space-y-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Übersicht
      </Link>

      {/* Kopf des Fachs: Symbol, Thema, Klausurtermin und Stand – für jedes Fach gleich aufgebaut */}
      <section className="card overflow-hidden">
        <div
          className="flex items-center gap-4 p-4 sm:gap-8 sm:p-8"
          style={{ background: `linear-gradient(120deg, ${alpha(subject.color, 0.16)}, ${alpha(subject.color, 0.04)} 70%)` }}
        >
          <div className="min-w-0 flex-1">
            <span
              className="grid size-11 place-items-center rounded-2xl text-white sm:size-14"
              style={{ background: subject.color }}
            >
              <Icon name={subject.icon} className="size-5 sm:size-7" />
            </span>
            <h1 className="display mt-3 text-2xl sm:mt-5 sm:text-4xl">{subject.name}</h1>
            <p className="mt-2 max-w-xl text-sm text-ink-2 max-sm:hidden">{subject.description}</p>
            <ExamCountdown subjectId={subject.id} date={examDateFor(s.examDates[subject.id])} readiness={st.readiness} now={now} />
          </div>
          <ProgressRing value={st.readiness} size={mobile ? 84 : 148} stroke={mobile ? 8 : 12} color={subject.color}>
            <span>
              <span className="display block text-xl tabular-nums sm:text-4xl">{Math.round(st.readiness * 100)} %</span>
              <span className="block text-xs font-medium text-muted max-sm:hidden">{readinessLabel(st.readiness)}</span>
            </span>
          </ProgressRing>
        </div>
        <div className="flex flex-col gap-4 border-t border-line p-4 sm:p-6 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
          <StandBreakdown st={st} color={subject.color} />
          <div className="flex gap-2 max-sm:flex-col sm:flex-wrap lg:shrink-0 lg:justify-end">
            <ButtonLink href={`${base}/practice?mode=smart`}>
              <Brain className="size-4" /> Empfohlene Session
            </ButtonLink>
            <ButtonLink variant="secondary" href={`${base}/insights`}>
              <ChartNoAxesColumn className="size-4" /> Fehleranalyse
            </ButtonLink>
          </div>
        </div>
      </section>

      {locked && (
        <Link href="/zugang" className="card group flex items-center gap-3 p-4 text-sm">
          <LockKeyhole className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Kapitel 1 ist kostenlos.</span>{" "}
            <span className="text-muted">Alles andere öffnest du mit dem vollen Zugang.</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
        </Link>
      )}

      {subject.demo && (
        <div className="flex gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-warn" />
          <p>
            <strong>Demo-Inhalte</strong> – Platzhalter, bis die Vorlesungsunterlagen da sind.
          </p>
        </div>
      )}

      {active && (
        <Link
          href={active.lecture ? `${base}/exam?chapter=${active.lecture}` : `${base}/exam`}
          className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-surface p-4 text-sm font-semibold text-accent"
        >
          <Play className="size-4" /> Laufende {active.paper ? "Probeklausur" : active.lecture ? "Kapiteltest" : "Abschlusstest"}{" "}
          fortsetzen
          <ArrowRight className="ml-auto size-4" />
        </Link>
      )}

      <div>
        <div
          role="tablist"
          aria-label="Bereiche"
          className="flex rounded-full border border-line bg-surface p-1 sm:inline-flex"
        >
          {(
            [
              ["kapitel", "Kapitel", `${st.lectures.filter((l) => l.level.level === 5).length}/${st.lectures.length}`],
              ["klausuren", hasPapers ? "Klausuren" : "Abschlusstest", hasPapers ? `${st.papersDone}/${summary.papers.length}` : ""],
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
                "inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition sm:flex-none sm:px-5",
                tab === t ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2",
              )}
            >
              {label}
              {count && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[11px] tabular-nums",
                    // Auf dem Handy ist nur Platz für die fälligen; die anderen Zahlen stehen schon oben bzw. in der Liste.
                    t !== "training" && "hidden sm:inline",
                    tab === t ? "bg-bg/15" : "bg-surface-2 text-muted",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="mt-5 sm:mt-6" role="tabpanel">
          {tab === "kapitel" && <ChaptersTab summary={summary} st={st} locked={locked} />}
          {tab === "klausuren" && <ExamsTab summary={summary} st={st} />}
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
      label: "Übungsfragen",
      value: st.questionReadiness,
      right: `${Math.round(st.questionReadiness * 100)} %`,
      hint: "Sicherheit je Fragetyp – Multiple Choice zählt extra; ab 80 % Sicherheit im Schnitt voll",
    },
    ...(st.paperWeight
      ? [
          {
            label: "Probeklausuren",
            value: st.paperProgress,
            right: `${st.papersDone}/${st.papers.length}`,
            hint: "Anteil bearbeiteter Aufgaben – ganze Klausur oder einzeln; Altklausuren zählen doppelt",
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
        <p className="mt-2 text-xs text-muted">
          Gesamt = {Math.round((1 - st.paperWeight) * 100)} % Übungsfragen + {Math.round(st.paperWeight * 100)} %
          Probeklausuren (Altklausuren doppelt). Karteikarten zählen nicht.
        </p>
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
    <ol className="relative space-y-2 sm:space-y-3">
      <span className="absolute bottom-6 left-[2.15rem] top-6 w-px bg-line-strong sm:left-[2.6rem]" aria-hidden />
      {st.lectures.map((l, i) => {
        const [code, ...rest] = l.title.split(" · ");
        const paperQs = summary.paperItems.filter((p) => p.lecture === l.id);
        const paperDone = paperQs.filter((p) => items[itemKey(subject.id, p.id)]).length;
        const facts = [
          `Level ${l.level.level} · ${l.level.name}`,
          `${l.seen}/${l.total} Fragen`,
          paperQs.length > 0 && `${paperDone}/${paperQs.length} Klausuraufgaben`,
          l.testBest > 0 && `Test ${pct(l.testBest)}`,
        ].filter(Boolean);
        return (
          <motion.li
            key={l.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.04 }}
            className="relative"
          >
            <Link
              href={`${base}/c/${l.id}`}
              className="card group flex items-center gap-3 p-3 pr-4 transition hover:-translate-y-0.5 sm:gap-4 sm:p-4 sm:pr-5"
            >
              <span className="rounded-full bg-surface">
                <LevelBadge ch={l} color={subject.color} size={mobile ? 44 : 56} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="eyebrow block">
                  Kapitel {i + 1} · {code}
                </span>
                <span className="block line-clamp-2 font-semibold leading-snug sm:text-lg">{rest.join(" · ") || l.title}</span>
                <span className="mt-0.5 block truncate text-xs text-muted">{facts.join(" · ")}</span>
              </span>
              <span className="hidden w-28 shrink-0 sm:block">
                <span className="flex justify-between text-xs text-muted">
                  <span>Sicherheit</span>
                  <span className="tabular-nums">{Math.round(l.combined * 100)} %</span>
                </span>
                <Bar value={l.combined} color={subject.color} className="mt-1" />
              </span>
              {locked && i > 0 ? (
                <LockKeyhole className="size-4 shrink-0 text-muted" aria-label="Nur mit vollem Zugang" />
              ) : (
                <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
              )}
            </Link>
          </motion.li>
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
  // Altklausuren zuerst, die jüngsten oben; danach die neuen Klausuren
  const year = (title: string) => Number(title.match(/\b(19|20)\d{2}\b/)?.[0] ?? 0);
  const shown = [
    ...summary.papers.filter((p) => p.kind === "altklausur").toSorted((a, b) => year(b.title) - year(a.title)),
    ...summary.papers.filter((p) => p.kind !== "altklausur"),
  ];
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
            title="Probeklausuren"
            sub={`${st.papersDone} von ${shown.length} vollständig bearbeitet`}
            link={{ href: `${base}/exam`, icon: FileText, label: "Alle Klausuren" }}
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
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-xl max-sm:hidden"
                    style={
                      prog >= 1
                        ? { background: "var(--good-soft)", color: "var(--good)" }
                        : { background: alpha(subject.color, 0.14), color: tint(subject.color) }
                    }
                  >
                    {prog >= 1 ? <CheckCircle2 className="size-5" /> : alt ? <History className="size-5" /> : <FileText className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug sm:truncate">{p.title}</span>
                    <span className="block text-xs text-muted">
                      {alt ? "Altklausur" : "Neue Klausur"} · {p.minutes} Min · {fmtPoints(p.points)} P.
                    </span>
                  </span>
                  <span className="w-20 shrink-0 text-right text-xs sm:w-32">
                    {best >= 0 ? (
                      <span className="font-semibold tabular-nums" style={{ color: scoreColor(best) }}>
                        <span className="max-sm:hidden">Bestwert </span>
                        {pct(best)}
                      </span>
                    ) : prog >= 1 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-good">
                        <CheckCircle2 className="size-3.5 sm:hidden" /> alle Aufgaben bearbeitet
                      </span>
                    ) : prog > 0 ? (
                      <>
                        <span className="tabular-nums text-ink-2">{pct(prog)} bearbeitet</span>
                        <Bar value={prog} color={subject.color} className="mt-1" />
                      </>
                    ) : (
                      <span className="text-muted">offen</span>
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
          className="group flex items-center gap-4 rounded-[1.25rem] bg-ink p-4 pr-5 text-bg transition hover:-translate-y-0.5"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-bg/10">
            <Trophy className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium opacity-60">
              Abschlusstest · {f.name}
            </span>
            <span className="block font-semibold sm:text-lg">Fragen aus allen {st.lectures.length} Kapiteln</span>
            <span className="mt-0.5 block text-xs opacity-70">
              {f.short + f.mc + f.tf} Fragen · {f.minutes} Min
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 opacity-70 transition group-hover:translate-x-0.5" />
        </Link>
      )}

      {paperChapters.length > 0 && (
        <section>
          <SectionHead
            title="Klausuraufgaben nach Kapitel"
            sub="Einzelne Aufgaben aus den Probeklausuren üben – zählt auch für die Klausuren"
            link={{ href: `${base}/exam?view=tasks`, icon: Table2, label: "Aufgaben-Tabelle" }}
            color={subject.color}
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {paperChapters.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() =>
                  setPaperChoice({ id: c.id, label: `Kapitel ${c.n} · ${c.code}`, title: c.name, total: c.total, open: c.open })
                }
                className="card group flex flex-col p-3 text-left transition hover:-translate-y-0.5 sm:p-4"
              >
                <span className="eyebrow">Kapitel {c.n} · {c.code}</span>
                <span className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">{c.name}</span>
                <span className="mt-auto pt-2">
                  <Bar value={c.done / c.total} color={subject.color} />
                  <span className="mt-1 block text-xs text-muted">
                    <span className="font-semibold text-ink-2">{c.done}</span>/{c.total} bearbeitet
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
      <h2 className="display mb-3 text-xl sm:text-2xl">Verlauf</h2>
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
                    ? `${summary.papers.find((p) => p.id === e.paper)?.title ?? "Probeklausur"} · ${fmtPoints(toGrade(sc.score))}/${GRADE_MAX} P.`
                    : `Abschlusstest · ${sc.correct}/${sc.total} richtig`}
                  {sc.score === best && <Chip className="ml-2">Bestwert</Chip>}
                </span>
                <span className="text-muted">
                  {new Date(e.finishedAt).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                  {Math.round(e.durationSec / 60)} Min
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
    return { n: qs.length, meta: `${c.first + c.recovered}/${qs.length} richtig` };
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
      title: "Fragen wiederholen",
      count: st.due,
      empty: "Gerade ist keine Frage fällig",
    },
    ...(plainCards.length
      ? [
          {
            href: `${base}/cards`,
            icon: Layers,
            title: "Karteikarten",
            count: dueCards(plainCards),
            empty: newCards(plainCards) ? `${newCards(plainCards)} neue Karten warten` : "Gerade ist keine Karte fällig",
          },
        ]
      : []),
  ];

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Aufgaben",
      rows: [
        {
          href: taskSetHref(subject.id, "all"),
          icon: Table2,
          title: "Alle Übungen",
          note: "Nach Kapitel filtern und auswählen",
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
          ? [{ href: `${base}/practice?mode=checkup`, icon: ClipboardCheck, title: "Check-up-Fragen", note: "Kurze Fragen zum Kapitelende", meta: checkup.meta }]
          : []),
        ...(mc.n ? [{ href: `${base}/practice?mode=mc`, icon: ListChecks, title: subject.mcLabel, note: subject.mcNote, meta: mc.meta }] : []),
        ...(hasTf
          ? [
              {
                href: `${base}/blitz`,
                icon: Zap,
                title: "Blitzrunde",
                note: "60 Sekunden True/False",
                meta: s.blitzBest[subject.id] ? `Rekord ${s.blitzBest[subject.id]}` : undefined,
              },
            ]
          : []),
      ],
    },
    {
      title: "Gezielt wiederholen",
      rows: [
        {
          href: `${base}/practice?mode=weak`,
          icon: Target,
          title: "Schwächen",
          note: st.seen ? "Deine unsichersten Fragen" : "Verfügbar nach ein paar Fragen",
        },
        ...decks.map((d) => {
          const cs = summary.cards.filter((c) => c.deck === d);
          return { href: `${base}/cards?deck=${encodeURIComponent(d)}`, icon: KeyRound, title: d, note: `${newCards(cs)} neue Karten`, meta: `${dueCards(cs)} fällig` };
        }),
        ...(mine.size
          ? [{ href: `${base}/practice?mode=marked`, icon: Bookmark, title: "Von mir markiert", meta: String(mine.size) }]
          : []),
        // immer sichtbar, sobald die Lerngruppe verfügbar ist – auch wenn noch niemand etwas markiert hat
        ...(others.size || groupOn
          ? [
              {
                href: `${base}/practice?mode=others`,
                icon: Users,
                title: "Von anderen markiert",
                note: others.size
                  ? whoText(otherNames)
                  : groupState === "loading"
                    ? "Wird geladen …"
                    : groupState === "error"
                      ? "Gerade nicht erreichbar"
                      : "Noch keine",
                meta: others.size ? String(others.size) : undefined,
              },
            ]
          : []),
        ...(markedC ? [{ href: `${base}/cards?marked=1`, icon: Bookmark, title: "Markierte Karten", meta: String(markedC) }] : []),
      ],
    },
    {
      title: "Nachschlagen",
      rows: [
        ...(summary.formulas.length ? [{ href: `${base}/formulas`, icon: Sigma, title: "Formelübersicht" }] : []),
        ...(summary.frameworks.length ? [{ href: `${base}/frameworks`, icon: LayoutGrid, title: "Framework-Übersicht" }] : []),
        ...(summary.casebook ? [{ href: `${base}/cases`, icon: Briefcase, title: "Case Studies" }] : []),
      ],
    },
  ].filter((g) => g.rows.length);
  const [tasks, ...side] = groups;

  return (
    <div className="space-y-6 sm:space-y-8">
      <section>
        <h2 className="display mb-3 text-xl">Heute dran</h2>
        <div className={cn("grid gap-2 sm:gap-3", today.length > 1 && "sm:grid-cols-2")}>
          {today.map((m) => (
            <Link key={m.href} href={m.href} className="card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5 sm:p-5">
              <span
                className="grid size-11 shrink-0 place-items-center rounded-2xl sm:size-12"
                style={m.count ? { background: subject.color, color: "#fff" } : { background: alpha(subject.color, 0.14), color: tint(subject.color) }}
              >
                <m.icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold sm:text-lg">{m.title}</span>
                <span className="block text-sm text-muted">{m.count ? `${m.count} fällig` : m.empty}</span>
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
          <CalendarClock className="size-4" /> Klausur am
          <input
            type="date"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            required
            className="h-9 rounded-lg border border-line bg-surface px-2 font-normal tabular-nums text-ink"
          />
        </label>
        <button type="submit" className="h-9 rounded-full bg-ink px-4 font-semibold text-bg">
          Speichern
        </button>
        <button type="button" onClick={() => setEditing(false)} className="h-9 rounded-full px-3 font-semibold text-muted hover:text-ink">
          Abbrechen
        </button>
        {date && (
          <button
            type="button"
            onClick={() => {
              setExamDate(subjectId, "");
              setEditing(false);
            }}
            className="h-9 rounded-full px-3 text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Termin entfernen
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
      className="-mx-1 inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
      aria-label={date ? "Klausurtermin ändern" : "Klausurtermin eintragen"}
    >
      <Pencil className="size-3.5" />
      {date ? "Termin ändern" : "Klausurtermin eintragen"}
    </button>
  );

  if (!date) return <p className="mt-4 text-sm">{edit}</p>;

  if (examOver(date, now)) {
    return (
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1 rounded-full bg-good-soft px-2.5 py-1 text-xs font-semibold text-good">
          <Check className="size-3.5" strokeWidth={3} /> Abgeschlossen
        </span>
        <span className="text-muted">Klausur geschrieben · {fmtExamDate(date, true)}</span>
        {edit}
      </p>
    );
  }

  const days = daysUntil(date, now);
  const need = Math.max(0, READINESS_TARGET - readiness);
  const target = Math.round(READINESS_TARGET * 100);
  let pace: string;
  if (!need) pace = `Ziel ${target} % erreicht`;
  else {
    const perDay = ((need / Math.max(1, days)) * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 });
    pace = `Für ${target} % Readiness: +${perDay} Punkte pro Tag`;
  }
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={cn("inline-flex items-center gap-1.5 font-semibold", days <= 7 && "text-bad")}>
        <CalendarClock className="size-4" />
        Klausur {fmtExamDate(date, true)} · {countdown(days)}
      </span>
      <span className="text-muted">{pace}</span>
      {edit}
    </p>
  );
}
