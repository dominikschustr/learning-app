"use client";

import { ArrowLeft, ArrowRight, BookOpen, Bookmark, ClipboardCheck, FileText, Layers, LayoutGrid, ListChecks, LockKeyhole, MessageCircleQuestion, NotebookPen, ScrollText, Sigma, Table2, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { isLockedHref } from "@/lib/access";
import { chapterFormat } from "@/lib/exam";
import { LEVEL_NAMES, subjectStats, type ChapterStats } from "@/lib/progress";
import { inOwnSet, type QuestionType, type SubjectSummary } from "@/lib/schema";
import { highlightedIn, splitMarks, useHighlightIndex } from "@/lib/highlights";
import { chapterBests, examScore, markedIds, useApp, useHydrated } from "@/lib/store";
import { useMobile } from "@/lib/useMobile";
import { useNow } from "@/lib/useNow";
import { statusCounts, type ItemState, type ItemStatus } from "@/lib/srs";
import { taskSetHref } from "@/lib/tasksets";
import { cn, itemKey, pct, tint } from "@/lib/utils";
import { PaperChoice, type PaperChoiceTarget } from "./PaperChoice";
import { useAccessState } from "./Paywall";
import { ButtonLink, Chip, LinkRow, ProgressRing, Skeleton } from "./ui";

export function ChapterView({ summary, chapterId }: { summary: SubjectSummary; chapterId: string }) {
  const hydrated = useHydrated();
  if (!hydrated) return <Skeleton className="h-96" />;
  return <Inner summary={summary} chapterId={chapterId} />;
}

/** Kleiner Level-Ring mit Levelnummer – auch im Lernpfad verwendet. */
export function LevelBadge({ ch, color, size = 56 }: { ch: ChapterStats; color: string; size?: number }) {
  const done = ch.level.level === 5;
  return (
    <ProgressRing value={done ? 1 : ch.level.progress} size={size} stroke={Math.max(4, size / 12)} color={done ? "var(--good)" : color}>
      {done ? (
        <Trophy className="text-good" style={{ width: size / 2.6, height: size / 2.6 }} />
      ) : (
        <span className="display tabular-nums" style={{ fontSize: size / 3 }}>
          {ch.level.level}
        </span>
      )}
    </ProgressRing>
  );
}

function Inner({ summary, chapterId }: { summary: SubjectSummary; chapterId: string }) {
  const { subject } = summary;
  const s = useApp();
  const now = useNow();
  const mobile = useMobile();
  const st = subjectStats(summary, s.items, s.cards, now, chapterBests(s.exams, subject.id));
  const index = subject.lectures.findIndex((l) => l.id === chapterId);
  const ch = st.lectures[index];
  const prev = subject.lectures[index - 1];
  const next = subject.lectures[index + 1];
  const base = `/s/${subject.id}`;
  const [code, ...rest] = ch.title.split(" · ");
  const title = rest.join(" · ") || ch.title;
  const [paperChoice, setPaperChoice] = useState<PaperChoiceTarget | null>(null);

  const tests = s.exams.filter((e) => e.subjectId === subject.id && e.lecture === chapterId).toReversed();
  const fmt = chapterFormat(summary.items, chapterId, subject.examFormat);
  const testCount = fmt.short + fmt.mc + fmt.tf;

  const byType = (t: QuestionType) => summary.items.filter((i) => i.lecture === chapterId && i.type === t).length;
  const calcCount = summary.items.filter((i) => i.lecture === chapterId && i.calc).length;

  const hasText = summary.texts.includes(chapterId);
  const cMarks = markedIds(s.marks, "c", subject.id);
  const markedC = summary.cards.filter((c) => c.lecture === chapterId && cMarks.has(c.id)).length;
  // markierte Fragen dieses Kapitels – deine und die der Lerngruppe getrennt (auch Klausuraufgaben)
  const { mine: myMarks, others: otherMarks } = splitMarks(highlightedIn(useHighlightIndex(), subject.id));
  const inChapter = new Set([...summary.items, ...summary.paperItems].filter((i) => i.lecture === chapterId).map((i) => i.id));
  const markedQ = [...inChapter].filter((id) => myMarks.has(id)).length;
  const othersQ = [...inChapter].filter((id) => otherMarks.has(id)).length;
  const checkups = summary.items.filter((i) => i.lecture === chapterId && i.checkup);
  const checkupStatus = statusCounts(checkups.map((i) => s.items[itemKey(subject.id, i.id)]));
  const mcSet = summary.items.filter((i) => i.lecture === chapterId && i.mcSet);
  const mcStatus = statusCounts(mcSet.map((i) => s.items[itemKey(subject.id, i.id)]));
  const quiz = summary.items.filter((i) => i.lecture === chapterId && i.quiz);
  const quizStatus = statusCounts(quiz.map((i) => s.items[itemKey(subject.id, i.id)]));
  const tutorial = summary.items.filter((i) => i.lecture === chapterId && i.tutorial);
  const tutorialStatus = statusCounts(tutorial.map((i) => s.items[itemKey(subject.id, i.id)]));
  // „Üben“ ohne Multiple-Choice-Set, Quiz und Übungsblätter – die haben eigene Kacheln
  const practicePool = summary.items.filter((i) => i.lecture === chapterId && !inOwnSet(i));
  const practiceSeen = practicePool.filter((i) => s.items[itemKey(subject.id, i.id)]).length;
  const paperQs = summary.paperItems.filter((i) => i.lecture === chapterId);
  const paperStatus = statusCounts(paperQs.map((i) => s.items[itemKey(subject.id, i.id)]));
  const slides = subject.look === "slides";
  // Ohne vollen Zugang: Schloss an allem, was zur Paywall führt
  const free = useAccessState(subject.id) === "free";
  const locked = (href: string) => free && isLockedHref(href, subject.lectures[0].id);
  // Nachschlagen und Lesezeichen: schmale Links über den Übungs-Kacheln
  const links = [
    { href: taskSetHref(subject.id, "all", chapterId), icon: Table2, label: "Exercise table" },
    ...(hasText
      ? [{ href: `${base}/c/${chapterId}/text`, icon: ScrollText, label: slides ? "Summary" : "Reading" }]
      : []),
    ...(summary.formulas.includes(chapterId) ? [{ href: `${base}/formulas#${chapterId}`, icon: Sigma, label: "Formulas" }] : []),
    ...(summary.frameworks.includes(chapterId)
      ? [{ href: `${base}/frameworks#${chapterId}`, icon: LayoutGrid, label: "Frameworks" }]
      : []),
    ...(markedQ
      ? [
          {
            href: `${base}/practice?mode=marked&lecture=${chapterId}`,
            icon: Bookmark,
            label: `${markedQ} ${markedQ === 1 ? "question" : "questions"} marked by you`,
          },
        ]
      : []),
    ...(othersQ
      ? [
          {
            href: `${base}/practice?mode=others&lecture=${chapterId}`,
            icon: Users,
            label: `${othersQ} marked by others`,
          },
        ]
      : []),
    ...(markedC
      ? [
          {
            href: `${base}/cards?marked=1&lecture=${chapterId}`,
            icon: Bookmark,
            label: `${markedC} ${markedC === 1 ? "marked card" : "marked cards"}`,
          },
        ]
      : []),
  ];
  const actions: { href: string; icon: typeof BookOpen; title: string; meta: string; note?: string; onClick?: () => void }[] = [
    {
      href: `${base}/practice?mode=lecture&lecture=${chapterId}`,
      icon: BookOpen,
      title: "Practise",
      meta: `${practiceSeen}/${practicePool.length} seen`,
    },
    {
      href: `${base}/cards?lecture=${chapterId}`,
      icon: Layers,
      title: "Flashcards",
      meta: `${Math.round(ch.cardMastery * 100)}% secure`,
    },
    ...(checkups.length
      ? [
          {
            href: `${base}/practice?mode=checkup&lecture=${chapterId}`,
            icon: ClipboardCheck,
            title: "Check-up questions",
            meta: `${checkupStatus.first + checkupStatus.recovered}/${checkups.length} correct`,
          },
        ]
      : []),
    ...(quiz.length && subject.quizScope === "chapter"
      ? [
          {
            href: subject.quizTable ? taskSetHref(subject.id, "quiz", chapterId) : `${base}/practice?mode=quiz&lecture=${chapterId}`,
            icon: MessageCircleQuestion,
            title: subject.quizLabel,
            meta: `${quizStatus.first + quizStatus.recovered}/${quiz.length} correct`,
            note: subject.quizNote,
          },
        ]
      : []),
    ...(tutorial.length
      ? [
          {
            href: taskSetHref(subject.id, "tutorial", chapterId),
            icon: NotebookPen,
            title: subject.tutorialLabel,
            meta: `${tutorialStatus.first + tutorialStatus.recovered}/${tutorial.length} correct`,
            note: subject.tutorialNote,
          },
        ]
      : []),
    ...(mcSet.length
      ? [
          {
            href: `${base}/practice?mode=mc&lecture=${chapterId}`,
            icon: ListChecks,
            title: subject.mcLabel,
            meta: `${mcStatus.first + mcStatus.recovered}/${mcSet.length} correct`,
            note: subject.mcNote,
          },
        ]
      : []),
    ...(paperQs.length
      ? [
          {
            href: `${base}/practice?mode=papers&lecture=${chapterId}&order=random`,
            icon: ScrollText,
            title: "Exam questions",
            meta: `${paperQs.length - paperStatus.new} done · ${paperStatus.new} open`,
            // statt direkt loszulegen: zufällig üben oder aus der Tabelle wählen
            onClick: () =>
              setPaperChoice({
                id: chapterId,
                label: `Chapter ${index + 1} · ${code}`,
                title,
                total: paperQs.length,
                open: paperStatus.new,
              }),
          },
        ]
      : []),
    {
      href: `${base}/exam?chapter=${chapterId}`,
      icon: FileText,
      title: "Chapter test",
      meta: ch.testBest ? `Best score ${pct(ch.testBest)}` : `${testCount} questions · ${fmt.minutes} min`,
    },
  ];

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <Link
        href={base}
        className="inline-flex items-center gap-1 self-start text-sm font-medium text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" /> {subject.name}
      </Link>

      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">
            Chapter {index + 1} of {subject.lectures.length} · {code}
          </p>
          <h1 className="display mt-1 text-3xl sm:mt-2 sm:text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-muted max-sm:hidden">
            {[
              [byType("mc"), "multiple choice"],
              [byType("tf"), "true/false"],
              [calcCount, calcCount === 1 ? "calculation" : "calculations"],
              [byType("short") - calcCount, "short answer"],
              [ch.cards, ch.cards === 1 ? "flashcard" : "flashcards"],
            ]
              .filter(([n]) => n)
              .map(([n, label]) => `${n} ${label}`)
              .join(" · ")}
          </p>
        </div>
      </header>

      <section>
        <div className={cn("grid grid-cols-2 gap-2 sm:gap-3", actions.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
          {actions.map((a) => (
            <div key={a.title}>
              <Link
                href={a.href}
                onClick={
                  a.onClick &&
                  ((e) => {
                    e.preventDefault();
                    a.onClick?.();
                  })
                }
                title={a.note}
                className="card group flex h-full flex-col p-3 sm:p-5"
              >
                <a.icon className="size-6" strokeWidth={1.75} style={{ color: tint(subject.color) }} />
                <span className="mt-2 font-semibold leading-snug sm:mt-4 sm:text-lg">{a.title}</span>
                <span className="mt-auto flex items-center justify-between pt-1 text-xs text-muted sm:pt-3">
                  {a.meta}
                  {locked(a.href) ? (
                    <LockKeyhole className="size-4" aria-label="Included with the full semester" />
                  ) : (
                    <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                  )}
                </span>
              </Link>
            </div>
          ))}
        </div>
        <LinkRow links={links.map((l) => (locked(l.href) ? { ...l, icon: LockKeyhole } : l))} color={tint(subject.color)} className="mt-3" />
        <PaperChoice subjectId={subject.id} target={paperChoice} color={subject.color} onClose={() => setPaperChoice(null)} />
      </section>

      {/* Ein Block für den Stand: Level des Kapitels, darunter Fragen und Karten nach Bearbeitungsstand */}
      <section className="card p-4 sm:p-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <LevelBadge ch={ch} color={tint(subject.color)} size={mobile ? 64 : 88} />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Chapter level {ch.level.level} / 5</p>
            <h2 className="display mt-0.5 text-2xl">{ch.level.name}</h2>
            <p className="mt-1 text-sm text-ink-2">{ch.level.hint}</p>
            <div className="mt-3 flex gap-1.5 max-sm:hidden">
              {LEVEL_NAMES.slice(1).map((name, i) => {
                const lvl = i + 1;
                const reached = ch.level.level >= lvl;
                return (
                  <div key={name} className="flex-1">
                    <div
                      className="h-1.5 rounded-full"
                      style={{ background: reached ? (lvl === 5 ? "var(--good)" : subject.color) : "var(--line)" }}
                    />
                    <p className={cn("mt-1.5 text-[11px]", reached ? "font-semibold text-ink" : "text-muted")}>{name}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="mt-5 grid gap-5 border-t border-line pt-5 sm:grid-cols-2 sm:gap-8">
          <StatusCard
            title="Practice questions"
            states={summary.items.filter((i) => i.lecture === chapterId).map((i) => s.items[itemKey(subject.id, i.id)])}
            labels={QUESTION_LABELS}
            color={tint(subject.color)}
            newHref={`${base}/practice?mode=new&lecture=${chapterId}`}
            wrongHref={`${base}/practice?mode=wrong&lecture=${chapterId}`}
            noun={["question", "questions"]}
          />
          <StatusCard
            title="Flashcards"
            states={summary.cards.filter((c) => c.lecture === chapterId).map((c) => s.cards[itemKey(subject.id, c.id)])}
            labels={CARD_LABELS}
            color={tint(subject.color)}
            newHref={`${base}/cards?filter=new&lecture=${chapterId}`}
            wrongHref={`${base}/cards?filter=wrong&lecture=${chapterId}`}
            noun={["card", "cards"]}
          />
        </div>
      </section>

      {tests.length > 0 && (
        <section>
          <h2 className="display mb-3 text-2xl">Chapter tests</h2>
          <div className="card divide-y divide-line">
            {tests.slice(0, 6).map((e) => {
              const sc = examScore(e);
              return (
                <Link key={e.id} href={`${base}/exam?review=${e.id}`} className="flex items-center gap-4 p-4 hover:bg-surface-2/60">
                  <span
                    className="display w-14 text-2xl tabular-nums"
                    style={{ color: sc.score >= 0.8 ? "var(--good)" : sc.score >= 0.5 ? "var(--ink)" : "var(--bad)" }}
                  >
                    {Math.round(sc.score * 100)}
                  </span>
                  <span className="flex-1 text-sm">
                    <span className="block font-semibold">
                      {sc.correct}/{sc.total} correct
                      {sc.score >= 0.8 && <Chip className="ml-2 border-good/40 text-good">passed</Chip>}
                    </span>
                    <span className="text-muted">
                      {new Date(e.finishedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </span>
                  <ArrowRight className="size-4 text-muted" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <nav className="flex justify-between gap-3 border-t border-line pt-6">
        {prev ? (
          <ButtonLink variant="ghost" href={`${base}/c/${prev.id}`}>
            <ArrowLeft className="size-4" /> Chapter {index}
          </ButtonLink>
        ) : (
          <span />
        )}
        {next ? (
          <ButtonLink variant="secondary" href={`${base}/c/${next.id}`}>
            Chapter {index + 2}{" "}
            {locked(`${base}/c/${next.id}`) ? (
              <LockKeyhole className="size-4" aria-label="Included with the full semester" />
            ) : (
              <ArrowRight className="size-4" />
            )}
          </ButtonLink>
        ) : (
          <ButtonLink href={`${base}/exam`}>
            Go to the final test <ArrowRight className="size-4" />
          </ButtonLink>
        )}
      </nav>
    </div>
  );
}

const QUESTION_LABELS: Record<ItemStatus, string> = {
  first: "Correct first time",
  recovered: "Correct after a mistake",
  wrong: "Last wrong",
  new: "Not worked on yet",
};

const CARD_LABELS: Record<ItemStatus, string> = {
  first: "Known first time",
  recovered: "Known later",
  wrong: "Last not known",
  new: "Not worked on yet",
};

const STATUS_ORDER: ItemStatus[] = ["first", "recovered", "wrong", "new"];

/** Aufteilung der Fragen/Karten eines Kapitels nach Bearbeitungsstand, mit Direktstart für neue und falsche. */
function StatusCard({
  title,
  states,
  labels,
  color,
  newHref,
  wrongHref,
  noun,
}: {
  title: string;
  states: (ItemState | undefined)[];
  labels: Record<ItemStatus, string>;
  color: string;
  newHref: string;
  wrongHref: string;
  noun: [string, string];
}) {
  const counts = statusCounts(states);
  const total = states.length;
  const seen = total - counts.new;
  const colors: Record<ItemStatus, string> = {
    first: "var(--good)",
    recovered: color,
    wrong: "var(--bad)",
    new: "var(--line-strong)",
  };
  const n = (k: number) => `${k} ${k === 1 ? noun[0] : noun[1]}`;

  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <span className="text-sm tabular-nums text-muted">
          {seen} / {total} seen
        </span>
      </div>

      <div className="mt-2.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        {STATUS_ORDER.map((k) =>
          counts[k] ? (
            <div
              key={k}
              className="h-full transition-[width] duration-700"
              style={{ width: `${(counts[k] / Math.max(1, total)) * 100}%`, background: colors[k] }}
            />
          ) : null,
        )}
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {STATUS_ORDER.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full" style={{ background: colors[k] }} />
            {labels[k]} <span className="font-semibold tabular-nums text-ink-2">{counts[k]}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-wrap gap-2 pt-3">
        {counts.new > 0 && (
          <ButtonLink variant="secondary" href={newHref}>
            New only · {n(counts.new)}
          </ButtonLink>
        )}
        {counts.wrong > 0 && (
          <ButtonLink variant="secondary" href={wrongHref}>
            Redo wrong ones · {counts.wrong}
          </ButtonLink>
        )}
        {!counts.new && !counts.wrong && (
          <p className="text-sm text-good">All worked on and last answered correctly.</p>
        )}
      </div>
    </div>
  );
}
