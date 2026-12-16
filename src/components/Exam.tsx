"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  LayoutGrid,
  Pause,
  Play,
  Send,
  XCircle,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { chapterFormat, createExam, gradeExam, isAnswered } from "@/lib/exam";
import { XP } from "@/lib/gamification";
import { gradeShortAnswer, selfGrade } from "@/lib/grade";
import { GRADE_MAX, toGrade } from "@/lib/readiness";
import type { Case, Lecture, Question, QuestionType, SubjectContent } from "@/lib/schema";
import { gradeMC, shortPassed, toggleOption } from "@/lib/scoring";
import { examScore, questionCredit, useApp, useHydrated, type ActiveExam, type AnswerEvent, type ExamAnswer, type ExamRecord, type ShortGrade } from "@/lib/store";
import { isMC, tableRun } from "@/lib/tables";
import { announceAll, celebrate } from "@/lib/toast";
import { cn, formatClock, pct } from "@/lib/utils";
import { MarkButton, MarkNote } from "./MarkButton";
import { PaperList, fmtPoints, paperSlots, slotLabel, type PaperSlot } from "./Papers";
import { CaseContext, ChoiceTable, MCView, ShortInput, ShortResult, TFView, answerText, useCaseOf } from "./Questions";
import { SolutionSteps } from "./Solution";
import { Bar, Button, ButtonLink, Chip, ProgressRing, Skeleton } from "./ui";
import { FormulaText } from "./FormulaText";

export function Exam({ content }: { content: SubjectContent }) {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const reviewId = params.get("review");
  const chapter = params.get("chapter");
  const active = useApp((s) => (s.activeExam?.subjectId === content.subject.id ? s.activeExam : null));
  const record = useApp((s) => (reviewId ? s.exams.find((e) => e.id === reviewId) : undefined));

  if (!hydrated) return <Skeleton className="h-96" />;
  if (record) return <Result content={content} record={record} />;
  if (active) return <Running content={content} exam={active} />;
  const lecture = content.subject.lectures.find((l) => l.id === chapter);
  if (!lecture && content.papers.length) return <PaperList content={content} />;
  return <Intro key={lecture?.id ?? "all"} content={content} lecture={lecture} />;
}

const PART_LABEL = { short: "Kurzantwort", mc: "Multiple Choice", tf: "True / False" } as const;

/** Hinweis unter der Anzahl je Fragetyp, abgeleitet aus dem Fragenpool. */
function partHint(t: QuestionType, questions: Question[]): string {
  if (t === "short") {
    const verbs = [...new Set(questions.flatMap((q) => (q.type === "short" ? [q.verb] : [])))];
    return verbs.join(" / ");
  }
  if (t === "mc") {
    const mc = questions.filter((q) => q.type === "mc");
    if (mc.length && mc.every((q) => q.single)) return "genau eine richtig";
    return mc.some((q) => q.single) ? "eine oder mehrere richtig" : "mehrere richtig möglich";
  }
  return "";
}

