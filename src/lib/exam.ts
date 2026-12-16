import { optionOrder } from "./queue";
import { inOwnSet, paperItems, type ExamFormat, type Paper, type Question, type QuestionType } from "./schema";
import { gradeMC, gradeTF } from "./scoring";
import type { ActiveExam, ExamAnswer, ExamRecord } from "./store";
import { shuffle } from "./utils";

/** Zieht n Fragen eines Typs, möglichst gleichmäßig über die Vorlesungen verteilt. */
function pickSpread(questions: Question[], n: number): Question[] {
  const byLecture = new Map<string, Question[]>();
  for (const q of shuffle(questions)) {
    byLecture.set(q.lecture, [...(byLecture.get(q.lecture) ?? []), q]);
  }
  const buckets = shuffle([...byLecture.values()]);
  const out: Question[] = [];
  while (out.length < n && buckets.some((b) => b.length)) {
    for (const b of buckets) {
      const q = b.shift();
      if (q && out.length < n) out.push(q);
    }
  }
  return out;
}

/** Format eines Kapiteltests: kleiner als die Prüfung, gleiche Zeit pro Frage. */
export function chapterFormat(
  questions: Pick<Question, "lecture" | "type" | "mcSet" | "quiz">[],
  lecture: string,
  full: ExamFormat,
): ExamFormat {
  // Multiple-Choice-Sets und Quiz gehören nicht zum Prüfungsformat
  const of = (t: QuestionType) => questions.filter((q) => q.lecture === lecture && q.type === t && !inOwnSet(q)).length;
  // Prüfungen nur mit offenen Fragen: mehrere Kurzantworten statt einer
  const short = Math.min(full.mc + full.tf ? 1 : 3, of("short"));
  const mc = Math.min(6, of("mc"));
  const tf = Math.min(4, of("tf"));
  const perQuestion = full.minutes / (full.short + full.mc + full.tf);
  return {
    name: "Kapiteltest",
    short,
    mc,
    tf,
    minutes: Math.max(1, Math.round((short + mc + tf) * perQuestion)),
    order: full.order,
  };
}

/** Fragen zum selben Fall stehen hintereinander, in der Reihenfolge des Pools (a, b, c …). */
function groupByCase(picked: Question[], pool: Question[]): Question[] {
  const rank = new Map(pool.map((q, i) => [q.id, i]));
  const first = new Map<string, number>();
  picked.forEach((q, i) => {
    if (q.case && !first.has(q.case)) first.set(q.case, i);
  });
  const key = (q: Question, i: number) => (q.case ? first.get(q.case)! : i);
  return picked
    .map((q, i) => ({ q, i }))
    .sort((a, b) => key(a.q, a.i) - key(b.q, b.i) || rank.get(a.q.id)! - rank.get(b.q.id)!)
    .map(({ q }) => q);
}

export function createExam(
  subjectId: string,
  format: ExamFormat,
  allQuestions: Question[],
  now: number,
  lecture?: string,
): ActiveExam {
  const questions = (lecture ? allQuestions.filter((q) => q.lecture === lecture) : allQuestions).filter((q) => !inOwnSet(q));
  const of = (t: QuestionType) => questions.filter((q) => q.type === t);
  const picked = format.order.flatMap((t) => groupByCase(pickSpread(of(t), format[t]), questions));
  return {
    subjectId,
    lecture,
    questionIds: picked.map((q) => q.id),
    optionOrder: Object.fromEntries(picked.map((q) => [q.id, optionOrder(q)])),
    answers: {},
    flagged: [],
    current: 0,
    startedAt: now,
    minutes: format.minutes,
  };
}

/** Startet eine feste Probeklausur: Fragen in der Reihenfolge des Klausurbogens, MC-Optionen gemischt. */
export function createPaperExam(subjectId: string, paper: Paper, now: number, questions: Question[] = []): ActiveExam {
  const items = paperItems(paper);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const mcs = items.map((i) => byId.get(i.q)).filter((q): q is Question => q?.type === "mc");
  return {
    subjectId,
    paper: paper.id,
    questionIds: items.map((i) => i.q),
    optionOrder: Object.fromEntries(mcs.map((q) => [q.id, optionOrder(q)])),
    points: Object.fromEntries(items.map((i) => [i.q, i.points])),
    answers: {},
    flagged: [],
    current: 0,
    startedAt: now,
    minutes: paper.minutes,
  };
}

/** Schlüssel für Zuordnungsfragen: gleicher Fall, gleiche Aufgabenstellung, dieselben zwei Antworten – sonst "". */
function tableKey(q: Question | undefined): string {
  if (q?.type !== "mc" || !q.single || q.shuffle || q.options.length !== 2) return "";
  return JSON.stringify([q.case, q.instruction, q.options.map((o) => [o.id, o.text])]);
}

/**
 * Zuordnungsaufgabe wie im Klausurbogen („Objective oder CPV?“): mindestens drei aufeinanderfolgende Fragen mit denselben
 * zwei Antworten zum selben Fall stehen zusammen in einer Ankreuztabelle. Liefert Anfang und ids der Tabelle, in der die
 * Frage an Stelle `index` steht, oder null.
 */
export function tableRun(ids: string[], index: number, byId: Map<string, Question>): { start: number; ids: string[] } | null {
  const key = tableKey(byId.get(ids[index]));
  if (!key) return null;
  let start = index;
  let end = index;
  while (start > 0 && tableKey(byId.get(ids[start - 1])) === key) start--;
  while (end < ids.length - 1 && tableKey(byId.get(ids[end + 1])) === key) end++;
  return end - start >= 2 ? { start, ids: ids.slice(start, end + 1) } : null;
}

export function isAnswered(a: ExamAnswer | undefined): boolean {
  if (!a) return false;
  if (a.kind === "mc") return a.selected.length > 0;
  if (a.kind === "tf") return a.value !== null;
  return a.text.trim().length > 0;
}

/** Wertet MC/TF sofort aus; Kurzantworten bleiben offen (null), bis sie bewertet sind. */
export function gradeExam(exam: ActiveExam, byId: Map<string, Question>, now: number): ExamRecord {
  const results: ExamRecord["results"] = {};
  const partial: ExamRecord["partial"] = {};

  for (const id of exam.questionIds) {
    const q = byId.get(id);
    const a = exam.answers[id];
    if (!q) continue;
    if (q.type === "mc") {
      const r = gradeMC(q, a?.kind === "mc" ? a.selected : []);
      results[id] = r.correct;
      partial[id] = a?.kind === "mc" && a.selected.length ? r.partial : 0;
    } else if (q.type === "tf") {
      results[id] = gradeTF(q.answer, a?.kind === "tf" ? a.value : null);
    } else {
      results[id] = isAnswered(a) ? null : false;
      if (!isAnswered(a)) partial[id] = 0;
    }
  }

  return {
    id: `exam-${now}`,
    subjectId: exam.subjectId,
    lecture: exam.lecture,
    finishedAt: now,
    // pausiert abgegeben: die Pause zählt nicht mit
    durationSec: Math.min(exam.minutes * 60, Math.round(((exam.pausedAt ?? now) - exam.startedAt) / 1000)),
    questionIds: exam.questionIds,
    optionOrder: exam.optionOrder,
    answers: exam.answers,
    results,
    partial,
    shortGrades: {},
    ...(exam.paper ? { paper: exam.paper, points: exam.points } : {}),
    minutes: exam.minutes,
    answeredSec: Object.fromEntries(
      Object.entries(exam.answeredAt ?? {}).map(([id, t]) => [id, Math.max(0, Math.round((t - exam.startedAt) / 1000))]),
    ),
  };
}