function Intro({ content, lecture }: { content: SubjectContent; lecture?: Lecture }) {
  const { subject } = content;
  // Fragen nur für Probeklausuren kommen in Kapiteltests und im zufälligen Abschlusstest nicht vor
  const questions = content.questions.filter((q) => !q.paperOnly);
  const f = lecture ? chapterFormat(questions, lecture.id, subject.examFormat) : subject.examFormat;
  const startExam = useApp((s) => s.startExam);
  const allExams = useApp((s) => s.exams);
  const exams = allExams.filter((e) => e.subjectId === subject.id && e.lecture === lecture?.id);
  const best = exams.reduce((b, e) => Math.max(b, examScore(e).score), 0);
  const total = f.short + f.mc + f.tf;

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href={lecture ? `/s/${subject.id}/c/${lecture.id}` : `/s/${subject.id}`}
        className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" /> {lecture ? lecture.title : subject.name}
      </Link>
      <p className="eyebrow mt-8">{lecture ? `Kapiteltest · ${lecture.title}` : `Abschlusstest · ${f.name}`}</p>
      <h1 className="display text-4xl sm:text-5xl mt-2">{lecture ? "Kapiteltest" : `${f.name}-Probelauf`}</h1>
      <p className="mt-3 text-muted">
        {lecture
          ? `${f.minutes} Minuten, kein Feedback bis zur Abgabe. Ab 80 % ist das Kapitel „Gemeistert“.`
          : `Wie in der Prüfung: ${f.minutes} Minuten, kein Feedback bis zur Abgabe, Fragen aus allen ${subject.lectures.length} Kapiteln.`}
      </p>

      <div className="mt-8 grid grid-cols-3 gap-3">
        {f.order.map((t) => [f[t], PART_LABEL[t], partHint(t, questions)] as const).map(([n, label, hint]) => (
          <div key={label} className="card p-4">
            <p className="display text-3xl tabular-nums">{n}</p>
            <p className="mt-1 text-sm font-semibold">{label}</p>
            {hint && <p className="text-xs text-muted">{hint}</p>}
          </div>
        ))}
      </div>

      <ul className="mt-6 space-y-2 text-sm text-ink-2">
        <li className="flex gap-2">
          <Clock className="mt-0.5 size-4 shrink-0 text-muted" /> ca. {Math.round((f.minutes / total) * 10) / 10} Min pro Frage,
          bei Zeitablauf automatische Abgabe; die Uhr lässt sich jederzeit anhalten
        </li>
        <li className="flex gap-2">
          <Flag className="mt-0.5 size-4 shrink-0 text-muted" /> Unsichere Fragen mit der Fahne markieren
        </li>
        <li className="flex gap-2">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted" /> Multiple Choice zählt nur bei exakt richtiger Auswahl
        </li>
      </ul>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button
          className="h-12 px-7 text-base"
          onClick={() => startExam(createExam(subject.id, f, questions, Date.now(), lecture?.id))}
        >
          <Play className="size-4" /> {lecture ? "Kapiteltest starten" : "Abschlusstest starten"}
        </Button>
        {best > 0 && <Chip>Bestwert {pct(best)}</Chip>}
      </div>
    </div>
  );
}

function useTicker(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Running({ content, exam }: { content: SubjectContent; exam: ActiveExam }) {
  const router = useRouter();
  const { subject } = content;
  const byId = useMemo(() => new Map(content.questions.map((q) => [q.id, q])), [content.questions]);
  const caseOf = useCaseOf(content.cases);
  const paper = content.papers.find((p) => p.id === exam.paper);
  const slots = useMemo(() => paperSlots(paper), [paper]);
  const updateExam = useApp((s) => s.updateExam);
  const setExamAnswer = useApp((s) => s.setExamAnswer);
  const discardExam = useApp((s) => s.discardExam);
  const pauseExam = useApp((s) => s.pauseExam);
  const resumeExam = useApp((s) => s.resumeExam);
  const now = useTicker(1000);
  const paused = !!exam.pausedAt;
  const [confirm, setConfirm] = useState(false);
  const [showNav, setShowNav] = useState(false);

  const total = exam.questionIds.length;
  const limit = exam.minutes * 60;
  // pausiert: die Uhr steht beim Zeitpunkt der Pause
  const elapsed = Math.max(0, ((exam.pausedAt ?? now) - exam.startedAt) / 1000);
  const remaining = limit - elapsed;
  const answered = exam.questionIds.filter((id) => isAnswered(exam.answers[id])).length;
  // Zuordnungsaufgaben („Objective oder CPV?“) stehen als eine Ankreuztabelle auf einer Seite
  const run = tableRun(exam.questionIds, exam.current, byId);
  const first = run ? run.start : exam.current;
  const last = run ? run.start + run.ids.length - 1 : exam.current;
  const qid = exam.questionIds[first];
  const q = byId.get(qid);

  const submit = useCallback(() => {
    const { finishExam, answer, bonusXp } = useApp.getState();
    const record = gradeExam(exam, byId, Date.now());
    finishExam(record);
    const events: AnswerEvent[] = [];
    for (const id of record.questionIds) {
      const r = record.results[id];
      if (r === null || r === undefined) continue;
      events.push(answer({ subjectId: subject.id, itemId: id, correct: r, xp: r ? XP.examCorrect : 0 }));
    }
    events.push(bonusXp(XP.examFinish));
    announceAll(events);
    router.replace(`/s/${subject.id}/exam?review=${record.id}`);
  }, [exam, byId, subject.id, router]);

  useEffect(() => {
    if (remaining <= 0) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining <= 0]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || confirm || paused) return;
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      const cur = exam.questionIds[exam.current];
      const question = byId.get(cur);
      const ans = exam.answers[cur];
      if (e.key === "Enter") {
        e.preventDefault();
        updateExam({ current: Math.min(total - 1, last + 1) });
      } else if (run) {
        return; // in der Tabelle ist keine einzelne Zeile ausgewählt
      } else if (question?.type === "mc") {
        const n = Number(e.key);
        const order = exam.optionOrder[cur] ?? question.options.map((o) => o.id);
        if (n >= 1 && n <= order.length) {
          const id = order[n - 1];
          const sel = ans?.kind === "mc" ? ans.selected : [];
          setExamAnswer(cur, { kind: "mc", selected: toggleOption(question, sel, id) });
        }
      } else if (question?.type === "tf" && (e.key === "t" || e.key === "f")) {
        setExamAnswer(cur, { kind: "tf", value: e.key === "t" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exam, byId, confirm, paused, total, run, last, updateExam, setExamAnswer]);

  const go = (i: number) => {
    updateExam({ current: Math.max(0, Math.min(total - 1, i)) });
    setShowNav(false);
  };
  const flagged = exam.flagged.includes(qid);

  // Tempo relativ zum Richtwert
  const expected = elapsed / (limit / total);
  const behind = expected - answered;

  const a = exam.answers[qid];
  const low = remaining < 5 * 60;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 mb-6 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold tabular-nums",
              paused ? "bg-surface-2 text-muted" : remaining < 60 ? "bg-bad text-white" : low ? "bg-warn-soft text-warn" : "bg-surface-2",
            )}
          >
            <Clock className="size-4" /> {formatClock(remaining)}
          </span>
          <Button
            variant="secondary"
            className="h-9 px-3"
            onClick={() => (paused ? resumeExam() : pauseExam())}
            aria-label={paused ? "Uhr weiterlaufen lassen" : "Uhr anhalten"}
            title={paused ? "Weiter" : "Pause"}
          >
            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
            <span className="max-sm:hidden">{paused ? "Weiter" : "Pause"}</span>
          </Button>
          <span className="hidden text-sm text-muted sm:inline">
            {answered}/{total} beantwortet
            {behind > 1.5 && <span className="ml-2 font-semibold text-warn">· {Math.round(behind)} hinter dem Richtwert</span>}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" className="h-9 px-3" disabled={paused} onClick={() => setShowNav((s) => !s)} aria-label="Fragenübersicht">
              <LayoutGrid className="size-4" /> <span className="whitespace-nowrap tabular-nums">{run ? `${first + 1}–${last + 1}` : exam.current + 1}<span className={cn(run && "max-sm:hidden")}>/{total}</span></span>
            </Button>
            <Button className="h-9 px-4" disabled={paused} onClick={() => setConfirm(true)}>
              <Send className="size-4" /> Abgeben
            </Button>
          </div>
        </div>
        <Bar value={answered / total} color={subject.color} className="mt-3 h-1" />

        <AnimatePresence>
          {showNav && !paused && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              {(paper ? paper.parts.map((p, pi) => ({ title: p.title, part: pi })) : [{ title: "", part: -1 }]).map((group) => (
              <div key={group.part}>
              {group.title && <p className="pt-3 text-xs font-semibold text-muted">{group.title}</p>}
              <div className="grid grid-cols-7 gap-1.5 pt-2 sm:grid-cols-11">
                {exam.questionIds.map((id, i) => {
                  if (group.part >= 0 && slots.get(id)?.part !== group.part) return null;
                  const done = isAnswered(exam.answers[id]);
                  const fl = exam.flagged.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => go(i)}
                      className={cn(
                        "relative h-9 rounded-lg border text-sm font-semibold tabular-nums transition",
                        i >= first && i <= last ? "border-ink bg-ink text-bg" : done ? "border-transparent bg-accent/15 text-accent" : "border-line bg-surface",
                      )}
                    >
                      {i + 1}
                      {fl && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-warn" />}
                    </button>
                  );
                })}
              </div>
              </div>
              ))}
              <p className="mt-2 flex gap-4 text-xs text-muted">
                <span>■ beantwortet</span>
                <span className="text-warn">● markiert</span>
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {paused ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-surface-2">
            <Pause className="size-6" />
          </span>
          <h2 className="display mt-5 text-3xl">Pausiert</h2>
          <p className="mt-2 text-sm text-muted">
            Die Uhr steht bei {formatClock(remaining)} Restzeit. Die Fragen sind ausgeblendet, bis es weitergeht.
          </p>
          <Button className="mt-6 h-12 px-7 text-base" onClick={resumeExam}>
            <Play className="size-4" /> Weiter
          </Button>
        </div>
      ) : (
      <>
      {slots.get(qid) && <SlotHeader slot={slots.get(qid)!} />}
      <div className="mb-3 flex items-center justify-between">
        <span className="eyebrow">
          {slots.get(qid)
            ? run
              ? `${slotLabel({ ...slots.get(qid)!, letter: "" })} · ${fmtPoints(run.ids.reduce((s, id) => s + (slots.get(id)?.points ?? 0), 0))} P.`
              : `${slotLabel(slots.get(qid)!)} · ${fmtPoints(slots.get(qid)!.points)} P.`
            : `Frage ${exam.current + 1}`}
        </span>
        <button
          type="button"
          onClick={() =>
            updateExam({ flagged: flagged ? exam.flagged.filter((f) => f !== qid) : [...exam.flagged, qid] })
          }
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold transition",
            flagged ? "bg-warn-soft text-warn" : "text-muted hover:bg-surface-2",
          )}
        >
          <Flag className="size-4" fill={flagged ? "currentColor" : "none"} /> {flagged ? "Markiert" : "Markieren"}
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={qid}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16 }}
        >
          {run && q && (
            <ChoiceTable
              questions={run.ids.map((id) => byId.get(id)).filter(isMC)}
              selected={(x) => selectedOf(exam.answers[x.id])}
              onToggle={(x, id) =>
                setExamAnswer(x.id, { kind: "mc", selected: toggleOption(x, selectedOf(exam.answers[x.id]), id) })
              }
              context={caseOf(q)}
              stickyClass="top-[calc(8.9rem+env(safe-area-inset-top))]"
            />
          )}
          {!run && q?.type === "mc" && (
            <MCView
              q={q}
              order={exam.optionOrder[qid] ?? q.options.map((o) => o.id)}
              selected={a?.kind === "mc" ? a.selected : []}
              onToggle={(id) => {
                const sel = a?.kind === "mc" ? a.selected : [];
                setExamAnswer(qid, { kind: "mc", selected: toggleOption(q, sel, id) });
              }}
              context={caseOf(q)}
            />
          )}
          {q?.type === "tf" && (
            <TFView
              q={q}
              value={a?.kind === "tf" ? a.value : null}
              onChange={(v) => setExamAnswer(qid, { kind: "tf", value: a?.kind === "tf" && a.value === v ? null : v })}
              context={caseOf(q)}
            />
          )}
          {q?.type === "short" && (
            <ShortInput
              q={q}
              text={a?.kind === "short" ? a.text : ""}
              onChange={(text) => setExamAnswer(qid, { kind: "short", text })}
              context={caseOf(q)}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex items-center justify-between">
        <Button variant="secondary" disabled={first === 0} onClick={() => go(first - 1)}>
          <ArrowLeft className="size-4" /> Zurück
        </Button>
        {last < total - 1 ? (
          <Button onClick={() => go(last + 1)}>
            Weiter <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button onClick={() => setConfirm(true)}>
            <Send className="size-4" /> Abgeben
          </Button>
        )}
      </div>
      </>
      )}

      <div className="mt-10 text-center">
        <button
          type="button"
          className="text-xs text-muted underline-offset-2 hover:underline"
          onClick={() => {
            if (window.confirm("Simulation abbrechen? Die Antworten gehen verloren.")) discardExam();
          }}
        >
          Simulation abbrechen
        </button>
      </div>

      <AnimatePresence>
        {confirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-4 backdrop-blur-sm"
            onClick={() => setConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="card w-full max-w-sm p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="display text-2xl">Abgeben?</h2>
              {answered < total ? (
                <p className="mt-2 flex gap-2 text-sm text-ink-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
                  {total - answered} {total - answered === 1 ? "Frage ist" : "Fragen sind"} noch unbeantwortet.
                </p>
              ) : (
                <p className="mt-2 text-sm text-ink-2">Alle Fragen beantwortet. Restzeit: {formatClock(remaining)}.</p>
              )}
              {exam.flagged.length > 0 && (
                <p className="mt-1 text-sm text-muted">{exam.flagged.length} markiert.</p>
              )}
              <div className="mt-6 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setConfirm(false)}>
                  Weiter bearbeiten
                </Button>
                <Button onClick={submit}>Abgeben</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const selectedOf = (a: ExamAnswer | undefined): string[] => (a?.kind === "mc" ? a.selected : []);

/** Teil und Aufgabe der aktuellen Frage, wie im Klausurbogen. */
function SlotHeader({ slot }: { slot: PaperSlot }) {
  return (
    <div className="mb-4 rounded-2xl border border-line bg-surface px-4 py-3">
      <p className="text-sm font-semibold">{slot.partTitle}</p>
      {slot.instructions && <p className="mt-0.5 whitespace-pre-line text-xs text-muted">{slot.instructions}</p>}
    </div>
  );
}

const grading = new Set<string>();

function Result({ content, record }: { content: SubjectContent; record: ExamRecord }) {
  const { subject } = content;
  const base = `/s/${subject.id}`;
  const byId = useMemo(() => new Map(content.questions.map((q) => [q.id, q])), [content.questions]);
  const caseOf = useCaseOf(content.cases);
  const updateExamRecord = useApp((s) => s.updateExamRecord);
  const allExams = useApp((s) => s.exams);
  const exams = allExams.filter((e) => e.subjectId === subject.id && e.lecture === record.lecture && e.paper === record.paper);
  const paper = content.papers.find((p) => p.id === record.paper);
  const slots = useMemo(() => paperSlots(paper), [paper]);
  const lecture = subject.lectures.find((l) => l.id === record.lecture);
  const back = lecture ? `${base}/c/${lecture.id}` : base;
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [aiUnavailable, setAiUnavailable] = useState<string[]>([]);

  const sc = examScore(record);
  const pendingShort = record.questionIds.filter((id) => record.results[id] === null);
  const isBest = exams.every((e) => e.id === record.id || examScore(e).score < sc.score);

  const applyGrade = (id: string, g: ShortGrade) => {
    const correct = shortPassed(g);
    const cur = useApp.getState().exams.find((e) => e.id === record.id) ?? record;
    updateExamRecord(record.id, {
      shortGrades: { ...cur.shortGrades, [id]: g },
      results: { ...cur.results, [id]: correct },
      partial: { ...cur.partial, [id]: g.score / 100 },
    });
    announceAll([
      useApp.getState().answer({ subjectId: subject.id, itemId: id, correct, xp: correct ? XP.examCorrect : 0 }),
    ]);
  };

  useEffect(() => {
    for (const id of pendingShort) {
      if (grading.has(`${record.id}:${id}`)) continue;
      const q = byId.get(id);
      const a = record.answers[id];
      if (q?.type !== "short" || a?.kind !== "short") continue;
      grading.add(`${record.id}:${id}`);
      void gradeShortAnswer(q, a.text, caseOf(q)).then((g) => {
        if (g) applyGrade(id, g);
        else setAiUnavailable((u) => [...u, id]);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record.id, pendingShort.join()]);

  useEffect(() => {
    if (!pendingShort.length && sc.score >= 0.8) celebrate(isBest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingShort.length]);

  const groups = [
    { key: "mc", label: "Multiple Choice" },
    { key: "tf", label: "True / False" },
    { key: "short", label: "Kurzantwort" },
  ] as const;
  const stat = (ids: string[]) => ({
    correct: ids.filter((id) => record.results[id]).length,
    total: ids.length,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {lecture ? lecture.title : subject.name}
      </Link>

      <section className="card grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8">
        <div className="flex justify-center">
          <ProgressRing
            value={sc.score}
            size={168}
            stroke={12}
            color={sc.score >= 0.8 ? "var(--good)" : sc.score >= 0.5 ? subject.color : "var(--bad)"}
          >
            <span>
              <span className="display block text-5xl tabular-nums">{Math.round(sc.score * 100)}</span>
              <span className="eyebrow">Prozent</span>
            </span>
          </ProgressRing>
        </div>
        <div className="flex flex-col justify-center">
          <p className="eyebrow">
            {lecture
              ? `Auswertung Kapiteltest · ${lecture.title}`
              : paper
                ? `Auswertung · ${paper.title}`
                : `Auswertung Abschlusstest · ${subject.examFormat.name}`}
          </p>
          <h1 className="display text-4xl sm:text-5xl mt-1">
            {paper ? `${fmtPoints(toGrade(sc.score))} von ${GRADE_MAX} Punkten` : `${sc.correct} von ${sc.total} richtig`}
          </h1>
          <div className="mt-2 flex flex-wrap gap-2">
            {/* Punkte des Klausurbogens, zu denen sich die Teile unten addieren – nur wenn sie nicht ohnehin 20 ergeben */}
            {paper && Math.abs(sc.max - GRADE_MAX) > 0.005 && (
              <Chip>{fmtPoints(sc.earned)} von {fmtPoints(sc.max)} Klausurpunkten</Chip>
            )}
            {paper ? <Chip>{sc.correct} von {sc.total} Fragen ganz richtig</Chip> : <Chip>mit Teilpunkten {pct(sc.partialScore)}</Chip>}
            <Chip>{formatClock(record.durationSec)} Min</Chip>
            {isBest && exams.length > 1 && <Chip className="border-good/40 text-good">Neuer Bestwert</Chip>}
            {pendingShort.length > 0 &&
              (pendingShort.every((id) => aiUnavailable.includes(id)) ? (
                <Chip className="border-warn/40 text-warn">Kurzantwort: Selbstbewertung offen ↓</Chip>
              ) : (
                <Chip>Kurzantwort wird bewertet …</Chip>
              ))}
          </div>
          <div className="mt-5 grid gap-2.5">
            {paper?.parts.map((p, pi) => {
              const ids = record.questionIds.filter((id) => slots.get(id)?.part === pi);
              const max = ids.reduce((s, id) => s + (record.points?.[id] ?? 0), 0);
              const got = ids.reduce((s, id) => s + (record.points?.[id] ?? 0) * questionCredit(record, id), 0);
              return (
                <div key={pi} className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-sm">
                  <span className="truncate text-ink-2">{p.title.split(/\s[–:-]\s/)[0]}</span>
                  <Bar value={max ? got / max : 0} color={subject.color} />
                  <span className="text-right tabular-nums text-muted">
                    {fmtPoints(got)}/{fmtPoints(max)}
                  </span>
                </div>
              );
            })}
            {!paper && groups.map((g) => {
              const s = stat(record.questionIds.filter((id) => byId.get(id)?.type === g.key));
              if (!s.total) return null;
              return (
                <div key={g.key} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-sm">
                  <span className="text-ink-2">{g.label}</span>
                  <Bar value={s.correct / s.total} color={subject.color} />
                  <span className="text-right tabular-nums text-muted">
                    {s.correct}/{s.total}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {lecture ? (
        <section className="flex flex-wrap gap-2">
          {sc.score >= 0.8 ? (
            <Chip className="h-11 border-good/40 px-4 text-sm text-good">Bestanden – Kapitel-Level „Gemeistert“ möglich</Chip>
          ) : (
            <Chip className="h-11 px-4 text-sm">Für „Gemeistert“ brauchst du mindestens 80 %</Chip>
          )}
          <ButtonLink href={`${base}/practice?mode=lecture&lecture=${lecture.id}`}>Kapitel weiter üben</ButtonLink>
          <ButtonLink variant="secondary" href={`${base}/exam?chapter=${lecture.id}`}>
            Neuer Kapiteltest
          </ButtonLink>
        </section>
      ) : (
      <section className="card p-6">
        <h2 className="display text-2xl">Nach Kapitel</h2>
        <div className="mt-4 grid gap-3">
          {subject.lectures.map((l) => {
            const s = stat(record.questionIds.filter((id) => byId.get(id)?.lecture === l.id));
            if (!s.total) return null;
            const v = s.correct / s.total;
            return (
              <div key={l.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 text-sm sm:grid-cols-[16rem_1fr_3rem]">
                <span className="truncate text-ink-2">{l.title}</span>
                <span className="text-right tabular-nums text-muted sm:order-last">
                  {s.correct}/{s.total}
                </span>
                <Bar value={v} color={v >= 0.7 ? "var(--good)" : v >= 0.4 ? "var(--warn)" : "var(--bad)"} className="col-span-2 sm:col-span-1" />
              </div>
            );
          })}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <ButtonLink href={`${base}/practice?mode=weak`}>Schwächen trainieren</ButtonLink>
          <ButtonLink variant="secondary" href={`${base}/exam`}>
            {paper ? "Andere Probeklausur" : "Neuer Abschlusstest"}
          </ButtonLink>
        </div>
      </section>
      )}

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="display text-2xl">Alle Fragen</h2>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} className="accent-[var(--accent)]" />
            nur falsche
          </label>
        </div>
        <div className="space-y-4">
          {record.questionIds.map((id, i) => {
            const q = byId.get(id);
            if (!q) return null;
            const r = record.results[id];
            const run = tableRun(record.questionIds, i, byId);
            if (run)
              return run.start === i ? (
                <TableReview key={id} ids={run.ids} byId={byId} record={record} slots={slots} onlyWrong={onlyWrong} context={caseOf(q)} />
              ) : null;
            if (onlyWrong && r !== false) return null;
            return (
              <ReviewItem
                context={caseOf(q)}
                slot={slots.get(id)}
                key={id}
                index={i}
                q={q}
                record={record}
                aiUnavailable={aiUnavailable.includes(id)}
                onSelfGrade={(hit) => q.type === "short" && applyGrade(id, selfGrade(q, hit))}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** Auswertung einer Ankreuztabelle: alle Zeilen zusammen, mit Begründung je Zeile. */
function TableReview({
  ids,
  byId,
  record,
  slots,
  onlyWrong,
  context,
}: {
  ids: string[];
  byId: Map<string, Question>;
  record: ExamRecord;
  slots: Map<string, PaperSlot>;
  onlyWrong: boolean;
  context?: Case;
}) {
  const qs = ids.map((id) => byId.get(id)).filter(isMC);
  const shown = onlyWrong ? qs.filter((q) => record.results[q.id] === false) : qs;
  if (!shown.length) return null;
  const slot = slots.get(ids[0]);
  const max = ids.reduce((s, id) => s + (slots.get(id)?.points ?? 0), 0);
  const got = ids.reduce((s, id) => s + (slots.get(id)?.points ?? 0) * questionCredit(record, id), 0);
  return (
    <div className="card p-4">
      <p className="eyebrow">
        {slot ? `${slotLabel({ ...slot, letter: "" })} · ${fmtPoints(got)} / ${fmtPoints(max)} P.` : "Zuordnung"}
      </p>
      <p className="mb-4 mt-0.5 font-medium">
        {ids.filter((id) => record.results[id]).length} von {ids.length} richtig zugeordnet
      </p>
      <ChoiceTable
        questions={shown}
        selected={(q) => selectedOf(record.answers[q.id])}
        revealed
        context={context}
        rowExtra={(q) => (
          <span className="-ml-2 mt-1 flex flex-wrap items-center gap-2">
            <MarkButton kind="q" subjectId={record.subjectId} id={q.id} label={false} />
            <MarkNote subjectId={record.subjectId} id={q.id} />
          </span>
        )}
      />
    </div>
  );
}

function ReviewItem({
  index,
  q,
  record,
  aiUnavailable,
  onSelfGrade,
  context,
  slot,
}: {
  slot?: PaperSlot;
  index: number;
  q: Question;
  record: ExamRecord;
  aiUnavailable: boolean;
  onSelfGrade: (hit: string[]) => void;
  context?: Case;
}) {
  const a = record.answers[q.id];
  const r = record.results[q.id];
  const [open, setOpen] = useState(r !== true);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-start pr-3">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex min-w-0 flex-1 items-start gap-3 p-4 text-left">
        {r === null ? (
          <span className="mt-0.5 size-5 shrink-0 animate-pulse rounded-full bg-surface-2" />
        ) : r ? (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-good" />
        ) : (
          <XCircle className="mt-0.5 size-5 shrink-0 text-bad" />
        )}
        <span className="flex-1">
          <span className="eyebrow block">
            {slot
              ? `${slotLabel(slot)} · ${r === null ? "–" : fmtPoints(slot.points * questionCredit(record, q.id))} / ${fmtPoints(slot.points)} P.`
              : `Frage ${index + 1}`}
          </span>
          <span className="font-medium">{q.type === "tf" ? q.statement : q.prompt}</span>
          <MarkNote subjectId={record.subjectId} id={q.id} className="mt-2 flex w-fit" />
        </span>
      </button>
      <MarkButton kind="q" subjectId={record.subjectId} id={q.id} label={false} className="mt-3" />
      </div>
      {open && (
        <div className="border-t border-line p-4">
          {q.type === "mc" && (
            <>
              <MCView
                q={q}
                order={record.optionOrder[q.id] ?? q.options.map((o) => o.id)}
                selected={a?.kind === "mc" ? a.selected : []}
                verdicts={gradeMC(q, a?.kind === "mc" ? a.selected : []).verdicts}
                context={context}
              />
              {q.explanation && <FormulaText text={q.explanation} className="mt-4 block text-sm leading-relaxed text-ink-2" />}
              {q.steps.length > 0 && (
                <details className="mt-4 rounded-2xl border border-line bg-surface p-4" open>
                  <summary className="cursor-pointer text-sm font-semibold">Lösungsweg</summary>
                  <div className="mt-3">
                    <SolutionSteps steps={q.steps} pitfalls={q.pitfalls} />
                  </div>
                </details>
              )}
            </>
          )}
          {q.type === "tf" && (
            <>
              <TFView q={q} value={a?.kind === "tf" ? a.value : null} revealed context={context} />
              {a?.kind !== "tf" || a.value === null ? <p className="mt-3 text-sm text-bad">Nicht beantwortet.</p> : null}
              {q.explanation && <FormulaText text={q.explanation} className="mt-4 block text-sm leading-relaxed text-ink-2" />}
              {q.steps.length > 0 && (
                <details className="mt-4 rounded-2xl border border-line bg-surface p-4" open>
                  <summary className="cursor-pointer text-sm font-semibold">Lösungsweg</summary>
                  <div className="mt-3">
                    <SolutionSteps steps={q.steps} pitfalls={q.pitfalls} />
                  </div>
                </details>
              )}
            </>
          )}
          {q.type === "short" && (
            <div className="space-y-4">
              {context && <CaseContext c={context} />}
              <div className="rounded-2xl bg-surface-2 p-4 text-sm">
                <p className="eyebrow mb-1">Deine Antwort</p>
                <p className="whitespace-pre-wrap">
                  {(a?.kind === "short" && answerText(q, a.text).trim()) || (q.results.length ? "Kein Rechenweg notiert." : "—")}
                </p>
              </div>
              <ShortResult
                q={q}
                answer={a?.kind === "short" ? a.text : ""}
                grade={record.shortGrades[q.id] ?? null}
                pending={r === null && !aiUnavailable}
                onSelfGrade={r === null && aiUnavailable ? onSelfGrade : undefined}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
